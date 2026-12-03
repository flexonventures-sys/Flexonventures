import type { MatchEvent, MatchState, ScoringRules } from '@/contract/rules';

import { deepFreeze, gen, randomLog, randomRules } from '../testing/generate';

import { applyEvent, gamesNeeded, initialState, replay, scoreCall, undo } from './index';

/** 300 seeded cases: rules, who serves first and a log long enough to finish most matches. */
const cases = Array.from({ length: 300 }, (_, seed) => {
  const g = gen(seed + 1);
  const rules = randomRules(g);
  const opts = { firstServer: g.pick([0, 1] as const) };
  const events = randomLog(g, g.int(0, 260), seed % 3 === 0 ? 0.08 : 0);
  return { seed, rules, opts, events };
});

const forAll = (check: (c: (typeof cases)[number]) => void) => cases.forEach(check);

describe('replay properties', () => {
  it('is a pure fold: the state after k events is the replay of the first k events', () => {
    forAll(({ rules, opts, events }) => {
      const { states, initial } = replay(events, rules, opts);
      expect(states).toHaveLength(events.length);
      const cuts = [0, 1, Math.floor(events.length / 2), events.length];
      cuts.filter((k) => k <= events.length).forEach((k) => {
        const expected = k === 0 ? initial : states[k - 1];
        expect(replay(events.slice(0, k), rules, opts).final).toEqual(expected);
      });
    });
  });

  it('is the same as applying the events one by one', () => {
    forAll(({ rules, opts, events }) => {
      const folded = events.reduce(
        (state, event) => applyEvent(state, event, rules, opts),
        initialState(rules, opts),
      );
      expect(replay(events, rules, opts).final).toEqual(folded);
    });
  });

  it('is deterministic and never changes its inputs', () => {
    forAll(({ rules, opts, events }) => {
      const frozenEvents = deepFreeze(events.map((e) => ({ ...e })));
      const frozenRules = deepFreeze({ ...rules });
      const first = replay(frozenEvents, frozenRules, opts);
      deepFreeze(first);
      expect(replay(frozenEvents, frozenRules, opts)).toEqual(first);
    });
  });

  it('undo of n rallies equals the replay of n-1 rallies', () => {
    forAll(({ rules, opts, events }) => {
      const rallies = events.filter((e) => e.type === 'rally');
      const { states, initial } = replay(rallies, rules, opts);
      for (let n = 1; n <= rallies.length; n += 7) {
        const expected = n === 1 ? initial : states[n - 2];
        expect(replay(undo(rallies.slice(0, n)), rules, opts).final).toEqual(expected);
      }
    });
  });

  it('a finished match ignores every later event', () => {
    let finished = 0;
    forAll(({ rules, opts, events }) => {
      const { states } = replay(events, rules, opts);
      const end = states.findIndex((s) => s.matchOver);
      if (end === -1) return;
      finished += 1;
      const atEnd = states[end] as MatchState;
      const ignored = { ...atEnd, gameOver: false, gameEnded: null, note: 'ignored' };
      expect(states.slice(end + 1)).toEqual(states.slice(end + 1).map(() => ignored));
    });
    expect(finished).toBeGreaterThan(50);
  });

  it('scores never go past what the rules allow', () => {
    const legalGame = (game: readonly [number, number], rules: ScoringRules) => {
      const high = Math.max(game[0], game[1]);
      const lead = Math.abs(game[0] - game[1]);
      // Won at the target by 2 or more, or past the target by exactly 2.
      return high === rules.target ? lead >= rules.winBy : high > rules.target && lead === rules.winBy;
    };
    forAll(({ seed, rules, opts, events }) => {
      const need = gamesNeeded(rules);
      const broken: string[] = [];
      replay(events, rules, opts).states.forEach((s, i) => {
        const most = Math.max(s.gamesWon[0], s.gamesWon[1]);
        const high = Math.max(s.points[0], s.points[1]);
        const lead = Math.abs(s.points[0] - s.points[1]);
        if (!s.games.every((game) => legalGame(game, rules))) broken.push(`${i}: illegal game`);
        if (s.games.length !== s.gamesWon[0] + s.gamesWon[1]) broken.push(`${i}: games count`);
        if (most > need) broken.push(`${i}: too many games won`);
        if (s.matchOver !== (most === need)) broken.push(`${i}: match over flag`);
        if (s.winner !== (s.matchOver ? (s.gamesWon[0] === need ? 0 : 1) : null)) broken.push(`${i}: winner`);
        // A live game is never already won.
        if (!s.matchOver && high >= rules.target && lead >= rules.winBy) broken.push(`${i}: unfinished win`);
      });
      expect({ seed, broken }).toEqual({ seed, broken: [] });
    });
  });

  it('scores only go up: a rally adds at most one point and never takes one away', () => {
    forAll(({ seed, rules, opts, events }) => {
      const { initial, states } = replay(events, rules, opts);
      const broken: string[] = [];
      let before = initial;
      states.forEach((after, i) => {
        const event = events[i] as MatchEvent;
        const counts = event.type === 'rally' && !before.matchOver ? 1 : 0;
        if (after.gamesWon[0] < before.gamesWon[0] || after.gamesWon[1] < before.gamesWon[1]) {
          broken.push(`${i}: games won went down`);
        }
        if (after.counted - before.counted !== counts) broken.push(`${i}: counted`);
        if (!after.gameOver) {
          const gainedA = after.points[0] - before.points[0];
          const gainedB = after.points[1] - before.points[1];
          if (gainedA < 0 || gainedB < 0) broken.push(`${i}: points went down`);
          if (gainedA + gainedB > 1) broken.push(`${i}: more than one point`);
          if (event.type === 'timeout' && gainedA + gainedB !== 0) broken.push(`${i}: timeout scored`);
        }
        before = after;
      });
      expect({ seed, broken }).toEqual({ seed, broken: [] });
    });
  });

  it('under side-out scoring only the serving side scores', () => {
    forAll(({ rules, opts, events }) => {
      if (rules.scoring !== 'sideout') return;
      const { initial, states } = replay(events, rules, opts);
      let before = initial;
      const broken = states.filter((after) => {
        const receiver = before.server === 0 ? 1 : 0;
        const scored = !after.gameOver && after.points[receiver] !== before.points[receiver];
        before = after;
        return scored;
      });
      expect(broken).toEqual([]);
    });
  });

  it('the stored call always matches scoreCall, and server numbers stay 1 unless side-out doubles', () => {
    forAll(({ rules, opts, events }) => {
      const numbered = rules.scoring === 'sideout' && rules.format === 'doubles';
      const broken = replay(events, rules, opts).states.filter(
        (s) => s.call !== scoreCall(s, rules) || (!numbered && s.serverNumber !== 1),
      );
      expect(broken).toEqual([]);
    });
  });

  it('never allows more timeouts in a game than the rules give each side', () => {
    forAll(({ rules, opts, events }) => {
      const { final } = replay(events, rules, opts);
      const used = new Map<string, number>();
      final.timeouts.forEach((t) => used.set(`${t.game}:${t.side}`, (used.get(`${t.game}:${t.side}`) ?? 0) + 1));
      expect([...used.values()].every((n) => n <= rules.timeoutsPerGame)).toBe(true);
    });
  });
});
