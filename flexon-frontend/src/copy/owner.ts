/** Every string of the team owner view (`/owner`), so the web app can be translated later. */
import type { LineupErrorCode, TieBreak } from '@/contract';

export const owner = {
  pageTitle: 'FLEXON team owner',
  tabs: { tie: 'Next tie', squad: 'Squad', fixtures: 'Fixtures', payments: 'Payments' },
  railFooter: (team: string, league: string) => `${team}\n${league}`,
  logOut: 'Log out',
  account: {
    title: 'Account',
    teamOf: (team: string) => `Team owner of ${team}`,
    switchToPlayer: 'Switch to player',
    switchNote: 'Your entries, receipts and follows, with no new code.',
  },
  states: {
    loading: 'Loading',
    error: 'This could not be loaded.',
    offline: 'You are offline. This loads when the signal is back.',
    retry: 'Try again',
  },
  paused: {
    title: 'Access paused',
    body: 'The organiser has paused access for this team. Nothing of the team is shown until they switch it on again.',
    contact: 'Ask the organiser at the desk if this is a mistake.',
  },
  noTeam: 'This mobile is not registered for a team. The organiser registers each team owner.',

  login: {
    title: 'Team owner',
    intro: 'Log in with the mobile number the organiser registered for your team, or the email on your player profile.',
    mobile: 'Mobile number',
    send: 'Send code on WhatsApp',
    channelNote: 'Team owners get their code on WhatsApp.',
    email: 'Email',
    emailInvalid: 'Enter an email address with an @.',
    sendEmail: 'Send code by email',
    emailNote: 'The email on your player profile, with the mobile the organiser registered.',
    useEmail: 'Use email instead',
    useMobile: 'Use mobile instead',
    codeSentEmailIfRegistered: (to: string) => `If ${to} belongs to a team owner, a 6-digit code is on its way by email.`,
    mobileInvalid: 'Enter a 10-digit mobile number.',
    notRegistered:
      'No team is registered with this number. Check it, or ask the organiser which number they registered.',
    paused: 'The organiser has paused access for this team. Ask them to switch it on again.',
    rateLimited: 'A code was just sent. Wait a moment before asking for another.',
    tooManyAttempts: (time: string | null) =>
      time ? `Too many wrong codes for this number. Try again after ${time}.` : 'Too many wrong codes for this number. Try again later.',
    failed: 'That did not work. Try again.',
    codeTitle: 'Enter the code',
    /** D-C33: the same answer whether or not a team is registered to the number (no enumeration). */
    codeSentIfRegistered: (to: string) => `If ${to} is registered to a team, a 6-digit code is on its way on WhatsApp.`,
    verify: 'Log in',
    change: 'Change number',
    organiser: 'Organiser or referee?',
    organiserLink: 'Open the organiser view',
    hub: 'Looking for scores?',
    hubLink: 'FLEXON PLAY',
    asOther: (name: string) => `You are logged in as ${name}, as a player.`,
    continueAsOwner: 'Continue as team owner',
  },

  roleChoice: {
    title: 'Log in as',
    intro:
      'This number is a player and a team owner. Choose one; you can switch later with no new code.',
    player: { title: 'Player', meta: 'Your entries, receipts and follows' },
    owner: { title: 'Team owner', meta: 'Your league team, squad and lineups' },
    paused: 'The organiser has paused access for your team, so only the player role is open.',
  },

  tie: {
    title: 'Next tie',
    sub: (team: string, league: string) => `${team}, ${league}`,
    moved: (from: string, to: string) =>
      `The organiser moved this tie from ${from} to ${to}. Your lineup window moved with it.`,
    /** "3:00 PM on Court 2": a slot of the moved-tie alert when the court changed too. */
    slot: (time: string, court: number) => `${time} on Court ${court}`,
    none: 'No tie is scheduled for your team. The organiser sets the fixtures.',
    vs: 'v',
    ringCaption: { open: 'left to submit', notOpen: (at: string) => `from ${at}`, closed: 'closed' },
    ringLabel: 'Time left to submit the lineup',
    state: {
      not_open: (at: string) => `Lineup window opens at ${at}`,
      open: 'Lineup window open',
      locked: 'Lineup locked',
      missing: 'Window closed, lineup missed',
    },
    detail: {
      not_open: (start: string) =>
        `30 minutes before the tie. It closes when the tie starts at ${start}.`,
      open: (opened: string, start: string) =>
        `Opened ${opened}, closes when the tie starts at ${start}.`,
      locked: (start: string) => `The tie started at ${start}. Your last submitted lineup stands.`,
      missing:
        'The tie started with no lineup from you. The organiser can reschedule the tie and a new window opens.',
    },
    track: {
      opens: 'Opens',
      opened: 'Opened',
      openNow: 'Open now',
      open: 'Open',
      openNowNote: 'You can submit or change',
      wasOpen: 'Was open',
      span: (from: string, to: string) => `${from} to ${to}`,
      closes: 'Closes',
      closesNote: (at: string) => `${at}, the lineup then stands`,
      closed: 'Closed',
    },
    pick: 'Pick lineup',
    pickNote: (matches: number) => `Pick 2 players for each of the ${matches} matches.`,
    pickWhen: (at: string) => `You can pick from ${at}.`,
    help: 'Tie times and courts are set by the organiser. If you miss the window, the organiser can reschedule the tie and a new window opens.',
    yourLineup: 'Your lineup',
    submittedAt: (at: string) => `Submitted ${at}`,
    locked: 'Locked',
    hidden: (opponent: string, start: string) =>
      `Hidden from ${opponent} until ${start}. You can change it until then.`,
    change: 'Change lineup',
    incomplete: 'Incomplete: pick again',
    incompleteNote:
      'A player left the squad, so this match needs a new pick before the tie starts.',
    rejected: (reason: string) =>
      `The organiser sent this lineup back: ${reason}. Submit it again before the tie starts.`,
    theirLineup: (team: string) => `${team} lineup`,
    noLineup: 'No lineup was submitted.',
    matches: 'The tie’s matches',
    openMatch: (name: string) => `Open ${name} in the match centre`,
    feeDue: (amount: string) => `Your team fee of ${amount} is due. Pay it before your first tie.`,
    feeOverdue: (amount: string) =>
      `Your team fee of ${amount} is overdue. The organiser may ask for it at the desk.`,
    payFee: 'Pay the fee',
    lineupSide: 'Lineup',
    lineupSideNote: '2 players per match',
  },

  lineup: {
    back: 'Next tie',
    title: 'Pick lineup',
    rule: 'A player can play one doubles match plus the mixed doubles.',
    of: (n: number, total = 2) => `${n} of ${total}`,
    tiers: (places: string) => `Categories: ${places}. A player may play up into a stronger category’s place.`,
    final: 'Your lineup is submitted and final for this tie.',
    trumpInvalid: 'The trump must be one of the doubles matches.',
    oneMan: 'One man',
    oneWoman: 'One woman',
    notEligible: 'invite waiting',
    toGo: (n: number) => `${n} ${n === 1 ? 'pick' : 'picks'} to go`,
    toGoNote: (matches: number) => `Players for each of the ${matches} matches`,
    ready: 'Lineup ready',
    readyNote: (opponent: string, start: string) => `Hidden from ${opponent} until ${start}`,
    submit: 'Submit lineup',
    full: (match: string) => `${match} has 2 players. Tap one to take them off first.`,
    mixedOne: 'Mixed doubles needs one men’s and one women’s player.',
    notOpen: (at: string) => `The lineup window opens at ${at}. You can pick then.`,
    closed: 'The tie has started. The lineup is locked.',
    windowClosed: 'The lineup window is closed. Nothing was submitted.',
    forbidden: 'You can submit only your own team’s lineup.',
    error: 'The lineup could not be submitted. Try again.',
    invalid: (match: string, code: LineupErrorCode) => {
      switch (code) {
        case 'wrong_player_count':
          return `${match} needs its players.`;
        case 'mixed_needs_man_and_woman':
          return 'Mixed doubles needs one men’s and one women’s player.';
        case 'wrong_category':
          return `${match}: a player is picked for the wrong category.`;
        case 'not_eligible':
          return `${match}: a player has not confirmed the WhatsApp invite yet.`;
        case 'too_many_matches':
          return `${match}: a player can play one doubles match plus the mixed doubles.`;
        case 'duplicate_player':
          return `${match}: the same player is picked twice.`;
        case 'not_veteran':
          return `${match}: only veterans can play this match.`;
        case 'wrong_tier':
          return `${match}: a player is in a weaker category’s place.`;
        default:
          return `${match}: a player is not in the squad.`;
      }
    },
    noTie: 'No tie is scheduled, so there is no lineup to pick.',
  },

  squad: {
    title: 'Squad',
    count: (n: number, min: number, max: number) =>
      `${n} ${n === 1 ? 'player' : 'players'}. The league allows ${min} to ${max}.`,
    playsIn: { mens: 'Men’s and mixed', womens: 'Women’s and mixed' },
    inLineup: 'In lineup',
    waiting: 'Invite waiting',
    editHint: 'Edit player',
    add: 'Add player',
    addNote: 'Invite on WhatsApp',
    edit: (name: string) => `Edit ${name}`,
    editTitle: 'Edit player',
    addTitle: 'Add player',
    addIntro: 'They get a WhatsApp message to confirm they’re on your team.',
    photo: 'Photo',
    addPhoto: 'Tap to add a photo',
    changePhoto: 'Change photo',
    photoAlt: (name: string) => `Photo of ${name}`,
    photoError: 'This photo could not be used. Choose a JPEG, PNG or WebP under 8 MB.',
    uploading: 'Uploading the photo',
    name: 'Full name',
    namePlaceholder: 'As on their ID',
    mobile: 'Mobile number',
    mobileFixed: 'Only the player can change their number.',
    plays: 'Plays in',
    mens: 'Men’s',
    womens: 'Women’s',
    save: 'Save',
    addToSquad: 'Add to squad',
    remove: 'Remove',
    removeAsk: (name: string) => `Remove ${name} from the squad?`,
    removeNote: 'They leave any lineup that has not started yet.',
    removeConfirm: 'Yes, remove',
    keep: 'Keep',
    nameMissing: 'Enter the player’s full name.',
    mobileInvalid: 'Enter a 10-digit mobile number.',
    limit: (min: number, max: number) => `The league allows ${min} to ${max}.`,
    minReached: (min: number, max: number) =>
      `The league allows ${min} to ${max}, so the squad cannot go below ${min}.`,
    duplicate: 'This mobile is already in a squad of this league.',
    failed: 'That did not work. Try again.',
    saved: (name: string) => `${name} saved`,
    added: (name: string) => `${name} added. The WhatsApp invite is on its way.`,
    removed: (name: string) => `${name} removed`,
  },

  fixtures: {
    title: 'Fixtures',
    sub: 'Your season, tie by tie.',
    season: 'Season',
    v: (team: string) => `v ${team}`,
    tbd: 'To be decided',
    won: 'Won',
    lost: 'Lost',
    drawn: 'Drawn',
    result: (word: string, own: number, other: number) => `${word} ${own}–${other}`,
    nextUp: 'Next up',
    live: 'In play',
    none: 'No ties yet. The organiser makes the fixtures when entries close.',
    table: 'League table',
    note: (playoff: number, points: number) =>
      `Top ${playoff} go to the playoffs. ${points} points for a tie won.`,
    tieBreakTitle: 'Level on points',
    tieBreakIntro: 'Teams level on points are split in this order:',
    decided: (above: string, how: string) => `${above}: placed by ${how.toLowerCase()}`,
    tieBreaks: {
      head_to_head: 'Head to head',
      point_difference: 'Point difference',
      head_to_head_point_difference: 'Head-to-head point difference',
      next_highest_point_difference: 'Point difference against the next team',
      points_scored: 'Points scored',
      matches_won: 'Matches won',
      fewer_points_against: 'Fewer points against',
      manual: 'Organiser’s decision',
      unresolved: 'Not decided yet',
    } satisfies Record<TieBreak, string>,
    stage: { semi_final: 'Semi-final', final: 'Final' },
  },

  payments: {
    title: 'Payments',
    sub: 'Team fee, receipts and GST invoices.',
    fee: 'Team fee',
    state: { paid: 'Paid', due: 'Due', overdue: 'Overdue' },
    none: 'This league collects no fee online.',
    pay: (amount: string) => `Pay ${amount}`,
    paidNote: 'Paid. The receipt and GST invoice are below.',
    dueNote: 'Due before your first tie. Nothing is blocked while it is due.',
    paid: 'Payment received. Thank you.',
    failed: 'The payment did not go through. Nothing was charged. Try again.',
    receipts: 'Receipts',
    noReceipts: 'No payments yet.',
    receipt: 'Receipt',
    team: 'Team',
    invoice: 'GST invoice',
    line: (date: string, method: string) => `${date}, ${method}`,
    methods: { upi: 'UPI', card: 'Card', netbanking: 'Net banking', desk: 'At the desk' },
    open: (what: string, number: string) => `Open ${what} ${number}`,
  },
};
