// Each view of the web app has its own login (a player is never logged in as the organiser, and the other way
// round): the browser sends the view in `x-fx-realm`, and each view keeps its session in its own httpOnly cookie.
// The organiser keeps `fx_session`, so organisers logged in before stay in. A player, owner or referee session
// from before the split still sits in `fx_session`: the view it belongs to takes it over once.
import { sessionFor } from "@/lib/fx/store";

export type RealmName = "play" | "organiser" | "owner" | "ref";
type Role = "player" | "owner" | "organiser" | "referee";

type Realm = { name: RealmName; cookie: string; roles: readonly Role[]; own: Role };
const REALMS: Record<RealmName, Realm> = {
  organiser: { name: "organiser", cookie: "fx_session", roles: ["organiser"], own: "organiser" },
  play: { name: "play", cookie: "fx_play", roles: ["player"], own: "player" },
  owner: { name: "owner", cookie: "fx_owner", roles: ["owner"], own: "owner" },
  // An organiser scores from the court view with their own session; a referee logs in there with the PIN.
  ref: { name: "ref", cookie: "fx_ref", roles: ["referee", "organiser"], own: "referee" },
};

export const COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 30 };

function cookieValue(req: Request, name: string): string | null {
  const cookie = req.headers.get("cookie") ?? "";
  return cookie.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || null;
}

export function realmOf(req: Request): Realm {
  const asked = req.headers.get("x-fx-realm");
  return asked && asked in REALMS ? REALMS[asked as RealmName] : REALMS.organiser;
}

export function allows(realm: Realm, role: string | null | undefined): boolean {
  return !!role && (realm.roles as readonly string[]).includes(role);
}

/**
 * The session key a call in this view runs with.
 * - `adopt`: a key from `fx_session` this view takes over (set its cookie to it).
 * - `borrowed`: the organiser's key used on the court view; never changed or ended from there.
 */
export async function keyFor(req: Request, realm: Realm, method: string | null): Promise<{ key: string | null; adopt: boolean; borrowed: boolean }> {
  const own = cookieValue(req, realm.cookie);
  if (own) {
    const session = await sessionFor(own);
    // A session of another view's role is never used here (one left in `fx_session` from before the split).
    if (session && !allows(realm, session.role)) return { key: null, adopt: false, borrowed: false };
    return { key: own, adopt: false, borrowed: false };
  }
  if (realm.cookie === "fx_session") return { key: null, adopt: false, borrowed: false };
  const legacy = cookieValue(req, "fx_session");
  const session = legacy ? await sessionFor(legacy) : null;
  if (!legacy || !session || !allows(realm, session.role)) return { key: null, adopt: false, borrowed: false };
  if (session.role === realm.own) return { key: legacy, adopt: true, borrowed: false };
  // The organiser on the court view: reads and scoring only; a login there starts the referee's own session.
  const isAuth = method?.startsWith("auth.") && method !== "auth.getSession";
  return isAuth ? { key: null, adopt: false, borrowed: false } : { key: legacy, adopt: false, borrowed: true };
}
