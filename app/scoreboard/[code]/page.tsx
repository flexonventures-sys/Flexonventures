"use client";
// Full-screen live scoreboard for a match (court TV, stream overlay, phones). Polls every 2 seconds.
import { use } from "react";
import { useLive } from "@/components/tournament";

type Live = {
  id: string; status: string; court: number | null; games: [number, number][]; call: string; stream: string | null; referee?: string | null;
  title?: string; event?: string | null;
  tournament?: { code: string; name: string } | null;
  category?: { name: string; formatName: string } | null;
  tie?: { round: string | null; nameA: string; nameB: string; score: [number, number]; winnerTeam: string | null } | null;
  rules?: { scoring: string; pointsTo: number; bestOf: number; winBy: number; cap: number | null; freezeAt: number | null; timedMinutes: number | null; doubles: boolean };
  log?: { w: 0 | 1; t: number }[];
  state: { sc: [number, number]; srv: 0 | 1; num: 1 | 2; gw: [number, number]; done: boolean; winner: 0 | 1 | null; games: [number, number][] };
  names?: [string, string];
};

export default function Scoreboard({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { data: m, error } = useLive<Live>(`/api/matches/${code}`, 2000);
  if (!m) return (
    <main className="grid min-h-dvh place-items-center bg-ink px-6 text-center text-white">
      <div>
        <p className="font-display text-3xl font-black uppercase">{error ? "Match not found" : "Loading…"}</p>
        {error && <a href="/" className="mt-3 inline-block text-sm text-ball underline">Back to Flexon Sports Hub</a>}
      </div>
    </main>
  );

  const games = m.status === "live" ? m.state.games : m.games;
  const gw = [0, 0];
  games.forEach((g) => gw[g[0] > g[1] ? 0 : 1]++);
  const ruleBadge = m.rules
    ? m.rules.timedMinutes
      ? `Timed ${m.rules.timedMinutes}m`
      : `${m.rules.scoring === "rally" ? "Rally" : "Side-out"} to ${m.rules.pointsTo}${m.rules.bestOf > 1 ? ` · Bo${m.rules.bestOf}` : ""}${m.rules.freezeAt ? ` · Freeze ${m.rules.freezeAt}` : m.rules.cap ? ` · Cap ${m.rules.cap}` : ""}`
    : "";

  const live = m.status === "live";
  const upcoming = m.status === "upcoming";
  const side = (i: 0 | 1) => {
    const serving = live && m.state.srv === i;
    const winner = !live && !upcoming && m.state.winner === i;
    return (
      <div className={`flex items-center gap-4 px-5 py-5 sm:gap-8 sm:px-10 sm:py-8 ${winner ? "bg-ball text-ink" : ""}`}>
        <div className="min-w-0 flex-1">
          <span className="font-display block text-[clamp(1.75rem,7vw,4.5rem)] font-extrabold uppercase leading-[0.95] tracking-tight [overflow-wrap:anywhere]">
            {m.names?.[i] ?? (i ? "Side B" : "Side A")}
          </span>
          <div className="mt-2 flex min-h-6 flex-wrap items-center gap-2">
            {serving && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ball px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-ink">
                <span className="h-2 w-2 rounded-full bg-ink" />Serving{m.rules?.scoring === "sideout" && m.rules?.doubles ? ` · ${m.state.num}` : ""}
              </span>
            )}
            {winner && <span className="text-xs font-bold uppercase tracking-wider">Winner</span>}
            {games.map((g, k) => (
              <span key={k} className={`w-9 rounded text-center text-sm font-bold tabular-nums leading-6 ${g[i] > g[1 - i] ? (winner ? "bg-ink text-ball" : "bg-white/90 text-ink") : winner ? "bg-ink/10" : "bg-white/10"}`} title={`Game ${k + 1}`}>
                {g[i]}
              </span>
            ))}
          </div>
        </div>
        {!upcoming && (
          <span className={`font-display shrink-0 text-right text-[clamp(4.5rem,22vw,11rem)] font-black leading-none tabular-nums ${serving ? "text-ball" : ""}`}>
            {live ? m.state.sc[i] : gw[i]}
          </span>
        )}
      </div>
    );
  };

  const recent = (m.log ?? []).slice(-18);

  return (
    <main className="flex min-h-dvh flex-col bg-ink text-white">
      <header className="border-b border-white/10 px-5 py-3 sm:px-10 sm:py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <a href={m.tournament ? `/t/${m.tournament.code}` : "/"} className="flex shrink-0 items-center gap-2 font-display text-lg font-black tracking-wide text-white hover:text-ball">
              <span className="h-3.5 w-3.5 rounded-full bg-ball" />FLEXON
            </a>
            {m.tournament && <span className="truncate text-sm opacity-75 sm:text-base">{m.tournament.name}</span>}
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm">
            {m.court && <span className="font-semibold">Court {m.court}</span>}
            {live ? (
              <b className="inline-flex items-center gap-1.5 rounded bg-live px-2 py-0.5 text-xs"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />LIVE</b>
            ) : (
              <span className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${upcoming ? "bg-white/10" : "bg-ball text-ink"}`}>{upcoming ? "Up next" : m.status === "walkover" ? "Walkover" : "Final"}</span>
            )}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-70 sm:text-sm">
          {m.category && <span>{m.category.name} · {m.category.formatName}</span>}
          {m.title && <span>{m.title}</span>}
          {ruleBadge && <span>{ruleBadge}</span>}
          {m.referee && <span>Referee {m.referee}</span>}
        </div>
      </header>

      {m.tie && (
        <div className="flex items-center justify-between bg-white/5 px-6 py-2 text-xs sm:text-sm">
          <span className="uppercase tracking-wide opacity-75">{m.tie.round ?? "Team tie"}</span>
          <b>{m.tie.nameA} {m.tie.score[0]} – {m.tie.score[1]} {m.tie.nameB}</b>
          <span className="opacity-75">{m.event ?? ""}</span>
        </div>
      )}

      <section className="flex flex-1 flex-col justify-center">
        {side(0)}
        <div className="flex items-center gap-3 px-5 sm:px-10" aria-hidden>
          <span className="h-px flex-1 bg-white/15" />
          {upcoming && <span className="font-display text-xl font-black uppercase tracking-widest text-ball">vs</span>}
          <span className="h-px flex-1 bg-white/15" />
        </div>
        {side(1)}
      </section>

      {recent.length > 0 && (
        <div className="flex items-center justify-center gap-1.5 px-6 pb-2" aria-label="Recent rally momentum">
          <span className="mr-2 text-xs uppercase tracking-wide opacity-50">Last {recent.length} rallies</span>
          {recent.map((r, idx) => (
            <span key={idx} className={`h-2.5 w-2.5 rounded-full ${r.w === 0 ? "bg-court" : "bg-ball"}`} title={r.w === 0 ? m.names?.[0] : m.names?.[1]} />
          ))}
        </div>
      )}

      {m.status === "live" && (
        <footer className="border-t border-white/10 px-6 py-5 text-center text-4xl font-bold tracking-widest tabular-nums sm:text-6xl">
          {m.call}
        </footer>
      )}
    </main>
  );
}
