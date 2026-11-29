"use client";
// Console → Team captains. Captains are created only here: pick a real player account, name the team,
// optionally upload a logo, pick a real tournament, and (optionally) an end date for the access.
import { useEffect, useMemo, useState } from "react";

type Api = <T = any>(path: string, body?: unknown, method?: string) => Promise<T>;
type P = { profileId: string; name: string; phone: string | null; phoneVerified: boolean; email: string | null; photo: string | null; dupr: number | null };
type T = { code: string; name: string; status: string; start_date: string; type: string };
type C = { teamId: string; teamName: string; logo: string | null; tournamentCode: string; tournamentName: string; test: boolean; captain: string; captainProfileId: string; access: boolean; until: string | null; active: boolean };
type Data = { players: P[]; tournaments: T[]; captains: C[] };

const initials = (n: string) => n.split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

async function uploadLogo(teamId: string, file: File) {
  const fd = new FormData(); fd.append("team", teamId); fd.append("logo", file);
  const r = await fetch("/api/console/teams/logo", { method: "POST", body: fd, credentials: "same-origin" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Logo upload failed");
}

function Crest({ src, name, size = 44 }: { src: string | null; name: string; size?: number }) {
  return src
    ? <img src={src} alt={`${name} logo`} width={size} height={size} className="shrink-0 rounded-full border border-line bg-white object-cover dark:border-line-dark" style={{ width: size, height: size }} />
    : <span className="grid shrink-0 place-items-center rounded-full bg-pitch font-display font-black text-white" style={{ width: size, height: size, fontSize: size * 0.4 }}>{initials(name)}</span>;
}

export function CaptainsPanel({ api, say }: { api: Api; say: (m: string) => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [q, setQ] = useState("");
  const [f, setF] = useState({ profileId: "", teamName: "", tournament: "", until: "" });
  const [logo, setLogo] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showTest, setShowTest] = useState(false);
  const load = () => api<Data>("console/captains").then(setD).catch((e) => say(e.message));
  useEffect(() => { load(); }, []);

  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (d?.players ?? []).filter((p) => !s || p.name.toLowerCase().includes(s) || (p.phone ?? "").includes(s) || (p.email ?? "").toLowerCase().includes(s)).slice(0, 8);
  }, [d, q]);
  const picked = d?.players.find((p) => p.profileId === f.profileId);
  const preview = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (!f.profileId) return setErr("Pick the player who will captain the team");
    if (f.teamName.trim().length < 2) return setErr("Enter a team name");
    if (!f.tournament) return setErr("Pick the tournament");
    if (logo && (!/^image\/(jpeg|png|webp)$/.test(logo.type) || logo.size > 2 * 1024 * 1024)) return setErr("Logo must be a JPG, PNG or WebP under 2 MB");
    setBusy(true);
    try {
      const r = await api<{ teamId: string }>("console/captains", { profileId: f.profileId, teamName: f.teamName.trim(), tournament: f.tournament, until: f.until ? new Date(f.until).toISOString() : null });
      if (logo) await uploadLogo(r.teamId, logo).catch((e2) => say(`Captain created, but the logo failed: ${e2.message}`));
      say(`${picked?.name ?? "Player"} is now captain of ${f.teamName.trim()}`);
      setF({ profileId: "", teamName: "", tournament: f.tournament, until: "" }); setLogo(null); setQ("");
      await load();
    } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  };
  const act = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); say(msg); await load(); } catch (e) { say((e as Error).message); } };

  if (!d) return <p className="muted py-8">Loading captains…</p>;
  const list = d.captains.filter((c) => showTest || !c.test);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
      <form onSubmit={create} className="cn-card space-y-4 self-start" noValidate>
        <div>
          <h2 className="cn-h2">Create a team captain</h2>
          <p className="muted text-sm">A player is upgraded to captain for one tournament only. They keep their player login.</p>
        </div>
        {err && <p role="alert" className="cn-alert">{err}</p>}

        <div className="space-y-1.5">
          <label className="cn-label" htmlFor="cp-q">Player account</label>
          {picked ? (
            <div className="flex items-center gap-3 border border-ink p-3 dark:border-ball">
              {picked.photo ? <img src={picked.photo} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-court font-bold text-white">{initials(picked.name)}</span>}
              <div className="min-w-0 flex-1"><b className="block truncate">{picked.name}</b><small className="muted">{picked.phone ?? picked.email ?? ""}{picked.phoneVerified ? " · verified" : ""}</small></div>
              <button type="button" className="text-sm underline" onClick={() => setF({ ...f, profileId: "" })}>Change</button>
            </div>
          ) : (
            <>
              <input id="cp-q" className="inp" placeholder="Search name, mobile or email" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
              <ul className="max-h-64 divide-y divide-line overflow-y-auto border border-line dark:divide-line-dark dark:border-line-dark" role="listbox" aria-label="Players">
                {found.map((p) => (
                  <li key={p.profileId}><button type="button" role="option" aria-selected={false} onClick={() => setF({ ...f, profileId: p.profileId })} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface dark:hover:bg-surface-dark">
                    {p.photo ? <img src={p.photo} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-court text-sm font-bold text-white">{initials(p.name)}</span>}
                    <span className="min-w-0 flex-1"><b className="block truncate text-sm">{p.name}</b><small className="muted">{p.phone ?? p.email ?? "no contact"}{p.dupr ? ` · DUPR ${(+p.dupr).toFixed(2)}` : ""}</small></span>
                  </button></li>
                ))}
                {!found.length && <li className="muted px-3 py-4 text-sm">{d.players.length ? "No player matches that search." : "No real player accounts yet. Players appear here once they register."}</li>}
              </ul>
              <small className="muted">Only real, registered player accounts are listed. Test and demo logins are hidden.</small>
            </>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="cn-label" htmlFor="cp-team">Team name</label>
          <input id="cp-team" className="inp" maxLength={80} value={f.teamName} onChange={(e) => setF({ ...f, teamName: e.target.value })} placeholder="e.g. Salt Lake Smashers" />
        </div>

        <div className="space-y-1.5">
          <span className="cn-label">Team logo <span className="muted font-normal">(optional)</span></span>
          <div className="flex items-center gap-3">
            <Crest src={preview} name={f.teamName || "Team"} size={52} />
            <label className="btn-sec cursor-pointer text-sm">{logo ? "Change logo" : "Upload logo"}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => setLogo(e.target.files?.[0] ?? null)} /></label>
            {logo && <button type="button" className="text-sm underline" onClick={() => setLogo(null)}>Remove</button>}
          </div>
          <small className="muted">Shown next to the team on the public site and the captain&apos;s view. JPG, PNG or WebP up to 2 MB.</small>
        </div>

        <div className="space-y-1.5">
          <label className="cn-label" htmlFor="cp-t">Tournament</label>
          <select id="cp-t" className="inp" value={f.tournament} onChange={(e) => setF({ ...f, tournament: e.target.value })}>
            <option value="">Pick a tournament</option>
            {d.tournaments.map((t) => <option key={t.code} value={t.code}>{t.name} · {fmtDate(t.start_date)} · {t.status}</option>)}
          </select>
          {!d.tournaments.length && <small className="muted">No active real tournaments. Create one first.</small>}
        </div>

        <div className="space-y-1.5">
          <label className="cn-label" htmlFor="cp-until">Captain access until <span className="muted font-normal">(optional)</span></label>
          <input id="cp-until" type="datetime-local" className="inp" value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} />
          <small className="muted">Leave empty to keep access until you remove it.</small>
        </div>

        <button className="btn w-full" disabled={busy}>{busy ? "Creating…" : "Create team captain"}</button>
      </form>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="cn-h2">Captains <span className="muted text-base font-normal">({list.length})</span></h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} />Show test data</label>
        </div>
        {!list.length && <div className="cn-card muted text-center text-sm">No team captains yet. Create the first one on the left.</div>}
        <ul className="grid gap-3 xl:grid-cols-2">
          {list.map((c) => (
            <li key={c.teamId} className="cn-card space-y-3">
              <div className="flex items-start gap-3">
                <Crest src={c.logo} name={c.teamName} />
                <div className="min-w-0 flex-1">
                  <b className="block truncate text-lg leading-tight">{c.teamName}</b>
                  <small className="muted block truncate">{c.tournamentName}{c.test ? " · test" : ""}</small>
                </div>
                <span className={`cn-pill ${c.active ? "bg-pitch text-white" : !c.access ? "bg-surface dark:bg-surface-dark" : "bg-live text-white"}`}>{c.active ? "Active" : !c.access ? "Paused" : "Ended"}</span>
              </div>
              <p className="text-sm">Captain: <b>{c.captain || "—"}</b>{c.until ? <span className="muted"> · until {fmtDate(c.until)}</span> : null}</p>
              <div className="flex flex-wrap gap-2 text-sm">
                <label className="btn-sec cursor-pointer !min-h-9 !px-3 text-xs">{c.logo ? "Change logo" : "Add logo"}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const file = e.target.files?.[0]; if (file) act(() => uploadLogo(c.teamId, file), "Logo updated"); }} /></label>
                {c.logo && <button className="btn-sec !min-h-9 !px-3 text-xs" onClick={() => act(() => api("console/teams/logo", { team: c.teamId }, "DELETE"), "Logo removed")}>Remove logo</button>}
                <button className="btn-sec !min-h-9 !px-3 text-xs" onClick={() => act(() => api("console/teams", { id: c.teamId, access: !c.access }, "PATCH"), c.access ? "Captain access paused" : "Captain access resumed")}>{c.access ? "Pause access" : "Resume access"}</button>
                <button className="btn-sec !min-h-9 !px-3 text-xs" onClick={() => confirm(`Remove ${c.captain} as captain of ${c.teamName}? They keep their player account.`) && act(() => api("console/teams", { id: c.teamId, ownerUserId: null }, "PATCH"), "Captain removed")}>Remove captain</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
