import type {
  FeeState,
  GatewayFee,
  GatewayFeeOptions,
  GstSplit,
  GstSplitOptions,
  MoneyPayment,
  MoneySummary,
  RefundDue,
  RefundPolicy,
} from '@/contract/rules';

const BPS = 10_000;

/** Whole-number division, half rounded up. Money never touches a float. */
const divRound = (numerator: number, denominator: number) =>
  Math.floor((2 * numerator + denominator) / (2 * denominator));

/**
 * What the gateway keeps of one payment: 2% of the amount plus 18% GST on that
 * fee (proposal §18, "2% + GST a payment"). An estimate for the pay sheet and
 * the mock; the real figure comes from the gateway's payment record.
 */
export function gatewayFee(amountPaise: number, options: GatewayFeeOptions = {}): GatewayFee {
  const feePaise = divRound(amountPaise * (options.feeBps ?? 200), BPS);
  const gstPaise = divRound(feePaise * (options.gstBps ?? 1800), BPS);
  return { feePaise, gstPaise, totalPaise: feePaise + gstPaise };
}

/**
 * Splits a GST-inclusive price for the invoice. Inside one state the tax is
 * CGST plus SGST, always equal; across states it is IGST. The taxable value is
 * what is left, so the parts always add back up to the price.
 */
export function gstSplit(inclusivePaise: number, options: GstSplitOptions = {}): GstSplit {
  const gstBps = options.gstBps ?? 1800;
  if (options.interState) {
    const igstPaise = divRound(inclusivePaise * gstBps, BPS + gstBps);
    return {
      taxablePaise: inclusivePaise - igstPaise,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise,
      gstPaise: igstPaise,
    };
  }
  const half = divRound(inclusivePaise * gstBps, 2 * (BPS + gstBps));
  return {
    taxablePaise: inclusivePaise - 2 * half,
    cgstPaise: half,
    sgstPaise: half,
    igstPaise: 0,
    gstPaise: 2 * half,
  };
}

/**
 * The Entries tiles (C-28): collected, gateway fees and refunds, summed from
 * the payments of the chosen tournaments. No scope means every payment given.
 */
export function moneyTotals(
  payments: readonly MoneyPayment[],
  tournamentIds?: readonly string[],
): MoneySummary {
  const totals: MoneySummary = { collectedPaise: 0, gatewayFeesPaise: 0, refundedPaise: 0 };
  for (const payment of payments) {
    if (tournamentIds && !tournamentIds.includes(payment.tournamentId)) continue;
    totals.collectedPaise += payment.amountPaise;
    totals.gatewayFeesPaise += payment.gatewayFeePaise;
    totals.refundedPaise += payment.refundedPaise;
  }
  return totals;
}

/**
 * What a withdrawal gets back under the tournament's refund policy. "Full
 * refund until entries close" pays the rest of the fee before the closing
 * time and nothing after it; "Organiser decides" owes nothing by rule and
 * leaves the amount to the organiser; "No refunds" pays nothing.
 */
export function refundDue(
  policy: RefundPolicy,
  payment: Pick<MoneyPayment, 'amountPaise' | 'refundedPaise'>,
  now: string,
  entriesCloseAt: string,
): RefundDue {
  const maxPaise = Math.max(0, payment.amountPaise - payment.refundedPaise);
  if (maxPaise === 0) return { mode: 'none', duePaise: 0, maxPaise };
  if (policy === 'organiser_decides') return { mode: 'organiser_decides', duePaise: 0, maxPaise };
  if (policy === 'until_close' && Date.parse(now) < Date.parse(entriesCloseAt)) {
    return { mode: 'full', duePaise: maxPaise, maxPaise };
  }
  return { mode: 'none', duePaise: 0, maxPaise };
}

/**
 * A team's league fee (audit question 17): due before the first tie. Unpaid
 * at the start of the first tie it is overdue, which shows a banner to the
 * owner and a flag to the organiser. Nothing is blocked.
 */
export function teamFeeState(paid: boolean, now: string, firstTieStart: string | null): FeeState {
  if (paid) return 'paid';
  if (firstTieStart === null) return 'due';
  return Date.parse(now) < Date.parse(firstTieStart) ? 'due' : 'overdue';
}
