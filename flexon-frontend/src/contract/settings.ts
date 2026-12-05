import { z } from 'zod';

import { LoginChannelSchema } from './auth';
import { PaiseSchema } from './common';

/** One row of Setup, Login codes. Cost per code is a range in paise (email is 0 to 0). */
export const LoginChannelSettingSchema = z.object({
  channel: LoginChannelSchema,
  isOn: z.boolean(),
  costMinPaise: PaiseSchema,
  costMaxPaise: PaiseSchema,
  requirement: z.enum(['none', 'meta_business_verification', 'dlt_registration']),
});

/** C-21: governs player logins only, and at least one channel stays on. */
export const LoginCodeSettingsSchema = z
  .object({ channels: z.array(LoginChannelSettingSchema).length(3) })
  .refine((s) => s.channels.some((c) => c.isOn), { message: 'At least one channel stays on', path: ['channels'] });
export type LoginCodeSettings = z.infer<typeof LoginCodeSettingsSchema>;

export const UpdateLoginCodeSettingsInputSchema = z
  .object({ channels: z.array(LoginChannelSettingSchema.pick({ channel: true, isOn: true })).min(1).max(3) })
  .refine((s) => s.channels.some((c) => c.isOn), { message: 'At least one channel stays on', path: ['channels'] });

/** What the player login shows: only the channels that are on. */
export const PlayerLoginChannelsSchema = z.object({ channels: z.array(LoginChannelSchema).min(1) });

/** Setup, Payments. Rates are basis points: 200 is 2%, 1800 is 18% GST on the fee. No keys or secrets. */
export const PaymentsSetupSchema = z.object({
  gateway: z.literal('razorpay'),
  /** `demo`: no gateway behind it (the mock backend). `test` and `live` are Razorpay's two modes. */
  mode: z.enum(['demo', 'test', 'live']),
  isConnected: z.boolean(),
  accountName: z.string(),
  feeBasisPoints: z.number().int().min(0),
  feeGstBasisPoints: z.number().int().min(0),
  invoiceChannels: z.array(z.enum(['email', 'whatsapp'])),
});
export type PaymentsSetup = z.infer<typeof PaymentsSetupSchema>;
