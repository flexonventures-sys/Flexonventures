/**
 * The Tournament Builder's preview: what the tournament the organiser is building will look like once it is
 * made (groups, ties, playoff and knockout brackets, how many matches and how long on the courts), worked out
 * from the draft alone. Pure: no API, no clock; the screen draws it.
 */
import { categoryStructure, formatInfo } from '@/contract/formats';
import { tieMatchesOf } from '@/contract/tournament';
import type { Bracket, BracketMatch, BracketSlot, PlayoffPlan, PlayoffSpec, ThirdPlace, TieSource } from '@/contract/rules';
import { bestPlacedLabel, cupName, groupName, playoffTitle, sourceLabel } from '@/copy/league';
import { groupsLine } from '@/copy/category';
import { formatCopy } from '@/copy/formats';
import { groupKnockout, leaguePlayoffPlan, seededKnockout } from '@/lib/draw';

import { draftPayload, type WizardDraft } from './draft';

export type PreviewMatch = { id: string; title: string; a: string; b: string };
export type PreviewRound = { name: string; matches: PreviewMatch[] };
export type PreviewBracket = { title: string; rounds: PreviewRound[] };

export type PreviewPart = {
  key: string;
  title: string;
  /** "16 pairs, two groups of 8, the top 2 of each go through". */
  lines: string[];
  groups: { name: string; entries: string[] }[];
  brackets: PreviewBracket[];
  matches: number;
};

export type TournamentPreview = {
  parts: PreviewPart[];
  matches: number;
  /** Minutes of play on all courts together, and per court. */
  minutesPerCourt: number;
  days: number;
  courts: number;
  matchMinutes: number;
};

const LIMIT_SHOWN = 16;
const rrMatches = (n: number) => (n * (n - 1)) / 2;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/** Seeds into groups snake-wise (1 to A, 2 to B, ... back again), as the draw does. */
export function snakeGroups(labels: readonly string[], groups: number): string[][] {
  const out: string[][] = Array.from({ length: Math.max(1, groups) }, () => []);
  labels.forEach((label, i) => {
    const lap = Math.floor(i / out.length);
    const at = i % out.length;
    out[lap % 2 === 0 ? at : out.length - 1 - at]?.push(label);
  });
  return out;
}

/** A plan's ties as bracket columns, one bracket a cup; `label` names a side from the table. */
function brackets(specs: readonly PlayoffSpec[], label: (s: TieSource) => string): PreviewBracket[] {
  const cups = [...new Set(specs.map((s) => s.cup))];
  return cups.map((cup) => {
    const mine = specs.filter((s) => s.cup === cup);
    const rounds = [...new Set(mine.map((s) => s.round))].sort((a, b) => a - b);
    return {
      title: cupName[cup],
      rounds: rounds.map((round) => {
        const inRound = mine.filter((s) => s.round === round);
        const titles = inRound.map((s) => playoffTitle(s.key, s.stage));
        const name = titles.length === 1 ? (titles[0] ?? '') : [...new Set(titles.map((t) => t.replace(/ \d+$/, '')))].join(', ');
        return {
          name,
          matches: inRound.map((s, i) => ({ id: s.key, title: titles[i] ?? '', a: label(s.sources[0]), b: label(s.sources[1]) })),
        };
      }),
    };
  });
}

const groupPlaceLabel = (s: TieSource) =>
  s.type === 'rank' ? (s.group === null ? `${ordinal(s.rank)} in the table` : `${groupName(s.group)}, ${ordinal(s.rank)}`) : sourceLabel(s);

/** "Final", "Semi-finals", "Quarter-finals", "Round of 16" from the real size of the bracket. */
export function roundName(round: number, totalRounds: number): string {
  const fromFinal = totalRounds - round;
  if (fromFinal <= 0) return 'Final';
  if (fromFinal === 1) return 'Semi-finals';
  if (fromFinal === 2) return 'Quarter-finals';
  return `Round of ${2 ** (fromFinal + 1)}`;
}
const shortRound = (round: number, totalRounds: number) => {
  const fromFinal = totalRounds - round;
  return fromFinal === 1 ? 'SF' : fromFinal === 2 ? 'QF' : `R${2 ** (fromFinal + 1)}`;
};

/**
 * The bracket the draw engine will make (`seededKnockout` / `groupKnockout`), in words: the main rounds named
 * from their real size, then the third-place match and the consolation rounds when they are asked for. A match
 * against a bye is not played and not counted.
 */
function engineBrackets(bracket: Bracket, seedWord: string): { brackets: PreviewBracket[]; matches: number } {
  const total = bracket.rounds.length;
  const titles = new Map<string, string>();
  bracket.rounds.forEach((round, r) =>
    round.forEach((m) => titles.set(m.id, r + 1 === total ? 'Final' : `${shortRound(r + 1, total)} ${m.index}`)),
  );
  if (bracket.thirdPlace) titles.set(bracket.thirdPlace.id, 'Third place');
  (bracket.consolation ?? []).forEach((round, r) => round.forEach((m) => titles.set(m.id, `C${r + 1} ${m.index}`)));
  const label = (slot: BracketSlot): string => {
    if (slot.bye) return 'Bye';
    const s = slot.source;
    if (s.type === 'seed') return `${seedWord} ${s.seed}`;
    if (s.type === 'group') return `${groupName(s.group)}, ${ordinal(s.position)}`;
    if (s.type === 'best') return bestPlacedLabel(s.position, s.rank);
    return `${s.type === 'winner' ? 'Winner' : 'Loser'} ${titles.get(s.matchId) ?? s.matchId}`;
  };
  const played = (m: BracketMatch) => !m.slots[0].bye && !m.slots[1].bye;
  const row = (m: BracketMatch): PreviewMatch => ({ id: m.id, title: titles.get(m.id) ?? m.id, a: label(m.slots[0]), b: label(m.slots[1]) });
  const main: PreviewRound[] = bracket.rounds.map((round, r) => ({ name: roundName(r + 1, total), matches: round.filter(played).map(row) }));
  if (bracket.thirdPlace) main.push({ name: 'Third place', matches: [row(bracket.thirdPlace)] });
  const consolation = (bracket.consolation ?? []).map((round, r, all) => ({
    name: r + 1 === all.length ? 'Consolation final' : `Consolation round ${r + 1}`,
    matches: round.filter(played).map(row),
  }));
  const every = [...bracket.rounds.flat(), ...(bracket.thirdPlace ? [bracket.thirdPlace] : []), ...(bracket.consolation ?? []).flat()];
  return {
    brackets: [
      { title: '', rounds: main.filter((r) => r.matches.length > 0) },
      ...(consolation.length > 0 ? [{ title: 'Consolation', rounds: consolation.filter((r) => r.matches.length > 0) }] : []),
    ],
    matches: every.filter(played).length,
  };
}

/** A knockout of `entries` seeded entries, as the draw engine makes it. */
function knockoutPart(entries: number, word: string, thirdPlace: ThirdPlace) {
  if (entries < 2) return { brackets: [], matches: 0, rounds: 0, byes: 0, third: false };
  const bracket = seededKnockout(Array.from({ length: entries }, (_, i) => String(i + 1)), { thirdPlace });
  const made = engineBrackets(bracket, word);
  const size = 2 ** bracket.rounds.length;
  return {
    brackets: entries <= LIMIT_SHOWN ? made.brackets : [],
    matches: made.matches,
    rounds: bracket.rounds.length,
    byes: size - entries,
    third: bracket.thirdPlace !== null || (bracket.consolation?.length ?? 0) > 0,
  };
}

const thirdLine = (asked: ThirdPlace, made: boolean): string[] =>
  asked === 'none'
    ? []
    : made
      ? [asked === 'match' ? 'Third place: a match between the semi-final losers.' : 'Consolation: every loser before the final plays on; its last match is for third place.']
      : ['No third place: this knockout has no semi-finals.'];

function leaguePart(draft: WizardDraft): PreviewPart | null {
  const payload = draftPayload(draft);
  const l = payload.league;
  if (!l) return null;
  const teams = l.teamCount;
  const groupCount = Math.min(l.groupCount ?? 1, Math.max(1, Math.floor(teams / 2)));
  const labels = Array.from({ length: teams }, (_, i) => `Team ${i + 1}`);
  const groups = snakeGroups(labels, groupCount);
  const rrTies = groups.reduce((sum, g) => sum + rrMatches(g.length), 0);
  const plan: PlayoffPlan | null = payload.format.stage === 'rr_playoffs' ? (l.playoffPlan ?? 'seeded') : null;
  const specs = plan ? leaguePlayoffPlan(plan, { teams: plan === 'seeded' ? l.playoffTeamCount : teams, groupCount, second: l.secondStage }) : [];
  const label = plan === 'cross_groups' ? groupPlaceLabel : (s: TieSource) => (s.type === 'rank' ? `${ordinal(s.rank)} in the table` : sourceLabel(s));
  const second = specs.filter((s) => s.stage === 'second_group');
  const lines = [
    groupCount > 1
      ? `${plural(teams, 'team', 'teams')} in ${groupCount} groups; each group plays a round robin (${plural(rrTies, 'tie', 'ties')}).`
      : `${plural(teams, 'team', 'teams')}, everyone plays everyone once (${plural(rrTies, 'tie', 'ties')}).`,
    `Each tie: ${plural(tieMatchesOf(l, 'round_robin').length, 'match', 'matches')} (${tieMatchesOf(l, 'round_robin').map((m) => m.name).join(', ')}).`,
    ...(second.length > 0
      ? [`Then a second group stage of ${plural(second.length, 'tie', 'ties')}${tieMatchesOf(l, 'second_group').length !== tieMatchesOf(l, 'round_robin').length ? `, ${plural(tieMatchesOf(l, 'second_group').length, 'match', 'matches')} each` : ''}.`]
      : []),
    plan ? `Then ${plural(specs.length - second.length, 'playoff tie', 'playoff ties')}.` : 'No playoffs: the table decides.',
  ];
  return {
    key: 'league',
    title: 'Team league',
    lines,
    groups: groupCount > 1 ? groups.map((entries, g) => ({ name: groupName(g), entries })) : [],
    // The second groups are listed; only their knockout is drawn as a bracket.
    brackets: brackets(specs.filter((s) => s.stage !== 'second_group'), label),
    matches: rrTies * tieMatchesOf(l, 'round_robin').length + specs.reduce((sum, s) => sum + tieMatchesOf(l, s.stage).length, 0),
  };
}

function categoryParts(draft: WizardDraft): PreviewPart[] {
  return draft.categories
    .filter((c) => c.isOffered)
    .map((c) => {
      const entries = Math.max(0, Number.parseInt(c.limit, 10) || 0);
      const unit = c.feeUnit === 'player' ? 'Player' : c.feeUnit === 'team' ? 'Team' : 'Pair';
      const units = `${entries} ${unit.toLowerCase()}${entries === 1 ? '' : 's'}`;
      const typedNumber = (text: string) => (/^\d+$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null);
      const structure = categoryStructure({ ...draft.format, thirdPlace: draft.thirdPlace }, { formatId: c.formatId, groupCount: typedNumber(c.groups), qualifiersPerGroup: typedNumber(c.through), wildcards: c.wildcards.trim() ? Number(c.wildcards) || 0 : null, thirdPlace: c.third });
      const stage = structure.stage;
      const info = c.formatId ? formatInfo(c.formatId) : null;
      const name = info ? formatCopy[info.id].name : null;
      const labels = Array.from({ length: entries }, (_, i) => `${unit} ${i + 1}`);
      const base: PreviewPart = { key: c.key, title: c.name, lines: [], groups: [], brackets: [], matches: 0 };
      // No entry limit: nothing to draw until the entries come in.
      if (!c.limit.trim()) return { ...base, lines: [`No limit on entries: the draw is made from the ${unit.toLowerCase()}s that enter.`] };
      const third: ThirdPlace = structure.thirdPlace;
      if (stage === 'ko') {
        const ko = knockoutPart(entries, 'Seed', third);
        const names = Array.from({ length: ko.rounds }, (_, r) => roundName(r + 1, ko.rounds)).join(', ');
        return {
          ...base,
          lines: [
            `${name ?? 'Knockout'}: ${units}, ${plural(ko.rounds, 'round', 'rounds')} (${names}).`,
            ...(ko.byes > 0 ? [`The top ${plural(ko.byes, 'seed gets a bye', 'seeds get a bye')} to the second round.`] : []),
            ...thirdLine(third, ko.third),
            ...(entries > LIMIT_SHOWN ? [`The bracket shows once entries are ${LIMIT_SHOWN} or fewer.`] : []),
          ],
          brackets: ko.brackets,
          matches: ko.matches,
        };
      }
      if (stage === 'rr') {
        return { ...base, lines: [`${name ?? 'Round robin'}: ${units}, everyone plays everyone once.`], matches: rrMatches(entries) };
      }
      if (stage === 'groups') {
        const groupCount = Math.max(1, Math.min(structure.groupCount, Math.floor(entries / 2) || 1));
        const perGroup = Math.max(1, Math.min(structure.qualifiersPerGroup, Math.floor(entries / groupCount)));
        const wildcards = Math.min(structure.wildcards, groupCount, Math.max(0, entries - groupCount * perGroup));
        const groups = snakeGroups(labels, groupCount);
        const knockout = entries >= groupCount * 2 ? groupKnockout(groupCount, perGroup, { thirdPlace: third, wildcards }) : null;
        const made = knockout && knockout.rounds.length > 0 ? engineBrackets(knockout, 'Seed') : { brackets: [], matches: 0 };
        const madeThird = !!knockout && (knockout.thirdPlace !== null || (knockout.consolation?.length ?? 0) > 0);
        return {
          ...base,
          lines: [
            `${name ?? 'Groups, then a knockout'}: ${units} in ${plural(groupCount, 'group', 'groups')}; ${
              made.matches === 0 ? 'the table decides, no knockout' : groupCount === 1 ? `the top ${perGroup} go through` : wildcards > 0 ? groupsLine(groupCount, perGroup, wildcards).replace(/^\d+ groups?, /, 'the ') : `the top ${perGroup} of each go through`
            }.`,
            ...(made.matches > 0 ? thirdLine(third, madeThird) : []),
          ],
          groups: entries <= 32 ? groups.map((list, g) => ({ name: groupName(g), entries: list })) : [],
          brackets: made.brackets,
          matches: groups.reduce((sum, g) => sum + rrMatches(g.length), 0) + made.matches,
        };
      }
      // Rounds formats: the pairings are made round by round from the results.
      // The rounds the organiser typed for the category win over the format's own.
      const typed = /^\d+$/.test(c.rounds.trim()) && Number(c.rounds) >= 1 ? Math.min(30, Number(c.rounds)) : null;
      const rounds = typed ?? info?.rounds ?? Math.max(1, Math.ceil(Math.log2(Math.max(2, entries))) + 1);
      const perRound = info?.participant === 'player' ? Math.floor(entries / 4) : Math.floor(entries / 2);
      const doubleElim = info?.id === 'double_elim' || info?.id === 'pools_double_elim' || info?.id === 'rr_double_elim_flights';
      return {
        ...base,
        lines: [
          `${name ?? 'Rounds'}: ${units}${doubleElim ? ', out after two losses' : `, ${plural(rounds, 'round', 'rounds')}`}; each round is made from the results of the one before.`,
        ],
        matches: doubleElim ? Math.max(0, 2 * entries - 2) : rounds * perRound,
      };
    });
}

export function previewOf(draft: WizardDraft): TournamentPreview {
  const parts = draft.type === 'league' ? [leaguePart(draft)].filter((p): p is PreviewPart => p !== null) : categoryParts(draft);
  const matches = parts.reduce((sum, p) => sum + p.matches, 0);
  const courts = Math.max(1, draft.courtCount);
  const days =
    draft.startsOn && draft.endsOn && draft.endsOn >= draft.startsOn ? Math.round((Date.parse(draft.endsOn) - Date.parse(draft.startsOn)) / 86_400_000) + 1 : 1;
  const matchMinutes = draft.format.matchMinutes;
  return { parts, matches, minutesPerCourt: Math.ceil(matches / courts) * matchMinutes, days, courts, matchMinutes };
}
