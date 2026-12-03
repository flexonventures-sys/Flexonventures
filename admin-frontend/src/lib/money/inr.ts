import type { InrFormatOptions } from '@/contract/rules';

const RUPEE = '₹';
const LAKH = 100_000;
const CRORE = 10_000_000;

/** Indian digit grouping: the last three digits, then pairs ("1,23,45,678"). */
function group(rupees: number): string {
  const digits = String(rupees);
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${head},${digits.slice(-3)}`;
}

/**
 * Paise as rupees in the Indian format: "₹1,400", "₹1,34,400". Paise are
 * written only when there are any ("₹3,171.84"), or never with `wholeRupees`.
 */
export function formatInr(paise: number, options: InrFormatOptions = {}): string {
  const sign = paise < 0 ? '-' : '';
  const amount = Math.abs(paise);
  if (options.wholeRupees) return `${sign}${RUPEE}${group(Math.round(amount / 100))}`;
  const rest = amount % 100;
  const fraction = rest === 0 ? '' : `.${String(rest).padStart(2, '0')}`;
  return `${sign}${RUPEE}${group(Math.floor(amount / 100))}${fraction}`;
}

/** Hundredths as a short decimal: 134 is "1.34", 150 is "1.5", 100 is "1". */
function short(hundredths: number): string {
  const whole = group(Math.floor(hundredths / 100));
  const rest = hundredths % 100;
  if (rest === 0) return whole;
  return `${whole}.${rest % 10 === 0 ? rest / 10 : String(rest).padStart(2, '0')}`;
}

/**
 * A short amount for tiles: whole rupees below one lakh ("₹3,172"), then lakh
 * ("₹1.34L") and crore ("₹1.25Cr") to two decimals.
 */
export function formatInrShort(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const rupees = Math.round(Math.abs(paise) / 100);
  if (rupees < LAKH) return `${sign}${RUPEE}${group(rupees)}`;
  const lakhs = Math.round(rupees / (LAKH / 100));
  if (lakhs < 100 * 100) return `${sign}${RUPEE}${short(lakhs)}L`;
  return `${sign}${RUPEE}${short(Math.round(rupees / (CRORE / 100)))}Cr`;
}
