/**
 * Round-by-round formats (production, Format Library): the organiser makes one round at a time and each round is
 * paired from the results so far. Pure: the entries come in seeding order, the played matches as results, the
 * randomness from a passed seed.
 *
 * A side is a list of entry ids: one entry for pair formats (a pair, or a singles player), two entries for the
 * formats where players change partners every round (each entry is one player).
 */
import { type FormatId, PARTNER_FORMAT_IDS } from '../../contract/formats';
import { createRandom, shuffle } from '../random';
import { roundRobin } from './groups';

export type RoundSide = string[];
export interface PlayedRound {
  /** 1-based round. */
  round: number;
  /** Order of the match inside its round: court rank for King of the Court and the shootout. */
  index: number;
  sides: [RoundSide, RoundSide];
  /** Null while not completed. */
  winner: 0 | 1 | null;
  points: [number, number];
  games: [number, number];
}
export interface RoundsInput {
  format: FormatId;
  /** Entry ids in seeding order. */
  entries: readonly string[];
  played: readonly PlayedRound[];
  /** Rounds to make; null runs until the format is decided. */
  rounds: number | null;
  seed: number;
}
export type RoundPlan =
  | { ok: true; round: number; matches: [RoundSide, RoundSide][]; byes: string[] }
  | { ok: false; reason: 'complete' | 'pending' | 'too_few' };

export const PARTNER_FORMATS: readonly FormatId[] = PARTNER_FORMAT_IDS;
const POOL_FORMATS: readonly FormatId[] = ['pools_double_elim', 'rr_double_elim_flights'];

interface Stat {
  id: string;
  seed: number;
  played: number;
  won: number;
  lost: number;
  pf: number;
  pa: number;
  gf: number;
  ga: number;
  /** Result by round: W, L, or B (sat out). */
  history: string[];
  opponents: Set<string>;
  partners: Set<string>;
  sat: number;
}

function statsOf(entries: readonly string[], played: readonly PlayedRound[], upTo = Infinity): Map<string, Stat> {
  const stats = new Map<string, Stat>(
    entries.map((id, seed) => [id, { id, seed, played: 0, won: 0, lost: 0, pf: 0, pa: 0, gf: 0, ga: 0, history: [], opponents: new Set(), partners: new Set(), sat: 0 }]),
  );
  const last = Math.min(upTo, Math.max(0, ...played.map((m) => m.round)));
  for (let r = 1; r <= last; r++) {
    const inRound = played.filter((m) => m.round === r);
    const seen = new Set<string>();
    for (const m of inRound) {
      ([0, 1] as const).forEach((s) => {
        const other = s === 0 ? 1 : 0;
        for (const id of m.sides[s]) {
          const st = stats.get(id);
          if (!st) continue;
          seen.add(id);
          m.sides[other].forEach((o) => st.opponents.add(o));
          m.sides[s].filter((p) => p !== id).forEach((p) => st.partners.add(p));
          if (m.winner === null) continue;
          st.played += 1;
          st.pf += m.points[s];
          st.pa += m.points[other];
          st.gf += m.games[s];
          st.ga += m.games[other];
          if (m.winner === s) st.won += 1;
          else st.lost += 1;
          st.history.push(m.winner === s ? 'W' : 'L');
        }
      });
    }
    for (const st of stats.values())
      if (!seen.has(st.id)) {
        st.history.push('B');
        st.sat += 1;
      }
  }
  return stats;
}

const bySeed = (a: Stat, b: Stat) => a.seed - b.seed;
const byRecord = (a: Stat, b: Stat) => b.won - a.won || b.pf - b.pa - (a.pf - a.pa) || b.pf - a.pf || bySeed(a, b);
const byPoints = (a: Stat, b: Stat) => b.pf - a.pf || b.won - a.won || b.pf - b.pa - (a.pf - a.pa) || bySeed(a, b);

/** Greedy pairing down a ranked list, avoiding rematches where it can; the odd one out sits. */
function pairDown(list: Stat[]): { matches: [RoundSide, RoundSide][]; byes: string[] } {
  const left = [...list];
  const byes: string[] = [];
  if (left.length % 2 === 1) {
    // The lowest-ranked entry that has sat out least.
    const fewest = Math.min(...left.map((s) => s.sat));
    const index = left.map((s) => s.sat).lastIndexOf(fewest);
    byes.push(...left.splice(index, 1).map((s) => s.id));
  }
  const matches: [RoundSide, RoundSide][] = [];
  while (left.length > 1) {
    const a = left.shift() as Stat;
    let j = left.findIndex((b) => !a.opponents.has(b.id));
    if (j === -1) j = 0;
    const [b] = left.splice(j, 1) as [Stat];
    matches.push([[a.id], [b.id]]);
  }
  return { matches, byes };
}

/** Top against bottom (1 v 8, 2 v 7): the first round of a seeded draw. */
function foldPair(list: Stat[]): { matches: [RoundSide, RoundSide][]; byes: string[] } {
  const left = [...list];
  const byes = left.length % 2 === 1 ? [(left.shift() as Stat).id] : [];
  const matches: [RoundSide, RoundSide][] = [];
  for (let i = 0; i < left.length / 2; i++) matches.push([[(left[i] as Stat).id], [(left[left.length - 1 - i] as Stat).id]]);
  return { matches, byes };
}

/** Groups of four in order, the first and fourth against the second and third; the rest sit out. */
function foursOf(order: Stat[]): { matches: [RoundSide, RoundSide][]; byes: string[] } {
  const extra = order.length % 4;
  // Who sits: the players who have sat out least, from the bottom.
  const sitters = new Set(
    [...order]
      .reverse()
      .sort((a, b) => a.sat - b.sat)
      .slice(0, extra)
      .map((s) => s.id),
  );
  const playing = order.filter((s) => !sitters.has(s.id));
  const matches: [RoundSide, RoundSide][] = [];
  for (let i = 0; i + 3 < playing.length; i += 4) {
    const [a, b, c, d] = playing.slice(i, i + 4) as [Stat, Stat, Stat, Stat];
    matches.push([[a.id, d.id], [b.id, c.id]]);
  }
  return { matches, byes: [...sitters] };
}

/** The order of the courts after a round: winners up a court, losers down (court 1 is the top). */
function upAndDown(last: readonly PlayedRound[], stats: Map<string, Stat>, perCourt: 1 | 2, waiting: string[]): string[] {
  const courts = [...last].sort((a, b) => a.index - b.index);
  const n = courts.length;
  const winners = courts.map((m) => (m.winner === null ? m.sides[0] : m.sides[m.winner]));
  const losers = courts.map((m) => (m.winner === null ? m.sides[1] : m.sides[m.winner === 0 ? 1 : 0]));
  const next: string[][] = [];
  for (let i = 0; i < n; i++) {
    if (n === 1) next.push([...(winners[0] ?? []), ...(losers[0] ?? [])]);
    else if (i === 0) next.push([...(winners[0] ?? []), ...(winners[1] ?? [])]);
    else if (i === n - 1) next.push([...(losers[i - 1] ?? []), ...(losers[i] ?? [])]);
    else next.push([...(losers[i - 1] ?? []), ...(winners[i + 1] ?? [])]);
  }
  // Players waiting come in on the bottom court in place of its losers, who wait next.
  let order = next.flat();
  if (waiting.length > 0) {
    const out = (losers[n - 1] ?? []).slice(0, Math.min(waiting.length, perCourt));
    order = [...order.filter((id) => !out.includes(id)), ...waiting.slice(0, out.length), ...out, ...waiting.slice(out.length)];
  }
  return order.filter((id) => stats.has(id));
}

/** Double elimination by losses: the unbeaten play each other, so do the once-beaten; two losses and out. */
function doubleElim(pool: Stat[], losses: (s: Stat) => number): { matches: [RoundSide, RoundSide][]; byes: string[] } | null {
  const alive = pool.filter((s) => losses(s) < 2);
  if (alive.length <= 1) return null;
  if (alive.length === 2) return { matches: [[[(alive[0] as Stat).id], [(alive[1] as Stat).id]]], byes: [] };
  const unbeaten = pairDown(alive.filter((s) => losses(s) === 0).sort(bySeed));
  const once = pairDown(alive.filter((s) => losses(s) === 1).sort(bySeed));
  return { matches: [...unbeaten.matches, ...once.matches], byes: [...unbeaten.byes, ...once.byes] };
}

/** Snake seeding into pools of four to six. */
function poolsOf(entries: readonly string[]): string[][] {
  const count = Math.max(1, Math.round(entries.length / 5));
  const pools: string[][] = Array.from({ length: count }, () => []);
  entries.forEach((id, i) => {
    const lap = Math.floor(i / count);
    (pools[lap % 2 === 0 ? i % count : count - 1 - (i % count)] as string[]).push(id);
  });
  return pools;
}

export function nextRound(input: RoundsInput): RoundPlan {
  const { format, entries, played } = input;
  const partner = PARTNER_FORMATS.includes(format);
  if (entries.length < (partner ? 4 : 2)) return { ok: false, reason: 'too_few' };
  if (played.some((m) => m.winner === null)) return { ok: false, reason: 'pending' };
  const done = Math.max(0, ...played.map((m) => m.round));
  const round = done + 1;
  if (input.rounds !== null && round > input.rounds) return { ok: false, reason: 'complete' };
  const stats = statsOf(entries, played);
  const all = entries.map((id) => stats.get(id) as Stat);
  const lastRound = played.filter((m) => m.round === done);
  const plan = (p: { matches: [RoundSide, RoundSide][]; byes: string[] } | null): RoundPlan =>
    p && p.matches.length > 0 ? { ok: true, round, ...p } : { ok: false, reason: 'complete' };

  switch (format) {
    case 'swiss':
      return plan(round === 1 ? foldPair(all) : pairDown([...all].sort(byRecord)));
    case 'double_elim':
      return plan(doubleElim(all, (s) => s.lost));
    case 'compass': {
      // Entries with the same results so far meet: East, West, North, South and the rest of the compass.
      const groups = new Map<string, Stat[]>();
      for (const s of all) {
        const key = s.history.map((h) => (h === 'B' ? 'W' : h)).join('');
        groups.set(key, [...(groups.get(key) ?? []), s]);
      }
      const matches: [RoundSide, RoundSide][] = [];
      const byes: string[] = [];
      for (const group of groups.values()) {
        if (group.length < 2) {
          byes.push(...group.map((s) => s.id));
          continue;
        }
        const p = foldPair(group.sort(bySeed));
        matches.push(...p.matches);
        byes.push(...p.byes);
      }
      return plan({ matches, byes });
    }
    case 'king_court': {
      if (round === 1) return plan(pairDown(all));
      const sat = all.filter((s) => s.history[done - 1] === 'B').map((s) => s.id);
      const order = upAndDown(lastRound, stats, 1, sat);
      const playing = order.slice(0, order.length - (order.length % 2));
      const matches: [RoundSide, RoundSide][] = [];
      for (let i = 0; i + 1 < playing.length; i += 2) matches.push([[playing[i] as string], [playing[i + 1] as string]]);
      return plan({ matches, byes: order.slice(playing.length) });
    }
    case 'shootout': {
      if (round === 1) return plan(foursOf(all));
      const sat = all.filter((s) => s.history[done - 1] === 'B').map((s) => s.id);
      const order = upAndDown(lastRound, stats, 2, sat).map((id) => stats.get(id) as Stat);
      // New partners on every court: the first and fourth against the second and third of the court's four.
      const playing = order.slice(0, order.length - (order.length % 4));
      const matches: [RoundSide, RoundSide][] = [];
      for (let i = 0; i + 3 < playing.length; i += 4) {
        const [a, b, c, d] = playing.slice(i, i + 4) as [Stat, Stat, Stat, Stat];
        matches.push([[a.id, c.id], [b.id, d.id]]);
      }
      return plan({ matches, byes: order.slice(playing.length).map((s) => s.id) });
    }
    case 'ladder': {
      // Replay the ladder: a lower rung that wins swaps places with the rung above.
      const ladder = [...entries];
      for (let r = 1; r <= done; r++)
        for (const m of played.filter((x) => x.round === r)) {
          const [a, b] = [m.sides[0][0] as string, m.sides[1][0] as string];
          const [ia, ib] = [ladder.indexOf(a), ladder.indexOf(b)];
          const loser = m.winner === 0 ? b : a;
          const winner = m.winner === 0 ? a : b;
          if (ladder.indexOf(winner) > ladder.indexOf(loser)) {
            ladder[Math.min(ia, ib)] = winner;
            ladder[Math.max(ia, ib)] = loser;
          }
        }
      const start = round % 2 === 1 ? 0 : 1;
      const matches: [RoundSide, RoundSide][] = [];
      for (let i = start; i + 1 < ladder.length; i += 2) matches.push([[ladder[i] as string], [ladder[i + 1] as string]]);
      const playing = new Set(matches.flat(2));
      return plan({ matches, byes: ladder.filter((id) => !playing.has(id)) });
    }
    case 'rotating':
    case 'americano': {
      // The circle method gives every player a new partner each round; pairs meet the next pair along.
      const rounds = roundRobin(entries);
      const turn = rounds[(round - 1) % Math.max(1, rounds.length)];
      if (!turn) return { ok: false, reason: 'complete' };
      const pairs = turn.matches;
      const shift = (round - 1) % Math.max(1, pairs.length);
      const rotated = [...pairs.slice(shift), ...pairs.slice(0, shift)];
      const matches: [RoundSide, RoundSide][] = [];
      for (let i = 0; i + 1 < rotated.length; i += 2) matches.push([[...(rotated[i] as [string, string])], [...(rotated[i + 1] as [string, string])]]);
      const playing = new Set(matches.flat(2));
      return plan({ matches, byes: entries.filter((id) => !playing.has(id)) });
    }
    case 'mexicano':
      return plan(foursOf(round === 1 ? all : [...all].sort(byPoints)));
    case 'scramble': {
      const next = createRandom(input.seed + round * 7919);
      return plan(foursOf(shuffle(all, Math.floor(next() * 2 ** 31))));
    }
    case 'pools_double_elim':
    case 'rr_double_elim_flights': {
      const pools = poolsOf(entries);
      const poolRounds = Math.max(...pools.map((p) => roundRobin(p).length));
      if (round <= poolRounds) {
        const matches: [RoundSide, RoundSide][] = [];
        const byes: string[] = [];
        for (const pool of pools) {
          const turn = roundRobin(pool)[round - 1];
          if (!turn) continue;
          matches.push(...turn.matches.map(([a, b]): [RoundSide, RoundSide] => [[a], [b]]));
          if (turn.bye) byes.push(turn.bye);
        }
        return plan({ matches, byes });
      }
      // After the pools: losses count from the playoff rounds only.
      const poolStats = statsOf(entries, played, poolRounds);
      const ranked = pools.map((pool) => pool.map((id) => poolStats.get(id) as Stat).sort(byRecord));
      const losses = (s: Stat) => played.filter((m) => m.round > poolRounds && m.winner !== null && m.sides[m.winner === 0 ? 1 : 0].includes(s.id)).length;
      const flights =
        format === 'pools_double_elim'
          ? [ranked.flatMap((pool) => pool.slice(0, Math.max(1, Math.ceil(pool.length / 2))))]
          : [ranked.flatMap((pool) => pool.slice(0, Math.ceil(pool.length / 2))), ranked.flatMap((pool) => pool.slice(Math.ceil(pool.length / 2)))];
      const matches: [RoundSide, RoundSide][] = [];
      const byes: string[] = [];
      for (const flight of flights) {
        const p = doubleElim(
          flight.map((s) => stats.get(s.id) as Stat),
          losses,
        );
        if (p) {
          matches.push(...p.matches);
          byes.push(...p.byes);
        }
      }
      return plan({ matches, byes });
    }
    default:
      return { ok: false, reason: 'complete' };
  }
}

export interface RoundsRow {
  id: string;
  rank: number;
  played: number;
  won: number;
  lost: number;
  gamesFor: number;
  gamesAgainst: number;
  pointsFor: number;
  pointsAgainst: number;
}

/** The table of a round-by-round format: by points scored (Americano, Mexicano), the ladder, losses, or wins. */
export function roundsStandings(format: FormatId, entries: readonly string[], played: readonly PlayedRound[]): RoundsRow[] {
  const stats = statsOf(entries, played);
  const all = entries.map((id) => stats.get(id) as Stat);
  let order: Stat[];
  if (format === 'americano' || format === 'mexicano') order = [...all].sort(byPoints);
  else if (format === 'double_elim' || POOL_FORMATS.includes(format)) order = [...all].sort((a, b) => a.lost - b.lost || byRecord(a, b));
  else if (format === 'ladder') {
    const ladder = [...entries];
    for (const m of [...played].sort((a, b) => a.round - b.round || a.index - b.index)) {
      if (m.winner === null) continue;
      const [a, b] = [m.sides[0][0] as string, m.sides[1][0] as string];
      const [winner, loser] = m.winner === 0 ? [a, b] : [b, a];
      const [iw, il] = [ladder.indexOf(winner), ladder.indexOf(loser)];
      if (iw > il) {
        ladder[il] = winner;
        ladder[iw] = loser;
      }
    }
    order = ladder.map((id) => stats.get(id) as Stat);
  } else order = [...all].sort(byRecord);
  return order.map((s, i) => ({ id: s.id, rank: i + 1, played: s.played, won: s.won, lost: s.lost, gamesFor: s.gf, gamesAgainst: s.ga, pointsFor: s.pf, pointsAgainst: s.pa }));
}
