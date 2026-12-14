import type {
  EventNote,
  ForfeitCause,
  GameEnd,
  GameSetupEvent,
  MatchEvent,
  MatchState,
  Outcome,
  Pair,
  PenaltyEvent,
  PlayerIndex,
  RallyEvent,
  ReplayOptions,
  ReplayResult,
  RetirementEvent,
  ScoringRules,
  SetupEvent,
  Side,
  TimeoutEvent,
} from '@/contract/rules';

import { usesServerNumber } from './call';
import { escalate, recordPenalty } from './conduct';
import { endChangeAtFor, gamesNeeded, isGameWon, rulesForGame, timeoutSecondsFor, winningScore } from './game';
import { otherPlayer, placed, playerOnRight, playersPerSide } from './positions';

export { gamesNeeded } from './game';

type Draft = Omit<MatchState, 'call'>;

const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

const bump = (pair: Pair, side: Side, by: number): Pair =>
  side === 0 ? [pair[0] + by, pair[1]] : [pair[0], pair[1] + by];

const toSide = (side: Side, score: number): Pair => (side === 0 ? [score, 0] : [0, score]);

/**
 * The server number a game opens on. Side-out doubles opens on server 2
 * ("0–0–2"), so the first rally lost on serve is a side-out. Everything else
 * opens on server 1 and never uses the number.
 */
function openingServerNumber(rules: ScoringRules): 1 | 2 {
  return usesServerNumber(rules) ? 2 : 1;
}

/**
 * Who serves first in a game (0-based index) when no setup is logged. Game 1:
 * the side the referee chose (default side A). Later games alternate (21.F.2).
 */
export function firstServerOfGame(gameIndex: number, opts: ReplayOptions = {}): Side {
  const first = opts.firstServer ?? 0;
  return gameIndex % 2 === 0 ? first : otherSide(first);
}

/** The end-change point of the game about to start: only a one-game match or the deciding game has one (21.B). */
function endChangeOf(state: Pick<MatchState, 'gamesWon' | 'forfeits'>, rules: ScoringRules): number | null {
  const last = gamesNeeded(rules) - 1;
  if (state.gamesWon[0] !== last || state.gamesWon[1] !== last) return null;
  if (state.forfeits.some((f) => f.game === 1 && f.cause === 'late_arrival')) return null;
  return rules.endChangeAt === undefined ? endChangeAtFor(rulesForGame(rules, state.gamesWon).target) : rules.endChangeAt;
}

const noTimeouts = (): MatchState['timeoutsUsed'] => ({
  standard: [0, 0],
  medical: [0, 0],
  referee: [0, 0],
  equipment: [0, 0],
  end_change: [0, 0],
  between_games: [0, 0],
});
const noConduct = { verbal: 0, technicalWarnings: 0, technicalFouls: 0, gameForfeit: false };

/** The score a game starts at: 0-0, or the league's handicap start. */
const startOf = (rules: ScoringRules): Pair => (rules.startPoints ? [rules.startPoints[0], rules.startPoints[1]] : [0, 0]);

/** The state before any event. */
export function initialState(rules: ScoringRules, opts: ReplayOptions = {}): MatchState {
  const first = firstServerOfGame(0, opts);
  const medical = Array.from({ length: playersPerSide(rules) }, () => 1);
  return placed(
    {
      points: startOf(rules),
      gamesWon: [0, 0],
      games: [],
      gameNumber: 1,
      server: first,
      serverNumber: openingServerNumber(rules),
      serviceCourt: 'right',
      sideOuts: [0, 0],
      gameOver: false,
      gameEnded: null,
      matchOver: false,
      winner: null,
      timeouts: [],
      timeoutsLeft: [rules.timeoutsPerGame, rules.timeoutsPerGame],
      counted: 0,
      note: null,
      gameFirstServer: first,
      startingServers: [0, 0],
      servingPlayer: 0,
      receivingPlayer: 0,
      courtSides: [[], []],
      offCourt: [[], []],
      setup: null,
      ends: 0,
      endChangeAt: endChangeOf({ gamesWon: [0, 0], forfeits: [] }, rules),
      endChangeDue: false,
      endChangePassed: false,
      gameRallies: 0,
      timeoutsUsed: noTimeouts(),
      medicalTimeoutsLeft: [[...medical], [...medical]],
      activeTimeout: null,
      penalties: [],
      conduct: [noConduct, noConduct],
      forfeits: [],
      outcome: null,
      outcomeReason: null,
    },
    rules,
  );
}

/** Opens the next game: the other side serves first, ends change, time-outs come back (21.F, 21.A). */
function nextGame(state: Draft, rules: ScoringRules): MatchState {
  const server = otherSide(state.gameFirstServer);
  return placed(
    {
      ...state,
      points: startOf(rules),
      gameNumber: state.games.length + 1,
      gameFirstServer: server,
      server,
      serverNumber: openingServerNumber(rules),
      servingPlayer: state.startingServers[server],
      timeoutsLeft: [rules.timeoutsPerGame, rules.timeoutsPerGame],
      gameRallies: 0,
      endChangeDue: !state.endChangeDue,
      endChangePassed: false,
      endChangeAt: endChangeOf(state, rules),
    },
    rules,
  );
}

/** Records a finished game; ends the match or opens the next game. */
function endGame(
  state: Draft,
  winner: Side,
  score: Pair,
  rules: ScoringRules,
  outcome: Outcome = 'played',
  reason: string | null = null,
): MatchState {
  const games = [...state.games, score];
  const gamesWon = bump(state.gamesWon, winner, 1);
  const gameEnded: GameEnd = { number: games.length, score, winner };
  const ended = { ...state, games, gamesWon, gameOver: true, gameEnded };
  if (gamesWon[winner] >= gamesNeeded(rules)) {
    // The match is over: the last game's points, server and number stay as they are.
    return placed(
      { ...ended, points: score, matchOver: true, winner, outcome, outcomeReason: reason },
      rules,
    );
  }
  return nextGame(ended, rules);
}

/** After any change of score: the end-change point, then the end of the game. */
function scored(state: Draft, rules: ScoringRules): MatchState {
  const { points } = state;
  if (isGameWon(points, rulesForGame(rules, state.gamesWon))) return endGame(state, points[0] > points[1] ? 0 : 1, points, rules);
  const reached = state.endChangeAt !== null && !state.endChangePassed && Math.max(...points) >= state.endChangeAt;
  if (!reached) return placed(state, rules);
  return placed({ ...state, endChangePassed: true, endChangeDue: !state.endChangeDue }, rules);
}

function applyRally(state: MatchState, event: RallyEvent, rules: ScoringRules): MatchState {
  const rallyWinner = event.winner;
  let { points, server, serverNumber, sideOuts, servingPlayer } = state;
  let note: EventNote;

  if (rules.scoring === 'rally' && rules.serveEvery !== undefined) {
    // Table tennis, tennis, padel: the winner scores; the serve passes every `serveEvery` points of the game,
    // and every point once both sides are one short of the game.
    points = bump(points, rallyWinner, 1);
    const start = startOf(rules);
    const played = points[0] - start[0] + points[1] - start[1];
    const short = rulesForGame(rules, state.gamesWon).target - 1;
    const turns = played % rules.serveEvery === 0 || (points[0] >= short && points[1] >= short);
    note = turns ? 'side_out_point' : 'point';
    if (turns) {
      server = otherSide(server);
      sideOuts = bump(sideOuts, server, 1);
      servingPlayer = playerOnRight({ points, startingServers: state.startingServers }, server, rules);
    }
    return scored(
      { ...state, points, server, serverNumber, servingPlayer, sideOuts, note, counted: state.counted + 1, gameRallies: state.gameRallies + 1, activeTimeout: null },
      rules,
    );
  }
  if (rules.scoring === 'rally' && rallyWinner !== server) {
    // Rally scoring: the receiver scores and takes the serve.
    points = bump(points, rallyWinner, 1);
    note = 'side_out_point';
  } else if (rallyWinner === server) {
    points = bump(points, rallyWinner, 1);
    note = 'point';
  } else if (usesServerNumber(rules) && serverNumber === 1) {
    serverNumber = 2;
    servingPlayer = otherPlayer(servingPlayer);
    note = 'second_server';
  } else {
    serverNumber = 1;
    note = 'side_out';
  }
  if (note === 'side_out' || note === 'side_out_point') {
    server = rallyWinner;
    sideOuts = bump(sideOuts, rallyWinner, 1);
    servingPlayer = playerOnRight({ points, startingServers: state.startingServers }, server, rules);
  }

  return scored(
    {
      ...state,
      points,
      server,
      serverNumber,
      servingPlayer,
      sideOuts,
      note,
      counted: state.counted + 1,
      gameRallies: state.gameRallies + 1,
      activeTimeout: null,
    },
    rules,
  );
}

function applyTimeout(state: MatchState, event: TimeoutEvent, rules: ScoringRules): MatchState {
  const kind = event.kind ?? 'standard';
  let player: PlayerIndex | null = event.player ?? null;
  const refused = { ...state, note: 'timeout_refused' as const };
  let { timeoutsLeft, medicalTimeoutsLeft } = state;
  if (kind === 'standard') {
    if (timeoutsLeft[event.side] === 0) return refused;
    timeoutsLeft = bump(timeoutsLeft, event.side, -1);
  }
  if (kind === 'medical') {
    // One medical time-out a player a match (21.C.3); in singles the player is the side.
    const patient = event.player ?? 0;
    const left = state.medicalTimeoutsLeft[event.side];
    if ((left[patient] ?? 0) === 0) return refused;
    const after = left.map((n, i) => (i === patient ? n - 1 : n));
    medicalTimeoutsLeft = event.side === 0 ? [after, medicalTimeoutsLeft[1]] : [medicalTimeoutsLeft[0], after];
    player = patient;
  }
  const record = {
    side: event.side,
    at: event.at,
    game: state.gameNumber,
    seconds: timeoutSecondsFor(kind, rules),
    kind,
    player,
  };
  return {
    ...state,
    timeouts: [...state.timeouts, record],
    timeoutsLeft,
    medicalTimeoutsLeft,
    timeoutsUsed: { ...state.timeoutsUsed, [kind]: bump(state.timeoutsUsed[kind], event.side, 1) },
    activeTimeout: record,
    note: 'timeout',
  };
}

const startingServersFor = (event: SetupEvent | GameSetupEvent, rules: ScoringRules): MatchState['startingServers'] =>
  playersPerSide(rules) === 2 ? [...event.startingServers] : [0, 0];

/** The toss and the starting servers (17.C.4, 17.C.5): only before the first rally of the match. */
function applySetup(state: MatchState, event: SetupEvent, rules: ScoringRules): MatchState {
  const contradicts =
    (event.choice === 'serve' && event.firstServer !== event.tossWinner) ||
    (event.choice === 'receive' && event.firstServer === event.tossWinner);
  if (state.counted > 0 || contradicts) return { ...state, note: 'refused' };
  const startingServers = startingServersFor(event, rules);
  return placed(
    {
      ...state,
      setup: { tossWinner: event.tossWinner, choice: event.choice },
      gameFirstServer: event.firstServer,
      server: event.firstServer,
      serverNumber: openingServerNumber(rules),
      startingServers,
      servingPlayer: startingServers[event.firstServer],
      ends: event.ends,
      endChangeDue: false,
      note: 'setup',
    },
    rules,
  );
}

/** A new starting server for the game (21.F.3, Case 3-24): only before its first rally. */
function applyGameSetup(state: MatchState, event: GameSetupEvent, rules: ScoringRules): MatchState {
  if (state.gameRallies > 0) return { ...state, note: 'refused' };
  const startingServers = startingServersFor(event, rules);
  return placed(
    { ...state, startingServers, servingPlayer: startingServers[state.server], note: 'game_setup' },
    rules,
  );
}

function forfeitGame(state: Draft, side: Side, cause: ForfeitCause, reason: string, rules: ScoringRules): MatchState {
  const oneGame = rules.bestOf === 1;
  const forfeits = [...state.forfeits, { game: state.gameNumber, side, cause, reason }];
  const winner = otherSide(side);
  const after = endGame(
    { ...state, forfeits },
    winner,
    toSide(winner, rulesForGame(rules, state.gamesWon).target),
    rules,
    oneGame ? 'match_forfeit' : 'game_forfeit', // 22.G.2
    reason,
  );
  return { ...after, note: oneGame ? 'match_forfeit' : 'game_forfeit' };
}

/** Every game of the match at the target to nil for the opponent (22.K). */
function forfeitMatch(state: Draft, side: Side, reason: string, rules: ScoringRules): MatchState {
  const winner = otherSide(side);
  const needed = gamesNeeded(rules);
  const game = toSide(winner, rules.target);
  return placed(
    {
      ...state,
      games: Array.from({ length: needed }, (): Pair => [game[0], game[1]]),
      gamesWon: toSide(winner, needed),
      points: game,
      matchOver: true,
      winner,
      outcome: 'match_forfeit',
      outcomeReason: reason,
      note: 'match_forfeit',
    },
    rules,
  );
}

/** 22.B to 22.I: record, escalate, and apply the point of a technical foul (22.E.1). */
function applyPenalty(state: MatchState, event: PenaltyEvent, rules: ScoringRules): MatchState {
  const { side, level, reason } = event;
  const applied = escalate(state.conduct[side], level);
  const record = { side, level, applied, reason, player: event.player ?? null, game: state.gameNumber, at: event.at };
  const conduct = recordPenalty(state.conduct[side], level, applied);
  const next: Draft = {
    ...state,
    penalties: [...state.penalties, record],
    conduct: side === 0 ? [conduct, state.conduct[1]] : [state.conduct[0], conduct],
  };
  if (applied === 'game_forfeit') return forfeitGame(next, side, 'conduct', reason, rules);
  if (applied === 'match_forfeit') return forfeitMatch(next, side, reason, rules);
  if (applied !== 'technical_foul') return placed({ ...next, note: 'penalty' }, rules);
  // One point off the offender, or one to the opponent when the offender has none; no server change (22.E.2).
  const points = state.points[side] > 0 ? bump(state.points, side, -1) : bump(state.points, otherSide(side), 1);
  return scored({ ...next, points, note: 'technical_foul' }, rules);
}

/** 23.A: the match goes to the opponent with the scores of 23.A.4, or the partner plays on alone (21.C.9). */
function applyRetirement(state: MatchState, event: RetirementEvent, rules: ScoringRules): MatchState {
  const { side, player } = event;
  const off = state.offCourt[side];
  const alone =
    event.partnerContinues === true &&
    playersPerSide(rules) === 2 &&
    player !== undefined &&
    off.length === 0;
  if (alone) {
    const offCourt: MatchState['offCourt'] = side === 0 ? [[player], state.offCourt[1]] : [state.offCourt[0], [player]];
    return placed({ ...state, offCourt, note: 'player_retired' }, rules);
  }
  const winner = otherSide(side);
  const needed = gamesNeeded(rules);
  const loserScore = state.points[side];
  const current = toSide(winner, winningScore(loserScore, rulesForGame(rules, state.gamesWon)));
  current[side] = loserScore;
  const games = [...state.games, current];
  const gamesWon = bump(state.gamesWon, winner, 1);
  while (gamesWon[winner] < needed) {
    games.push(toSide(winner, rulesForGame(rules, gamesWon).target));
    gamesWon[winner] += 1;
  }
  return placed(
    {
      ...state,
      games,
      gamesWon,
      points: games[games.length - 1] as Pair,
      matchOver: true,
      winner,
      outcome: 'retired',
      outcomeReason: event.reason,
      note: 'retired',
    },
    rules,
  );
}

/** One step of the fold: the state after `event`. Never changes `state`. */
export function applyEvent(
  state: MatchState,
  event: MatchEvent,
  rules: ScoringRules,
  _opts: ReplayOptions = {},
): MatchState {
  const fresh: MatchState = { ...state, gameOver: false, gameEnded: null };
  if (state.matchOver) return { ...fresh, note: 'ignored' };
  switch (event.type) {
    case 'rally':
      return applyRally(fresh, event, rules);
    case 'timeout':
      return applyTimeout(fresh, event, rules);
    case 'setup':
      return applySetup(fresh, event, rules);
    case 'game_setup':
      return applyGameSetup(fresh, event, rules);
    case 'end_change':
      if (!state.endChangeDue) return { ...fresh, note: 'refused' };
      return { ...fresh, ends: otherSide(state.ends), endChangeDue: false, note: 'end_change' };
    case 'penalty':
      return applyPenalty(fresh, event, rules);
    case 'retirement':
      return applyRetirement(fresh, event, rules);
    case 'game_forfeit':
      return forfeitGame(fresh, event.side, event.cause, event.reason, rules);
    case 'match_forfeit':
      return forfeitMatch(fresh, event.side, event.reason, rules);
  }
}

/**
 * The whole match from its log. A pure fold: `states[i]` is the state after
 * `events[i]`, and nothing else is ever stored while a match is live.
 */
export function replay(
  events: readonly MatchEvent[],
  rules: ScoringRules,
  opts: ReplayOptions = {},
): ReplayResult {
  const initial = initialState(rules, opts);
  const states: MatchState[] = [];
  let state = initial;
  for (const event of events) {
    state = applyEvent(state, event, rules, opts);
    states.push(state);
  }
  return { initial, states, final: state };
}

/**
 * Undo: the log without its last event, whatever its kind (a rally, a
 * time-out, a penalty, an end change, a setup step). Replaying it gives the
 * state before that event, across game and match boundaries too, and drops
 * whatever the event caused: a penalty's escalation and its point change.
 */
export function undo(events: readonly MatchEvent[]): MatchEvent[] {
  return events.slice(0, -1);
}
