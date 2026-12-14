import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { z } from 'zod';

import * as contract from '../../contract';
import {
  ApiErrorCodeSchema,
  CourtPublicSchema,
  CourtSchema,
  CreateEnquiryInputSchema,
  MatchViewSchema,
  SessionSchema,
  SubmitScoreInputSchema,
  channelCatalogue,
  channelEventSchemas,
  channels,
  resultOf,
  validationError,
} from '../../contract';
import { type ApiClient, type ApiNamespace, type MethodSpec, adapterName, api, apiSpec, mockOnlySpec } from '..';
import { mockClient } from '../mock';
import { NotImplemented, supabaseClient } from '../supabase';

const root = join(__dirname, '../../..');

// Type level: both adapters are an ApiClient (the stub with no cast anywhere), and a channel's events are
// typed by its name. These lines fail `npm run typecheck`, not the test run, when the contract drifts.
const adapters: Record<ApiClient['adapter'], ApiClient> = { mock: mockClient, supabase: supabaseClient };
export const typedEvents = (client: ApiClient) => [
  client.realtime.subscribe(channels.match('m101'), (event) => {
    const type: 'score' | 'status' | 'result' | 'moved' | 'scorer' | 'suspension' = event.type;
    return type;
  }),
  client.realtime.subscribe(channels.organiserToday, (event) => (event.type === 'referee' ? event.referee.queuedCount : 0)),
  client.realtime.subscribe(channels.alerts('u-as'), (event) => event.unread),
];

type AnyMethod = (input?: unknown) => Promise<unknown>;
const methods = (Object.keys(apiSpec) as ApiNamespace[]).flatMap((namespace) =>
  Object.entries<MethodSpec>(apiSpec[namespace]).map(([name, spec]) => ({ namespace, name, id: `${namespace}.${name}`, spec })),
);
const call = (client: ApiClient, namespace: ApiNamespace, name: string) => (client[namespace] as unknown as Record<string, AnyMethod | undefined>)[name];

/** Every key of every object inside a schema, with the Zod type of its value. */
function keysOf(schema: z.ZodType, found: [key: string, type: string][] = [], seen = new Set<z.ZodType>()): [string, string][] {
  if (seen.has(schema)) return found;
  seen.add(schema);
  const def = schema._zod.def as { type: string } & Record<string, unknown>;
  const visit = (inner: unknown) => keysOf(inner as z.ZodType, found, seen);
  if (def.type === 'object') {
    for (const [key, field] of Object.entries(def.shape as Record<string, z.ZodType>)) {
      let value = field;
      while (['optional', 'nullable', 'default'].includes(value._zod.def.type)) value = (value._zod.def as unknown as { innerType: z.ZodType }).innerType;
      found.push([key, value._zod.def.type]);
      visit(field);
    }
  }
  for (const key of ['innerType', 'element', 'valueType']) if (def[key]) visit(def[key]);
  for (const key of ['options', 'items']) if (Array.isArray(def[key])) (def[key] as unknown[]).forEach(visit);
  return found;
}
/**
 * Names a secret would have. `code` is fine as the closed enum of an error and `body` as what an alert says;
 * as free text they would be a login code and the text of a message.
 */
const isSecret = ([key, type]: [string, string]) => /^(pin|pinHash|otp|token|secret|password|loginCode)$/i.test(key) || (['code', 'body'].includes(key) && type === 'string');

describe('the client', () => {
  it('has the nineteen namespaces, and realtime beside them', () => {
    expect(Object.keys(apiSpec)).toEqual(['auth', 'tournaments', 'entries', 'players', 'teams', 'matches', 'scoring', 'draw', 'schedule', 'alerts', 'payments', 'setup', 'enquiries', 'audit', 'media', 'organiser', 'system', 'site', 'guide']);
    expect(methods.length).toBeGreaterThanOrEqual(130);
  });

  it('gives every method a kind, someone who may call it, and error codes from the closed set', () => {
    for (const { id, spec } of methods) {
      expect([id, ['read', 'write'].includes(spec.kind), spec.access.length > 0]).toEqual([id, true, true]);
      spec.errors.forEach((code) => expect(ApiErrorCodeSchema.options).toContain(code));
    }
  });

  it('pages every list that can grow', () => {
    // A page is `{ items, nextCursor, total }`; a bounded list that is not a page (the home's ticker, D-35) is not one.
    const paged = methods.filter(({ spec }) => 'nextCursor' in ((spec.output._zod.def as { shape?: object }).shape ?? {}));
    expect(paged.length).toBeGreaterThan(15);
    for (const { id, spec } of paged) {
      const input = Object.keys((spec.input._zod.def as unknown as { shape: object }).shape);
      expect([id, input.includes('cursor') && input.includes('limit')]).toEqual([id, true]);
    }
  });

  it('scores with idempotent events: a client id and a sequence number on each', () => {
    const event = { type: 'rally', winner: 0, clientId: 'device-1:m101:54', seq: 54, at: '2026-09-30T06:40:00.000Z' };
    const input = { matchId: 'm101', deviceId: 'device-1', events: [event] };
    expect(SubmitScoreInputSchema.safeParse(input).success).toBe(true);
    const { clientId: _clientId, ...keyless } = event;
    const { seq: _seq, ...unnumbered } = event;
    expect(SubmitScoreInputSchema.safeParse({ ...input, events: [keyless] }).success).toBe(false);
    expect(SubmitScoreInputSchema.safeParse({ ...input, events: [unnumbered] }).success).toBe(false);
    expect(apiSpec.scoring.submit.errors).toEqual(expect.arrayContaining(['idempotency_mismatch', 'sequence_gap', 'scorer_locked', 'match_locked']));
  });

  it('turns a failed parse into the typed validation error, never a thrown string', () => {
    const parsed = CreateEnquiryInputSchema.safeParse({ clientId: 'form-0001', name: 'Test Person', mobile: '98300', email: 'test@example.com', message: 'A court for our club, please.', pillar: 'builds' });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(validationError(parsed.error)).toMatchObject({ ok: false, error: { code: 'validation', field: 'mobile' } });
  });
});

describe('secrets', () => {
  it('keeps PINs, codes and tokens out of every response and every realtime event', () => {
    const outputs = [...methods.map(({ id, spec }) => [id, spec.output] as const), ...Object.entries(channelEventSchemas).map(([prefix, schema]) => [`channel ${prefix}`, schema] as const)];
    for (const [id, schema] of outputs) expect([id, keysOf(schema).filter(isSecret)]).toEqual([id, []]);
    // The walk does see fields: the one response that carries a code is the mock-only demo helper.
    expect(keysOf(MatchViewSchema).length).toBeGreaterThan(50);
    expect(keysOf(SessionSchema).filter(isSecret)).toEqual([]);
    expect(Object.keys(mockOnlySpec.auth)).toEqual(['demoCodeHint']);
    expect(keysOf(mockOnlySpec.auth.demoCodeHint.output).filter(isSecret)).toEqual([['code', 'string']]);
  });

  it('drops a PIN that is put into a court on its way through a read schema', () => {
    const stored = { number: 1, refereeName: 'S. Ghosh', refereeMobile: null, streamUrl: 'https://youtube.com/live/flexon-court-1', hasPin: true, pinSetAt: null, pin: '2580', pinHash: 'abc' };
    expect(Object.keys(CourtSchema.parse(stored)).filter((key) => /pin/i.test(key))).toEqual(['hasPin', 'pinSetAt']);
    expect(Object.keys(CourtPublicSchema.parse(stored))).toEqual(['number', 'streamUrl']);
    expect(CourtSchema.safeParse({ ...stored, streamUrl: 'https://example.com/live' }).success).toBe(false);
  });

  it('has no key, address or token in the Supabase adapter', () => {
    const folder = join(root, 'src/api/supabase');
    for (const file of readdirSync(folder)) {
      const text = readFileSync(join(folder, file), 'utf8');
      expect([file, text.match(/https?:\/\/|supabase\.co|eyJ[\w-]{10,}|sb_(secret|publishable)_|rzp_(live|test)_|service_role\s*[:=]/g)]).toEqual([file, null]);
    }
  });
});

describe.each(Object.entries(adapters))('the %s adapter', (name, client) => {
  it('says which adapter it is', () => {
    expect(client.adapter).toBe(name);
  });

  it('has every method of the client and nothing else', () => {
    for (const namespace of Object.keys(apiSpec) as ApiNamespace[]) {
      // The demo code helper is the one method only the mock has (questions-log 9).
      const extra = name === 'mock' && namespace === 'auth' ? Object.keys(mockOnlySpec.auth) : [];
      expect([namespace, Object.keys(client[namespace]).sort()]).toEqual([namespace, [...Object.keys(apiSpec[namespace]), ...extra].sort()]);
    }
    methods.forEach(({ namespace, name: method }) => expect(typeof call(client, namespace, method)).toBe('function'));
  });

  it('answers every method with a typed result that parses against the method\'s result schema, and never throws', async () => {
    for (const { namespace, name: method, id, spec } of methods) {
      // No input, nobody logged in: a real answer where that is enough, else the typed refusal.
      const answer = await call(client, namespace, method)?.();
      expect([id, resultOf(spec.output).safeParse(answer).success]).toEqual([id, true]);
      if (name === 'supabase') expect(answer).toMatchObject({ ok: false, error: { code: 'not_implemented', params: { method: id } } });
      else expect(answer).not.toMatchObject({ error: { code: 'not_implemented' } });
    }
  });

  it('never throws from realtime, and reports its connection', () => {
    const onStatus = jest.fn();
    const stop = client.realtime.subscribe(channels.match('m101'), () => {});
    client.realtime.onStatus(onStatus)();
    expect(onStatus).toHaveBeenCalledWith(name === 'mock' ? 'connected' : 'offline');
    expect(stop()).toBeUndefined();
  });
});

describe('the Supabase stub', () => {
  it('throws a typed NotImplemented inside, with the method\'s name', () => {
    const error = new NotImplemented('tournaments.list');
    expect([error instanceof Error, error.name, error.code, error.method]).toEqual([true, 'NotImplemented', 'not_implemented', 'tournaments.list']);
    expect(error.toResult()).toEqual({ ok: false, error: { code: 'not_implemented', message: 'tournaments.list is not implemented in the Supabase adapter yet', params: { method: 'tournaments.list' } } });
  });

  it('never offers the demo code helper, and makes no network request', async () => {
    const fetchSpy = jest.fn();
    const realFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy;
    try {
      expect('demoCodeHint' in supabaseClient.auth).toBe(false);
      await Promise.all(methods.map(({ namespace, name }) => call(supabaseClient, namespace, name)?.()));
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('reports not_implemented to a subscriber that asked to hear about errors', () => {
    const onError = jest.fn();
    supabaseClient.realtime.subscribe(channels.court(1), () => {}, onError);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'not_implemented' }));
  });
});

describe('the adapter switch', () => {
  it('is the mock unless EXPO_PUBLIC_API_ADAPTER says supabase, and refuses a name it does not know', () => {
    expect([adapterName(undefined, false), adapterName('', false), adapterName('mock'), adapterName('supabase')]).toEqual(['mock', 'mock', 'mock', 'supabase']);
    expect(() => adapterName('supabse')).toThrow();
    expect(api.adapter).toBe('mock');
  });

  it('SEC-07: never falls back to the mock in a release build with no adapter named', () => {
    expect(() => adapterName(undefined, true)).toThrow(/EXPO_PUBLIC_API_ADAPTER/);
    expect(() => adapterName('', true)).toThrow();
    expect([adapterName('mock', true), adapterName('supabase', true)]).toEqual(['mock', 'supabase']);
  });
});

describe('realtime channels', () => {
  it('have a payload schema and an entry in the catalogue for every family', () => {
    expect(Object.keys(channelCatalogue)).toEqual(Object.keys(channelEventSchemas));
    expect([channels.match('m101'), channels.court(1), channels.tournament('kol26'), channels.alerts('u-as'), channels.team('team-sls'), channels.organiserToday, channels.organiserEntries]).toEqual([
      'match:m101',
      'court:1',
      'tournament:kol26',
      'alerts:u-as',
      'team:team-sls',
      'organiser:today',
      'organiser:entries',
    ]);
  });

  it('give every event a type, and a court channel the events of its match', () => {
    for (const schema of Object.values(channelEventSchemas)) {
      for (const option of schema.options) expect(Object.keys(option.shape)).toContain('type');
    }
    const types = (schema: (typeof channelEventSchemas)[keyof typeof channelEventSchemas]) => schema.options.map((o) => o.shape.type.value as string);
    expect(types(channelEventSchemas.court)).toEqual([...types(channelEventSchemas.match), 'assignment']);
  });
});

describe('docs/api-contract.md', () => {
  const doc = readFileSync(join(root, 'docs/api-contract.md'), 'utf8');

  it('is what scripts/gen-api-contract.mjs writes from the schemas today (run `npm run docs:api`)', () => {
    const run = () => execFileSync(process.execPath, ['scripts/gen-api-contract.mjs', '--check'], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
    expect(run).not.toThrow();
  });

  it('names every method, every channel and every schema exported from src/contract', () => {
    methods.forEach(({ id }) => expect(doc).toContain(`| \`${id}\` |`));
    Object.values(channelCatalogue).forEach(({ pattern }) => expect(doc).toContain(`### \`${pattern}\``));
    const schemas = Object.keys(contract).filter((key) => key.endsWith('Schema'));
    expect(schemas.length).toBeGreaterThan(250);
    schemas.forEach((key) => expect(doc).toContain(`#### \`${key.slice(0, -'Schema'.length)}\``));
    ApiErrorCodeSchema.options.forEach((code) => expect(doc).toContain(`\`${code}\``));
  });

  it('has a role matrix row for every method', () => {
    const matrix = doc.slice(doc.indexOf('## Role matrix'), doc.indexOf('## Realtime'));
    methods.forEach(({ id }) => expect(matrix).toMatch(new RegExp(`\\| \`${id.replace('.', '\\.')}\` \\| (yes|no) \\| (yes|no) \\| (yes|no) \\| (yes|no) \\| (yes|no) \\|`)));
    expect(matrix).toContain('| `audit.list` | no | no | no | no | yes |');
    expect(matrix).toContain('| `scoring.heartbeat` | no | no | no | yes | no |');
    expect(matrix).toContain('| `tournaments.list` | yes | yes | yes | yes | yes |');
  });
});
