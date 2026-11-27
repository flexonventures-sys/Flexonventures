// Console: manually add a stage to any category.
// POST { category, kind, name, seq?, config?, scoring? }
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { SCORING_PRESETS } from "@/lib/formats/catalog";

const STAGES = [
  "round_robin", "single_elim", "double_elim", "compass", "consolation", "swiss",
  "king_court", "shootout", "rotating", "americano", "mexicano", "ladder", "team_ties",
] as const;

const In = z.object({
  category: z.string().uuid(),
  kind: z.enum(STAGES),
  name: z.string().min(1).max(80),
  seq: z.number().int().positive().optional(),
  config: z.record(z.any()).default({}),
  scoring: z.union([
    z.string().refine((s) => s in SCORING_PRESETS),
    z.object({ type: z.enum(["sideout", "rally"]), to: z.number().int().min(1).max(99), bo: z.number().int().min(1).max(9), winBy: z.number().int().min(1).max(5).optional(), cap: z.number().int().optional(), freeze: z.number().int().optional(), timed: z.number().int().optional() }),
  ]).default("so11bo1"),
});

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, In);
  const { data: cat } = await db().from("categories").select("id").eq("id", i.category).maybeSingle();
  if (!cat) throw new HttpError(404, "Category not found");
  const { data: existing } = await db().from("stages").select("seq").eq("category_id", i.category).order("seq", { ascending: false }).limit(1);
  const seq = i.seq ?? ((existing?.[0]?.seq ?? 0) + 1);
  const sc = typeof i.scoring === "string" ? (({ label: _l, ...rest }) => rest)(SCORING_PRESETS[i.scoring]) : i.scoring;
  const { data: st, error } = await db().from("stages").insert({
    category_id: i.category, seq, kind: i.kind, name: i.name, config: i.config, scoring: sc,
  }).select("id").single();
  if (error) throw error;
  await audit(staff.profileId, "stage.create", "stage", st.id, i);
  return ok({ id: st.id }, { status: 201 });
});
