/** Production: IV-AI, the Tournament Builder Guide (organiser only). */
import { z } from 'zod';

import { SportKeySchema } from './common';

export const GuideMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().min(1).max(12_000),
});
export type GuideMessage = z.infer<typeof GuideMessageSchema>;

/**
 * A format the organiser uploaded. Word and text files are read on the device and sent as `text`; a PDF is sent
 * as base64 `data` (at most 3 MB) for IV-AI to read.
 */
export const GuideAttachmentSchema = z
  .object({
    name: z.string().min(1).max(160),
    kind: z.enum(['pdf', 'text']),
    text: z.string().max(60_000).optional(),
    data: z.string().max(4_200_000).optional(),
  })
  .refine((a) => (a.kind === 'pdf' ? !!a.data : !!a.text), { message: 'The file has no content', path: ['data'] });
export type GuideAttachment = z.infer<typeof GuideAttachmentSchema>;

export const GuideAskInputSchema = z
  .object({
    /** The conversation so far, oldest first; the last message is the organiser's. */
    messages: z.array(GuideMessageSchema).min(1).max(30),
    attachment: GuideAttachmentSchema.nullable().optional(),
  })
  .refine((i) => i.messages[i.messages.length - 1]?.role === 'user', { message: 'The last message must be the organiser’s', path: ['messages'] });
export type GuideAskInput = z.infer<typeof GuideAskInputSchema>;

export const GuideReplySchema = z.object({
  /** Markdown: headings, bullets and bold. */
  text: z.string(),
  /** `ai`: the language model answered; `offline`: FLEXON's own reading (the model is not connected). */
  source: z.enum(['ai', 'offline']),
  /** The sport IV-AI read from the format, when it found one. */
  sport: SportKeySchema.nullable(),
});
export type GuideReply = z.infer<typeof GuideReplySchema>;
