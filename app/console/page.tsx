"use client";
// Flexon Console — enterprise admin for organisers and admins.
// Dynamic Tournament Builder (22 formats), live stage/group/bracket/tie controls,
// full manual overrides outside the auto-builder, WhatsApp Cloud API OTP config, users, and players.
import { Brand } from "@/components/brand";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StageView, useLive, type Detail, type M, type StageT } from "@/components/tournament";
import { CaptainsPanel } from "@/components/console-captains";
import { QuestionsEditor, checkQuestions } from "@/components/console-form";
import type { FormField } from "@/components/tournament";
import { CreateMatchModal, GroupEditorModal, MatchOverrideSheet, StageOverrideModal, TieModal, WhatsAppPanel } from "@/components/console-overrides";
import { EcosystemPanel } from "@/components/console-ecosystem";
import { MatchdayPanel, ReviewPanel } from "@/components/console-matchday";

type Param = { key: string; label: string; type: "number" | "select" | "boolean"; default: any; min?: number; max?: number; options?: [string, string][]; help?: string };
type Fmt = { id: string; name: string; family: string; participant: "player" | "pair" | "team"; allows?: string[]; scale: string; players: string; summary: string; how: string[]; params: Param[]; stagePreview: string[]; needsOwners?: boolean };
type Catalog = { formats: Fmt[]; scoring: Record<string, { label: string }> };
type User = { id: string; email: string | null; phone: string | null; name: string; role: string; created: string; lastSignIn: string | null; disabled: boolean; player: { id: string; full_name: string } | null; teams: { id: string; name: string }[] };
type Player = { id: string; code: string; full_name: string; gender: string; rating: number; locality: string | null; phone: string | null; phone_verified_at?: string | null; profile_id: string | null; played: number; won: number };

async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const r = await fetch("/api/" + path, { method: method ?? (body ? "POST" : "GET"), headers: { "content-type": "application/json" }, credentials: "same-origin", body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error ?? `Request failed (${r.status})`), { status: r.status });
  return j as T;
}

const TABS = [["matchday", "Today"], ["tournaments", "Tournaments"], ["review", "Entries"], ["new", "New tournament"], ["captains", "Team captains"], ["formats", "Format library"], ["ecosystem", "Ecosystem & Enquiries"], ["whatsapp", "WhatsApp & OTP"], ["users", "Users & logins"], ["players", "Players"]] as const;
// The side rail: the organiser app's four destinations first, the rest of setup below them.
const PRIMARY = 4;
const ICON: Partial<Record<Tab, string>> = {
  matchday: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  tournaments: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  review: "M3 7h18v10H3zM9 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0",
  new: "M12 5v14M5 12h14",
};
type Tab = (typeof TABS)[number][0];

export default function Console() {
  const [me, setMe] = useState<{ ok: boolean; checked: boolean }>({ ok: false, checked: false });
  const [tab, setTab] = useState<Tab>("matchday");
  const [waiting, setWaiting] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [preFormat, setPreFormat] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const say = useCallback((m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); }, []);
  const [catalog, setCatalog] = useState<Catalog | null>(null);

  useEffect(() => {
    api("console/tournaments").then(() => setMe({ ok: true, checked: true })).catch(() => setMe({ ok: false, checked: true }));
    api<Catalog>("formats").then(setCatalog);
    const h = () => { const [t, c] = location.hash.replace("#", "").split("/"); if (t) setTab(t as Tab); setOpen(c ?? null); };
    h(); addEventListener("hashchange", h); return () => removeEventListener("hashchange", h);
  }, []);
  const go = (t: Tab, code?: string) => { location.hash = code ? `${t}/${code}` : t; };
  useEffect(() => {
    if (!me.ok) return;
    const count = () => api<{ entries: unknown[]; refunds: unknown[] }>("console/refunds").then((q) => setWaiting(q.entries.length + q.refunds.length)).catch(() => {});
    count(); const id = setInterval(count, 30000); return () => clearInterval(id);
  }, [me.ok, tab]);
  const railItem = ([k, l]: (typeof TABS)[number], sub = false) => (
    <button key={k} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined} className={`cn-rail-item ${sub ? "cn-rail-sub" : ""}`}>
      {ICON[k] && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[k]} /></svg>}
      {l}{k === "review" && waiting > 0 && <span className="cn-badge">{waiting}</span>}
    </button>
  );

  if (!me.checked) return <p className="muted p-6">Loading…</p>;
  if (!me.ok) return <Login onIn={() => setMe({ ok: true, checked: true })} />;

  return (
    <div className="console min-h-dvh">
      <header className="sticky top-0 z-20">
        <div className="cn-top"><div className="flex h-[60px] items-center gap-3 px-4 lg:px-8">
          <Brand href="/console" label="Admin" />
          <span className="flex-1" />
          <a href="/" className="hidden text-sm opacity-80 hover:opacity-100 sm:inline">Public site</a>
          <button className="cn-out" onClick={async () => { await api("auth/logout", {}); location.reload(); }}>Log out</button>
        </div></div>
        <nav className="cn-tabs" aria-label="Console sections"><div className="no-scrollbar flex gap-1 overflow-x-auto px-4">
          {TABS.map(([k, l]) => <button key={k} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined} className="cn-tab">{l}{k === "review" && waiting > 0 && <span className="cn-badge ml-1.5">{waiting}</span>}</button>)}
        </div></nav>
      </header>
      <div className="flex">
      <nav className="cn-rail" aria-label="Console sections">
        {TABS.slice(0, PRIMARY).map((t) => railItem(t))}
        <span className="muted mt-5 px-4 text-xs font-semibold uppercase tracking-wide">Setup</span>
        {TABS.slice(PRIMARY).map((t) => railItem(t, true))}
      </nav>
      <main className="mx-auto min-w-0 max-w-7xl flex-1 p-4 lg:px-16 lg:py-6">
        {tab === "matchday" && <MatchdayPanel api={api} say={say} />}
        {tab === "review" && <ReviewPanel api={api} say={say} />}
        {tab === "tournaments" && (open ? <Manage code={open} say={say} catalog={catalog} go={go} /> : <TournamentList go={go} />)}
        {tab === "new" && catalog && <Builder catalog={catalog} initialFormat={preFormat} say={say} done={(c) => { setPreFormat(null); go("tournaments", c); }} />}
        {tab === "formats" && catalog && <Library catalog={catalog} onUse={(fmtId) => { setPreFormat(fmtId); go("new"); }} />}
        {tab === "captains" && <CaptainsPanel api={api} say={say} />}
        {tab === "ecosystem" && <EcosystemPanel api={api} say={say} />}
        {tab === "whatsapp" && <WhatsAppPanel api={api} say={say} />}
        {tab === "users" && <Users say={say} />}
        {tab === "players" && <Players say={say} />}
      </main>
      </div>
      <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">{toast && <div className="max-w-xl bg-ink px-4 py-2 text-sm text-white shadow-lg">{toast}</div>}</div>
    </div>
  );
}

function Login({ onIn }: { onIn: () => void }) {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="mt-10 text-3xl font-bold">Flexon Console</h1>
      <p className="muted mb-6">Admin login.</p>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr("");
        try { await api("auth/password", { email, password: pw, role: "admin" }); onIn(); } catch (x) { setErr((x as Error).message); }
        setBusy(false);
      }}>
        <label className="block text-sm font-semibold" htmlFor="e">Email</label><input id="e" className="inp" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="block text-sm font-semibold" htmlFor="p">Password</label><input id="p" className="inp" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <button className="btn w-full" disabled={busy}>Log in</button>
        {err && <p className="text-sm text-live">{err}</p>}
      </form>
    </main>
  );
}

// ------------------------------------------------------------------ tournaments list
function TournamentList({ go }: { go: (t: Tab, c?: string) => void }) {
  const { data } = useLive<{ tournaments: any[] }>("/api/console/tournaments", 15000);
  if (!data) return <p className="muted">Loading…</p>;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between"><h1>Tournaments</h1><button className="btn" onClick={() => go("new")}>+ New tournament</button></div>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {data.tournaments.map((t) => (
          <button key={t.code} className="card text-left hover:border-court" onClick={() => go("tournaments", t.code)}>
            <div className="flex justify-between"><span className="muted text-xs">{t.start_date}</span><span className={`tag ${t.status === "live" ? "bg-live text-white" : t.status === "done" ? "bg-surface dark:bg-surface-dark" : "bg-ball text-ink"}`}>{t.status}</span></div>
            <b className="mt-1 block text-lg">{t.name}</b>
            <span className="muted text-sm">{t.categories.length} categor{t.categories.length === 1 ? "y" : "ies"}: {t.categories.map((c: any) => c.name).join(", ")}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ format library
function Library({ catalog, onUse }: { catalog: Catalog; onUse: (fmtId: string) => void }) {
  const families = [...new Set(catalog.formats.map((f) => f.family))];
  return (
    <div className="space-y-8">
      <div><h1>Format library</h1><p className="muted">{catalog.formats.length} pickleball formats. Every one runs dynamically with its own groupings, fixtures, scoreboard, and standings — plus full manual overrides.</p></div>
      {families.map((fam) => (
        <section key={fam}>
          <h2 className="mb-3">{fam}</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {catalog.formats.filter((f) => f.family === fam).map((f) => (
              <article key={f.id} className="card flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2"><b>{f.name}</b><span className="tag bg-surface dark:bg-surface-dark">{f.participant === "team" ? "Teams" : f.participant === "player" && !f.allows ? "Individuals" : f.allows ? "Singles or doubles" : "Pairs"}</span></div>
                  <p className="text-sm">{f.summary}</p>
                  <ul className="muted list-disc pl-5 text-sm">{f.how.map((h) => <li key={h}>{h}</li>)}</ul>
                  <p className="text-xs"><b>Scale:</b> {f.scale} · <b>Field:</b> {f.players}</p>
                  <p className="text-xs"><b>Stages:</b> {f.stagePreview.join(" → ")}</p>
                </div>
                <button type="button" className="btn-sec w-full text-xs" onClick={() => onUse(f.id)}>Use in tournament builder →</button>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ builder
type CatDraft = { name: string; format: string; config: Record<string, any>; scoring: string; playoffScoring: string; entry?: "player" | "pair"; capacity?: number | null };

function FormatPicker({ catalog, value, onChange }: { catalog: Catalog; value: CatDraft; onChange: (c: CatDraft) => void }) {
  const f = catalog.formats.find((x) => x.id === value.format) ?? catalog.formats[0];
  const families = [...new Set(catalog.formats.map((x) => x.family))];
  const stageDesc = useMemo(() => {
    const cfg = Object.fromEntries(f.params.map((p) => [p.key, value.config[p.key] ?? p.default]));
    const scMain = catalog.scoring[value.scoring]?.label ?? value.scoring;
    const scPo = catalog.scoring[value.playoffScoring]?.label ?? value.playoffScoring;
    return `${f.stagePreview.join(" → ")} · ${cfg.groups ? `${cfg.groups} pools · ` : ""}${cfg.advance ? `Top ${cfg.advance}/pool · ` : ""}${cfg.rounds ? `${cfg.rounds} rounds · ` : ""}${scMain}${f.stagePreview.length > 1 ? ` / Playoffs: ${scPo}` : ""}`;
  }, [f, value, catalog]);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="font-semibold">Category name</span><input className="inp mt-1" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></label>
        <label className="block text-sm"><span className="font-semibold">Format</span>
          <select className="inp mt-1" value={value.format} onChange={(e) => onChange({ ...value, format: e.target.value, config: {}, entry: undefined })}>
            {families.map((fam) => <optgroup key={fam} label={fam}>{catalog.formats.filter((x) => x.family === fam).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
          </select></label>
      </div>
      <div className="border border-line bg-surface/60 px-3 py-2 text-xs dark:border-line-dark dark:bg-surface-dark/60">
        <b>Live blueprint:</b> {stageDesc}
        <p className="muted mt-0.5">{f.summary}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {f.allows && (
          <label className="block text-sm"><span className="font-semibold">Entries are</span>
            <select className="inp mt-1" value={value.entry ?? f.participant} onChange={(e) => onChange({ ...value, entry: e.target.value as "player" | "pair" })}>
              {f.allows.map((a) => <option key={a} value={a}>{a === "player" ? "Singles (one player)" : "Doubles (pairs)"}</option>)}
            </select></label>
        )}
        {f.params.map((p) => (
          <label key={p.key} className="block text-sm"><span className="font-semibold">{p.label}</span>
            {p.type === "number" && <input className="inp mt-1" type="number" min={p.min} max={p.max} value={value.config[p.key] ?? p.default} onChange={(e) => onChange({ ...value, config: { ...value.config, [p.key]: +e.target.value } })} />}
            {p.type === "select" && <select className="inp mt-1" value={value.config[p.key] ?? p.default} onChange={(e) => onChange({ ...value, config: { ...value.config, [p.key]: e.target.value } })}>{p.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
            {p.type === "boolean" && <span className="mt-2 flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={value.config[p.key] ?? p.default} onChange={(e) => onChange({ ...value, config: { ...value.config, [p.key]: e.target.checked } })} /> Yes</span>}
            {p.help && <small className="muted block">{p.help}</small>}
          </label>
        ))}
        <label className="block text-sm"><span className="font-semibold">Capacity (optional)</span>
          <input className="inp mt-1" type="number" min={2} max={512} placeholder="Unlimited" value={value.capacity ?? ""} onChange={(e) => onChange({ ...value, capacity: e.target.value ? +e.target.value : null })} /></label>
        <label className="block text-sm"><span className="font-semibold">Scoring</span>
          <select className="inp mt-1" value={value.scoring} onChange={(e) => onChange({ ...value, scoring: e.target.value })}>{Object.entries(catalog.scoring).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
        {f.stagePreview.length > 1 && (
          <label className="block text-sm"><span className="font-semibold">Playoff scoring</span>
            <select className="inp mt-1" value={value.playoffScoring} onChange={(e) => onChange({ ...value, playoffScoring: e.target.value })}>{Object.entries(catalog.scoring).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
        )}
      </div>
      {f.needsOwners && <p className="text-sm">Team format: after creating, add each team and its captain in <b>Team captains</b>. Captains manage lineups from their player account.</p>}
    </div>
  );
}

function Builder({ catalog, initialFormat, say, done }: { catalog: Catalog; initialFormat: string | null; say: (m: string) => void; done: (code: string) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [t, setT] = useState({ name: "", start: today, end: today, venue: "Flexon Arena, Salt Lake", courts: 4, fee: 0, status: "upcoming", approval: "auto", when_full: "waitlist", reg_open: "", reg_close: "", rules: "" });
  const blank = (fmt = initialFormat || "pools_single_elim"): CatDraft => ({ name: "Open Category", format: fmt, config: {}, scoring: "so11bo1", playoffScoring: "so11bo3", capacity: null });
  const [cats, setCats] = useState<CatDraft[]>(() => [blank(initialFormat || "pools_single_elim")]);
  const [busy, setBusy] = useState(false);
  const [questions, setQuestions] = useState<FormField[]>([]);

  useEffect(() => {
    if (initialFormat) setCats((prev) => [{ ...prev[0], format: initialFormat, config: {} }, ...prev.slice(1)]);
  }, [initialFormat]);

  return (
    <form className="space-y-6" onSubmit={async (e) => {
      e.preventDefault();
      const qErr = checkQuestions(questions); if (qErr) { say(qErr); return; }
      setBusy(true);
      try {
        const r = await api("console/tournaments", {
          ...t,
          form_fields: questions.map((q) => ({ ...q, label: q.label.trim() })),
          reg_open: t.reg_open || null,
          reg_close: t.reg_close || null,
          rules: t.rules || undefined,
          categories: cats,
        });
        say("Tournament created"); done(r.code);
      } catch (x) { say((x as Error).message); }
      setBusy(false);
    }}>
      <h1>New tournament</h1>
      <section className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-sm sm:col-span-2"><span className="font-semibold">Name</span><input required className="inp mt-1" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></label>
        <label className="block text-sm"><span className="font-semibold">Start</span><input type="date" className="inp mt-1" value={t.start} onChange={(e) => setT({ ...t, start: e.target.value })} /></label>
        <label className="block text-sm"><span className="font-semibold">End</span><input type="date" className="inp mt-1" value={t.end} onChange={(e) => setT({ ...t, end: e.target.value })} /></label>
        <label className="block text-sm sm:col-span-2"><span className="font-semibold">Venue</span><input className="inp mt-1" value={t.venue} onChange={(e) => setT({ ...t, venue: e.target.value })} /></label>
        <label className="block text-sm"><span className="font-semibold">Courts</span><input type="number" min={1} max={64} className="inp mt-1" value={t.courts} onChange={(e) => setT({ ...t, courts: +e.target.value })} /></label>
        <label className="block text-sm"><span className="font-semibold">Entry fee (₹)</span><input type="number" min={0} className="inp mt-1" value={t.fee} onChange={(e) => setT({ ...t, fee: +e.target.value })} /></label>
        <label className="block text-sm"><span className="font-semibold">Publish as</span><select className="inp mt-1" value={t.status} onChange={(e) => setT({ ...t, status: e.target.value })}><option value="draft">Draft (hidden)</option><option value="upcoming">Upcoming (entries open)</option><option value="live">Live</option></select></label>
        <label className="block text-sm"><span className="font-semibold">Entry approval</span><select className="inp mt-1" value={t.approval} onChange={(e) => setT({ ...t, approval: e.target.value })}><option value="auto">Automatic</option><option value="manual">Manual review</option></select></label>
        <label className="block text-sm"><span className="font-semibold">When full</span><select className="inp mt-1" value={t.when_full} onChange={(e) => setT({ ...t, when_full: e.target.value })}><option value="waitlist">Waitlist</option><option value="close">Close entries</option></select></label>
        <label className="block text-sm"><span className="font-semibold">Entries close (optional)</span><input type="date" className="inp mt-1" value={t.reg_close} onChange={(e) => setT({ ...t, reg_close: e.target.value })} /></label>
        <label className="block text-sm sm:col-span-2 lg:col-span-4"><span className="font-semibold">Rules / notes (optional)</span><textarea rows={2} className="inp mt-1" value={t.rules} onChange={(e) => setT({ ...t, rules: e.target.value })} /></label>
      </section>
      {cats.map((c, i) => (
        <section key={i} className="card space-y-2">
          <div className="flex justify-between"><b>Category {i + 1}</b>{cats.length > 1 && <button type="button" className="text-sm underline" onClick={() => setCats(cats.filter((_, k) => k !== i))}>Remove</button>}</div>
          <FormatPicker catalog={catalog} value={c} onChange={(v) => setCats(cats.map((x, k) => (k === i ? v : x)))} />
        </section>
      ))}
      <div className="flex gap-2"><button type="button" className="btn-sec" onClick={() => setCats([...cats, { ...blank(), name: `Category ${cats.length + 1}` }])}>+ Add category</button></div>
      <section className="card space-y-3"><h2>Registration form</h2><QuestionsEditor value={questions} onChange={setQuestions} /></section>
      <div className="flex justify-end"><button className="btn" disabled={busy || !t.name}>Create tournament</button></div>
    </form>
  );
}

// ------------------------------------------------------------------ manage one tournament
function Manage({ code, say, catalog, go }: { code: string; say: (m: string) => void; catalog: Catalog | null; go: (t: Tab, c?: string) => void }) {
  const { data: d, setData } = useLive<Detail & { entries: any[]; teams: any[]; players: Player[] }>(`/api/console/tournaments/${code}`, 6000);
  const [cat, setCat] = useState<string | null>(null);
  const [view, setView] = useState<"draw" | "entries" | "teams" | "settings" | "tournament">("draw");
  const [pick, setPick] = useState<M | null>(null);
  const [createMatchFor, setCreateMatchFor] = useState<StageT | null>(null);
  const [groupEditFor, setGroupEditFor] = useState<StageT | null>(null);
  const [stageEditFor, setStageEditFor] = useState<StageT | null>(null);
  const [tieModalFor, setTieModalFor] = useState<{ stage: StageT; tie?: Detail["ties"][number] | null } | null>(null);
  const [addCatOpen, setAddCatOpen] = useState(false);

  const reload = async () => setData(await api(`console/tournaments/${code}`));
  const run = async (f: () => Promise<unknown>, msg: string) => { try { await f(); say(msg); await reload(); } catch (e) { say((e as Error).message); } };
  if (!d) return <p className="muted">Loading…</p>;
  const c = d.categories.find((x) => x.id === cat) ?? d.categories[0];
  const stages = d.stages.filter((s) => s.category_id === c?.id).sort((a, b) => a.seq - b.seq);

  return (
    <div className="space-y-4">
      <a href="#tournaments" className="text-sm underline">← All tournaments</a>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1>{d.tournament.name}</h1><p className="muted text-sm">{d.tournament.venue} · {d.tournament.start_date} · {d.tournament.courts} courts · status <b>{d.tournament.status}</b></p></div>
        <div className="flex flex-wrap items-center gap-2"><a className="btn-sec" href={`/t/${code}`} target="_blank">Public page ↗</a>
          <label className="flex min-h-11 items-center gap-2 px-2 text-sm" title="Test or demo events are hidden from team-captain and registration pickers"><input type="checkbox" checked={!!d.tournament.is_test} onChange={(e) => run(() => api(`console/tournaments/${code}`, { is_test: e.target.checked }, "PATCH"), e.target.checked ? "Marked as test / demo" : "Marked as a real tournament")} />Test / demo</label>
          {(["draft", "upcoming", "live", "done"] as const).filter((s) => s !== d.tournament.status).slice(0, 2).map((s) => <button key={s} className="btn-sec" onClick={() => run(() => api(`console/tournaments/${code}`, { status: s }, "PATCH"), `Status: ${s}`)}>Mark {s}</button>)}</div>
      </div>

      <SchedulePanel code={code} start={d.tournament.start_date} run={run} />
      <RegistrationFormPanel code={code} fields={(d.tournament.form_fields ?? []) as FormField[]} run={run} />

      <div className="flex flex-wrap items-center gap-2">
        <nav className="flex flex-1 gap-2 overflow-x-auto">
          {d.categories.map((x) => <button key={x.id} onClick={() => setCat(x.id)} aria-pressed={x.id === c?.id} className={`shrink-0 border px-3 py-2 text-left text-sm ${x.id === c?.id ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"}`}><b className="block">{x.name}</b><span className="text-xs opacity-75">{x.format?.name}</span></button>)}
        </nav>
        {catalog && <button className="btn-sec text-xs" onClick={() => setAddCatOpen((v) => !v)}>+ Add category</button>}
      </div>

      {addCatOpen && catalog && <AddCategoryPanel code={code} catalog={catalog} run={run} close={() => setAddCatOpen(false)} />}

      <div className="flex gap-4 overflow-x-auto border-b border-line text-sm font-semibold dark:border-line-dark">
        {(["draw", "entries", "teams", "settings", "tournament"] as const)
          .filter((v) => v !== "teams" || c?.participant === "team")
          .map((v) => (
            <button key={v} onClick={() => setView(v)} className={`shrink-0 border-b-2 py-2 ${view === v ? "border-court text-court" : "border-transparent muted"}`}>
              {v === "draw" ? "Draw & matches" : v === "settings" ? "Category format" : v === "tournament" ? "Tournament & courts" : v === "entries" ? "Entries" : "Teams"}
            </button>
          ))}
      </div>

      {c && view === "draw" && (
        <div className="space-y-4">
          {stages.map((s) => (
            <StagePanel
              key={s.id} d={d} s={s} run={run}
              onPick={setPick}
              onAddMatch={() => setCreateMatchFor(s)}
              onEditGroups={() => setGroupEditFor(s)}
              onEditStage={() => setStageEditFor(s)}
              onAddTie={() => setTieModalFor({ stage: s })}
              onEditTie={(tie) => setTieModalFor({ stage: s, tie })}
            />
          ))}
          <AddStageBar categoryId={c.id} run={run} />
        </div>
      )}
      {c && view === "entries" && <Entries d={d} cat={c} run={run} />}
      {c && view === "teams" && <Teams d={d} code={code} run={run} />}
      {c && view === "settings" && catalog && <FormatSettings c={c} catalog={catalog} run={run} />}
      {view === "tournament" && <TournamentOverridePanel d={d} code={code} run={run} onDeleted={() => go("tournaments")} />}

      {pick && <MatchOverrideSheet m={pick} d={d} api={api} close={() => setPick(null)} run={run} />}
      {createMatchFor && <CreateMatchModal stage={createMatchFor} d={d} api={api} close={() => setCreateMatchFor(null)} run={run} />}
      {groupEditFor && <GroupEditorModal stage={groupEditFor} d={d} api={api} close={() => setGroupEditFor(null)} run={run} />}
      {stageEditFor && <StageOverrideModal stage={stageEditFor} d={d} api={api} close={() => setStageEditFor(null)} run={run} />}
      {tieModalFor && <TieModal stage={tieModalFor.stage} tie={tieModalFor.tie} d={d} api={api} close={() => setTieModalFor(null)} run={run} />}
    </div>
  );
}

function AddCategoryPanel({ code, catalog, run, close }: { code: string; catalog: Catalog; run: (f: () => Promise<unknown>, m: string) => void; close: () => void }) {
  const [v, setV] = useState<CatDraft>({ name: "New category", format: "single_elim", config: {}, scoring: "so11bo1", playoffScoring: "so11bo3", capacity: null });
  return (
    <section className="card space-y-3 border-court">
      <div className="flex justify-between"><b>Add category to tournament</b><button type="button" onClick={close} className="text-sm underline">Cancel</button></div>
      <FormatPicker catalog={catalog} value={v} onChange={setV} />
      <div className="flex justify-end"><button className="btn" onClick={() => run(async () => { await api("console/categories", { tournament: code, ...v }); close(); }, "Category added")}>Create category</button></div>
    </section>
  );
}

function AddStageBar({ categoryId, run }: { categoryId: string; run: (f: () => Promise<unknown>, m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "Custom stage", kind: "single_elim", scoring: "so11bo3" });
  const STAGES = ["round_robin", "single_elim", "double_elim", "compass", "consolation", "swiss", "king_court", "shootout", "rotating", "americano", "mexicano", "ladder", "team_ties"];
  if (!open) return <button className="btn-sec text-xs" onClick={() => setOpen(true)}>+ Add manual stage outside format</button>;
  return (
    <div className="card flex flex-wrap items-end gap-2 text-sm">
      <label className="flex-1">Stage name<input className="inp mt-1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>Kind<select className="inp mt-1" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{STAGES.map((k) => <option key={k}>{k}</option>)}</select></label>
      <button className="btn" onClick={() => run(async () => { await api("console/stages", { category: categoryId, ...f }); setOpen(false); }, "Custom stage added")}>Add stage</button>
      <button className="btn-sec" onClick={() => setOpen(false)}>Cancel</button>
    </div>
  );
}

const ROUND_KINDS = ["swiss", "king_court", "shootout", "rotating", "americano", "mexicano"];
function StagePanel({
  d, s, run, onPick, onAddMatch, onEditGroups, onEditStage, onAddTie, onEditTie,
}: {
  d: Detail & { entries: any[] }; s: StageT; run: (f: () => Promise<unknown>, m: string) => void;
  onPick: (m: M) => void; onAddMatch: () => void; onEditGroups: () => void; onEditStage: () => void;
  onAddTie: () => void; onEditTie: (tie: Detail["ties"][number]) => void;
}) {
  const ms = d.matches.filter((m) => m.stage_id === s.id);
  const playable = ms.filter((m) => m.status !== "done" && m.status !== "walkover" && m.status !== "cancelled").length;
  const [ch, setCh] = useState({ c: "", d: "" });
  const ladder: string[] = s.state?.ladder ?? [];
  const ename = new Map(d.entries.map((e: any) => [e.id, e.display_name]));
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2>{s.seq}. {s.name}</h2>
        <span className="tag bg-surface dark:bg-surface-dark">{s.kind.replace("_", " ")}</span>
        <span className="muted text-sm">{ms.length} matches · {playable} to play · {s.scoring.type === "rally" ? "rally" : "side-out"} to {s.scoring.to}{s.scoring.bo > 1 ? `, bo${s.scoring.bo}` : ""}</span>
        <span className="flex-1" />
        {(s.kind === "round_robin" || s.kind === "team_ties") && <button className="btn-sec text-xs" onClick={onEditGroups}>Manage pools</button>}
        {s.kind === "team_ties" && <button className="btn-sec text-xs" onClick={onAddTie}>+ Custom tie</button>}
        <button className="btn-sec text-xs" onClick={onAddMatch}>+ Custom match</button>
        <button className="btn-sec text-xs" onClick={onEditStage}>Edit stage</button>
        <button className="btn-sec" onClick={() => { if (!ms.length || confirm("Regenerate this stage? Unplayed matches are replaced.")) run(() => api(`console/stages/${s.id}`, { action: "generate" }), ms.length ? "Stage regenerated" : "Draw made"); }}>{ms.length ? "Regenerate" : s.seq > 1 ? "Seed from previous stage" : "Make the draw"}</button>
        {(ROUND_KINDS.includes(s.kind) || (s.kind === "team_ties" && s.config.knockout)) && ms.length > 0 && <button className="btn" onClick={() => run(() => api(`console/stages/${s.id}`, { action: "next" }), "Next round created")}>Next round</button>}
      </div>
      {s.kind === "ladder" && ladder.length > 0 && (
        <div className="flex flex-wrap items-end gap-2 text-sm">
          <label>Challenger <select className="inp" value={ch.c} onChange={(e) => setCh({ ...ch, c: e.target.value })}><option value="">Pick</option>{ladder.map((id, i) => <option key={id} value={id}>#{i + 1} {ename.get(id)}</option>)}</select></label>
          <label>Defender <select className="inp" value={ch.d} onChange={(e) => setCh({ ...ch, d: e.target.value })}><option value="">Pick</option>{ladder.map((id, i) => <option key={id} value={id}>#{i + 1} {ename.get(id)}</option>)}</select></label>
          <button className="btn" disabled={!ch.c || !ch.d} onClick={() => run(() => api(`console/stages/${s.id}`, { action: "challenge", challenger: ch.c, defender: ch.d }), "Challenge created")}>Create challenge</button>
        </div>
      )}
      <StageView d={d} stage={s} onPick={onPick} onEditTie={onEditTie} />
    </section>
  );
}

function Entries({ d, cat, run }: { d: Detail & { entries: any[]; teams: any[]; players: Player[] }; cat: Detail["categories"][number]; run: (f: () => Promise<unknown>, m: string) => void }) {
  const entries = d.entries.filter((e: any) => e.category_id === cat.id);
  const n = cat.participant === "player" ? 1 : 2;
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const used = new Set(entries.flatMap((e: any) => [e.player1_id, e.player2_id]));
  const players = d.players.filter((p) => !used.has(p.id) && p.full_name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card">
        <h3 className="mb-2 font-bold">Entries ({entries.length})</h3>
        <table className="w-full text-sm"><thead><tr className="muted text-left text-xs"><th>Seed</th><th>Entry</th><th>Status</th><th /></tr></thead>
          <tbody>{entries.map((e: any) => (
            <tr key={e.id} className="border-t border-line dark:border-line-dark">
              <td className="py-1"><input aria-label="Seed" className="inp w-16" type="number" min={1} defaultValue={e.seed ?? ""} onBlur={(x) => x.target.value !== String(e.seed ?? "") && run(() => api("console/entries", { id: e.id, seed: x.target.value ? +x.target.value : null }, "PATCH"), "Seed saved")} /></td>
              <td>{e.display_name}</td>
              <td><select className="inp" value={e.status} onChange={(x) => run(() => api("console/entries", { id: e.id, status: x.target.value }, "PATCH"), "Status saved")}>{["confirmed", "review", "waitlist", "withdrawn", "rejected"].map((s) => <option key={s}>{s}</option>)}</select></td>
              <td><button className="text-xs underline" onClick={() => confirm(`Remove ${e.display_name}?`) && run(() => api("console/entries", { id: e.id }, "DELETE"), "Entry removed")}>Remove</button></td>
            </tr>))}</tbody></table>
        {!entries.length && <p className="muted text-sm">No entries yet.</p>}
      </section>
      <section className="card space-y-2">
        <h3 className="font-bold">Add {cat.participant === "team" ? "a team" : n === 1 ? "a player" : "a pair"}</h3>
        {cat.participant === "team" ? (
          <div className="space-y-2">{d.teams.filter((t: any) => !entries.some((e: any) => e.team_id === t.id)).map((t: any) => (
            <div key={t.id} className="flex items-center justify-between border border-line px-3 py-2 dark:border-line-dark"><span>{t.name} <span className="muted text-xs">({t.team_players.length} players)</span></span>
              <button className="btn-sec" onClick={() => run(() => api("console/entries", { category: cat.id, team: t.id }), "Team entered")}>Enter</button></div>))}
            <p className="muted text-sm">Create teams in the Teams tab first.</p></div>
        ) : (
          <>
            <input className="inp" placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="max-h-72 space-y-1 overflow-y-auto">{players.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id].slice(-n) : sel.filter((x) => x !== p.id))} />{p.full_name} <span className="muted">({p.gender}, {Number(p.rating).toFixed(2)})</span></label>))}</div>
            <button className="btn w-full" disabled={sel.length !== n} onClick={() => run(async () => { await api("console/entries", { category: cat.id, players: sel }); setSel([]); }, "Entry added")}>Add entry</button>
          </>
        )}
      </section>
    </div>
  );
}

function Teams({ d, code, run }: { d: Detail & { teams: any[]; players: Player[] }; code: string; run: (f: () => Promise<unknown>, m: string) => void }) {
  const [users, setUsers] = useState<User[]>([]);
  useEffect(() => { api<{ users: User[] }>("admin/users").then((r) => setUsers(r.users)).catch(() => {}); }, []);
  const [name, setName] = useState("");
  const pname = new Map(d.players.map((p) => [p.id, p.full_name]));
  return (
    <div className="space-y-4">
      <form className="card flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("console/teams", { tournament: code, name }); setName(""); }, "Team created"); }}>
        <label className="block flex-1 text-sm"><span className="font-semibold">New team</span><input className="inp mt-1" value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn" disabled={name.length < 2}>Create team</button>
      </form>
      <div className="grid gap-3 lg:grid-cols-2">{d.teams.map((t: any) => {
        const members: string[] = t.team_players.map((x: any) => x.player_id);
        return (
          <section key={t.id} className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2"><b>{t.name}</b><CaptainBadge t={t} /></div>
            <label className="block text-sm">Team captain <span className="muted text-xs">(a player, upgraded for this tournament only)</span>
              <select className="inp mt-1" value={t.owner_profile ?? ""} onChange={(e) => run(() => api("console/teams", { id: t.id, ownerUserId: e.target.value || null }, "PATCH"), e.target.value ? "Player upgraded to team captain" : "Captain removed")}>
                <option value="">No captain</option>{users.filter((u) => ["team_owner", "player"].includes(u.role)).map((u) => <option key={u.id} value={u.id}>{u.name || u.email}{u.role === "team_owner" ? " (captain)" : ""}</option>)}
              </select></label>
            {t.owner_profile && (
              <div className="flex flex-wrap items-end gap-2 text-sm">
                <label className="min-w-0 flex-1">Access until <span className="muted text-xs">(blank = until removed)</span>
                  <input type="datetime-local" className="inp mt-1" defaultValue={t.owner_until ? toLocalInput(t.owner_until) : ""} key={t.owner_until ?? "none"}
                    onBlur={(e) => { const v = e.target.value ? new Date(e.target.value).toISOString() : null; if (v !== (t.owner_until ? new Date(t.owner_until).toISOString() : null)) run(() => api("console/teams", { id: t.id, ownerUntil: v }, "PATCH"), v ? "Captain access end set" : "Captain access has no end date"); }} /></label>
                <label className="flex min-h-11 items-center gap-1.5 text-xs"><input type="checkbox" checked={t.owner_access} onChange={(e) => run(() => api("console/teams", { id: t.id, access: e.target.checked }, "PATCH"), e.target.checked ? "Captain access resumed" : "Captain access paused")} />Access on</label>
                <button className="btn-sec min-h-11 text-xs" onClick={() => confirm("Remove the team captain? They keep their player account.") && run(() => api("console/teams", { id: t.id, ownerUserId: null }, "PATCH"), "Captain removed")}>Remove captain</button>
              </div>
            )}
            <p className="text-sm"><b>Squad ({members.length}):</b> {members.map((id) => pname.get(id)).join(", ") || "none"}</p>
            <details><summary className="cursor-pointer text-sm underline">Edit squad</summary>
              <div className="mt-2 grid max-h-60 grid-cols-2 gap-1 overflow-y-auto text-sm">{d.players.map((p) => (
                <label key={p.id} className="flex items-center gap-1"><input type="checkbox" checked={members.includes(p.id)} onChange={(e) => run(() => api("console/teams", { id: t.id, players: e.target.checked ? [...members, p.id] : members.filter((x) => x !== p.id) }, "PATCH"), "Squad saved")} />{p.full_name} ({p.gender})</label>))}</div></details>
            <button className="text-xs underline" onClick={() => confirm(`Delete ${t.name}?`) && run(() => api("console/teams", { id: t.id }, "DELETE"), "Team deleted")}>Delete team</button>
          </section>
        );
      })}</div>
    </div>
  );
}

function FormatSettings({ c, catalog, run }: { c: Detail["categories"][number] & { format_config?: any }; catalog: Catalog; run: (f: () => Promise<unknown>, m: string) => void }) {
  const [v, setV] = useState<CatDraft>({ name: c.name, format: c.format_id, config: c.format_config ?? {}, scoring: "so11bo1", playoffScoring: "so11bo3", entry: c.participant === "team" ? undefined : (c.participant as "player" | "pair"), capacity: c.capacity ?? null });
  const [force, setForce] = useState(false);
  return (
    <div className="card space-y-3">
      <p className="text-sm">Edit this category's name, capacity, or format. Use <b>Force override</b> if matches have already started and you want to rebuild from scratch.</p>
      <FormatPicker catalog={catalog} value={v} onChange={setV} />
      <label className="flex items-center gap-2 text-xs text-live">
        <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
        Force override even if matches have started (deletes existing matches & stages in this category)
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-sec" onClick={() => run(() => api(`console/categories/${c.id}`, { name: v.name, capacity: v.capacity ?? null }, "PATCH"), "Name & capacity saved")}>Save name & capacity</button>
        <button className="btn" onClick={() => run(async () => { await api(`console/categories/${c.id}`, { name: v.name, capacity: v.capacity ?? null }, "PATCH"); await api(`console/categories/${c.id}`, { format: v.format, config: v.config, scoring: v.scoring, playoffScoring: v.playoffScoring, entry: v.entry, force }, "PUT"); }, "Format applied")}>Apply format</button>
        <button className="btn-sec text-live" onClick={() => confirm("Delete this category?") && run(() => api(`console/categories/${c.id}${force ? "?force=1" : ""}`, undefined, "DELETE"), "Category deleted")}>Delete category</button>
      </div>
    </div>
  );
}

function TournamentOverridePanel({ d, code, run, onDeleted }: { d: Detail & { players: Player[]; teams: any[] }; code: string; run: (f: () => Promise<unknown>, m: string) => void; onDeleted: () => void }) {
  const t = d.tournament;
  const [f, setF] = useState({
    name: t.name, venue: t.venue, start_date: t.start_date, end_date: t.end_date, courts: t.courts,
    fee: (t.fee_paise ?? 0) / 100, status: t.status, approval: t.approval ?? "auto", when_full: t.when_full ?? "waitlist",
    reg_open: t.reg_open ?? "", reg_close: t.reg_close ?? "", rules: t.rules ?? "",
  });
  const [champCat, setChampCat] = useState(d.categories[0]?.name ?? "");
  const [champPlayers, setChampPlayers] = useState<string[]>([]);
  const [courtDraft, setCourtDraft] = useState<Record<number, { referee: string; stream: string; pin: string }>>(() =>
    Object.fromEntries(d.courts.map((c) => [c.number, { referee: c.referee_name ?? "", stream: c.stream_url ?? "", pin: "" }])),
  );

  return (
    <div className="space-y-6">
      <section className="card space-y-3 text-sm">
        <h3 className="font-bold">Tournament details & overrides</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="sm:col-span-2">Name<input className="inp mt-1" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="sm:col-span-2">Venue<input className="inp mt-1" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>
          <label>Start<input type="date" className="inp mt-1" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></label>
          <label>End<input type="date" className="inp mt-1" value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></label>
          <label>Courts<input type="number" min={1} max={64} className="inp mt-1" value={f.courts} onChange={(e) => setF({ ...f, courts: +e.target.value })} /></label>
          <label>Entry fee (₹)<input type="number" min={0} className="inp mt-1" value={f.fee} onChange={(e) => setF({ ...f, fee: +e.target.value })} /></label>
          <label>Status<select className="inp mt-1" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{["draft", "upcoming", "live", "done", "cancelled"].map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Approval<select className="inp mt-1" value={f.approval} onChange={(e) => setF({ ...f, approval: e.target.value })}><option value="auto">Automatic</option><option value="manual">Manual review</option></select></label>
          <label>Entries open<input type="date" className="inp mt-1" value={f.reg_open} onChange={(e) => setF({ ...f, reg_open: e.target.value })} /></label>
          <label>Entries close<input type="date" className="inp mt-1" value={f.reg_close} onChange={(e) => setF({ ...f, reg_close: e.target.value })} /></label>
          <label className="sm:col-span-2 lg:col-span-4">Rules<textarea rows={2} className="inp mt-1" value={f.rules} onChange={(e) => setF({ ...f, rules: e.target.value })} /></label>
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <button className="btn-sec text-live" onClick={() => confirm(`Delete tournament "${t.name}" permanently?`) && run(async () => { await api(`console/tournaments/${code}`, undefined, "DELETE"); onDeleted(); }, "Tournament deleted")}>Delete tournament</button>
          <button className="btn" onClick={() => run(() => api(`console/tournaments/${code}`, { ...f, reg_open: f.reg_open || null, reg_close: f.reg_close || null, rules: f.rules || null }, "PATCH"), "Tournament saved")}>Save tournament settings</button>
        </div>
      </section>

      <section className="card space-y-3 text-sm">
        <h3 className="font-bold">Courts, Referees, Stream links & PINs</h3>
        <div className="space-y-2">
          {Array.from({ length: t.courts }, (_, idx) => idx + 1).map((num) => {
            const cur = courtDraft[num] ?? { referee: "", stream: "", pin: "" };
            return (
              <div key={num} className="grid items-end gap-2 border-t border-line pt-2 sm:grid-cols-5 dark:border-line-dark">
                <b className="self-center">Court {num}</b>
                <input className="inp" placeholder="Referee name" value={cur.referee} onChange={(e) => setCourtDraft({ ...courtDraft, [num]: { ...cur, referee: e.target.value } })} />
                <input className="inp sm:col-span-2" placeholder="YouTube live stream URL" value={cur.stream} onChange={(e) => setCourtDraft({ ...courtDraft, [num]: { ...cur, stream: e.target.value } })} />
                <div className="flex gap-1">
                  <input className="inp w-24" maxLength={4} placeholder="4-digit PIN" value={cur.pin} onChange={(e) => setCourtDraft({ ...courtDraft, [num]: { ...cur, pin: e.target.value } })} />
                  <button className="btn-sec text-xs" onClick={() => run(() => api("courts", { tournament: code, court: num, referee: cur.referee || undefined, stream: cur.stream, ...(cur.pin ? { pin: cur.pin } : {}) }, "PATCH"), `Court ${num} saved`)}>Save</button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card space-y-3 text-sm">
        <h3 className="font-bold">Manual Champions Override</h3>
        {(d.champions ?? []).length > 0 && (
          <div className="space-y-1">
            {d.champions!.map((ch) => (
              <div key={ch.id} className="flex items-center justify-between border border-line px-3 py-1.5 dark:border-line-dark">
                <span><b>{ch.category}:</b> {ch.teamName || ch.names.join(" / ")}</span>
                <button className="text-xs text-live underline" onClick={() => run(() => api("console/champions", { tournament: code, category: ch.category }, "DELETE"), "Champion removed")}>Remove</button>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label>Category<input className="inp mt-1" value={champCat} onChange={(e) => setChampCat(e.target.value)} /></label>
          <label className="flex-1">Players (select 1 or 2)
            <select multiple size={3} className="inp mt-1 h-auto" value={champPlayers} onChange={(e) => setChampPlayers([...e.target.selectedOptions].map((o) => o.value).slice(0, 2))}>
              {d.players.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </label>
          <button className="btn" disabled={!champCat || !champPlayers.length} onClick={() => run(() => api("console/champions", { tournament: code, category: champCat, players: champPlayers }), "Champion saved")}>Set champion</button>
        </div>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ users & logins
const ROLES = ["player", "team_owner", "referee", "admin"];
function Users({ say }: { say: (m: string) => void }) {
  const [list, setList] = useState<User[] | null>(null);
  const [q, setQ] = useState(""), [role, setRole] = useState("");
  const [edit, setEdit] = useState<User | "new" | null>(null);
  const load = useCallback(() => api<{ users: User[] }>("admin/users").then((r) => setList(r.users)).catch((e) => say(e.message)), [say]);
  useEffect(() => { load(); }, [load]);
  const rows = useMemo(() => (list ?? []).filter((u) => (!role || u.role === role) && (!q || [u.name, u.email, u.phone].some((x) => x?.toLowerCase().includes(q.toLowerCase())))), [list, q, role]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2"><h1 className="flex-1">Users & logins</h1>
        <input className="inp w-56" placeholder="Search name, email, mobile" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="inp w-40" value={role} onChange={(e) => setRole(e.target.value)}><option value="">All roles</option>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        <button className="btn" onClick={() => setEdit("new")}>+ New login</button></div>
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="muted text-left text-xs"><th className="py-1">Name</th><th>Login</th><th>Role</th><th>Linked</th><th>Last sign-in</th><th /></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id} className={`border-t border-line dark:border-line-dark ${u.disabled ? "opacity-50" : ""}`}>
            <td className="py-2">{u.name || "—"}</td><td>{u.email}{u.phone && <span className="muted block text-xs">{u.phone}</span>}</td>
            <td><span className="tag bg-surface dark:bg-surface-dark">{u.role}</span>{u.disabled && <span className="tag ml-1 bg-live text-white">disabled</span>}</td>
            <td className="text-xs">{u.player && `Player: ${u.player.full_name}`}{u.teams.map((t) => <span key={t.id} className="block">Owner: {t.name}</span>)}</td>
            <td className="text-xs">{u.lastSignIn ? new Date(u.lastSignIn).toLocaleString("en-IN") : "never"}</td>
            <td><button className="text-xs underline" onClick={() => setEdit(u)}>Edit</button></td>
          </tr>))}</tbody></table></div>
      {list === null && <p className="muted">Loading…</p>}
      {edit && <UserSheet u={edit === "new" ? null : edit} close={() => setEdit(null)} done={(m) => { say(m); setEdit(null); load(); }} />}
    </div>
  );
}

function UserSheet({ u, close, done }: { u: User | null; close: () => void; done: (m: string) => void }) {
  const [f, setF] = useState({ name: u?.name ?? "", email: u?.email ?? "", phone: u?.phone ?? "", role: u?.role ?? "player", password: "", gender: "X" });
  const [err, setErr] = useState("");
  const gen = () => { const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const b = crypto.getRandomValues(new Uint8Array(14)); setF({ ...f, password: [...b].map((x) => a[x % a.length]).join("") + "#7" }); };
  const submit = async () => {
    setErr("");
    try {
      if (u) await api(`admin/users/${u.id}`, { name: f.name || undefined, email: f.email && f.email !== u.email ? f.email : undefined, phone: f.phone !== (u.phone ?? "") ? f.phone || null : undefined, role: f.role !== u.role ? f.role : undefined, password: f.password || undefined }, "PATCH");
      else await api("admin/users", { name: f.name, email: f.email || undefined, phone: f.phone || undefined, role: f.role, password: f.password || undefined, gender: f.gender });
      done(u ? "Login updated" : `Login created${f.password ? `. Password: ${f.password}` : ""}`);
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/50 sm:items-center" onClick={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" className="w-full max-w-md space-y-3 bg-white p-5 dark:bg-[#17191a]">
        <h3 className="text-lg font-bold">{u ? "Edit login" : "New login"}</h3>
        <input className="inp" placeholder="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="inp" type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className="inp" placeholder="Mobile (10 digits, optional)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <select className="inp" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        {!u && (f.role === "player" || f.role === "team_owner") && <select className="inp" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}><option value="M">Man</option><option value="F">Woman</option><option value="X">Other</option></select>}
        <div className="flex gap-2"><input className="inp" placeholder={u ? "New password (leave blank to keep)" : "Password (blank = code login only)"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><button type="button" className="btn-sec" onClick={gen}>Generate</button></div>
        {err && <p className="text-sm text-live">{err}</p>}
        <div className="flex flex-wrap gap-2">
          {u && <button className="btn-sec" onClick={async () => { try { await api(`admin/users/${u.id}`, { disabled: !u.disabled }, "PATCH"); done(u.disabled ? "Login enabled" : "Login disabled"); } catch (e) { setErr((e as Error).message); } }}>{u.disabled ? "Enable" : "Disable"}</button>}
          {u && <button className="btn-sec" onClick={async () => { if (!confirm(`Delete ${u.email ?? u.phone}? This cannot be undone.`)) return; try { await api(`admin/users/${u.id}`, undefined, "DELETE"); done("Login deleted"); } catch (e) { setErr((e as Error).message); } }}>Delete</button>}
          <span className="flex-1" /><button className="btn-sec" onClick={close}>Cancel</button><button className="btn" onClick={submit}>Save</button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ players
function Players({ say }: { say: (m: string) => void }) {
  const [list, setList] = useState<Player[]>([]);
  const [f, setF] = useState({ name: "", gender: "M", rating: 3.5, locality: "", phone: "" });
  const load = useCallback(() => api<{ players: Player[] }>("console/players").then((r) => setList(r.players)), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="space-y-4">
      <h1>Players ({list.length})</h1>
      <form className="card grid gap-2 sm:grid-cols-6" onSubmit={async (e) => { e.preventDefault(); try { await api("console/players", { ...f, phone: f.phone || undefined }); say("Player added"); setF({ ...f, name: "", phone: "" }); load(); } catch (x) { say((x as Error).message); } }}>
        <input className="inp sm:col-span-2" placeholder="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="inp" placeholder="Mobile (optional)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <select className="inp" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}><option value="M">Man</option><option value="F">Woman</option><option value="X">Other</option></select>
        <input className="inp" type="number" step="0.05" min={1} max={8} value={f.rating} onChange={(e) => setF({ ...f, rating: +e.target.value })} aria-label="Rating" />
        <button className="btn" disabled={f.name.length < 2}>Add player</button>
      </form>
      <table className="w-full text-sm"><thead><tr className="muted text-left text-xs"><th className="py-1">Name</th><th>Gender</th><th>Rating</th><th>Mobile</th><th>Played</th><th>Won</th><th>Login</th></tr></thead>
        <tbody>{list.map((p) => (
          <tr key={p.id} className="border-t border-line dark:border-line-dark"><td className="py-1.5">{p.full_name}</td><td>{p.gender}</td>
            <td><input aria-label="Rating" className="inp w-20" type="number" step="0.05" defaultValue={Number(p.rating)} onBlur={(e) => Number(e.target.value) !== Number(p.rating) && api("console/players", { id: p.id, rating: +e.target.value }, "PATCH").then(() => say("Rating saved"))} /></td>
            <td className="text-xs">{p.phone || "—"}{p.phone_verified_at && <span className="ml-1 text-pitch">✓</span>}</td>
            <td>{p.played}</td><td>{p.won}</td><td>{p.profile_id ? "yes" : "—"}</td></tr>))}</tbody></table>
    </div>
  );
}

function SchedulePanel({ code, start, run }: { code: string; start: string; run: (f: () => Promise<unknown>, m: string) => void }) {
  const [f, setF] = useState({ date: start, start: "09:00", end: "21:00", minutes: 30 });
  const [open, setOpen] = useState(false);
  return (
    <details className="card" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer font-semibold">Schedule matches on courts</summary>
      <div className="mt-3 flex flex-wrap items-end gap-3 text-sm">
        <label>Day 1<input type="date" className="inp mt-1" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label>First match<input type="time" className="inp mt-1" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
        <label>Last finish<input type="time" className="inp mt-1" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
        <label>Minutes a match<input type="number" min={10} max={180} className="inp mt-1 w-24" value={f.minutes} onChange={(e) => setF({ ...f, minutes: +e.target.value })} /></label>
        <button className="btn" onClick={() => run(async () => {
          const r = await api(`tournaments/${code}/schedule`, f);
          if (r.pastTournamentEnd) throw new Error(`Scheduled ${r.scheduled} matches, but play runs past the tournament end date. Add courts or days.`);
        }, "Matches scheduled across the courts")}>Schedule all unplayed matches</button>
      </div>
      <p className="muted mt-2 text-xs">Bracket rounds wait for the matches that feed them, no player is on two courts at once, and team ties play back to back on one court (this also sets the owners' 30-minute lineup window). Move any match afterwards from its score sheet.</p>
    </details>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function CaptainBadge({ t }: { t: { owner_profile: string | null; owner_access: boolean; owner_until?: string | null } }) {
  if (!t.owner_profile) return <span className="tag bg-surface dark:bg-surface-dark">No captain</span>;
  const ended = !!t.owner_until && new Date(t.owner_until).getTime() <= Date.now();
  if (!t.owner_access) return <span className="tag bg-surface dark:bg-surface-dark">Captain paused</span>;
  if (ended) return <span className="tag bg-live text-white">Captain access ended</span>;
  return <span className="tag bg-pitch text-white">Captain active{t.owner_until ? ` · until ${new Date(t.owner_until).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}</span>;
}

/** Extra registration questions for an existing tournament (profile details are always auto-filled). */
function RegistrationFormPanel({ code, fields, run }: { code: string; fields: FormField[]; run: (f: () => Promise<unknown>, msg: string) => Promise<void> }) {
  const isQ = (f: FormField) => /^q\d+$/.test(f.key);
  const [v, setV] = useState<FormField[]>(fields.filter(isQ));
  const [err, setErr] = useState("");
  const save = () => {
    const e = checkQuestions(v); setErr(e);
    if (!e) run(() => api(`console/tournaments/${code}`, { form_fields: [...fields.filter((f) => !isQ(f)), ...v.map((q) => ({ ...q, label: q.label.trim() }))] }, "PATCH"), "Registration form saved");
  };
  return (
    <details className="card">
      <summary className="font-semibold">Registration form <span className="muted font-normal">({v.length ? `${v.length} extra question${v.length === 1 ? "" : "s"}` : "profile details only, straight to payment"})</span></summary>
      <div className="mt-3 space-y-3">
        <QuestionsEditor value={v} onChange={setV} />
        {err && <p role="alert" className="cn-alert">{err}</p>}
        <button className="btn" type="button" onClick={save}>Save registration form</button>
      </div>
    </details>
  );
}
