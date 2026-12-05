import type { PaymentsApi } from '../client';

import { NotImplemented } from './not-implemented';

/** Razorpay orders, verified payments, receipts, GST invoices and refunds. */
export const payments = {
  /**
   * Edge Function: `create-order`. One open order an entry (unique partial index on `orders(entry_id)` where `status
   * = 'created'`); creates the Razorpay order with the server key. Access: the entry's payer (own entry, own team),
   * or the organiser role. Realtime: none.
   */
  createOrder: () => {
    throw new NotImplemented('payments.createOrder');
  },
  /**
   * Tables: `orders`. Access: RLS: own rows (`created_by = auth.uid()`), or the organiser role. Realtime: none.
   */
  getOrder: () => {
    throw new NotImplemented('payments.getOrder');
  },
  /**
   * Razorpay Checkout in the browser with the order id and the method preselected, then Edge Function `verify-
   * payment` (signature check). The webhook `razorpay-webhook` is the source of truth: it inserts `payments` once
   * (unique on `gateway_payment_id`), moves the entry on and queues the receipt and invoice in `outbox`. Access: the
   * order's payer. Realtime: `organiser:entries` (`payment`); `team:{teamId}` (`fee`); `tournament:{tournamentId}`
   * (`places`).
   */
  pay: () => {
    throw new NotImplemented('payments.pay');
  },
  /**
   * Tables: `orders.status` (update to `cancelled` where `created`). Access: RLS: own rows. Realtime: none.
   */
  cancelOrder: () => {
    throw new NotImplemented('payments.cancelOrder');
  },
  /**
   * Tables: `payments`. Access: RLS: own rows (`paid_by = auth.uid()`), or the organiser role. Realtime:
   * `organiser:entries` (`payment`).
   */
  list: () => {
    throw new NotImplemented('payments.list');
  },
  /**
   * Tables: `payments`. Access: RLS as `list`. Realtime: none.
   */
  get: () => {
    throw new NotImplemented('payments.get');
  },
  /**
   * View: `receipts` over `payments`, `entries`, `tournaments`, `categories`. Access: RLS as `payments`. Realtime:
   * none.
   */
  getReceipt: () => {
    throw new NotImplemented('payments.getReceipt');
  },
  /**
   * Edge Function: `gst-invoice` (the money engine's `gstSplit`) over `payments`; the supplier from `settings`.
   * Access: the payer, or the organiser role. Realtime: none.
   */
  getInvoice: () => {
    throw new NotImplemented('payments.getInvoice');
  },
  /**
   * RPC: `record_desk_payment(entry_id)` inserts `payments` with the method `desk` and no gateway fee; writes
   * `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `organiser:entries` (`payment`).
   */
  recordDeskPayment: () => {
    throw new NotImplemented('payments.recordDeskPayment');
  },
  /**
   * Tables: `refunds`, `entries`. View `refund_views`. Access: RLS: own rows (`requested_by = auth.uid()` or own
   * payment), or the organiser role. Realtime: `organiser:entries` (`refund`).
   */
  listRefunds: () => {
    throw new NotImplemented('payments.listRefunds');
  },
  /**
   * Edge Function: `refund-quote` (the money engine's `refundDue` at `now()`). Access: the entry's payer, or the
   * organiser role. Realtime: none.
   */
  getRefundQuote: () => {
    throw new NotImplemented('payments.getRefundQuote');
  },
  /**
   * RPC: `request_refund(input)` checks the amount left and the policy, inserts `refunds`, sets `payments.status`;
   * writes `audit_log`. Access: the payer when the policy allows, or the organiser role. Realtime:
   * `organiser:entries` (`refund`).
   */
  requestRefund: () => {
    throw new NotImplemented('payments.requestRefund');
  },
  /**
   * Edge Function: `process-refund` calls Razorpay once (idempotency key: the refund id); the webhook sets the
   * refund to `processed` and raises `payments.refunded_paise`; writes `audit_log`; alerts the payer. Access:
   * organiser role (`is_organiser()`). Realtime: `organiser:entries` (`refund`); `alerts:{userId}`.
   */
  processRefund: () => {
    throw new NotImplemented('payments.processRefund');
  },
  /**
   * RPC: `decline_refund(id, reason)` sets the refund to `declined` and the payment back to `paid`; writes
   * `audit_log`; alerts the payer. Access: organiser role (`is_organiser()`). Realtime: `organiser:entries`
   * (`refund`); `alerts:{userId}`.
   */
  declineRefund: () => {
    throw new NotImplemented('payments.declineRefund');
  },
} satisfies PaymentsApi;
