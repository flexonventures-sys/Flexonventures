// Console: full manual override of any match field (entries, players, schedule, scoring, status, bracket links) or delete.
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { onMatchLocked } from "@/lib/formats/engine";

const Game = z.tuple([z.number().int().min(0), z.number().int().min(0)]);
const In = z.object({
  entryA: z.string().uuid().nullable().optional(),
  entryB: z.string().uuid().nullable().optional(),
  sideA: z.array(z.string().uuid()).max(2).optional(),
  sideB: z.array(z.string().uuid()).max(2).optional(),
  stage: z.string().min(1).max(80).optional(),
  event: z.string().max(60).nullable().optional(),
  bracket: z.string().max(12).nullable().optional(),
  roundNo: z.number().int().min(1).nullable().optional(),
  position: z.number().int().min(1).nullable().optional(),
  groupId: z.string().uuid().nullable().optional(),
  court: z.number().int().min(1).max(64).nullable().optional(),
  at: z.string().datetime({ offset: true }).nullable().optional(),
  referee: z.string().max(80).nullable().optional(),
  status: z.enum(["upcoming", "live", "done", "walkover", "cancelled"]).optional(),
  winner: z.union([z.literal(0), z.literal(1)]).nullable().optional(),
  games: z.array(Game).optional(),
  scoring: z.enum(["sideout", "rally"]).optional(),
  pointsTo: z.number().int().min(1).max(99).optional(),
  bestOf: z.number().int().min(1).max(9).optional(),
  winBy: z.number().int().min(1).max(5).optional(),
  cap: z.number().int().min(1).max(99).nullable().optional(),
  freezeAt: z.number().int().min(1).max(99).nullable().optional(),
  timedMinutes: z.number().int().min(1).max(120).nullable().optional(),
  doubles: z.boolean().optional(),
  nextMatch: z.string().uuid().nullable().optional(),
  nextSlot: z.union([z.literal(0), z.literal(1)]).nullable().optional(),
  loserNextMatch: z.string().uuid().nullable().optional(),
  loserNextSlot: z.union([z.literal(0), z.literal(1)]).nullable().optional(),
  syncSidesFromEntries: z.boolean().optional(),
  force: z.boolean().optional(),
});

export const PATCH = route(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const staff = await requireStaff();
  const code = (await ctx.params).code;
  const i = await body(req, In);
  const { data: m } = await db().from("matches").select("id, status, tie_id").eq("code", code).maybeSingle();
  if (!m) throw new HttpError(404, "Match not found");
  if ((i.sideA || i.sideB) && m.status !== "upcoming" && !i.force) {
    throw new HttpError(409, "Players normally change before the match starts (pass force=true to override)");
  }

  const patch: Record<string, unknown> = {};
  if (i.entryA !== undefined) patch.entry_a = i.entryA;
  if (i.entryB !== undefined) patch.entry_b = i.entryB;
  if (i.syncSidesFromEntries) {
    for (const [eid, key] of [[i.entryA, "side_a"], [i.entryB, "side_b"]] as const) {
      if (eid) {
        const { data: e } = await db().from("entries").select("player1_id, player2_id, player_ids").eq("id", eid).maybeSingle();
        if (e) patch[key] = e.player_ids?.length ? e.player_ids : [e.player1_id, e.player2_id].filter(Boolean);
      } else if (eid === null) {
        patch[key] = [];
      }
    }
  }
  if (i.sideA !== undefined) patch.side_a = i.sideA;
  if (i.sideB !== undefined) patch.side_b = i.sideB;
  if (i.stage !== undefined) patch.stage = i.stage;
  if (i.event !== undefined) patch.event = i.event;
  if (i.bracket !== undefined) patch.bracket = i.bracket;
  if (i.roundNo !== undefined) patch.round_no = i.roundNo;
  if (i.position !== undefined) patch.position = i.position;
  if (i.groupId !== undefined) patch.group_id = i.groupId;
  if (i.court !== undefined) patch.court_no = i.court;
  if (i.at !== undefined) patch.scheduled_at = i.at;
  if (i.referee !== undefined) patch.referee_name = i.referee;
  if (i.status !== undefined) patch.status = i.status;
  if (i.winner !== undefined) patch.winner = i.winner;
  if (i.games !== undefined) patch.games = i.games;
  if (i.scoring !== undefined) patch.scoring = i.scoring;
  if (i.pointsTo !== undefined) patch.points_to = i.pointsTo;
  if (i.bestOf !== undefined) patch.best_of = i.bestOf;
  if (i.winBy !== undefined) patch.win_by = i.winBy;
  if (i.cap !== undefined) patch.cap = i.cap;
  if (i.freezeAt !== undefined) patch.freeze_at = i.freezeAt;
  if (i.timedMinutes !== undefined) patch.timed_minutes = i.timedMinutes;
  if (i.doubles !== undefined) patch.doubles = i.doubles;
  if (i.nextMatch !== undefined) patch.next_match = i.nextMatch;
  if (i.nextSlot !== undefined) patch.next_slot = i.nextSlot;
  if (i.loserNextMatch !== undefined) patch.loser_next_match = i.loserNextMatch;
  if (i.loserNextSlot !== undefined) patch.loser_next_slot = i.loserNextSlot;

  const { error } = await db().from("matches").update(patch).eq("id", m.id);
  if (error) throw error;
  if (m.tie_id && (i.court !== undefined || i.at !== undefined)) {
    await db().from("ties").update({
      ...(i.court !== undefined && { court_no: i.court }),
      ...(i.at !== undefined && { scheduled_at: i.at }),
    }).eq("id", m.tie_id);
  }
  if (i.status === "done" || i.status === "walkover") await onMatchLocked(m.id);
  await audit(staff.profileId, "match.edit", "match", code, i);
  return ok();
});

export const DELETE = route(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const staff = await requireStaff();
  const code = (await ctx.params).code;
  const force = new URL(req.url).searchParams.get("force") === "1";
  const { data: m } = await db().from("matches").select("id, status").eq("code", code).maybeSingle();
  if (!m) throw new HttpError(404, "Match not found");
  if (m.status !== "upcoming" && !force) throw new HttpError(409, "Match is not upcoming (pass force=1 to delete)");
  await db().from("matches").delete().eq("id", m.id);
  await audit(staff.profileId, "match.delete", "match", code, { force });
  return ok();
});
