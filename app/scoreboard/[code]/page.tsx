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
  if (!m) return <main className="grid min-h-dvh place-items-center bg-ink text-white">{error || "Loading…"}</main>;

  const games = m.status === "live" ? m.state.games : m.games;
  const gw = [0, 0];
  games.forEach((g) => gw[g[0] > g[1] ? 0 : 1]++);
  const ruleBadge = m.rules
    ? m.rules.timedMinutes
      ? `Timed ${m.rules.timedMinutes}m`
      : `${m.rules.scoring === "rally" ? "Rally" : "Side-out"} to ${m.rules.pointsTo}${m.rules.bestOf > 1 ? ` · Bo${m.rules.bestOf}` : ""}${m.rules.freezeAt ? ` · Freeze ${m.rules.freezeAt}` : m.rules.cap ? ` · Cap ${m.rules.cap}` : ""}`
    : "";

  const side = (i: 0 | 1) => (
    <div className={`flex items-center gap-4 px-6 py-6 ${m.status !== "live" && m.state.winner === i ? "bg-ball text-ink" : ""}`}>
      <span className={`h-5 w-5 shrink-0 rounded-full ${m.status === "live" && m.state.srv === i ? "bg-ball" : "bg-transparent"}`} aria-label={m.state.srv === i ? "Serving" : undefined} />
      <div className="min-w-0 flex-1">
        <span className="block truncate text-3xl font-bold sm:text-5xl">{m.names?.[i] ?? (i ? "Side B" : "Side A")}</span>
        {m.status === "live" && m.state.srv === i && (
          <span className="text-xs font-semibold uppercase tracking-wider text-ball">
            Serving{m.rules?.scoring === "sideout" && m.rules?.doubles ? ` · Server ${m.state.num}` : ""}
          </span>
        )}
      </div>
      <span className="flex gap-2 text-2xl tabular-nums opacity-75 sm:text-4xl">
        {games.map((g, k) => <span key={k} className="w-12 text-center">{g[i]}</span>)}
      </span>
      <span className="w-24 text-center text-6xl font-black tabular-nums sm:w-32 sm:text-8xl">
        {m.status === "live" ? m.state.sc[i] : gw[i]}
      </span>
    </div>
  );

  const recent = (m.log ?? []).slice(-18);

  return (
    <main className="flex min-h-dvh flex-col bg-ink text-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-4 text-sm sm:text-base">
        <div className="flex flex-wrap items-center gap-2">
          <a href={m.tournament ? `/t/${m.tournament.code}` : "/"} className="font-bold text-ball hover:underline">FLEXON</a>
          {m.tournament && <span className="opacity-80">{m.tournament.name}</span>}
          {m.category && <span className="rounded bg-white/10 px-2 py-0.5 text-xs">{m.category.name} · {m.category.formatName}</span>}
          {m.title && <span className="opacity-70">{m.title}</span>}
        </div>
        <div className="flex items-center gap-2">
          {ruleBadge && <span className="rounded border border-white/20 px-2 py-0.5 text-xs opacity-80">{ruleBadge}</span>}
          {m.court && <span>Court {m.court}</span>}
          {m.status === "live" ? (
            <b className="rounded bg-live px-2 py-0.5 text-xs">LIVE</b>
          ) : (
            <span className="opacity-70">{m.status === "upcoming" ? "Up next" : m.status === "walkover" ? "Walkover" : "Final"}</span>
          )}
        </div>
      </header>

      {m.tie && (
        <div className="flex items-center justify-between bg-white/5 px-6 py-2 text-xs sm:text-sm">
          <span className="uppercase tracking-wide opacity-75">{m.tie.round ?? "Team tie"}</span>
          <b>{m.tie.nameA} {m.tie.score[0]} – {m.tie.score[1]} {m.tie.nameB}</b>
          <span className="opacity-75">{m.event ?? ""}</span>
        </div>
      )}

      <section className="flex flex-1 flex-col justify-center divide-y divide-white/15">{side(0)}{side(1)}</section>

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
