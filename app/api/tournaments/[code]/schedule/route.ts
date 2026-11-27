// POST /api/tournaments/:code/schedule { date, start: "09:00", end?: "21:00", minutes?, categories? }
// Schedules every unplayed match of the chosen categories (all by default) across the tournament's courts:
//  - bracket matches never start before the matches that feed them finish (winners and losers links)
//  - no player or entry is on two courts at once
//  - a team tie's games play back to back on one court, and the tie gets its start time and court, which sets
//    the owners' 30-minute lineup window
//  - with `end`, play stops at that time each day and continues from `start` the next day
// Any slot can be moved afterwards with /api/matches/:code/action { action: "move" }. Walkthrough page 19.
import { z } from "zod";
import { body, HttpError, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { scheduleDag, type SchedItem } from "@/lib/draw";

const In = z.object({
  date: z.string().date(),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  minutes: z.number().int().min(10).max(180).optional(),
  categories: z.array(z.string()).optional(),
});

const mins = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3);

export const POST = route(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const staff = await requireStaff();
  const code = (await ctx.params).code;
  const i = await body(req, In);
  const { data: t } = await db().from("tournaments").select("id, courts, end_date").eq("code", code).maybeSingle();
  if (!t) throw new HttpError(404, "Tournament not found");
  let cq = db().from("categories").select("id, name, sort, match_minutes").eq("tournament_id", t.id).order("sort");
  if (i.categories?.length) cq = cq.in("name", i.categories);
  const { data: cats } = await cq;
  if (!cats?.length) throw new HttpError(404, "No categories to schedule");
  const minutes = i.minutes ?? Math.max(...cats.map((c) => c.match_minutes ?? 30), 30);
  const slotsPerDay = i.end ? Math.floor((mins(i.end) - mins(i.start)) / minutes) : Infinity;
  if (slotsPerDay < 1) throw new HttpError(400, "The playing day is shorter than one match");

  const { data: ms } = await db().from("matches")
    .select("id, tie_id, category_id, round_no, position, side_a, side_b, entry_a, entry_b, next_match, loser_next_match, event")
    .in("category_id", cats.map((c) => c.id)).eq("status", "upcoming");
  const rows = ms ?? [];
  if (!rows.length) throw new HttpError(409, "No unplayed matches yet. Make the draw first.");
  const catIdx = new Map(cats.map((c, k) => [c.id, k]));
  const inSet = new Set(rows.map((m) => m.id));
  const feeders = new Map<string, string[]>();
  for (const m of rows) for (const to of [m.next_match, m.loser_next_match]) if (to && inSet.has(to)) feeders.set(to, [...(feeders.get(to) ?? []), m.id]);

  const items: SchedItem[] = [];
  const tieIds = new Set(rows.filter((m) => m.tie_id).map((m) => m.tie_id as string));
  for (const m of rows.filter((x) => !x.tie_id))
    items.push({ key: m.id, players: [...m.side_a, ...m.side_b, m.entry_a, m.entry_b].filter(Boolean) as string[], after: feeders.get(m.id) ?? [],
      order: (m.round_no ?? 1) * 100000 + (catIdx.get(m.category_id) ?? 0) * 1000 + (m.position ?? 0) });
  for (const tid of tieIds) {
    const games = rows.filter((m) => m.tie_id === tid), first = games[0];
    items.push({ key: "tie:" + tid, players: [first.entry_a, first.entry_b].filter(Boolean) as string[], after: [], len: games.length,
      order: (first.round_no ?? 1) * 100000 + (catIdx.get(first.category_id) ?? 0) * 1000 });
  }
  const placed = scheduleDag(items, t.courts);

  const at = (slot: number) => {
    const day = slotsPerDay === Infinity ? 0 : Math.floor(slot / slotsPerDay);
    const idx = slotsPerDay === Infinity ? slot : slot % slotsPerDay;
    const d = new Date(`${i.date}T00:00:00+05:30`); d.setUTCDate(d.getUTCDate() + day);
    const minute = mins(i.start) + idx * minutes;
    return new Date(d.getTime() + minute * 60_000);
  };
  const updates: PromiseLike<unknown>[] = [];
  let last = 0;
  for (const m of rows.filter((x) => !x.tie_id)) {
    const p = placed.get(m.id)!; last = Math.max(last, p.slot);
    updates.push(db().from("matches").update({ scheduled_at: at(p.slot).toISOString(), court_no: p.court }).eq("id", m.id).then());
  }
  for (const tid of tieIds) {
    const p = placed.get("tie:" + tid)!;
    const games = rows.filter((m) => m.tie_id === tid).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    games.forEach((g, k) => { last = Math.max(last, p.slot + k); updates.push(db().from("matches").update({ scheduled_at: at(p.slot + k).toISOString(), court_no: p.court }).eq("id", g.id).then()); });
    updates.push(db().from("ties").update({ scheduled_at: at(p.slot).toISOString(), court_no: p.court }).eq("id", tid).then());
  }
  await Promise.all(updates);
  const finish = at(last);
  const finishDate = finish.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  await audit(staff.profileId, "schedule.generate", "tournament", code, { matches: rows.length, ties: tieIds.size, minutes });
  return ok({ scheduled: rows.length, ties: tieIds.size, minutes, last: finish.toISOString(), pastTournamentEnd: finishDate > t.end_date });
});
