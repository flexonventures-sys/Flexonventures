/** Shared by the mock's tests: a mock on a frozen clock, logins for each role, and a fake channel between tabs. */
import type { z } from 'zod';

import type { ApiError, FormFieldKey, Result, TournamentDraftSchema } from '../../../contract';
import type { ApiClient, ApiNamespace, ApiSpec, MethodSpec, mockOnlySpec } from '../../client';
import { type MockOptions, type TabChannel, type TabMemory, createMockApi } from '..';

/**
 * The client as tests call it: inputs as the schemas take them in (plain strings for ids), so a test can
 * write `{ matchId: 'm101' }`. The adapter parses every input, which is what brands the ids.
 */
type Loose<S> = S extends MethodSpec<infer I, infer O> ? (input: z.input<I>) => Promise<Result<z.output<O>>> : never;
/**
 * Tests and the e2e helpers name the device on every scorer write, as they did before SEC-04. The harness keeps
 * the token each claim answered, by match and device, and sends it with the writes of that device.
 */
type ScorerWrite = 'submit' | 'confirm' | 'release';
type WithDevice<F> = F extends (input: infer I) => infer R ? (input: I & { deviceId?: string }) => R : never;
type Methods<N extends ApiNamespace> = { [K in keyof ApiSpec[N]]: N extends 'scoring' ? (K extends ScorerWrite ? WithDevice<Loose<ApiSpec[N][K]>> : Loose<ApiSpec[N][K]>) : Loose<ApiSpec[N][K]> };
export type TestClient = { [N in ApiNamespace]: Methods<N> } & {
  auth: { demoCodeHint: Loose<(typeof mockOnlySpec)['auth']['demoCodeHint']> };
  realtime: import('../../client').RealtimeApi;
};

/** 12:10 PM at the venue on 30 Sep 2026: four minutes after the seed's snapshot (D-C3). */
export const NOON = '2026-09-30T06:40:00.000Z';
export const MINUTE = 60_000;

export const ORGANISER_EMAIL = 'ops@flexonventures.in';
/** Aarav Sen: a player, and the owner of Salt Lake Smashers. */
export const AARAV = '+919830012345';
/** Kabir Mehta: Aarav's doubles partner, and the owner of New Town Dinks. */
export const KABIR = '+919830022211';
export const TANVI = '+919830040097';
/** A mobile nobody is registered with. */
export const NEW_MOBILE = '+919876543210';

export class Refused extends Error {
  constructor(readonly error: ApiError) {
    super(`${error.code}: ${error.message}`);
  }
}
/** The data of a call that must succeed. */
export function must<T>(call: Promise<Result<T>>): Promise<T> {
  // Made here, so a refusal points at the line of the test that made the call.
  const from = new Error('called from');
  return call.then((result) => {
    if (result.ok) return result.data;
    const refused = new Refused(result.error);
    refused.stack = `${refused.message} ${JSON.stringify(result.error)}\n${from.stack ?? ''}`;
    throw refused;
  });
}
/** The error of a call that must fail. */
export async function refusal<T>(call: Promise<Result<T>>): Promise<ApiError> {
  const result = await call;
  if (result.ok) throw new Error(`expected a failure, got ${JSON.stringify(result.data).slice(0, 200)}`);
  return result.error;
}
export const codeOf = async <T>(call: Promise<Result<T>>): Promise<string> => (await call.then((r) => (r.ok ? 'ok' : r.error.code)));

/** Channels that deliver to every other port at once, as `BroadcastChannel` does between tabs. */
export function createHub(): () => TabChannel {
  const ports = new Set<TabChannel>();
  return () => {
    const port: TabChannel = {
      onmessage: null,
      postMessage: (message) => {
        const text = JSON.stringify(message);
        for (const other of ports) if (other !== port) other.onmessage?.({ data: JSON.parse(text) });
      },
      close: () => void ports.delete(port),
    };
    ports.add(port);
    return port;
  };
}

/** One tab's own memory (its session storage): a mock made with the same one is that tab after a reload. */
export function createTabMemory(): TabMemory {
  const slots = new Map<string, string>();
  return { get: (slot) => slots.get(slot) ?? null, set: (slot, value) => void (value === null ? slots.delete(slot) : slots.set(slot, value)) };
}

export async function loginWithCode(api: TestClient, input: Parameters<TestClient['auth']['requestCode']>[0], name?: string) {
  const request = await must(api.auth.requestCode(input));
  const hint = await must(api.auth.demoCodeHint({ kind: 'login_code', requestId: request.id }));
  return must(api.auth.verifyCode({ requestId: request.id, code: hint.code, ...(name ? { name } : {}) }));
}

type ScorerInput = { matchId: string; deviceId?: string; scorerToken?: string };
type ScorerCall = (input: ScorerInput) => Promise<Result<unknown>>;

/** The client with scorer tokens kept by (match, device), as a scoring device keeps its own in memory. */
function withScorerTokens(client: ApiClient): TestClient {
  const tokens = new Map<string, string>();
  const keyOf = (input: ScorerInput) => `${input.matchId}|${input.deviceId ?? ''}`;
  const scoring = client.scoring as unknown as Record<'claim' | ScorerWrite, ScorerCall>;
  const withToken = (input: ScorerInput): ScorerInput => {
    const { deviceId: _deviceId, ...rest } = input;
    const token = input.scorerToken ?? tokens.get(keyOf(input));
    return token ? { ...rest, scorerToken: token } : rest;
  };
  const wrapped: Record<'claim' | ScorerWrite, ScorerCall> = {
    claim: async (input) => {
      const claimed = await scoring.claim(input);
      const token = claimed.ok ? (claimed.data as { scorerToken?: string }).scorerToken : undefined;
      if (token) tokens.set(keyOf(input), token);
      else tokens.delete(keyOf(input));
      return claimed;
    },
    submit: (input) => scoring.submit(withToken(input)),
    confirm: (input) => scoring.confirm(withToken(input)),
    release: async (input) => {
      const released = await scoring.release(withToken(input));
      tokens.delete(keyOf(input));
      return released;
    },
  };
  return { ...client, scoring: { ...client.scoring, ...wrapped } } as unknown as TestClient;
}

export function createTestMock(options: MockOptions = {}) {
  const { client, controls } = createMockApi({ frozenAt: NOON, strict: true, ...options });
  const api = withScorerTokens(client);
  return {
    client,
    api,
    controls,
    organiser: () => loginWithCode(api, { channel: 'email', role: 'organiser', email: ORGANISER_EMAIL }),
    player: (mobile = AARAV, name?: string) => loginWithCode(api, { channel: 'whatsapp', role: 'player', mobile }, name),
    owner: (mobile = AARAV) => loginWithCode(api, { channel: 'whatsapp', role: 'owner', mobile }),
    referee: async (court = 1) => {
      const hint = await must(api.auth.demoCodeHint({ kind: 'court_pin', court }));
      return must(api.auth.loginReferee({ court, pin: hint.code }));
    },
    /** Acts in a session this mock already holds: the tests log in once for each role and then switch. */
    as: (role: 'player' | 'owner' | 'organiser' | 'referee' | null) => controls.session.actAs(role),
  };
}
export type TestMock = ReturnType<typeof createTestMock>;

/** Makes player accounts (as the organiser) for desk entries, which only tag accounts that exist. */
export async function accounts(api: TestClient, people: readonly (readonly [name: string, mobile: string, gender?: 'M' | 'F'])[]) {
  for (const [name, mobile, gender] of people) await must(api.players.create({ name, mobile, email: null, gender: gender ?? 'M' }));
}

/** Scores rallies for one side until the match is over, as the device `deviceId`. */
export async function playOut(mock: Pick<TestMock, 'api' | 'controls'>, matchId: string, deviceId: string, winner: 0 | 1 = 0) {
  let state = await must(mock.api.scoring.claim({ matchId, deviceId }));
  for (let seq = (state.lastSeq ?? -1) + 1; !state.score.matchOver; seq += 1) {
    const event = { type: 'rally' as const, winner, clientId: `${deviceId}:${matchId}:${seq}`, seq, at: await mock.controls.clock.now() };
    state = await must(mock.api.scoring.submit({ matchId, deviceId, events: [event] }));
  }
  return state;
}

/** A real 1 x 1 PNG. `media.upload` checks a file's first bytes and its size, so this is all a test needs. */
export const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
/** The input of `media.upload` for a data URL, with its type and size read from it. */
export function photo(purpose: 'tournament_cover' | 'tournament_gallery' | 'entry_photo' | 'squad_photo' | 'profile_photo', ownerId: string, data = PNG_1PX) {
  return { purpose, ownerId, file: data, mime: data.slice(5, data.indexOf(';')), bytes: atob(data.slice(data.indexOf(',') + 1)).length, width: 1, height: 1 };
}

type Draft = z.input<typeof TournamentDraftSchema>;
const field = (key: FormFieldKey, state: 'required' | 'optional' | 'off', isLocked = false) => ({ key, state, isLocked });
/** A small tournament as the wizard sends it: one men's doubles category, entries open now, the fee collected online. */
export const draft = (overrides: Partial<Draft> = {}, controls: Partial<Draft['form']['controls']> = {}): Draft => ({
  clientId: 'wizard-0001',
  name: 'Test Cup',
  type: 'doubles',
  startsOn: '2026-10-10',
  endsOn: '2026-10-11',
  venueName: 'Flexon Arena, Salt Lake',
  courtCount: 2,
  format: { stage: 'groups', groupCount: 1, qualifiersPerGroup: 1, matchMinutes: 30, pointsPerWin: 2, firstMatchTime: '09:00', walkoverAfterMinutes: 10 },
  league: null,
  categories: [{ name: "Men's doubles", discipline: 'doubles', eligibility: 'men', maxEntries: 4, feePaise: 100_000, feeUnit: 'pair' }],
  form: {
    fields: [field('name', 'required', true), field('mobile', 'required', true), field('email', 'off'), field('partner', 'required', true), field('rules', 'required', true)],
    questions: [],
    controls: {
      opensAt: '2026-09-29T03:30:00.000Z',
      closesAt: '2026-10-05T18:29:00.000Z',
      closedByOrganiserAt: null,
      approval: 'auto',
      whenFull: 'waitlist',
      collectsFee: true,
      refundPolicy: 'until_close',
      allowsPartnerRequests: true,
      partnerHoldHours: 48,
      ...controls,
    },
  },
  ...overrides,
});
