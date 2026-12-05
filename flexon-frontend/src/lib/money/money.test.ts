import type { MoneyPayment } from '@/contract/rules';

import { gen } from '../testing/generate';

import { formatInr, formatInrShort, gatewayFee, gstSplit, moneyTotals, refundDue, teamFeeState } from './index';

const payment = (tournamentId: string, amountPaise: number, over: Partial<MoneyPayment> = {}): MoneyPayment => ({
  tournamentId,
  amountPaise,
  gatewayFeePaise: 0,
  refundedPaise: 0,
  ...over,
});

describe('gatewayFee: Razorpay estimate, 2% plus 18% GST on the fee', () => {
  it('keeps ₹33.04 of a ₹1,400 payment: ₹28 fee and ₹5.04 GST', () => {
    expect(gatewayFee(140_000)).toEqual({ feePaise: 2_800, gstPaise: 504, totalPaise: 3_304 });
  });

  it('adds up to the prototype tile: 96 payments of ₹1,400 cost ₹3,171.84 (C-28)', () => {
    expect(gatewayFee(140_000).totalPaise * 96).toBe(317_184);
  });

  it('takes another rate from the settings', () => {
    expect(gatewayFee(140_000, { feeBps: 300, gstBps: 0 })).toEqual({
      feePaise: 4_200,
      gstPaise: 0,
      totalPaise: 4_200,
    });
  });

  it('rounds half a paisa up, fee first, then GST on the rounded fee', () => {
    // 2% of 125 paise is 2.5 paise; 18% of 3 paise is 0.54 paise.
    expect(gatewayFee(125)).toEqual({ feePaise: 3, gstPaise: 1, totalPaise: 4 });
    // 2% of 120 paise is 2.4 paise; 18% of 2 paise is 0.36 paise.
    expect(gatewayFee(120)).toEqual({ feePaise: 2, gstPaise: 0, totalPaise: 2 });
  });

  it('is nothing for a free entry', () => {
    expect(gatewayFee(0)).toEqual({ feePaise: 0, gstPaise: 0, totalPaise: 0 });
  });
});

describe('gstSplit: a GST-inclusive price on the invoice', () => {
  it('splits ₹1,180 at 18% into ₹1,000 plus ₹90 CGST and ₹90 SGST', () => {
    expect(gstSplit(118_000)).toEqual({
      taxablePaise: 100_000,
      cgstPaise: 9_000,
      sgstPaise: 9_000,
      igstPaise: 0,
      gstPaise: 18_000,
    });
  });

  it('splits the ₹1,400 entry fee: ₹1,186.44 plus ₹106.78 and ₹106.78', () => {
    expect(gstSplit(140_000)).toEqual({
      taxablePaise: 118_644,
      cgstPaise: 10_678,
      sgstPaise: 10_678,
      igstPaise: 0,
      gstPaise: 21_356,
    });
  });

  it('charges IGST alone for a buyer in another state', () => {
    expect(gstSplit(140_000, { interState: true })).toEqual({
      taxablePaise: 118_644,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 21_356,
      gstPaise: 21_356,
    });
  });

  it('takes another rate: 5% of ₹1,050 is ₹50', () => {
    expect(gstSplit(105_000, { gstBps: 500 })).toMatchObject({ taxablePaise: 100_000, gstPaise: 5_000 });
  });

  it('has no tax at a zero rate', () => {
    expect(gstSplit(140_000, { gstBps: 0 })).toMatchObject({ taxablePaise: 140_000, gstPaise: 0 });
  });

  it('always adds back up to the price, with CGST equal to SGST', () => {
    const g = gen(11);
    for (let i = 0; i < 500; i++) {
      const price = g.int(0, 5_000_000);
      const interState = g.next() < 0.5;
      const split = gstSplit(price, { gstBps: g.pick([0, 500, 1200, 1800, 2800]), interState });
      expect(split.taxablePaise + split.gstPaise).toBe(price);
      expect(split.cgstPaise + split.sgstPaise + split.igstPaise).toBe(split.gstPaise);
      expect(split.cgstPaise).toBe(split.sgstPaise);
      if (interState) expect(split.cgstPaise).toBe(0);
      else expect(split.igstPaise).toBe(0);
    }
  });
});

describe('moneyTotals: the Entries tiles for a scope (C-28)', () => {
  const kolkata = Array.from({ length: 96 }, () => payment('kol', 140_000, { gatewayFeePaise: 3_304 }));
  const diwali = [
    payment('diw', 160_000, { gatewayFeePaise: 3_776 }),
    payment('diw', 160_000, { gatewayFeePaise: 3_776, refundedPaise: 160_000 }),
    payment('diw', 160_000, { gatewayFeePaise: 0, refundedPaise: 40_000 }),
  ];

  it('gives the prototype figures for the Kolkata Open alone: ₹1,34,400 collected, ₹3,171.84 in fees', () => {
    expect(moneyTotals([...kolkata, ...diwali], ['kol'])).toEqual({
      collectedPaise: 13_440_000,
      gatewayFeesPaise: 317_184,
      refundedPaise: 0,
    });
  });

  it('adds up refunds, whatever their amounts (the prototype counted ₹1,400 each)', () => {
    expect(moneyTotals(diwali, ['diw'])).toEqual({
      collectedPaise: 480_000,
      gatewayFeesPaise: 7_552,
      refundedPaise: 200_000,
    });
  });

  it('covers several tournaments at once', () => {
    expect(moneyTotals([...kolkata, ...diwali], ['kol', 'diw']).collectedPaise).toBe(13_920_000);
  });

  it('covers every payment it is given when no scope is named', () => {
    expect(moneyTotals([...kolkata, ...diwali]).collectedPaise).toBe(13_920_000);
  });

  it('is zero for a scope with no tournaments or no payments', () => {
    const zero = { collectedPaise: 0, gatewayFeesPaise: 0, refundedPaise: 0 };
    expect(moneyTotals(kolkata, [])).toEqual(zero);
    expect(moneyTotals(kolkata, ['other'])).toEqual(zero);
    expect(moneyTotals([])).toEqual(zero);
  });
});

describe('refundDue: what the tournament policy gives back', () => {
  const closesAt = '2026-10-18T23:59:59+05:30';
  const paid = { amountPaise: 140_000, refundedPaise: 0 };

  it('"until entries close": the whole fee before the closing time', () => {
    expect(refundDue('until_close', paid, '2026-10-18T23:59:58+05:30', closesAt)).toEqual({
      mode: 'full',
      duePaise: 140_000,
      maxPaise: 140_000,
    });
  });

  it('"until entries close": nothing by rule from the closing time on', () => {
    expect(refundDue('until_close', paid, closesAt, closesAt)).toEqual({
      mode: 'none',
      duePaise: 0,
      maxPaise: 140_000,
    });
  });

  it('"organiser decides": nothing is owed by rule, up to the whole fee may be given', () => {
    expect(refundDue('organiser_decides', paid, '2026-10-01T10:00:00+05:30', closesAt)).toEqual({
      mode: 'organiser_decides',
      duePaise: 0,
      maxPaise: 140_000,
    });
  });

  it('"no refunds": nothing', () => {
    expect(refundDue('none', paid, '2026-10-01T10:00:00+05:30', closesAt)).toEqual({
      mode: 'none',
      duePaise: 0,
      maxPaise: 140_000,
    });
  });

  it('gives back only what has not been refunded yet', () => {
    const part = { amountPaise: 140_000, refundedPaise: 40_000 };
    expect(refundDue('until_close', part, '2026-10-01T10:00:00+05:30', closesAt)).toEqual({
      mode: 'full',
      duePaise: 100_000,
      maxPaise: 100_000,
    });
  });

  it('gives nothing once the payment is fully refunded, whatever the policy', () => {
    const done = { amountPaise: 140_000, refundedPaise: 140_000 };
    const none = { mode: 'none', duePaise: 0, maxPaise: 0 };
    expect(refundDue('until_close', done, '2026-10-01T10:00:00+05:30', closesAt)).toEqual(none);
    expect(refundDue('organiser_decides', done, '2026-10-01T10:00:00+05:30', closesAt)).toEqual(none);
    expect(refundDue('until_close', { amountPaise: 100, refundedPaise: 500 }, closesAt, closesAt)).toEqual(none);
  });
});

describe('teamFeeState (audit question 17): due before the first tie', () => {
  const firstTie = '2026-11-08T16:00:00+05:30';

  it('is paid once the fee is paid, before or after the first tie', () => {
    expect(teamFeeState(true, '2026-11-01T10:00:00+05:30', firstTie)).toBe('paid');
    expect(teamFeeState(true, '2026-11-09T10:00:00+05:30', firstTie)).toBe('paid');
  });

  it('is due while unpaid before the first tie', () => {
    expect(teamFeeState(false, '2026-11-08T15:59:59+05:30', firstTie)).toBe('due');
  });

  it('is overdue from the start of the first tie', () => {
    expect(teamFeeState(false, firstTie, firstTie)).toBe('overdue');
  });

  it('is due while the team has no fixtures yet', () => {
    expect(teamFeeState(false, '2026-11-01T10:00:00+05:30', null)).toBe('due');
  });
});

describe('formatInr', () => {
  it.each([
    [140_000, '₹1,400'],
    [0, '₹0'],
    [99_900, '₹999'],
    [100_000, '₹1,000'],
    [13_440_000, '₹1,34,400'],
    [1_234_567_800, '₹1,23,45,678'],
    [317_184, '₹3,171.84'],
    [50, '₹0.50'],
    [140_005, '₹1,400.05'],
  ])('writes %i paise as %s', (paise, text) => {
    expect(formatInr(paise)).toBe(text);
  });

  it('rounds to whole rupees when asked: fees of ₹3,171.84 show as ₹3,172', () => {
    expect(formatInr(317_184, { wholeRupees: true })).toBe('₹3,172');
    expect(formatInr(317_149, { wholeRupees: true })).toBe('₹3,171');
    expect(formatInr(99_950, { wholeRupees: true })).toBe('₹1,000');
  });

  it('puts the minus sign before the rupee sign', () => {
    expect(formatInr(-50_000)).toBe('-₹500');
    expect(formatInr(-50)).toBe('-₹0.50');
  });
});

describe('formatInrShort: lakh and crore for the tiles', () => {
  it.each([
    [13_440_000, '₹1.34L'],
    [10_000_000, '₹1L'],
    [15_000_000, '₹1.5L'],
    [10_050_000, '₹1.01L'],
    [9_999_900, '₹99,999'],
    [140_000, '₹1,400'],
    [317_184, '₹3,172'],
    [0, '₹0'],
    [999_999_900, '₹1Cr'],
    [1_000_000_000, '₹1Cr'],
    [1_250_000_000, '₹1.25Cr'],
    [12_500_000_000, '₹12.5Cr'],
    [9_999_950, '₹1L'],
  ])('writes %i paise as %s', (paise, text) => {
    expect(formatInrShort(paise)).toBe(text);
  });

  it('keeps the minus sign', () => {
    expect(formatInrShort(-13_440_000)).toBe('-₹1.34L');
  });
});
