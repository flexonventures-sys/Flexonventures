import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { MatchEvent, MatchState, ScoringRules, Side } from '@/contract/rules';

import { replay } from './index';

/**
 * Golden vectors: every state below was produced by the prototype's own
 * replay() and callOf() in a browser (docs/00-audit.md section 5). The engine
 * must reproduce all 22 vectors and all 377 states.
 */
interface GoldenState {
  a: number;
  b: number;
  gamesA: number;
  gamesB: number;
  server: Side;
  serverNo: 1 | 2;
  call: string;
  done: boolean;
  winner: Side | null;
  games: [number, number][];
  note: string | null;
  counted: number;
}
interface GoldenVector {
  id: string;
  name: string;
  rules: { type: 'sideout' | 'rally'; to: number; bo: number; dbl: boolean };
  rallies: Side[];
  initial: GoldenState;
  states: GoldenState[];
}

const file = join(__dirname, '../../../reference/prototype-data/scoring-golden.json');
const vectors = (JSON.parse(readFileSync(file, 'utf8')) as { vectors: GoldenVector[] }).vectors;

const NOTE_TEXT = {
  point: 'Point',
  second_server: 'Second server',
  side_out: 'Side out',
  side_out_point: 'Side out, point',
  ignored: 'ignored, match already over',
} as const;

function goldenNote(state: MatchState): string | null {
  if (state.note === null) return null;
  if (state.note === 'ignored') return NOTE_TEXT.ignored;
  if (state.gameEnded) return `Game ${state.gameEnded.number} to side ${'AB'[state.gameEnded.winner]}`;
  if (state.note === 'timeout' || state.note === 'timeout_refused') return state.note;
  return NOTE_TEXT[state.note as keyof typeof NOTE_TEXT];
}

function asGolden(state: MatchState): GoldenState {
  return {
    a: state.points[0],
    b: state.points[1],
    gamesA: state.gamesWon[0],
    gamesB: state.gamesWon[1],
    server: state.server,
    serverNo: state.serverNumber,
    call: state.call,
    done: state.matchOver,
    winner: state.winner,
    games: state.games,
    note: goldenNote(state),
    counted: state.counted,
  };
}

function toRules(g: GoldenVector['rules']): ScoringRules {
  return {
    scoring: g.type,
    target: g.to,
    winBy: 2,
    bestOf: g.bo,
    format: g.dbl ? 'doubles' : 'singles',
    timeoutsPerGame: 2,
    timeoutSeconds: 60,
  };
}

function toEvents(rallies: Side[]): MatchEvent[] {
  return rallies.map((winner, i) => ({
    type: 'rally',
    winner,
    clientId: `r${i}`,
    seq: i,
    at: new Date(Date.UTC(2026, 8, 30, 5, 30, i * 36)).toISOString(),
  }));
}

describe('replay against the prototype golden vectors', () => {
  it('has the full fixture: 22 vectors and 377 states', () => {
    expect(vectors).toHaveLength(22);
    expect(vectors.reduce((n, v) => n + v.states.length, 0)).toBe(377);
  });

  it.each(vectors.map((v) => [v.id, v.name, v] as const))('%s %s', (_id, _name, vector) => {
    const result = replay(toEvents(vector.rallies), toRules(vector.rules));

    expect(asGolden(result.initial)).toEqual(vector.initial);
    expect(result.states.map(asGolden)).toEqual(vector.states);
    expect(asGolden(result.final)).toEqual(vector.states[vector.states.length - 1]);
  });
});
