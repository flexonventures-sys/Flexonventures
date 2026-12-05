/** Alerts, follows and the message outbox (SYS-022, SYS-023). */
import { type Follows, FollowsSchema, channels } from '../../../contract';
import { type Ctx, categoryOf, contactOf, emit, fail, matchOf, need, notify, ownsTeam, page, requireEntry, teamOf, tournamentOf, unreadOf, userOf } from '../ctx';
import { resendPartnerLink } from '../domain/entries';

import type { Handlers } from './types';

const audienceOf = (ctx: Ctx) => (ctx.session?.role === 'owner' ? 'owner' : 'player');
const mine = (ctx: Ctx, audience = audienceOf(ctx)) => ctx.db.alerts.filter((a) => a.userId === ctx.session?.userId && a.audience === audience);

function followsOf(ctx: Ctx): Follows {
  const user = userOf(ctx);
  let follows = ctx.db.follows.find((f) => f.userId === user.id);
  if (!follows) {
    follows = FollowsSchema.parse({ userId: user.id, matchIds: [], tournaments: [] });
    ctx.db.follows.push(follows);
  }
  return follows;
}

/** Follows a match, or a tournament in whole or by category: following more never loses what was followed. */
function add(ctx: Ctx, follows: Follows, input: { type: 'match'; matchId: string } | { type: 'tournament'; tournamentId: string; categories: 'all' | string[]; mode?: 'add' | 'set' | undefined }): void {
  if (input.type === 'match') {
    const match = matchOf(ctx.db, input.matchId);
    if (!follows.matchIds.includes(match.id)) follows.matchIds.push(match.id);
    return;
  }
  const tournament = tournamentOf(ctx.db, input.tournamentId);
  const wanted = input.categories === 'all' ? 'all' : input.categories.map((id) => need(tournament.categories.find((c) => c.id === id), `category ${id}`).id);
  const current = follows.tournaments.find((t) => t.tournamentId === tournament.id);
  if (!current) follows.tournaments.push({ tournamentId: tournament.id, categories: wanted });
  // `set`: exactly these categories, so narrowing a follow is one call.
  else if (input.mode === 'set') current.categories = wanted;
  else if (wanted === 'all' || current.categories === 'all') current.categories = 'all';
  else current.categories = [...new Set([...current.categories, ...wanted])];
}

export const alerts: Handlers<'alerts'> = {
  list: (input, ctx) => {
    const found = mine(ctx, input.audience).filter((a) => input.isRead === undefined || a.isRead === input.isRead);
    return page(found.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), input);
  },

  getUnreadCount: (input, ctx) => ({ unread: unreadOf(ctx.db, userOf(ctx).id, input.audience ?? audienceOf(ctx)) }),

  markRead: (input, ctx) => {
    const user = userOf(ctx);
    const audience = audienceOf(ctx);
    const unread = mine(ctx, audience).filter((a) => !a.isRead && (input.alertIds === 'all' || input.alertIds.includes(a.id)));
    for (const alert of unread) alert.isRead = true;
    const left = unreadOf(ctx.db, user.id, audience);
    if (unread.length > 0) emit(ctx, channels.alerts(user.id), { type: 'read', alertIds: unread.map((a) => a.id), unread: left });
    return { unread: left };
  },

  getFollows: (_input, ctx) => ctx.db.follows.find((f) => f.userId === ctx.session?.userId) ?? { userId: userOf(ctx).id, matchIds: [], tournaments: [] },

  follow: (input, ctx) => {
    const follows = followsOf(ctx);
    add(ctx, follows, input);
    // Questions-log 12: true once per person, on the follow that took them from never following anything.
    const isFirstFollow = !ctx.db.runtime.everFollowed.includes(follows.userId);
    if (isFirstFollow) ctx.db.runtime.everFollowed.push(follows.userId);
    return { follows, isFirstFollow };
  },

  unfollow: (input, ctx) => {
    const follows = followsOf(ctx);
    if (input.type === 'match') follows.matchIds = follows.matchIds.filter((id) => id !== input.matchId);
    else follows.tournaments = follows.tournaments.filter((t) => t.tournamentId !== input.tournamentId);
    return follows;
  },

  mergeFollows: (input, ctx) => {
    const follows = followsOf(ctx);
    // A follow of something that no longer exists is dropped, not an error: the device may be out of date.
    for (const matchId of input.matchIds) if (ctx.db.matches.some((m) => m.id === matchId)) add(ctx, follows, { type: 'match', matchId });
    for (const item of input.tournaments) {
      const tournament = ctx.db.tournaments.find((t) => t.id === item.tournamentId);
      const categories = item.categories === 'all' ? 'all' : item.categories.filter((id) => tournament?.categories.some((c) => c.id === id));
      if (tournament && (categories === 'all' || categories.length > 0)) add(ctx, follows, { type: 'tournament', tournamentId: tournament.id, categories });
    }
    if (follows.matchIds.length + follows.tournaments.length > 0 && !ctx.db.runtime.everFollowed.includes(follows.userId)) ctx.db.runtime.everFollowed.push(follows.userId);
    return follows;
  },

  setPush: (input, ctx) => {
    const key = ctx.session?.userId ?? `court-${ctx.session?.court}`;
    if (input.subscription) ctx.db.runtime.push[key] = input.subscription;
    else delete ctx.db.runtime.push[key];
    return { done: true };
  },

  notify: (input, ctx) => {
    const { db } = ctx;
    const user = ctx.session?.role === 'organiser' ? null : userOf(ctx);
    if (input.kind === 'owner_invite' || input.kind === 'player_invite') {
      const team = teamOf(db, input.teamId);
      if (user && !ownsTeam(ctx, team.id)) fail('forbidden', 'This is not your team');
      const mobile = input.kind === 'owner_invite' ? need(team.owner, 'owner of this team').mobile : input.mobile;
      if (input.kind === 'player_invite' && !team.squad.some((m) => contactOf(db, m.playerId).mobile === mobile)) fail('not_found', 'There is no squad player with this mobile', 'mobile');
      return notify(ctx, { kind: input.kind, channel: 'whatsapp', to: mobile, teamId: team.id });
    }
    const payment = input.kind === 'receipt' || input.kind === 'invoice' ? need(db.payments.find((p) => p.id === input.paymentId), 'payment') : null;
    const entry = requireEntry(ctx, payment ? payment.entryId : 'entryId' in input ? input.entryId : '');
    // PLAY-046: the same rules and wait as `entries.resendPartnerLink`.
    if (input.kind === 'partner_link') return resendPartnerLink(ctx, entry);
    const payer = db.users.find((u) => u.id === (payment?.paidBy ?? entry.createdBy));
    const email = payer?.email ?? db.contacts.find((c) => c.playerId === payer?.playerId)?.email ?? null;
    const to = input.channel === 'email' ? email : (payer?.mobile ?? null);
    if (!to) fail('validation', input.channel === 'email' ? 'There is no email address to send to' : 'There is no mobile number to send to', 'channel');
    categoryOf(db, entry.categoryId);
    return notify(ctx, { kind: input.kind, channel: input.channel, to, entryId: entry.id, paymentId: payment?.id ?? null });
  },

  listOutbox: (input, ctx) => page(ctx.db.outbox, input),
};
