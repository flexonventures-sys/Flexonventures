// Console: manually set or remove tournament champions per category.
// POST   { tournament, category, players?: [playerIds], teamId? }
// DELETE { tournament, category }
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, z.object({
    tournament: z.string(),
    category: z.string().min(1).max(80),
    players: z.array(z.string().uuid()).default([]),
    teamId: z.string().uuid().nullable().optional(),
  }));
  const { data: t } = await db().from("tournaments").select("id").eq("code", i.tournament).maybeSingle();
  if (!t) throw new HttpError(404, "Tournament not found");
  const { error } = await db().from("champions").upsert({
    tournament_id: t.id,
    category: i.category,
    player_ids: i.players,
    team_id: i.teamId ?? null,
  }, { onConflict: "tournament_id,category" });
  if (error) throw error;
  await audit(staff.profileId, "champion.set", "tournament", i.tournament, i);
  return ok();
});

export const DELETE = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, z.object({ tournament: z.string(), category: z.string() }));
  const { data: t } = await db().from("tournaments").select("id").eq("code", i.tournament).maybeSingle();
  if (!t) throw new HttpError(404, "Tournament not found");
  await db().from("champions").delete().eq("tournament_id", t.id).eq("category", i.category);
  await audit(staff.profileId, "champion.delete", "tournament", i.tournament, i);
  return ok();
});
