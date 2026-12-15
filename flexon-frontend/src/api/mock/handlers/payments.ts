/** Payments (L-14, state machine 5): the Razorpay flow with no gateway behind it, receipts, GST invoices, refunds. */
import { type Entry, type Payment, type Refund, channels } from '../../../contract';
import { gstSplit, refundDue } from '../../../lib/money';
import { type Ctx, alertUsers, audit, categoryOf, emit, entryOf, fail, failKeeping, formOf, need, notify, page, requireEntry, tournamentOf } from '../ctx';
import { capture, isOver, leftOf, openOrder, openRefundOf, paymentOf, requestRefund } from '../domain/entries';
import { iso } from '../time';
import { entryName, isEntryPaid } from '../views';

import type { Handlers } from './types';

/** How long a payment the gateway has not answered stays pending before its capture arrives. */
const PENDING_MS = 20_000;

/** Player and owner: own. Organiser: any. */
const requirePayment = (ctx: Ctx, paymentId: string): { payment: Payment; entry: Entry } => {
  const payment = need(ctx.db.payments.find((p) => p.id === paymentId), 'payment');
  return { payment, entry: requireEntry(ctx, payment.entryId) };
};
const requireOrder = (ctx: Ctx, orderId: string) => {
  const order = need(ctx.db.orders.find((o) => o.id === orderId), 'order');
  return { order, entry: requireEntry(ctx, order.entryId) };
};
/** Who paid. A team owner is named as the organiser registered them (OWN-016), not by the account's first name. */
function payerName(ctx: Ctx, payment: Payment): string {
  const user = ctx.db.users.find((u) => u.id === payment.paidBy);
  const entry = ctx.db.entries.find((e) => e.id === payment.entryId);
  const owner = ctx.db.teams.find((t) => t.id === entry?.teamId)?.owner;
  const isOwner = owner !== undefined && owner !== null && (owner.userId === payment.paidBy || (user?.mobile !== undefined && user.mobile === owner.mobile));
  return isOwner ? owner.name : (user?.name ?? '');
}
const feeLine = (ctx: Ctx, entry: Entry) => `${categoryOf(ctx.db, entry.categoryId).category.name}: entry ${entry.number}`;
const refundView = (ctx: Ctx, refund: Refund) => ({ ...refund, names: [entryName(ctx.db, entryOf(ctx.db, refund.entryId))], tournamentName: tournamentOf(ctx.db, refund.tournamentId).name });
/** What withdrawing would give back now, by the tournament's refund policy. */
const dueOf = (ctx: Ctx, entry: Entry, payment: Payment | undefined) => {
  const { controls } = formOf(ctx.db, entry.tournamentId);
  const due = payment ? refundDue(controls.refundPolicy, payment, ctx.at, controls.closesAt) : { mode: 'none' as const, duePaise: 0, maxPaise: 0 };
  return { ...due, policy: controls.refundPolicy, entriesCloseAt: controls.closesAt };
};
/** An entry whose fee is still owed: an unpaid entry, or a team that is in with its fee due. */
const owesFee = (ctx: Ctx, entry: Entry) => !isOver(entry) && !isEntryPaid(ctx.db, entry) && (entry.status === 'pending_payment' || entry.teamId !== null);
/**
 * Production: a fee taken at the desk. Where entries are confirmed without paying online (no gateway yet), any
 * entry still in with an unpaid fee can be marked paid at the venue.
 */
const owesAtDesk = (ctx: Ctx, entry: Entry) => owesFee(ctx, entry) || (!isOver(entry) && !isEntryPaid(ctx.db, entry) && entry.status !== 'waitlist' && categoryOf(ctx.db, entry.categoryId).category.feePaise > 0);

export const payments: Handlers<'payments'> = {
  createOrder: (input, ctx) => {
    const entry = requireEntry(ctx, input.entryId);
    if (isEntryPaid(ctx.db, entry)) fail('conflict', 'This entry is already paid');
    if (!owesFee(ctx, entry)) fail('invalid_state', 'There is nothing to pay for this entry');
    return openOrder(ctx, entry);
  },

  getOrder: (input, ctx) => requireOrder(ctx, input.orderId).order,

  pay: (input, ctx) => {
    const { order, entry } = requireOrder(ctx, input.orderId);
    const paid = ctx.db.payments.find((p) => p.orderId === order.id);
    if (paid) return paid;
    if (order.status !== 'created') fail('invalid_state', 'This order is closed: start a new payment');
    if (ctx.db.runtime.pendingCaptures.some((p) => p.orderId === order.id)) fail('payment_pending', 'The payment is being confirmed: read the order again');
    const outcome = ctx.gateway.nextPayment;
    ctx.gateway.nextPayment = 'captured';
    if (outcome === 'failed') {
      order.status = 'failed';
      failKeeping('payment_failed', 'The payment did not go through. Nothing was charged.');
    }
    if (outcome === 'pending') {
      ctx.db.runtime.pendingCaptures.push({ orderId: order.id, method: input.method, at: iso(ctx.now + PENDING_MS) });
      failKeeping('payment_pending', 'The payment is being confirmed: read the order again');
    }
    return capture(ctx, entry, input.method, order);
  },

  cancelOrder: (input, ctx) => {
    const { order } = requireOrder(ctx, input.orderId);
    if (order.status === 'created' && !ctx.db.runtime.pendingCaptures.some((p) => p.orderId === order.id)) order.status = 'cancelled';
    return order;
  },

  list: (input, ctx) => {
    const found = ctx.db.payments
      .filter((p) => (input.tournamentId === undefined || p.tournamentId === input.tournamentId) && (input.status === undefined || p.status === input.status))
      .filter((p) => ctx.session?.role === 'organiser' || p.paidBy === ctx.session?.userId || ctx.session?.teamIds.some((id) => entryOf(ctx.db, p.entryId).teamId === id));
    return page(found.sort((a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt)), input);
  },

  get: (input, ctx) => requirePayment(ctx, input.paymentId).payment,

  getReceipt: (input, ctx) => {
    const { payment, entry } = requirePayment(ctx, input.paymentId);
    const { tournament, category } = categoryOf(ctx.db, entry.categoryId);
    return {
      receiptNumber: payment.receiptNumber,
      paymentId: payment.id,
      entryNumber: entry.number,
      paidByName: payerName(ctx, payment),
      tournamentName: tournament.name,
      categoryName: category.name,
      teamName: ctx.db.teams.find((t) => t.id === entry.teamId)?.name ?? null,
      lines: [{ description: feeLine(ctx, entry), amountPaise: payment.amountPaise }],
      totalPaise: payment.amountPaise,
      method: payment.method,
      paidAt: payment.paidAt,
    };
  },

  getInvoice: (input, ctx) => {
    const { payment, entry } = requirePayment(ctx, input.paymentId);
    // The fee is GST-inclusive: the money engine splits it into the taxable value, CGST and SGST.
    const split = gstSplit(payment.amountPaise, { gstBps: ctx.db.settings.payments.feeGstBasisPoints });
    return {
      invoiceNumber: payment.invoiceNumber,
      paymentId: payment.id,
      issuedAt: payment.paidAt,
      supplier: { name: ctx.db.settings.payments.accountName, gstin: null },
      recipientName: payerName(ctx, payment),
      lines: [{ description: feeLine(ctx, entry), amountPaise: payment.amountPaise, taxablePaise: split.taxablePaise, cgstPaise: split.cgstPaise, sgstPaise: split.sgstPaise, igstPaise: split.igstPaise }],
      totalPaise: payment.amountPaise,
    };
  },

  recordDeskPayment: (input, ctx) => {
    const entry = entryOf(ctx.db, input.entryId);
    if (!owesAtDesk(ctx, entry)) fail('invalid_state', 'There is nothing to pay for this entry');
    const payment = capture(ctx, entry, 'desk', null);
    audit(ctx, 'payment_desk', { tournamentId: entry.tournamentId, entryId: entry.id, paymentId: payment.id, after: { amountPaise: payment.amountPaise } });
    return payment;
  },

  listRefunds: (input, ctx) => {
    const found = ctx.db.refunds
      .filter((r) => (input.tournamentId === undefined || r.tournamentId === input.tournamentId) && (input.status === undefined || r.status === input.status))
      .filter((r) => ctx.session?.role === 'organiser' || r.requestedBy === ctx.session?.userId || ctx.db.payments.find((p) => p.id === r.paymentId)?.paidBy === ctx.session?.userId);
    const { items, ...rest } = page(found.sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt)), input);
    return { items: items.map((r) => refundView(ctx, r)), ...rest };
  },

  getRefundQuote: (input, ctx) => {
    const entry = requireEntry(ctx, input.entryId);
    const payment = paymentOf(ctx.db, entry);
    return { ...dueOf(ctx, entry, payment), entryId: entry.id, paymentId: payment?.id ?? null };
  },

  requestRefund: (input, ctx) => {
    const { payment, entry } = requirePayment(ctx, input.paymentId);
    if (openRefundOf(ctx.db, payment.id)) fail('invalid_state', 'This payment already has an open refund request');
    const due = dueOf(ctx, entry, payment);
    const isOrganiser = ctx.session?.role === 'organiser';
    // A player or owner may ask for what the policy gives; an organiser for anything up to what is left.
    if (!isOrganiser && due.mode === 'none') fail('refund_not_allowed', "The tournament's refund policy gives nothing back now");
    const amountPaise = input.amountPaise ?? (isOrganiser && due.mode !== 'full' ? due.maxPaise : due.duePaise);
    if (amountPaise > due.maxPaise || due.maxPaise === 0) fail('refund_not_allowed', 'That is more than is left of this payment', 'amountPaise', { maxPaise: due.maxPaise });
    return requestRefund(ctx, payment, amountPaise, input.reason);
  },

  processRefund: (input, ctx) => {
    const refund = need(ctx.db.refunds.find((r) => r.id === input.refundId), 'refund');
    if (refund.status === 'processed') return refund;
    if (refund.status === 'declined') fail('invalid_state', 'This refund request was declined');
    const payment = need(ctx.db.payments.find((p) => p.id === refund.paymentId), 'payment');
    const amountPaise = input.amountPaise ?? refund.amountPaise;
    if (amountPaise === 0) fail('validation', 'Give the amount to refund', 'amountPaise');
    if (amountPaise > leftOf(payment)) fail('refund_not_allowed', 'That is more than is left of this payment', 'amountPaise', { maxPaise: leftOf(payment) });
    const outcome = ctx.gateway.nextRefund;
    ctx.gateway.nextRefund = 'processed';
    // The gateway refused: the request stays open and can be sent again; the totals do not change.
    if (outcome === 'failed') fail('payment_failed', 'The refund did not go through. Try again.');
    Object.assign(refund, { amountPaise, status: 'processed', processedAt: ctx.at, gatewayRefundId: payment.method === 'desk' ? null : `rfnd_demo${refund.id.slice(-4)}` } satisfies Partial<Refund>);
    payment.refundedPaise += amountPaise;
    payment.status = leftOf(payment) === 0 ? 'refunded' : 'paid';
    audit(ctx, 'refund', { tournamentId: refund.tournamentId, entryId: refund.entryId, paymentId: payment.id, after: { amountPaise } });
    const payer = ctx.db.users.find((u) => u.id === payment.paidBy);
    if (payer?.mobile) notify(ctx, { kind: 'refund', channel: 'whatsapp', to: payer.mobile, entryId: refund.entryId, paymentId: payment.id });
    tellPayer(ctx, refund, payment);
    return refund;
  },

  declineRefund: (input, ctx) => {
    const refund = need(ctx.db.refunds.find((r) => r.id === input.refundId), 'refund');
    if (refund.status === 'declined') return refund;
    if (refund.status !== 'requested') fail('invalid_state', 'This refund was already sent');
    const payment = need(ctx.db.payments.find((p) => p.id === refund.paymentId), 'payment');
    refund.status = 'declined';
    refund.processedAt = ctx.at;
    payment.status = 'paid';
    audit(ctx, 'refund', { tournamentId: refund.tournamentId, entryId: refund.entryId, paymentId: payment.id, reason: input.reason, after: { declined: true } });
    tellPayer(ctx, refund, payment);
    return refund;
  },
};

function tellPayer(ctx: Ctx, refund: Refund, payment: Payment): void {
  const entry = entryOf(ctx.db, refund.entryId);
  alertUsers(ctx, [payment.paidBy], {
    audience: entry.teamId ? 'owner' : 'player',
    tournamentId: refund.tournamentId,
    categoryId: entry.categoryId,
    body: { kind: 'refund_update', entryId: entry.id, status: refund.status, amountPaise: refund.amountPaise },
    link: { type: 'entry', entryId: entry.id },
  });
  emit(ctx, channels.organiserEntries, { type: 'refund', refundId: refund.id });
}
