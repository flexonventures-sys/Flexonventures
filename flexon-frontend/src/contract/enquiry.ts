import { z } from 'zod';

import { EmailSchema, InstantSchema, PhoneSchema } from './common';
import { EnquiryIdSchema } from './ids';

/** L-01: Builds, Events and Venues each take enquiries; Play has none. */
export const EnquiryPillarSchema = z.enum(['builds', 'events', 'venues']);

/** `clientId` is made once when the form opens: the same enquiry sent twice is saved once. */
export const CreateEnquiryInputSchema = z.object({
  clientId: z.string().min(8).max(80),
  name: z.string().trim().min(2).max(80),
  mobile: PhoneSchema,
  email: EmailSchema,
  message: z.string().trim().min(10).max(2000),
  pillar: EnquiryPillarSchema,
});
export type CreateEnquiryInput = z.infer<typeof CreateEnquiryInputSchema>;

export const EnquirySchema = CreateEnquiryInputSchema.omit({ clientId: true }).extend({
  id: EnquiryIdSchema,
  createdAt: InstantSchema,
  /** No organiser has opened it yet (`enquiries.markRead`): what the Setup row counts. */
  isNew: z.boolean().default(true),
});
export type Enquiry = z.infer<typeof EnquirySchema>;

export const EnquiryFilterSchema = z.object({ pillar: EnquiryPillarSchema.optional(), isNew: z.boolean().optional() });
export const MarkEnquiriesReadInputSchema = z.object({ enquiryIds: z.union([z.literal('all'), z.array(EnquiryIdSchema).min(1)]) });
export const NewEnquiryCountSchema = z.object({ newCount: z.number().int().min(0) });
