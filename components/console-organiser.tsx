"use client";
// Console pieces in the IV-AI organiser design (flexon-frontend: ORG-011 tournaments, ORG-012 wizard,
// ORG-022/023 tournament overview, ORG-049 setup): court art, tournament tiles, progress checklist, setup menu.
import { useEffect, useState, type ReactNode } from "react";
import type { ApiFn } from "@/components/console-overrides";

export const STEPS = ["Published", "Entries open", "Close entries", "Make the draw", "Publish the schedule", "Results published"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const d8 = (s: string) => new Date(s + "T00:00:00");
export const dateRange = (a: string, b?: string | null) => {
  const x = d8(a), y = d8(b || a);
  if (a === (b || a)) return `${x.getDate()} ${MON[x.getMonth()]}`;
  return x.getMonth() === y.getMonth() ? `${x.getDate()} to ${y.getDate()} ${MON[y.getMonth()]}` : `${x.getDate()} ${MON[x.getMonth()]} to ${y.getDate()} ${MON[y.getMonth()]}`;
};
export const dayOfEvent = (a: string, b?: string | null) => {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const n = Math.round((Date.parse(today) - Date.parse(a)) / 864e5) + 1, total = Math.round((Date.parse(b || a) - Date.parse(a)) / 864e5) + 1;
  return n >= 1 && n <= total ? n : null;
};

/** The court seen from above, as the tiles and headers draw it when there is no cover photo. */
export function CourtArt({ className = "", wide = false }: { className?: string; wide?: boolean }) {
  return wide ? (
    <svg viewBox="0 0 1200 200" preserveAspectRatio="none" className={`block h-full w-full ${className}`} aria-hidden>
      <rect width="1200" height="200" fill="#1A3FAA" />
      {[0, 1].map((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={95 + c * 545} y={r * 105} width="300" height="95" fill="#1F4FD1" />))}
      <rect x="400" y="0" width="135" height="200" fill="#2C60E6" /><rect x="545" y="0" width="135" height="200" fill="#2C60E6" />
      <rect x="533" y="0" width="14" height="200" fill="#0F1530" />
    </svg>
  ) : (
    <svg viewBox="0 0 350 150" preserveAspectRatio="none" className={`block h-full w-full ${className}`} aria-hidden>
      <rect width="350" height="150" fill="#1A3FAA" />
      <rect x="0" y="82" width="350" height="68" fill="#1F4FD1" />
      <path d="M112 82 L92 150 M238 82 L258 150 M0 110 H108 M242 110 H350" stroke="#7EA0FF" strokeWidth="2" fill="none" />
      <path d="M112 82 L238 82 L258 150 L92 150 Z" fill="#2C60E6" />
      <rect x="0" y="81" width="350" height="2" fill="#7EA0FF" /><rect x="173" y="64" width="3" height="86" fill="#0F1011" />
    </svg>
  );
}

export function StatusPill({ status }: { status: string }) {
  if (status === "live") return <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-[#D30005] px-2.5 text-xs font-bold text-white">● Live now</span>;
  const label = status === "upcoming" ? "Upcoming" : status === "draft" ? "Draft" : status === "done" ? "Completed" : status;
  return <span className="inline-flex h-6 items-center rounded-full bg-white px-2.5 text-xs font-bold text-ink">{label}</span>;
}

type TileT = { code?: string; name: string; status: string; start_date: string; end_date?: string | null; progress_step?: number | null; venue?: string; line?: string; cover_url?: string | null };
/** ORG-011 tile: court art with status and day, the name, dates and venue, the six-step progress. */
export function TournamentTile({ t, onClick }: { t: TileT; onClick?: () => void }) {
  const day = t.status === "live" ? dayOfEvent(t.start_date, t.end_date) : null;
  const d = d8(t.start_date), step = t.progress_step ?? 0;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className="block w-full bg-surface text-left transition hover:brightness-[.98] dark:bg-surface-dark">
      <div className="relative h-[150px]">
        {t.cover_url ? <><img src={t.cover_url} alt="" className="h-full w-full object-cover" /><span className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" /></> : <CourtArt />}
        <span className="absolute left-2.5 top-2.5"><StatusPill status={t.status} /></span>
        <span className="absolute bottom-2 right-3 text-right font-display font-bold leading-none text-white">
          {day ? <><small className="block text-sm">DAY</small><span className="text-5xl">{day}</span></> : <><span className="text-5xl">{Number.isNaN(d.getDate()) ? "" : d.getDate()}</span><small className="block text-sm">{MON[d.getMonth()]?.toUpperCase()}</small></>}
        </span>
      </div>
      <div className="p-3.5">
        <b className="block font-display text-[28px] font-bold leading-tight">{t.name || "Your tournament"}</b>
        <span className="muted text-sm">{t.start_date ? dateRange(t.start_date, t.end_date) : "Dates to come"}{t.venue ? `, ${t.venue}` : ""}</span>
        {t.line && <p className="muted mt-1.5 text-sm">{t.line}</p>}
        {t.code && <>
          <div className="mt-3 h-1.5 bg-[#D6D8D1] dark:bg-[#2C3031]"><div className="h-full bg-ink dark:bg-ball" style={{ width: `${(Math.min(step, 6) / 6) * 100}%` }} /></div>
          <p className="muted mt-2 text-xs">{step >= 6 ? "All six steps done, results published" : `Next: step ${step + 1} of 6, ${STEPS[step]}`}</p>
        </>}
      </div>
    </Tag>
  );
}

/** ORG-023: the six steps of a tournament, done, current (with its action) and still to come. */
export function Progress({ code, step, api, run }: { code: string; step: number; api: ApiFn; run: (f: () => Promise<unknown>, m: string) => void }) {
  const action: Record<number, string> = { 1: "Publish", 2: "Open entries", 3: "Close entries", 4: "Draw is made", 5: "Publish schedule", 6: "Publish results" };
  return (
    <section>
      <h2 className="cn-h2 border-b-[1.5px] border-line pb-2 dark:border-line-dark">Progress</h2>
      {STEPS.map((label, i) => {
        const n = i + 1, done = n <= step, now = n === step + 1;
        return (
          <div key={label} className="cn-row flex items-center gap-3">
            <span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full font-display text-lg font-bold ${done ? "bg-[#1E7B34] text-white" : now ? "bg-ball text-ink" : "border-[1.5px] border-line text-ink-2 dark:border-line-dark"}`}>{done ? "✓" : n}</span>
            <b className={`flex-1 ${done || now ? "" : "muted"}`}>{label}</b>
            {now && <button className="btn" onClick={() => confirm(`${action[n]}: move ${code} to step ${n} of 6?`) && run(() => api(`tournaments/${code}`, { advance: true }, "PATCH"), `Step ${n} of 6: ${label}`)}>{action[n]}</button>}
          </div>
        );
      })}
    </section>
  );
}

/** ORG-019: send an announcement to everyone following or entered in the tournament. */
export function Announce({ code, api, run, close }: { code: string; api: ApiFn; run: (f: () => Promise<unknown>, m: string) => void; close: () => void }) {
  const [title, setTitle] = useState(""), [text, setText] = useState(""), [n, setN] = useState<number | null>(null);
  useEffect(() => { api<{ recipients: number }>(`console/tournaments/${code}/announce`).then((r) => setN(r.recipients)).catch(() => setN(0)); }, [api, code]);
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`console/tournaments/${code}/announce`, { title, body: text || undefined }); close(); }, `Announcement sent to ${n} account${n === 1 ? "" : "s"}`); }}>
      <b className="cn-h2">Send an announcement</b>
      <p className="muted text-sm">{n === null ? "Counting recipients…" : `Goes to ${n} account${n === 1 ? "" : "s"} (followers and entrants) as an alert and a push notification.`}</p>
      <label className="cn-label">Title<input className="inp mt-1" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Play starts 30 minutes late" /></label>
      <label className="cn-label">Message (optional)<textarea className="inp mt-1" rows={3} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="flex gap-2"><button type="button" className="btn-sec flex-1" onClick={close}>Cancel</button><button className="btn flex-1" disabled={title.trim().length < 3 || !n}>Send</button></div>
    </form>
  );
}

/** ORG-010: the activity log of one tournament. */
export function History({ code, api }: { code: string; api: ApiFn }) {
  const [items, setItems] = useState<{ id: string; at: string; action: string; ref: string; by: string; data: any }[] | null>(null);
  useEffect(() => { api<{ items: NonNullable<typeof items> }>(`console/audit?code=${code}&limit=80`).then((r) => setItems(r.items)).catch(() => setItems([])); }, [api, code]);
  const say = (a: string) => a.replace(/^(\w+)\.(\w+)(\.\w+)?$/, (_, x, y, z) => `${x} ${y}${z ? " " + z.slice(1) : ""}`);
  return (
    <section className="card">
      <b className="cn-h2">History</b>
      {!items ? <p className="muted mt-2">Loading…</p> : !items.length ? <p className="muted mt-2">Nothing logged yet.</p> : (
        <ul className="mt-2 max-h-96 overflow-y-auto">{items.map((x) => (
          <li key={x.id} className="cn-row !py-2.5 text-sm"><b className="capitalize">{say(x.action)}</b> <span className="muted">{x.ref !== code ? x.ref.replace(code + "-", "") : ""}</span>
            <span className="muted block text-xs">{x.by} · {new Date(x.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}{x.data?.step ? ` · ${x.data.step}` : ""}{x.data?.title ? ` · "${x.data.title}"` : ""}</span></li>))}</ul>
      )}
    </section>
  );
}

/** Cover photo for the tiles and header. */
export function CoverEditor({ code, url, say, done }: { code: string; url?: string | null; say: (m: string) => void; done: () => void }) {
  const [busy, setBusy] = useState(false);
  const send = async (file?: File) => {
    setBusy(true);
    try {
      const form = new FormData();
      if (file) form.append("cover", file);
      const r = await fetch(`/api/console/tournaments/${code}/cover`, file ? { method: "POST", body: form } : { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Upload failed");
      say(file ? "Cover photo saved" : "Cover photo removed"); done();
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="flex gap-2">
      <label className={`btn-sec flex-1 cursor-pointer ${busy ? "opacity-50" : ""}`}>{busy ? "Uploading…" : url ? "Change cover photo" : "Add cover photo"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) send(f); e.target.value = ""; }} /></label>
      {url && <button className="btn-sec" disabled={busy} onClick={() => confirm("Remove the cover photo?") && send()}>Remove</button>}
    </div>
  );
}

/** ORG-049 row: icon well, title and meta, chevron. */
export function MenuRow({ icon, title, meta, onClick, badge }: { icon: ReactNode; title: string; meta: string; onClick: () => void; badge?: number }) {
  return (
    <button onClick={onClick} className="cn-row flex w-full items-center gap-4 text-left hover:bg-surface/60 dark:hover:bg-surface-dark/60">
      <span className="grid h-11 w-11 shrink-0 place-items-center bg-surface dark:bg-surface-dark">{icon}</span>
      <span className="flex-1"><b className="text-[17px]">{title}</b><br /><span className="muted text-sm">{meta}</span></span>
      {!!badge && <span className="cn-badge !ml-0">{badge}</span>}
      <span aria-hidden className="text-xl">›</span>
    </button>
  );
}

export const Ico = ({ d }: { d: string }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
export const Back = ({ href, label }: { href: string; label: string }) => <a href={href} className="inline-flex items-center gap-1.5 text-sm font-semibold"><span aria-hidden className="text-lg">‹</span>{label}</a>;

/** Entries of one tournament as CSV, built in the browser from the staff view. */
export function entriesCsv(name: string, entries: { entry_no?: number; display_name: string; status: string; category_id?: string | null; amount_paise?: number | null }[], cats: { id: string; name: string }[]) {
  const cat = new Map(cats.map((c) => [c.id, c.name]));
  const q = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const rows = [["Entry", "Name", "Category", "Status", "Paid (₹)"], ...entries.map((e) => [e.entry_no ?? "", e.display_name, cat.get(e.category_id ?? "") ?? "", e.status, e.amount_paise ? e.amount_paise / 100 : ""])];
  const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name.replace(/\W+/g, "-").toLowerCase()}-entries.csv` });
  a.click(); URL.revokeObjectURL(url);
}
