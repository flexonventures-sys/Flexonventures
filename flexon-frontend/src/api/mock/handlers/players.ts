/** Public profiles (never a mobile, email or date of birth) and the logged-in player's own profile. */
import { type MediaId, type Player, type PlayerContact, PlayerContactSchema, PlayerSchema, UserSchema, isRated } from '../../../contract';
import { type Ctx, audit, categoryOf, contactOf, fail, includesText, need, nextId, notify, page, playerName, playerOf, tournamentOf } from '../ctx';
import { isOver } from '../domain/entries';
import { photoUrlOf, profilePhoto } from '../domain/media';
import { DEMO } from '../seed';
import { playerView, resultsOf } from '../views';

import { checkCode, issueCode } from './auth';

import type { Handlers } from './types';

const winRate = (player: Player) => (player.stats.played === 0 ? 0 : player.stats.won / player.stats.played);
const me = (ctx: Ctx) => need(ctx.db.players.find((p) => p.id === ctx.session?.playerId), 'player profile');
const myProfile = (ctx: Ctx) => ({ player: me(ctx), contact: contactOf(ctx.db, me(ctx).id) });
/** The profile as read methods give it: an uploaded photo as its URL. */
const shown = (ctx: Ctx) => {
  const { player, contact } = myProfile(ctx);
  return { player: { ...player, photoUrl: photoUrlOf(ctx.db, player.photoUrl) }, contact };
};

/** A profile with its private details, the photo as its URL: what the player and organisers read. */
const profileOf = (ctx: Ctx, player: Player) => ({ player: { ...player, photoUrl: photoUrlOf(ctx.db, player.photoUrl) }, contact: contactOf(ctx.db, player.id) });

/** Puts the fields sent onto the profile and its contact; the account's name follows the profile's. */
function patchProfile(ctx: Ctx, player: Player, contact: PlayerContact, input: { email?: string | null | undefined; photoId?: MediaId | null | undefined } & Record<string, unknown>): void {
  const { email, dateOfBirth, tshirtSize, club, emergencyContact, isHidden, photoId, ...profile } = input;
  if (photoId !== undefined) {
    if (profile.photoUrl !== undefined) fail('validation', 'Send a photo id or a photo URL, not both', 'photoId');
    // PLAY-045: an uploaded profile photo of this player, kept as `photoUrl` reads it.
    profile.photoUrl = photoId === null ? null : profilePhoto(ctx, player.id, photoId);
  }
  Object.assign(player, Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== undefined)));
  Object.assign(contact, Object.fromEntries(Object.entries({ email, dateOfBirth, tshirtSize, club, emergencyContact, isHidden }).filter(([, value]) => value !== undefined)));
  if (email !== undefined) contact.emailVerifiedAt = null;
  const user = ctx.db.users.find((u) => u.playerId === player.id);
  if (user) user.name = player.name;
}

/** Archived accounts (set in the database only) are in no list, the organiser's included. */
export const archivedIds = (ctx: Ctx): Set<string> => new Set(ctx.db.contacts.filter((c) => c.isArchived === true).map((c) => c.playerId));

/** An email another account logs in or is reached with: it cannot become this player's (`conflict`). */
const requireFreeEmail = (ctx: Ctx, playerId: string | null, email: string) => {
  const e = email.toLowerCase();
  if (ctx.db.contacts.some((c) => c.email?.toLowerCase() === e && c.playerId !== playerId) || ctx.db.users.some((u) => u.email?.toLowerCase() === e && u.playerId !== playerId)) fail('conflict', 'Another account has this email', 'email');
};

/** A number another player logs in or is reached with: it cannot become this player's (`conflict`). */
const requireFreeMobile = (ctx: Ctx, player: Player, mobile: string) => {
  if (ctx.db.contacts.some((c) => c.mobile === mobile && c.playerId !== player.id) || ctx.db.users.some((u) => u.mobile === mobile && u.playerId !== player.id)) fail('conflict', 'Another player has this mobile number', 'mobile');
};

/**
 * Makes `mobile` the player's login: their account and any team registered to the old number move to it, and
 * both numbers and the email hear of it (SEC-17). `isVerified`: the player proved it with a code (PLAY-045);
 * otherwise (the organiser, ORG-064) it waits for their next login and their sessions end.
 */
function moveMobile(ctx: Ctx, player: Player, contact: PlayerContact, mobile: string, isVerified: boolean, reason: string): void {
  const { db } = ctx;
  const old = contact.mobile;
  contact.mobile = mobile;
  contact.mobileVerifiedAt = isVerified ? ctx.at : null;
  if (isVerified) player.isMobileVerified = true;
  const user = db.users.find((u) => u.playerId === player.id);
  if (user) {
    user.mobile = mobile;
    if (!isVerified) for (const [key, kept] of Object.entries(db.sessions)) if ((kept.role === 'player' || kept.role === 'owner') && kept.userId === user.id) delete db.sessions[key];
  }
  for (const team of db.teams) if (team.owner && old !== null && team.owner.mobile === old) team.owner.mobile = mobile;
  audit(ctx, 'player_edit', { reason, before: { mobile: old }, after: { mobile } });
  for (const to of [old, mobile]) if (to) notify(ctx, { kind: 'login_changed', channel: 'whatsapp', to });
  if (contact.email) notify(ctx, { kind: 'login_changed', channel: 'email', to: contact.email });
}

const REACHED = { final: 'final', semi_final: 'semi_final', quarter_final: 'quarter_final', knockout: 'group', group: 'group', tie: 'group', round: 'group' } as const;
const DEPTH = ['group', 'quarter_final', 'semi_final', 'final'] as const;

export const players: Handlers<'players'> = {
  list: (input, ctx) => {
    const sort = input.sort ?? 'win_rate';
    // An organiser can leave a player out of public lists; the profile itself stays.
    const hidden = new Set([...ctx.db.contacts.filter((c) => c.isHidden === true).map((c) => c.playerId), ...archivedIds(ctx)]);
    const found = ctx.db.players
      .filter((p) => !hidden.has(p.id) && includesText(`${p.name} ${p.area}`, input.query))
      // D-28: a ranking (by rating or win rate) puts players not rated yet after every rated one.
      .sort((a, b) => (sort === 'name' ? 0 : Number(isRated(b)) - Number(isRated(a)) || (sort === 'rating' ? b.rating - a.rating : winRate(b) - winRate(a))) || (a.name < b.name ? -1 : 1));
    const { items, ...rest } = page(found, input);
    return { items: items.map((p) => playerView(ctx.db, p)), ...rest };
  },

  get: (input, ctx) => {
    // An archived account is shown to nobody but its own player.
    if (input.playerId !== ctx.session?.playerId && archivedIds(ctx).has(input.playerId)) fail('not_found', 'No such player');
    return playerView(ctx.db, playerOf(ctx.db, input.playerId));
  },

  listResults: (input, ctx) => {
    const { db } = ctx;
    const { items, ...rest } = page(resultsOf(db, playerOf(db, input.playerId).id), input);
    return {
      items: items.flatMap(({ match, side }) => {
        const { tournament, category } = categoryOf(db, match.categoryId);
        const result = match.result;
        if (!result) return [];
        return [
          {
            matchId: match.id,
            tournamentId: tournament.id,
            tournamentName: tournament.name,
            categoryName: category.name,
            round: match.round,
            opponentNames: match.sides[side === 0 ? 1 : 0].playerIds.map((id) => playerName(db, id)),
            isWin: result.winner === side,
            isWalkover: result.walkover,
            side,
            games: result.games,
            playedAt: match.completedAt ?? match.scheduledAt,
          },
        ];
      }),
      ...rest,
    };
  },

  listTournaments: (input, ctx) => {
    const { db } = ctx;
    const player = playerOf(db, input.playerId);
    const entered = db.entries.filter((e) => e.playerIds.includes(player.id) && !isOver(e) && e.status !== 'pending_payment').sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const { items, ...rest } = page(entered, input);
    return {
      items: items.map((entry) => {
        const tournament = tournamentOf(db, entry.tournamentId);
        const { category } = categoryOf(db, entry.categoryId);
        const played = db.matches.filter((m) => m.categoryId === category.id && m.sides.some((s) => s.entryId === entry.id));
        const furthest = played.reduce<(typeof DEPTH)[number] | null>((best, m) => {
          const reached = REACHED[m.round.kind];
          return best === null || DEPTH.indexOf(reached) > DEPTH.indexOf(best) ? reached : best;
        }, null);
        const isChampion = tournament.champions.some((c) => c.entryId === entry.id);
        const isPlaying = tournament.status === 'live' && played.some((m) => m.status !== 'completed');
        return {
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          categoryId: category.id,
          categoryName: category.name,
          roundReached: isChampion ? ('champion' as const) : isPlaying ? ('playing' as const) : (furthest ?? ('entered' as const)),
          startsOn: tournament.startsOn,
        };
      }),
      ...rest,
    };
  },

  getMe: (_input, ctx) => shown(ctx),

  updateMe: (input, ctx) => {
    const { player, contact } = myProfile(ctx);
    patchProfile(ctx, player, contact, input);
    return shown(ctx);
  },

  requestMobileChange: (input, ctx) => {
    const { db } = ctx;
    const { player, contact } = myProfile(ctx);
    if (contact.mobile === input.mobile) fail('validation', 'This is your mobile number already', 'mobile');
    requireFreeMobile(ctx, player, input.mobile);
    // C-21: a channel the organiser left on for player logins; WhatsApp first.
    const isOn = (channel: 'whatsapp' | 'sms') => db.settings.loginCodes.channels.some((c) => c.channel === channel && c.isOn);
    const channel = input.channel ?? (isOn('whatsapp') || !isOn('sms') ? 'whatsapp' : 'sms');
    if (!isOn(channel)) fail('validation', 'This channel is switched off', 'channel');
    // shortcut: the demo code, as at login (questions-log 9).
    return issueCode(ctx, { channel, destination: input.mobile, role: 'player', code: globalThis.__FX_NEW_CODE__?.() ?? DEMO.loginCode, isNewAccount: false, purpose: 'mobile_change', playerId: player.id });
  },

  confirmMobileChange: (input, ctx) => {
    const { player, contact } = myProfile(ctx);
    const request = need(ctx.db.runtime.codeRequests.find((r) => r.id === input.requestId && r.purpose === 'mobile_change' && r.playerId === player.id), 'mobile change request');
    checkCode(ctx, request, input.code);
    // The number may have been taken while the code was on its way.
    requireFreeMobile(ctx, player, request.destination);
    moveMobile(ctx, player, contact, request.destination, true, 'Changed by the player with a code to the new number');
    return shown(ctx);
  },

  listAll: (input, ctx) => {
    const { db } = ctx;
    const archived = archivedIds(ctx);
    const found = db.players
      .filter((p) => {
        if (archived.has(p.id)) return false;
        // A mobile is found by its digits however it is typed ("98300 12345", "+91 98300 12345").
        const digits = input.query?.replace(/\D/g, '') ?? '';
        const contact = db.contacts.find((c) => c.playerId === p.id);
        const mobile = contact?.mobile ?? '';
        return includesText(`${p.name} ${p.area} ${contact?.email ?? ''}`, input.query) || (digits.length >= 4 && mobile.includes(digits));
      })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const { items, ...rest } = page(found, input);
    return { items: items.map((p) => profileOf(ctx, p)), ...rest };
  },

  update: (input, ctx) => {
    const player = playerOf(ctx.db, input.playerId);
    const contact = contactOf(ctx.db, player.id);
    const keys = Object.keys(input.patch).filter((key) => (input.patch as Record<string, unknown>)[key] !== undefined);
    const pick = (from: Record<string, unknown>) => Object.fromEntries(keys.map((key) => [key, from[key] ?? null]));
    const before = pick({ ...player, ...contact });
    if (input.patch.email) requireFreeEmail(ctx, player.id, input.patch.email);
    patchProfile(ctx, player, contact, input.patch);
    audit(ctx, 'player_edit', { before: JSON.parse(JSON.stringify(before)), after: JSON.parse(JSON.stringify(pick({ ...player, ...contact }))), reason: null });
    return profileOf(ctx, player);
  },

  create: (input, ctx) => {
    const { db } = ctx;
    const email = input.email?.toLowerCase() ?? null;
    // One mobile, one account: a number already on any account (verified or not) is refused.
    if (input.mobile && (db.contacts.some((c) => c.mobile === input.mobile) || db.users.some((u) => u.mobile === input.mobile))) fail('conflict', 'Another account has this mobile number', 'mobile');
    if (email) requireFreeEmail(ctx, null, email);
    const id = nextId(db, 'player', 'p');
    const name = input.name.trim();
    const player = PlayerSchema.parse({ id, name, area: input.area?.trim() ?? '', gender: input.gender, rating: 3, duprId: null, photoUrl: null, stats: { played: 0, won: 0, titles: 0 }, isMobileVerified: false, createdAt: ctx.at });
    db.players.push(player);
    db.contacts.push(PlayerContactSchema.parse({ playerId: id, mobile: input.mobile, mobileVerifiedAt: null, email, emailVerifiedAt: null, dateOfBirth: input.dateOfBirth ?? null, tshirtSize: null, club: input.club?.trim() || null, emergencyContact: null }));
    // The account the player's first login opens (auth.verifyCode finds it by mobile or email).
    db.users.push(UserSchema.parse({ id: `u-${id}`, name, roles: ['player'], playerId: id, mobile: input.mobile, email, createdAt: ctx.at }));
    audit(ctx, 'player_edit', { reason: 'Account made by the organiser', before: null, after: { player: id, name } });
    return profileOf(ctx, player);
  },

  changeMobile: (input, ctx) => {
    const { db } = ctx;
    const player = playerOf(db, input.playerId);
    const contact = contactOf(db, player.id);
    if (contact.mobile === input.mobile) return profileOf(ctx, player);
    requireFreeMobile(ctx, player, input.mobile);
    // Not verified until the player logs in with it; the old number no longer logs in to this account.
    moveMobile(ctx, player, contact, input.mobile, false, input.reason);
    return profileOf(ctx, player);
  },
};
