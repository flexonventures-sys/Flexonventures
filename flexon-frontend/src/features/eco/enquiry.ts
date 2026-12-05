import type { InputOf } from '@/api/hooks';
import { eco, type ServicePillar } from '@/copy/eco';

/** What the form holds while it is typed: the mobile as ten digits, no +91. */
export type EnquiryDraft = {
  name: string;
  mobile: string;
  email: string;
  message: string;
  pillar: ServicePillar | null;
};

export type EnquiryField = keyof EnquiryDraft;
export type EnquiryErrors = Partial<Record<EnquiryField, string>>;

export const enquiryFields: readonly EnquiryField[] = ['name', 'mobile', 'email', 'message', 'pillar'];

export const emptyEnquiry = (pillar: ServicePillar | null): EnquiryDraft => ({ name: '', mobile: '', email: '', message: '', pillar });

/** The same rules as the contract's `CreateEnquiryInput`, with a message for each field. */
export function validateEnquiry(d: EnquiryDraft): EnquiryErrors {
  const e: EnquiryErrors = {};
  const errors = eco.form.errors;
  if (d.name.trim().length < 2) e.name = errors.name;
  const digits = d.mobile.replace(/\D/g, '');
  if (digits.length !== 10) e.mobile = errors.mobileLength;
  else if (!/^[6-9]/.test(digits)) e.mobile = errors.mobileStart;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) e.email = errors.email;
  if (d.message.trim().length < 10) e.message = errors.message;
  if (!d.pillar) e.pillar = errors.pillar;
  return e;
}

/** The API's input from a valid draft. */
export function toEnquiryInput(d: EnquiryDraft, pillar: ServicePillar, clientId: string): InputOf<'enquiries', 'create'> {
  return {
    clientId,
    name: d.name.trim(),
    mobile: `+91${d.mobile.replace(/\D/g, '')}`,
    email: d.email.trim().toLowerCase(),
    message: d.message.trim(),
    pillar,
  };
}

/** A new id for one enquiry: the same id sent twice is saved once (the contract's `clientId`). */
export function newClientId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return `enq-${c.randomUUID()}`;
  return `enq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
