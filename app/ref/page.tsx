"use client";
// Referee scorer, ported from the organiser app (admin-frontend/src/features/ref).
// Court + 4-digit PIN signs in as that court's referee (POST /api/referee/login); the referee then scores the
// live match on their court rally by rally. Taps are kept on the phone first and sent second, so a dropped
// connection loses nothing (POST /api/matches/:code/events is idempotent on clientId).
import { useCallback, useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { useLive, type Detail } from "@/components/tournament";

type Tap = { match: string; kind: "rally" | "undo" | "timeout"; winner?: 0 | 1; side?: 0 | 1; clientId: string };
type Live = {
  id: string; status: string; court: number | null; call: string; names?: [string, string]; title?: string; event?: string | null;
  state: { sc: [number, number]; srv: 0 | 1; num: 1 | 2; gw: [number, number]; done: boolean; winner: 0 | 1 | null; games: [number, number][] };
};
const KEY = "flx_ref", QUEUE = "flx_ref_queue";
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: queue lives in memory only */ } };

async function post<T = any>(path: string, body: unknown): Promise<T> {
  const r = await fetch("/api/" + path, { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error ?? `Request failed (${r.status})`), { status: r.status });
  return j as T;
}

export default function Referee() {
  const [who, setWho] = useState<{ tournament: string; court: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    // From the console's "Score" button (?t=&c=): an admin session scores without a court PIN.
    const p = new URLSearchParams(location.search), t = p.get("t"), c = Number(p.get("c"));
    if (t && c) {
      fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((me) => {
        if (me.staffSession) { setAdmin(true); setWho({ tournament: t, court: c }); } else setWho(read(KEY, null));
      }).catch(() => setWho(read(KEY, null))).finally(() => setReady(true));
      return;
    }
    setWho(read(KEY, null)); setReady(true);
  }, []);
  if (!ready) return null;
  return (
    <div className="min-h-dvh">
      <header className="bg-ink text-white"><div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
        <Brand href="/" label="Referee" /><span className="flex-1" />
        {who && admin && <a className="text-sm underline" href="/console#matchday">Back to Today</a>}
        {who && !admin && <button className="text-sm underline" onClick={async () => { await post("auth/logout", {}).catch(() => {}); write(KEY, null); setWho(null); }}>Leave court {who.court}</button>}
      </div></header>
      <main className="mx-auto max-w-xl p-4">{who ? <Court who={who} /> : <Login onIn={(w) => { write(KEY, w); setWho(w); }} />}</main>
    </div>
  );
}

function Login({ onIn }: { onIn: (w: { tournament: string; court: number }) => void }) {
  const [tournament, setT] = useState(""), [court, setCourt] = useState(""), [pin, setPin] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { const t = new URLSearchParams(location.search).get("t"); if (t) setT(t); }, []);
  return (
    <form className="mt-8 space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr("");
      try { await post("referee/login", { tournament: tournament.trim(), court: +court, pin }); onIn({ tournament: tournament.trim(), court: +court }); } catch (x) { setErr((x as Error).message); }
      setBusy(false);
    }}>
      <h1>Score a court</h1>
      <p className="muted">Enter the court number and the 4-digit PIN from the organiser.</p>
      <label className="block text-sm font-semibold" htmlFor="t">Tournament code</label><input id="t" className="inp" value={tournament} onChange={(e) => setT(e.target.value)} autoCapitalize="none" />
      <label className="block text-sm font-semibold" htmlFor="c">Court</label><input id="c" className="inp" inputMode="numeric" value={court} onChange={(e) => setCourt(e.target.value.replace(/\D/g, ""))} />
      <label className="block text-sm font-semibold" htmlFor="p">PIN</label><input id="p" className="inp" inputMode="numeric" maxLength={4} autoComplete="one-time-code" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
      <button className="btn w-full" disabled={busy || !tournament || !court || pin.length !== 4}>Start scoring</button>
      {err && <p className="text-sm text-live">{err}</p>}
    </form>
  );
}

function Court({ who }: { who: { tournament: string; court: number } }) {
  const { data: d } = useLive<Detail>(`/api/tournaments/${who.tournament}/live`, 5000);
  const m = d?.matches.find((x) => x.court_no === who.court && x.status === "live");
  const next = d?.matches.filter((x) => x.court_no === who.court && x.status === "upcoming").sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""))[0];
  if (!d) return <p className="muted">Loading…</p>;
  if (!m) return (
    <div className="card mt-6 text-center">
      <b className="text-lg">Court {who.court}: no live match</b>
      <p className="muted mt-1">{next ? `Next: ${next.nameA} vs ${next.nameB}${next.time ? ` at ${next.time}` : ""}. The organiser starts it from the desk.` : "Nothing scheduled on this court."}</p>
    </div>
  );
  return <Scorer key={m.code} code={m.code} />;
}

function Scorer({ code }: { code: string }) {
  const [rev, setRev] = useState(0);
  const { data: m } = useLive<Live>(`/api/matches/${code}?r=${rev}`, 3000);
  const [queue, setQueue] = useState<Tap[]>(() => read<Tap[]>(QUEUE, []).filter((t) => t.match === code));
  const [err, setErr] = useState("");
  const [sending, setSending] = useState(false);

  const flush = useCallback(async () => {
    if (sending) return;
    setSending(true);
    let q = read<Tap[]>(QUEUE, []);
    while (q.length) {
      try { const { match, ...tap } = q[0]; await post(`matches/${match}/events`, tap); q = q.slice(1); write(QUEUE, q); setErr(""); }
      catch (e) { if ((e as { status?: number }).status === 401) setErr("Signed out of this court: leave and enter the PIN again."); else if ((e as { status?: number }).status === 409) { q = q.slice(1); write(QUEUE, q); setErr((e as Error).message); } else setErr("Offline: taps are saved on this phone and will be sent."); break; }
    }
    setQueue(q.filter((t) => t.match === code)); setSending(false); setRev((r) => r + 1);
  }, [code, sending]);

  useEffect(() => { flush(); const id = setInterval(flush, 5000); addEventListener("online", flush); return () => { clearInterval(id); removeEventListener("online", flush); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (t: Omit<Tap, "match" | "clientId">) => {
    if (navigator.vibrate) navigator.vibrate(15);
    const q = [...read<Tap[]>(QUEUE, []), { ...t, match: code, clientId: crypto.randomUUID() }];
    write(QUEUE, q); setQueue(q.filter((x) => x.match === code)); flush();
  };

  if (!m) return <p className="muted">Loading…</p>;
  const names = m.names ?? ["Side A", "Side B"];
  const s = m.state;
  const pending = queue.length;
  return (
    <div className="space-y-4">
      <div className="text-center">
        <span className="muted text-sm">{[m.event, m.title].filter(Boolean).join(" · ")} · Court {m.court}</span>
        <p className="font-display text-5xl font-black" aria-live="polite">{m.call}</p>
        {!!s.games.length && <p className="muted text-sm">Games {s.games.map((g) => g.join("–")).join(", ")}</p>}
        <p className={`text-xs ${pending ? "text-live" : "muted"}`}>{pending ? `${pending} tap${pending > 1 ? "s" : ""} saved on this phone, sending…` : "All taps sent"}</p>
        {err && <p className="text-sm text-live">{err}</p>}
      </div>
      {s.done ? (
        <div className="card space-y-3 text-center">
          <b>Match over: {names[s.winner ?? 0]} win</b>
          <button className="btn w-full" disabled={!!pending} onClick={async () => { try { await post(`matches/${code}/action`, { action: "lock" }); setRev((r) => r + 1); } catch (e) { setErr((e as Error).message); } }}>Confirm result</button>
          <button className="btn-sec w-full" onClick={() => tap({ kind: "undo" })}>Undo last rally</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {([0, 1] as const).map((side) => (
              <button key={side} className={`card min-h-40 text-center ${s.srv === side ? "border-court" : ""}`} onClick={() => tap({ kind: "rally", winner: side })}>
                <span className="block text-sm">{names[side]}{s.srv === side && " · serving"}</span>
                <b className="block text-6xl">{s.sc[side]}</b>
                <span className="muted text-xs">Won rally</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button className="btn-sec" onClick={() => tap({ kind: "undo" })}>Undo</button>
            <button className="btn-sec" onClick={() => tap({ kind: "timeout", side: 0 })}>Time-out A</button>
            <button className="btn-sec" onClick={() => tap({ kind: "timeout", side: 1 })}>Time-out B</button>
          </div>
        </>
      )}
    </div>
  );
}
