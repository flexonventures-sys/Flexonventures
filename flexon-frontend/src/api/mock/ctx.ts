/**
 * What every handler of the mock works with: the store, the time, who is calling, and the side effects a
 * backend has (realtime events, alerts, the audit log, the message outbox). A handler fails by throwing `Fail`;
 * the adapter's edge turns it into the typed error and puts the store back as it was (state machines: "nothing changes").
 */
import {
  type Alert,
  type AlertBody,
  AlertSchema,
  type ApiError,
  type ApiErrorCode,
  type AuditAction,
  type AuditEntry,
  AuditEntrySchema,
  type Category,
  type ChannelEvent,
  type ChannelName,
  type Entry,
  type Instant,
  type Match,
  type OutboxMessage,
  OutboxMessageSchema,
  type Player,
  type PlayerContact,
  type RegistrationForm,
  type Session,
  type Team,
  type Tie,
  type Tournament,
  type User,
  channels,
} from '../../contract';

import type { Db } from './db';

export class Fail extends Error {
  /** `keep`: the failure itself changed something that must stay (a wrong code uses up an attempt). */
  constructor(
    readonly error: ApiError,
    readonly keep = false,
  ) {
    super(error.message);
    this.name = 'Fail';
  }
}

export function fail(code: ApiErrorCode, message: string, field?: string, params?: ApiError['params']): never {
  throw new Fail({ code, message, ...(field === undefined ? {} : { field }), ...(params === undefined ? {} : { params }) });
}
/** A failure that keeps what the handler changed before it. */
export function failKeeping(code: ApiErrorCode, message: string, params?: ApiError['params']): never {
  throw new Fail({ code, message, ...(params === undefined ? {} : { params }) }, true);
}
export const need = <T>(value: T | null | undefined, what: string): T => value ?? fail('not_found', `There is no ${what}`);

export interface Outgoing {
  channel: ChannelName;
  event: unknown;
}

/** What Playwright and tests set to steer the payment gateway. */
export interface GatewaySwitches {
  nextPayment: 'captured' | 'failed' | 'pending';
  nextRefund: 'processed' | 'failed';
}

export interface Ctx {
  db: Db;
  /** The mock clock at the start of the call, as milliseconds and as an instant. */
  now: number;
  at: Instant;
  session: Session | null;
  /** The secret key of `session` in `db.sessions`, or null with nobody logged in. */
  sessionKey: string | null;
  /** Realtime events of this call, delivered once it has succeeded. */
  events: Outgoing[];
  gateway: GatewaySwitches;
  /** The device that is calling, as the backend sees it (its IP address): set by the adapter, never by the caller. */
  origin: string;
  /** Points this tab at a session of `db.sessions` (login, switch), or at none (logout). Other tabs keep theirs. */
  actAs(sessionKey: string | null): void;
}

export const emit = <C extends ChannelName>(ctx: Ctx, channel: C, event: ChannelEvent<C>): void => {
  ctx.events.push({ channel, event });
};

// ---------- ids ----------

export function nextNumber(db: Db, kind: string): number {
  const next = (db.runtime.counters[kind] ?? 0) + 1;
  db.runtime.counters[kind] = next;
  return next;
}
export const nextId = (db: Db, kind: string, prefix = kind, width = 4): string => `${prefix}-${String(nextNumber(db, kind)).padStart(width, '0')}`;
/**
 * `bytes` random bytes as hex, from the platform's CSPRNG (SEC-18). Where there is none (an old native runtime)
 * the mock falls back to `Math.random`: it only ever stands in for the backend's `gen_random_bytes`.
 */
export function randomHex(bytes = 16): string {
  const out = new Uint8Array(bytes);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(out);
  else for (let i = 0; i < bytes; i += 1) out[i] = Math.floor(Math.random() * 256);
  return Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
}
/** A link token (partner, squad invite): 128 random bits, never a counter (SEC-18). */
export const nextToken = (_db: Db, kind: string): string => `${kind}-${randomHex(16)}`;

// ---------- lookups ----------

export const tournamentOf = (db: Db, id: string): Tournament => need(db.tournaments.find((t) => t.id === id), `tournament ${id}`);
export function categoryOf(db: Db, categoryId: string): { tournament: Tournament; category: Category } {
  for (const tournament of db.tournaments) {
    const category = tournament.categories.find((c) => c.id === categoryId);
    if (category) return { tournament, category };
  }
  return fail('not_found', `There is no category ${categoryId}`);
}
export const formOf = (db: Db, tournamentId: string): RegistrationForm => need(db.forms.find((f) => f.tournamentId === tournamentId), `form of ${tournamentId}`).form;
export const matchOf = (db: Db, id: string): Match => need(db.matches.find((m) => m.id === id), `match ${id}`);
export const entryOf = (db: Db, id: string): Entry => need(db.entries.find((e) => e.id === id), `entry ${id}`);
export const teamOf = (db: Db, id: string): Team => need(db.teams.find((t) => t.id === id), `team ${id}`);
export const tieOf = (db: Db, id: string): Tie => need(db.ties.find((t) => t.id === id), `tie ${id}`);
export const playerOf = (db: Db, id: string): Player => need(db.players.find((p) => p.id === id), `player ${id}`);
export const contactOf = (db: Db, playerId: string): PlayerContact => need(db.contacts.find((c) => c.playerId === playerId), `contact of ${playerId}`);
export const playerName = (db: Db, id: string): string => db.players.find((p) => p.id === id)?.name ?? id;
export const logOf = (db: Db, matchId: string) => db.logs[matchId as Match['id']] ?? [];
/** Not started yet: scheduled, or called to its court (D-22). */
export const notStarted = (match: Pick<Match, 'status'>): boolean => match.status === 'scheduled' || match.status === 'called';
/** Started and not finished: live, or suspended (ORG-075). The court is taken either way. */
export const isOnCourt = (match: Pick<Match, 'status'>): boolean => match.status === 'live' || match.status === 'suspended';

// ---------- who is calling ----------

export const isOrganiser = (ctx: Ctx): boolean => ctx.session?.role === 'organiser';
/** The logged-in account. A referee has none. */
export function userOf(ctx: Ctx): User {
  const user = ctx.db.users.find((u) => u.id === ctx.session?.userId);
  return user ?? fail('unauthenticated', 'Log in first');
}
/** Owner: own team with access on. Organiser: any team. Everyone else is refused, as row-level security will. */
export function requireTeamAccess(ctx: Ctx, team: Team): void {
  if (isOrganiser(ctx)) return;
  if (ctx.session?.role !== 'owner') fail('forbidden', 'Only the team owner or an organiser may do this');
  if (ctx.session.pausedTeamIds.includes(team.id)) fail('access_paused', `The organiser paused access to ${team.name}`);
  if (!ctx.session.teamIds.includes(team.id)) fail('forbidden', 'This is not your team');
}
export const ownsTeam = (ctx: Ctx, teamId: string | null): boolean => ctx.session?.role === 'owner' && teamId !== null && ctx.session.teamIds.some((id) => id === teamId);
/** Player: an entry they made or play in. Owner: their team's entry. Organiser: any. */
export function canSeeEntry(ctx: Ctx, entry: Entry): boolean {
  const session = ctx.session;
  if (!session) return false;
  if (session.role === 'organiser') return true;
  if (session.role === 'owner') return ownsTeam(ctx, entry.teamId);
  if (session.role === 'player') return entry.createdBy === session.userId || (session.playerId !== null && entry.playerIds.includes(session.playerId));
  return false;
}
export function requireEntry(ctx: Ctx, entryId: string): Entry {
  const entry = entryOf(ctx.db, entryId);
  if (!canSeeEntry(ctx, entry)) fail('forbidden', 'This is not your entry');
  return entry;
}
/** Referee: own court only (L-11). Organiser: any court. */
export function requireCourt(ctx: Ctx, court: number): void {
  if (isOrganiser(ctx)) return;
  if (ctx.session?.role !== 'referee' || ctx.session.court !== court) fail('forbidden', 'A referee scores only their own court');
}

// ---------- side effects ----------

type AuditRefs = Partial<Pick<AuditEntry, 'tournamentId' | 'matchId' | 'tieId' | 'entryId' | 'teamId' | 'paymentId' | 'reason' | 'before' | 'after'>>;

const SYSTEM: AuditEntry['actor'] = { role: 'system', userId: null, name: 'Flexon', court: null };
export const actorOf = (ctx: Ctx): AuditEntry['actor'] =>
  ctx.session ? { role: ctx.session.role, userId: ctx.session.userId, name: ctx.session.displayName, court: ctx.session.court } : SYSTEM;

/** One line of the audit log, which is also the organiser's activity log. */
export function audit(ctx: Ctx, action: AuditAction, refs: AuditRefs = {}, actor: AuditEntry['actor'] = actorOf(ctx)): void {
  const entry = AuditEntrySchema.parse({
    id: nextId(ctx.db, 'audit'),
    at: ctx.at,
    actor,
    action,
    tournamentId: null,
    matchId: null,
    tieId: null,
    entryId: null,
    teamId: null,
    paymentId: null,
    reason: null,
    before: null,
    after: null,
    ...refs,
  });
  ctx.db.audit.push(entry);
  emit(ctx, channels.organiserToday, { type: 'activity', entry });
}

export const unreadOf = (db: Db, userId: string, audience: Alert['audience']): number =>
  db.alerts.filter((a) => a.userId === userId && a.audience === audience && !a.isRead).length;

/** An alert for each of `userIds` (C-14: every alert has an event behind it), with its realtime event. */
export function alertUsers(
  ctx: Ctx,
  userIds: readonly (string | null | undefined)[],
  alert: { audience: Alert['audience']; tournamentId: string | null; categoryId?: string | null; body: AlertBody; link: Alert['link'] },
): void {
  const tournament = ctx.db.tournaments.find((t) => t.id === alert.tournamentId);
  for (const userId of new Set(userIds)) {
    if (!userId) continue;
    const row = AlertSchema.parse({
      id: nextId(ctx.db, 'alert', 'alert', 3),
      userId,
      audience: alert.audience,
      tournamentId: tournament?.id ?? null,
      tournamentName: tournament?.name ?? null,
      categoryName: tournament?.categories.find((c) => c.id === alert.categoryId)?.name ?? null,
      body: alert.body,
      link: alert.link,
      isRead: false,
      createdAt: ctx.at,
    });
    ctx.db.alerts.unshift(row);
    emit(ctx, channels.alerts(userId), { type: 'alert', alert: row, unread: unreadOf(ctx.db, userId, row.audience) });
  }
}

/** Users who follow a match: directly, through its category or through its whole tournament. */
export const followersOf = (db: Db, match: Pick<Match, 'id' | 'tournamentId' | 'categoryId'>): string[] =>
  db.follows
    .filter(
      (f) =>
        f.matchIds.includes(match.id) ||
        f.tournaments.some((t) => t.tournamentId === match.tournamentId && (t.categories === 'all' || t.categories.includes(match.categoryId))),
    )
    .map((f) => f.userId);
export const tournamentFollowers = (db: Db, tournamentId: string): string[] =>
  db.follows.filter((f) => f.tournaments.some((t) => t.tournamentId === tournamentId)).map((f) => f.userId);
export const usersOfPlayers = (db: Db, playerIds: readonly string[]): string[] => db.users.filter((u) => u.playerId !== null && playerIds.includes(u.playerId)).map((u) => u.id);
/** The accounts of everyone who plays in an entry, and the account that made it. */
export const usersOfEntry = (db: Db, entry: Entry): string[] => [entry.createdBy, ...usersOfPlayers(db, entry.playerIds)];
/** The owner's account: the one the team names, else the account of the mobile the organiser registered (before its first login is linked). */
export const ownerOf = (db: Db, teamId: string | null): string | null => {
  const owner = db.teams.find((t) => t.id === teamId)?.owner;
  return owner ? (owner.userId ?? db.users.find((u) => u.mobile === owner.mobile)?.id ?? null) : null;
};

/** Players and followers of a match hear about it (state machine 2). */
export function alertMatch(ctx: Ctx, match: Match, body: AlertBody): void {
  const players = usersOfPlayers(ctx.db, match.sides.flatMap((s) => s.playerIds));
  alertUsers(ctx, [...players, ...followersOf(ctx.db, match)], {
    audience: 'player',
    tournamentId: match.tournamentId,
    categoryId: match.categoryId,
    body,
    link: { type: 'match', matchId: match.id },
  });
}

export const maskMobile = (mobile: string): string => `+91 •••••• ${mobile.slice(-4)}`;
export const maskEmail = (email: string): string => `${email.slice(0, 1)}••@${email.split('@')[1] ?? ''}`;

/** A transactional message leaves through the outbox (C-22). Only what may be read is kept: never the body. */
export function notify(
  ctx: Ctx,
  message: { kind: OutboxMessage['kind']; channel: OutboxMessage['channel']; to: string; entryId?: string | null; paymentId?: string | null; teamId?: string | null },
): OutboxMessage {
  const row = OutboxMessageSchema.parse({
    id: nextId(ctx.db, 'message', 'msg'),
    kind: message.kind,
    channel: message.channel,
    sentTo: message.channel === 'email' ? maskEmail(message.to) : maskMobile(message.to),
    status: 'sent',
    entryId: message.entryId ?? null,
    paymentId: message.paymentId ?? null,
    teamId: message.teamId ?? null,
    createdAt: ctx.at,
  });
  ctx.db.outbox.unshift(row);
  return row;
}

// ---------- lists ----------

/** One page of a list. The cursor is the offset as text: opaque to callers, which is all the contract promises. */
export function page<T>(items: readonly T[], input: { cursor?: string | undefined; limit?: number | undefined }): { items: T[]; nextCursor: string | null; total: number } {
  const start = Math.max(0, Number(input.cursor ?? 0) || 0);
  const end = start + (input.limit ?? 20);
  return { items: items.slice(start, end), nextCursor: end < items.length ? String(end) : null, total: items.length };
}

export const includesText = (text: string, query: string | undefined): boolean => !query || text.toLowerCase().includes(query.trim().toLowerCase());
