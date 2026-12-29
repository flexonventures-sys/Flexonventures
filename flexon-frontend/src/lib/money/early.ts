/**
 * Production: the fee of an entry made at an instant: the early fee up to and including its last day at the venue
 * (India, no daylight saving), else the category's fee. Pure: the time comes in.
 */
export function feeAt(category: { feePaise: number; earlyFee?: { feePaise: number; until: string } | null | undefined }, at: string | number): number {
  const early = category.earlyFee;
  if (!early) return category.feePaise;
  const day = new Date((typeof at === 'number' ? at : Date.parse(at)) + 330 * 60_000).toISOString().slice(0, 10);
  return day <= early.until ? early.feePaise : category.feePaise;
}
