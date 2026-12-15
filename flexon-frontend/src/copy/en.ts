import { isUnlimited } from './places';
/**
 * Strings that live inside the component kit (src/ui). Screens pass their own
 * copy as props; these are the kit's defaults and its spoken labels, kept here
 * so the web app can be translated later. Sentence case, Indian formats.
 */
export const kit = {
  brand: {
    flexon: 'FLEXON',
    play: 'PLAY',
    organiser: 'Organiser',
    teamOwner: 'Team owner',
    /** The FLEXON Ventures logo, spoken. */
    ventures: 'FLEXON Ventures',
  },
  video: {
    promo: (name: string) => `${name} promo video`,
    tag: 'Video',
    pause: 'Pause the video',
    play: 'Play the video',
  },
  info: {
    about: (control: string) => `About ${control}`,
    close: 'Close the help',
  },
  appBar: {
    logIn: 'Log in',
    register: 'Register',
    logOut: 'Log out',
    alerts: (unread: number) => (unread > 0 ? `Alerts, ${unread} unread` : 'Alerts'),
    account: (name: string) => `Account, ${name}`,
    home: (label: string) => `${label}, home`,
  },
  nav: {
    sections: 'Sections',
    badge: (count: number, what: string) => `${count} ${what}`,
  },
  status: {
    live: 'Live',
    final: 'Final',
    next: 'Next',
    free: 'Free',
    comingSoon: 'Coming soon',
    online: 'Online',
    offline: 'Offline',
  },
  button: {
    loading: 'Working',
  },
  field: {
    required: 'Required',
    countryCode: '+91',
    countryCodeLabel: 'India, +91',
    mobilePlaceholder: '98300 12345',
    otpLabel: (digits: number) => `${digits}-digit code`,
    otpDigit: (n: number, of: number) => `Digit ${n} of ${of}`,
    paste: 'Paste',
    pasteLabel: (label: string) => `Paste from the clipboard into ${label}`,
  },
  date: {
    /** Indian order everywhere (D/M/Y). */
    placeholder: 'DD/MM/YYYY',
    choose: 'Choose a date',
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as readonly string[],
  },
  select: {
    placeholder: 'Choose one',
    close: 'Close',
  },
  sheet: {
    close: 'Close',
  },
  toast: {
    dismiss: 'Dismiss',
  },
  steps: {
    progress: (current: number, total: number) => `Step ${current} of ${total}`,
    done: 'done',
    current: 'current',
    todo: 'to do',
  },
  progress: {
    places: (taken: number, total: number) => (isUnlimited(total) ? `${taken} entered, no limit` : `${taken} of ${total} places taken`),
  },
  rail: {
    swipe: (title: string) => `${title}, swipe sideways`,
    position: (n: number, of: number) => `${n} of ${of}`,
  },
  update: {
    message: 'New version available.',
    refresh: 'Refresh',
    later: 'Later',
  },
  hero: {
    ball: 'Pickleball',
    courtLive: (court: number) => `Court ${court}, live`,
    liveNow: 'Live now',
  },
  score: {
    serving: (team: string, server: '' | 'first' | 'second') =>
      server ? `${team} serving, ${server} server` : `${team} serving`,
    gamePoint: 'Game point',
    matchPoint: 'Match point',
    gameTo: (game: number) => `Game ${game} to`,
    final: 'Final',
    won: (games: string) => `won ${games}`,
    summary: (a: string, pa: number, b: string, pb: number) => `${a} ${pa}, ${b} ${pb}`,
    games: (list: string) => `Earlier games ${list}`,
    noGames: 'First game',
    earlier: (game: number, games: string) => `Game ${game}, earlier ${games}`,
    gameColumn: (game: number) => `G${game}`,
    gamesColumn: 'Games',
  },
  momentum: {
    label: (rallies: number) => `Momentum over the last ${rallies} rallies`,
    legend: 'Tall bar: a point. Short bar: rally won on the other side’s serve.',
  },
  standings: {
    team: 'Team',
    played: 'P',
    won: 'W',
    lost: 'L',
    points: 'Pts',
    /** The one difference column of every table: point difference (D-21's tie-break). */
    pointDiff: '+/-',
    pointDiffName: 'Point difference',
    qualifies: 'Qualifies',
  },
  bracket: {
    tbd: 'To be decided',
    round: (name: string) => name,
  },
  court: {
    score: 'Score',
    manage: 'Manage',
    startMatch: 'Start match',
    referee: 'Referee',
    next: 'Next',
  },
  slide: {
    hint: 'Slide or press Enter to confirm',
  },
  offline: {
    title: 'Offline.',
    saved: (n: number) =>
      `${n} ${n === 1 ? 'rally' : 'rallies'} saved on this phone. They send when the signal is back.`,
    sent: (n: number) => `Sent ${n} saved ${n === 1 ? 'rally' : 'rallies'}`,
  },
  form: {
    won: 'won',
    lost: 'lost',
    label: (results: string) => `Form: ${results}`,
  },
} as const;
