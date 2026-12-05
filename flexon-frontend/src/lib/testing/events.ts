/** Test helpers only. Not exported from any engine. */
import type { MatchEvent, ScoringRules } from '@/contract/rules';

/**
 * Builds a match log from a compact string: `0` side A wins a rally, `1` side B
 * wins a rally, `a` side A calls a timeout, `b` side B calls a timeout. Spaces
 * are ignored. Events are 36 seconds apart from 11:00 AM IST on 30 Sep 2026.
 */
export function log(script: string): MatchEvent[] {
  const start = Date.UTC(2026, 8, 30, 5, 30, 0);
  return [...script.replace(/\s/g, '')].map((ch, i): MatchEvent => {
    const base = { clientId: `e${i}`, seq: i, at: new Date(start + i * 36_000).toISOString() };
    if (ch === 'a' || ch === 'b') return { type: 'timeout', side: ch === 'a' ? 0 : 1, ...base };
    if (ch === '0' || ch === '1') return { type: 'rally', winner: ch === '0' ? 0 : 1, ...base };
    throw new Error(`log(): unknown symbol "${ch}"`);
  });
}

export function rules(over: Partial<ScoringRules> = {}): ScoringRules {
  return {
    scoring: 'sideout',
    target: 11,
    winBy: 2,
    bestOf: 3,
    format: 'doubles',
    timeoutsPerGame: 2,
    timeoutSeconds: 60,
    ...over,
  };
}

/** L-10 defaults. */
export const DOUBLES = rules();
export const SINGLES = rules({ scoring: 'rally', target: 15, bestOf: 1, format: 'singles' });

type WithoutBase<T> = T extends unknown ? Omit<T, 'clientId' | 'seq' | 'at'> : never;
/** An event without its id, sequence number and time: `script` adds them. */
export type EventBody = WithoutBase<MatchEvent>;

/**
 * A log from rally strings (as `log`) and event bodies, in order:
 * `script('000', penalty(1, 'technical_foul'), '11')`. Events are 36 seconds
 * apart from 11:00 AM IST on 30 Sep 2026, as `log`.
 */
export function script(...parts: readonly (string | EventBody)[]): MatchEvent[] {
  const bodies = parts.flatMap((part) =>
    typeof part === 'string' ? log(part).map(({ clientId: _c, seq: _s, at: _a, ...body }) => body as EventBody) : [part],
  );
  const start = Date.UTC(2026, 8, 30, 5, 30, 0);
  return bodies.map(
    (body, i) => ({ ...body, clientId: `e${i}`, seq: i, at: new Date(start + i * 36_000).toISOString() }) as MatchEvent,
  );
}

type Side = 0 | 1;
type Player = 0 | 1;

export const setup = (over: Partial<Extract<EventBody, { type: 'setup' }>> = {}): EventBody => ({
  type: 'setup',
  tossWinner: 0,
  choice: 'serve',
  firstServer: 0,
  ends: 0,
  startingServers: [0, 0],
  ...over,
});
export const gameSetup = (a: Player, b: Player): EventBody => ({ type: 'game_setup', startingServers: [a, b] });
export const endChange = (): EventBody => ({ type: 'end_change' });
export const timeout = (
  side: Side,
  kind: Extract<EventBody, { type: 'timeout' }>['kind'] = 'standard',
  player?: Player,
): EventBody => ({ type: 'timeout', side, kind, ...(player === undefined ? {} : { player }) });
export const penalty = (
  side: Side,
  level: Extract<EventBody, { type: 'penalty' }>['level'],
  reason = 'Unsportsmanlike conduct',
  player?: Player,
): EventBody => ({ type: 'penalty', side, level, reason, ...(player === undefined ? {} : { player }) });
export const retire = (
  side: Side,
  over: Partial<Extract<EventBody, { type: 'retirement' }>> = {},
): EventBody => ({ type: 'retirement', side, reason: 'Injury', ...over });
export const gameForfeit = (
  side: Side,
  cause: Extract<EventBody, { type: 'game_forfeit' }>['cause'] = 'late_arrival',
  reason = 'Not at court 10 minutes after the call',
): EventBody => ({ type: 'game_forfeit', side, cause, reason });
export const matchForfeit = (
  side: Side,
  cause: Extract<EventBody, { type: 'match_forfeit' }>['cause'] = 'late_arrival',
  reason = 'Not at court 15 minutes after the call',
): EventBody => ({ type: 'match_forfeit', side, cause, reason });
