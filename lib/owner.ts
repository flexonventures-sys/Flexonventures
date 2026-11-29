import { db, HttpError } from "./supabase";
import { requireUser } from "./session";


export { captainActive } from "./captain";
import { captainActive } from "./captain";

/** Teams this profile captains right now (newest first), with their tournament. */
export async function captaincies(profileId: string) {
  const { data } = await db().from("teams")
    .select("id, name, owner_access, owner_until, created_at, tournaments(code, name, start_date, end_date)")
    .eq("owner_profile", profileId).order("created_at", { ascending: false });
  return (data ?? []).filter((t) => captainActive(t)).map((t) => {
    const tr = (Array.isArray(t.tournaments) ? t.tournaments[0] : t.tournaments) as { code: string; name: string } | null;
    return { teamId: t.id, teamName: t.name, tournamentCode: tr?.code ?? "", tournamentName: tr?.name ?? "", until: t.owner_until };
  });
}

/** The signed-in captain's team (access switch and expiry respected). Captains see only their own team. */
export async function myTeam() {
  const me = await requireUser();
  const { data } = await db().from("teams")
    .select("id, name, colour, crest_url, owner_access, owner_until, tournament_id, tournaments(code, name, team_min, team_max, tie_events, start_date, end_date)")
    .eq("owner_profile", me.profileId).order("created_at", { ascending: false });
  if (!data?.length) throw new HttpError(403, "You are not a team captain in any tournament");
  const team = data.find((t) => captainActive(t));
  if (!team) throw new HttpError(403, "Your team captain access is paused or has ended. Contact the organiser.");
  const t = Array.isArray(team.tournaments) ? team.tournaments[0] : team.tournaments;
  return { me, team, tournament: t! };
}
