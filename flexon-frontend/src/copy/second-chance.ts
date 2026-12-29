/** Production: the words of cash for every match won and of the second chance (re-entry bracket): builder, Draw tab and FLEXON PLAY. */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const bountyCopy = {
  title: 'Cash for every match won (₹)',
  hint: 'What the winner of one match gets, by round. Leave a box empty for none. FLEXON adds up what each side has won.',
  summary: 'cash for every win',
  play: 'Cash for every match won',
  won: 'Won so far',
  wins: (n: number) => plural(n, 'win', 'wins'),
};

export const secondChance = {
  invite: 'By invitation only',
  inviteDetail: 'Players see it but cannot enter. You add each one: tournament → Players → Add entry.',
  invited: 'By invitation',

  title: 'Second chance',
  fold: 'Second chance for those out in the groups',
  foldNone: 'None: out in the groups means out',
  foldLine: (places: string, fee: string) => `Up to ${places || '8'} come back, ${fee}`,
  on: 'Let them enter again in a bracket of their own',
  onDetail: 'When the groups are over, you tick who comes back on the Draw tab. FLEXON makes the bracket and finds free courts.',
  places: 'Places',
  fee: 'Fee to come back (₹)',
  groups: 'Groups first',
  groupsHint: '0: straight to a knockout. 2: two groups, then semi-finals and a final.',
  note: 'Prizes and anything players should know (optional)',
  notePlaceholder: 'e.g. More entries, bigger prize pool',
  free: 'free',

  line: (places: number, fee: string, paid: boolean) => `Up to ${places} of those knocked out in the groups may come back, ${paid ? `${fee} each, paid at the desk` : 'free'}.`,
  waiting: 'This opens when every group match is over.',
  pick: 'Tick who comes back and has paid',
  place: (group: string, rank: number) => `${group}, place ${rank}`,
  count: (n: number, places: number, least: number) => (n < least ? `${n} ticked, at least ${least} needed` : `${n} of ${places} places taken`),
  make: 'Make the bracket',
  made: 'The second chance is made. It is a category of its own above.',
  done: (matches: number) => `Second chance made: ${plural(matches, 'match', 'matches')} on the schedule`,

  play: (places: number, fee: string | null) => `Second chance: up to ${places} knocked out in the groups may enter again${fee ? ` for ${fee}` : ', free'}.`,
};
