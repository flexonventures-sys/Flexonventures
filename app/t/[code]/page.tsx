"use client";
// Public tournament centre: every category with its format, dynamic groupings, fixtures,
// live matches, brackets, standings, champions, and direct player registration link.
import { use, useState } from "react";
import { StageView, Standings, useLive, MatchCard, scoringSummary, type Detail } from "@/components/tournament";

export default function TournamentPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { data: d, error } = useLive<Detail>(`/api/tournaments/${code}/live`, 5000);
  const [cat, setCat] = useState<string | null>(null);
  const [tab, setTab] = useState<"draw" | "fixtures" | "standings" | "rules">("draw");

  if (error && !d) {
    return (
      <main className="p-6">
        <h1 className="text-2xl font-bold">Tournament not found</h1>
        <p className="muted">{error}</p>
        <a className="underline" href="/">Back to Flexon Sports Hub</a>
      </main>
    );
  }
  if (!d) return <main className="muted p-6">Loading…</main>;

  const current = d.categories.find((c) => c.id === cat) ?? d.categories[0];
  const stages = d.stages.filter((s) => s.category_id === current?.id).sort((a, b) => a.seq - b.seq);
  const catMatches = d.matches.filter((m) => m.category_id === current?.id);
  const catStandings = d.standings.filter((s) => stages.some((st) => st.id === s.stageId));
  const live = d.matches.filter((m) => m.status === "live");
  const today = new Date().toISOString().slice(0, 10);
  const regOpen = d.tournament.status === "upcoming" && (d.tournament.progress_step ?? 0) <= 2 && (!d.tournament.reg_open || d.tournament.reg_open <= today) && (!d.tournament.reg_close || d.tournament.reg_close >= today);

  return (
    <div className="min-h-dvh">
      <header className="bg-ink px-4 py-5 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4">
          <div>
            <a href="/" className="text-sm opacity-70 hover:opacity-100">← Flexon Sports Hub</a>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-bold">{d.tournament.name}</h1>
              <span className={`tag ${d.tournament.status === "live" ? "bg-live text-white" : d.tournament.status === "done" ? "bg-white/15 text-white" : "bg-ball text-ink"}`}>
                {d.tournament.status === "live" ? "Live now" : d.tournament.status === "done" ? "Completed" : regOpen ? "Entries open" : d.tournament.status}
              </span>
            </div>
            <p className="mt-1 text-sm opacity-75">
              {d.tournament.venue || "Venue TBC"} · {d.tournament.start_date}
              {d.tournament.end_date !== d.tournament.start_date ? ` to ${d.tournament.end_date}` : ""} · {d.tournament.courts} courts
              {d.tournament.fee_paise ? ` · ₹${(d.tournament.fee_paise / 100).toLocaleString("en-IN")} ${d.tournament.fee_unit ?? ""}` : " · Free entry"}
            </p>
          </div>
          {regOpen && (
            <a href={`/#/enter/${code}`} className="btn">
              Enter tournament →
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4">
        {live.length > 0 && (
          <section>
            <h2 className="mb-2 flex items-center gap-2 font-bold">
              <span className="h-2 w-2 animate-pulse rounded-full bg-live" />On court now ({live.length})
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {live.map((m) => <a key={m.id} href={`/scoreboard/${m.code}`}><MatchCard m={m} /></a>)}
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

        <nav className="flex gap-2 overflow-x-auto" aria-label="Categories">
          {d.categories.map((c) => {
            const count = (d.entries ?? []).filter((e) => e.category_id === c.id).length;
            return (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                aria-pressed={c.id === current?.id}
                className={`shrink-0 border px-3 py-2 text-left text-sm ${
                  c.id === current?.id ? "border-ink bg-ink text-white dark:border-ball dark:bg-ball dark:text-ink" : "border-line dark:border-line-dark"
                }`}
              >
                <b className="block">{c.name}</b>
                <span className="text-xs opacity-75">
                  {c.format?.name ?? "Custom"} · {c.participant === "team" ? "Teams" : c.participant === "player" ? "Singles/Solo" : "Doubles"} · {count}{c.capacity ? `/${c.capacity}` : ""} entries
                </span>
              </button>
            );
          })}
        </nav>

        <div className="flex gap-4 border-b border-line text-sm font-semibold dark:border-line-dark">
          {([["draw", "Draw & stages"], ["fixtures", `Fixtures (${catMatches.length})`], ["standings", "Standings & groups"], ["rules", "Format & rules"]] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} className={`border-b-2 py-2 ${tab === k ? "border-court text-court" : "border-transparent muted"}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === "draw" && (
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
            {!stages.length && <p className="muted">No stages configured for this category yet.</p>}
          </div>
        )}

        {tab === "fixtures" && (
          <section className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {catMatches.map((m) => <MatchCard key={m.id} m={m} onClick={() => { location.href = `/scoreboard/${m.code}`; }} />)}
            </div>
            {!catMatches.length && <p className="muted text-sm">No fixtures scheduled in this category yet.</p>}
          </section>
        )}

        {tab === "standings" && (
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
            {!catStandings.some((s) => s.groups.length > 0) && <p className="muted text-sm">No standings table for this category yet.</p>}
          </section>
        )}

        {tab === "rules" && current && (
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
