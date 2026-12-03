"use client";
// Console: matchday operations and the review queue, ported from the organiser app
// (admin-frontend/src/features/organiser: Today, Board, Match control, Setup > Courts, Entries review).
// Everything runs on the existing API: /api/matches/:code/action, /api/courts, /api/entries/:id, /api/refunds/:id.
import { useEffect, useMemo, useState } from "react";
import type { ApiFn } from "@/components/console-overrides";
import { games as gameText, useLive, type Detail, type M } from "@/components/tournament";

type Staff = Detail & { courts: { number: number; referee_name: string | null; stream_url: string | null; pin_set?: boolean }[] };
const isDone = (m: M) => m.status === "done" || m.status === "walkover";
const byTime = (a: M, b: M) => (a.scheduled_at ?? "~").localeCompare(b.scheduled_at ?? "~");
const rupees = (p: number) => "₹" + (p / 100).toLocaleString("en-IN");

// ------------------------------------------------------------------ matchday
export function MatchdayPanel({ api, say }: { api: ApiFn; say: (m: string) => void }) {
  const { data: list } = useLive<{ tournaments: any[] }>("/api/console/tournaments", 30000);
  const [code, setCode] = useState("");
  const running = useMemo(() => (list?.tournaments ?? []).filter((t) => t.status === "live" || t.status === "upcoming")
    .sort((a, b) => (a.status === "live" ? 0 : 1) - (b.status === "live" ? 0 : 1) || a.start_date.localeCompare(b.start_date)), [list]);
  useEffect(() => { if (!code && running[0]) setCode(running[0].code); }, [code, running]);

  if (!list) return <p className="muted">Loading…</p>;
  if (!running.length) return <div className="card"><h1>Matchday</h1><p className="muted">No live or upcoming tournaments. Set a tournament to Upcoming or Live to run it here.</p></div>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1">Matchday</h1>
        <select aria-label="Tournament" className="inp w-auto" value={code} onChange={(e) => setCode(e.target.value)}>
          {running.map((t) => <option key={t.code} value={t.code}>{t.name} ({t.status})</option>)}
        </select>
      </div>
      {code && <Board key={code} code={code} api={api} say={say} />}
    </div>
  );
}

function Board({ code, api, say }: { code: string; api: ApiFn; say: (m: string) => void }) {
  const [rev, setRev] = useState(0);
  const { data: d, error } = useLive<Staff>(`/api/console/tournaments/${code}?r=${rev}`, 5000);
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const run = async (f: () => Promise<unknown>, msg: string) => { try { await f(); say(msg); setRev((r) => r + 1); } catch (e) { say((e as Error).message); } };

  if (!d) return <p className="muted">{error || "Loading…"}</p>;
  const ms = d.matches.filter((m) => m.nameA !== "TBC" || m.nameB !== "TBC");
  const live = ms.filter((m) => m.status === "live");
  const waiting = ms.filter((m) => m.status === "upcoming").sort(byTime);
  const done = ms.filter(isDone).sort((a, b) => byTime(b, a));
  const courts = Math.max(d.tournament.courts || 0, ...ms.map((m) => m.court_no ?? 0));
  const match = sel ? d.matches.find((m) => m.id === sel) ?? null : null;
  const find = (m: M) => !q || `${m.code} ${m.nameA} ${m.nameB} ${m.stage} ${m.event ?? ""}`.toLowerCase().includes(q.toLowerCase());

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {[["Live", live.length], ["Waiting", waiting.length], ["Finished", done.length]].map(([l, n]) => (
          <div key={l} className="card text-center"><b className="block text-2xl">{n}</b><span className="muted text-sm">{l}</span></div>
        ))}
      </div>

      <section>
        <h2 className="mb-2">Courts</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: courts }, (_, i) => i + 1).map((n) => {
            const now = live.find((m) => m.court_no === n);
            const next = waiting.find((m) => m.court_no === n);
            const c = d.courts.find((x) => x.number === n);
            return (
              <div key={n} className={`card ${now ? "border-live" : ""}`}>
                <div className="flex justify-between"><b>Court {n}</b><span className="muted text-xs">{c?.referee_name || "No referee"}{c?.pin_set ? "" : " · no PIN"}</span></div>
                {now ? (
                  <button className="mt-2 block w-full text-left" onClick={() => setSel(now.id)}>
                    <span className="tag bg-live text-white">LIVE</span> <span className="muted text-xs">{now.stage}</span>
                    <div className="mt-1 text-sm">{now.nameA} <b>{now.live?.sc[0] ?? 0}</b></div>
                    <div className="text-sm">{now.nameB} <b>{now.live?.sc[1] ?? 0}</b></div>
                    {!!now.live?.games.length && <div className="muted text-xs">Games {gameText({ ...now, games: now.live.games })}</div>}
                  </button>
                ) : next ? (
                  <div className="mt-2 text-sm">
                    <span className="muted text-xs">Next · {next.time || "no time"}</span>
                    <div>{next.nameA} vs {next.nameB}</div>
                    <button className="btn mt-2 w-full" onClick={() => run(() => api(`matches/${next.code}/action`, { action: "start" }), `${next.code} started on Court ${n}`)}>Start</button>
                  </div>
                ) : <p className="muted mt-2 text-sm">Free</p>}
              </div>
            );
          })}
        </div>
      </section>

      {match && <MatchControl key={match.id} m={match} courts={courts} run={run} api={api} close={() => setSel(null)} />}

      <section className="card">
        <div className="mb-2 flex flex-wrap items-center gap-2"><h2 className="flex-1">Order of play</h2><input className="inp w-56" placeholder="Search match, player, event" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <MatchTable rows={[...live, ...waiting].filter(find)} onPick={setSel} empty="Nothing waiting." />
      </section>
      <section className="card">
        <h2 className="mb-2">Results</h2>
        <MatchTable rows={done.filter(find).slice(0, 40)} onPick={setSel} empty="No results yet." />
      </section>

      <CourtSetup code={code} d={d} run={run} api={api} />
    </div>
  );
}

function MatchTable({ rows, onPick, empty }: { rows: M[]; onPick: (id: string) => void; empty: string }) {
  if (!rows.length) return <p className="muted text-sm">{empty}</p>;
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="muted text-left text-xs"><th>Time</th><th>Court</th><th>Match</th><th>Event</th><th>Status</th></tr></thead>
      <tbody>{rows.map((m) => (
        <tr key={m.id} className="cursor-pointer border-t border-line hover:bg-surface dark:border-line-dark dark:hover:bg-surface-dark" onClick={() => onPick(m.id)}>
          <td className="py-1">{m.time || "—"}</td><td>{m.court_no ?? "—"}</td>
          <td>{m.nameA} <span className="muted">vs</span> {m.nameB}{isDone(m) && <span className="muted"> · {gameText(m)}</span>}</td>
          <td className="muted">{[m.event, m.stage].filter(Boolean).join(" · ")}</td>
          <td><span className={`tag ${m.status === "live" ? "bg-live text-white" : ""}`}>{m.status}</span></td>
        </tr>))}</tbody>
    </table></div>
  );
}

function MatchControl({ m, courts, run, api, close }: { m: M; courts: number; run: (f: () => Promise<unknown>, msg: string) => void; api: ApiFn; close: () => void }) {
  const [time, setTime] = useState(m.time || "");
  const [court, setCourt] = useState(m.court_no ?? 1);
  const need = Math.ceil((m.best_of || 1) / 2);
  const [score, setScore] = useState<string[]>(Array.from({ length: m.best_of || 1 }, (_, i) => (m.games[i] ?? []).join("-")));
  const act = (body: object, msg: string) => run(() => api(`matches/${m.code}/action`, body), msg);
  const parsed = score.map((s) => s.trim()).filter(Boolean).map((s) => s.split(/[-–:\s]+/).map(Number) as [number, number]);
  const scoreOk = parsed.length >= need && parsed.every((g) => g.length === 2 && g.every((x) => Number.isInteger(x) && x >= 0));

  return (
    <section className="card space-y-3 border-court" aria-label={`Match ${m.code}`}>
      <div className="flex items-start gap-2">
        <div className="flex-1"><span className="muted text-xs">{m.code} · {[m.event, m.stage].filter(Boolean).join(" · ")}</span>
          <h3 className="text-lg font-bold">{m.nameA} vs {m.nameB}</h3>
          <span className="muted text-sm">{m.status}{m.court_no ? ` · Court ${m.court_no}` : ""}{m.time ? ` · ${m.time}` : ""}{m.games.length ? ` · ${gameText(m)}` : ""}</span></div>
        <a className="btn-sec" href={`/scoreboard/${m.code}`} target="_blank" rel="noreferrer">Scoreboard</a>
        <button className="btn-sec" onClick={close} aria-label="Close">✕</button>
      </div>

      {m.status === "upcoming" && <button className="btn" onClick={() => act({ action: "start" }, `${m.code} started`)}>Start match</button>}

      {!isDone(m) && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">Time<input className="inp w-28" placeholder="3:00 PM" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <label className="text-sm">Court<select className="inp w-24" value={court} onChange={(e) => setCourt(+e.target.value)}>{Array.from({ length: Math.max(courts, 1) }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
          <button className="btn-sec" disabled={!/^\d{1,2}:\d{2} ?(AM|PM)$/i.test(time)} onClick={() => act({ action: "move", time, court }, `Moved to ${time}, Court ${court}. Followers alerted.`)}>Move</button>
        </div>
      )}

      {!isDone(m) && (
        <div className="space-y-2">
          <b className="text-sm">Result by hand</b>
          <div className="flex flex-wrap items-center gap-2">
            {score.map((s, i) => <input key={i} aria-label={`Game ${i + 1}`} className="inp w-20" placeholder={`G${i + 1} 11-7`} value={s} onChange={(e) => setScore(score.map((x, j) => (j === i ? e.target.value : x)))} />)}
            <button className="btn" disabled={!scoreOk} onClick={() => confirm(`Lock ${m.code} as ${parsed.map((g) => g.join("–")).join(", ")}?`) && act({ action: "lock", games: parsed }, "Result locked")}>Lock result</button>
          </div>
          <p className="muted text-xs">A live-scored match that has finished locks from the referee's rallies; the games here are used otherwise.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-sec" onClick={() => confirm(`Walkover to ${m.nameA}?`) && act({ action: "walkover", winner: 0 }, `Walkover to ${m.nameA}`)}>Walkover: {m.nameA}</button>
            <button className="btn-sec" onClick={() => confirm(`Walkover to ${m.nameB}?`) && act({ action: "walkover", winner: 1 }, `Walkover to ${m.nameB}`)}>Walkover: {m.nameB}</button>
          </div>
        </div>
      )}

      {isDone(m) && <button className="btn-sec" onClick={() => confirm(`Reopen ${m.code}? The result is cleared and logged.`) && act({ action: "reopen" }, `${m.code} reopened`)}>Correct result (reopen)</button>}
    </section>
  );
}

function CourtSetup({ code, d, run, api }: { code: string; d: Staff; run: (f: () => Promise<unknown>, msg: string) => void; api: ApiFn }) {
  const n = Math.max(d.tournament.courts || 0, d.courts.length);
  return (
    <details className="card">
      <summary className="cursor-pointer font-bold">Courts, referees, PINs and streams</summary>
      <p className="muted my-2 text-sm">Referees sign in at the matchday link with the court number and its 4-digit PIN. PINs are stored hashed and never shown again.</p>
      <div className="space-y-2">
        {Array.from({ length: n }, (_, i) => i + 1).map((no) => {
          const c = d.courts.find((x) => x.number === no);
          return <CourtRow key={no} no={no} c={c} save={(b) => run(() => api("courts", { tournament: code, court: no, ...b }, "PATCH"), `Court ${no} saved`)} />;
        })}
      </div>
    </details>
  );
}

function CourtRow({ no, c, save }: { no: number; c?: Staff["courts"][number]; save: (b: { referee: string; stream: string; pin?: string }) => void }) {
  const [ref, setRef] = useState(c?.referee_name ?? ""), [stream, setStream] = useState(c?.stream_url ?? ""), [pin, setPin] = useState("");
  return (
    <form className="flex flex-wrap items-end gap-2 border-t border-line pt-2 dark:border-line-dark" onSubmit={(e) => { e.preventDefault(); save({ referee: ref, stream, ...(pin && { pin }) }); setPin(""); }}>
      <b className="w-16">Court {no}</b>
      <label className="text-sm">Referee<input className="inp w-40" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
      <label className="text-sm">{c?.pin_set ? "New PIN" : "PIN"}<input className="inp w-24" inputMode="numeric" maxLength={4} placeholder={c?.pin_set ? "••••" : "4 digits"} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
      <label className="flex-1 text-sm">YouTube live link<input className="inp" type="url" value={stream} onChange={(e) => setStream(e.target.value)} /></label>
      <button className="btn-sec" disabled={!!pin && pin.length !== 4}>Save</button>
    </form>
  );
}

// ------------------------------------------------------------------ review queue
type Queue = {
  entries: { id: string; no: number; name: string; status: string; amount_paise: number | null; at: string; category: string | null; tournament: { code: string; name: string; is_test?: boolean } | null }[];
  refunds: { id: string; amount_paise: number; reason: string | null; status: string; at: string; name: string; tournament: { code: string; name: string } | null }[];
};

export function ReviewPanel({ api, say }: { api: ApiFn; say: (m: string) => void }) {
  const [q, setQ] = useState<Queue | null>(null);
  const load = () => api<Queue>("console/refunds").then(setQ).catch((e) => say((e as Error).message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (f: () => Promise<unknown>, msg: string) => { try { await f(); say(msg); await load(); } catch (e) { say((e as Error).message); } };
  if (!q) return <p className="muted">Loading…</p>;
  const decide = (id: string, action: string, name: string, ask?: boolean) => {
    const reason = ask ? prompt(`Reason for ${action === "reject" ? "rejecting" : action} ${name} (sent to the player)`) : undefined;
    if (ask && reason === null) return;
    run(() => api(`entries/${id}`, { action, ...(reason && { reason }) }, "PATCH"), `${name}: ${action}`);
  };
  return (
    <div className="space-y-4">
      <h1>Review</h1>
      <section className="card">
        <h2 className="mb-2">Entries waiting ({q.entries.length})</h2>
        {!q.entries.length ? <p className="muted text-sm">Nothing to review.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="muted text-left text-xs"><th>#</th><th>Entry</th><th>Tournament</th><th>Status</th><th>Paid</th><th /></tr></thead>
            <tbody>{q.entries.map((e) => (
              <tr key={e.id} className="border-t border-line dark:border-line-dark">
                <td className="py-1">{e.no}</td><td>{e.name}</td>
                <td><a className="underline" href={`#tournaments/${e.tournament?.code}`}>{e.tournament?.name}</a>{e.category && <span className="muted"> · {e.category}</span>}</td>
                <td><span className="tag">{e.status}</span></td><td>{e.amount_paise ? rupees(e.amount_paise) : "—"}</td>
                <td className="space-x-2 whitespace-nowrap text-right">
                  <button className="btn-sec" onClick={() => decide(e.id, "approve", e.name)}>Approve</button>
                  {e.status !== "waitlist" && <button className="btn-sec" onClick={() => decide(e.id, "waitlist", e.name)}>Waitlist</button>}
                  <button className="text-xs underline" onClick={() => decide(e.id, "reject", e.name, true)}>Reject</button>
                </td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
      <section className="card">
        <h2 className="mb-2">Refunds ({q.refunds.length})</h2>
        {!q.refunds.length ? <p className="muted text-sm">No refunds pending.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="muted text-left text-xs"><th>Entry</th><th>Tournament</th><th>Amount</th><th>Reason</th><th>Status</th><th /></tr></thead>
            <tbody>{q.refunds.map((r) => (
              <tr key={r.id} className="border-t border-line dark:border-line-dark">
                <td className="py-1">{r.name}</td><td>{r.tournament?.name}</td><td>{rupees(r.amount_paise)}</td><td className="muted">{r.reason ?? "—"}</td><td><span className="tag">{r.status}</span></td>
                <td className="space-x-2 whitespace-nowrap text-right">{r.status === "requested" && <>
                  <button className="btn-sec" onClick={() => confirm(`Refund ${rupees(r.amount_paise)} to ${r.name} through Razorpay?`) && run(() => api(`refunds/${r.id}`, { action: "process" }), "Refund sent")}>Refund</button>
                  <button className="text-xs underline" onClick={() => confirm(`Decline refund for ${r.name}?`) && run(() => api(`refunds/${r.id}`, { action: "reject" }), "Refund declined")}>Decline</button>
                </>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
