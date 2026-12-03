"use client";
// Console: matchday operations and the review queue, ported from the organiser app
// (admin-frontend/src/features/organiser: Today, Board, Match control, Setup > Courts, Entries review)
// with its layout: stat strip, slab court cards, "Needs you" and "Up next", segmented Entries.
// Everything runs on the existing API: /api/matches/:code/action, /api/courts, /api/entries/:id, /api/refunds/:id.
import { useEffect, useMemo, useState } from "react";
import type { ApiFn } from "@/components/console-overrides";
import { games as gameText, useLive, type Detail, type M } from "@/components/tournament";
import { dateRange } from "@/components/console-organiser";

type Staff = Detail & { courts: { number: number; referee_name: string | null; stream_url: string | null; pin_set?: boolean }[] };
const isDone = (m: M) => m.status === "done" || m.status === "walkover";
const byTime = (a: M, b: M) => (a.scheduled_at ?? "~").localeCompare(b.scheduled_at ?? "~");
const rupees = (p: number) => "₹" + (p / 100).toLocaleString("en-IN");
/** "12:30 PM" -> ["12:30", "PM"] for the big-time layout. */
const splitTime = (t: string) => { const m = t.match(/^(\d{1,2}:\d{2}) ?(AM|PM)$/i); return m ? [m[1], m[2].toUpperCase()] : [t || "—", ""]; };
const dayOf = (start: string, end: string) => {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const total = Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1;
  const n = Math.round((Date.parse(today) - Date.parse(start)) / 864e5) + 1;
  return n >= 1 && n <= total ? `Day ${n} of ${total}` : dateRange(start, end);
};

// ------------------------------------------------------------------ today
export function MatchdayPanel({ api, say }: { api: ApiFn; say: (m: string) => void }) {
  const { data: list } = useLive<{ tournaments: any[] }>("/api/console/tournaments", 30000);
  const [code, setCode] = useState("");
  const running = useMemo(() => (list?.tournaments ?? []).filter((t) => t.status === "live" || t.status === "upcoming")
    // Real events before test/demo ones, live before upcoming, then by start date.
    .sort((a, b) => Number(!!a.is_test) - Number(!!b.is_test) || (a.status === "live" ? 0 : 1) - (b.status === "live" ? 0 : 1) || a.start_date.localeCompare(b.start_date)), [list]);
  useEffect(() => { if (!code && running[0]) setCode(running[0].code); }, [code, running]);
  const [checkin, setCheckin] = useState(false);
  const t = running.find((x) => x.code === code);
  const pinned = running.slice(0, 4);
  const shown = (i: number) => (i < 2 ? "" : "max-md:!hidden");

  if (!list) return <p className="muted">Loading…</p>;
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1"><h1 className="cn-big">Today</h1>{t && <p className="muted mt-1 truncate">{t.name}, {dayOf(t.start_date, t.end_date ?? t.start_date)}</p>}</div>
        {t && <button className={`btn-line mt-1 shrink-0 !min-h-11 !px-4 ${checkin ? "!bg-ink !text-white dark:!bg-ball dark:!text-ink" : ""}`} aria-pressed={checkin} onClick={() => setCheckin((v) => !v)}>✓ Check-in</button>}
      </div>
      {running.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="cn-seg cn-seg-fit" role="group" aria-label="Tournament">
            {pinned.map((x, i) => <button key={x.code} className={shown(i)} aria-pressed={x.code === code} onClick={() => setCode(x.code)} title={x.name}>{x.name}</button>)}
          </div>
          {running.length > 2 && <select aria-label="More tournaments" className={`inp !min-h-11 w-full md:w-auto ${running.length > 4 ? "" : "md:hidden"}`} value={code} onChange={(e) => setCode(e.target.value)}>{running.map((x) => <option key={x.code} value={x.code}>{x.name}{x.is_test ? " (test)" : ""}</option>)}</select>}
        </div>
      )}
      {!running.length && <div className="card"><b>No live or upcoming tournaments</b><p className="muted">Set a tournament to Upcoming or Live to run it here.</p></div>}
      {code && <Board key={code} code={code} api={api} say={say} checkin={checkin} />}
    </div>
  );
}

function Board({ code, api, say, checkin }: { code: string; api: ApiFn; say: (m: string) => void; checkin: boolean }) {
  const [rev, setRev] = useState(0);
  const { data: d, error } = useLive<Staff>(`/api/console/tournaments/${code}?r=${rev}`, 5000);
  const [queue, setQueue] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => { api<{ entries: unknown[]; refunds: unknown[] }>("console/refunds").then((x) => setQueue(x.entries.length + x.refunds.length)).catch(() => {}); }, [api, rev]);
  const run = async (f: () => Promise<unknown>, msg: string) => { try { await f(); say(msg); setRev((r) => r + 1); } catch (e) { say((e as Error).message); } };

  if (!d) return <p className="muted">{error || "Loading…"}</p>;
  const ms = d.matches.filter((m) => m.nameA !== "TBC" || m.nameB !== "TBC");
  const live = ms.filter((m) => m.status === "live");
  const waiting = ms.filter((m) => m.status === "upcoming").sort(byTime);
  const done = ms.filter(isDone).sort((a, b) => byTime(b, a));
  const courts = Math.max(d.tournament.courts || 0, ...ms.map((m) => m.court_no ?? 0));
  const match = sel ? d.matches.find((m) => m.id === sel) ?? null : null;
  const find = (m: M) => !q || `${m.code} ${m.nameA} ${m.nameB} ${m.stage} ${m.event ?? ""}`.toLowerCase().includes(q.toLowerCase());
  const next = waiting.find((m) => m.scheduled_at);
  const [nt, nap] = splitTime(next?.time ?? "");
  const late = waiting.filter((m) => m.scheduled_at && Date.parse(m.scheduled_at) < Date.now() - 10 * 60_000).length;
  const start = (m: M) => run(() => api(`matches/${m.code}/action`, { action: "start" }), `${m.code} started on Court ${m.court_no}`);
  const free = (n: number) => !live.some((m) => m.court_no === n);
  const entry = new Map(((d.entries ?? []) as DeskEntry[]).map((e) => [e.id, e]));
  const open = (id: string) => { setSel(id); setTimeout(() => document.getElementById("match-control")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };

  return (
    <div className="space-y-6">
      <div className="cn-stats">
        <div className="cn-stat"><span className="muted">Played</span><b>{done.length} <small className="font-sans font-normal">of {ms.length}</small></b></div>
        <div className="cn-stat"><span className="muted">On court</span><b>{live.length} <small className="font-sans font-normal">of {courts}</small></b></div>
        <div className="cn-stat"><span className="muted">Next start</span><b>{nt} <small className="font-sans font-normal">{nap}</small></b></div>
        <div className="cn-stat"><span className="muted">Schedule</span><b className={late ? "text-live" : "text-[#1E7B34] dark:text-[#5BD07A]"}>{late ? <>{late} <small className="font-sans font-normal"><span className="max-md:hidden">running </span>late</small></> : "On time"}</b></div>
      </div>

      {checkin && <CheckIn entries={[...entry.values()]} toggle={(e) => run(() => api("console/entries", { id: e.id, checkedIn: !e.checked_in_at }, "PATCH"), `${e.display_name}: ${e.checked_in_at ? "check-in undone" : "checked in"}`)} />}

      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        <section>
          <div className="mb-3 flex items-baseline gap-3"><h2 className="cn-court flex-1">Courts</h2><span className="muted text-sm">{live.length} live, {Array.from({ length: courts }, (_, i) => i + 1).filter(free).length} free</span></div>
          <div className="grid grid-cols-2 gap-2 md:gap-3">
            {Array.from({ length: courts }, (_, i) => i + 1).map((n) => {
              const now = live.find((m) => m.court_no === n);
              const up = waiting.find((m) => m.court_no === n);
              const c = d.courts.find((x) => x.number === n);
              const ref = <>Referee <b>{c?.referee_name || "not set"}</b>{!c?.pin_set && <span className="text-[#F5A524]"> · no PIN</span>}</>;
              if (now) {
                const sc = now.live?.sc ?? [0, 0], g = now.live?.games ?? [];
                return (
                  <article key={n} className="cn-slab">
                    <div className="space-y-1.5 p-2.5 md:space-y-2 md:p-3.5">
                      <div className="flex items-center"><h3 className="cn-court flex-1">Court {n}</h3><span className="text-xs font-semibold text-[#FF5A4E] md:text-sm">● Live</span></div>
                      {([0, 1] as const).map((s) => (
                        <div key={s} className="flex min-w-0 items-center gap-1.5 text-[14px] md:gap-2 md:text-[17px]">
                          <span className={`h-2.5 w-2.5 rounded-full ${now.live?.srv === s ? "bg-ball" : ""}`} />
                          <span className="flex-1 truncate">{s ? now.nameB : now.nameA}</span>
                          {g.map((x, i) => <span key={i} className="w-5 text-right font-display text-lg text-white/60 max-sm:hidden md:w-6 md:text-xl">{x[s]}</span>)}
                          <span className="cn-sq">{sc[s]}</span>
                        </div>
                      ))}
                      <p className="text-xs text-white/70 md:text-sm">{[now.event, now.stage].filter(Boolean).join(", ")}<br />{ref}<br />{c?.stream_url ? "Stream on" : "No stream"}</p>
                    </div>
                    <div className="cn-split"><a href={`/scoreboard/${now.code}`} target="_blank" rel="noreferrer">Score</a><button onClick={() => open(now.id)}>Manage</button></div>
                  </article>
                );
              }
              const [t, ap] = splitTime(up?.time ?? "");
              return (
                <article key={n} className="flex min-w-0 flex-col bg-surface p-2.5 dark:bg-surface-dark md:p-3.5">
                  <div className="flex items-center"><h3 className="cn-court flex-1">Court {n}</h3><span className="tag border-[1.5px] border-ink-2">Free</span></div>
                  {up ? (
                    <>
                      <p className="mt-2"><span className="muted text-sm">Next </span><span className="font-display text-2xl font-bold md:text-3xl">{t} {ap}</span></p>
                      <p className="text-[14px] md:text-base">{up.nameA}<br />{up.nameB}</p>
                      <p className="muted mt-2 text-xs md:text-sm">{[up.event, up.stage].filter(Boolean).join(", ")}<br />{ref}</p>
                      <div className="mt-auto grid gap-2 pt-3 md:grid-cols-2"><button className="btn-ball !min-h-10" onClick={() => start(up)}>Start</button><button className="btn-line !min-h-10" onClick={() => open(up.id)}>Manage</button></div>
                    </>
                  ) : <p className="muted mt-2">Nothing scheduled on this court.</p>}
                </article>
              );
            })}
          </div>
        </section>

        <aside className="space-y-8">
          <section>
            <div className="mb-2 flex items-center"><h2 className="cn-court flex-1">Needs you</h2>{queue > 0 && <span className="cn-badge h-7 min-w-7 text-sm">{queue}</span>}</div>
            {queue > 0 ? (
              <a href="#review" className="cn-row flex items-center gap-4">
                <span className="grid h-11 w-14 place-items-center bg-ball text-ink">₹</span>
                <span className="flex-1"><b>{queue} item{queue > 1 ? "s" : ""} to review</b><br /><span className="muted text-sm">Entries tab</span></span><span aria-hidden>›</span>
              </a>
            ) : <p className="cn-row muted">Nothing waiting for you.</p>}
          </section>
          <section>
            <h2 className="cn-court mb-2">Up next</h2>
            {waiting.slice(0, 5).map((m) => {
              const [t, ap] = splitTime(m.time);
              return (
                <div key={m.id} className="cn-row">
                  <div className="flex gap-3">
                    <div className="flex-1"><span className="text-sm"><b>{m.court_no ? `Court ${m.court_no}` : "No court"}</b> <span className="muted">{[m.event, m.stage].filter(Boolean).join(", ")}</span></span>
                      <p className="mt-1">{m.nameA}<br />{m.nameB}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {[m.entry_a, m.entry_b].map((id, s) => {
                          const e = id ? entry.get(id) : null;
                          if (!e) return null;
                          const here = !!e.checked_in_at;
                          return <button key={s} title={here ? "Undo check-in" : "Check in at the desk"} onClick={() => run(() => api("console/entries", { id: e.id, checkedIn: !here }, "PATCH"), `${e.display_name}: ${here ? "check-in undone" : "checked in"}`)}
                            className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${here ? "bg-[#1E7B34] text-white" : "border-[1.5px] border-line dark:border-line-dark"}`}>{here ? "✓ Here" : "Not here yet"} · {e.display_name}</button>;
                        })}
                      </div></div>
                    <span className="cn-time">{t}<small className="font-sans text-xs"> {ap}</small></span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    {m.court_no && free(m.court_no) && <button className="btn-ball" onClick={() => start(m)}>Start on Court {m.court_no}</button>}
                    <button className="btn-sec" onClick={() => open(m.id)}>Manage</button>
                  </div>
                </div>
              );
            })}
            {!waiting.length && <p className="cn-row muted">Nothing waiting.</p>}
          </section>
        </aside>
      </div>

      {match && <MatchControl key={match.id} m={match} courts={courts} run={run} api={api} close={() => setSel(null)} />}

      <section>
        <div className="mb-2 flex flex-wrap items-center gap-2"><h2 className="cn-court flex-1">Order of play</h2><input className="inp w-64" placeholder="Search match, player, event" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <MatchTable rows={[...live, ...waiting].filter(find)} onPick={open} empty="Nothing waiting." />
      </section>
      <section>
        <h2 className="cn-court mb-2">Results</h2>
        <MatchTable rows={done.filter(find).slice(0, 40)} onPick={open} empty="No results yet." />
      </section>

      <CourtSetup code={code} d={d} run={run} api={api} />
    </div>
  );
}

type DeskEntry = { id: string; display_name: string; status?: string; checked_in_at?: string | null };
/** ORG-CHECKIN: the desk list. Confirmed entries, not-here first, tap to check in or undo. */
function CheckIn({ entries, toggle }: { entries: DeskEntry[]; toggle: (e: DeskEntry) => void }) {
  const [q, setQ] = useState("");
  const list = entries.filter((e) => e.status === "confirmed" && (!q || e.display_name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(!!a.checked_in_at) - Number(!!b.checked_in_at) || a.display_name.localeCompare(b.display_name));
  const here = entries.filter((e) => e.status === "confirmed" && e.checked_in_at).length;
  const total = entries.filter((e) => e.status === "confirmed").length;
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2"><h2 className="cn-h2 flex-1">Check-in</h2><span className="muted text-sm">{here} of {total} here</span></div>
      <input className="inp" placeholder="Search a name" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="max-h-80 overflow-y-auto">
        {list.map((e) => (
          <div key={e.id} className="cn-row flex items-center gap-3 !py-2.5">
            <span className="min-w-0 flex-1 truncate">{e.display_name}</span>
            <button className={e.checked_in_at ? "btn-sec !min-h-10" : "btn !min-h-10"} onClick={() => toggle(e)}>{e.checked_in_at ? "✓ Here · undo" : "Check in"}</button>
          </div>
        ))}
        {!list.length && <p className="muted py-4 text-sm">No confirmed entries{q ? " match" : ""}.</p>}
      </div>
    </section>
  );
}

function MatchTable({ rows, onPick, empty }: { rows: M[]; onPick: (id: string) => void; empty: string }) {
  if (!rows.length) return <p className="muted text-sm">{empty}</p>;
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="text-left"><th className="py-2">Time</th><th>Court</th><th>Match</th><th>Event</th><th>Status</th></tr></thead>
      <tbody>{rows.map((m) => (
        <tr key={m.id} className="cursor-pointer border-t-[1.5px] border-line hover:bg-surface dark:border-line-dark dark:hover:bg-surface-dark" onClick={() => onPick(m.id)}>
          <td className="py-2.5 font-semibold">{m.time || "—"}</td><td>{m.court_no ?? "—"}</td>
          <td>{m.nameA} <span className="muted">vs</span> {m.nameB}{isDone(m) && <span className="muted"> · {gameText(m)}</span>}</td>
          <td className="muted">{[m.event, m.stage].filter(Boolean).join(" · ")}</td>
          <td><span className={`tag ${m.status === "live" ? "bg-[#D30005] text-white" : "bg-surface dark:bg-surface-dark"}`}>{m.status}</span></td>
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
    <section id="match-control" className="card scroll-mt-24 space-y-4 !border-ink dark:!border-ball" aria-label={`Match ${m.code}`}>
      <div className="flex items-start gap-2">
        <div className="flex-1"><span className="muted text-xs">{m.code} · {[m.event, m.stage].filter(Boolean).join(" · ")}</span>
          <h3 className="cn-court">{m.nameA} vs {m.nameB}</h3>
          <span className="muted text-sm">{m.status}{m.court_no ? ` · Court ${m.court_no}` : ""}{m.time ? ` · ${m.time}` : ""}{m.games.length ? ` · ${gameText(m)}` : ""}</span></div>
        <a className="btn-sec" href={`/scoreboard/${m.code}`} target="_blank" rel="noreferrer">Scoreboard</a>
        <button className="btn-sec" onClick={close} aria-label="Close">✕</button>
      </div>

      {m.status === "upcoming" && <button className="btn-ball" onClick={() => act({ action: "start" }, `${m.code} started`)}>Start match</button>}

      {!isDone(m) && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="cn-label">Time<input className="inp w-32" placeholder="3:00 PM" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <label className="cn-label">Court<select className="inp w-24" value={court} onChange={(e) => setCourt(+e.target.value)}>{Array.from({ length: Math.max(courts, 1) }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
          <button className="btn-line" disabled={!/^\d{1,2}:\d{2} ?(AM|PM)$/i.test(time)} onClick={() => act({ action: "move", time, court }, `Moved to ${time}, Court ${court}. Followers alerted.`)}>Move</button>
        </div>
      )}

      {!isDone(m) && (
        <div className="space-y-2">
          <b className="text-sm">Result by hand</b>
          <div className="flex flex-wrap items-center gap-2">
            {score.map((s, i) => <input key={i} aria-label={`Game ${i + 1}`} className="inp w-24" placeholder={`G${i + 1} 11-7`} value={s} onChange={(e) => setScore(score.map((x, j) => (j === i ? e.target.value : x)))} />)}
            <button className="btn" disabled={!scoreOk} onClick={() => confirm(`Lock ${m.code} as ${parsed.map((g) => g.join("–")).join(", ")}?`) && act({ action: "lock", games: parsed }, "Result locked")}>Lock result</button>
          </div>
          <p className="muted text-xs">A live-scored match that has finished locks from the referee's rallies; the games here are used otherwise.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-sec" onClick={() => confirm(`Walkover to ${m.nameA}?`) && act({ action: "walkover", winner: 0 }, `Walkover to ${m.nameA}`)}>Walkover: {m.nameA}</button>
            <button className="btn-sec" onClick={() => confirm(`Walkover to ${m.nameB}?`) && act({ action: "walkover", winner: 1 }, `Walkover to ${m.nameB}`)}>Walkover: {m.nameB}</button>
          </div>
        </div>
      )}

      {isDone(m) && <button className="btn-line" onClick={() => confirm(`Reopen ${m.code}? The result is cleared and logged.`) && act({ action: "reopen" }, `${m.code} reopened`)}>Correct result (reopen)</button>}
    </section>
  );
}

function CourtSetup({ code, d, run, api }: { code: string; d: Staff; run: (f: () => Promise<unknown>, msg: string) => void; api: ApiFn }) {
  const n = Math.max(d.tournament.courts || 0, d.courts.length);
  return (
    <details className="card">
      <summary className="cn-h2">Courts, referees, PINs and streams</summary>
      <p className="muted my-2 text-sm">Referees score at <a className="underline" href={`/ref?t=${code}`} target="_blank" rel="noreferrer">/ref?t={code}</a> with the court number and its 4-digit PIN. PINs are stored hashed and never shown again.</p>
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
    <form className="flex flex-wrap items-end gap-2 border-t-[1.5px] border-line pt-3 dark:border-line-dark" onSubmit={(e) => { e.preventDefault(); save({ referee: ref, stream, ...(pin && { pin }) }); setPin(""); }}>
      <b className="w-20 font-display text-xl">Court {no}</b>
      <label className="cn-label">Referee<input className="inp w-44" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
      <label className="cn-label">{c?.pin_set ? "New PIN" : "PIN"}<input className="inp w-28" inputMode="numeric" maxLength={4} placeholder={c?.pin_set ? "••••" : "4 digits"} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
      <label className="cn-label flex-1">YouTube live link<input className="inp" type="url" value={stream} onChange={(e) => setStream(e.target.value)} /></label>
      <button className="btn-sec" disabled={!!pin && pin.length !== 4}>Save</button>
    </form>
  );
}

// ------------------------------------------------------------------ entries (review queue)
type Queue = {
  money: { collected_paise: number; refunded_paise: number };
  places: { id: string; name: string; tournament: string; capacity: number | null; taken: number }[];
  entries: { id: string; no: number; name: string; status: string; amount_paise: number | null; at: string; category: string | null; tournament: { code: string; name: string; is_test?: boolean } | null }[];
  refunds: { id: string; amount_paise: number; reason: string | null; status: string; at: string; name: string; tournament: { code: string; name: string } | null }[];
};

export function ReviewPanel({ api, say }: { api: ApiFn; say: (m: string) => void }) {
  const [q, setQ] = useState<Queue | null>(null);
  const [view, setView] = useState<"review" | "refunds">("review");
  const load = () => api<Queue>("console/refunds").then(setQ).catch((e) => say((e as Error).message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (f: () => Promise<unknown>, msg: string) => { try { await f(); say(msg); await load(); } catch (e) { say((e as Error).message); } };
  if (!q) return <p className="muted">Loading…</p>;
  const decide = (id: string, action: string, name: string, ask?: boolean) => {
    const reason = ask ? prompt(`Reason for ${action === "reject" ? "rejecting" : action} ${name} (sent to the player)`) : undefined;
    if (ask && reason === null) return;
    run(() => api(`entries/${id}`, { action, ...(reason && { reason }) }, "PATCH"), `${name}: ${action === "approve" ? "approved" : action === "reject" ? "rejected" : "waitlisted"}`);
  };
  const owed = q.refunds.filter((r) => r.status === "requested").reduce((s, r) => s + r.amount_paise, 0);
  const lakh = (p: number) => (p >= 1e7 ? `₹${(p / 1e7).toFixed(2)}L` : rupees(p));
  const places = q.places.filter((p) => p.capacity || p.taken);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div><h1 className="cn-big">Entries</h1><p className="muted mt-1">Every payment comes in through Razorpay.</p></div>
      <div className="cn-stats md:!grid-cols-3">
        <div className="cn-stat"><span className="muted text-sm">Collected</span><b>{lakh(q.money.collected_paise)}</b></div>
        <div className="cn-stat"><span className="muted text-sm">Refunded</span><b>{lakh(q.money.refunded_paise)}</b></div>
        <div className="cn-stat"><span className="muted text-sm">Refunds to send</span><b>{rupees(owed)}</b></div>
      </div>
      {!!places.length && (
        <section>
          <h2 className="cn-h2 border-b-[1.5px] border-line pb-2 dark:border-line-dark">Places taken</h2>
          {places.map((p) => {
            const cap = p.capacity || Math.max(p.taken, 1);
            return (
              <div key={p.id} className="grid grid-cols-[minmax(0,180px)_1fr_auto] items-center gap-4 py-2">
                <span className="truncate text-sm" title={p.tournament}>{p.name}<span className="muted block text-xs">{p.tournament}</span></span>
                <div className="h-3.5 bg-surface dark:bg-surface-dark"><div className="h-full bg-court" style={{ width: `${Math.min(100, (p.taken / cap) * 100)}%` }} /></div>
                <b className="font-display text-2xl">{p.taken}{p.capacity ? `/${p.capacity}` : ""}</b>
              </div>
            );
          })}
        </section>
      )}
      <div className="cn-seg flex w-full [&>button]:flex-1" role="group" aria-label="View">
        <button aria-pressed={view === "review"} onClick={() => setView("review")}>To review ({q.entries.length})</button>
        <button aria-pressed={view === "refunds"} onClick={() => setView("refunds")}>Refunds ({q.refunds.length})</button>
      </div>

      {view === "review" && (q.entries.length ? (
        <div className="border-b-[1.5px] border-line dark:border-line-dark">{q.entries.map((e) => (
          <div key={e.id} className="cn-row flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1"><b className="text-[17px]">{e.name}</b>
              <p className="muted text-sm">{[e.tournament?.name, e.category].filter(Boolean).join(", ")}.{e.amount_paise ? ` Paid ${rupees(e.amount_paise)}.` : ""}{e.status === "waitlist" ? " On the waitlist." : ""}</p></div>
            {e.status !== "waitlist" && <button className="btn-sec" onClick={() => decide(e.id, "waitlist", e.name)}>Waitlist</button>}
            <button className="btn-sec" onClick={() => decide(e.id, "reject", e.name, true)}>Reject</button>
            <button className="btn" onClick={() => decide(e.id, "approve", e.name)}>Approve</button>
          </div>))}</div>
      ) : <div className="py-10 text-center"><b className="cn-court">All caught up</b><p className="muted">No entries are waiting for a decision.</p></div>)}

      {view === "refunds" && (q.refunds.length ? (
        <div className="border-b-[1.5px] border-line dark:border-line-dark">{q.refunds.map((r) => (
          <div key={r.id} className="cn-row flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1"><b className="text-[17px]">{r.name}</b>
              <p className="muted text-sm">{r.tournament?.name}. {rupees(r.amount_paise)}{r.reason ? `, ${r.reason}` : ""}.{r.status === "processing" ? " Processing at Razorpay." : ""}</p></div>
            {r.status === "requested" && <>
              <button className="btn-sec" onClick={() => confirm(`Decline refund for ${r.name}?`) && run(() => api(`refunds/${r.id}`, { action: "reject" }), "Refund declined")}>Decline</button>
              <button className="btn" onClick={() => confirm(`Refund ${rupees(r.amount_paise)} to ${r.name} through Razorpay?`) && run(() => api(`refunds/${r.id}`, { action: "process" }), "Refund sent")}>Refund</button>
            </>}
          </div>))}</div>
      ) : <div className="py-10 text-center"><b className="cn-court">No refunds pending</b><p className="muted">Withdrawn and rejected paid entries appear here.</p></div>)}
    </div>
  );
}
