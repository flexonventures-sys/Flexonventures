/** ORG-073: a tournament's entries and form answers as a CSV file. Rupees with two decimals, times at the venue. */
import type { FormFieldKey } from '@/contract';
import { oc } from '@/copy/organiser-create';

type EntryRow = {
  number: string;
  categoryName: string;
  players: readonly { name: string }[];
  teamName: string | null;
  status: string;
  feePaise: number;
  paidAt: string | null;
  isPaidAtDesk: boolean;
  createdAt: string;
  answers: Readonly<Record<string, string>>;
};
type FormLike = {
  fields: readonly { key: FormFieldKey; state: string }[];
  questions: readonly { id: string; label: string }[];
};

/** SEC-10: a cell starting with = + - @ tab or CR would run as a formula in a spreadsheet; a leading ' keeps it text. */
const safe = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
const quote = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
const cell = (value: string) => quote(safe(value));
/** "2026-10-24 15:00", venue time (IST, no daylight saving). */
export const venueStamp = (instant: string) =>
  new Date(Date.parse(instant) + 330 * 60_000).toISOString().slice(0, 16).replace('T', ' ');
export const rupeesCell = (paise: number) => (paise / 100).toFixed(2);

const SKIP = new Set<FormFieldKey>(['name', 'rules']);

export function entriesCsv(entries: readonly EntryRow[], form: FormLike): string {
  const fields = form.fields.filter((f) => f.state !== 'off' && !SKIP.has(f.key));
  const head = [
    'Entry',
    'Category',
    'Players',
    'Team',
    'Status',
    'Fee (₹)',
    'Paid at',
    'Paid at the desk',
    'Entered at',
    ...fields.map((f) => oc.form.fieldNames[f.key]),
    ...form.questions.map((q) => q.label),
  ];
  const rows = entries.map((e) => [
    e.number,
    e.categoryName,
    e.players.map((p) => p.name).join(' / '),
    e.teamName ?? '',
    e.status.replace(/_/g, ' '),
    rupeesCell(e.feePaise),
    e.paidAt ? venueStamp(e.paidAt) : '',
    e.isPaidAtDesk ? 'yes' : 'no',
    venueStamp(e.createdAt),
    ...fields.map((f) => e.answers[f.key] ?? ''),
    ...form.questions.map((q) => e.answers[q.id] ?? ''),
  ]);
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
