/** Setup: courts and PINs, streams, login code channels, the payment gateway's state, the organiser list. */
import { CourtNumberSchema, LoginCodeSettingsSchema, UserSchema, channels, isGuessablePin } from '../../../contract';
import { createRandom } from '../../../lib/random';
import { type Ctx, audit, emit, fail, need, nextId, nextNumber, notify } from '../ctx';
import type { Db } from '../db';
import { hashPin } from '../seed';

import type { Handlers } from './types';

type CourtRecord = Db['courts'][number];
const courtView = ({ pinHash, ...court }: CourtRecord) => ({ ...court, hasPin: pinHash !== null });
const courtOf = (ctx: Ctx, number: number): CourtRecord => need(ctx.db.courts.find((c) => c.number === number), `court ${number}`);

export const setup: Handlers<'setup'> = {
  listCourts: (_input, ctx) => ctx.db.courts.map(courtView),

  upsertCourt: (input, ctx) => {
    let court = ctx.db.courts.find((c) => c.number === input.court);
    const before = court ? { refereeName: court.refereeName } : null;
    if (court) Object.assign(court, { refereeName: input.refereeName, refereeMobile: input.refereeMobile });
    else {
      court = { number: CourtNumberSchema.parse(input.court), refereeName: input.refereeName, refereeMobile: input.refereeMobile, streamUrl: null, pinHash: null, pinSetAt: null };
      ctx.db.courts.push(court);
      ctx.db.courts.sort((a, b) => a.number - b.number);
    }
    audit(ctx, 'court_change', { before, after: { court: court.number, refereeName: court.refereeName } });
    emit(ctx, channels.organiserToday, { type: 'board' });
    return courtView(court);
  },

  removeCourt: (input, ctx) => {
    const court = courtOf(ctx, input.court);
    if (ctx.db.matches.some((m) => m.court === court.number && m.status !== 'completed')) fail('invalid_state', `Court ${court.number} still has matches to play: move them first`);
    ctx.db.courts = ctx.db.courts.filter((c) => c !== court);
    ctx.db.presence = ctx.db.presence.filter((p) => p.court !== court.number);
    audit(ctx, 'court_change', { before: { court: court.number }, after: { removed: true } });
    emit(ctx, channels.organiserToday, { type: 'board' });
    return { done: true };
  },

  setPin: (input, ctx) => {
    const court = courtOf(ctx, input.court);
    // No PIN given: the backend makes one and sends it to the referee's mobile (C-22).
    // Production draws from the CSPRNG; the demo stays repeatable for its tests.
    const secure = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
    const random = globalThis.__FX_HASH_PIN__ ? secure : createRandom(nextNumber(ctx.db, 'pin') * 6151 + court.number);
    let pin = input.pin ?? '';
    // A made PIN follows the same rules as one an organiser types (SEC-02).
    while (!/^\d{4}$/.test(pin) || isGuessablePin(pin)) pin = String(Math.floor(random() * 10_000)).padStart(4, '0');
    court.pinHash = hashPin(court.number, pin);
    court.pinSetAt = ctx.at;
    // The demo helper's copy of the PIN; production keeps only the hash (SEC-06).
    if (!globalThis.__FX_HASH_PIN__) ctx.db.runtime.demoPins[String(court.number)] = pin;
    // A new PIN is the organiser's "unlock court": every device's lock and count for it go (SEC-03).
    for (const key of Object.keys(ctx.db.runtime.pinAttempts)) if (key === String(court.number) || key.startsWith(`${court.number}|`)) delete ctx.db.runtime.pinAttempts[key];
    // A new PIN ends the session the old one started (state machine 6: the referee enters the PIN again).
    for (const [key, kept] of Object.entries(ctx.db.sessions)) if (kept.role === 'referee' && kept.court === court.number) delete ctx.db.sessions[key];
    if (court.refereeMobile) notify(ctx, { kind: 'court_pin', channel: 'whatsapp', to: court.refereeMobile });
    // Never the PIN in the log: only that it was set.
    audit(ctx, 'pin_reset', { after: { court: court.number } });
    return courtView(court);
  },

  updateStreams: (input, ctx) => {
    for (const { court, streamUrl } of input.streams) courtOf(ctx, court).streamUrl = streamUrl;
    audit(ctx, 'settings_change', { after: { streams: input.streams.map((s) => s.court) } });
    emit(ctx, channels.organiserToday, { type: 'board' });
    return ctx.db.courts.map(courtView);
  },

  getLoginCodes: (_input, ctx) => ctx.db.settings.loginCodes,

  updateLoginCodes: (input, ctx) => {
    const { loginCodes } = ctx.db.settings;
    const next = loginCodes.channels.map((c) => ({ ...c, isOn: input.channels.find((i) => i.channel === c.channel)?.isOn ?? c.isOn }));
    // C-21: at least one channel stays on.
    const checked = LoginCodeSettingsSchema.safeParse({ channels: next });
    if (!checked.success) fail('validation', 'At least one channel stays on', 'channels');
    audit(ctx, 'settings_change', { before: { on: loginCodes.channels.filter((c) => c.isOn).map((c) => c.channel) }, after: { on: next.filter((c) => c.isOn).map((c) => c.channel) } });
    ctx.db.settings.loginCodes = checked.data;
    return checked.data;
  },

  getPayments: (_input, ctx) => ctx.db.settings.payments,

  listOrganisers: (_input, ctx) => ctx.db.organisers,

  addOrganiser: (input, ctx) => {
    const { db } = ctx;
    const email = input.email.toLowerCase();
    if (db.organisers.some((o) => o.email.toLowerCase() === email)) fail('conflict', 'This email is already on the list', 'email');
    let user = db.users.find((u) => u.email?.toLowerCase() === email);
    if (user && !user.roles.includes('organiser')) user.roles.push('organiser');
    if (!user) {
      // The counter starts below the seed's own organiser (u-org-1): skip ids that are taken.
      let id = nextId(db, 'organiser', 'u-org', 1);
      while (db.users.some((u) => u.id === id)) id = nextId(db, 'organiser', 'u-org', 1);
      user = UserSchema.parse({ id, name: input.name, roles: ['organiser'], playerId: null, mobile: null, email, createdAt: ctx.at });
      db.users.push(user);
    }
    const account = { userId: user.id, name: input.name, email, addedAt: ctx.at };
    db.organisers.push(account);
    audit(ctx, 'settings_change', { after: { organiserAdded: input.name } });
    return account;
  },

  removeOrganiser: (input, ctx) => {
    const { db } = ctx;
    const account = need(db.organisers.find((o) => o.userId === input.userId), 'organiser');
    if (db.organisers.length === 1) fail('invalid_state', 'The last organiser cannot be removed');
    db.organisers = db.organisers.filter((o) => o !== account);
    audit(ctx, 'settings_change', { after: { organiserRemoved: account.name } });
    return { done: true };
  },
};
