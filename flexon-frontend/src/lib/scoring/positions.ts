import type { CourtSide, MatchState, PlayerIndex, ScoringRules, Side } from '@/contract/rules';

import { scoreCall } from './call';

const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);
export const otherPlayer = (player: PlayerIndex): PlayerIndex => (player === 0 ? 1 : 0);
const flip = (court: CourtSide): CourtSide => (court === 'right' ? 'left' : 'right');
const byParity = (score: number): CourtSide => (score % 2 === 0 ? 'right' : 'left');

/** Players on each side: 2 in doubles, 1 in singles. */
export const playersPerSide = (rules: Pick<ScoringRules, 'format'>): 1 | 2 => (rules.format === 'doubles' ? 2 : 1);

type Placed = Pick<MatchState, 'points' | 'startingServers'>;

/**
 * The player standing on the right for the side's score (5.B.3): the starting
 * server at zero or even, the partner at odd. After a side out this player
 * serves first (5.B.2, 14.A.4). Singles: the one player.
 */
export function playerOnRight(state: Placed, side: Side, rules: Pick<ScoringRules, 'format'>): PlayerIndex {
  if (playersPerSide(rules) === 1) return 0;
  const starter = state.startingServers[side];
  return state.points[side] % 2 === 0 ? starter : otherPlayer(starter);
}

/**
 * Where everyone stands for the next serve, which court the server serves
 * from, who receives, and the call. Doubles: each side by its score and its
 * starting server (5.B.3). Singles: the server by their own score (5.A.1) and
 * the receiver diagonally opposite.
 */
export function placed(state: Omit<MatchState, 'call'> & { call?: string }, rules: ScoringRules): MatchState {
  const { server, servingPlayer } = state;
  const receiving = otherSide(server);
  const doubles = playersPerSide(rules) === 2;
  const sideCourts = (side: Side): CourtSide[] => {
    const starter = byParity(state.points[side]);
    return state.startingServers[side] === 0 ? [starter, flip(starter)] : [flip(starter), starter];
  };
  let courtSides: MatchState['courtSides'];
  let serviceCourt: CourtSide;
  let receivingPlayer: PlayerIndex = 0;
  if (doubles) {
    courtSides = [sideCourts(0), sideCourts(1)];
    serviceCourt = courtSides[server][servingPlayer] as CourtSide;
    receivingPlayer = courtSides[receiving][0] === serviceCourt ? 0 : 1;
  } else {
    serviceCourt = byParity(state.points[server]);
    courtSides = [[serviceCourt], [serviceCourt]];
  }
  const next = { ...state, courtSides, serviceCourt, receivingPlayer };
  return { ...next, call: scoreCall(next, rules) };
}
