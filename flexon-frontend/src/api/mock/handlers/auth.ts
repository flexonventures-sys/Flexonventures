/**
 * Logins (L-11, C-21): codes for players, owners and organisers; court and PIN for referees. The limits are the
 * ones the backend must keep (SEC-01 to SEC-03, SEC-06 of `docs/security-review.md`): counted per destination and
 * per device across requests, never reset by asking again, and the same answer for a registered destination as
 * for one that is not.
 */
import { CODE_POLICY, CodeRequestIdSchema, MatchIdSchema, PlayerContactSchema, PlayerSchema, type Session, SessionSchema, UserSchema, channels, pinLockSecondsAfter } from '../../../contract';
import type { mockOnlySpec } from '../../client';
import { type Ctx, emit, fail, failKeeping, maskEmail, maskMobile, need, nextId, notify, randomHex, userOf } from '../ctx';
import type { CodeRequestRecord, Db } from '../db';
import { ownerTeams, rolesOf, sessionEnd } from '../domain/session';
import { DEMO, hashPin } from '../seed';
import { DAY, addDays, iso, venueDate, venueInstant } from '../time';

import type { Handler, Handlers } from './types';

const SECOND = 1000;
const HOUR = 3600 * SECOND;

const publicOf = ({ id, channel, sentTo, expiresAt, resendAvailableAt, attemptsLeft, resendsLeft, isNewAccount }: CodeRequestRecord) => ({ id, channel, sentTo, expiresAt, resendAvailableAt, attemptsLeft, resendsLeft, isNewAccount });

/** The wait before the next code after `sent` codes nobody logged in with: 30 s, then doubling, at most 15 minutes. */
const waitAfter = (sent: number): number => Math.min(CODE_POLICY.resendAfterSeconds * 2 ** Math.max(0, sent - 1), CODE_POLICY.resendMaxSeconds) * SECOND;

/** Sends the code, unless the destination is not registered for the role (SEC-06): then nothing goes, and it looks the same. */
function send(ctx: Ctx, request: CodeRequestRecord, waitMs: number): void {
  request.expiresAt = iso(ctx.now + CODE_POLICY.expiresInSeconds * SECOND);
  request.resendAvailableAt = iso(ctx.now + waitMs);
  if (request.code !== '') notify(ctx, { kind: 'login_code', channel: request.channel, to: request.destination });
}

/** A destination's codes since it last logged in, newest last: those of the last hour and day, and the wrong codes of the hour (SEC-01). */
function historyOf(ctx: Ctx, destination: string) {
  const all = ctx.db.runtime.codeRequests.filter((r) => r.destination === destination);
  const since = Math.max(Number.NEGATIVE_INFINITY, ...all.filter((r) => r.isVerified).map((r) => Date.parse(r.requestedAt)));
  const open = all.filter((r) => !r.isVerified && Date.parse(r.requestedAt) > since);
  const within = (ms: number) => open.filter((r) => ctx.now - Date.parse(r.requestedAt) < ms);
  const hour = within(HOUR);
  return { hour, day: within(DAY), failures: hour.reduce((sum, r) => sum + r.failed, 0) };
}

/** A new code request, past the limits of SEC-01 for its destination and this device. Logins and a player's new mobile (PLAY-045) share them. */
export function issueCode(
  ctx: Ctx,
  issue: Pick<CodeRequestRecord, 'channel' | 'destination' | 'role' | 'code' | 'isNewAccount' | 'purpose' | 'playerId'>,
): ReturnType<typeof publicOf> {
  const { db } = ctx;
  const { destination } = issue;
  // SEC-01: limits per destination and per device, counted across requests.
  const lockedUntil = db.runtime.codeLocks[destination];
  if (lockedUntil && ctx.now < Date.parse(lockedUntil)) fail('too_many_attempts', 'Too many wrong codes: try again later', undefined, { retryAt: lockedUntil });
  const { hour, day, failures } = historyOf(ctx, destination);
  const later = (retryAt: number) => fail('rate_limited', 'Too many codes were asked for: try again later', undefined, { retryAt: iso(retryAt) });
  const [firstOfDay] = day;
  if (firstOfDay && day.length >= CODE_POLICY.requestsPerDay) later(Date.parse(firstOfDay.requestedAt) + DAY);
  const [firstOfHour] = hour;
  if (firstOfHour && hour.length >= CODE_POLICY.requestsPerHour) later(Date.parse(firstOfHour.requestedAt) + HOUR);
  const last = hour[hour.length - 1];
  // An unused request blocks the next until its resend time, whether or not it has attempts left.
  if (last && ctx.now < Date.parse(last.resendAvailableAt)) fail('rate_limited', 'A code was just sent: wait for the resend timer', undefined, { retryAt: last.resendAvailableAt });
  const fromDevice = db.runtime.codeRequests.filter((r) => r.origin === ctx.origin && !r.isVerified && ctx.now - Date.parse(r.requestedAt) < HOUR);
  const [firstFromDevice] = fromDevice;
  if (firstFromDevice && fromDevice.length >= CODE_POLICY.requestsPerDevicePerHour) later(Date.parse(firstFromDevice.requestedAt) + HOUR);
  // Wrong codes carry over: a new request has only what is left of the hour's allowance.
  const attemptsLeft = Math.min(CODE_POLICY.maxAttempts, CODE_POLICY.failuresPerHour - failures);
  if (attemptsLeft <= 0) fail('too_many_attempts', 'Too many wrong codes: try again later');
  // Only the newest request of a destination takes a code.
  for (const r of db.runtime.codeRequests) if (r.destination === destination && !r.isUsed) r.isUsed = true;
  const request: CodeRequestRecord = {
    ...issue,
    // SEC-18: a request id is random, so nobody can guess another person's.
    id: CodeRequestIdSchema.parse(`code-${randomHex(16)}`),
    sentTo: issue.channel === 'email' ? maskEmail(destination) : maskMobile(destination),
    expiresAt: ctx.at,
    resendAvailableAt: ctx.at,
    attemptsLeft,
    resendsLeft: CODE_POLICY.maxResends,
    isUsed: false,
    isVerified: false,
    failed: 0,
    origin: ctx.origin,
    requestedAt: ctx.at,
  };
  send(ctx, request, waitAfter(hour.length + 1));
  db.runtime.codeRequests.push(request);
  return publicOf(request);
}

/**
 * Checks a code against its request: a wrong one counts against the request and, over all its requests, the
 * destination's hour (SEC-01); a right one ends the request and clears the destination's history.
 */
export function checkCode(ctx: Ctx, request: CodeRequestRecord, code: string): void {
  const { db } = ctx;
  const lockedUntil = db.runtime.codeLocks[request.destination];
  if (lockedUntil && ctx.now < Date.parse(lockedUntil)) fail('too_many_attempts', 'Too many wrong codes: try again later', undefined, { retryAt: lockedUntil });
  if (request.attemptsLeft === 0) fail('too_many_attempts', 'Too many wrong codes: ask for a new code');
  if (request.isUsed || ctx.now >= Date.parse(request.expiresAt)) fail('code_expired', 'This code has expired: ask for a new one');
  // A request that sent nothing (SEC-06) has no code: every try is wrong, and counts like any other.
  if (request.code === '' || code !== request.code) {
    request.attemptsLeft -= 1;
    request.failed += 1;
    if (historyOf(ctx, request.destination).failures >= CODE_POLICY.failuresPerHour) {
      const until = iso(ctx.now + CODE_POLICY.destinationLockSeconds * SECOND);
      db.runtime.codeLocks[request.destination] = until;
      request.attemptsLeft = 0;
      failKeeping('too_many_attempts', 'Too many wrong codes: this login is locked for an hour', { retryAt: until });
    }
    if (request.attemptsLeft === 0) failKeeping('too_many_attempts', 'Too many wrong codes: ask for a new code');
    failKeeping('code_invalid', 'That code is not right', { attemptsLeft: request.attemptsLeft });
  }
  request.isUsed = true;
  // A right code proves the destination: its history stops counting (SEC-01).
  request.isVerified = true;
  delete db.runtime.codeLocks[request.destination];
}

function startSession(ctx: Ctx, session: Session): Session {
  const { sessions } = ctx.db;
  // Sessions that have ended go: nothing can bring one back, since its end has passed.
  for (const [key, kept] of Object.entries(sessions)) if (ctx.now >= Date.parse(kept.expiresAt)) delete sessions[key];
  // A new secret for every login: a scorer lock taken under the last one is not this session's (SEC-04). Only
  // the calling tab points at it, so the sessions of other tabs stay as they are.
  const key = randomHex(16);
  sessions[key] = session;
  ctx.actAs(key);
  return session;
}

type PinTries = Db['runtime']['pinAttempts'][string];
const today = (tries: PinTries | undefined, day: string): PinTries => (tries && tries.day === day ? tries : { failed: 0, lockedUntil: null, day });

/**
 * Checks a court PIN for the calling device (SEC-02, SEC-03): every five wrong PINs lock this court's login on
 * this device for longer (1, 5, 15, then 60 minutes), the count is kept for the venue day and a lock never resets
 * it, and organisers hear of each lock and of every tenth wrong PIN on the court from all devices. Other devices
 * and live sessions are not touched. Used by the login and by a referee's scorer takeover.
 */
export function checkPin(ctx: Ctx, court: { number: number; pinHash: string | null }, pin: string): void {
  const { db } = ctx;
  const day = venueDate(ctx.now, db.anchor.timeZone);
  const key = `${court.number}|${ctx.origin}`;
  const mine = (db.runtime.pinAttempts[key] = today(db.runtime.pinAttempts[key], day));
  const locked = 'Too many wrong PINs: this court is locked on this device for a while';
  if (mine.lockedUntil && ctx.now < Date.parse(mine.lockedUntil)) fail('too_many_attempts', locked, undefined, { retryAt: mine.lockedUntil });
  if (court.pinHash !== null && hashPin(court.number, pin) === court.pinHash) {
    db.runtime.pinAttempts[key] = { failed: 0, lockedUntil: null, day };
    return;
  }
  const total = (db.runtime.pinAttempts[String(court.number)] = today(db.runtime.pinAttempts[String(court.number)], day));
  mine.failed += 1;
  total.failed += 1;
  const alert = (lockedUntil: string | null) => emit(ctx, channels.organiserToday, { type: 'pin_lockout', court: court.number, failedToday: total.failed, lockedUntil });
  if (mine.failed % CODE_POLICY.pinMaxAttempts === 0) {
    mine.lockedUntil = iso(ctx.now + pinLockSecondsAfter(mine.failed) * SECOND);
    alert(mine.lockedUntil);
    failKeeping('too_many_attempts', locked, { retryAt: mine.lockedUntil });
  }
  if (total.failed % CODE_POLICY.pinAlertEvery === 0) alert(null);
  const attemptsLeft = CODE_POLICY.pinMaxAttempts - (mine.failed % CODE_POLICY.pinMaxAttempts);
  failKeeping('pin_invalid', 'That PIN is not right', { attemptsLeft, lockSeconds: pinLockSecondsAfter(mine.failed + attemptsLeft) });
}

export const auth: Handlers<'auth'> & { demoCodeHint: Handler<(typeof mockOnlySpec)['auth']['demoCodeHint']> } = {
  getSession: (_input, ctx) => ctx.session,

  getLoginChannels: (_input, ctx) => ({ channels: ctx.db.settings.loginCodes.channels.filter((c) => c.isOn).map((c) => c.channel) }),

  requestCode: (input, ctx) => {
    const { db } = ctx;
    const destination = input.channel === 'email' ? input.email.toLowerCase() : input.mobile;
    // A captain may also log in by email: the email on the player profile that carries the registered, proven mobile.
    const owned =
      input.channel === 'email'
        ? db.contacts
            .filter((c) => c.email?.toLowerCase() === destination)
            .map((c) => ownerTeams(db, { id: '', mobile: null, playerId: c.playerId }))
            .reduce((all, t) => ({ teamIds: [...all.teamIds, ...t.teamIds], pausedTeamIds: [...all.pausedTeamIds, ...t.pausedTeamIds] }), ownerTeams(db, { id: '', mobile: null, email: destination }))
        : ownerTeams(db, { id: '', mobile: input.mobile });
    const isOwner = owned.teamIds.length + owned.pausedTeamIds.length > 0;
    const isOrganiserEmail = input.channel === 'email' && db.organisers.some((o) => o.email.toLowerCase() === destination);
    const isKnownPlayer = db.contacts.some((c) => c.mobile === destination);
    // No role chosen (the one log-in entry): go by what the mobile or email is registered as.
    const role = input.role ?? (isOrganiserEmail ? 'organiser' : isOwner && !isKnownPlayer ? 'owner' : 'player');
    // SEC-06: an email off the organiser list, or a mobile no team is registered to, gets the same answer and no
    // code. A paused team's owner gets a code; the session says the team is paused, after the mobile is proven.
    const isRegistered = role === 'organiser' ? isOrganiserEmail : role === 'owner' ? isOwner : true;
    // C-21: the setting governs player logins only; owners always use WhatsApp, organisers email.
    if (role === 'player' && !db.settings.loginCodes.channels.some((c) => c.channel === input.channel && c.isOn)) {
      fail('validation', 'This login channel is switched off', 'channel');
    }
    return issueCode(ctx, {
      channel: input.channel,
      destination,
      role,
      // shortcut: every demo code is the prototype's 482913 (questions-log 9); the backend makes a new one each time.
      // Production (server/engine.ts) installs a random code and delivers it.
      code: isRegistered ? (globalThis.__FX_NEW_CODE__?.() ?? DEMO.loginCode) : '',
      // Ask for the name before the code (PLAY "new mobile"): nobody has logged in or been registered with it.
      // Player logins only (D-C33): an owner or organiser login tells nothing about who is registered.
      isNewAccount:
        role === 'player' &&
        !db.users.some((u) => (input.channel === 'email' ? u.email?.toLowerCase() === destination : u.mobile === destination)) &&
        !db.contacts.some((c) => (input.channel === 'email' ? c.email?.toLowerCase() === destination : c.mobile === destination)) &&
        !isOwner,
      purpose: 'login',
      playerId: null,
    });
  },

  resendCode: (input, ctx) => {
    const request = need(ctx.db.runtime.codeRequests.find((r) => r.id === input.requestId), 'code request');
    if (request.isUsed || request.attemptsLeft === 0) fail('code_expired', 'This code request has ended: ask for a new code');
    if (request.resendsLeft === 0) fail('too_many_attempts', 'No resend is left: ask for a new code');
    if (ctx.now < Date.parse(request.resendAvailableAt)) fail('rate_limited', 'Wait for the resend timer', undefined, { retryAt: request.resendAvailableAt });
    request.resendsLeft -= 1;
    // Each resend doubles the wait before the next (SEC-01).
    send(ctx, request, waitAfter(CODE_POLICY.maxResends - request.resendsLeft + 1));
    return publicOf(request);
  },

  verifyCode: (input, ctx) => {
    const { db } = ctx;
    // A code to a player's new mobile never logs anyone in (PLAY-045).
    const request = need(db.runtime.codeRequests.find((r) => r.id === input.requestId && r.purpose === 'login'), 'code request');
    checkCode(ctx, request, input.code);
    const isEmail = request.channel === 'email';
    let user = db.users.find((u) => (isEmail ? u.email?.toLowerCase() === request.destination : u.mobile === request.destination));
    // A player who logs in by email: the address is on their profile.
    if (!user && isEmail) user = db.users.find((u) => db.contacts.some((c) => c.playerId === u.playerId && c.email?.toLowerCase() === request.destination));
    if (!user) {
      // A first login makes the account: a profile for a player, an account with no profile for an owner the organiser registered.
      const id = nextId(db, 'player', 'p');
      // An owner the organiser registered keeps the name they were registered with.
      const registered = isEmail ? undefined : db.teams.find((t) => t.owner?.mobile === request.destination)?.owner?.name;
      const name = input.name ?? registered ?? request.sentTo;
      const playerId = request.role === 'player' ? id : null;
      if (playerId) {
        db.players.push(PlayerSchema.parse({ id, name, area: '', gender: 'M', rating: 3, duprId: null, photoUrl: null, stats: { played: 0, won: 0, titles: 0 }, isMobileVerified: !isEmail, createdAt: ctx.at }));
        db.contacts.push(PlayerContactSchema.parse({ playerId: id, mobile: isEmail ? null : request.destination, mobileVerifiedAt: null, email: isEmail ? request.destination : null, emailVerifiedAt: null, dateOfBirth: null, tshirtSize: null, club: null, emergencyContact: null }));
      }
      user = UserSchema.parse({ id: `u-${id}`, name, roles: [request.role], playerId, mobile: isEmail ? null : request.destination, email: isEmail ? request.destination : null, createdAt: ctx.at });
      db.users.push(user);
    }
    const contact = db.contacts.find((c) => c.playerId === user.playerId);
    const player = db.players.find((p) => p.id === user.playerId);
    if (contact && isEmail) contact.emailVerifiedAt = ctx.at;
    if (contact && !isEmail) contact.mobileVerifiedAt = ctx.at;
    if (player && !isEmail) player.isMobileVerified = true;
    for (const team of db.teams) if (team.owner && team.owner.mobile === user.mobile && team.owner.userId === null) team.owner.userId = user.id;
    const availableRoles = rolesOf(db, user);
    if (!availableRoles.includes(request.role)) fail('forbidden', `This account cannot act as ${request.role}`);
    return startSession(
      ctx,
      SessionSchema.parse({
        role: request.role,
        availableRoles,
        userId: user.id,
        displayName: user.name,
        playerId: user.playerId,
        ...ownerTeams(db, user),
        court: null,
        startedAt: ctx.at,
        // SEC-11: idle and absolute limits by role; `core.ts` moves the end on with use.
        expiresAt: sessionEnd(request.role, ctx.at, ctx.now),
      }),
    );
  },

  loginReferee: (input, ctx) => {
    const { db } = ctx;
    const court = need(db.courts.find((c) => c.number === input.court), `court ${input.court}`);
    checkPin(ctx, court, input.pin);
    // The session is tied to the court for the day (C-33): it ends at midnight at the venue.
    const timeZone = db.anchor.timeZone;
    return startSession(ctx, {
      role: 'referee',
      availableRoles: ['referee'],
      userId: null,
      displayName: court.refereeName,
      playerId: null,
      teamIds: [],
      pausedTeamIds: [],
      court: court.number,
      startedAt: ctx.at,
      expiresAt: iso(venueInstant(addDays(venueDate(ctx.now, timeZone), 1), '00:00', timeZone)),
    });
  },

  switchRole: (input, ctx) => {
    const session = ctx.session ?? fail('unauthenticated', 'Log in first');
    // The role the session already acts in: nothing to do (safe to repeat; a referee has only this one).
    if (input.role === session.role) return session;
    if (!session.availableRoles.includes(input.role)) fail('forbidden', `This account cannot act as ${input.role}`);
    userOf(ctx);
    return startSession(ctx, { ...session, role: input.role });
  },

  logout: (_input, ctx) => {
    const key = ctx.sessionKey;
    if (ctx.session && key !== null) {
      const { runtime } = ctx.db;
      // A referee who logs out gives back every scorer the session holds (SEC-23), so the next device can take it.
      for (const [matchId, lock] of Object.entries(runtime.scorers)) {
        if (lock.sessionKey !== key) continue;
        delete runtime.scorers[matchId];
        emit(ctx, channels.match(matchId), { type: 'scorer', matchId: MatchIdSchema.parse(matchId), lockedBy: null });
      }
      // Only this tab's session ends: another tab of the same role stays logged in.
      delete ctx.db.sessions[key];
    }
    ctx.actAs(null);
    return { done: true };
  },

  demoCodeHint: (input, ctx) => {
    if (input.kind === 'court_pin') {
      const court = need(ctx.db.courts.find((c) => c.number === input.court), `court ${input.court}`);
      const pin = ctx.db.runtime.demoPins[String(court.number)] ?? DEMO.courtPin;
      return { code: court.pinHash === hashPin(court.number, pin) ? pin : fail('not_found', 'This court has no PIN') };
    }
    const request = need(ctx.db.runtime.codeRequests.find((r) => r.id === input.requestId), 'code request');
    return { code: request.code === '' ? fail('not_found', 'No code was sent: this is not registered for that login') : request.code };
  },
};
