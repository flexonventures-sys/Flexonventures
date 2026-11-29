"use client";
// Format-aware tournament views shared by the public page and the admin console:
// brackets (single/double/compass/consolation), pools/boxes with groupings & fixtures,
// round-by-round court assignments (with sit-outs), challenge ladders, and team ties.
import { useEffect, useState } from "react";

export type M = {
  id: string; code: string; stage_id: string | null; category_id?: string | null; group_id?: string | null; tie_id: string | null;
  bracket: string | null; round_no: number | null; position: number | null;
  stage: string; event: string | null; court_no: number | null; time: string; scheduled_at?: string | null;
  status: string; winner: 0 | 1 | null; games: [number, number][];
  nameA: string; nameB: string; sourceA?: string | null; sourceB?: string | null;
  playersA: string[]; playersB: string[]; side_a: string[]; side_b: string[]; entry_a: string | null; entry_b: string | null;
  points_to: number; best_of: number; scoring: string; win_by?: number | null; cap?: number | null; freeze_at?: number | null; timed_minutes?: number | null; doubles?: boolean;
  live?: { sc: [number, number]; srv: 0 | 1; games: [number, number][] } | null;
  referee_name?: string | null; next_match?: string | null; next_slot?: 0 | 1 | null; loser_next_match?: string | null; loser_next_slot?: 0 | 1 | null;
};
/** Organiser-defined registration question (profile details are never asked again). */
export type FormField = { key: string; label: string; type: "text" | "select" | "yesno" | "number"; mode: "required" | "optional" | "off"; options?: string[] };
export type Row = { id: string; name: string; played: number; won: number; lost: number; gf: number; ga: number; pf: number; pa: number; pts: number; extra?: string };
export type StageT = { id: string; category_id: string; seq: number; kind: string; name: string; config: any; status: string; state: any; scoring: any };
export type GroupT = { id: string; category_id: string; stage_id: string | null; name: string; sort: number; members: string[] };
export type Detail = {
  tournament: {
    code: string; name: string; type?: string; status: string; progress_step?: number;
    start_date: string; end_date: string; venue: string; courts: number;
    fee_paise?: number; fee_unit?: string; approval?: string; when_full?: string;
    refund_policy?: string; find_partner?: boolean; online_payment?: boolean;
    reg_open?: string | null; reg_close?: string | null; rules?: string | null; description?: string | null;
    is_test?: boolean; form_fields?: FormField[];
  };
  categories: { id: string; name: string; kind?: string; participant: string; format_id: string; format_config?: any; scoring?: string; points_to?: number; best_of?: number; capacity?: number | null; format: { id: string; name: string; family: string } | null }[];
  stages: StageT[];
  groups?: GroupT[];
  matches: M[];
  standings: { stageId: string; qualify?: number; kind: string; groups: { name: string; rows: Row[] }[] }[];
  ties: { id: string; stage_id: string | null; group_id?: string | null; nameA?: string; nameB?: string; winnerName?: string | null; winner_team?: string | null; round: string | null; team_a: string; team_b: string; scheduled_at?: string | null; court_no?: number | null }[];
  courts: { number: number; referee_name: string | null; stream_url: string | null; pin_set?: boolean }[];
  teams?: { id: string; name: string; colour?: string | null; crest_url?: string | null; owner_name?: string | null; team_players?: { player_id: string }[] }[];
  entries?: { id: string; category_id: string; display_name: string; seed: number | null; team_id: string | null }[];
  champions?: { id: string; category: string; player_ids: string[]; names: string[]; teamName: string | null }[];
};

export function useLive<T>(url: string, ms = 5000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(url, { cache: "no-store" });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        if (!stop) { setData(j); setError(""); }
      } catch (e) {
        if (!stop) setError((e as Error).message);
      }
    };
    tick();
    const id = setInterval(tick, ms);
    return () => { stop = true; clearInterval(id); };
  }, [url, ms]);
  return { data, error, setData };
}

const done = (m: M) => m.status === "done" || m.status === "walkover";
export const games = (m: M) => (m.games ?? []).map((g) => g.join("–")).join(", ");
export const scoringSummary = (sc?: { type?: string; scoring?: string; to?: number; points_to?: number; bo?: number; best_of?: number; cap?: number | null; freeze?: number | null; freeze_at?: number | null; timed?: number | null; timed_minutes?: number | null }) => {
  if (!sc) return "";
  const type = sc.type ?? sc.scoring ?? "sideout";
  const to = sc.to ?? sc.points_to ?? 11;
  const bo = sc.bo ?? sc.best_of ?? 1;
  const cap = sc.cap;
  const freeze = sc.freeze ?? sc.freeze_at;
  const timed = sc.timed ?? sc.timed_minutes;
  if (timed) return `Timed ${timed}m · ${type}`;
  const base = `${type === "rally" ? "Rally" : "Side-out"} to ${to}${bo > 1 ? ` · Bo${bo}` : ""}`;
  return freeze ? `${base} · Freeze ${freeze}` : cap ? `${base} · Cap ${cap}` : base;
};

export function MatchCard({ m, onClick, compact }: { m: M; onClick?: () => void; compact?: boolean }) {
  const side = (i: 0 | 1) => {
    const won = done(m) && m.winner === i;
    const name = i ? m.nameB : m.nameA;
    const isPlaceholder = !(i ? m.entry_b || m.side_b.length : m.entry_a || m.side_a.length);
    const live = m.status === "live" ? m.live : null;
    const gamesShown = live ? live.games : m.games ?? [];
    return (
      <div className={`flex items-center justify-between gap-2 px-2.5 py-1.5 ${won ? "font-bold" : done(m) ? "muted" : ""}`}>
        <span className="flex min-w-0 items-center gap-1.5">
          {live && <span className={`h-2 w-2 shrink-0 rounded-full ${live.srv === i ? "bg-ball ring-1 ring-ink/30" : "bg-transparent"}`} aria-label={live.srv === i ? "Serving" : undefined} />}
          <span className={`truncate ${isPlaceholder ? "muted italic text-xs" : ""}`} title={(i ? m.playersB : m.playersA).join(" / ") || name}>
            {name}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 tabular-nums">
          {gamesShown.map((g, k) => (
            <span key={k} className={`w-6 rounded-sm text-center text-xs leading-5 ${g[i] > g[1 - i] ? "bg-ball font-bold text-ink" : "bg-surface dark:bg-surface-dark"}`}>
              {g[i]}
            </span>
          ))}
          {live && <span className="ml-1 min-w-7 bg-ink px-1.5 text-center text-base font-black leading-6 text-ball dark:bg-ball dark:text-ink">{live.sc[i]}</span>}
        </span>
      </div>
    );
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full border text-left text-sm transition-colors hover:border-court ${
        m.status === "live" ? "border-live ring-1 ring-live/30" : m.status === "cancelled" ? "border-line/50 opacity-60 dark:border-line-dark/50" : "border-line dark:border-line-dark"
      } bg-white dark:bg-[#111]`}
    >
      {!compact && (
        <div className="flex items-center justify-between gap-2 bg-surface px-2.5 py-1 text-[11px] uppercase tracking-wide dark:bg-surface-dark">
          <span className="truncate font-medium">{m.event ?? m.stage}</span>
          <span className="shrink-0">
            {m.status === "live" ? (
              <b className="inline-flex items-center gap-1 text-live"><span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-live" />Live{m.court_no ? ` · C${m.court_no}` : ""}</b>
            ) : m.status === "cancelled" ? (
              "Not needed"
            ) : m.status === "walkover" ? (
              "Walkover"
            ) : done(m) ? (
              `Final${m.court_no ? ` · C${m.court_no}` : ""}`
            ) : (
              `${m.court_no ? `C${m.court_no} · ` : ""}${m.time !== "TBC" ? m.time : "Unscheduled"}`
            )}
          </span>
        </div>
      )}
      {side(0)}
      <div className="border-t border-line/60 dark:border-line-dark/60" />
      {side(1)}
    </button>
  );
}

const BRACKET_NAMES: Record<string, string> = {
  W: "Main draw", L: "Losers bracket", GF: "Grand final", B: "Bronze medal", C: "Consolation",
  E: "East (Main)", N: "North", S: "South", NE: "Northeast", NW: "Northwest", SE: "Southeast", SW: "Southwest", M: "Custom",
};

/** Columns of rounds per bracket label, with bracket filter tabs and champion podium summary. */
export function Bracket({ matches, onPick }: { matches: M[]; onPick?: (m: M) => void }) {
  // Compass draws store West as "W" (same code as a main draw), so name/order by context
  const compassDraw = matches.some((m) => m.bracket === "E");
  const ORDER = compassDraw ? ["E", "W", "N", "S", "NE", "NW", "SE", "SW"] : ["W", "E", "L", "GF", "B", "C", "W2", "N", "S", "NE", "NW", "SE", "SW", "M"];
  const nameOf = (b: string) => (compassDraw && b === "W" ? "West" : BRACKET_NAMES[b] ?? b);
  const labels = [...new Set(matches.map((m) => m.bracket ?? "W"))].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
  const [filter, setFilter] = useState<string>("ALL");

  // Extract finished bracket champions (highest round final in each bracket)
  const winners: { label: string; winner: string }[] = [];
  for (const b of labels) {
    const bMs = matches.filter((m) => (m.bracket ?? "W") === b && m.status !== "cancelled");
    if (!bMs.length) continue;
    const maxR = Math.max(...bMs.map((m) => m.round_no ?? 1));
    const finals = bMs.filter((m) => (m.round_no ?? 1) === maxR);
    if (finals.length === 1 && done(finals[0]) && finals[0].winner !== null) {
      const f = finals[0];
      const wName = f.winner === 0 ? f.nameA : f.nameB;
      const bTitle = compassDraw ? (b === "E" ? "Champion" : `${nameOf(b)} winner`) : b === "W" || b === "GF" ? "Champion" : nameOf(b);
      if (!compassDraw && b === "W" && labels.includes("GF")) continue; // Grand final decides the double-elim champion
      winners.push({ label: bTitle, winner: wName });
    }
  }

  const shown = filter === "ALL" ? labels : labels.filter((b) => b === filter);
  return (
    <div className="space-y-4">
      {winners.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {winners.map((w) => (
            <div key={w.label} className="inline-flex items-center gap-2 border border-ball bg-ball/20 px-3 py-1.5 text-xs font-semibold">
              <span className="uppercase tracking-wide opacity-75">{w.label}:</span>
              <span className="font-bold">{w.winner}</span>
            </div>
          ))}
        </div>
      )}
      {labels.length > 1 && (
        <div className="flex flex-wrap gap-1.5 text-xs">
          <button type="button" onClick={() => setFilter("ALL")} className={`border px-2.5 py-1 font-semibold ${filter === "ALL" ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}>
            All brackets ({matches.length})
          </button>
          {labels.map((b) => (
            <button key={b} type="button" onClick={() => setFilter(b)} className={`border px-2.5 py-1 font-semibold ${filter === b ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}>
              {nameOf(b)} ({matches.filter((m) => (m.bracket ?? "W") === b).length})
            </button>
          ))}
        </div>
      )}
      <div className="space-y-6">
        {shown.map((b) => {
          const ms = matches.filter((m) => (m.bracket ?? "W") === b);
          const rounds = [...new Set(ms.map((m) => m.round_no ?? 1))].sort((x, y) => x - y);
          return (
            <section key={b}>
              {labels.length > 1 && <h4 className="mb-2 text-sm font-bold uppercase tracking-wide">{nameOf(b)}</h4>}
              <div className="flex gap-4 overflow-x-auto pb-2">
                {rounds.map((r) => {
                  const col = ms.filter((m) => (m.round_no ?? 1) === r).sort((x, y) => (x.position ?? 0) - (y.position ?? 0));
                  const rTitle = b === "L" ? `Losers round ${r}` : b === "GF" ? (r === 1 ? "Grand final" : "Reset final") : col[0]?.stage.replace(/\s+\d+$/, "") || `Round ${r}`;
                  return (
                    <div key={r} className="flex w-64 shrink-0 flex-col justify-around gap-3">
                      <div className="muted border-b border-line pb-1 text-xs font-semibold uppercase tracking-wide dark:border-line-dark">{rTitle}</div>
                      {col.map((m) => <MatchCard key={m.id} m={m} onClick={() => onPick?.(m)} />)}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function Standings({ groups, kind, qualify = 0 }: { groups: { name: string; rows: Row[] }[]; kind: string; qualify?: number }) {
  const individual = ["rotating", "americano", "mexicano", "shootout"].includes(kind);
  const pointsFirst = kind === "americano" || kind === "mexicano";
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {groups.map((g) => (
        <div key={g.name} className="overflow-x-auto border border-line p-3 dark:border-line-dark">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold">{g.name}</h4>
            {qualify > 0 && <span className="tag bg-pitch/15 text-pitch">Top {qualify} advance</span>}
          </div>
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="muted text-left text-xs">
              <th className="py-1">#</th><th>{individual ? "Player" : kind === "team_ties" ? "Team" : "Entry"}</th><th>P</th><th>W</th><th>L</th>
              {kind === "team_ties" ? <th>Games</th> : <><th>G±</th><th>Pts±</th></>}{pointsFirst ? <th>Pts won</th> : <th>Pts</th>}
            </tr></thead>
            <tbody>{g.rows.map((r, i) => (
              <tr key={r.id} className={`border-t border-line dark:border-line-dark ${qualify > 0 && i < qualify ? "bg-pitch/10 font-medium" : ""}`}>
                <td className="py-1.5 pr-2">{r.extra ?? i + 1}</td>
                <td className="max-w-[12rem] truncate pr-2">{r.name}</td>
                <td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td>
                {kind === "team_ties" ? <td>{r.gf}–{r.ga}</td> : <><td>{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</td><td>{r.pf - r.pa > 0 ? "+" : ""}{r.pf - r.pa}</td></>}
                <td className="font-bold">{pointsFirst ? r.pf : r.pts}</td>
              </tr>
            ))}</tbody>
          </table>
          {!g.rows.length && <p className="muted py-2 text-xs">No entries in this group yet.</p>}
        </div>
      ))}
    </div>
  );
}

/** Pool / Box view: shows groupings, standings with qualification cutoff, and pool-level fixtures. */
function PoolsView({ d, stage, ms, st, onPick }: { d: Detail; stage: StageT; ms: M[]; st?: { stageId: string; qualify?: number; kind: string; groups: { name: string; rows: Row[] }[] }; onPick?: (m: M) => void }) {
  const stageGroups = (d.groups ?? []).filter((g) => g.stage_id === stage.id).sort((a, b) => a.sort - b.sort);
  const [activeGroup, setActiveGroup] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "DONE">("ALL");

  const filteredMatches = ms.filter((m) => {
    if (activeGroup !== "ALL" && m.group_id !== activeGroup) return false;
    if (statusFilter === "OPEN" && done(m)) return false;
    if (statusFilter === "DONE" && !done(m)) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      {st && st.groups.length > 0 && <Standings groups={st.groups} kind={st.kind} qualify={st.qualify ?? 0} />}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold uppercase tracking-wide">Group fixtures ({filteredMatches.length})</h4>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {stageGroups.length > 1 && (
              <>
                <button type="button" onClick={() => setActiveGroup("ALL")} className={`border px-2 py-1 font-semibold ${activeGroup === "ALL" ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}>All pools</button>
                {stageGroups.map((g) => (
                  <button key={g.id} type="button" onClick={() => setActiveGroup(g.id)} className={`border px-2 py-1 font-semibold ${activeGroup === g.id ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}>{g.name}</button>
                ))}
              </>
            )}
            {(["ALL", "OPEN", "DONE"] as const).map((f) => (
              <button key={f} type="button" onClick={() => setStatusFilter(f)} className={`border px-2 py-1 ${statusFilter === f ? "border-court text-court font-semibold" : "border-line muted dark:border-line-dark"}`}>
                {f === "ALL" ? "All" : f === "OPEN" ? "Upcoming / Live" : "Completed"}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filteredMatches.map((m) => <MatchCard key={m.id} m={m} onClick={() => onPick?.(m)} />)}
        </div>
        {!filteredMatches.length && <p className="muted text-sm">No fixtures match this filter.</p>}
      </div>
    </div>
  );
}

/** Round-by-round formats laid out by round and court, showing sit-outs & King Court #1. */
export function Rounds({ matches, stage, onPick }: { matches: M[]; stage?: StageT; onPick?: (m: M) => void }) {
  const rounds = [...new Set(matches.map((m) => m.round_no ?? 1))].sort((a, b) => b - a);
  const [selectedRound, setSelectedRound] = useState<number | "ALL">("ALL");
  const shownRounds = selectedRound === "ALL" ? rounds : rounds.filter((r) => r === selectedRound);
  const isKing = stage?.kind === "king_court";
  const roster: string[] = stage?.state?.roster ?? [];
  const isMixer = ["rotating", "americano", "mexicano", "shootout"].includes(stage?.kind ?? "");

  return (
    <div className="space-y-4">
      {rounds.length > 1 && (
        <div className="flex flex-wrap gap-1.5 text-xs">
          <button type="button" onClick={() => setSelectedRound("ALL")} className={`border px-2.5 py-1 font-semibold ${selectedRound === "ALL" ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}>
            All rounds ({rounds.length})
          </button>
          {rounds.map((r) => (
            <button key={r} type="button" onClick={() => setSelectedRound(r)} className={`border px-2.5 py-1 font-semibold ${selectedRound === r ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}>
              Round {r}
            </button>
          ))}
        </div>
      )}
      {shownRounds.map((r) => {
        const rms = matches.filter((m) => (m.round_no ?? 1) === r).sort((a, b) => (a.court_no ?? a.position ?? 0) - (b.court_no ?? b.position ?? 0));
        const activeIds = new Set(rms.flatMap((m) => [...m.side_a, ...m.side_b]));
        const sittingCount = isMixer && roster.length ? Math.max(0, roster.length - activeIds.size) : 0;
        return (
          <div key={r} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold">
                Round {r}
                {isKing && <span className="muted ml-2 font-normal text-xs">Court 1 is King Court</span>}
              </h4>
              {sittingCount > 0 && <span className="tag bg-surface text-xs dark:bg-surface-dark">{sittingCount} sitting out (rotating)</span>}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {rms.map((m) => (
                <div key={m.id} className={isKing && m.court_no === 1 ? "ring-2 ring-ball" : ""}>
                  <MatchCard m={m} onClick={() => onPick?.(m)} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Ties({ d, stage, onPick, onEditTie }: { d: Detail; stage: StageT; onPick?: (m: M) => void; onEditTie?: (tie: Detail["ties"][number]) => void }) {
  const ties = d.ties.filter((t) => t.stage_id === stage.id);
  const st = d.standings.find((s) => s.stageId === stage.id);
  const stageGroups = (d.groups ?? []).filter((g) => g.stage_id === stage.id).sort((a, b) => a.sort - b.sort);
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const shown = groupFilter === "ALL" ? ties : ties.filter((t) => t.group_id === groupFilter);

  return (
    <div className="space-y-5">
      {st && st.groups.length > 0 && !stage.config?.knockout && <Standings groups={st.groups} kind="team_ties" qualify={st.qualify ?? 0} />}
      {stageGroups.length > 1 && (
        <div className="flex flex-wrap gap-1.5 text-xs">
          <button type="button" onClick={() => setGroupFilter("ALL")} className={`border px-2.5 py-1 font-semibold ${groupFilter === "ALL" ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}>All ties ({ties.length})</button>
          {stageGroups.map((g) => (
            <button key={g.id} type="button" onClick={() => setGroupFilter(g.id)} className={`border px-2.5 py-1 font-semibold ${groupFilter === g.id ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}>{g.name}</button>
          ))}
        </div>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {shown.map((t) => {
          const ms = d.matches.filter((m) => m.tie_id === t.id).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
          const w = [0, 0];
          ms.filter((m) => m.event !== "DreamBreaker").forEach((m) => { if (m.winner !== null) w[m.winner]++; });
          return (
            <div key={t.id} className="card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="muted text-xs uppercase">{t.round}{t.court_no ? ` · Court ${t.court_no}` : ""}</span>
                <div className="flex items-center gap-2">
                  {t.winnerName && <span className="tag bg-pitch text-white">{t.winnerName} win</span>}
                  {onEditTie && <button type="button" className="text-xs underline" onClick={() => onEditTie(t)}>Edit tie</button>}
                </div>
              </div>
              <div className="flex items-center justify-between text-lg font-bold">
                <span>{t.nameA}</span>
                <span className="tabular-nums">{w[0]} – {w[1]}</span>
                <span className="text-right">{t.nameB}</span>
              </div>
              <div className="space-y-1">{ms.map((m) => <MatchCard key={m.id} m={m} onClick={() => onPick?.(m)} />)}</div>
            </div>
          );
        })}
      </div>
      {!shown.length && <p className="muted text-sm">No ties in this stage yet.</p>}
    </div>
  );
}

/** Everything for one stage, dynamically chosen by its kind. */
export function StageView({ d, stage, onPick, onEditTie }: { d: Detail; stage: StageT; onPick?: (m: M) => void; onEditTie?: (tie: Detail["ties"][number]) => void }) {
  const ms = d.matches.filter((m) => m.stage_id === stage.id);
  const st = d.standings.find((s) => s.stageId === stage.id);
  const bracketKinds = ["single_elim", "double_elim", "compass", "consolation"];
  const hasGroups = (d.groups ?? []).some((g) => g.stage_id === stage.id);
  if (!ms.length && stage.kind !== "ladder" && !hasGroups && !(stage.kind === "team_ties" && d.ties.some((t) => t.stage_id === stage.id))) {
    return <p className="muted text-sm">Draw not made yet.</p>;
  }
  return (
    <div className="space-y-5">
      {bracketKinds.includes(stage.kind) && <Bracket matches={ms} onPick={onPick} />}
      {stage.kind === "team_ties" && <Ties d={d} stage={stage} onPick={onPick} onEditTie={onEditTie} />}
      {stage.kind === "round_robin" && <PoolsView d={d} stage={stage} ms={ms} st={st} onPick={onPick} />}
      {stage.kind === "ladder" && (
        <div className="space-y-4">
          {st && st.groups.length > 0 && <Standings groups={st.groups} kind="ladder" />}
          {ms.length > 0 ? <Rounds matches={ms} stage={stage} onPick={onPick} /> : <p className="muted text-sm">No ladder challenges created yet.</p>}
        </div>
      )}
      {["swiss", "king_court", "shootout", "rotating", "americano", "mexicano"].includes(stage.kind) && (
        <div className="space-y-5">
          {st && st.groups.length > 0 && <Standings groups={st.groups} kind={st.kind} qualify={st.qualify ?? 0} />}
          <Rounds matches={ms} stage={stage} onPick={onPick} />
        </div>
      )}
    </div>
  );
}
