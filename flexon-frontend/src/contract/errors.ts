import { z } from 'zod';

/**
 * The closed set of error codes. They are stable: views pick the sentence for a code from `src/copy`, so the
 * web app can be translated. `message` is an English default for logs and tests, never shown as is.
 */
export const ApiErrorCodeSchema = z.enum([
  // input and identity
  'validation',
  'unauthenticated',
  'forbidden',
  'not_found',
  'conflict',
  'rate_limited',
  // logins
  'code_invalid',
  'code_expired',
  'too_many_attempts',
  'pin_invalid',
  'not_registered',
  'access_paused',
  // entries
  'entries_closed',
  'category_full',
  'duplicate_entry',
  'not_eligible',
  // league
  'window_closed',
  'lineup_invalid',
  'squad_limit',
  // matches and scoring
  'schedule_clash',
  'invalid_state',
  'match_locked',
  'scorer_locked',
  'idempotency_mismatch',
  'sequence_gap',
  // money
  'payment_failed',
  'payment_cancelled',
  'payment_pending',
  'refund_not_allowed',
  // photos
  'unsupported_type',
  'too_large',
  // FLEXON home (D-31): PLAY is the live product and stays active
  'play_status_locked',
  // system
  'not_implemented',
  'network',
  'internal',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

/**
 * Every failed call returns this. `field` names the input field at fault, as a dotted path. `params` are the
 * values the sentence needs: `attemptsLeft` and `retryAt` for a wrong code, `reason` for a refused lineup,
 * `lastSeq` for a gap in score events, `matchId` for a schedule clash.
 */
export const ApiErrorSchema = z.object({
  code: ApiErrorCodeSchema,
  message: z.string(),
  field: z.string().optional(),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/** Every method resolves to this union; adapters never throw for an expected failure. */
export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export const resultOf = <T extends z.ZodType>(data: T) =>
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), data }),
    z.object({ ok: z.literal(false), error: ApiErrorSchema }),
  ]);

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const err = (
  code: ApiErrorCode,
  message: string,
  field?: string,
  params?: ApiError['params'],
): Result<never> => ({
  ok: false,
  error: { code, message, ...(field === undefined ? {} : { field }), ...(params === undefined ? {} : { params }) },
});

/** Turns a failed zod parse into the `validation` error of the first issue. */
export const validationError = (error: z.ZodError): Result<never> => {
  const issue = error.issues[0];
  return err('validation', issue?.message ?? 'Invalid input', issue?.path.join('.') || undefined);
};
