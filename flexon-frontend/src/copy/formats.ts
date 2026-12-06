/** The Format Library's names and one-line explanations (production), for the builder and the draw. */
import type { FormatFamily, FormatId } from '@/contract';

export const formatCopy: Record<FormatId, { name: string; detail: string }> = {
  single_elim: { name: 'Single elimination', detail: 'Lose once and you are out. Seeds get the byes; a third-place match.' },
  double_elim: { name: 'Double elimination', detail: 'Out after two losses. Make each round from the results until one entry is left.' },
  compass: { name: 'Compass draw', detail: 'Everyone plays every round: entries with the same results meet (East, West, North, South).' },
  consolation: { name: 'Single elimination with consolation', detail: 'A main draw, and a consolation bracket for first-round losers.' },
  round_robin: { name: 'Round robin', detail: 'Everyone in a group plays everyone; the table decides.' },
  pools_single_elim: { name: 'Pool play, then single elimination', detail: 'Groups first; the top of each group go into a knockout.' },
  pools_double_elim: { name: 'Pool play, then double elimination', detail: 'Pools of four to six, then the top half of each pool play double elimination.' },
  pools_medal: { name: 'Pool play, then medal round', detail: 'Groups, then semi-finals, a final and a bronze match.' },
  rr_double_elim_flights: { name: 'Skill-flighted double elimination', detail: 'Seeding pools, then a Gold and a Silver flight, each double elimination.' },
  swiss: { name: 'Swiss system', detail: 'Each round pairs entries on the same record, never the same opponent twice.' },
  king_court: { name: 'King / Queen of the Court', detail: 'Winners move up a court, losers move down. Court 1 is the top.' },
  shootout: { name: 'Shootout / Up & Down the River', detail: 'Four players a court, new partners each round; winners up, losers down.' },
  ladder: { name: 'Challenge ladder', detail: 'Neighbours on the ladder play; a lower rung that wins takes the higher place.' },
  rotating: { name: 'Rotating partners (mixer)', detail: 'Players enter alone and get a new partner every round.' },
  americano: { name: 'Americano', detail: 'New partner every round; every point you win counts for you.' },
  mexicano: { name: 'Mexicano', detail: 'After round 1, groups of four by points so far: 1st and 4th against 2nd and 3rd.' },
  scramble: { name: 'Scramble (random partners)', detail: 'Random partners and opponents each round.' },
  mlp_team: { name: 'MLP-style team league', detail: "Teams meet in ties of women's, men's and mixed doubles, then playoffs." },
  team_custom: { name: 'Custom team ties', detail: 'Teams meet in ties of the matches you choose.' },
  team_knockout: { name: 'Team knockout', detail: 'Teams play their ties, then the top four play knockout ties.' },
  box_league: { name: 'Box league', detail: 'Four boxes that each play a round robin; the box winners go through.' },
  flex_league: { name: 'Flex league', detail: 'One table where everyone plays everyone over the season.' },
};

export const familyCopy: Record<FormatFamily, string> = {
  elimination: 'Elimination',
  round_robin: 'Round robin',
  pools: 'Pool play and playoffs',
  progressive: 'Progressive',
  social: 'Social and rotating',
  team: 'Team',
  league: 'League',
};

export const formatsUi = {
  label: 'Format',
  hint: 'Each category can play its own format.',
  tournament: 'As the tournament (step 4)',
  tournamentNote: 'Plays the format chosen in step 4.',
  rounds: 'Rounds',
  roundsHint: 'How many rounds to play.',
  roundsUntil: 'Until decided',
  teamFormat: 'Team format',
  playersEnter: 'Players enter on their own: partners change every round.',
  plays: 'Plays',
  singles: 'Singles',
  doubles: 'Doubles',
  // The Draw tab of a round-by-round format.
  roundsTitle: 'Rounds',
  roundsIntro: 'Make each round when the last one is finished. Pairings come from the results so far.',
  makeRound: (n: number) => `Make round ${n}`,
  made: (n: number, count: number) => `Round ${n} made: ${count} ${count === 1 ? 'match' : 'matches'} on the courts`,
  sitting: (names: string) => `Sitting out: ${names}`,
  roundOf: (n: number, of: number | null) => (of ? `Round ${n} of ${of}` : `Round ${n}`),
  none: 'No round made yet.',
  needsSchedule: 'Publish the schedule first (Schedule tab), then make round 1 here.',
  table: 'Table',
  seedOrder: 'Seed order',
};
