/**
 * The Tournament Builder's preview: what the tournament the organiser is building will look like once it is
 * made (groups, ties, playoff and knockout brackets, how many matches and how long on the courts), worked out
 * from the draft alone. Pure: no API, no clock; the screen draws it.
 */
import { categoryStage, formatInfo } from '@/contract/formats';
import type { PlayoffPlan, PlayoffSpec, TieSource } from '@/contract/rules';
import { cupName, groupName, playoffTitle, sourceLabel } from '@/copy/league';
import { formatCopy } from '@/copy/formats';
import { leaguePlayoffPlan } from '@/lib/draw';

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

const seedLabel = (word: string) => (s: TieSource) => (s.type === 'rank' ? `${word} ${s.rank}` : sourceLabel(s));
const groupPlaceLabel = (s: TieSource) =>
  s.type === 'rank' ? (s.group === null ? `${ordinal(s.rank)} in the table` : `${groupName(s.group)}, ${ordinal(s.rank)}`) : sourceLabel(s);

/** A knockout of `entries` seeded entries: the bracket when it is small enough to read, and its matches. */
function knockoutPart(entries: number, word: string): { brackets: PreviewBracket[]; matches: number; rounds: number } {
  const rounds = entries < 2 ? 0 : Math.ceil(Math.log2(entries));
  if (entries < 2) return { brackets: [], matches: 0, rounds };
  const shown = entries <= LIMIT_SHOWN ? brackets(leaguePlayoffPlan('seeded', { teams: entries, groupCount: 1 }), seedLabel(word)) : [];
  return { brackets: shown.map((b) => ({ ...b, title: '' })), matches: entries - 1, rounds };
}

/** Group winners (and runners-up) into a knockout: crossed when two go through, seeded by group otherwise. */
function groupsKnockout(groups: number, perGroup: number): PlayoffSpec[] {
  if (perGroup === 2 && (groups === 1 || groups % 2 === 0)) return leaguePlayoffPlan('cross_groups', { teams: groups * 2, groupCount: groups });
  const seeded = leaguePlayoffPlan('seeded', { teams: groups * perGroup, groupCount: 1 });
  // Seed k is the (ceil(k / groups))th of group ((k - 1) % groups).
  const relabel = (s: TieSource): TieSource => (s.type === 'rank' ? { type: 'rank', rank: Math.ceil(s.rank / groups), group: (s.rank - 1) % groups } : s);
  return seeded.map((spec) => ({ ...spec, sources: [relabel(spec.sources[0]), relabel(spec.sources[1])] }));
}

function leaguePart(draft: WizardDraft): PreviewPart | null {
  const payload = draftPayload(draft);
  const l = payload.league;
  if (!l) return null;
  const teams = l.teamCount;
  const groupCount = Math.min(l.groupCount ?? 1, Math.max(1, Math.floor(teams / 2)));
  const labels = Array.from({ length: teams }, (_, i) => `Team ${i + 1}`);
  const groups = snakeGroups(labels, groupCount);
  const rrTies = groups.reduce((sum, g) => sum + rrMatches(g.length), 0);
  const perTie = l.tieMatches.length;
  const plan: PlayoffPlan | null = payload.format.stage === 'rr_playoffs' ? (l.playoffPlan ?? 'seeded') : null;
  const specs = plan ? leaguePlayoffPlan(plan, { teams: plan === 'seeded' ? l.playoffTeamCount : teams, groupCount }) : [];
  const label = plan === 'cross_groups' ? groupPlaceLabel : (s: TieSource) => (s.type === 'rank' ? `${ordinal(s.rank)} in the table` : sourceLabel(s));
  const lines = [
    groupCount > 1
      ? `${plural(teams, 'team', 'teams')} in ${groupCount} groups; each group plays a round robin (${plural(rrTies, 'tie', 'ties')}).`
      : `${plural(teams, 'team', 'teams')}, everyone plays everyone once (${plural(rrTies, 'tie', 'ties')}).`,
    `Each tie: ${plural(perTie, 'match', 'matches')} (${l.tieMatches.map((m) => m.name).join(', ')}).`,
    plan ? `Then ${plural(specs.length, 'playoff tie', 'playoff ties')}.` : 'No playoffs: the table decides.',
  ];
  return {
    key: 'league',
    title: 'Team league',
    lines,
    groups: groupCount > 1 ? groups.map((entries, g) => ({ name: groupName(g), entries })) : [],
    brackets: brackets(specs, label),
    matches: (rrTies + specs.length) * perTie,
  };
}

function categoryParts(draft: WizardDraft): PreviewPart[] {
  return draft.categories
    .filter((c) => c.isOffered)
    .map((c) => {
      const entries = Math.max(0, Number.parseInt(c.limit, 10) || 0);
      const unit = c.feeUnit === 'player' ? 'Player' : c.feeUnit === 'team' ? 'Team' : 'Pair';
      const units = `${entries} ${unit.toLowerCase()}${entries === 1 ? '' : 's'}`;
      const stage = categoryStage(draft.format.stage, c.formatId);
      const info = c.formatId ? formatInfo(c.formatId) : null;
      const name = info ? formatCopy[info.id].name : null;
      const labels = Array.from({ length: entries }, (_, i) => `${unit} ${i + 1}`);
      const base: PreviewPart = { key: c.key, title: c.name, lines: [], groups: [], brackets: [], matches: 0 };
      if (stage === 'ko') {
        const ko = knockoutPart(entries, 'Seed');
        const third = (info?.thirdPlace ?? draft.thirdPlace) === 'match' ? 1 : 0;
        return {
          ...base,
          lines: [`${name ?? 'Knockout'}: ${units}, ${plural(ko.rounds, 'round', 'rounds')}; seeds get the byes.`, ...(entries > LIMIT_SHOWN ? [`The bracket shows once entries are ${LIMIT_SHOWN} or fewer; here it is ${plural(ko.rounds, 'round', 'rounds')} deep.`] : [])],
          brackets: ko.brackets,
          matches: ko.matches + third,
        };
      }
      if (stage === 'rr') {
        return { ...base, lines: [`${name ?? 'Round robin'}: ${units}, everyone plays everyone once.`], matches: rrMatches(entries) };
      }
      if (stage === 'groups') {
        const groupCount = Math.max(1, Math.min(info?.groupCount ?? draft.format.groupCount, Math.floor(entries / 2) || 1));
        const perGroup = info?.qualifiersPerGroup ?? draft.format.qualifiersPerGroup;
        const groups = snakeGroups(labels, groupCount);
        const specs = entries >= groupCount * 2 ? groupsKnockout(groupCount, perGroup) : [];
        return {
          ...base,
          lines: [`${name ?? 'Groups, then a knockout'}: ${units} in ${plural(groupCount, 'group', 'groups')}; the top ${perGroup} of each go through.`],
          groups: entries <= 32 ? groups.map((list, g) => ({ name: groupName(g), entries: list })) : [],
          brackets: brackets(specs, groupPlaceLabel).map((b) => ({ ...b, title: '' })),
          matches: groups.reduce((sum, g) => sum + rrMatches(g.length), 0) + specs.length,
        };
      }
      // Rounds formats: the pairings are made round by round from the results.
      const rounds = info?.rounds ?? Math.max(1, Math.ceil(Math.log2(Math.max(2, entries))) + 1);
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
