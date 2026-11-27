// Console: add a new category to an existing tournament with any format.
// POST { tournament, name, format, config?, scoring?, playoffScoring?, capacity?, entry? }
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { applyFormat } from "@/lib/formats/engine";
import { formatById, SCORING_PRESETS } from "@/lib/formats/catalog";

const In = z.object({
  tournament: z.string(),
  name: z.string().min(1).max(60),
  format: z.string().refine((f) => !!formatById(f), "Unknown format"),
  config: z.record(z.any()).default({}),
  scoring: z.string().refine((s) => s in SCORING_PRESETS, "Unknown scoring").default("so11bo1"),
  playoffScoring: z.string().refine((s) => s in SCORING_PRESETS, "Unknown scoring").default("so11bo3"),
  capacity: z.number().int().positive().nullable().optional(),
  entry: z.enum(["player", "pair"]).optional(),
});

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, In);
  const { data: t } = await db().from("tournaments").select("id").eq("code", i.tournament).maybeSingle();
  if (!t) throw new HttpError(404, "Tournament not found");
  const { count } = await db().from("categories").select("id", { count: "exact", head: true }).eq("tournament_id", t.id);
  const { data: cat, error } = await db().from("categories").insert({
    tournament_id: t.id, name: i.name, sort: count ?? 0, capacity: i.capacity ?? null,
  }).select("id").single();
  if (error?.code === "23505") throw new HttpError(409, "A category with this name already exists");
  if (error) throw error;
  const { label: _a, ...main } = SCORING_PRESETS[i.scoring];
  const { label: _b, ...po } = SCORING_PRESETS[i.playoffScoring];
  const ex = await applyFormat(cat.id, i.format, i.config, main, po, i.entry, { force: true });
  await audit(staff.profileId, "category.create", "category", cat.id, i);
  return ok({ id: cat.id, stages: ex.stages.map((s) => s.name) }, { status: 201 });
});
