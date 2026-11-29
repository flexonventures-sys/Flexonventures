// PATCH /api/profile — the signed-in player's own sporting profile.
// { name?, age?, gender?, duprSingles?, duprDoubles?, duprId? }  (null clears an optional field)
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { requireUser } from "@/lib/session";

const dupr = z.number().min(1, "DUPR levels run 1.000 to 8.000").max(8, "DUPR levels run 1.000 to 8.000").nullable().optional();
const In = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  age: z.number().int().min(5, "Age must be 5 to 100").max(100, "Age must be 5 to 100").optional(),
  gender: z.enum(["M", "F", "X"]).optional(),
  duprSingles: dupr,
  duprDoubles: dupr,
  duprId: z.string().trim().max(20).regex(/^[A-Za-z0-9-]*$/, "DUPR ID has letters and numbers only").nullable().optional(),
});

export const PATCH = route(async (req: Request) => {
  const me = await requireUser();
  const i = await body(req, In);
  const { data: player } = await db().from("players").select("id").eq("profile_id", me.profileId).maybeSingle();
  if (!player) throw new HttpError(404, "No player profile on this account");
  const patch: Record<string, unknown> = {};
  if (i.name) patch.full_name = i.name;
  if (i.age !== undefined) patch.age = i.age;
  if (i.gender) patch.gender = i.gender;
  if (i.duprSingles !== undefined) patch.dupr_singles = i.duprSingles;
  if (i.duprDoubles !== undefined) patch.dupr_doubles = i.duprDoubles;
  if (i.duprId !== undefined) patch.dupr_id = i.duprId || null;
  // Keep the platform rating in step with the best DUPR level the player gives
  const best = Math.max(i.duprDoubles ?? 0, i.duprSingles ?? 0);
  if (best) patch.rating = Math.round(best * 100) / 100;
  if (Object.keys(patch).length) {
    const { error } = await db().from("players").update(patch).eq("id", player.id);
    if (error) throw new HttpError(400, error.message);
  }
  if (i.name) await db().from("profiles").update({ full_name: i.name }).eq("id", me.profileId);
  return ok();
});
