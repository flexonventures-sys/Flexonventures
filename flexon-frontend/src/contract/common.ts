import { z } from 'zod';

// SEC-09: the Content-Security-Policy has no 'unsafe-eval', so Zod must not test for or compile with `new Function`.
z.config({ jitless: true });

/** A tournament's place in its life: shown under Upcoming, Live and Past (cancelled is listed under Past). */
export const TournamentStatusSchema = z.enum(['upcoming', 'live', 'completed', 'cancelled']);
export type TournamentStatus = z.infer<typeof TournamentStatusSchema>;

/** Money is always an integer number of paise (₹1 = 100 paise). Never a float, never rupees. */
export const PaiseSchema = z.number().int().min(0);
export type Paise = z.infer<typeof PaiseSchema>;

/**
 * An instant in UTC as an ISO 8601 string ending in `Z`. Display in the venue's time zone. Every value fits the
 * engines' `IsoDateTimeSchema` (`rules.ts`), which also takes other offsets; the API only ever sends UTC.
 */
export const InstantSchema = z.iso.datetime();
export type Instant = z.infer<typeof InstantSchema>;

/** A calendar date at the venue, `YYYY-MM-DD`. */
export const LocalDateSchema = z.iso.date();
export type LocalDate = z.infer<typeof LocalDateSchema>;

/** A wall-clock time at the venue, 24-hour `HH:MM`. */
export const LocalTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export type LocalTime = z.infer<typeof LocalTimeSchema>;

/** IANA time zone of the venue, for example `Asia/Kolkata`. */
export const TimeZoneSchema = z.string().min(3).max(64);

/** Indian mobile number in E.164: `+91` and ten digits. Shown as `+91 98300 12345`. */
export const PhoneSchema = z.string().regex(/^\+91[6-9]\d{9}$/);
export type Phone = z.infer<typeof PhoneSchema>;

export const EmailSchema = z.email().max(254);
export type Email = z.infer<typeof EmailSchema>;

export const UrlSchema = z.url().max(500);

export const GenderSchema = z.enum(['M', 'F']);
export type Gender = z.infer<typeof GenderSchema>;

/** L-09: pickleball is live; the others show "Coming soon". */
export const SportKeySchema = z.enum(['pickleball', 'padel', 'badminton', 'tennis', 'table_tennis', 'squash']);
export type SportKey = z.infer<typeof SportKeySchema>;
export const SportSchema = z.object({ key: SportKeySchema, name: z.string(), isLive: z.boolean() });
/** Production: how many published tournaments a sport has (the sport switcher's counts). */
export const SportCountSchema = z.object({ sport: SportKeySchema, tournamentCount: z.number().int().min(0) });
export type Sport = z.infer<typeof SportSchema>;

/** L-01: the four pillars of the FLEXON home. */
export const PillarSchema = z.enum(['play', 'builds', 'events', 'venues']);
export type Pillar = z.infer<typeof PillarSchema>;

/** Every list that can grow is paged with an opaque cursor. `limit` defaults to 20 in the adapter. */
export const PageRequestSchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});
export type PageRequest = z.infer<typeof PageRequestSchema>;

/** Page envelope: `nextCursor` is null on the last page; `total` counts every match of the filter. */
export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable(), total: z.number().int().min(0) });
export type Page<T> = { items: T[]; nextCursor: string | null; total: number };

/** Adds the paging fields to a filter shape. */
export const paged = <S extends z.ZodRawShape>(shape: S) => z.object({ ...shape, ...PageRequestSchema.shape });

/** Writes that return nothing useful answer with this. */
export const DoneSchema = z.object({ done: z.literal(true) });
export type Done = z.infer<typeof DoneSchema>;
