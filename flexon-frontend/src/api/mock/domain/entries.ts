/**
 * What happens to an entry and its money after it is made (state machines 3 and 5): the status it takes once
 * the fee is in, the refund a withdrawal or a rejection asks for, the capture the gateway reports.
 */
import {
  type Entry,
  EntrySchema,
  type Gender,
  type Order,
  OrderSchema,
  type OutboxMessage,
  PARTNER_LINK_RESEND_MINUTES,
  type Payment,
  PaymentSchema,
  type Player,
  PlayerContactSchema,
  PlayerSchema,
  type Refund,
  RefundSchema,
  type Team,
  TeamSchema,
  UserSchema,
  channels,
} from '../../../contract';
import { isFull, places } from '../../../lib/entries';
import { feeAt, gatewayFee, refundDue } from '../../../lib/money';

import { type Ctx, alertUsers, audit, categoryOf, emit, fail, formOf, nextId, nextNumber, nextToken, notify, usersOfEntry } from '../ctx';
import type { Db } from '../db';
import { HOUR, MINUTE, iso } from '../time';
import { isEntryPaid, isHoldEnded, limitOf, placeEntries } from '../views';

import { withdrawFromMatches } from './play';

export { ineligibility } from '../views';

/** An entry is over once it is withdrawn or rejected. */
export const isOver = (entry: Entry): boolean => entry.status === 'withdrawn' || entry.status === 'rejected';

export function emitPlaces(ctx: Ctx, entry: Pick<Entry, 'tournamentId' | 'categoryId'>): void {
  const { tournament, category } = categoryOf(ctx.db, entry.categoryId);
  const counted = places(placeEntries(ctx.db, tournament.id), [limitOf(category)]).byCategory[category.id];
  if (counted) emit(ctx, channels.tournament(tournament.id), { type: 'places', tournamentId: tournament.id, categoryId: category.id, places: counted });
}

export const reviewCount = (db: Db): number => db.entries.filter((e) => e.status === 'pending_review').length;
export const emitReviews = (ctx: Ctx): void => emit(ctx, channels.organiserEntries, { type: 'review', reviewCount: reviewCount(ctx.db) });

export const isCategoryFull = (db: Db, entry: Pick<Entry, 'tournamentId' | 'categoryId'>): boolean =>
  isFull(placeEntries(db, entry.tournamentId), limitOf(categoryOf(db, entry.categoryId).category));

/** Sets the status and tells the people of the entry (the bell of the Play view, or of the owner view for a team). */
export function setStatus(ctx: Ctx, entry: Entry, status: Entry['status'], tell: 'everyone' | 'others' | 'nobody' = 'everyone'): void {
  entry.status = status;
  entry.updatedAt = ctx.at;
  if (tell === 'nobody') return;
  const users = usersOfEntry(ctx.db, entry).filter((id) => tell === 'everyone' || id !== ctx.session?.userId);
  alertUsers(ctx, users, {
    audience: entry.teamId ? 'owner' : 'player',
    tournamentId: entry.tournamentId,
    categoryId: entry.categoryId,
    body: { kind: 'entry_update', entryId: entry.id, status },
    link: { type: 'entry', entryId: entry.id },
  });
}

/** A confirmed league team entry makes the entrant the team's owner (C-37): access on, and the owner role. */
function activateTeam(ctx: Ctx, entry: Entry): void {
  const team = ctx.db.teams.find((t) => t.id === entry.teamId);
  if (!team?.owner) return;
  team.isAccessOn = true;
  team.updatedAt = ctx.at;
  const user = ctx.db.users.find((u) => u.id === team.owner?.userId);
  if (user && !user.roles.includes('owner')) user.roles.push('owner');
  emit(ctx, channels.team(team.id), { type: 'access', teamId: team.id, isAccessOn: true });
}

/** The mobiles an entry's messages go to: the account that made it, and every player in it (a desk entry's players, ORG-029). */
function mobilesOf(db: Db, entry: Entry): string[] {
  const maker = db.users.find((u) => u.id === entry.createdBy)?.mobile;
  const players = entry.playerIds.map((id) => db.contacts.find((c) => c.playerId === id)?.mobile);
  return [...new Set([maker, ...players].flatMap((mobile) => mobile ?? []))];
}

export function confirmEntry(ctx: Ctx, entry: Entry): void {
  setStatus(ctx, entry, 'confirmed');
  activateTeam(ctx, entry);
  for (const mobile of mobilesOf(ctx.db, entry)) notify(ctx, { kind: 'entry_confirmation', channel: 'whatsapp', to: mobile, entryId: entry.id });
}

/** PLAY-032 step 5: the entry is in and waits (for the partner or the organiser's review); the maker hears so. */
function tellReceived(ctx: Ctx, entry: Entry): void {
  const mobile = ctx.db.users.find((u) => u.id === entry.createdBy)?.mobile;
  if (mobile) notify(ctx, { kind: 'entry_received', channel: 'whatsapp', to: mobile, entryId: entry.id });
}

/**
 * Where an entry goes once nothing is owed: the waitlist if the category filled meanwhile, waiting for its
 * partner, to the organiser's review, or confirmed (state machine 3, "Paid").
 */
export function settleEntry(ctx: Ctx, entry: Entry): void {
  const { controls } = formOf(ctx.db, entry.tournamentId);
  if (!entry.teamId && isCategoryFull(ctx.db, entry)) setStatus(ctx, entry, 'waitlist');
  else if (entry.partnerInvite && entry.partnerInvite.confirmedAt === null) {
    setStatus(ctx, entry, 'pending_partner', 'nobody');
    // The place is held from now (state machine 3, "Paid"), also for an entry promoted from the waitlist.
    entry.partnerInvite.holdUntil = iso(ctx.now + controls.partnerHoldHours * HOUR);
    notify(ctx, { kind: 'partner_link', channel: 'whatsapp', to: entry.partnerInvite.mobile, entryId: entry.id });
    tellReceived(ctx, entry);
  } else if (entry.wantsPartner && entry.playerIds.length < 2) {
    setStatus(ctx, entry, 'pending_partner', 'nobody');
    tellReceived(ctx, entry);
  } else if (controls.approval === 'manual') {
    setStatus(ctx, entry, 'pending_review', 'nobody');
    tellReceived(ctx, entry);
  } else confirmEntry(ctx, entry);
  emitPlaces(ctx, entry);
  emitReviews(ctx);
}

// ---------- people ----------

/** The player with this mobile, or a new profile for them: unverified until they log in themselves. */
export function findOrCreatePlayer(ctx: Ctx, person: { name: string; mobile: string }, gender: Gender = 'M'): Player {
  const { db } = ctx;
  const known = db.contacts.find((c) => c.mobile === person.mobile);
  const existing = db.players.find((p) => p.id === known?.playerId);
  if (existing) return existing;
  const id = nextId(db, 'player', 'p');
  const player = PlayerSchema.parse({ id, name: person.name, area: '', gender, rating: 3, duprId: null, photoUrl: null, stats: { played: 0, won: 0, titles: 0 }, isMobileVerified: false, createdAt: ctx.at });
  db.players.push(player);
  db.contacts.push(PlayerContactSchema.parse({ playerId: id, mobile: person.mobile, mobileVerifiedAt: null, email: null, emailVerifiedAt: null, dateOfBirth: null, tshirtSize: null, club: null, emergencyContact: null }));
  db.users.push(UserSchema.parse({ id: `u-${id}`, name: person.name, roles: ['player'], playerId: id, mobile: person.mobile, email: null, createdAt: ctx.at }));
  return player;
}

export const hasEntryIn = (db: Db, playerId: string, categoryId: string, exceptEntryId?: string): boolean =>
  db.entries.some((e) => e.categoryId === categoryId && e.id !== exceptEntryId && !isOver(e) && e.playerIds.some((id) => id === playerId));


export function newEntry(ctx: Ctx, fields: Pick<Entry, 'tournamentId' | 'categoryId' | 'playerIds' | 'teamId' | 'status'> & Partial<Entry>): Entry {
  const { db } = ctx;
  const entry = EntrySchema.parse({
    id: `${fields.tournamentId}-e${String(nextNumber(db, 'entryRow')).padStart(3, '0')}`,
    number: `FX-${nextNumber(db, 'entry')}`,
    seed: null,
    partnerInvite: null,
    wantsPartner: false,
    answers: {},
    acceptedRulesAt: ctx.at,
    paymentId: null,
    paidAt: null,
    isPaidAtDesk: false,
    createdBy: ctx.session?.userId,
    createdAt: ctx.at,
    updatedAt: ctx.at,
    ...fields,
  });
  db.entries.push(entry);
  return entry;
}

/** A partner invite with its hold (walkthrough p.9: the place is held 48 hours) and the token of its link. */
export function invitePartner(ctx: Ctx, entry: Entry, partner: { name: string; mobile: string }): void {
  const { controls } = formOf(ctx.db, entry.tournamentId);
  entry.partnerInvite = { name: partner.name, mobile: partner.mobile, holdUntil: iso(ctx.now + controls.partnerHoldHours * HOUR), confirmedAt: null, resendAvailableAt: null };
  for (const [token, entryId] of Object.entries(ctx.db.runtime.partnerTokens)) if (entryId === entry.id) delete ctx.db.runtime.partnerTokens[token];
  ctx.db.runtime.partnerTokens[nextToken(ctx.db, 'partner')] = entry.id;
}

/**
 * Sends the partner link again (PLAY-046), to the mobile it went to, once the entry is paid and waits for the
 * partner (also after the hold, D-18); the hold does not move. After each resend the next waits 10 minutes.
 */
export function resendPartnerLink(ctx: Ctx, entry: Entry): OutboxMessage {
  const invite = entry.partnerInvite;
  if (!invite || invite.confirmedAt !== null || !(entry.status === 'pending_partner' || isHoldEnded(ctx.db, entry))) fail('invalid_state', 'This entry is not waiting for its partner');
  if (invite.resendAvailableAt && ctx.now < Date.parse(invite.resendAvailableAt)) fail('rate_limited', 'The partner link was just sent again: wait a few minutes', undefined, { retryAt: invite.resendAvailableAt });
  invite.resendAvailableAt = iso(ctx.now + PARTNER_LINK_RESEND_MINUTES * MINUTE);
  entry.updatedAt = ctx.at;
  return notify(ctx, { kind: 'partner_link', channel: 'whatsapp', to: invite.mobile, entryId: entry.id });
}

/** A league team with the entry that is its place in the league: each names the other, so they are made together. */
export function newTeamEntry(ctx: Ctx, fields: Pick<Entry, 'tournamentId' | 'categoryId' | 'status'> & Partial<Entry>, name: string, owner: Team['owner'], isAccessOn: boolean): { team: Team; entry: Entry } {
  const teamId = nextId(ctx.db, 'team', 'team');
  const entry = newEntry(ctx, { ...fields, playerIds: [], teamId: teamId as Team['id'] });
  const initials = name.split(/\s+/).map((word) => word[0] ?? '').join('').slice(0, 2).toUpperCase() || 'T';
  const tones = ['ball', 'white', 'play', 'builds', 'events', 'venues'] as const;
  const team = TeamSchema.parse({
    id: teamId,
    tournamentId: fields.tournamentId,
    entryId: entry.id,
    name,
    crest: { initials, tone: tones[ctx.db.teams.length % tones.length] },
    owner,
    isAccessOn,
    squad: [],
    createdAt: ctx.at,
    updatedAt: ctx.at,
  });
  ctx.db.teams.push(team);
  return { team, entry };
}

// ---------- money ----------

export const paymentOf = (db: Db, entry: Entry): Payment | undefined => db.payments.find((p) => p.id === entry.paymentId);
export const leftOf = (payment: Payment): number => Math.max(0, payment.amountPaise - payment.refundedPaise);
export const openRefundOf = (db: Db, paymentId: string): Refund | undefined => db.refunds.find((r) => r.paymentId === paymentId && r.status === 'requested');

/** A refund request (state machine 5): the payment waits as `refund_pending` until the organiser refunds or declines. */
export function requestRefund(ctx: Ctx, payment: Payment, amountPaise: number, reason: string): Refund {
  const refund = RefundSchema.parse({
    id: nextId(ctx.db, 'refund'),
    paymentId: payment.id,
    entryId: payment.entryId,
    tournamentId: payment.tournamentId,
    amountPaise,
    reason,
    status: 'requested',
    requestedBy: ctx.session?.userId ?? payment.paidBy,
    requestedAt: ctx.at,
    processedAt: null,
    gatewayRefundId: null,
  });
  ctx.db.refunds.unshift(refund);
  payment.status = 'refund_pending';
  audit(ctx, 'refund_request', { tournamentId: payment.tournamentId, entryId: payment.entryId, paymentId: payment.id, reason, after: { amountPaise } });
  emit(ctx, channels.organiserEntries, { type: 'refund', refundId: refund.id });
  return refund;
}

/**
 * Withdraws an entry. `refund` says what is asked back: what the tournament's policy gives (a player's own
 * withdrawal), the whole amount (a rejection, a cancelled tournament, the organiser's choice) or nothing.
 */
export function withdrawEntry(ctx: Ctx, entry: Entry, status: 'withdrawn' | 'rejected', reason: string, refund: 'policy' | 'full' | 'none'): void {
  if (isOver(entry)) fail('invalid_state', 'This entry is already withdrawn or rejected');
  const { db } = ctx;
  const payment = paymentOf(db, entry);
  setStatus(ctx, entry, status, status === 'rejected' ? 'everyone' : 'others');
  if (payment && leftOf(payment) > 0 && !openRefundOf(db, payment.id) && refund !== 'none') {
    const { controls } = formOf(db, entry.tournamentId);
    const due = refundDue(controls.refundPolicy, payment, ctx.at, controls.closesAt);
    if (refund === 'full') requestRefund(ctx, payment, leftOf(payment), reason);
    else if (due.mode === 'full') requestRefund(ctx, payment, due.duePaise, reason);
    // "Organiser decides": a request with no amount; the organiser sets it when refunding.
    else if (due.mode === 'organiser_decides') requestRefund(ctx, payment, 0, reason);
  }
  for (const [token, entryId] of Object.entries(db.runtime.partnerTokens)) if (entryId === entry.id) delete db.runtime.partnerTokens[token];
  // ORG-067: withdrawn from a category in play, its matches still to play are withdrawn too (a cancelled tournament plays none).
  if (status === 'withdrawn' && categoryOf(db, entry.categoryId).tournament.status !== 'cancelled') withdrawFromMatches(ctx, entry.id, reason);
  emitPlaces(ctx, entry);
  emitReviews(ctx);
}

export function openOrder(ctx: Ctx, entry: Entry): Order {
  const { db } = ctx;
  const open = db.orders.find((o) => o.entryId === entry.id && o.status === 'created');
  if (open) return open;
  const number = String(nextNumber(db, 'order')).padStart(4, '0');
  const order = OrderSchema.parse({
    id: `ord-${number}`,
    entryId: entry.id,
    amountPaise: feeAt(categoryOf(db, entry.categoryId).category, entry.createdAt),
    currency: 'INR',
    status: 'created',
    gatewayOrderId: `order_demo${number}`,
    createdBy: ctx.session?.userId ?? entry.createdBy,
    createdAt: ctx.at,
  });
  db.orders.push(order);
  return order;
}

/** A verified payment with its receipt and GST invoice numbers; both are sent through the outbox (C-22). */
function recordPayment(ctx: Ctx, entry: Entry, method: Payment['method'], order: Order | null): Payment {
  const { db } = ctx;
  const number = String(nextNumber(db, 'payment')).padStart(4, '0');
  const amountPaise = order?.amountPaise ?? feeAt(categoryOf(db, entry.categoryId).category, entry.createdAt);
  const rates = db.settings.payments;
  const payment = PaymentSchema.parse({
    id: `pay-${number}`,
    orderId: order?.id ?? null,
    entryId: entry.id,
    tournamentId: entry.tournamentId,
    amountPaise,
    gatewayFeePaise: method === 'desk' ? 0 : gatewayFee(amountPaise, { feeBps: rates.feeBasisPoints, gstBps: rates.feeGstBasisPoints }).totalPaise,
    refundedPaise: 0,
    method,
    status: 'paid',
    gatewayPaymentId: method === 'desk' ? null : `pay_demo${number}`,
    receiptNumber: `FXR-${number}`,
    invoiceNumber: `FXI-${number}`,
    paidBy: order?.createdBy ?? entry.createdBy,
    paidAt: ctx.at,
  });
  db.payments.unshift(payment);
  const payer = db.users.find((u) => u.id === payment.paidBy);
  const email = payer?.email ?? db.contacts.find((c) => c.playerId === payer?.playerId)?.email;
  for (const kind of ['receipt', 'invoice'] as const) {
    if (rates.invoiceChannels.includes('whatsapp') && payer?.mobile) notify(ctx, { kind, channel: 'whatsapp', to: payer.mobile, entryId: entry.id, paymentId: payment.id });
    if (rates.invoiceChannels.includes('email') && email) notify(ctx, { kind, channel: 'email', to: email, entryId: entry.id, paymentId: payment.id });
  }
  emit(ctx, channels.organiserEntries, { type: 'payment', paymentId: payment.id });
  return payment;
}

/**
 * The capture the gateway's webhook reports (state machine 5): the one thing that marks an entry paid. A
 * second capture for an entry that is already paid is set aside for a refund at once.
 */
export function capture(ctx: Ctx, entry: Entry, method: Payment['method'], order: Order | null): Payment {
  const { db } = ctx;
  const paid = order ? db.payments.find((p) => p.orderId === order.id) : undefined;
  if (paid) return paid;
  const isSecond = isEntryPaid(db, entry);
  const payment = recordPayment(ctx, entry, method, order);
  if (order) order.status = 'paid';
  if (isSecond) {
    requestRefund(ctx, payment, payment.amountPaise, 'Paid twice');
    return payment;
  }
  entry.paymentId = payment.id;
  entry.paidAt = ctx.at;
  entry.isPaidAtDesk = method === 'desk';
  entry.updatedAt = ctx.at;
  if (entry.teamId) emit(ctx, channels.team(entry.teamId), { type: 'fee', teamId: entry.teamId, paymentId: payment.id });
  if (entry.status === 'pending_payment') settleEntry(ctx, entry);
  return payment;
}
