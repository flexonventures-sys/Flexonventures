"use client";
// Admin manual override dialogs & WhatsApp Cloud API integration panel for Flexon Console.
import { useCallback, useEffect, useState } from "react";
import { MatchCard, type Detail, type GroupT, type M, type StageT } from "@/components/tournament";

export type ApiFn = <T = any>(path: string, body?: unknown, method?: string) => Promise<T>;
type Player = { id: string; code: string; full_name: string; gender: string; rating: number; phone_verified_at?: string | null };

const Modal = ({ title, close, children, wide }: { title: string; close: () => void; children: React.ReactNode; wide?: boolean }) => (
  <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/50 sm:items-center" onClick={(e) => e.target === e.currentTarget && close()}>
    <div role="dialog" aria-modal="true" className={`max-h-[92dvh] w-full ${wide ? "max-w-2xl" : "max-w-lg"} space-y-3 overflow-y-auto bg-white p-5 dark:bg-[#17191a]`}>
      <div className="flex items-center justify-between border-b border-line pb-2 dark:border-line-dark">
        <b className="text-base">{title}</b>
        <button type="button" onClick={close} aria-label="Close" className="px-2 py-0.5 text-lg">✕</button>
      </div>
      {children}
    </div>
  </div>
);

/** Full Match Score Sheet + Complete Admin Manual Override (entries, players, schedule, rules, bracket links, delete). */
export function MatchOverrideSheet({
  m, d, api, close, run,
}: {
  m: M;
  d: Detail & { entries: any[]; teams: any[]; players: Player[] };
  api: ApiFn;
  close: () => void;
  run: (f: () => Promise<unknown>, msg: string) => void;
}) {
  const need = Math.ceil(m.best_of / 2);
  const [g, setG] = useState<[string, string][]>(Array.from({ length: Math.max(m.best_of, m.games?.length ?? 0) }, (_, i) => [String(m.games?.[i]?.[0] ?? ""), String(m.games?.[i]?.[1] ?? "")]));
  const tie = m.tie_id ? d.ties.find((t) => t.id === m.tie_id) : null;
  const squad = (teamId?: string) => (d.teams.find((t: any) => t.id === teamId)?.team_players ?? []).map((x: any) => d.players.find((p) => p.id === x.player_id)).filter(Boolean) as Player[];
  const [sa, setSa] = useState<string[]>(m.side_a);
  const [sb, setSb] = useState<string[]>(m.side_b);
  const [showOverride, setShowOverride] = useState(false);

  const catEntries = d.entries.filter((e: any) => e.category_id === (d.stages.find((s) => s.id === m.stage_id)?.category_id ?? ""));
  const catGroups = (d.groups ?? []).filter((gr) => gr.stage_id === m.stage_id);
  const stageMatches = d.matches.filter((x) => x.stage_id === m.stage_id && x.id !== m.id);

  const istLocal = (iso?: string | null) => {
    if (!iso) return { date: d.tournament.start_date, time: "" };
    const dt = new Date(iso);
    const date = dt.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const hhmm = dt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
    return { date, time: hhmm };
  };
  const initAt = istLocal(m.scheduled_at);

  const [ov, setOv] = useState({
    entryA: m.entry_a ?? "",
    entryB: m.entry_b ?? "",
    syncSides: true,
    stage: m.stage,
    event: m.event ?? "",
    bracket: m.bracket ?? "",
    roundNo: m.round_no ?? 1,
    position: m.position ?? 1,
    groupId: m.group_id ?? "",
    court: m.court_no ? String(m.court_no) : "",
    date: initAt.date,
    time: initAt.time,
    referee: m.referee_name ?? "",
    scoring: m.scoring as "sideout" | "rally",
    pointsTo: m.points_to,
    bestOf: m.best_of,
    winBy: m.win_by ?? 2,
    cap: m.cap ? String(m.cap) : "",
    freezeAt: m.freeze_at ? String(m.freeze_at) : "",
    status: m.status,
    winner: m.winner === null ? "" : String(m.winner),
    nextMatch: m.next_match ?? "",
    nextSlot: m.next_slot === null || m.next_slot === undefined ? "0" : String(m.next_slot),
    loserNextMatch: m.loser_next_match ?? "",
    loserNextSlot: m.loser_next_slot === null || m.loser_next_slot === undefined ? "0" : String(m.loser_next_slot),
  });

  const n = m.event === "DreamBreaker" || /singles/i.test(m.event ?? "") || m.doubles === false ? 1 : 2;
  const finished = m.status === "done" || m.status === "walkover";
  const games = g.map(([a, b]) => [Number(a), Number(b)] as [number, number]).filter(([a, b]) => a || b);

  const saveOverride = () => {
    const atIso = ov.date && ov.time ? new Date(`${ov.date}T${ov.time}:00+05:30`).toISOString() : null;
    return api(`console/matches/${m.code}`, {
      entryA: ov.entryA || null,
      entryB: ov.entryB || null,
      syncSidesFromEntries: ov.syncSides && !tie,
      sideA: sa,
      sideB: sb,
      stage: ov.stage,
      event: ov.event || null,
      bracket: ov.bracket || null,
      roundNo: Number(ov.roundNo) || 1,
      position: Number(ov.position) || 1,
      groupId: ov.groupId || null,
      court: ov.court ? Number(ov.court) : null,
      at: atIso,
      referee: ov.referee || null,
      scoring: ov.scoring,
      pointsTo: Number(ov.pointsTo) || 11,
      bestOf: Number(ov.bestOf) || 1,
      winBy: Number(ov.winBy) || 2,
      cap: ov.cap ? Number(ov.cap) : null,
      freezeAt: ov.freezeAt ? Number(ov.freezeAt) : null,
      status: ov.status,
      winner: ov.winner === "" ? null : (Number(ov.winner) as 0 | 1),
      ...(games.length && { games }),
      nextMatch: ov.nextMatch || null,
      nextSlot: ov.nextMatch ? (Number(ov.nextSlot) as 0 | 1) : null,
      loserNextMatch: ov.loserNextMatch || null,
      loserNextSlot: ov.loserNextMatch ? (Number(ov.loserNextSlot) as 0 | 1) : null,
      force: true,
    }, "PATCH");
  };

  return (
    <Modal title={`${m.event ?? m.stage} (${m.code})`} close={close} wide={showOverride}>
      <MatchCard m={m} compact />
      <p className="muted text-sm">
        {m.scoring === "rally" ? "Rally" : "Side-out"} to {m.points_to}, best of {m.best_of}
        {m.freeze_at ? ` · Freeze at ${m.freeze_at}` : m.cap ? ` · Cap ${m.cap}` : ""} · Status: <b>{m.status}</b>
      </p>

      {tie && (
        <div className="grid grid-cols-2 gap-2 border border-line p-3 text-sm dark:border-line-dark">
          <b className="col-span-2 text-xs uppercase tracking-wide">Team Tie Players (pick {n} per side)</b>
          {[["A", tie.team_a, sa, setSa, tie.nameA], ["B", tie.team_b, sb, setSb, tie.nameB]].map(([label, team, val, set, tName]: any) => (
            <label key={label} className="block">
              <span className="font-semibold">{tName}</span>
              <select multiple size={4} className="inp mt-1 h-auto" value={val} onChange={(e) => set([...e.target.selectedOptions].map((o) => o.value).slice(0, n))}>
                {squad(team).map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.gender})</option>)}
              </select>
            </label>
          ))}
          <button className="btn-sec col-span-2" onClick={() => run(() => api(`console/matches/${m.code}`, { sideA: sa, sideB: sb, force: true }, "PATCH"), "Players updated")}>
            Save tie players
          </button>
        </div>
      )}

      {!finished && (
        <div className="space-y-3 border border-line p-3 dark:border-line-dark">
          <div className="space-y-2">
            {g.map((x, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-16 text-sm">Game {i + 1}</span>
                <input aria-label={`Game ${i + 1} side A`} inputMode="numeric" className="inp w-20 text-center" value={x[0]} onChange={(e) => setG(g.map((y, k) => (k === i ? [e.target.value, y[1]] : y)))} />
                <span>–</span>
                <input aria-label={`Game ${i + 1} side B`} inputMode="numeric" className="inp w-20 text-center" value={x[1]} onChange={(e) => setG(g.map((y, k) => (k === i ? [y[0], e.target.value] : y)))} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => run(async () => { await api(`matches/${m.code}/action`, { action: "lock", games }); close(); }, "Result confirmed")}>Confirm result</button>
            {m.status === "upcoming" && <button className="btn-sec" onClick={() => run(() => api(`matches/${m.code}/action`, { action: "start" }), "Scoring open for referee")}>Start (referee scores)</button>}
            {[0, 1].map((w) => <button key={w} className="btn-sec" onClick={() => run(async () => { await api(`matches/${m.code}/action`, { action: "walkover", winner: w }); close(); }, "Walkover recorded")}>Walkover to {w ? "B" : "A"}</button>)}
          </div>
          <p className="muted text-xs">Need {need} game{need > 1 ? "s" : ""}. Win by {m.win_by ?? 2}.</p>
        </div>
      )}

      {finished && (
        <button className="btn-sec" onClick={() => run(async () => { await api(`matches/${m.code}/action`, { action: "reopen" }); close(); }, "Match reopened (logged)")}>
          Correct result (reopen)
        </button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <a className="text-sm underline" href={`/scoreboard/${m.code}`} target="_blank">Open TV scoreboard ↗</a>
        <button type="button" className="btn-sec text-xs" onClick={() => setShowOverride((v) => !v)}>
          {showOverride ? "Hide admin overrides" : "Admin manual override ▾"}
        </button>
      </div>

      {showOverride && (
        <div className="space-y-3 border border-court/40 bg-surface/50 p-3 text-xs dark:bg-surface-dark/50">
          <b className="block uppercase tracking-wide text-court">Full Manual Override (outside auto-builder)</b>
          <div className="grid gap-2 sm:grid-cols-2">
            <label>Side A Entry
              <select className="inp mt-1" value={ov.entryA} onChange={(e) => setOv({ ...ov, entryA: e.target.value })}>
                <option value="">TBC / None</option>
                {catEntries.map((e: any) => <option key={e.id} value={e.id}>{e.display_name}{e.seed ? ` (#${e.seed})` : ""}</option>)}
              </select>
            </label>
            <label>Side B Entry
              <select className="inp mt-1" value={ov.entryB} onChange={(e) => setOv({ ...ov, entryB: e.target.value })}>
                <option value="">TBC / None</option>
                {catEntries.map((e: any) => <option key={e.id} value={e.id}>{e.display_name}{e.seed ? ` (#${e.seed})` : ""}</option>)}
              </select>
            </label>
            {!tie && (
              <label className="flex items-center gap-2 sm:col-span-2">
                <input type="checkbox" checked={ov.syncSides} onChange={(e) => setOv({ ...ov, syncSides: e.target.checked })} />
                Sync player IDs automatically from selected entries
              </label>
            )}
            <label>Match label<input className="inp mt-1" value={ov.stage} onChange={(e) => setOv({ ...ov, stage: e.target.value })} /></label>
            <label>Event name (optional)<input className="inp mt-1" value={ov.event} onChange={(e) => setOv({ ...ov, event: e.target.value })} /></label>
            <label>Bracket code<input className="inp mt-1" value={ov.bracket} onChange={(e) => setOv({ ...ov, bracket: e.target.value })} placeholder="W, L, GF, P, B, C..." /></label>
            <label>Pool / Group
              <select className="inp mt-1" value={ov.groupId} onChange={(e) => setOv({ ...ov, groupId: e.target.value })}>
                <option value="">None</option>
                {catGroups.map((gr) => <option key={gr.id} value={gr.id}>{gr.name}</option>)}
              </select>
            </label>
            <label>Round #<input type="number" min={1} className="inp mt-1" value={ov.roundNo} onChange={(e) => setOv({ ...ov, roundNo: +e.target.value })} /></label>
            <label>Position #<input type="number" min={1} className="inp mt-1" value={ov.position} onChange={(e) => setOv({ ...ov, position: +e.target.value })} /></label>
            <label>Court #<input type="number" min={1} max={64} className="inp mt-1" value={ov.court} onChange={(e) => setOv({ ...ov, court: e.target.value })} /></label>
            <label>Referee<input className="inp mt-1" value={ov.referee} onChange={(e) => setOv({ ...ov, referee: e.target.value })} /></label>
            <label>Date<input type="date" className="inp mt-1" value={ov.date} onChange={(e) => setOv({ ...ov, date: e.target.value })} /></label>
            <label>Time (IST)<input type="time" className="inp mt-1" value={ov.time} onChange={(e) => setOv({ ...ov, time: e.target.value })} /></label>
            <label>Scoring
              <select className="inp mt-1" value={ov.scoring} onChange={(e) => setOv({ ...ov, scoring: e.target.value as "sideout" | "rally" })}>
                <option value="sideout">Side-out</option><option value="rally">Rally</option>
              </select>
            </label>
            <label>Points to<input type="number" min={1} max={99} className="inp mt-1" value={ov.pointsTo} onChange={(e) => setOv({ ...ov, pointsTo: +e.target.value })} /></label>
            <label>Best of<input type="number" min={1} max={9} className="inp mt-1" value={ov.bestOf} onChange={(e) => setOv({ ...ov, bestOf: +e.target.value })} /></label>
            <label>Win by<input type="number" min={1} max={5} className="inp mt-1" value={ov.winBy} onChange={(e) => setOv({ ...ov, winBy: +e.target.value })} /></label>
            <label>Cap (optional)<input type="number" min={1} max={99} className="inp mt-1" value={ov.cap} onChange={(e) => setOv({ ...ov, cap: e.target.value })} /></label>
            <label>Freeze at (optional)<input type="number" min={1} max={99} className="inp mt-1" value={ov.freezeAt} onChange={(e) => setOv({ ...ov, freezeAt: e.target.value })} /></label>
            <label>Status override
              <select className="inp mt-1" value={ov.status} onChange={(e) => setOv({ ...ov, status: e.target.value })}>
                {["upcoming", "live", "done", "walkover", "cancelled"].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>Winner override
              <select className="inp mt-1" value={ov.winner} onChange={(e) => setOv({ ...ov, winner: e.target.value })}>
                <option value="">None</option><option value="0">Side A</option><option value="1">Side B</option>
              </select>
            </label>
            <label>Winner advances to
              <select className="inp mt-1" value={ov.nextMatch} onChange={(e) => setOv({ ...ov, nextMatch: e.target.value })}>
                <option value="">None</option>
                {stageMatches.map((x) => <option key={x.id} value={x.id}>{x.stage} ({x.code})</option>)}
              </select>
            </label>
            <label>Winner slot
              <select className="inp mt-1" value={ov.nextSlot} onChange={(e) => setOv({ ...ov, nextSlot: e.target.value })}>
                <option value="0">Side A (top)</option><option value="1">Side B (bottom)</option>
              </select>
            </label>
            <label>Loser drops to
              <select className="inp mt-1" value={ov.loserNextMatch} onChange={(e) => setOv({ ...ov, loserNextMatch: e.target.value })}>
                <option value="">None</option>
                {stageMatches.map((x) => <option key={x.id} value={x.id}>{x.stage} ({x.code})</option>)}
              </select>
            </label>
            <label>Loser slot
              <select className="inp mt-1" value={ov.loserNextSlot} onChange={(e) => setOv({ ...ov, loserNextSlot: e.target.value })}>
                <option value="0">Side A (top)</option><option value="1">Side B (bottom)</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <button type="button" className="btn-sec text-live" onClick={() => confirm(`Delete match ${m.code}?`) && run(async () => { await api(`console/matches/${m.code}?force=1`, undefined, "DELETE"); close(); }, "Match deleted")}>
              Delete match
            </button>
            <button type="button" className="btn" onClick={() => run(async () => { await saveOverride(); close(); }, "Manual override saved")}>
              Save manual overrides
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Create a custom match manually inside any stage. */
export function CreateMatchModal({
  stage, d, api, close, run,
}: {
  stage: StageT; d: Detail & { entries: any[]; players: Player[] }; api: ApiFn; close: () => void; run: (f: () => Promise<unknown>, m: string) => void;
}) {
  const catEntries = d.entries.filter((e: any) => e.category_id === stage.category_id && e.status === "confirmed");
  const groups = (d.groups ?? []).filter((g) => g.stage_id === stage.id);
  const [f, setF] = useState({
    label: `${stage.name} match`,
    bracket: stage.kind === "round_robin" ? "P" : "W",
    roundNo: 1,
    position: 1,
    groupId: groups[0]?.id ?? "",
    entryA: "",
    entryB: "",
    court: "",
    scoring: (stage.scoring?.type ?? "sideout") as "sideout" | "rally",
    pointsTo: stage.scoring?.to ?? 11,
    bestOf: stage.scoring?.bo ?? 1,
  });
  return (
    <Modal title={`Add custom match · ${stage.name}`} close={close}>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <label className="sm:col-span-2">Match label<input className="inp mt-1" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
        <label>Side A Entry
          <select className="inp mt-1" value={f.entryA} onChange={(e) => setF({ ...f, entryA: e.target.value })}>
            <option value="">TBC</option>
            {catEntries.map((e: any) => <option key={e.id} value={e.id}>{e.display_name}</option>)}
          </select>
        </label>
        <label>Side B Entry
          <select className="inp mt-1" value={f.entryB} onChange={(e) => setF({ ...f, entryB: e.target.value })}>
            <option value="">TBC</option>
            {catEntries.map((e: any) => <option key={e.id} value={e.id}>{e.display_name}</option>)}
          </select>
        </label>
        <label>Pool / Group
          <select className="inp mt-1" value={f.groupId} onChange={(e) => setF({ ...f, groupId: e.target.value })}>
            <option value="">None</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <label>Bracket code<input className="inp mt-1" value={f.bracket} onChange={(e) => setF({ ...f, bracket: e.target.value })} /></label>
        <label>Round #<input type="number" min={1} className="inp mt-1" value={f.roundNo} onChange={(e) => setF({ ...f, roundNo: +e.target.value })} /></label>
        <label>Court #<input type="number" min={1} max={64} className="inp mt-1" value={f.court} onChange={(e) => setF({ ...f, court: e.target.value })} /></label>
        <label>Scoring
          <select className="inp mt-1" value={f.scoring} onChange={(e) => setF({ ...f, scoring: e.target.value as "sideout" | "rally" })}>
            <option value="sideout">Side-out</option><option value="rally">Rally</option>
          </select>
        </label>
        <label>Points to / Best of
          <div className="mt-1 flex gap-2">
            <input type="number" min={1} max={99} className="inp" value={f.pointsTo} onChange={(e) => setF({ ...f, pointsTo: +e.target.value })} />
            <input type="number" min={1} max={9} className="inp" value={f.bestOf} onChange={(e) => setF({ ...f, bestOf: +e.target.value })} />
          </div>
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-sec" onClick={close}>Cancel</button>
        <button className="btn" onClick={() => run(async () => {
          await api("console/matches", {
            stage: stage.id, label: f.label, bracket: f.bracket || null, roundNo: f.roundNo, position: f.position,
            groupId: f.groupId || null, entryA: f.entryA || null, entryB: f.entryB || null,
            court: f.court ? Number(f.court) : null, scoring: f.scoring, pointsTo: f.pointsTo, bestOf: f.bestOf,
          });
          close();
        }, "Custom match created")}>Create match</button>
      </div>
    </Modal>
  );
}

/** Manual Group / Pool Editor for a stage (create pools, move entries, rename, rebuild round-robin fixtures). */
export function GroupEditorModal({
  stage, d, api, close, run,
}: {
  stage: StageT; d: Detail & { entries: any[] }; api: ApiFn; close: () => void; run: (f: () => Promise<unknown>, m: string) => void;
}) {
  const catEntries = d.entries.filter((e: any) => e.category_id === stage.category_id && e.status === "confirmed");
  const groups = (d.groups ?? []).filter((g) => g.stage_id === stage.id).sort((a, b) => a.sort - b.sort);
  const [newName, setNewName] = useState(`Pool ${String.fromCharCode(65 + groups.length)}`);
  const [drafts, setDrafts] = useState<Record<string, { name: string; members: string[] }>>(() =>
    Object.fromEntries(groups.map((g) => [g.id, { name: g.name, members: g.members }])),
  );

  return (
    <Modal title={`Manage pools & groupings · ${stage.name}`} close={close} wide>
      <div className="flex items-end gap-2 text-sm">
        <label className="flex-1">New pool name<input className="inp mt-1" value={newName} onChange={(e) => setNewName(e.target.value)} /></label>
        <button className="btn" disabled={!newName.trim()} onClick={() => run(async () => { await api("console/groups", { stage: stage.id, name: newName }); close(); }, "Pool created")}>+ Add pool</button>
      </div>
      <div className="space-y-3">
        {groups.map((g: GroupT) => {
          const cur = drafts[g.id] ?? { name: g.name, members: g.members };
          return (
            <div key={g.id} className="space-y-2 border border-line p-3 text-sm dark:border-line-dark">
              <div className="flex items-center gap-2">
                <input className="inp flex-1 font-bold" value={cur.name} onChange={(e) => setDrafts({ ...drafts, [g.id]: { ...cur, name: e.target.value } })} />
                <button className="btn-sec text-xs" onClick={() => run(() => api("console/groups", { id: g.id, name: cur.name, members: cur.members, rebuildMatches: false }, "PATCH"), "Group saved")}>Save members</button>
                <button className="btn text-xs" onClick={() => run(() => api("console/groups", { id: g.id, name: cur.name, members: cur.members, rebuildMatches: true }, "PATCH"), "Group saved & fixtures rebuilt")}>Save & rebuild fixtures</button>
                <button className="text-xs text-live underline" onClick={() => confirm(`Delete ${g.name}?`) && run(async () => { await api("console/groups", { id: g.id, force: true }, "DELETE"); close(); }, "Group deleted")}>Delete</button>
              </div>
              <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto text-xs">
                {catEntries.map((e: any) => (
                  <label key={e.id} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={cur.members.includes(e.id)}
                      onChange={(ev) => {
                        const next = ev.target.checked ? [...cur.members, e.id] : cur.members.filter((x) => x !== e.id);
                        setDrafts({ ...drafts, [g.id]: { ...cur, members: next } });
                      }}
                    />
                    <span className="truncate">{e.display_name}</span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
        {!groups.length && <p className="muted text-sm">No pools yet. Create one above or click Make the draw.</p>}
      </div>
    </Modal>
  );
}

/** Manual Stage Editor (rename, change kind/seq/status/config/scoring, reorder ladder, delete). */
export function StageOverrideModal({
  stage, d, api, close, run,
}: {
  stage: StageT; d: Detail & { entries: any[] }; api: ApiFn; close: () => void; run: (f: () => Promise<unknown>, m: string) => void;
}) {
  const [f, setF] = useState({
    name: stage.name,
    kind: stage.kind,
    seq: stage.seq,
    status: stage.status,
    configJson: JSON.stringify(stage.config ?? {}, null, 2),
    scoringJson: JSON.stringify(stage.scoring ?? {}, null, 2),
    stateJson: JSON.stringify(stage.state ?? {}, null, 2),
  });
  const [err, setErr] = useState("");
  const STAGES = ["round_robin", "single_elim", "double_elim", "compass", "consolation", "swiss", "king_court", "shootout", "rotating", "americano", "mexicano", "ladder", "team_ties"];

  return (
    <Modal title={`Edit stage · ${stage.name}`} close={close} wide>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <label>Stage name<input className="inp mt-1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Stage kind
          <select className="inp mt-1" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            {STAGES.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <label>Sequence #<input type="number" min={1} className="inp mt-1" value={f.seq} onChange={(e) => setF({ ...f, seq: +e.target.value })} /></label>
        <label>Status
          <select className="inp mt-1" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            {["pending", "active", "done"].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="sm:col-span-2">Config (JSON)<textarea rows={3} className="inp mt-1 font-mono text-xs" value={f.configJson} onChange={(e) => setF({ ...f, configJson: e.target.value })} /></label>
        <label className="sm:col-span-2">Scoring rules (JSON)<textarea rows={2} className="inp mt-1 font-mono text-xs" value={f.scoringJson} onChange={(e) => setF({ ...f, scoringJson: e.target.value })} /></label>
        <label className="sm:col-span-2">Runtime state (JSON — e.g. ladder order / round)<textarea rows={3} className="inp mt-1 font-mono text-xs" value={f.stateJson} onChange={(e) => setF({ ...f, stateJson: e.target.value })} /></label>
      </div>
      {err && <p className="text-xs text-live">{err}</p>}
      <div className="flex justify-between gap-2">
        <button className="btn-sec text-live" onClick={() => confirm(`Delete stage "${stage.name}" and all its matches?`) && run(async () => { await api(`console/stages/${stage.id}?force=1`, undefined, "DELETE"); close(); }, "Stage deleted")}>
          Delete stage
        </button>
        <div className="flex gap-2">
          <button className="btn-sec" onClick={close}>Cancel</button>
          <button className="btn" onClick={() => {
            setErr("");
            try {
              const config = JSON.parse(f.configJson);
              const scoring = JSON.parse(f.scoringJson);
              const state = JSON.parse(f.stateJson);
              run(async () => { await api(`console/stages/${stage.id}`, { name: f.name, kind: f.kind, seq: f.seq, status: f.status, config, scoring, state }, "PATCH"); close(); }, "Stage updated");
            } catch (e) { setErr((e as Error).message); }
          }}>Save stage</button>
        </div>
      </div>
    </Modal>
  );
}

/** Manual Team Tie Create / Override Modal. */
export function TieModal({
  stage, tie, d, api, close, run,
}: {
  stage: StageT; tie?: Detail["ties"][number] | null; d: Detail & { teams: any[] }; api: ApiFn; close: () => void; run: (f: () => Promise<unknown>, m: string) => void;
}) {
  const groups = (d.groups ?? []).filter((g) => g.stage_id === stage.id);
  const [f, setF] = useState({
    teamA: tie?.team_a ?? d.teams[0]?.id ?? "",
    teamB: tie?.team_b ?? d.teams[1]?.id ?? "",
    round: tie?.round ?? "Custom tie",
    groupId: tie?.group_id ?? "",
    winnerTeam: tie?.winner_team ?? "",
    court: tie?.court_no ? String(tie.court_no) : "",
    eventsCsv: ((stage.config?.events as string[] | undefined) ?? ["Women's doubles", "Men's doubles", "Mixed doubles 1", "Mixed doubles 2"]).join(", "),
  });
  return (
    <Modal title={tie ? `Edit tie · ${tie.nameA} vs ${tie.nameB}` : `Add custom tie · ${stage.name}`} close={close}>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <label>Team A
          <select className="inp mt-1" value={f.teamA} onChange={(e) => setF({ ...f, teamA: e.target.value })}>
            {d.teams.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>Team B
          <select className="inp mt-1" value={f.teamB} onChange={(e) => setF({ ...f, teamB: e.target.value })}>
            {d.teams.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>Round / Tie label<input className="inp mt-1" value={f.round} onChange={(e) => setF({ ...f, round: e.target.value })} /></label>
        <label>Pool / Group
          <select className="inp mt-1" value={f.groupId} onChange={(e) => setF({ ...f, groupId: e.target.value })}>
            <option value="">None</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <label>Court #<input type="number" min={1} max={64} className="inp mt-1" value={f.court} onChange={(e) => setF({ ...f, court: e.target.value })} /></label>
        {tie ? (
          <label>Winner team override
            <select className="inp mt-1" value={f.winnerTeam} onChange={(e) => setF({ ...f, winnerTeam: e.target.value })}>
              <option value="">Undecided</option>
              <option value={f.teamA}>{d.teams.find((t: any) => t.id === f.teamA)?.name}</option>
              <option value={f.teamB}>{d.teams.find((t: any) => t.id === f.teamB)?.name}</option>
            </select>
          </label>
        ) : (
          <label className="sm:col-span-2">Tie events (comma-separated)<input className="inp mt-1" value={f.eventsCsv} onChange={(e) => setF({ ...f, eventsCsv: e.target.value })} /></label>
        )}
      </div>
      <div className="flex justify-between gap-2 pt-2">
        {tie ? (
          <button className="btn-sec text-live" onClick={() => confirm("Delete this tie and its matches?") && run(async () => { await api("console/ties", { id: tie.id, force: true }, "DELETE"); close(); }, "Tie deleted")}>Delete tie</button>
        ) : <span />}
        <div className="flex gap-2">
          <button className="btn-sec" onClick={close}>Cancel</button>
          <button className="btn" onClick={() => run(async () => {
            if (tie) {
              await api("console/ties", { id: tie.id, teamA: f.teamA, teamB: f.teamB, round: f.round, groupId: f.groupId || null, winnerTeam: f.winnerTeam || null, court: f.court ? Number(f.court) : null }, "PATCH");
            } else {
              const events = f.eventsCsv.split(",").map((x) => x.trim()).filter(Boolean);
              await api("console/ties", { stage: stage.id, teamA: f.teamA, teamB: f.teamB, round: f.round, groupId: f.groupId || null, court: f.court ? Number(f.court) : null, events });
            }
            close();
          }, tie ? "Tie updated" : "Custom tie created")}>Save</button>
        </div>
      </div>
    </Modal>
  );
}

/** WhatsApp Cloud API & OTP Diagnostics Panel (Console -> #whatsapp). */
export function WhatsAppPanel({ api, say }: { api: ApiFn; say: (m: string) => void }) {
  const [data, setData] = useState<{ status: any; meta: any; otps: any[] } | null>(null);
  const [form, setForm] = useState({ token: "", phoneNumberId: "", wabaId: "", template: "flexon_login_code", lang: "en", mode: "template" as "template" | "text", appSecret: "", verifyToken: "" });
  const [testPhone, setTestPhone] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (checkMeta = false) => {
    try {
      const r = await api(`admin/whatsapp${checkMeta ? "?check=meta" : ""}`);
      setData(r);
      setForm((prev) => ({
        ...prev,
        phoneNumberId: r.status.phoneNumberId || "",
        wabaId: r.status.wabaId || "",
        template: r.status.template || "flexon_login_code",
        lang: r.status.lang || "en",
        mode: r.status.mode || "template",
        verifyToken: r.status.verifyToken || "",
      }));
    } catch (e) { say((e as Error).message); }
  }, [api, say]);

  useEffect(() => { load(false); }, [load]);

  const st = data?.status;
  const origin = typeof window !== "undefined" ? window.location.origin : "https://flexonventures.vercel.app";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">WhatsApp Cloud API & OTP</h1>
          <p className="muted text-sm">Player registration & mobile verification via Meta WhatsApp Cloud API.</p>
        </div>
        <button className="btn-sec" disabled={busy} onClick={() => { setBusy(true); load(true).finally(() => setBusy(false)); }}>
          Check Meta API status
        </button>
      </div>

      {st && (
        <section className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div>
            <span className="muted block text-xs">Delivery status</span>
            <b className={st.configured ? "text-pitch" : "text-live"}>{st.configured ? "Ready (Configured)" : "Not configured"}</b>
            <span className="muted block text-xs">Source: {st.source}</span>
          </div>
          <div>
            <span className="muted block text-xs">Access Token</span>
            <b>{st.hasToken ? st.tokenPreview : "Missing"}</b>
          </div>
          <div>
            <span className="muted block text-xs">Phone Number ID</span>
            <b>{st.phoneNumberId || "Missing"}</b>
          </div>
          <div>
            <span className="muted block text-xs">Webhook Callback URL</span>
            <code className="block truncate text-xs">{origin}/api/webhooks/whatsapp</code>
          </div>
        </section>
      )}

      {data?.meta && (
        <section className="card space-y-2 text-xs">
          <b>Live Meta Graph API Check</b>
          <pre className="overflow-x-auto bg-surface p-2 dark:bg-surface-dark">{JSON.stringify(data.meta, null, 2)}</pre>
        </section>
      )}

      <form
        className="card space-y-3 text-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const payload: Record<string, string> = {
              phoneNumberId: form.phoneNumberId,
              wabaId: form.wabaId,
              template: form.template,
              lang: form.lang,
              mode: form.mode,
              verifyToken: form.verifyToken,
            };
            if (form.token.trim()) payload.token = form.token.trim();
            if (form.appSecret.trim()) payload.appSecret = form.appSecret.trim();
            await api("admin/whatsapp", payload, "PUT");
            setForm((p) => ({ ...p, token: "", appSecret: "" }));
            say("WhatsApp Cloud API credentials saved");
            await load(true);
          } catch (x) { say((x as Error).message); }
          setBusy(false);
        }}
      >
        <h2 className="font-bold">Meta App Credentials</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="sm:col-span-2">Permanent Access Token (System User Token)
            <input type="password" className="inp mt-1" placeholder={st?.hasToken ? `Saved (${st.tokenPreview}) — leave blank to keep` : "EAAG..."} value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} />
          </label>
          <label>Phone Number ID
            <input className="inp mt-1" placeholder="e.g. 123456789012345" value={form.phoneNumberId} onChange={(e) => setForm({ ...form, phoneNumberId: e.target.value })} />
          </label>
          <label>WhatsApp Business Account ID (WABA ID)
            <input className="inp mt-1" placeholder="e.g. 987654321098765" value={form.wabaId} onChange={(e) => setForm({ ...form, wabaId: e.target.value })} />
          </label>
          <label>OTP Template Name
            <input className="inp mt-1" value={form.template} onChange={(e) => setForm({ ...form, template: e.target.value })} />
          </label>
          <label>Template Language
            <input className="inp mt-1" value={form.lang} onChange={(e) => setForm({ ...form, lang: e.target.value })} />
          </label>
          <label>OTP Delivery Mode
            <select className="inp mt-1" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as "template" | "text" })}>
              <option value="template">Authentication template (production)</option>
              <option value="text">Plain text fallback (sandbox / 24h window)</option>
            </select>
          </label>
          <label>Webhook Verify Token
            <input className="inp mt-1" value={form.verifyToken} onChange={(e) => setForm({ ...form, verifyToken: e.target.value })} />
          </label>
          <label className="sm:col-span-2">Meta App Secret (for delivery webhook signature verification)
            <input type="password" className="inp mt-1" placeholder={st?.hasAppSecret ? "Saved — leave blank to keep" : "Meta App -> Settings -> Basic -> App Secret"} value={form.appSecret} onChange={(e) => setForm({ ...form, appSecret: e.target.value })} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          <button className="btn" disabled={busy}>Save WhatsApp settings</button>
          <button type="button" className="btn-sec" disabled={busy} onClick={async () => {
            setBusy(true);
            try { const r = await api("admin/whatsapp", { action: "create-template" }); say(`Template submitted (${r.status ?? "ok"})`); await load(true); }
            catch (x) { say((x as Error).message); }
            setBusy(false);
          }}>Create Authentication template in Meta</button>
        </div>
      </form>

      <div className="card flex flex-wrap items-end gap-2 text-sm">
        <label className="flex-1">Send a real test OTP (+91 10-digit mobile)
          <input className="inp mt-1" placeholder="9830012345" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} />
        </label>
        <button className="btn" disabled={busy || !testPhone} onClick={async () => {
          setBusy(true);
          try { await api("admin/whatsapp", { action: "send-test", phone: testPhone }); say("Test WhatsApp OTP sent"); await load(false); }
          catch (x) { say((x as Error).message); }
          setBusy(false);
        }}>Send test OTP</button>
      </div>

      <section className="card space-y-2">
        <h2 className="font-bold">Recent OTP & Delivery Logs ({data?.otps.length ?? 0})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="muted text-left"><th className="py-1">Time</th><th>Mobile</th><th>Purpose</th><th>Delivery</th><th>Verified</th><th>Error</th></tr></thead>
            <tbody>
              {(data?.otps ?? []).map((o) => (
                <tr key={o.id} className="border-t border-line dark:border-line-dark">
                  <td className="py-1.5">{new Date(o.created_at).toLocaleString("en-IN")}</td>
                  <td>{o.phone}</td>
                  <td>{o.purpose}</td>
                  <td><span className={`tag ${o.delivery_status === "failed" ? "bg-live text-white" : o.delivery_status === "delivered" || o.delivery_status === "read" ? "bg-pitch text-white" : "bg-surface dark:bg-surface-dark"}`}>{o.delivery_status}</span></td>
                  <td>{o.verified_at ? "✓ Verified" : o.attempts > 0 ? `${o.attempts} failed` : "Pending"}</td>
                  <td className="max-w-xs truncate text-live">{o.delivery_error || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data?.otps.length && <p className="muted text-xs">No WhatsApp OTPs issued yet.</p>}
        </div>
      </section>
    </div>
  );
}
