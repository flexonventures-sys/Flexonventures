/**
 * Each view has its own login: the player in Play (and the FLEXON home pages), the organiser in the organiser
 * view, the team owner in the owner view, the referee on a court. A session of another view's role is never shown
 * as logged in here, and the live backend keeps each view's session in its own cookie (`x-fx-realm`).
 */
import type { Role, Session } from '../contract';

export type Realm = 'play' | 'organiser' | 'owner' | 'ref';

/** The roles a view lets in. An organiser also scores from the court view. */
export const REALM_ROLES: Record<Realm, readonly Role[]> = {
  play: ['player'],
  organiser: ['organiser'],
  owner: ['owner'],
  ref: ['referee', 'organiser'],
};

export function realmOf(pathname: string): Realm {
  if (/^\/(organiser|admin)(\/|$)/.test(pathname)) return 'organiser';
  if (/^\/owner(\/|$)/.test(pathname)) return 'owner';
  if (/^\/ref(\/|$)/.test(pathname)) return 'ref';
  return 'play';
}

/** The view of the page in the browser; null off the web (native and unit tests keep one session). */
export function currentRealm(): Realm | null {
  const path = (globalThis as { location?: { pathname?: unknown } }).location?.pathname;
  return typeof path === 'string' ? realmOf(path) : null;
}

/** The session as this view sees it: none when it belongs to another view. */
export function inRealm<S extends Pick<Session, 'role'>>(session: S | null | undefined, realm: Realm | null = currentRealm()): S | null | undefined {
  if (!session || realm === null) return session;
  return REALM_ROLES[realm].includes(session.role) ? session : null;
}
