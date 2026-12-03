import { z } from 'zod';

import { InstantSchema } from './common';
import { QuestionIdSchema } from './ids';
import { FullPolicySchema, RefundPolicySchema } from './rules';

/** Shown to organisers as "Required", "Optional", "Not asked". */
export const FieldStateSchema = z.enum(['required', 'optional', 'off']);
export type FieldState = z.infer<typeof FieldStateSchema>;

/** The built-in fields of an entry form. `partner` is doubles only; `team`, `owner`, `roster` are league only. */
export const FormFieldKeySchema = z.enum([
  'name',
  'mobile',
  'email',
  'dob',
  'gender',
  'dupr',
  'tshirt',
  'club',
  'emergency',
  'photo',
  'partner',
  'team',
  'owner',
  'roster',
  'rules',
]);
export type FormFieldKey = z.infer<typeof FormFieldKeySchema>;

/** `isLocked` fields are always required (name, mobile, partner or team, rules) and cannot be switched. */
export const FormFieldSchema = z.object({
  key: FormFieldKeySchema,
  state: FieldStateSchema,
  isLocked: z.boolean(),
});
export type FormField = z.infer<typeof FormFieldSchema>;

/** The organiser's own question: a short answer, or a pick from a list (which then needs options). */
export const OwnQuestionSchema = z
  .object({
    id: QuestionIdSchema,
    label: z.string().min(1).max(120),
    answerType: z.enum(['short', 'list']),
    options: z.array(z.string().min(1).max(80)).max(20),
    isRequired: z.boolean(),
  })
  .refine((q) => q.answerType === 'short' || q.options.length >= 2, {
    message: 'A list question needs at least two options',
    path: ['options'],
  });
export type OwnQuestion = z.infer<typeof OwnQuestionSchema>;

export const ApprovalSchema = z.enum(['auto', 'manual']);

/** C-36: entries are open between `opensAt` and `closesAt` unless the organiser closed them by hand. */
export const EntryControlsSchema = z.object({
  opensAt: InstantSchema,
  closesAt: InstantSchema,
  closedByOrganiserAt: InstantSchema.nullable(),
  approval: ApprovalSchema,
  whenFull: FullPolicySchema,
  collectsFee: z.boolean(),
  refundPolicy: RefundPolicySchema,
  allowsPartnerRequests: z.boolean(),
  partnerHoldHours: z.number().int().min(1).max(168),
});
export type EntryControls = z.infer<typeof EntryControlsSchema>;

/** C-34: entry step 2 is rendered from this: fields that are not `off`, then the own questions. */
export const RegistrationFormSchema = z.object({
  fields: z.array(FormFieldSchema),
  questions: z.array(OwnQuestionSchema),
  controls: EntryControlsSchema,
});
export type RegistrationForm = z.infer<typeof RegistrationFormSchema>;
