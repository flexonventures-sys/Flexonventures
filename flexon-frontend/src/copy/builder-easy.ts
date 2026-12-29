/**
 * Production: the plain words that keep the Tournament Builder short. Each step shows what must be decided; everything
 * else waits in closed rows that say what is set now (`Fold`), so nothing is lost and nothing has to be understood first.
 */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const easy = {
  /** One line under the title of each step. */
  steps: [
    'Pick the sport and how people enter.',
    'What it is called, when and where.',
    'What is played, how many can enter and what it costs.',
    'How matches are played. The usual choices are set: change what you need.',
    'When players can enter, and who says yes.',
    'Check it, then publish. Tap Edit to change anything.',
  ],
  more: 'More options',
  moreNote: 'All optional. If you are not sure, leave these as they are.',
  start: {
    title: 'Have a handbook or your rules ready?',
    body: 'Give them to IV-AI. It fills in every step and you only check it.',
  },
  fixFirst: 'To continue:',

  details: {
    media: 'Photos, video and home page',
    mediaNone: 'None yet. You can add them later too.',
    mediaSet: (cover: boolean, gallery: number, video: boolean, featured: boolean) =>
      [cover ? 'Cover photo' : null, gallery > 0 ? plural(gallery, 'gallery photo', 'gallery photos') : null, video ? 'Promo video' : null, featured ? 'On the home page' : null].filter(Boolean).join(', '),
    rules: 'Your own rules',
    rulesNone: 'None. For example dress code, balls or late arrival.',
    rulesSet: (n: number) => plural(n, 'rule', 'rules'),
  },

  categories: {
    quick: 'Tap what you want to run',
    add: 'Something else',
    many: 'Many at once, by level or age',
    yours: (n: number) => plural(n, 'category', 'categories'),
    settings: 'More settings',
    free: 'Free',
    entry: (who: string, plays: string) => `${who}, ${plays.toLowerCase()}`,
  },

  league: {
    playerFee: 'Fee from each player',
    playerFeeNone: 'None: only the team pays',
    playerFeeSet: (fee: string) => `₹${fee} from each player`,
    squad: 'Who must be in a squad',
    squadNone: 'Any players',
    squadSet: (men: string, women: string, veterans: string, tiers: number) =>
      [men ? `${men} men` : null, women ? `${women} women` : null, veterans ? `${veterans} veterans` : null, tiers > 0 ? plural(tiers, 'player category', 'player categories') : null].filter(Boolean).join(', '),
    lineup: 'Lineups',
    lineupSet: (minutes: string, once: boolean, final: boolean) =>
      [`Open ${minutes || '30'} minutes before a tie`, once ? 'one match a player' : null, final ? 'final once sent' : null].filter(Boolean).join(', '),
    prizes: 'Prizes',
    none: 'None',
    points: 'Points, bonuses and teams level in the table',
    pointsTie: (n: number) => `${plural(n, 'point', 'points')} for a tie won`,
    pointsMatch: (n: string) => `${n || '0'} points for each match won`,
    extras: (sweep: string, trump: string, start: string) =>
      [Number(sweep) > 0 ? `bonus ${sweep} for winning every match` : null, Number(trump) > 0 ? `trump match ${trump}` : null, Number(start) > 0 ? `mixed pair ${start} ahead` : null].filter((x) => x !== null),
  },

  format: {
    how: 'How is it played?',
    stages: {
      rr: 'Everyone plays everyone. Most wins takes it.',
      ko: 'Lose once and you are out.',
      groups: 'Small groups first, then the best play a knockout.',
    },
    other: 'Other ways to play',
    otherNone: (n: number) => `${n} more, such as Americano, ladder and double elimination`,
    otherOn: (name: string) => `Every category plays ${name}`,
    scoring: 'Scoring',
    reads: (line: string) => `Every match: ${line.charAt(0).toLowerCase()}${line.slice(1)}.`,
    scoringHelp: { sideout: 'Only the side that serves can score.', rally: 'Every rally scores a point, whoever serves.' },
    ends: 'Winning a game, tie-breaks and time-outs',
    timeouts: (n: number) => (n === 0 ? 'no time-outs' : `${plural(n, 'time-out', 'time-outs')} a game`),
    winBy: (n: number) => `Win by ${n}`,
    time: 'Time',
    rounds: 'Different scoring for semi-finals, the final or any round',
    roundsNone: 'Every round plays the same',
    own: 'Different scoring for one category',
    ownNone: 'Every category plays the same',
    extra: 'Third place and extra qualifiers',
    day: 'End of day, late players and rest',
    dayLine: (ends: string, late: number, rest: string) => `Play ends by ${ends}, walkover after ${late} minutes, ${rest || '0'} minutes of rest`,
    points: 'Points in the table and how ties are split',
    pointsLine: (n: number) => `${plural(n, 'point', 'points')} for a win, then the official order`,
    preview: 'See the whole tournament',
    previewLine: (matches: number, hours: string) => `${plural(matches, 'match', 'matches')}, about ${hours} on each court`,
    previewNone: 'Shows once the categories have a number of places',
  },

  form: {
    fields: 'What players fill in',
    fieldsLine: (required: number, optional: number, off: number) => `${required} required, ${optional} optional, ${off} not asked`,
    questions: 'Your own questions',
    questionsNone: 'None',
    questionsLine: (n: number) => plural(n, 'question', 'questions'),
    rest: 'Full categories, refunds and partners',
  },
};
