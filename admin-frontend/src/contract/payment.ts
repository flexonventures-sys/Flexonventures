import { z } from 'zod';

import { InstantSchema, PaiseSchema } from './common';
import { EntryViewSchema } from './entry';
import { CategoryIdSchema, EntryIdSchema, OrderIdSchema, PaymentIdSchema, RefundIdSchema, TournamentIdSchema, UserIdSchema } from './ids';
import { MoneySummarySchema, PlacesSchema, RefundDueSchema, RefundPolicySchema } from './rules';

/** The three rows of the Razorpay sheet (L-14). */
export const CheckoutMethodSchema = z.enum(['upi', 'card', 'netbanking']);
/** `desk` is a payment the organiser took by hand. */
export const PaymentMethodSchema = z.enum([...CheckoutMethodSchema.options, 'desk']);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const OrderStatusSchema = z.enum(['created', 'paid', 'failed', 'cancelled']);

/** One attempt to pay an entry's fee. `gatewayOrderId` is Razorpay's order id; no key or secret is ever here. */
export const OrderSchema = z.object({
  id: OrderIdSchema,
  entryId: EntryIdSchema,
  amountPaise: PaiseSchema,
  currency: z.literal('INR'),
  status: OrderStatusSchema,
  gatewayOrderId: z.string().nullable(),
  createdBy: UserIdSchema,
  createdAt: InstantSchema,
});
export type Order = z.infer<typeof OrderSchema>;

export const PaymentStatusSchema = z.enum(['paid', 'refund_pending', 'refunded']);

/** A verified payment. Receipt and invoice numbers are issued with it. */
export const PaymentSchema = z.object({
  id: PaymentIdSchema,
  orderId: OrderIdSchema.nullable(),
  entryId: EntryIdSchema,
  tournamentId: TournamentIdSchema,
  amountPaise: PaiseSchema,
  /** What the gateway kept: 2% plus GST on the fee; 0 for desk payments. */
  gatewayFeePaise: PaiseSchema,
  refundedPaise: PaiseSchema,
  method: PaymentMethodSchema,
  status: PaymentStatusSchema,
  gatewayPaymentId: z.string().nullable(),
  receiptNumber: z.string(),
  invoiceNumber: z.string(),
  paidBy: UserIdSchema,
  paidAt: InstantSchema,
});
export type Payment = z.infer<typeof PaymentSchema>;

export const PaymentFilterSchema = z.object({
  tournamentId: TournamentIdSchema.optional(),
  status: PaymentStatusSchema.optional(),
});

const LineSchema = z.object({ description: z.string(), amountPaise: PaiseSchema });

export const ReceiptSchema = z.object({
  receiptNumber: z.string(),
  paymentId: PaymentIdSchema,
  entryNumber: z.string(),
  paidByName: z.string(),
  tournamentName: z.string(),
  categoryName: z.string(),
  /** A league team's fee: the team it was paid for (OWN-016); null for other entries. */
  teamName: z.string().nullable(),
  lines: z.array(LineSchema),
  totalPaise: PaiseSchema,
  method: PaymentMethodSchema,
  paidAt: InstantSchema,
});

/** Tax amounts come from the money engine; `gstin` is null until Flexon supplies it. */
export const GstInvoiceSchema = z.object({
  invoiceNumber: z.string(),
  paymentId: PaymentIdSchema,
  issuedAt: InstantSchema,
  supplier: z.object({ name: z.string(), gstin: z.string().nullable() }),
  recipientName: z.string(),
  lines: z.array(
    LineSchema.extend({ taxablePaise: PaiseSchema, cgstPaise: PaiseSchema, sgstPaise: PaiseSchema, igstPaise: PaiseSchema }),
  ),
  totalPaise: PaiseSchema,
});

export const RefundStatusSchema = z.enum(['requested', 'processed', 'declined']);
export const RefundSchema = z.object({
  id: RefundIdSchema,
  paymentId: PaymentIdSchema,
  entryId: EntryIdSchema,
  tournamentId: TournamentIdSchema,
  amountPaise: PaiseSchema,
  reason: z.string().max(200),
  status: RefundStatusSchema,
  requestedBy: UserIdSchema,
  requestedAt: InstantSchema,
  processedAt: InstantSchema.nullable(),
  gatewayRefundId: z.string().nullable(),
});
export type Refund = z.infer<typeof RefundSchema>;

export const RefundViewSchema = RefundSchema.extend({ names: z.array(z.string()), tournamentName: z.string() });
export const RefundFilterSchema = z.object({
  tournamentId: TournamentIdSchema.optional(),
  status: RefundStatusSchema.optional(),
});

export const OrderRefInputSchema = z.object({ orderId: OrderIdSchema });
export const PaymentRefInputSchema = z.object({ paymentId: PaymentIdSchema });
/** `amountPaise` refunds part of what was asked for, or sets the amount of a request that has none ("organiser decides"). */
export const ProcessRefundInputSchema = z.object({ refundId: RefundIdSchema, amountPaise: PaiseSchema.optional() });
/**
 * What withdrawing an entry would give back right now, for the confirmation a player reads first: the money
 * engine's answer under the tournament's refund policy. `paymentId` is null for an entry that was never paid.
 */
export const RefundQuoteSchema = RefundDueSchema.extend({
  entryId: EntryIdSchema,
  paymentId: PaymentIdSchema.nullable(),
  policy: RefundPolicySchema,
  entriesCloseAt: InstantSchema,
});
export const DeclineRefundInputSchema = z.object({ refundId: RefundIdSchema, reason: z.string().min(3).max(200) });
/** The answer of the pay sheet (L-14): the chosen method. Failure and cancel come back as error codes. */
export const PayInputSchema = z.object({ orderId: OrderIdSchema, method: CheckoutMethodSchema });

/** What `entries.create` answers: the entry, and the order to pay when the tournament collects the fee. */
export const EntryCheckoutSchema = z.object({ entry: EntryViewSchema, order: OrderSchema.nullable() });
/** Without `amountPaise` the request is for what the tournament's refund policy gives. */
export const CreateRefundInputSchema = z.object({
  paymentId: PaymentIdSchema,
  amountPaise: PaiseSchema.optional(),
  reason: z.string().min(3).max(200),
});

/** C-28: the Entries tiles and bars for one tournament or for all open ones. */
export const MoneyScopeSchema = z.object({ tournamentId: TournamentIdSchema.optional() });
export const EntriesSummarySchema = z.object({
  money: MoneySummarySchema,
  places: z.array(
    z.object({
      tournamentId: TournamentIdSchema,
      categoryId: CategoryIdSchema,
      tournamentName: z.string(),
      categoryName: z.string(),
      places: PlacesSchema,
    }),
  ),
  reviewCount: z.number().int().min(0),
});
