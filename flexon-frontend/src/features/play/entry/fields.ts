/** Entry step 2 from the organiser's form (C-34): which fields show, what they check, and the prefill. */
import { entryCopy } from '@/copy/play-match';
import type { FormFieldKey, MyProfile, RegistrationForm } from '@/contract';

/** The form fields drawn in step 2 besides name and mobile; partner, team and rules have steps of their own. */
export const DETAIL_KEYS = ['email', 'dob', 'gender', 'dupr', 'tshirt', 'club', 'emergency', 'photo'] as const satisfies readonly FormFieldKey[];
export type DetailKey = (typeof DETAIL_KEYS)[number];

export type ShownField = { key: string; label: string; required: boolean; kind: DetailKey | 'question'; options: readonly string[] };

export function shownFields(form: RegistrationForm): ShownField[] {
  const fields = DETAIL_KEYS.flatMap((key) => {
    const f = form.fields.find((x) => x.key === key);
    return f && f.state !== 'off' ? [{ key, label: entryCopy.fields[key], required: f.state === 'required', kind: key, options: [] }] : [];
  });
  const questions = form.questions.map((q) => ({ key: q.id, label: q.label, required: q.isRequired, kind: 'question' as const, options: q.answerType === 'list' ? q.options : [] }));
  return [...fields, ...questions];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOB = /^(0[1-9]|[12]\d|3[01])-(0[1-9]|1[0-2])-(19|20)\d{2}$/;
export const MOBILE = /^[6-9]\d{9}$/;

export type Details = { name: string; mobile: string; answers: Record<string, string> };

/** PLAY-043: the emergency contact is kept as one answer, "Ritu Sen, +919830099999"; typed as two fields. */
export const emergencyText = (name: string, mobile: string): string => (name.trim() || mobile ? `${name.trim()}, +91${mobile}` : '');
export function emergencyOf(text: string | undefined): { name: string; mobile: string } {
  const m = /^(.*), \+91(\d*)$/.exec(text ?? '');
  return m ? { name: m[1] ?? '', mobile: m[2] ?? '' } : { name: text ?? '', mobile: '' };
}
const EMERGENCY = /^\S.*, \+91[6-9]\d{9}$/;

/** Errors by field key ("name", "mobile", or an answer key); empty when step 2 may continue. */
export function detailErrors(details: Details, fields: readonly ShownField[]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!details.name.trim()) errors.name = entryCopy.required;
  if (!details.mobile) errors.mobile = entryCopy.required;
  else if (!MOBILE.test(details.mobile)) errors.mobile = entryCopy.mobileInvalid;
  for (const f of fields) {
    const value = (details.answers[f.key] ?? '').trim();
    if (!value) {
      if (f.required) errors[f.key] = entryCopy.required;
      continue;
    }
    if (f.kind === 'email' && !EMAIL.test(value)) errors[f.key] = entryCopy.emailInvalid;
    if (f.kind === 'dob' && !DOB.test(value)) errors[f.key] = entryCopy.dobInvalid;
    if (f.kind === 'emergency' && !EMERGENCY.test(value)) errors[f.key] = entryCopy.emergencyInvalid;
  }
  return errors;
}

/** "1994-05-12" as "12-05-1994". */
const dobOf = (iso: string | null) => (iso ? iso.split('-').reverse().join('-') : '');

/** A returning player's answers, from their own profile. */
export function prefill(me: MyProfile): Details {
  const { player, contact } = me;
  const answers: Record<string, string> = {};
  const set = (key: string, value: string | null | undefined) => {
    if (value) answers[key] = value;
  };
  set('email', contact.email);
  set('dob', dobOf(contact.dateOfBirth));
  set('gender', player.gender);
  set('dupr', player.duprId);
  set('tshirt', contact.tshirtSize);
  set('club', contact.club);
  set('emergency', contact.emergencyContact);
  return { name: player.name, mobile: contact.mobile?.replace(/^\+91/, '') ?? '', answers };
}
