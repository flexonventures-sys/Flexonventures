/** Who a session is, read again from the store on every call: roles, teams and access can change under it. */
import { type Instant, type Role, SESSION_POLICY, type Session, type User } from '../../../contract';

import type { Db } from '../db';

/**
 * The mobile on a player's profile, when it is proven: verified with a code, or typed by an organiser at the desk.
 * A captain who logs in by email owns the teams of this mobile; a mobile a player only typed never does.
 */
export function provenMobileOf(db: Db, playerId: string | null | undefined): string | null {
  if (!playerId) return null;
  const contact = db.contacts.find((c) => c.playerId === playerId);
  if (!contact?.mobile) return null;
  if (contact.mobileVerifiedAt) return contact.mobile;
  const organisers = new Set(db.organisers.map((o) => o.userId as string));
  const deskEntered = db.entries.some((e) => e.playerIds.includes(playerId as never) && organisers.has(e.createdBy));
  return deskEntered ? contact.mobile : null;
}

export function ownerTeams(db: Db, user: { id: string; mobile: string | null; playerId?: string | null; email?: string | null }) {
  // C-37: the entrant of a league team is its owner once the entry is approved, not while it waits or after a rejection.
  const isIn = (entryId: string) => ['confirmed', 'withdrawn'].includes(db.entries.find((e) => e.id === entryId)?.status ?? '');
  const mobiles = new Set([user.mobile, provenMobileOf(db, user.playerId)].filter((m): m is string => !!m));
  const mine = db.teams.filter((t) => t.owner !== null && isIn(t.entryId) && (t.owner.userId === user.id || mobiles.has(t.owner.mobile) || (!!user.email && t.owner.email?.toLowerCase() === user.email.toLowerCase())));
  return { teamIds: mine.filter((t) => t.isAccessOn).map((t) => t.id), pausedTeamIds: mine.filter((t) => !t.isAccessOn).map((t) => t.id) };
}

/** Every role an account may act in: its own, plus owner while its mobile is registered for a team. */
export function rolesOf(db: Db, user: User): Role[] {
  const teams = ownerTeams(db, user);
  const roles = new Set<Role>(user.roles.filter((role) => role !== 'owner'));
  if (teams.teamIds.length + teams.pausedTeamIds.length > 0) roles.add('owner');
  if (roles.has('organiser') && !db.organisers.some((o) => o.userId === user.id)) roles.delete('organiser');
  return [...roles];
}

/** The session as it stands now, or null when it has ended: expired, a new court PIN, a role taken away. */
export function refreshSession(db: Db, session: Session | undefined, now: number): Session | null {
  if (!session || now >= Date.parse(session.expiresAt)) return null;
  if (session.role === 'referee') {
    const court = db.courts.find((c) => c.number === session.court);
    const isPinNewer = court?.pinSetAt != null && Date.parse(court.pinSetAt) > Date.parse(session.startedAt);
    return court && !isPinNewer ? { ...session, displayName: court.refereeName } : null;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) return null;
  const availableRoles = rolesOf(db, user);
  if (!availableRoles.includes(session.role)) return null;
  return { ...session, availableRoles, displayName: user.name, playerId: user.playerId, ...ownerTeams(db, user) };
}

const HOUR = 3_600_000;
/** When a session of `role` that started at `startedAt` ends if it is next used at `now` (SEC-11). Not for referees. */
export function sessionEnd(role: Exclude<Role, 'referee'>, startedAt: Instant, now: number): Instant {
  const policy = SESSION_POLICY[role];
  return new Date(Math.min(Date.parse(startedAt) + policy.absoluteDays * 24 * HOUR, now + policy.idleHours * HOUR)).toISOString();
}
