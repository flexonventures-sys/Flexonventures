// Console: manually create a custom match outside the automatic draw.
// POST { stage, label, event?, bracket?, roundNo?, position?, groupId?, tieId?, entryA?, entryB?, sideA?, sideB?, court?, at?, scoring?, pointsTo?, bestOf?, winBy?, cap?, freezeAt?, timedMinutes?, doubles? }
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";

const In = z.object({
  stage: z.string().uuid(),
  label: z.string().min(1).max(80),
  event: z.string().max(60).nullable().optional(),
  bracket: z.string().max(12).nullable().optional(),
  roundNo: z.number().int().min(1).nullable().optional(),
  position: z.number().int().min(1).nullable().optional(),
  groupId: z.string().uuid().nullable().optional(),
  tieId: z.string().uuid().nullable().optional(),
  entryA: z.string().uuid().nullable().optional(),
  entryB: z.string().uuid().nullable().optional(),
  sideA: z.array(z.string().uuid()).max(2).optional(),
  sideB: z.array(z.string().uuid()).max(2).optional(),
  court: z.number().int().min(1).max(64).nullable().optional(),
  at: z.string().datetime({ offset: true }).nullable().optional(),
  scoring: z.enum(["sideout", "rally"]).optional(),
  pointsTo: z.number().int().min(1).max(99).optional(),
  bestOf: z.number().int().min(1).max(9).optional(),
  winBy: z.number().int().min(1).max(5).optional(),
  cap: z.number().int().min(1).max(99).nullable().optional(),
  freezeAt: z.number().int().min(1).max(99).nullable().optional(),
  timedMinutes: z.number().int().min(1).max(120).nullable().optional(),
  doubles: z.boolean().optional(),
});

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, In);
  const { data: st } = await db().from("stages").select("id, category_id, scoring, categories(tournament_id, participant, tournaments(code))").eq("id", i.stage).maybeSingle();
  if (!st) throw new HttpError(404, "Stage not found");
  const cat = Array.isArray(st.categories) ? st.categories[0] : st.categories;
  const tourn = Array.isArray(cat?.tournaments) ? cat.tournaments[0] : cat?.tournaments;
  if (!cat || !tourn) throw new HttpError(404, "Category or tournament not found");

  const entryIds = [i.entryA, i.entryB].filter(Boolean) as string[];
  const entryMap = new Map<string, string[]>();
  if (entryIds.length) {
    const { data: es } = await db().from("entries").select("id, player1_id, player2_id, player_ids").in("id", entryIds);
    for (const e of es ?? []) {
      const ps = e.player_ids?.length ? e.player_ids : [e.player1_id, e.player2_id].filter(Boolean);
      entryMap.set(e.id, ps);
    }
  }
  const sc = (st.scoring ?? {}) as Record<string, any>;
  const code = `${tourn.code}-m-${crypto.randomUUID().replace(/-/g, "").slice(0, 6)}`;
  const { data: created, error } = await db().from("matches").insert({
    code,
    tournament_id: cat.tournament_id,
    category_id: st.category_id,
    stage_id: st.id,
    group_id: i.groupId ?? null,
    tie_id: i.tieId ?? null,
    stage: i.label,
    event: i.event ?? null,
    bracket: i.bracket ?? "M",
    round_no: i.roundNo ?? 1,
    position: i.position ?? 1,
    entry_a: i.entryA ?? null,
    entry_b: i.entryB ?? null,
    side_a: i.sideA ?? (i.entryA ? entryMap.get(i.entryA) ?? [] : []),
    side_b: i.sideB ?? (i.entryB ? entryMap.get(i.entryB) ?? [] : []),
    court_no: i.court ?? null,
    scheduled_at: i.at ?? null,
    scoring: i.scoring ?? sc.type ?? "sideout",
    points_to: i.pointsTo ?? sc.to ?? 11,
    best_of: i.bestOf ?? sc.bo ?? 1,
    win_by: i.winBy ?? sc.winBy ?? 2,
    cap: i.cap !== undefined ? i.cap : (sc.cap ?? null),
    freeze_at: i.freezeAt !== undefined ? i.freezeAt : (sc.freeze ?? null),
    timed_minutes: i.timedMinutes !== undefined ? i.timedMinutes : (sc.timed ?? null),
    doubles: i.doubles ?? (cat.participant !== "player"),
  }).select("id, code").single();
  if (error) throw error;
  await audit(staff.profileId, "match.create", "match", created.code, i);
  return ok(created, { status: 201 });
});
