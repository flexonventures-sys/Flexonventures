import { z } from 'zod';

import { SeedSchema, buildSeed } from '../../api/mock/seed';
import {
  ApiErrorSchema,
  CODE_POLICY,
  CourtNumberSchema,
  EntrySchema,
  InstantSchema,
  LocalDateSchema,
  LocalTimeSchema,
  LoginCodeSettingsSchema,
  MatchIdSchema,
  OwnQuestionSchema,
  PaiseSchema,
  PhoneSchema,
  PinSchema,
  PlayerSchema,
  RequestCodeInputSchema,
  StreamUrlSchema,
  type TeamId,
  TeamIdSchema,
  TournamentDraftSchema,
  VerifyCodeInputSchema,
  err,
  ok,
  pageOf,
  paged,
  resultOf,
} from '..';
import { IsoDateTimeSchema, MatchResultSchema, ScoringRulesSchema } from '../rules';

const seed = buildSeed(new Date('2026-09-30T06:40:00.000Z'));

describe('contract: the building blocks', () => {
  it('keeps money in whole paise', () => {
    expect(PaiseSchema.safeParse(140_000).success).toBe(true);
    for (const wrong of [1400.5, -1, '1400', Number.NaN]) expect(PaiseSchema.safeParse(wrong).success).toBe(false);
  });

  it('takes instants in UTC only, and they fit the engines\' instants', () => {
    expect(InstantSchema.safeParse('2026-09-30T06:40:00.000Z').success).toBe(true);
    for (const wrong of ['2026-09-30T12:10:00+05:30', '2026-09-30T12:10:00', '2026-09-30', '30 Sep 2026']) expect(InstantSchema.safeParse(wrong).success).toBe(false);
    expect(IsoDateTimeSchema.safeParse('2026-09-30T06:40:00.000Z').success).toBe(true);
    expect(LocalDateSchema.safeParse('2026-09-30').success).toBe(true);
    expect([LocalTimeSchema.safeParse('09:00').success, LocalTimeSchema.safeParse('9:00').success, LocalTimeSchema.safeParse('24:00').success]).toEqual([true, false, false]);
  });

  it('takes Indian mobiles in E.164, four-digit PINs, six-digit codes and YouTube stream links', () => {
    expect([PhoneSchema.safeParse('+919830012345').success, PhoneSchema.safeParse('9830012345').success, PhoneSchema.safeParse('+91983001234').success]).toEqual([true, false, false]);
    expect([PinSchema.safeParse('2580').success, PinSchema.safeParse('258').success, PinSchema.safeParse('25800').success]).toEqual([true, false, false]);
    expect(VerifyCodeInputSchema.safeParse({ requestId: 'r1', code: '48291' }).success).toBe(false);
    expect([CODE_POLICY.codeLength, CODE_POLICY.pinLength, CODE_POLICY.maxAttempts, CODE_POLICY.resendAfterSeconds]).toEqual([6, 4, 5, 30]);
    expect(['https://youtube.com/live/flexon-court-1', 'https://www.youtube.com/watch?v=x', 'https://youtu.be/x', 'https://vimeo.com/1', 'http://youtube.com/live/x'].map((url) => StreamUrlSchema.safeParse(url).success)).toEqual([true, true, true, false, false]);
  });

  it('brands ids, so one kind cannot stand in for another at compile time', () => {
    const team: TeamId = TeamIdSchema.parse('team-sls');
    expect(team).toBe('team-sls');
    expect([MatchIdSchema.safeParse('').success, CourtNumberSchema.safeParse(0).success, CourtNumberSchema.safeParse(4).success]).toEqual([false, false, true]);
  });

  it('answers with one result shape and a closed set of error codes', () => {
    const Result = resultOf(z.object({ done: z.literal(true) }));
    expect(Result.safeParse(ok({ done: true })).success).toBe(true);
    expect(Result.safeParse(err('code_invalid', 'Wrong code', 'code', { attemptsLeft: 4 })).success).toBe(true);
    expect(err('forbidden', 'Not yours')).toEqual({ ok: false, error: { code: 'forbidden', message: 'Not yours' } });
    expect(ApiErrorSchema.safeParse({ code: 'teapot', message: 'no such code' }).success).toBe(false);
    expect(Result.safeParse({ ok: false, error: 'a thrown string' }).success).toBe(false);
  });

  it('pages lists with a cursor and a limit of 1 to 100', () => {
    const Input = paged({ query: z.string().optional() });
    expect(Input.safeParse({}).success).toBe(true);
    expect([Input.safeParse({ limit: 0 }).success, Input.safeParse({ limit: 101 }).success, Input.safeParse({ limit: 100, cursor: 'c1' }).success]).toEqual([false, false, true]);
    expect(pageOf(z.string()).safeParse({ items: ['a'], nextCursor: null, total: 1 }).success).toBe(true);
  });
});

describe('contract: rules the shapes carry', () => {
  it('logs in owners by WhatsApp or email (production, 5 Dec 2026) and organisers by email only (L-11)', () => {
    const ask = (input: unknown) => RequestCodeInputSchema.safeParse(input).success;
    expect(ask({ channel: 'whatsapp', role: 'owner', mobile: '+919830012345' })).toBe(true);
    expect(ask({ channel: 'sms', role: 'owner', mobile: '+919830012345' })).toBe(false);
    expect(ask({ channel: 'email', role: 'owner', email: 'a@example.com' })).toBe(true);
    expect(ask({ channel: 'email', role: 'organiser', email: 'ops@flexonventures.in' })).toBe(true);
    expect(ask({ channel: 'whatsapp', role: 'organiser', mobile: '+919830012345' })).toBe(false);
    // The one log-in entry: no role, the backend goes by what the mobile or email is registered as.
    expect(ask({ channel: 'whatsapp', mobile: '+919830012345' })).toBe(true);
  });

  it('keeps one login channel on, and asks a list question for two options', () => {
    const channels = seed.settings.loginCodes.channels;
    expect(LoginCodeSettingsSchema.safeParse({ channels: channels.map((c) => ({ ...c, isOn: false })) }).success).toBe(false);
    const question = { id: 'q1', label: 'Preferred playing time', answerType: 'list', options: ['Morning'], isRequired: false };
    expect([OwnQuestionSchema.safeParse(question).success, OwnQuestionSchema.safeParse({ ...question, options: ['Morning', 'Evening'] }).success]).toEqual([false, true]);
  });

  it('makes an entry either a team or one or two players, never both and never neither', () => {
    const [pair] = seed.entries;
    expect(EntrySchema.safeParse(pair).success).toBe(true);
    expect(EntrySchema.safeParse({ ...pair, playerIds: [] }).success).toBe(false);
    expect(EntrySchema.safeParse({ ...pair, teamId: 'team-sls' }).success).toBe(false);
    expect(EntrySchema.safeParse({ ...pair, number: '2471' }).success).toBe(false);
  });

  it('keeps the Flexon rating between 2.00 and 6.00', () => {
    const [player] = seed.players;
    expect([1.99, 2, 6, 6.01].map((rating) => PlayerSchema.safeParse({ ...player, rating }).success)).toEqual([false, true, true, false]);
  });

  it('needs a client id to publish a tournament, so a double tap publishes once', () => {
    expect(TournamentDraftSchema.shape.clientId.safeParse('wizard-0001').success).toBe(true);
    expect(TournamentDraftSchema.safeParse({ name: 'Winter Open' }).success).toBe(false);
  });

  it('takes the engine shapes from rules.ts and does not copy them', () => {
    expect(ScoringRulesSchema.parse({ scoring: 'rally', target: 15, bestOf: 1, format: 'singles' })).toMatchObject({ winBy: 2, timeoutsPerGame: 2, timeoutSeconds: 60 });
    expect(MatchResultSchema.safeParse(seed.matches.find((m) => m.result)?.result).success).toBe(true);
  });
});

describe('contract: every entity parses its seed fixture', () => {
  it.each(Object.keys(SeedSchema.shape))('%s', (table) => {
    const schema = SeedSchema.shape[table as keyof typeof SeedSchema.shape];
    expect(schema.safeParse(seed[table as keyof typeof seed]).error?.issues ?? []).toEqual([]);
  });
});
