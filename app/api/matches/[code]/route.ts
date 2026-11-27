// GET /api/matches/:code  -> match with replayed live state, rally feed, format rules, and team tie context.
import { ok, route } from "@/lib/http";
import { formatOf, matchByCode, rallyLog } from "@/lib/data";
import { formatById } from "@/lib/formats/catalog";
import { replay, scoreCall } from "@/lib/scoring";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const m = await matchByCode((await ctx.params).code);
  const log = await rallyLog(m.id);
  const f = formatOf(m);
  const s = replay(f, log);
  const ids = [m.entry_a, m.entry_b].filter(Boolean) as string[];
  const pids = [...m.side_a, ...m.side_b];
  const [{ data: court }, { data: es }, { data: ps }, { data: t }, { data: cat }, { data: tie }] = await Promise.all([
    db().from("public_courts").select("stream_url, referee_name").eq("tournament_id", m.tournament_id).eq("number", m.court_no ?? 0).maybeSingle(),
    db().from("entries").select("id, display_name").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]),
    db().from("players").select("id, full_name").in("id", pids.length ? pids : ["00000000-0000-0000-0000-000000000000"]),
    db().from("tournaments").select("code, name").eq("id", m.tournament_id).maybeSingle(),
    m.category_id ? db().from("categories").select("name, format_id").eq("id", m.category_id).maybeSingle() : Promise.resolve({ data: null }),
    m.tie_id ? db().from("ties").select("id, round, team_a, team_b, winner_team").eq("id", m.tie_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  let tieInfo: { round: string | null; nameA: string; nameB: string; score: [number, number]; winnerTeam: string | null } | null = null;
  if (tie) {
    const [{ data: teams }, { data: tieMatches }] = await Promise.all([
      db().from("teams").select("id, name").in("id", [tie.team_a, tie.team_b]),
      db().from("matches").select("winner, event").eq("tie_id", tie.id),
    ]);
    const tname = new Map((teams ?? []).map((x) => [x.id, x.name as string]));
    const score: [number, number] = [0, 0];
    for (const tm of tieMatches ?? []) if (tm.event !== "DreamBreaker" && tm.winner !== null) score[tm.winner as 0 | 1]++;
    tieInfo = {
      round: tie.round,
      nameA: tname.get(tie.team_a) ?? "Team A",
      nameB: tname.get(tie.team_b) ?? "Team B",
      score,
      winnerTeam: tie.winner_team ? tname.get(tie.winner_team) ?? null : null,
    };
  }

  const en = new Map((es ?? []).map((e) => [e.id, e.display_name as string]));
  const pn = new Map((ps ?? []).map((p) => [p.id, p.full_name as string]));
  const nm = (entry: string | null, side: string[]) =>
    side.length ? side.map((id) => pn.get(id) ?? "").filter(Boolean).join(" / ") : entry ? en.get(entry) ?? "TBC" : "TBC";

  return ok({
    names: [nm(m.entry_a, m.side_a), nm(m.entry_b, m.side_b)],
    title: m.event ? `${m.stage}` : m.stage,
    event: m.event ?? null,
    tournament: t ? { code: t.code, name: t.name } : null,
    category: cat ? { name: cat.name, formatName: formatById(cat.format_id)?.name ?? cat.format_id } : null,
    tie: tieInfo,
    rules: {
      scoring: m.scoring,
      pointsTo: m.points_to,
      bestOf: m.best_of,
      winBy: m.win_by ?? 2,
      cap: m.cap ?? null,
      freezeAt: m.freeze_at ?? null,
      timedMinutes: m.timed_minutes ?? null,
      doubles: m.doubles,
    },
    id: m.code,
    status: m.status,
    court: m.court_no,
    games: m.status === "live" ? s.games : m.games,
    log: log.map(({ w, t: tm }) => ({ w, t: tm })),
    state: s,
    call: scoreCall(f, s),
    stream: court?.stream_url ?? null,
    referee: m.referee_name ?? court?.referee_name ?? null,
  });
});
