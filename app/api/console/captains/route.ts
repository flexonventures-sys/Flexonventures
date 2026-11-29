// Team captains are created only here, by an organiser/admin:
//   GET  → real player accounts + real tournaments to pick from, and every current captain
//   POST { profileId, teamName, tournament, until? } → creates the team in that tournament with this
//        player as captain (logo is uploaded after, via /api/console/teams/logo)
// Captain access is per tournament; the player keeps their normal player login.
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { isTestAccount } from "@/lib/real";
import { captainActive } from "@/lib/captain";

export const dynamic = "force-dynamic";

type PlayerRow = { id: string; code: string; full_name: string; photo_url: string | null; dupr_doubles: number | null; dupr_singles: number | null };
const one = <X,>(v: X | X[] | null | undefined): X | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

export const GET = route(async () => {
  await requireStaff();
  const [{ data: profs }, { data: ts }, { data: teams }] = await Promise.all([
    db().from("profiles").select("id, full_name, email, phone, phone_verified_at, role, players(id, code, full_name, photo_url, dupr_doubles, dupr_singles)").in("role", ["player", "team_owner"]).order("full_name"),
    db().from("tournaments").select("id, code, name, status, start_date, type, is_test").eq("is_test", false).neq("status", "done").order("start_date"),
    db().from("teams").select("id, name, crest_url, owner_profile, owner_access, owner_until, tournaments(code, name, is_test)").not("owner_profile", "is", null),
  ]);
  const players = (profs ?? []).filter((p) => !isTestAccount(p.email) && one(p.players as unknown as PlayerRow[])).map((p) => {
    const pl = one(p.players as unknown as PlayerRow[])!;
    return { profileId: p.id, name: p.full_name || pl.full_name, phone: p.phone, phoneVerified: !!p.phone_verified_at, email: p.email, photo: pl.photo_url, dupr: pl.dupr_doubles ?? pl.dupr_singles };
  });
  const byId = new Map((profs ?? []).map((p) => [p.id, p]));
  const captains = (teams ?? []).map((t) => {
    const tr = one(t.tournaments as unknown as { code: string; name: string; is_test: boolean }[]);
    const p = byId.get(t.owner_profile!);
    return {
      teamId: t.id, teamName: t.name, logo: t.crest_url, tournamentCode: tr?.code ?? "", tournamentName: tr?.name ?? "",
      test: !!tr?.is_test || isTestAccount(p?.email), captain: p?.full_name ?? "", captainProfileId: t.owner_profile,
      access: t.owner_access, until: t.owner_until, active: captainActive(t),
    };
  }).sort((a, b) => Number(a.test) - Number(b.test) || a.teamName.localeCompare(b.teamName));
  return ok({ players, tournaments: ts ?? [], captains });
});

const In = z.object({
  profileId: z.string().uuid("Pick a player"),
  teamName: z.string().trim().min(2, "Enter a team name").max(80),
  tournament: z.string().min(1, "Pick a tournament"),
  until: z.string().datetime({ offset: true }).nullable().optional(),
});

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, In);
  const [{ data: p }, { data: t }] = await Promise.all([
    db().from("profiles").select("id, full_name, email, phone, role, players(id)").eq("id", i.profileId).maybeSingle(),
    db().from("tournaments").select("id, code, name, status, is_test").eq("code", i.tournament).maybeSingle(),
  ]);
  if (!p || !["player", "team_owner"].includes(p.role) || isTestAccount(p.email)) throw new HttpError(400, "Pick a real player account");
  const playerRow = one(p.players as unknown as { id: string }[]);
  if (!playerRow) throw new HttpError(400, "That account has no player profile");
  if (!t || t.is_test || t.status === "done") throw new HttpError(400, "Pick an active, real tournament");
  if (i.until && new Date(i.until).getTime() <= Date.now()) throw new HttpError(400, "Captain access must end in the future");
  const { data: mine } = await db().from("teams").select("name").eq("tournament_id", t.id).eq("owner_profile", p.id).maybeSingle();
  if (mine) throw new HttpError(409, `${p.full_name} already captains ${mine.name} in this tournament`);

  const { data: team, error } = await db().from("teams").insert({
    tournament_id: t.id, name: i.teamName, owner_profile: p.id, owner_name: p.full_name, owner_phone: p.phone,
    owner_verified: true, owner_access: true, owner_until: i.until ?? null,
  }).select("id").single();
  if (error?.code === "23505") throw new HttpError(409, "That team name is taken in this tournament");
  if (error) throw error;
  // The captain plays for their own team by default
  await db().from("team_players").insert({ team_id: team.id, player_id: playerRow.id });
  if (p.role === "player") await db().from("profiles").update({ role: "team_owner" }).eq("id", p.id);
  await audit(staff.profileId, "captain.create", "team", team.id, { player: p.id, tournament: t.code, until: i.until ?? null });
  return ok({ teamId: team.id }, { status: 201 });
});
