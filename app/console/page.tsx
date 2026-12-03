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
import { Announce, Back, CourtArt, CoverEditor, History, Ico, MenuRow, Progress, StatusPill, TournamentTile, dateRange, entriesCsv } from "@/components/console-organiser";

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

// The organiser frame's four destinations (ORG-002); the other views open from Tournaments or the Setup menu.
const TABS = [["matchday", "Today"], ["tournaments", "Tournaments"], ["review", "Entries"], ["setup", "Setup"]] as const;
type Tab = (typeof TABS)[number][0] | "new" | "captains" | "formats" | "ecosystem" | "whatsapp" | "users" | "players";
const ICON: Record<(typeof TABS)[number][0], string> = {
  matchday: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  tournaments: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  review: "M3 7h18v10H3zM9 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0",
  setup: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
};
const SETUP: { tab: Tab; title: string; meta: string; icon: string }[] = [
  { tab: "matchday", title: "Courts and referees", meta: "Referee names, 4-digit PINs and YouTube streams, on Today", icon: "M4 5h16v14H4zM9 5v14M15 5v14" },
  { tab: "captains", title: "Team captains", meta: "Teams, owners and captain access for leagues", icon: "M16 11a4 4 0 1 0-8 0M3 21a9 9 0 0 1 18 0" },
  { tab: "formats", title: "Format library", meta: "22 formats with their rules and parameters", icon: "M4 6h16M4 12h16M4 18h10" },
  { tab: "ecosystem", title: "FLEXON home and enquiries", meta: "The four businesses, sliding text and the enquiries inbox", icon: "M3 11l9-7 9 7v9H3z" },
  { tab: "whatsapp", title: "Login codes", meta: "WhatsApp Cloud API and one-time codes", icon: "M14 7a4 4 0 1 1-3.9 5H3v3h3v3h3v-3" },
  { tab: "users", title: "Users and logins", meta: "Admins, captains, referees and players", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0" },
  { tab: "players", title: "Players", meta: "Every player's profile, rating and mobile", icon: "M8 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0M2 21a9 9 0 0 1 18 0" },
];
/** Which rail destination a view belongs to. */
const railOf = (t: Tab): Tab => (t === "new" ? "tournaments" : TABS.some(([k]) => k === t) ? t : "setup");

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
  const railItem = ([k, l]: (typeof TABS)[number]) => (
    <button key={k} onClick={() => go(k)} aria-current={railOf(tab) === k ? "page" : undefined} className="cn-rail-item">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[k]} /></svg>
      {l}{k === "review" && waiting > 0 && <span className="cn-badge">{waiting}</span>}
    </button>
  );
  const sub = SETUP.find((s) => s.tab === tab && tab !== "matchday");

  if (!me.checked) return <p className="muted p-6">Loading…</p>;
  if (!me.ok) return <Login onIn={() => setMe({ ok: true, checked: true })} />;

  return (
    <div className="console min-h-dvh">
      <header className="sticky top-0 z-20">
        <div className="cn-top"><div className="flex h-14 items-center gap-3 px-4 lg:h-[60px] lg:px-8">
          <Brand href="/console" label="Admin" size={26} />
          <span className="flex-1" />
          <a href="/" className="hidden text-sm opacity-80 hover:opacity-100 sm:inline">Public site</a>
          <button className="cn-out" onClick={async () => { await api("auth/logout", {}); location.reload(); }}>Log out</button>
        </div></div>
        <nav className="cn-tabs" aria-label="Console sections"><div className="no-scrollbar flex gap-1 overflow-x-auto px-4">
          {TABS.map(([k, l]) => <button key={k} onClick={() => go(k)} aria-current={railOf(tab) === k ? "page" : undefined} className="cn-tab">{l}{k === "review" && waiting > 0 && <span className="cn-badge ml-1.5">{waiting}</span>}</button>)}
        </div></nav>
      </header>
      <div className="flex">
      <nav className="cn-rail" aria-label="Console sections">
        {TABS.map((t) => railItem(t))}
      </nav>
      <nav className="cn-bottom" aria-label="Console sections">
        {TABS.map(([k, l]) => (
          <button key={k} onClick={() => go(k)} aria-current={railOf(tab) === k ? "page" : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICON[k]} /></svg>
            {l}{k === "review" && waiting > 0 && <span className="cn-badge">{waiting}</span>}
          </button>
        ))}
      </nav>
      <main className={`mx-auto min-w-0 max-w-7xl flex-1 p-4 pb-24 lg:px-16 lg:py-6 ${tab === "tournaments" && open ? "!pt-0" : ""}`}>
        {sub && <div className="mb-3"><Back href="#setup" label="Setup" /></div>}
        {tab === "setup" && (
          <div className="mx-auto max-w-3xl">
            <h1 className="cn-big">Setup</h1><p className="muted mb-4 mt-1">Set once, change any time.</p>
            <div className="border-b-[1.5px] border-line dark:border-line-dark">
              {SETUP.map((s) => <MenuRow key={s.title} icon={<Ico d={s.icon} />} title={s.title} meta={s.meta} onClick={() => go(s.tab)} />)}
            </div>
            <button className="btn-sec mt-6 w-full" onClick={async () => { await api("auth/logout", {}); location.reload(); }}>Log out</button>
          </div>
        )}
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
      <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-20 z-40 lg:bottom-4 flex justify-center px-4">{toast && <div className="max-w-xl bg-ink px-4 py-2 text-sm text-white shadow-lg">{toast}</div>}</div>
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
  const [seg, setSeg] = useState<"live" | "upcoming" | "past">("live");
  const groups = useMemo(() => {
    const all = data?.tournaments ?? [];
    return {
      live: all.filter((t) => t.status === "live"),
      upcoming: all.filter((t) => t.status === "upcoming" || t.status === "draft").sort((a, b) => a.start_date.localeCompare(b.start_date)),
      past: all.filter((t) => t.status === "done" || t.status === "cancelled"),
    };
  }, [data]);
  useEffect(() => { if (data && !groups.live.length && seg === "live") setSeg(groups.upcoming.length ? "upcoming" : "past"); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return <p className="muted">Loading…</p>;
  const list = groups[seg];
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3"><div className="flex-1"><h1 className="cn-big">Tournaments</h1><p className="muted mt-1">Every tournament Flexon runs, by where it stands.</p></div>
        <button className="btn" onClick={() => go("new")}><span aria-hidden className="text-xl leading-none">+</span> New</button></div>
      <div className="cn-seg" role="group" aria-label="Show">
        {(["live", "upcoming", "past"] as const).map((k) => <button key={k} aria-pressed={seg === k} onClick={() => setSeg(k)}>{k === "live" ? "Live" : k === "upcoming" ? "Upcoming" : "Past"} <span className="muted text-sm">{groups[k].length}</span></button>)}
      </div>
      {list.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => <TournamentTile key={t.code} t={{ ...t, line: `${t.categories.length} categor${t.categories.length === 1 ? "y" : "ies"}${t.status === "draft" ? ", draft (hidden)" : ""}` }} onClick={() => go("tournaments", t.code)} />)}
        </div>
      ) : <div className="py-12 text-center"><b className="cn-h2">No {seg} tournaments</b><p className="muted mt-1">{seg === "upcoming" ? "Create one with New." : "They appear here as they run."}</p></div>}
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
  const [step, setStep] = useState(0);
  useEffect(() => {
    // "Duplicate as a new tournament" leaves the source's settings here.
    let dup: { t: Partial<typeof t>; cats: Partial<CatDraft>[]; questions: FormField[] } | null = null;
    try { dup = JSON.parse(sessionStorage.getItem("flx_dup") ?? "null"); sessionStorage.removeItem("flx_dup"); } catch { /* none */ }
    if (!dup) return;
    setT((x) => ({ ...x, ...dup!.t }));
    if (dup.cats.length) setCats(dup.cats.map((c) => ({ ...blank(c.format), ...c })));
    setQuestions(dup.questions);
    say("Copied from the tournament: set the new name and dates");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (initialFormat) setCats((prev) => [{ ...prev[0], format: initialFormat, config: {} }, ...prev.slice(1)]);
  }, [initialFormat]);

  // ORG-012..021: the wizard's steps, with the live tile preview beside them.
  const STEPS_W = ["Details", "Entries and fees", "Categories and formats", "Registration form", "Review"];
  const stepErr = step === 0 ? (t.name.trim().length < 3 ? "Give the tournament a name (3 letters or more)" : t.end < t.start ? "The end date is before the start" : "")
    : step === 2 ? (cats.some((c) => !c.name.trim()) ? "Every category needs a name" : "") : step === 3 ? checkQuestions(questions) ?? "" : "";
  const next = () => { if (stepErr) { say(stepErr); return; } setStep((s) => Math.min(s + 1, STEPS_W.length - 1)); scrollTo({ top: 0 }); };
  const fmtName = (id: string) => catalog.formats.find((f) => f.id === id)?.name ?? id;

  return (
    <div className="grid gap-8 lg:grid-cols-[200px_1fr] xl:grid-cols-[200px_1fr_300px]">
      <ol className="hidden space-y-1 pt-16 lg:block">
        {STEPS_W.map((s, i) => (
          <li key={s}><button type="button" disabled={i > step} onClick={() => setStep(i)} className={`flex w-full items-center gap-3 rounded-full px-3 py-2.5 text-left text-[15px] font-semibold ${i === step ? "bg-surface dark:bg-surface-dark" : "muted"}`}>
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm ${i === step ? "bg-ball text-ink" : i < step ? "bg-[#1E7B34] text-white" : "border-[1.5px] border-line dark:border-line-dark"}`}>{i < step ? "✓" : i + 1}</span>{s}</button></li>
        ))}
      </ol>
    <form className="min-w-0 space-y-6" onSubmit={async (e) => {
      e.preventDefault();
      if (step < STEPS_W.length - 1) { next(); return; }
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
      <div>
        <Back href="#tournaments" label="Tournaments" />
        <h1 className="cn-big mt-2">{STEPS_W[step]}</h1>
        <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${STEPS_W.length}, 1fr)` }}>
          {STEPS_W.map((s, i) => <div key={s}><div className={`h-[3px] ${i <= step ? "bg-court" : "bg-[#D6D8D1] dark:bg-[#2C3031]"}`} /><span className={`mt-1.5 hidden text-xs font-semibold sm:block ${i === step ? "" : "muted"}`}>{s}</span></div>)}
        </div>
        <p className="muted mt-3 text-sm">Step {step + 1} of {STEPS_W.length}, new tournament</p>
      </div>

      {step === 0 && (
        <section className="grid gap-4 sm:grid-cols-2">
          <label className="cn-label sm:col-span-2">Tournament name<input required className="inp mt-1" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></label>
          <label className="cn-label">Starts<input type="date" className="inp mt-1" value={t.start} onChange={(e) => setT({ ...t, start: e.target.value })} /></label>
          <label className="cn-label">Ends<input type="date" className="inp mt-1" value={t.end} onChange={(e) => setT({ ...t, end: e.target.value })} /></label>
          <label className="cn-label sm:col-span-2">Venue<input className="inp mt-1" value={t.venue} onChange={(e) => setT({ ...t, venue: e.target.value })} /></label>
          <label className="cn-label sm:col-span-2">Courts<select className="inp mt-1" value={t.courts} onChange={(e) => setT({ ...t, courts: +e.target.value })}>{Array.from({ length: 16 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} court{i ? "s" : ""}</option>)}</select></label>
          <label className="cn-label sm:col-span-2">Rules and notes (optional)<textarea rows={3} className="inp mt-1" value={t.rules} onChange={(e) => setT({ ...t, rules: e.target.value })} /></label>
        </section>
      )}
      {step === 1 && (
        <section className="grid gap-4 sm:grid-cols-2">
          <label className="cn-label">Entry fee (₹)<input type="number" min={0} className="inp mt-1" value={t.fee} onChange={(e) => setT({ ...t, fee: +e.target.value })} /></label>
          <label className="cn-label">Entries close (optional)<input type="date" className="inp mt-1" value={t.reg_close} onChange={(e) => setT({ ...t, reg_close: e.target.value })} /></label>
          <fieldset className="sm:col-span-2"><legend className="cn-label mb-1">Entry approval</legend>
            {([["auto", "Automatic", "Paid entries are confirmed at once."], ["manual", "Manual review", "Each entry waits on the Entries tab for Approve or Reject."]] as const).map(([v, l, h]) => (
              <label key={v} className={`mb-2 flex cursor-pointer items-center gap-4 border-[1.5px] p-4 ${t.approval === v ? "border-ink dark:border-ball" : "border-line dark:border-line-dark"}`}><input type="radio" name="approval" checked={t.approval === v} onChange={() => setT({ ...t, approval: v })} className="h-5 w-5" /><span><b className="block font-display text-2xl">{l}</b><span className="muted text-sm">{h}</span></span></label>))}
          </fieldset>
          <label className="cn-label">When a category is full<select className="inp mt-1" value={t.when_full} onChange={(e) => setT({ ...t, when_full: e.target.value })}><option value="waitlist">Waitlist</option><option value="close">Close entries</option></select></label>
          <label className="cn-label">Publish as<select className="inp mt-1" value={t.status} onChange={(e) => setT({ ...t, status: e.target.value })}><option value="draft">Draft (hidden)</option><option value="upcoming">Upcoming (entries open)</option><option value="live">Live</option></select></label>
        </section>
      )}
      {step === 2 && (
        <section className="space-y-4">
          {cats.map((c, i) => (
            <div key={i} className="card space-y-2">
              <div className="flex justify-between"><b className="font-display text-2xl">Category {i + 1}</b>{cats.length > 1 && <button type="button" className="text-sm underline" onClick={() => setCats(cats.filter((_, k) => k !== i))}>Remove</button>}</div>
              <FormatPicker catalog={catalog} value={c} onChange={(v) => setCats(cats.map((x, k) => (k === i ? v : x)))} />
            </div>
          ))}
          <button type="button" className="btn-sec" onClick={() => setCats([...cats, { ...blank(), name: `Category ${cats.length + 1}` }])}>+ Add category</button>
        </section>
      )}
      {step === 3 && <section className="space-y-3"><p className="muted text-sm">Profile details (name, mobile, rating) are filled in automatically. Add only what this tournament needs.</p><QuestionsEditor value={questions} onChange={setQuestions} /></section>}
      {step === 4 && (
        <section className="border-b-[1.5px] border-line dark:border-line-dark">
          {[["Name", t.name], ["Dates", dateRange(t.start, t.end)], ["Venue", `${t.venue}, ${t.courts} courts`], ["Entry", `${t.fee ? `₹${t.fee}` : "Free"}, ${t.approval === "auto" ? "automatic" : "manual review"}, ${t.when_full === "waitlist" ? "waitlist when full" : "closes when full"}${t.reg_close ? `, closes ${dateRange(t.reg_close)}` : ""}`],
            ["Categories", cats.map((c) => `${c.name} (${fmtName(c.format)})`).join(", ")], ["Registration form", questions.length ? `${questions.length} question${questions.length > 1 ? "s" : ""}` : "Profile details only"], ["Publish as", t.status]].map(([k, v]) => (
            <div key={k} className="cn-row grid grid-cols-[160px_1fr] gap-3"><span className="muted text-sm">{k}</span><b className="font-semibold">{v}</b></div>))}
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 border-t-[1.5px] border-line pt-4 dark:border-line-dark">
        {step > 0 ? <button type="button" className="btn-sec" onClick={() => setStep(step - 1)}>Back</button> : <span />}
        <button className="btn" disabled={busy}>{step < STEPS_W.length - 1 ? "Continue" : "Create tournament"}</button>
      </div>
    </form>
      <aside className="hidden pt-16 xl:block">
        <b className="mb-2 block text-sm">Live preview</b>
        <TournamentTile t={{ name: t.name, status: t.status === "draft" ? "upcoming" : t.status, start_date: t.start, end_date: t.end, venue: t.venue, line: `${cats.length} categor${cats.length === 1 ? "y" : "ies"}. ${t.fee ? `Entry ₹${t.fee}` : "Free entry"}` }} />
        <p className="muted mt-2 text-sm">How the tile looks on FLEXON PLAY.</p>
      </aside>
    </div>
  );
}

// ------------------------------------------------------------------ manage one tournament
function Manage({ code, say, catalog, go }: { code: string; say: (m: string) => void; catalog: Catalog | null; go: (t: Tab, c?: string) => void }) {
  const { data: d, setData } = useLive<Detail & { entries: any[]; teams: any[]; players: Player[] }>(`/api/console/tournaments/${code}`, 6000);
  const [cat, setCat] = useState<string | null>(null);
  const [view, setView] = useState<"overview" | "registration" | "players" | "draw" | "schedule" | "settings">("overview");
  const [pick, setPick] = useState<M | null>(null);
  const [createMatchFor, setCreateMatchFor] = useState<StageT | null>(null);
  const [groupEditFor, setGroupEditFor] = useState<StageT | null>(null);
  const [stageEditFor, setStageEditFor] = useState<StageT | null>(null);
  const [tieModalFor, setTieModalFor] = useState<{ stage: StageT; tie?: Detail["ties"][number] | null } | null>(null);
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [panel, setPanel] = useState<"announce" | "history" | null>(null);

  const reload = async () => setData(await api(`console/tournaments/${code}`));
  const run = async (f: () => Promise<unknown>, msg: string) => { try { await f(); say(msg); await reload(); } catch (e) { say((e as Error).message); } };
  if (!d) return <p className="muted">Loading…</p>;
  const c = d.categories.find((x) => x.id === cat) ?? d.categories[0];
  const stages = d.stages.filter((s) => s.category_id === c?.id).sort((a, b) => a.seq - b.seq);

  const t = d.tournament as Detail["tournament"] & { progress_step?: number; capacity?: number | null; cover_url?: string | null };
  const duplicate = () => {
    // Prefill the wizard; creating goes through the normal create path (codes, stages, formats).
    try {
      sessionStorage.setItem("flx_dup", JSON.stringify({
        t: { name: `${t.name} (copy)`, venue: t.venue, courts: t.courts, fee: (t.fee_paise ?? 0) / 100, approval: t.approval ?? "auto", when_full: t.when_full ?? "waitlist", rules: t.rules ?? "", status: "draft" },
        cats: d.categories.map((x) => ({ name: x.name, format: x.format_id, config: x.format_config ?? {}, capacity: x.capacity ?? null })),
        questions: t.form_fields ?? [],
      }));
    } catch { /* storage blocked: the wizard opens empty */ }
    go("new");
  };
  const start = new Date(t.start_date + "T00:00:00");
  const taken = d.entries.filter((e: any) => e.status === "confirmed").length;
  const cap = d.categories.reduce((s, x) => s + (x.capacity ?? 0), 0) || t.capacity || 0;
  const VIEWS = [["overview", "Overview"], ["registration", "Registration"], ["players", "Players"], ["draw", "Draw"], ["schedule", "Schedule"], ["settings", "Settings"]] as const;
  const catChips = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="cn-seg flex-1 !flex-nowrap overflow-x-auto" role="group" aria-label="Category">
        {d.categories.map((x) => <button key={x.id} onClick={() => setCat(x.id)} aria-pressed={x.id === c?.id} className="shrink-0">{x.name}<span className="muted ml-1.5 text-xs font-normal">{x.format?.name}</span></button>)}
      </div>
      {catalog && <button className="btn-sec" onClick={() => setAddCatOpen((v) => !v)}>+ Add category</button>}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="relative -mx-4 h-[200px] lg:-mx-16 lg:h-[260px]">
        {t.cover_url ? <><img src={t.cover_url} alt="" className="h-full w-full object-cover" /><span className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" /></> : <CourtArt wide />}
        <span className="absolute left-4 top-3 lg:left-8"><StatusPill status={t.status} /></span>
        <span className="absolute bottom-3 right-4 text-right font-display font-bold leading-none text-white lg:right-8"><span className="text-5xl">{start.getDate()}</span><small className="block text-base">{start.toLocaleString("en-IN", { month: "short" }).toUpperCase()}</small></span>
      </div>
      <Back href="#tournaments" label="Tournaments" />
      <div><h1 className="cn-big !text-[56px]">{t.name}</h1><p className="muted mt-1">{dateRange(t.start_date, t.end_date)}{t.venue ? `, ${t.venue}` : ""} · {t.courts} courts{t.is_test ? " · test / demo" : ""}</p></div>

      <nav className="flex overflow-x-auto border-b-[1.5px] border-line dark:border-line-dark" aria-label="Tournament sections">
        {VIEWS.map(([k, l]) => <button key={k} onClick={() => setView(k)} aria-current={view === k ? "page" : undefined}
          className={`min-w-[110px] flex-1 shrink-0 border-b-[3px] py-3 text-[15px] font-semibold ${view === k ? "border-ink text-ink dark:border-ball dark:text-white" : "muted border-transparent"}`}>{l}</button>)}
      </nav>

      {view === "overview" && (
        <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
          <div className="space-y-2">
            {panel === "announce" && <Announce code={code} api={api} run={run} close={() => setPanel(null)} />}
            {panel === "history" && <History code={code} api={api} />}
            <Progress code={code} step={t.progress_step ?? 0} api={api} run={run} />
            <p className="muted text-sm">{taken} confirmed entr{taken === 1 ? "y" : "ies"}{cap ? ` of ${cap} places` : ""} across {d.categories.length} categor{d.categories.length === 1 ? "y" : "ies"}. {d.matches.length} matches in the draw.</p>
          </div>
          <aside className="space-y-2">
            <h2 className="cn-h2 border-b-[1.5px] border-line pb-2 dark:border-line-dark">More</h2>
            <a className="btn-sec w-full" href={`/t/${code}`} target="_blank" rel="noreferrer">Public page ↗</a>
            <button className="btn-sec w-full" onClick={() => setPanel(panel === "announce" ? null : "announce")}>Send an announcement</button>
            <button className="btn-sec w-full" onClick={() => setView("draw")}>Edit categories and draw</button>
            <button className="btn-sec w-full" onClick={() => setPanel(panel === "history" ? null : "history")}>History</button>
            <button className="btn-sec w-full" onClick={duplicate}>Duplicate as a new tournament</button>
            <CoverEditor code={code} url={t.cover_url} say={say} done={reload} />
            <button className="btn-sec w-full" onClick={() => entriesCsv(t.name, d.entries, d.categories)}>Export entries (CSV)</button>
            <a className="btn-sec w-full" href="#matchday">Run on Today</a>
            <label className="btn-sec w-full cursor-pointer" title="Test or demo events are hidden from team-captain and registration pickers"><input type="checkbox" className="mr-2" checked={!!t.is_test} onChange={(e) => run(() => api(`console/tournaments/${code}`, { is_test: e.target.checked }, "PATCH"), e.target.checked ? "Marked as test / demo" : "Marked as a real tournament")} />Test / demo event</label>
            <div className="flex gap-2 pt-1">{(["draft", "upcoming", "live", "done"] as const).filter((s) => s !== t.status).slice(0, 2).map((s) => <button key={s} className="btn-sec flex-1" onClick={() => run(() => api(`console/tournaments/${code}`, { status: s }, "PATCH"), `Status: ${s}`)}>Mark {s}</button>)}</div>
          </aside>
        </div>
      )}
      {view === "registration" && <RegistrationFormPanel code={code} fields={(t.form_fields ?? []) as FormField[]} run={run} />}
      {view === "schedule" && <SchedulePanel code={code} start={t.start_date} run={run} />}
      {(view === "players" || view === "draw" || view === "settings") && catChips}
      {addCatOpen && catalog && (view === "players" || view === "draw" || view === "settings") && <AddCategoryPanel code={code} catalog={catalog} run={run} close={() => setAddCatOpen(false)} />}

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
      {c && view === "players" && <Entries d={d} cat={c} run={run} />}
      {c && view === "players" && c.participant === "team" && <Teams d={d} code={code} run={run} />}
      {c && view === "settings" && catalog && <FormatSettings c={c} catalog={catalog} run={run} />}
      {view === "settings" && <TournamentOverridePanel d={d} code={code} run={run} onDeleted={() => go("tournaments")} />}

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
