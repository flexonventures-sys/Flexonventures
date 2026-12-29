/**
 * Tests only: a builder draft filled in the way an organiser types it. The builder itself starts blank (no
 * presets, Part A rule 3); these are the categories, venue and league values the tests were written against.
 */
import type { SportKey, TournamentType } from '@/contract';
import { timeoutsForTarget } from '@/lib/scoring';
import { sportOf } from '@/lib/sports';

import { TIE, category, createDraft, plainLeague, type WizardDraft } from './draft';

export function starterDraft(type: TournamentType, clientId: string, today: string, sport: SportKey = 'pickleball'): WizardDraft {
  return fillStarters(createDraft(type, clientId, today, sport));
}

/** The draft with the categories (or the league's fee, squads and matches) and the venue typed in. */
export function fillStarters(draft: WizardDraft): WizardDraft {
  const pairsOnly = !sportOf(draft.sport).hasSingles;
  const categories =
    draft.type === 'singles'
      ? [category('ms', "Men's singles", 'singles', 'men', 32, 800, 'player'), category('ws', "Women's singles", 'singles', 'women', 16, 800, 'player')]
      : draft.type === 'doubles'
        ? [
            category('md', "Men's doubles", 'doubles', 'men', 24, 1400, 'pair'),
            category('wd', "Women's doubles", 'doubles', 'women', 16, 1400, 'pair'),
            category('xd', 'Mixed doubles', 'mixed', 'mixed', 24, 1400, 'pair'),
          ]
        : [];
  return {
    ...draft,
    venueName: draft.venueName || 'Flexon Arena, Salt Lake',
    categories: draft.categories.length > 0 ? draft.categories : categories,
    league: draft.league
      ? {
          ...draft.league,
          fee: draft.league.fee || '9600',
          squadMin: draft.league.squadMin || '6',
          squadMax: draft.league.squadMax || '10',
          tieMatches: draft.league.tieMatches.length > 0 ? draft.league.tieMatches : pairsOnly ? ['md', 'wd', 'xd'] : ['md', 'wd', 'xd'],
        }
      : null,
  };
}

export const LEAGUE_TEMPLATES = ['custom', 'top4', 'page', 'two_groups', 'four_groups', 'cups', 'tiers'] as const;
type LeagueTemplate = (typeof LEAGUE_TEMPLATES)[number];
type LeagueItem = NonNullable<WizardDraft['league']>;
const TIES = {
  open: 'Open doubles',
  md: "Men's doubles",
  vet: 'Veteran doubles (50+)',
  wd: "Women's doubles",
  xd: 'Mixed doubles',
  d1: 'Doubles 1 (A/B)',
  d2: 'Doubles 2 (B/C)',
  d3: 'Doubles 3 (B/C)',
  d4: 'Doubles 4 (C/C)',
  s1: 'Singles (B)',
};

/**
 * Tests only: the league formats the engine is checked against, typed in at once. `cups`: groups drawn by spin into one combined table, then Gold
 * and Silver cups, five doubles a tie with ten different players. `tiers`: auction squads by category (A, B,
 * C), groups each with its own table, group quarter-finals, per-match points with a trump. `custom` is a
 * plain league.
 */
export function applyLeagueTemplate(draft: WizardDraft, template: LeagueTemplate): WizardDraft {
  const next = pickleballTemplate(draft, template);
  if (draft.sport === 'pickleball' || !next.league) return next;
  // Other sports keep their own scoring; the templates' games-to-11 stage targets are pickleball's.
  const pairs = !sportOf(draft.sport).hasSingles;
  const league = { ...next.league, semiTarget: '', finalTarget: '', finalNoCap: false };
  return {
    ...next,
    rules: draft.rules,
    golden: draft.golden,
    goldenAt: draft.goldenAt,
    format: { ...next.format, matchMinutes: Math.max(next.format.matchMinutes, sportOf(draft.sport).unit === 'games' ? 60 : 20) },
    league: pairs
      ? { ...league, tieMatches: league.tieMatches.filter((k) => TIE[k].players === 2), customTies: league.customTies?.map((t) => ({ ...t, players: 2 as const, tiers: t.tiers.length === 1 ? t.tiers + t.tiers : t.tiers })) ?? null }
      : league,
  };
}

function pickleballTemplate(draft: WizardDraft, template: LeagueTemplate): WizardDraft {
  if (!draft.league) return draft;
  const base = { ...draft.league, ...plainLeague() };
  const t = TIES;
  if (template === 'custom') {
    return { ...draft, league: { ...base, teamCount: 8, squadMin: '6', squadMax: '10', tieMatches: ['md', 'wd', 'xd'] }, format: { ...draft.format, stage: 'rr', matchMinutes: 40 }, golden: false, goldenAt: '' };
  }
  // Standard team leagues: three doubles a tie, one game to 11 each, rally-free side-out defaults kept.
  const standard = (league: Partial<LeagueItem>, minutes = 30): WizardDraft => ({
    ...draft,
    league: { ...base, squadMin: '6', squadMax: '10', tieMatches: ['md', 'wd', 'xd'], ...league },
    format: { ...draft.format, stage: 'rr_playoffs', matchMinutes: minutes, pointsPerWin: 2 },
    golden: false,
    goldenAt: '',
  });
  if (template === 'top4') return standard({ teamCount: 8, playoffPlan: 'seeded', playoffTeams: 4 });
  if (template === 'page') return standard({ teamCount: 8, playoffPlan: 'page' });
  if (template === 'two_groups') return standard({ teamCount: 8, groupCount: 2, tableMode: 'per_group', playoffPlan: 'cross_groups' });
  if (template === 'four_groups')
    return standard({ teamCount: 16, groupCount: 4, tableMode: 'per_group', playoffPlan: 'cross_groups', tieMatches: ['md', 'wd', 'xd', 'ms', 'ws'], stopAtMajority: true }, 20);
  if (template === 'cups') {
    return {
      ...draft,
      league: {
        ...base,
        teamCount: 12,
        squadMin: '10',
        squadMax: '12',
        customTies: [
          { id: 'open', name: t.open, category: 'open', players: 2, tiers: '' },
          { id: 'md', name: t.md, category: 'mens', players: 2, tiers: '' },
          { id: 'vet', name: t.vet, category: 'veteran', players: 2, tiers: '' },
          { id: 'wd', name: t.wd, category: 'womens', players: 2, tiers: '' },
          { id: 'xd', name: t.xd, category: 'mixed', players: 2, tiers: '' },
        ],
        minMen: '3',
        minWomen: '3',
        minVeterans: '2',
        veteranAge: '50',
        groupCount: 4,
        tableMode: 'combined',
        playoffPlan: 'gold_silver',
        pointsBasis: 'tie',
        sweepBonus: '1',
        tieBreaks: 'matches_points',
        onePlayerOneMatch: true,
        lineupFinal: true,
        lineupWindow: '15',
        stopAtMajority: true,
        finalNoCap: true,
      },
      format: { ...draft.format, stage: 'rr_playoffs', matchMinutes: 15, pointsPerWin: 2 },
      rules: { ...draft.rules, target: 11, bestOf: 1, timeoutsPerGame: timeoutsForTarget(11) },
      golden: true,
      goldenAt: '14',
    };
  }
  return {
    ...draft,
    league: {
      ...base,
      teamCount: 16,
      squadMin: '9',
      squadMax: '9',
      customTies: [
        { id: 'd1', name: t.d1, category: 'open', players: 2, tiers: 'AB' },
        { id: 'd2', name: t.d2, category: 'open', players: 2, tiers: 'BC' },
        { id: 'd3', name: t.d3, category: 'open', players: 2, tiers: 'BC' },
        { id: 'd4', name: t.d4, category: 'open', players: 2, tiers: 'CC' },
        { id: 's1', name: t.s1, category: 'open', players: 1, tiers: 'B' },
      ],
      tiered: true,
      tierRows: [
        { name: 'A', count: '1' },
        { name: 'B', count: '4' },
        { name: 'C', count: '4' },
      ],
      groupCount: 4,
      tableMode: 'per_group',
      playoffPlan: 'cross_groups',
      pointsBasis: 'match',
      matchWin: '3',
      closeLoss: '1',
      closeMargin: '2',
      sweepBonus: '2',
      trump: '2',
      mixedAdvantage: '3',
      onePlayerOneMatch: true,
      semiTarget: '15',
      finalTarget: '15',
    },
    format: { ...draft.format, stage: 'rr_playoffs', matchMinutes: 15 },
    rules: { ...draft.rules, target: 11, bestOf: 1, timeoutsPerGame: timeoutsForTarget(11) },
    golden: false,
    goldenAt: '',
  };
}
