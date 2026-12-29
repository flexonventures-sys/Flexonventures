/**
 * The FLEXON backend engine for production (handover part 2, "swap the mock adapter").
 *
 * The prototype's backend logic lives in `src/api/mock`: one handler per method of `apiSpec`, over a relational
 * store in the contract's own shapes, running the rules engines of `src/lib` and the role checks row-level
 * security must keep. This module runs those handlers on the server, one call at a time, the way `core.ts` runs
 * them in the browser (input schema, the clock's own work, access, handler, output schema, commit or roll back),
 * with three differences that production needs:
 *
 *  - the store is persisted by the caller (Postgres, as cells), never rolled over at midnight and never seeded
 *    with demo data: `initialDb` starts with the FLEXON home, settings and the venue's courts only;
 *  - time is the server's own clock, the demo ticker never runs and `auth.demoCodeHint` does not exist;
 *  - login codes are random and court PINs are HMAC-hashed (hooks below), and codes leave through `deliveries`.
 *
 * It is bundled with esbuild into `lib/fx/engine.mjs` for the Next.js API (`scripts/build-engine.mjs`).
 */
import { type BuilderPlan, type Result, type Role, type Session, type SportKey, err, ok, validationError } from '../src/contract';
import { type ApiNamespace, type MethodSpec, apiSpec } from '../src/api/client';
import { type Ctx, Fail } from '../src/api/mock/ctx';
import { type Db, RuntimeSchema, cellsOf, dbFromSeed } from '../src/api/mock/db';
import { refreshSession, sessionEnd } from '../src/api/mock/domain/session';
import { sweep } from '../src/api/mock/domain/sweep';
import { alerts } from '../src/api/mock/handlers/alerts';
import { auth } from '../src/api/mock/handlers/auth';
import { draw } from '../src/api/mock/handlers/draw';
import { entries } from '../src/api/mock/handlers/entries';
import { guide } from '../src/api/mock/handlers/guide';
import { matches } from '../src/api/mock/handlers/matches';
import { media } from '../src/api/mock/handlers/media';
import { audit, enquiries, organiser, system } from '../src/api/mock/handlers/misc';
import { payments } from '../src/api/mock/handlers/payments';
import { players } from '../src/api/mock/handlers/players';
import { schedule } from '../src/api/mock/handlers/schedule';
import { scoring } from '../src/api/mock/handlers/scoring';
import { setup } from '../src/api/mock/handlers/setup';
import { site } from '../src/api/mock/handlers/site';
import { teams } from '../src/api/mock/handlers/teams';
import { tournaments } from '../src/api/mock/handlers/tournaments';
import { SeedSchema, VENUE_TIME_ZONE, buildSeed } from '../src/api/mock/seed';
import { venueDate } from '../src/api/mock/time';
import { READ_OFF_PICTURES, ivAi, missedGaps } from '../src/copy/iv-ai';
import { analyzeFormat } from '../src/lib/guide/analyze';
import { dropFalseGaps, planFromReading, planFromText, repairPlan, repairRupees } from '../src/lib/guide/plan';

export type { Db };
export { SeedSchema, RuntimeSchema };

const handlers = { auth, tournaments, entries, players, teams, matches, scoring, draw, schedule, alerts, payments, setup, enquiries, audit, media, organiser, system, site, guide } as unknown as Record<
  string,
  Record<string, ((input: unknown, ctx: Ctx) => unknown) | undefined>
>;

/** Codes any method may answer; a method's own list in `apiSpec` adds to these. */
const COMMON = ['validation', 'unauthenticated', 'forbidden', 'not_found', 'rate_limited', 'network', 'internal'];
const SLIDE_MS = 5 * 60_000;

/**
 * Methods production does not take yet. Payments go through Razorpay, not the prototype's simulated gateway, so
 * these answer `not_implemented` until the Razorpay functions are wired (handover part 2, "Razorpay").
 */
const BLOCKED = new Set(['payments.pay', 'payments.processRefund', 'payments.declineRefund', 'payments.payTeamFee']);

declare global {
  // Hooks the prototype's code reads where production differs (seed/venue.ts, handlers/auth.ts).
  var __FX_HASH_PIN__: ((court: number, pin: string) => string) | undefined;
  var __FX_NEW_CODE__: (() => string) | undefined;
}

export interface EngineHooks {
  /** HMAC of a court PIN; the store holds only this. */
  hashPin(court: number, pin: string): string;
  /** A new six-digit login code. */
  newCode(): string;
  /** The public origin of the web app, for the URLs of the home's seed pictures. */
  origin: string;
}
export function installHooks(hooks: EngineHooks): void {
  globalThis.__FX_HASH_PIN__ = hooks.hashPin;
  globalThis.__FX_NEW_CODE__ = hooks.newCode;
  // `seed/site-photos.ts` builds the home pictures' URLs from `location` where there is no asset server.
  (globalThis as { location?: { href: string } }).location = { href: hooks.origin.replace(/\/?$/, '/') };
}

/** A login code the call asked to send: the caller delivers it (WhatsApp, SMS or email) after the commit. */
export interface Delivery {
  requestId: string;
  channel: 'whatsapp' | 'sms' | 'email';
  destination: string;
  code: string;
}

export interface CallOutcome {
  result: Result<unknown>;
  /** Whether `db` changed and must be saved (a write, or a read that the clock's work or a session slide changed). */
  changed: boolean;
  /** Realtime events to publish, in order. */
  events: { channel: string; event: unknown }[];
  /** The session key the caller acts in after the call (login, switch, logout change it). */
  sessionKey: string | null;
  deliveries: Delivery[];
}

const allows = (access: readonly string[], session: Session | null): boolean =>
  access.includes('anyone') || (session !== null && (access.includes('signed_in') || access.includes(session.role)));

/**
 * Runs one call against `db`, mutating it in place on success. On failure nothing of `db` changes except what a
 * failure keeps on purpose (a wrong code uses up an attempt): the call works on a copy that is only adopted when
 * it should be.
 */
export function runCall(store: { db: Db }, input: { method: string; input: unknown; sessionKey: string | null; origin: string; now?: number }): CallOutcome {
  const now = input.now ?? Date.now();
  const at = new Date(now).toISOString();
  const [namespace = '', name = ''] = input.method.split('.');
  const spec = (apiSpec as unknown as Record<string, Record<string, MethodSpec | undefined>>)[namespace]?.[name];
  const handler = handlers[namespace]?.[name];
  let sessionKey = input.sessionKey;
  const none = (result: Result<unknown>): CallOutcome => ({ result, changed: false, events: [], sessionKey, deliveries: [] });
  if (!spec || !handler) return none(err('not_found', `There is no method ${input.method}`));
  if (BLOCKED.has(input.method)) return none(err('not_implemented', 'Online payment is being connected to Razorpay'));

  const parsed = spec.input.safeParse(input.input);
  if (!parsed.success) return none(validationError(parsed.error));
  // Until Razorpay is connected (BLOCKED above), a registration form never collects the fee online: an entry is
  // then settled without an order (confirmed, or sent for review) and the organiser takes the fee at the venue.
  const sent = parsed.data as { form?: { controls?: { collectsFee?: boolean } } } | null;
  if (sent?.form?.controls?.collectsFee === true) sent.form.controls.collectsFee = false;

  const work: Db = structuredClone(store.db);
  const events: { channel: string; event: unknown }[] = [];
  const codesBefore = new Set(work.runtime.codeRequests.map((r) => `${r.id}|${r.expiresAt}`));

  const makeCtx = (asSystem: boolean): Ctx => {
    const session = asSystem || sessionKey === null ? null : refreshSession(work, work.sessions[sessionKey], now);
    return {
      db: work,
      now,
      at,
      session,
      sessionKey: session ? sessionKey : null,
      events: [],
      gateway: { nextPayment: 'captured', nextRefund: 'processed' },
      origin: input.origin,
      actAs: (key) => {
        sessionKey = key;
      },
    };
  };

  // The clock's own work, as the system (entries open and close, holds end, windows open).
  const sys = makeCtx(true);
  let swept = false;
  try {
    swept = sweep(sys) !== false;
    work.runtime.sweptAt = at;
    events.push(...sys.events);
  } catch (error) {
    if (!(error instanceof Fail)) throw error;
  }
  // The day the store stands on, for the handlers that read it (venue time zone, the referee's day).
  work.anchor = { matchday: venueDate(now, VENUE_TIME_ZONE), timeZone: VENUE_TIME_ZONE, snapshotAt: at };

  const ctx = makeCtx(false);
  if (sessionKey !== null && ctx.session === null) sessionKey = null;
  if (!allows(spec.access, ctx.session)) {
    const result = ctx.session ? err('forbidden', `A ${ctx.session.role} may not call ${input.method}`) : err('unauthenticated', 'Log in first');
    return adopt(swept, result);
  }
  // SEC-11: an organiser's or owner's session ends some hours after its last call.
  let slid = false;
  const stored = ctx.session && ctx.sessionKey !== null ? work.sessions[ctx.sessionKey] : undefined;
  if (ctx.session && stored && stored.role !== 'referee') {
    const next = sessionEnd(stored.role as Exclude<Role, 'referee'>, stored.startedAt, now);
    if (Date.parse(next) - Date.parse(stored.expiresAt) >= SLIDE_MS) {
      stored.expiresAt = next;
      ctx.session = { ...ctx.session, expiresAt: next };
      slid = true;
    }
  }

  function deliveriesOf(db: Db): Delivery[] {
    return db.runtime.codeRequests
      .filter((r) => r.code !== '' && !r.isUsed && !codesBefore.has(`${r.id}|${r.expiresAt}`))
      .map((r) => ({ requestId: r.id, channel: r.channel as Delivery['channel'], destination: r.destination, code: r.code }));
  }
  function adopt(keep: boolean, result: Result<unknown>, withEvents: { channel: string; event: unknown }[] = []): CallOutcome {
    if (keep) store.db = work;
    return { result, changed: keep, events: keep ? [...events, ...withEvents] : [], sessionKey, deliveries: keep ? deliveriesOf(work) : [] };
  }

  try {
    const output = spec.output.safeParse(handler(parsed.data, ctx));
    if (!output.success) {
      console.error(`${input.method} answered a shape its schema refuses`, JSON.stringify(output.error.issues.slice(0, 3)));
      return adopt(swept || slid, err('internal', `${input.method} could not answer`));
    }
    return adopt(spec.kind === 'write' || swept || slid, ok(output.data), ctx.events);
  } catch (error) {
    if (!(error instanceof Fail)) {
      console.error(`${input.method} failed`, error);
      return adopt(false, err('internal', `${input.method} could not answer`));
    }
    if (!COMMON.includes(error.error.code) && !spec.errors.includes(error.error.code)) console.error(`${input.method} answered an unlisted error code`, error.error);
    // A failure that keeps its change (a wrong code counted) is saved; any other leaves the store as it was.
    return error.keep ? adopt(true, { ok: false, error: error.error }, ctx.events) : adopt(swept || slid, { ok: false, error: error.error });
  }
}

/** Who may hear a channel (`core.ts` `hears`): alerts of one user, a team's owner, organisers. */
export function hears(channel: string, session: Session | null): boolean {
  const [family, id = ''] = channel.split(':');
  if (family === 'alerts') return session?.userId === id;
  if (family === 'team') return session?.role === 'organiser' || (session?.role === 'owner' && session.teamIds.some((t) => t === id));
  if (family === 'organiser') return session?.role === 'organiser';
  return true;
}

export function sessionOf(db: Db, key: string | null, now = Date.now()): Session | null {
  return key === null ? null : refreshSession(db, db.sessions[key], now);
}

/** The store cut into cells (one per table, match log, photo and session), as the database keeps it. */
export function toCells(db: Db): Map<string, unknown> {
  return cellsOf(db);
}

/**
 * The first production store: the FLEXON home's four businesses with their pictures and sliding text, the
 * login and payment settings, the venue's four courts with no PIN, and the organiser allow-list. No demo
 * tournaments, players, entries or matches.
 */
export function initialDb(organisers: { email: string; name: string }[], now = Date.now()): Db {
  const seed = buildSeed(new Date(now));
  const at = new Date(now).toISOString();
  const db = dbFromSeed(seed);
  const users = organisers.map((o, i) => ({ id: `u-org-${i + 1}`, name: o.name, roles: ['organiser' as const], playerId: null, mobile: null, email: o.email.toLowerCase(), createdAt: at }));
  return {
    ...db,
    anchor: { matchday: venueDate(now, VENUE_TIME_ZONE), timeZone: VENUE_TIME_ZONE, snapshotAt: at },
    users: users as unknown as Db['users'],
    organisers: users.map((u) => ({ userId: u.id, name: u.name, email: u.email, addedAt: at })) as unknown as Db['organisers'],
    players: [],
    contacts: [],
    tournaments: [],
    forms: [],
    entries: [],
    teams: [],
    ties: [],
    lineups: [],
    draws: [],
    matches: [],
    logs: {},
    courts: seed.courts.map((c) => ({ ...c, refereeName: `Court ${c.number} referee`, refereeMobile: null, streamUrl: null, pinHash: null, pinSetAt: null })) as unknown as Db['courts'],
    presence: [],
    follows: [],
    alerts: [],
    orders: [],
    payments: [],
    refunds: [],
    outbox: [],
    audit: [],
    enquiries: [],
    site: seed.site.map((b) => ({ ...b, updatedAt: at })),
    siteTicker: { ...seed.siteTicker, items: seed.siteTicker.items.filter((i) => i.kind === 'fact') },
    media: seed.media.filter((m) => m.purpose === 'site_photo'),
    mediaData: {},
    runtime: {
      ...db.runtime,
      // Entry numbers read FX-1001 onwards (the contract wants four to six digits).
      counters: { entry: 1000 },
      partnerTokens: {},
      squadTokens: {},
      everFollowed: [],
      ticker: { isOn: false, seed: 0, step: 0 },
      sweptAt: at,
    },
    sessions: {},
  };
}

export const NAMESPACES = Object.keys(apiSpec) as ApiNamespace[];

/** Whether a method reads or writes (`apiSpec`); unknown methods count as writes. */
export function methodKind(method: string): 'read' | 'write' {
  const [namespace = '', name = ''] = method.split('.');
  const spec = (apiSpec as unknown as Record<string, Record<string, MethodSpec | undefined>>)[namespace]?.[name];
  return spec?.kind === 'read' ? 'read' : 'write';
}

/** Production: IV-AI's builder knowledge, the language model's instructions (app/api/v1/rpc). */
export { builderKnowledge } from '../src/copy/iv-ai';

/**
 * IV-AI's reply as the organiser reads it: the plan block taken out and checked, every gap FLEXON itself reads in
 * the text but the model did not mention added, and the plan for the builder (the model's, else FLEXON's reading).
 */
export function finishGuide(reply: string, input: { messages: readonly { text: string }[]; attachment?: { text?: string } | null }): { text: string; plan: BuilderPlan | null; sport: SportKey | null } {
  const { text: words, plan: raw } = planFromText(reply);
  const fromPictures = !!input.attachment?.text?.startsWith(READ_OFF_PICTURES);
  let text = dropFalseGaps(words);
  const given = `${input.attachment?.text ?? ''}\n${input.messages[input.messages.length - 1]?.text ?? ''}`;
  const reading = analyzeFormat(given);
  // Everything said so far counts: a follow-up ("now add mixed") repeats none of the format.
  let plan = raw ? repairPlan(raw, `${input.attachment?.text ?? ''}\n${input.messages.map((m) => m.text).join('\n')}`, reading) : null;
  let rupees: string[] = [];
  if (plan && fromPictures) ({ plan, text, changed: rupees } = repairRupees(plan, text));
  const isFormat = plan !== null || !!input.attachment?.text;
  const missed = [...(rupees.length > 0 ? [ivAi.rupeesFixed(rupees.join(', '))] : []), ...(fromPictures ? [ivAi.checkAmounts] : []), ...(isFormat ? missedGaps(reading.gaps, text) : [])];
  return {
    text: missed.length > 0 ? `${text}\n\n### Also check\n\n${missed.map((g) => `- ${g}`).join('\n')}` : text,
    plan: plan ?? (isFormat ? planFromReading(reading) : null),
    sport: plan?.sport ?? reading.sport,
  };
}
