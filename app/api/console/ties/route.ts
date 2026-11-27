// Console: manual team tie management (create custom ties, override winner/teams/schedule/group, delete).
// POST   { stage, teamA, teamB, round?, groupId?, events?, court?, at? }
// PATCH  { id, teamA?, teamB?, round?, groupId?, winnerTeam?, court?, at? }
// DELETE { id, force?: boolean }
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";

const Create = z.object({
  stage: z.string().uuid(),
  teamA: z.string().uuid(),
  teamB: z.string().uuid(),
  round: z.string().min(1).max(60).default("Custom tie"),
  groupId: z.string().uuid().nullable().optional(),
  events: z.array(z.string().min(1).max(60)).optional(),
  court: z.number().int().min(1).max(64).nullable().optional(),
  at: z.string().datetime({ offset: true }).nullable().optional(),
});

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, Create);
  if (i.teamA === i.teamB) throw new HttpError(400, "Pick two different teams");
  const { data: st } = await db().from("stages").select("id, category_id, config, scoring, categories(tournament_id, tournaments(code))").eq("id", i.stage).maybeSingle();
  if (!st) throw new HttpError(404, "Stage not found");
  const cat = Array.isArray(st.categories) ? st.categories[0] : st.categories;
  const tourn = Array.isArray(cat?.tournaments) ? cat.tournaments[0] : cat?.tournaments;
  if (!cat || !tourn) throw new HttpError(404, "Category not found");

  const { data: es } = await db().from("entries").select("id, team_id").eq("category_id", st.category_id).in("team_id", [i.teamA, i.teamB]);
  const entryByTeam = new Map((es ?? []).map((e) => [e.team_id, e.id]));

  const { data: tie, error } = await db().from("ties").insert({
    tournament_id: cat.tournament_id,
    stage_id: st.id,
    group_id: i.groupId ?? null,
    team_a: i.teamA,
    team_b: i.teamB,
    round: i.round,
    court_no: i.court ?? null,
    scheduled_at: i.at ?? null,
  }).select("id").single();
  if (error) throw error;

  const events: string[] = i.events ?? (st.config as any)?.events ?? ["Doubles"];
  const sc = (st.scoring ?? {}) as Record<string, any>;
  if (events.length) {
    const rows = events.map((ev, idx) => ({
      code: `${tourn.code}-${tie.id.slice(0, 6)}-e${idx + 1}`,
      tournament_id: cat.tournament_id,
      category_id: st.category_id,
      stage_id: st.id,
      group_id: i.groupId ?? null,
      tie_id: tie.id,
      bracket: "T",
      round_no: 1,
      position: idx + 1,
      stage: `${i.round}: ${ev}`,
      event: ev,
      entry_a: entryByTeam.get(i.teamA) ?? null,
      entry_b: entryByTeam.get(i.teamB) ?? null,
      side_a: [],
      side_b: [],
      court_no: i.court ?? null,
      scheduled_at: i.at ?? null,
      scoring: sc.type ?? "sideout",
      points_to: sc.to ?? 11,
      best_of: sc.bo ?? 1,
      win_by: sc.winBy ?? 2,
      cap: sc.cap ?? null,
      freeze_at: sc.freeze ?? null,
      timed_minutes: sc.timed ?? null,
      doubles: !/singles|dreambreaker/i.test(ev),
    }));
    const { error: me } = await db().from("matches").insert(rows);
    if (me) throw me;
  }
  await audit(staff.profileId, "tie.create", "tie", tie.id, i);
  return ok({ id: tie.id }, { status: 201 });
});

const Edit = z.object({
  id: z.string().uuid(),
  teamA: z.string().uuid().optional(),
  teamB: z.string().uuid().optional(),
  round: z.string().min(1).max(60).optional(),
  groupId: z.string().uuid().nullable().optional(),
  winnerTeam: z.string().uuid().nullable().optional(),
  court: z.number().int().min(1).max(64).nullable().optional(),
  at: z.string().datetime({ offset: true }).nullable().optional(),
});

export const PATCH = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, Edit);
  const patch: Record<string, unknown> = {};
  if (i.teamA !== undefined) patch.team_a = i.teamA;
  if (i.teamB !== undefined) patch.team_b = i.teamB;
  if (i.round !== undefined) patch.round = i.round;
  if (i.groupId !== undefined) patch.group_id = i.groupId;
  if (i.winnerTeam !== undefined) patch.winner_team = i.winnerTeam;
  if (i.court !== undefined) patch.court_no = i.court;
  if (i.at !== undefined) patch.scheduled_at = i.at;
  await db().from("ties").update(patch).eq("id", i.id);
  if (i.court !== undefined || i.at !== undefined) {
    await db().from("matches").update({
      ...(i.court !== undefined && { court_no: i.court }),
      ...(i.at !== undefined && { scheduled_at: i.at }),
    }).eq("tie_id", i.id);
  }
  await audit(staff.profileId, "tie.edit", "tie", i.id, i);
  return ok();
});

export const DELETE = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, z.object({ id: z.string().uuid(), force: z.boolean().default(false) }));
  if (!i.force) {
    const { data: started } = await db().from("matches").select("id").eq("tie_id", i.id).neq("status", "upcoming").limit(1);
    if (started?.length) throw new HttpError(409, "Matches in this tie have started (pass force=true to override)");
  }
  await db().from("matches").delete().eq("tie_id", i.id);
  await db().from("ties").delete().eq("id", i.id);
  await audit(staff.profileId, "tie.delete", "tie", i.id, i);
  return ok();
});
