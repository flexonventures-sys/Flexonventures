export { defaultRules } from './defaults';
export { SCORE_DASH, scoreCall, usesServerNumber } from './call';
export { mergeQueue } from './merge';
export { describeUndo, describeUndoTo, undoTo, withoutEvent } from './correction';
export type { SideNames, UndoDescription, UndoLastDescription } from './correction';
export { endChangeAtFor, gamePoint, rulesForGame, isGameWon, matchPoint, timeoutSecondsFor, timeoutsForTarget, winningScore } from './game';
export { applyEvent, firstServerOfGame, gamesNeeded, initialState, replay, undo } from './replay';
export { resultFromGames, resultOf, summary, walkoverResult, withdrawalResult } from './result';
export { momentum, stats } from './stats';
