"use client";
// Public tournament centre: every category with its format, dynamic groupings, fixtures,
// live matches, brackets, standings, champions, and direct player registration link.
import { Brand } from "@/components/brand";
import { use, useState } from "react";
import { StageView, Standings, useLive, MatchCard, scoringSummary, type Detail } from "@/components/tournament";

export default function TournamentPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { data: d, error } = useLive<Detail>(`/api/tournaments/${code}/live`, 5000);
  const [cat, setCat] = useState<string | null>(null);
  const [tab, setTab] = useState<"draw" | "fixtures" | "standings" | "rules">("draw");

  if (error && !d) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <h1 className="font-display text-4xl font-black uppercase">Tournament not found</h1>
          <p className="muted mt-1">{error}</p>
          <a className="btn mt-4" href="/">Back to Flexon Sports Hub</a>
        </div>
      </main>
    );
  }
  if (!d) return (
    <div className="min-h-dvh" aria-busy="true">
      <div className="h-12 bg-ink" />
      <div className="h-48 animate-pulse bg-court" />
      <div className="mx-auto max-w-6xl space-y-3 p-4">
        {[0, 1, 2].map((k) => <div key={k} className="h-20 animate-pulse bg-surface dark:bg-surface-dark" />)}
      </div>
    </div>
  );

  const current = d.categories.find((c) => c.id === cat) ?? d.categories[0];
  const stages = d.stages.filter((s) => s.category_id === current?.id).sort((a, b) => a.seq - b.seq);
  const catMatches = d.matches.filter((m) => m.category_id === current?.id);
  // Categories without format stages (older events) still have fixtures: open those instead of an empty draw
  const view = tab === "draw" && !stages.length && catMatches.length ? "fixtures" : tab;
  const catStandings = d.standings.filter((s) => stages.some((st) => st.id === s.stageId));
  const live = d.matches.filter((m) => m.status === "live");
  const today = new Date().toISOString().slice(0, 10);
  const regOpen = d.tournament.status === "upcoming" && (d.tournament.progress_step ?? 0) <= 2 && (!d.tournament.reg_open || d.tournament.reg_open <= today) && (!d.tournament.reg_close || d.tournament.reg_close >= today);

  const status = d.tournament.status;
  const facts = [
    d.tournament.venue || "Venue TBC",
    dateRange(d.tournament.start_date, d.tournament.end_date),
    `${d.tournament.courts} court${d.tournament.courts === 1 ? "" : "s"}`,
    d.tournament.fee_paise ? `₹${(d.tournament.fee_paise / 100).toLocaleString("en-IN")} ${d.tournament.fee_unit ?? ""}`.trim() : "Free entry",
  ];

  return (
    <div className="min-h-dvh">
      <div className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Brand label="Sports Hub" />
          <a href="/" className="text-sm opacity-70 hover:opacity-100">All events</a>
        </div>
      </div>
      <header className="relative overflow-hidden bg-court px-4 pb-8 pt-6 text-white">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-court-3 opacity-60" aria-hidden />
        <div className="relative mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <span className={`tag inline-flex items-center gap-1.5 ${status === "live" ? "bg-live text-white" : status === "done" ? "bg-white/20 text-white" : "bg-ball text-ink"}`}>
              {status === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
              {status === "live" ? "Live now" : status === "done" ? "Completed" : regOpen ? "Entries open" : status === "upcoming" ? "Coming up" : status}
            </span>
            <h1 className="mt-2 font-display text-[clamp(2.6rem,9vw,5.5rem)] font-black uppercase leading-[0.9] tracking-tight">{d.tournament.name}</h1>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/85">
              {facts.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </div>
          {regOpen && (
            <a href={`/#/enter/${code}`} className="btn bg-ball text-ink hover:bg-white">
              Enter tournament →
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4">
        {live.length > 0 && (
          <section>
            <h2 className="mb-2 flex items-center gap-2 font-display text-2xl font-black uppercase">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-live" />On court now <span className="muted font-sans text-sm font-semibold normal-case">{live.length} live · tap for scoreboard</span>
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {live.map((m) => <MatchCard key={m.id} m={m} onClick={() => { location.href = `/scoreboard/${m.code}`; }} />)}
            </div>
          </section>
        )}

        {(d.champions?.length ?? 0) > 0 && (
          <section className="card bg-ball/10">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">Champions</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {d.champions!.map((ch) => (
                <div key={ch.id} className="border border-line bg-white p-2.5 text-sm dark:border-line-dark dark:bg-[#111]">
                  <span className="muted block text-xs">{ch.category}</span>
                  <b>{ch.teamName || ch.names.join(" / ") || "Champion"}</b>
                </div>
              ))}
            </div>
          </section>
        )}

        {d.categories.length > 0 && (
          <section aria-label="Categories">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="font-display text-2xl font-black uppercase">Categories</h2>
              {d.categories.length > 1 && <span className="muted text-xs">{d.categories.length} categories{d.categories.length > 2 ? " · swipe for more" : ""}</span>}
            </div>
            <div className="relative">
              <nav className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1">
                {d.categories.map((c) => {
                  const count = (d.entries ?? []).filter((e) => e.category_id === c.id).length;
                  const on = c.id === current?.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setCat(c.id)}
                      aria-pressed={on}
                      className={`w-60 shrink-0 snap-start border px-3 py-2.5 text-left text-sm transition-colors ${
                        on ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line hover:border-ink dark:border-line-dark dark:hover:border-ball"
                      }`}
                    >
                      <b className="block truncate">{c.name}</b>
                      <span className="block truncate text-xs opacity-75">
                        {c.format?.name ?? "Custom"} · {c.participant === "team" ? "Teams" : c.participant === "player" ? "Singles" : "Doubles"}
                        {count || c.capacity ? ` · ${count}${c.capacity ? `/${c.capacity}` : ""} entries` : ""}
                      </span>
                    </button>
                  );
                })}
              </nav>
              <span className="pointer-events-none absolute inset-y-0 -right-4 w-10 bg-gradient-to-l from-white dark:from-[#0c0e0f]" aria-hidden />
            </div>
          </section>
        )}

        {(d.teams?.length ?? 0) > 0 && (
          <section aria-label="Teams">
            <h2 className="mb-2 font-display text-2xl font-black uppercase">Teams</h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {d.teams!.map((tm) => (
                <li key={tm.id} className="flex min-w-0 items-center gap-3 border border-line p-3 dark:border-line-dark">
                  {tm.crest_url
                    ? <img src={tm.crest_url} alt={`${tm.name} logo`} className="h-11 w-11 shrink-0 rounded-full border border-line bg-white object-cover dark:border-line-dark" loading="lazy" />
                    : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full font-display text-lg font-black text-white" style={{ background: tm.colour ?? "#1E7A46" }}>{tm.name.split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>}
                  <span className="min-w-0"><b className="block truncate text-sm">{tm.name}</b>{tm.owner_name && <small className="muted block truncate">Captain {tm.owner_name}</small>}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div role="tablist" className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto border-b border-line px-4 text-sm font-semibold dark:border-line-dark">
          {([["draw", "Draw"], ["fixtures", `Fixtures (${catMatches.length})`], ["standings", "Standings"], ["rules", "Format & rules"]] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={view === k} onClick={() => setTab(k)} className={`shrink-0 whitespace-nowrap border-b-2 py-2.5 ${view === k ? "border-court text-court dark:border-ball dark:text-ball" : "muted border-transparent hover:text-ink dark:hover:text-white"}`}>
              {label}
            </button>
          ))}
        </div>

        {view === "draw" && (
          <div className="space-y-6">
            {stages.map((s) => (
              <section key={s.id} className="space-y-3">
                <div className="flex flex-wrap items-baseline gap-3">
                  <h2 className="text-xl font-bold">{s.seq}. {s.name}</h2>
                  <span className={`tag ${s.status === "done" ? "bg-pitch text-white" : s.status === "active" ? "bg-ball text-ink" : "bg-surface dark:bg-surface-dark"}`}>
                    {s.status === "done" ? "Complete" : s.status === "active" ? "In progress" : "Not started"}
                  </span>
                  <span className="muted text-xs">{scoringSummary(s.scoring)}</span>
                </div>
                <StageView d={d} stage={s} onPick={(m) => { location.href = `/scoreboard/${m.code}`; }} />
              </section>
            ))}
            {!stages.length && <Empty title="Draw not published yet" body="The organiser hasn't generated the draw for this category. Check back closer to the start." />}
          </div>
        )}

        {view === "fixtures" && (
          <section className="space-y-5">
            {([["live", "On court"], ["upcoming", "Up next"], ["done", "Results"]] as const).map(([k, label]) => {
              const list = catMatches.filter((m) => (k === "done" ? ["done", "walkover", "cancelled"].includes(m.status) : m.status === k));
              if (!list.length) return null;
              return (
                <div key={k} className="space-y-2">
                  <h3 className="muted text-xs font-bold uppercase tracking-wider">{label} · {list.length}</h3>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {list.map((m) => <MatchCard key={m.id} m={m} onClick={() => { location.href = `/scoreboard/${m.code}`; }} />)}
                  </div>
                </div>
              );
            })}
            {!catMatches.length && <Empty title="No fixtures yet" body="Matches appear here once the draw is made and courts are scheduled." />}
          </section>
        )}

        {view === "standings" && (
          <section className="space-y-6">
            {catStandings.filter((s) => s.groups.length > 0).map((s) => {
              const stObj = stages.find((x) => x.id === s.stageId);
              return (
                <div key={s.stageId} className="space-y-2">
                  <h3 className="font-bold">{stObj?.name ?? "Standings"}</h3>
                  <Standings groups={s.groups} kind={s.kind} qualify={s.qualify ?? 0} />
                </div>
              );
            })}
            {!catStandings.some((s) => s.groups.length > 0) && <Empty title="No standings table" body="Tables show here for pool, round-robin and ladder stages once results come in." />}
          </section>
        )}

        {view === "rules" && current && (
          <section className="card space-y-3 text-sm">
            <div>
              <h3 className="font-bold">{current.format?.name ?? "Format"} ({current.format?.family ?? "Custom"})</h3>
              <p className="muted">Participant type: {current.participant} · Stages: {stages.map((s) => `${s.name} (${scoringSummary(s.scoring)})`).join(" → ") || "None"}</p>
            </div>
            {d.tournament.rules && (
              <div>
                <h4 className="font-semibold">Tournament rules</h4>
                <p className="whitespace-pre-line">{d.tournament.rules}</p>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="border border-dashed border-line px-5 py-8 text-center dark:border-line-dark">
      <p className="font-display text-xl font-black uppercase">{title}</p>
      <p className="muted mx-auto mt-1 max-w-sm text-sm">{body}</p>
    </div>
  );
}

/** "28 Sep – 1 Oct 2026", "12 Jun 2026" */
function dateRange(start: string, end: string) {
  const f = (s: string, o: Intl.DateTimeFormatOptions) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", o);
  if (!start) return "Dates TBC";
  if (!end || end === start) return f(start, { day: "numeric", month: "short", year: "numeric" });
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${f(start, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" })} – ${f(end, { day: "numeric", month: "short", year: "numeric" })}`;
}
