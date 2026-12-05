/**
 * Demo content for the component catalogue only: the approved demo's Kolkata
 * Open day. Screens get their data from `src/api`; nothing else imports this.
 */
import type { BracketRound, GameScore, MomentumRally, NavItem, Side, StandingsRow } from '@/ui';

export const teamA = { players: ['Aarav Sen', 'Kabir Mehta'], short: 'Sen / Mehta' } as const;
export const teamB = { players: ['Vikram Rao', 'Arjun Nair'], short: 'Rao / Nair' } as const;

export type BoardFrame = {
  points: GameScore;
  games: GameScore[];
  serving: Side | null;
  server: 0 | 1 | 2;
  call: string;
  status: string;
  gamePoint: Side | null;
  matchPoint?: boolean;
  winner?: Side | null;
  /** Rally that led here (for the feed and momentum). */
  rally?: { winner: Side; outcome: 'Point' | 'Side out' | 'Second server' };
  /** Static result line after a game or the match. */
  result?: string;
};

const g1: GameScore = { a: 11, b: 5 };

/** A scripted stretch of game 2, frame by frame: step forward and back to see every motion. */
export const boardFrames: BoardFrame[] = [
  { points: { a: 6, b: 6 }, games: [g1], serving: 'a', server: 2, call: '6-6-2', status: 'Game 2. Sen / Mehta serving, second server', gamePoint: null },
  { points: { a: 7, b: 6 }, games: [g1], serving: 'a', server: 2, call: '7-6-2', status: 'Game 2. Sen / Mehta serving, second server', gamePoint: null, rally: { winner: 'a', outcome: 'Point' } },
  { points: { a: 7, b: 6 }, games: [g1], serving: 'b', server: 1, call: '6-7-1', status: 'Game 2. Rao / Nair serving, first server', gamePoint: null, rally: { winner: 'b', outcome: 'Side out' } },
  { points: { a: 7, b: 6 }, games: [g1], serving: 'b', server: 2, call: '6-7-2', status: 'Game 2. Rao / Nair serving, second server', gamePoint: null, rally: { winner: 'a', outcome: 'Second server' } },
  { points: { a: 7, b: 6 }, games: [g1], serving: 'a', server: 1, call: '7-6-1', status: 'Game 2. Sen / Mehta serving, first server', gamePoint: null, rally: { winner: 'a', outcome: 'Side out' } },
  { points: { a: 8, b: 6 }, games: [g1], serving: 'a', server: 1, call: '8-6-1', status: 'Game 2. Sen / Mehta serving, first server', gamePoint: null, rally: { winner: 'a', outcome: 'Point' } },
  { points: { a: 9, b: 6 }, games: [g1], serving: 'a', server: 1, call: '9-6-1', status: 'Game 2. Sen / Mehta serving, first server', gamePoint: null, rally: { winner: 'a', outcome: 'Point' } },
  { points: { a: 10, b: 6 }, games: [g1], serving: 'a', server: 1, call: '10-6-1', status: 'Game 2. Sen / Mehta serving, first server', gamePoint: 'a', matchPoint: true, rally: { winner: 'a', outcome: 'Point' } },
  {
    points: { a: 2, b: 0 },
    games: [g1, { a: 11, b: 6 }],
    serving: null,
    server: 0,
    call: '2-0',
    status: 'Final. Sen / Mehta won 2-0',
    gamePoint: null,
    winner: 'a',
    rally: { winner: 'a', outcome: 'Point' },
    result: 'Match to Sen / Mehta, 2-0',
  },
];

export const momentumSeed: MomentumRally[] = [
  'bp', 'bp', 'a', 'bp', 'bp', 'b', 'ap', 'ap', 'ap', 'ap', 'b', 'a', 'ap', 'b', 'ap', 'ap', 'a', 'bp', 'bp', 'b', 'a', 'ap', 'bp', 'a',
].map((s) => ({ winner: s[0] === 'a' ? 'a' : 'b', point: s.length > 1 }));

export const feedSeed = [
  { call: '6-6-2', text: 'Rally to Rao / Nair.', outcome: 'Second server', time: '11:34 AM' },
  { call: '6-6-1', text: 'Rally to Sen / Mehta.', outcome: 'Side out', time: '11:33 AM' },
  { call: '6-6-2', text: 'Rally to Rao / Nair.', outcome: 'Point', time: '11:33 AM' },
] as const;

export const playNav: NavItem[] = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'matches', label: 'Matches', icon: 'grid', badge: 3, badgeLabel: '3 live' },
  { key: 'tournaments', label: 'Tournaments', icon: 'cup' },
  { key: 'players', label: 'Players', icon: 'users' },
];

export const orgNav: NavItem[] = [
  { key: 'today', label: 'Today', icon: 'today' },
  { key: 'tournaments', label: 'Tournaments', icon: 'cal' },
  { key: 'entries', label: 'Entries', icon: 'money', badge: 4, badgeLabel: '4 to review' },
  { key: 'setup', label: 'Setup', icon: 'gear' },
];

export const standings: StandingsRow[] = [
  { rank: 1, team: 'Sen / Mehta', played: 3, won: 3, lost: 0, pointDiff: 5, points: 6, qualifies: true, mine: true },
  { rank: 2, team: 'Banerjee / Malhotra', played: 3, won: 2, lost: 1, pointDiff: 2, points: 4, qualifies: true },
  { rank: 3, team: 'Das / Jain', played: 3, won: 1, lost: 2, pointDiff: -2, points: 2 },
  { rank: 4, team: 'Qureshi / Gupta-Chattopadhyay', played: 3, won: 0, lost: 3, pointDiff: -5, points: 0 },
];

export const bracket: BracketRound[] = [
  {
    name: 'Quarter-finals',
    matches: [
      { id: 'q1', a: { name: 'Sen / Mehta', score: '2' }, b: { name: 'Rao / Nair', score: '0' }, live: true },
      { id: 'q2', a: { name: 'Kapoor / Bose', score: '2', won: true }, b: { name: 'Shah / Iyer', score: '1' } },
      { id: 'q3', a: { name: 'Banerjee / Malhotra' }, b: { name: 'Das / Jain' }, when: '1:15 PM, Court 1' },
      { id: 'q4', a: { name: 'Roy / Qureshi' }, b: { name: 'Pillai / Gupta' }, when: '1:15 PM, Court 2' },
    ],
  },
  {
    name: 'Semi-finals',
    matches: [
      { id: 's1', a: null, b: { name: 'Kapoor / Bose' }, when: '4:00 PM, Court 1' },
      { id: 's2', a: null, b: null, when: '4:00 PM, Court 2' },
    ],
  },
  { name: 'Final', matches: [{ id: 'f', a: null, b: null, when: 'Sunday 25 Oct, 11:00 AM' }] },
];
