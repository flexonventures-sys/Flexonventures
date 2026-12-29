/**
 * Production: words for complex team leagues (groups, cups, qualifiers, points systems, tiered squads), shared by
 * the organiser console, the owner view and the Play view.
 */
import type { Cup, LeagueStage, PlayoffPlan, TieSource } from '@/contract';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const groupName = (group: number) => `Group ${LETTERS[group] ?? group + 1}`;
const ordinal = (n: number) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const suffix: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' };
  return `${n}${suffix[n % 10] ?? 'th'}`;
};

/** "Best 3rd place, 1": the best next-placed entry across the groups. */
export const bestPlacedLabel = (position: number, rank: number) => `${ordinal(rank)} best ${ordinal(position)} place`;

export const cupName: Record<Cup, string> = { main: 'Playoffs', gold: 'Gold Cup', silver: 'Silver Cup' };

const STAGE_WORD: Record<string, string> = { QF: 'Quarter-final', SF: 'Semi-final', F: 'Final', Q: 'Qualifier', E: 'Eliminator' };

/** "Qualifier 1", "Eliminator 3", "Semi-final 2", "Final" from a playoff tie's key ("gold-Q1", "silver-F", "QF2"). */
export function playoffTitle(key: string | null, stage: LeagueStage): string {
  const bare = (key ?? '').replace(/^(gold|silver)-/, '');
  const second = /^G([A-P])(\d+)$/.exec(bare);
  if (second) return `Group ${second[1]}, tie ${second[2]}`;
  const m = /^(QF|SF|F|Q|E)(\d*)$/.exec(bare);
  if (m) {
    const word = STAGE_WORD[m[1] ?? ''] ?? '';
    return m[2] ? `${word} ${m[2]}` : word;
  }
  return stage === 'final' ? 'Final' : stage === 'semi_final' ? 'Semi-final' : stage === 'quarter_final' ? 'Quarter-final' : stage === 'qualifier' ? 'Qualifier' : stage === 'eliminator' ? 'Eliminator' : 'Playoff';
}

/** Who fills a side that is not known yet: "1st in the table", "Group B, 2nd", "Winner of Eliminator 1". */
export function sourceLabel(source: TieSource): string {
  if (source.type === 'rank') return source.group === null ? `${ordinal(source.rank)} in the table` : `${groupName(source.group)}, ${ordinal(source.rank)}`;
  if (source.type === 'qualifier') return `${source.cup === 'main' ? 'Qualifier' : cupName[source.cup]} seed ${source.rank}`;
  if (source.type === 'second') return `${source.cup === 'main' ? '' : `${cupName[source.cup]} `}${groupName(source.group)}, ${ordinal(source.rank)}`;
  const title = playoffTitle(source.key, 'final');
  return source.type === 'winner' ? `Winner of ${title}` : `Loser of ${title}`;
}

export const planName: Record<PlayoffPlan | 'none', string> = {
  none: 'No playoffs: the table decides',
  seeded: 'Top of the table (1 v 4, 2 v 3)',
  cross_groups: 'Group knockouts (A1 v B2, B1 v A2)',
  page: 'Page playoffs (Qualifier, Eliminator)',
  gold_silver: 'Gold and Silver cups (1 to 6, 7 to 10)',
  second_groups: 'Second group stage, then a knockout (Super 12)',
};

export const planNote: Record<PlayoffPlan, string> = {
  seeded: 'The top teams of the table: first v fourth and second v third; the winners meet in the final.',
  cross_groups: 'Each group’s top two: A1 v B2, B1 v A2, C1 v D2, D1 v C2, then the winners in that order to the final.',
  page: 'Qualifier 1: first v second, the winner to the final. Eliminator: third v fourth. Qualifier 2: the loser of Q1 v the winner of the Eliminator.',
  gold_silver:
    'Gold Cup for places 1 to 6: Q1 1 v 2 (winner to the final), E1 3 v 5, E2 4 v 6, E3 the winners of E1 and E2, Q2 the loser of Q1 v the winner of E3. Silver Cup for places 7 to 10: 7 v 10, 8 v 9, then a final. The rest go out.',
  second_groups: 'The top teams of each group go into new groups by their place in the whole table (1, 8 and 12 together, then 2, 7 and 11, and so on). Each new group’s winner goes to the knockout: A v D and B v C, then the final. With a Silver Cup, the next teams of each group play the same way for it.',
};

export const tableModeName = { per_group: 'A table for each group', combined: 'One table of every team' } as const;

export type PointsCopy = { basis: 'tie' | 'match'; tieWin: number; tieDraw: number; matchWin: number; closeLoss: number; closeMargin: number; sweepBonus: number; trump: number };
const pts = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

/** One line on how table points are given. */
export function pointsLine(p: PointsCopy | undefined, pointsPerWin: number): string {
  if (!p) return `${pts(pointsPerWin)} a tie won.`;
  const parts =
    p.basis === 'tie'
      ? [`${pts(p.tieWin)} a tie won, nothing for a loss`]
      : [`${pts(p.matchWin)} a match won`, ...(p.closeLoss > 0 ? [`${pts(p.closeLoss)} for a loss by ${pts(p.closeMargin)} or fewer`] : [])];
  if (p.sweepBonus > 0) parts.push(`${pts(p.sweepBonus)} more for winning every match of a tie`);
  if (p.trump > 0) parts.push(`a trump match won adds ${pts(p.trump)}, lost takes ${pts(p.trump)} away`);
  return `${parts.join('; ')}.`;
}

export const zoneLegend: Record<Cup, (from: number, to: number) => string> = {
  main: (from, to) => `Places ${from} to ${to}: the playoffs`,
  gold: (from, to) => `Places ${from} to ${to}: Gold Cup`,
  silver: (from, to) => `Places ${from} to ${to}: Silver Cup`,
};

export const tieMatchKinds = { mens: "Men's", womens: "Women's", mixed: 'Mixed', open: 'Open (any players)', veteran: 'Veteran' } as const;
export const tierPlace = (tiers: readonly string[]) => tiers.join(' + ');
/** A tie match's name with its places' categories when the name does not already say them: "D1 (Platinum/Gold)". */
export const tieMatchName = <T extends string>(m: { name: string; tiers?: readonly T[] | undefined }, nameOf: (id: T) => string) => {
  if (!m.tiers) return m.name;
  const places = m.tiers.map(nameOf).join('/');
  return m.name.includes(m.tiers.join('/')) || m.name.includes(places) ? m.name : `${m.name} (${places})`;
};
/** A category as people read it: a bare letter is "Category A", an organiser's name ("Platinum") stays as typed. */
export const tierLabel = (name: string) => (/^[A-F]$/.test(name) ? `Category ${name}` : name);

/** `nameOf`: the organiser's name for a category (else its letter). */
export const squadIssueLine = (issue: { code: 'men' | 'women' | 'veterans' | 'tier'; tier: string | null; need: number; have: number }, nameOf: (tier: string) => string = (t) => t) => {
  if (issue.code === 'tier') return `${tierLabel(nameOf(issue.tier ?? ''))}: ${issue.have} of ${issue.need}`;
  const what = issue.code === 'men' ? 'men' : issue.code === 'women' ? 'women' : 'veterans';
  return `At least ${issue.need} ${what}: ${issue.have} so far`;
};

export const leagueUi = {
  trump: 'Trump match',
  trumpHint: 'Win it for extra table points; lose it and they are taken away. Hidden from the other team until the start.',
  noTrump: 'No trump',
  tier: 'Category',
  noTier: 'No category',
  veteran: 'Veteran',
  veteranHint: (age: number | null) => (age ? `${age} or over` : 'Over the league’s veteran age'),
  squadRules: 'Squad rules',
  squadComplete: 'The squad meets the league’s rules.',
  lineupFinal: 'Lineups are final once submitted.',
  onePlayerOneMatch: 'A player plays one match a tie.',
  mixedAdvantage: (n: number) => `A mixed pair against a men’s pair: the men’s pair starts ${n} points behind.`,
  majority: 'Playoff ties end once a team has won the majority of their matches.',
  stageRules: (stage: string, target: number, golden: number | null) => `${stage}: games to ${target}, ${golden === null ? 'win by 2 with no cap' : `golden point at ${golden}-${golden}`}.`,
  playerFee: (fee: string) => `${fee} a player`,
  groupsLine: (groups: number, mode: 'per_group' | 'combined') => `${groups} groups, each a round robin; ${mode === 'combined' ? 'one table of every team' : 'a table for each group'}.`,
  spin: 'Spin the draw',
  spinAgain: 'Spin again',
  spinning: 'Drawing',
  drawTitle: 'Group draw',
  drawIntro: (groups: number) => `Spin to draw the teams into ${groups} groups at random. Tap two teams to swap them, then make the ties.`,
  makeTies: 'Make the ties',
  swapHint: 'Tap another team to swap',
};

/** The Tournament Builder's league fields. */
export const leagueWizard = {
  playerFee: 'Fee per player (₹, optional)',
  playerFeeHint: 'With a fee, players register on their own link as well as the captains. A captain who plays registers as a player too.',
  playerCategory: 'Player registration',
  squadRules: 'Squad rules',
  squadRulesHint: 'Shown to owners and in the console as checks on each squad. Leave empty for none.',
  minMen: 'Men, at least',
  minWomen: 'Women, at least',
  minVeterans: 'Veterans, at least',
  veteranAge: 'Veteran age',
  tiered: 'Squads by category (auction): players graded by category',
  tierName: (n: number) => `Category ${n} name`,
  tierPlayers: 'Players needed',
  tierHint: 'Strongest first. Rename each category (A, B, C or your own, like Platinum, Gold) and set how many players of it a squad needs.',
  addTier: 'Add a category',
  removeTier: (name: string) => `Remove ${tierLabel(name)}`,
  matches: 'Matches in each tie',
  customise: 'Customise the matches',
  standard: 'Use the standard matches',
  addMatch: 'Add a match',
  removeMatch: (name: string) => `Remove ${name || 'this match'}`,
  matchName: (n: number) => `Match ${n} name`,
  kind: 'Who plays',
  kinds: { mens: "Men's", womens: "Women's", mixed: 'Mixed (a man and a woman)', open: 'Open (any players)', veteran: 'Veterans' },
  size: 'Players a side',
  doubles: 'Doubles',
  singles: 'Singles',
  places: 'Categories',
  anyPlaces: 'Any category',
  lineup: 'Lineups',
  onePlayerOneMatch: 'A player plays one match a tie (every match a different pair)',
  lineupFinal: 'A lineup is final once submitted',
  lineupWindow: 'Lineups close at the start; they open this many minutes before',
  structure: 'League structure',
  groups: 'Groups',
  groupsOption: (n: number) => (n === 1 ? 'One group' : `${n} groups`),
  tableMode: 'Table',
  playoffs: 'Playoffs',
  playoffTeams: 'Teams in the playoffs',
  stopAtMajority: 'A playoff tie ends once a team has won most of its matches',
  semiTarget: 'Semi-finals: games to',
  finalTarget: 'Finals: games to',
  sameTarget: 'As the league',
  finalNoCap: 'Finals: no golden point (win by 2, no cap)',
  points: 'Table points',
  pointsBasis: { tie: 'Per tie won', match: 'Per match won' },
  pointsDefault: 'Per tie won (points per win)',
  matchWin: 'A match won',
  closeLoss: 'A close loss',
  closeMargin: 'Close: lost by this many points or fewer',
  sweepBonus: 'Bonus for winning every match',
  trump: 'Trump match: points won or lost (0 for none)',
  mixedAdvantage: 'Mixed pair v men’s pair: the men start this many behind (0 for none)',
  tieBreaks: 'Level on points',
  tieBreakNames: { official: 'Official order (head to head first)', matches_points: 'Matches won, point difference, fewer points against' },
  goldenAt: 'Golden point at (each)',
  goldenAtHint: (n: number) => `Empty: ${n}-${n}. 14 in a game to 11 caps it at 15.`,
};

/** The Play view's Rules tab for a league: one labelled line each. */
export const leagueRules = {
  structure: 'League',
  oneTable: 'Every team plays every other team once; one table.',
  ties: 'Each tie',
  tieLine: (names: string) => `${names}.`,
  points: 'Table points',
  level: 'Level on points',
  levelLine: { official: 'Matches won, then head to head among all tied teams, point difference, head-to-head point difference, point difference against the next-highest team, points scored.', matches_points: 'Matches won, then point difference, then fewer points against; then the organiser decides.' },
  playoffs: 'Playoffs',
  noPlayoffs: 'No playoffs: the table decides.',
  topSeeded: (n: number) => `The top ${n} of the table, best against worst; the winners meet in the final.`,
  squads: 'Squads',
  squadLine: (min: number, max: number, needs: string) => `${min === max ? min : `${min} to ${max}`} players${needs ? `: ${needs}` : ''}.`,
  needMen: (n: number) => `at least ${n} men`,
  needWomen: (n: number) => `at least ${n} women`,
  needVeterans: (n: number, age: number | null) => `at least ${n} veterans${age ? ` (${age} or over)` : ''}`,
  needTiers: (tiers: readonly { name: string; need: number }[]) => {
    const parts = tiers.map((t) => `${t.need} ${/^[A-F]$/.test(t.name) ? `category ${t.name}` : t.name}`);
    return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}` : (parts[0] ?? '');
  },
  secondStage: (s: { qualifiersPerGroup: number; groupsPerCup: number; hasSilver: boolean }) =>
    `Second group stage: the top ${s.qualifiersPerGroup} of each group in ${s.groupsPerCup} new ${s.groupsPerCup === 1 ? 'group' : 'groups'}${s.hasSilver ? ', and the next ones the same way for the Silver Cup' : ''}.`,
  lineups: 'Lineups',
  lineupLine: (minutes: number) => `Each team owner sends a lineup; it opens ${minutes} minutes before the tie, closes at the start and stays hidden from the other team until then.`,
  playoffRules: 'Playoff games',
};

/** The Tournament Builder's preview of the tournament being built. */
export const builderPreview = {
  title: 'Tournament preview',
  intro: 'How the tournament will run with the steps as they are now. It changes as you change them; names are placeholders until entries come in.',
  matchesLabel: 'Matches',
  matches: (n: number) => `${n} ${n === 1 ? 'match' : 'matches'}`,
  hoursLabel: (courts: number) => `Hours a court (${courts} ${courts === 1 ? 'court' : 'courts'})`,
  perDayLabel: (days: number) => `Hours a court a day (${days} ${days === 1 ? 'day' : 'days'})`,
  hours: (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${Math.round(h * 10) / 10} h`),
  tooLong: (minutes: number) => `More than 10 hours a court a day: add courts or days, take fewer entries, or shorten the ${minutes}-minute matches.`,
  empty: 'Offer at least one category to see the tournament.',
};
