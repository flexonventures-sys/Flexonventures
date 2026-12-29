/** Entries (state machine 3): the entry flow, partners, the waitlist, the desk, and the organiser's decisions. */
import type { z } from 'zod';

import { type ApiError, type Entry, type EntryViewSchema, type ReviewItemSchema, channels } from '../../../contract';
import { places, promotions } from '../../../lib/entries';
import { feeAt, moneyTotals } from '../../../lib/money';
import { type Ctx, Fail, alertUsers, audit, canSeeEntry, categoryOf, contactOf, emit, entryOf, fail, formOf, includesText, isOrganiser, need, notStarted, page, playerOf, requireEntry, tournamentOf, userOf } from '../ctx';
import {
  capture,
  confirmEntry,
  emitPlaces,
  emitReviews,
  findOrCreatePlayer,
  hasEntryIn,
  ineligibility,
  invitePartner,
  isCategoryFull,
  isOver,
  newEntry,
  newTeamEntry,
  openOrder,
  paymentOf,
  resendPartnerLink,
  reviewCount,
  setStatus,
  settleEntry,
  withdrawEntry,
} from '../domain/entries';
import { isInviteOnly, keyOpens } from '../domain/invite';
import { drawOf } from '../domain/tables';
import { entryName, entryView, isCheckedIn, isHoldEnded, limitOf, phaseOf, placeEntries, playerRef, teamRef } from '../views';
import { venueDate } from '../time';

import type { Handlers } from './types';

type View = z.input<typeof EntryViewSchema>;

const isDrawConfirmed = (ctx: Ctx, categoryId: string) => drawOf(ctx.db, categoryId)?.status === 'confirmed';
const needsReview = (ctx: Ctx, entry: Entry) => formOf(ctx.db, entry.tournamentId).controls.approval === 'manual';
/** Approved, or straight in: by the tournament's "who confirms an entry". */
const admit = (ctx: Ctx, entry: Entry) => (needsReview(ctx, entry) ? setStatus(ctx, entry, 'pending_review') : confirmEntry(ctx, entry));

/** One entry of a batch decision. */
function decide(ctx: Ctx, entry: Entry, decision: 'approve' | 'reject', reason: string): void {
  const target = decision === 'approve' ? 'confirmed' : 'rejected';
  if (entry.status === target) return;
  if (entry.status !== 'pending_review') fail('invalid_state', 'Only an entry that waits for review can be approved or rejected');
  if (decision === 'reject') {
    // A rejection always asks for the full refund (state machine 3, invariant 4).
    withdrawEntry(ctx, entry, 'rejected', reason, 'full');
    audit(ctx, 'entry_reject', { tournamentId: entry.tournamentId, entryId: entry.id, teamId: entry.teamId, reason });
    return;
  }
  if (paymentOf(ctx.db, entry)?.status === 'refunded') fail('invalid_state', 'This entry was refunded and cannot be confirmed');
  confirmEntry(ctx, entry);
  audit(ctx, 'entry_approve', { tournamentId: entry.tournamentId, entryId: entry.id, teamId: entry.teamId });
  emitPlaces(ctx, entry);
  emitReviews(ctx);
}

export const entries: Handlers<'entries'> = {
  list: (input, ctx) => {
    const { db } = ctx;
    const found = db.entries
      .filter((e) => canSeeEntry(ctx, e))
      .filter((e) => (input.tournamentId === undefined || e.tournamentId === input.tournamentId) && (input.categoryId === undefined || e.categoryId === input.categoryId))
      .filter((e) => (input.status === undefined || e.status === input.status) && (input.playerId === undefined || e.playerIds.includes(input.playerId)))
      // Organisers also find an entry by a player's mobile (the desk, the check-in list).
      .filter((e) => includesText(`${entryName(db, e)} ${e.playerIds.map((id) => playerOf(db, id).name).join(' ')} ${e.number} ${isOrganiser(ctx) ? e.playerIds.map((id) => db.contacts.find((c) => c.playerId === id)?.mobile ?? '').join(' ') : ''}`, input.query))
      .filter((e) => input.matchDay === undefined || db.matches.some((m) => m.sides.some((s) => s.entryId === e.id) && venueDate(m.scheduledAt, tournamentOf(db, m.tournamentId).venue.timeZone) === input.matchDay))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const { items, ...rest } = page(found, input);
    return { items: items.map((e) => entryView(ctx, e)), ...rest };
  },

  get: (input, ctx) => entryView(ctx, requireEntry(ctx, input.entryId)),

  create: (input, ctx) => {
    const { db } = ctx;
    const user = userOf(ctx);
    const me = need(db.players.find((p) => p.id === user.playerId), 'player profile');
    const { tournament, category } = categoryOf(db, input.categoryId);
    if (tournament.id !== input.tournamentId) fail('not_found', 'This category is not part of the tournament', 'categoryId');
    const { controls, fields, questions } = formOf(db, tournament.id);
    if (!category.isOffered || tournament.publishedAt === null || phaseOf(ctx, tournament.id) !== 'open') fail('entries_closed', 'Entries are not open');
    // A league's team registration: only from the captain link the organiser shared.
    if (isInviteOnly(tournament, category) && !keyOpens(db, tournament.id, input.inviteKey)) fail('entries_closed', 'This registration opens only from the link the organiser shares', 'inviteKey');
    if (!contactOf(db, me.id).mobile) fail('not_eligible', 'Verify a mobile number before entering', 'mobile', { reason: 'mobile_unverified' });
    // C-34: what the organiser set to Required must be answered; the locked fields are the entry itself.
    for (const field of fields) if (field.state === 'required' && !field.isLocked && !input.answers[field.key]?.trim()) fail('validation', `${field.key} is required`, `answers.${field.key}`);
    for (const question of questions) if (question.isRequired && !input.answers[question.id]?.trim()) fail('validation', `${question.label} is required`, `answers.${question.id}`);
    // D-25: the photo answer is an entry photo this player uploaded.
    const photoId = input.answers.photo?.trim();
    const photo = db.media.find((m) => m.id === photoId);
    if (photoId && fields.some((f) => f.key === 'photo' && f.state !== 'off') && (photo?.purpose !== 'entry_photo' || photo.ownerId !== me.id)) fail('validation', 'Upload your photo first', 'answers.photo');

    if (category.isInvitational || category.reEntryOf) fail('invalid_state', 'This category is by invitation: the organiser adds its entries');
    if (category.discipline === 'team') {
      const name = input.team?.name.trim() ?? fail('validation', 'Give the team a name', 'team.name');
      if (db.teams.some((t) => t.tournamentId === tournament.id && t.name.toLowerCase() === name.toLowerCase() && !isOver(entryOf(db, t.entryId)))) {
        fail('duplicate_entry', 'A team with this name is already entered', 'team.name');
      }
    } else {
      if (hasEntryIn(db, me.id, category.id)) fail('duplicate_entry', 'You are already entered in this category');
      const isPair = category.discipline !== 'singles';
      if (isPair && !input.partner && !input.wantsPartner) fail('validation', 'Name your partner, or ask for one', 'partner');
      if (input.wantsPartner && !controls.allowsPartnerRequests) fail('validation', 'This tournament does not find partners', 'wantsPartner');
      if (!isPair && (input.partner || input.wantsPartner)) fail('validation', 'A singles entry has no partner', 'partner');
      const partner = db.contacts.find((c) => c.mobile === input.partner?.mobile);
      if (partner?.playerId === me.id) fail('validation', 'Your partner needs their own mobile number', 'partner.mobile');
      const reason = ineligibility(db, category.id, [me.id, ...(partner ? [partner.playerId] : [])]);
      if (reason) fail('not_eligible', 'This category does not admit this entry', undefined, { reason });
    }

    const full = isCategoryFull(db, { tournamentId: tournament.id, categoryId: category.id });
    if (full && controls.whenFull === 'close') fail('category_full', 'This category is full');
    const made = { tournamentId: tournament.id, categoryId: category.id, status: 'pending_payment' as const, wantsPartner: input.wantsPartner, answers: input.answers };
    // C-37: the entrant of a league team becomes its owner once the entry is confirmed; until then access is off.
    const entry =
      category.discipline === 'team' && input.team
        ? newTeamEntry(ctx, made, input.team.name.trim(), user.mobile ? { userId: user.id, name: user.name, mobile: user.mobile } : null, false).entry
        : newEntry(ctx, { ...made, playerIds: [me.id], teamId: null });
    if (input.partner && !input.wantsPartner) invitePartner(ctx, entry, input.partner);
    if (full) {
      // Open point 1: nothing is paid on joining the waitlist.
      setStatus(ctx, entry, 'waitlist');
      emit(ctx, channels.organiserEntries, { type: 'review', reviewCount: reviewCount(db) });
      return { entry: entryView(ctx, entry), order: null };
    }
    if (controls.collectsFee && category.feePaise > 0) return { entry: entryView(ctx, entry), order: openOrder(ctx, entry) };
    settleEntry(ctx, entry);
    return { entry: entryView(ctx, entry), order: null };
  },

  withdraw: (input, ctx) => {
    const entry = requireEntry(ctx, input.entryId);
    withdrawEntry(ctx, entry, 'withdrawn', input.reason ?? 'Withdrawn', 'policy');
    audit(ctx, 'entry_withdraw', { tournamentId: entry.tournamentId, entryId: entry.id, teamId: entry.teamId, reason: input.reason ?? null });
    return entryView(ctx, entry);
  },

  getPartnerInvite: (input, ctx) => {
    const { db } = ctx;
    const entry = entryOf(db, need(db.runtime.partnerTokens[input.token], 'invite for this link'));
    const invite = need(entry.partnerInvite, 'invite for this link');
    const { tournament, category } = categoryOf(db, entry.categoryId);
    return {
      entryId: entry.id,
      tournamentName: tournament.name,
      categoryName: category.name,
      invitedByName: db.users.find((u) => u.id === entry.createdBy)?.name ?? '',
      partnerName: invite.name,
      holdUntil: invite.holdUntil,
      isConfirmed: invite.confirmedAt !== null,
    };
  },

  confirmPartner: (input, ctx) => {
    const { db } = ctx;
    const me = need(db.players.find((p) => p.id === ctx.session?.playerId), 'player profile');
    const entry = entryOf(db, need(db.runtime.partnerTokens[input.token], 'invite for this link'));
    const invite = need(entry.partnerInvite, 'invite for this link');
    if (invite.confirmedAt !== null && entry.playerIds.includes(me.id)) return entryView(ctx, entry);
    // D-18: after the hold ends the partner may still confirm; the entry keeps its waitlist position.
    const isLate = isHoldEnded(db, entry);
    if (!isLate && (entry.status !== 'pending_partner' || invite.confirmedAt !== null || ctx.now >= Date.parse(invite.holdUntil))) fail('invalid_state', 'This invite is no longer open');
    // The partner link is the only secret; the partner still proves the mobile it was sent to.
    if (contactOf(db, me.id).mobile !== invite.mobile) fail('forbidden', 'Log in with the mobile number the invite was sent to');
    if (hasEntryIn(db, me.id, entry.categoryId, entry.id)) {
      alertUsers(ctx, [entry.createdBy], { audience: 'player', tournamentId: entry.tournamentId, categoryId: entry.categoryId, body: { kind: 'entry_update', entryId: entry.id, status: entry.status }, link: { type: 'entry', entryId: entry.id } });
      // The payer is told; the entry itself stays as it is, so the failure keeps the alert.
      throw new Fail({ code: 'duplicate_entry', message: 'You already have an entry in this category' }, true);
    }
    const reason = ineligibility(db, entry.categoryId, [...entry.playerIds, me.id]);
    if (reason) fail('not_eligible', 'This category does not admit this pair', undefined, { reason });
    entry.playerIds.push(me.id);
    invite.confirmedAt = ctx.at;
    if (isLate) {
      entry.updatedAt = ctx.at;
      alertUsers(ctx, [entry.createdBy], { audience: 'player', tournamentId: entry.tournamentId, categoryId: entry.categoryId, body: { kind: 'entry_update', entryId: entry.id, status: entry.status }, link: { type: 'entry', entryId: entry.id } });
      emitPlaces(ctx, entry);
      emit(ctx, channels.organiserToday, { type: 'board' });
    } else admit(ctx, entry);
    emitReviews(ctx);
    return entryView(ctx, entry);
  },

  listPartnerRequests: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    const asking = formOf(db, tournament.id).controls.allowsPartnerRequests
      ? db.entries.filter((e) => e.tournamentId === tournament.id && e.wantsPartner && e.status === 'pending_partner' && (input.categoryId === undefined || e.categoryId === input.categoryId))
      : [];
    const { items, ...rest } = page(asking, input);
    return {
      items: items.flatMap((entry) => {
        const player = db.players.find((p) => p.id === entry.playerIds[0]);
        const category = tournament.categories.find((c) => c.id === entry.categoryId);
        return player && category ? [{ entryId: entry.id, categoryId: category.id, categoryName: category.name, player: playerRef(db, player.id), rating: player.rating, area: player.area, askedAt: entry.createdAt }] : [];
      }),
      ...rest,
    };
  },

  addAtDesk: (input, ctx) => {
    const { db } = ctx;
    const { tournament, category } = categoryOf(db, input.categoryId);
    if (tournament.id !== input.tournamentId) fail('not_found', 'This category is not part of the tournament', 'categoryId');
    // Desk entries are taken after entries close, until the category's draw is confirmed (ORG-029).
    if (isDrawConfirmed(ctx, category.id) || db.ties.some((t) => t.tournamentId === tournament.id)) fail('invalid_state', 'The draw is confirmed: no more entries');
    const isTeam = category.discipline === 'team';
    // The organiser tags existing accounts (verified, or made by the organiser and not yet verified): never a new one.
    const count = input.playerIds?.length ?? input.players.length;
    if (isTeam ? !input.teamName : count === 0) fail('validation', isTeam ? 'Give the team a name' : 'Give at least one player', isTeam ? 'teamName' : 'players');
    if (!isTeam && count !== (category.discipline === 'singles' ? 1 : 2)) fail('validation', 'Give every player of the entry', 'players');
    const players = isTeam
      ? []
      : input.playerIds
        ? input.playerIds.map((id) => need(db.players.find((p) => p.id === id && !db.contacts.some((c) => c.playerId === id && c.isArchived === true)), 'player'))
        : input.players.map((person) => need(db.players.find((p) => db.contacts.some((c) => c.playerId === p.id && c.mobile === person.mobile)), 'player account with this mobile'));
    if (new Set(players.map((p) => p.id)).size !== players.length) fail('validation', 'Pick two different players', 'players');
    if (players.some((p) => hasEntryIn(db, p.id, category.id))) fail('duplicate_entry', 'One of these players is already entered in this category', 'players');
    // ORG-029 step 6: a desk entry may go past the limit, unless the tournament closes a full category.
    if (formOf(db, tournament.id).controls.whenFull === 'close' && isCategoryFull(db, { tournamentId: tournament.id, categoryId: category.id })) fail('category_full', 'This category is full and set to close when full', 'categoryId');
    // ORG-077 step 4: a rule may be set aside at the desk only as a confirmed, logged exception.
    const reason = ineligibility(db, category.id, players.map((p) => p.id));
    if (reason && !input.allowException) fail('not_eligible', 'This category does not admit this entry: confirm an exception to take it', 'players', { reason });
    const fields = { tournamentId: tournament.id, categoryId: category.id, status: 'pending_payment' as const };
    const entry = isTeam && input.teamName ? newTeamEntry(ctx, fields, input.teamName, null, false).entry : newEntry(ctx, { ...fields, playerIds: players.map((p) => p.id), teamId: null });
    audit(ctx, 'entry_add', { tournamentId: tournament.id, entryId: entry.id, reason: reason ? `Eligibility exception: ${reason}` : null, after: { isPaidAtDesk: input.isPaidAtDesk, ...(reason ? { exception: reason } : {}) } });
    if (input.isPaidAtDesk) {
      capture(ctx, entry, 'desk', null);
      // Paid at the desk is confirmed by the organiser who took it: no second review.
      if (entry.status !== 'confirmed') confirmEntry(ctx, entry);
    }
    emitPlaces(ctx, entry);
    return entryView(ctx, entry);
  },

  edit: (input, ctx) => {
    const { db } = ctx;
    const entry = entryOf(db, input.entryId);
    if (isOver(entry)) fail('invalid_state', 'This entry is withdrawn or rejected');
    const before = { status: entry.status, playerIds: [...entry.playerIds] };
    if (input.partner) {
      const { category } = categoryOf(db, entry.categoryId);
      if (category.discipline === 'singles' || category.discipline === 'team') fail('validation', 'This entry has no partner', 'partner');
      const [first] = entry.playerIds;
      const partner = findOrCreatePlayer(ctx, input.partner, category.eligibility === 'women' ? 'F' : 'M');
      if (!first || partner.id === first) fail('validation', 'The partner needs their own mobile number', 'partner.mobile');
      if (hasEntryIn(db, partner.id, entry.categoryId, entry.id)) fail('duplicate_entry', `${partner.name} is already entered in this category`, 'partner');
      const reason = ineligibility(db, entry.categoryId, [first, partner.id]);
      if (reason) fail('validation', 'This category does not admit this pair', 'partner', { reason });
      entry.playerIds = [first, partner.id];
      entry.partnerInvite = null;
      entry.wantsPartner = false;
      if (entry.status === 'pending_partner') admit(ctx, entry);
    }
    if (input.status === 'withdrawn') {
      // ORG-067 step 5: withdrawing from a category in play needs its reason (injury, retired, no-show).
      if (!input.reason?.trim() && db.matches.some((m) => notStarted(m) && m.sides.some((s) => s.entryId === entry.id))) fail('validation', 'Give the reason for the withdrawal', 'reason');
      withdrawEntry(ctx, entry, 'withdrawn', input.reason ?? 'Withdrawn by the organiser', input.refund ? 'full' : 'none');
      audit(ctx, 'entry_withdraw', { tournamentId: entry.tournamentId, entryId: entry.id, reason: input.reason ?? null });
    } else if (input.status === 'waitlist' && entry.status !== 'waitlist') {
      setStatus(ctx, entry, 'waitlist');
    } else if (input.status === 'confirmed' && entry.status !== 'confirmed') {
      if (entry.status === 'pending_payment') fail('invalid_state', 'The fee is not paid yet');
      if (entry.status === 'waitlist' && isCategoryFull(db, entry)) fail('category_full', 'This category has no free place');
      confirmEntry(ctx, entry);
    }
    entry.updatedAt = ctx.at;
    audit(ctx, 'entry_edit', { tournamentId: entry.tournamentId, entryId: entry.id, reason: input.reason ?? null, before, after: { status: entry.status, playerIds: entry.playerIds } });
    emitPlaces(ctx, entry);
    emitReviews(ctx);
    return entryView(ctx, entry);
  },

  decide: (input, ctx) => {
    if (input.decision === 'reject' && !input.reason) fail('validation', 'Give the reason for the rejection', 'reason');
    const decided: View[] = [];
    const failed: { entryId: string; error: ApiError }[] = [];
    for (const entryId of input.entryIds) {
      try {
        const entry = entryOf(ctx.db, entryId);
        decide(ctx, entry, input.decision, input.reason ?? '');
        decided.push(entryView(ctx, entry));
      } catch (error) {
        // Each entry is decided by itself: a guard that refuses one changes nothing for it and the rest go on.
        if (!(error instanceof Fail)) throw error;
        failed.push({ entryId, error: error.error });
      }
    }
    return { decided, failed };
  },

  promote: (input, ctx) => {
    const { db } = ctx;
    const entry = entryOf(db, input.entryId);
    if (entry.status !== 'waitlist') fail('invalid_state', 'This entry is not on the waitlist');
    const { category } = categoryOf(db, entry.categoryId);
    const counted = placeEntries(db, entry.tournamentId);
    if (places(counted, [limitOf(category)]).total.left === 0) fail('category_full', 'This category has no free place');
    // D-18: the place goes to the first complete entry; one whose partner hold ended waits for its partner.
    if (isHoldEnded(db, entry)) fail('invalid_state', 'The partner has not confirmed: change the partner first');
    if (promotions(counted, limitOf(category))[0] !== entry.id) fail('invalid_state', 'Another entry is first on the waitlist');
    const { controls } = formOf(db, entry.tournamentId);
    if (controls.collectsFee && category.feePaise > 0 && !paymentOf(db, entry)) setStatus(ctx, entry, 'pending_payment');
    else if (entry.partnerInvite && entry.partnerInvite.confirmedAt === null) fail('invalid_state', 'The partner has not confirmed: change the partner first');
    else admit(ctx, entry);
    audit(ctx, 'waitlist_promote', { tournamentId: entry.tournamentId, entryId: entry.id });
    emitPlaces(ctx, entry);
    emitReviews(ctx);
    return entryView(ctx, entry);
  },

  pair: (input, ctx) => {
    const { db } = ctx;
    const [entry, other] = [entryOf(db, input.entryId), entryOf(db, input.partnerEntryId)];
    const isSeeking = (e: Entry) => e.wantsPartner && e.status === 'pending_partner' && e.playerIds.length === 1;
    if (entry.id === other.id || entry.categoryId !== other.categoryId || !isSeeking(entry) || !isSeeking(other)) fail('invalid_state', 'Both players must be asking for a partner in the same category');
    if (isDrawConfirmed(ctx, entry.categoryId)) fail('invalid_state', 'The draw is confirmed');
    const reason = ineligibility(db, entry.categoryId, [...entry.playerIds, ...other.playerIds]);
    if (reason) fail('not_eligible', 'This category does not admit this pair', undefined, { reason });
    // The second entry is withdrawn into the first; the fee it paid goes back in full.
    withdrawEntry(ctx, other, 'withdrawn', 'Paired by the organiser', 'full');
    entry.playerIds = [...entry.playerIds, ...other.playerIds];
    entry.wantsPartner = false;
    admit(ctx, entry);
    audit(ctx, 'entry_edit', { tournamentId: entry.tournamentId, entryId: entry.id, after: { pairedWith: other.id } });
    emitPlaces(ctx, entry);
    emitReviews(ctx);
    return entryView(ctx, entry);
  },

  listReviews: (input, ctx) => {
    const { db } = ctx;
    type Item = z.input<typeof ReviewItemSchema>;
    const inScope = (tournamentId: string) => input.tournamentId === undefined || tournamentId === input.tournamentId;
    const waiting = db.entries.filter((e) => e.status === 'pending_review' && inScope(e.tournamentId)).map((entry): Item => {
      const { tournament, category } = categoryOf(db, entry.categoryId);
      return {
        kind: entry.teamId ? 'team' : 'entry',
        entryId: entry.id,
        teamId: entry.teamId,
        tieId: null,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        categoryName: category.name,
        names: entry.teamId ? [entryName(db, entry)] : entry.playerIds.map((id) => playerOf(db, id).name),
        opponentName: null,
        amountPaise: feeAt(category, ctx.now),
        at: entry.updatedAt,
      };
    });
    // C-25: a submitted lineup is valid at once; it is listed for oversight until its tie starts.
    const lineups = db.lineups.flatMap((lineup): Item[] => {
      const tie = db.ties.find((t) => t.id === lineup.tieId);
      if (!tie || !inScope(tie.tournamentId) || ctx.now >= Date.parse(tie.startsAt) || lineup.rejectedAt !== null || lineup.approvedAt !== null) return [];
      const opponent = teamRef(db, tie.teamAId === lineup.teamId ? tie.teamBId : tie.teamAId);
      return [
        {
          kind: 'lineup',
          entryId: null,
          teamId: lineup.teamId,
          tieId: tie.id,
          tournamentId: tie.tournamentId,
          tournamentName: tournamentOf(db, tie.tournamentId).name,
          categoryName: null,
          names: [teamRef(db, lineup.teamId)?.name ?? ''],
          opponentName: opponent?.name ?? null,
          amountPaise: 0,
          at: lineup.submittedAt,
        },
      ];
    });
    return page([...waiting, ...lineups].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), input);
  },

  resendPartnerLink: (input, ctx) => {
    const entry = requireEntry(ctx, input.entryId);
    resendPartnerLink(ctx, entry);
    return entryView(ctx, entry);
  },

  checkIn: (input, ctx) => {
    const entry = entryOf(ctx.db, input.entryId);
    if (isOver(entry)) fail('invalid_state', 'This entry is withdrawn or rejected');
    // Safe to repeat: present today stays present, and nothing is logged twice.
    if (isCheckedIn(ctx, entry) === input.isPresent) return entryView(ctx, entry);
    const before = { checkedInAt: entry.checkedInAt };
    entry.checkedInAt = input.isPresent ? ctx.at : null;
    entry.updatedAt = ctx.at;
    audit(ctx, 'check_in', { tournamentId: entry.tournamentId, entryId: entry.id, teamId: entry.teamId, before, after: { isPresent: input.isPresent } });
    emit(ctx, channels.organiserToday, { type: 'board' });
    emit(ctx, channels.tournament(entry.tournamentId), { type: 'updated', tournamentId: entry.tournamentId });
    return entryView(ctx, entry);
  },

  getSummary: (input, ctx) => {
    const { db } = ctx;
    // C-28: one tournament, or every tournament that is still open (not completed, not cancelled).
    const scope = input.tournamentId ? [tournamentOf(db, input.tournamentId)] : db.tournaments.filter((t) => t.publishedAt !== null && (t.status === 'upcoming' || t.status === 'live'));
    return {
      money: moneyTotals(db.payments, scope.map((t) => t.id)),
      places: scope.flatMap((tournament) => {
        const counted = places(placeEntries(db, tournament.id), tournament.categories.map(limitOf)).byCategory;
        return tournament.categories.flatMap((category) => {
          const place = counted[category.id];
          return place ? [{ tournamentId: tournament.id, categoryId: category.id, tournamentName: tournament.name, categoryName: category.name, places: place }] : [];
        });
      }),
      reviewCount: db.entries.filter((e) => e.status === 'pending_review' && scope.some((t) => t.id === e.tournamentId)).length,
    };
  },
};
