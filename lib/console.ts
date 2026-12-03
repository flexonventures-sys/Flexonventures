// Shared read model for the admin console and the public tournament / scoreboard pages.
import { db, HttpError } from "./supabase";
import { standings } from "./formats/engine";
import { formatById } from "./formats/catalog";
import { clock, formatOf, type MatchRow } from "./data";
import { replay } from "./scoring";

export async function tournamentDetail(code: string, opts: { staff: boolean }) {
  const { data: t } = await db()
    .from("tournaments")
    .select("id, code, name, type, status, progress_step, start_date, end_date, courts, fee_paise, fee_unit, approval, when_full, online_payment, refund_policy, find_partner, form_fields, is_test, cover_url, rules, description, capacity, reg_open, reg_close, venues(name, address)")
    .eq("code", code)
    .maybeSingle();
  if (!t || (t.status === "draft" && !opts.staff)) throw new HttpError(404, "Tournament not found");

  const [cats, stages, groups, matches, entries, teams, players, ties, courts, champs] = await Promise.all([
    db().from("categories").select("id, name, kind, participant, format_id, format_config, scoring, points_to, best_of, capacity, sort").eq("tournament_id", t.id).order("sort"),
    db().from("stages").select("id, category_id, seq, kind, name, config, scoring, state, status").order("seq"),
    db().from("groups").select("id, category_id, stage_id, name, sort, group_members(entry_id)").order("sort"),
    db().from("matches").select("id, code, stage_id, category_id, group_id, tie_id, bracket, round_no, position, stage, event, court_no, scheduled_at, status, winner, games, entry_a, entry_b, side_a, side_b, scoring, points_to, best_of, win_by, cap, freeze_at, timed_minutes, doubles, referee_name, next_match, next_slot, loser_next_match, loser_next_slot").eq("tournament_id", t.id).order("round_no").order("position"),
    db().from("entries").select("id, entry_no, category_id, display_name, status, seed, player1_id, player2_id, team_id, player_ids, desk_entry, amount_paise, checked_in_at").eq("tournament_id", t.id).order("seed", { nullsFirst: false }),
    db().from("teams").select("id, name, colour, crest_url, owner_name, owner_phone, owner_profile, owner_access, owner_until, team_players(player_id, category)").eq("tournament_id", t.id),
    db().from("players").select("id, code, full_name, gender, rating, phone_verified_at"),
    db().from("ties").select("id, stage_id, group_id, team_a, team_b, round, winner_team, scheduled_at, court_no, lineup_a, lineup_b").eq("tournament_id", t.id),
    opts.staff
      ? db().from("courts").select("number, referee_name, stream_url, pin_set_at").eq("tournament_id", t.id).order("number")
      : db().from("public_courts").select("number, referee_name, stream_url").eq("tournament_id", t.id).order("number"),
    db().from("champions").select("id, category, player_ids, team_id").eq("tournament_id", t.id),
  ]);

  const catIds = new Set((cats.data ?? []).map((c) => c.id));
  const myStages = (stages.data ?? []).filter((s) => catIds.has(s.category_id));
  const myGroups = (groups.data ?? []).filter((g) => catIds.has(g.category_id));
  const pname = new Map((players.data ?? []).map((p) => [p.id, p.full_name as string]));
  const ename = new Map((entries.data ?? []).map((e) => [e.id, e.display_name as string]));
  const short = (side: string[]) => side.map((id) => (pname.get(id) ?? "").split(" ").slice(-1)[0]).join(" / ");

  // Invert winner/loser links so TBC slots show exactly which match feeds them
  const rawMatches = matches.data ?? [];
  const feederLabel = new Map<string, string>();
  for (const m of rawMatches) {
    if (m.next_match && m.next_slot !== null) feederLabel.set(`${m.next_match}:${m.next_slot}`, `Winner of ${m.stage}`);
    if (m.loser_next_match && m.loser_next_slot !== null) feederLabel.set(`${m.loser_next_match}:${m.loser_next_slot}`, `Loser of ${m.stage}`);
  }

  const sideName = (entry: string | null, side: string[], tie: boolean, fallback: string) =>
    tie && side.length ? short(side) : entry ? ename.get(entry) ?? fallback : side.length ? short(side) : fallback;

  // In-game score for live matches (replayed from the rally log, as the scoreboard does)
  const liveScore = new Map<string, { sc: [number, number]; srv: 0 | 1; games: [number, number][] }>();
  const liveIds = rawMatches.filter((m) => m.status === "live").map((m) => m.id);
  if (liveIds.length) {
    const { data: rallies } = await db().from("rally_events").select("match_id, seq, winner")
      .in("match_id", liveIds).eq("kind", "rally").is("voided_at", null).order("seq");
    for (const m of rawMatches.filter((x) => x.status === "live")) {
      const log = (rallies ?? []).filter((r) => r.match_id === m.id).map((r) => ({ w: r.winner as 0 | 1 }));
      const s = replay(formatOf(m as unknown as MatchRow), log);
      liveScore.set(m.id, { sc: s.sc, srv: s.srv, games: s.games });
    }
  }

  const ms = rawMatches.map((m) => ({
    ...m,
    live: liveScore.get(m.id) ?? null,
    time: clock(m.scheduled_at),
    sourceA: feederLabel.get(`${m.id}:0`) ?? null,
    sourceB: feederLabel.get(`${m.id}:1`) ?? null,
    nameA: sideName(m.entry_a, m.side_a, !!m.tie_id, feederLabel.get(`${m.id}:0`) ?? "TBC"),
    nameB: sideName(m.entry_b, m.side_b, !!m.tie_id, feederLabel.get(`${m.id}:1`) ?? "TBC"),
    playersA: m.side_a.map((id: string) => pname.get(id) ?? ""),
    playersB: m.side_b.map((id: string) => pname.get(id) ?? ""),
  }));

  const table = await Promise.all(
    myStages.map(async (s) => {
      const next = myStages.find((x) => x.category_id === s.category_id && x.seq === s.seq + 1);
      const qualify = next?.config?.fromPools
        ? Number(next.config.fromPools)
        : next?.config?.topN && myGroups.filter((g) => g.stage_id === s.id).length <= 1
          ? Number(next.config.topN)
          : 0;
      return { stageId: s.id, qualify, ...(await standings(s.id).catch(() => ({ kind: s.kind, groups: [] }))) };
    }),
  );

  const teamName = new Map((teams.data ?? []).map((x) => [x.id, x.name as string]));
  const venue = Array.isArray(t.venues) ? t.venues[0] : t.venues;
  return {
    tournament: { ...t, venue: venue ? [venue.name, venue.address].filter(Boolean).join(", ") : "" },
    categories: (cats.data ?? []).map((c) => ({
      ...c,
      format: formatById(c.format_id) ? { id: c.format_id, name: formatById(c.format_id)!.name, family: formatById(c.format_id)!.family } : null,
    })),
    stages: myStages,
    groups: myGroups.map((g) => ({
      id: g.id,
      category_id: g.category_id,
      stage_id: g.stage_id,
      name: g.name,
      sort: g.sort,
      members: (g.group_members ?? []).map((x: { entry_id: string }) => x.entry_id),
    })),
    matches: ms,
    standings: table,
    courts: (courts.data ?? []).map((c: any) => ({
      number: c.number,
      referee_name: c.referee_name ?? null,
      stream_url: c.stream_url ?? null,
      ...(opts.staff ? { pin_set: Boolean(c.pin_set_at) } : {}),
    })),
    ties: (ties.data ?? []).map((x) => ({
      id: x.id,
      stage_id: x.stage_id,
      group_id: x.group_id,
      team_a: x.team_a,
      team_b: x.team_b,
      round: x.round,
      winner_team: x.winner_team,
      scheduled_at: x.scheduled_at,
      court_no: x.court_no,
      nameA: teamName.get(x.team_a),
      nameB: teamName.get(x.team_b),
      winnerName: x.winner_team ? teamName.get(x.winner_team) : null,
      ...(opts.staff ? { lineup_a: x.lineup_a, lineup_b: x.lineup_b } : {}),
    })),
    champions: (champs.data ?? []).map((ch) => ({
      ...ch,
      names: (ch.player_ids ?? []).map((id: string) => pname.get(id) ?? "").filter(Boolean),
      teamName: ch.team_id ? teamName.get(ch.team_id) ?? null : null,
    })),
    entries: opts.staff
      ? entries.data ?? []
      : (entries.data ?? []).filter((e) => e.status === "confirmed").map(({ id, category_id, display_name, seed, team_id }) => ({ id, category_id, display_name, seed, team_id })),
    teams: (teams.data ?? []).map((x) =>
      opts.staff ? x : { id: x.id, name: x.name, colour: x.colour, crest_url: x.crest_url, owner_name: x.owner_name, team_players: x.team_players },
    ),
    players: opts.staff ? players.data ?? [] : undefined,
  };
}
