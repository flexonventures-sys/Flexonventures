import type { MatchEvent, MatchState, ScoringRules } from '@/contract/rules';

import { deepFreeze, gen, randomRichLog, randomRules } from '../testing/generate';

import { applyEvent, describeUndoTo, gamesNeeded, initialState, replay, undo, undoTo } from './index';

/** 300 seeded cases with every kind of event in the log. */
const cases = Array.from({ length: 300 }, (_, seed) => {
  const g = gen(seed + 1001);
  const rules: ScoringRules = { ...randomRules(g), ...(seed % 5 === 0 ? { goldenPointAt: 10, target: 11 } : {}) };
  const opts = { firstServer: g.pick([0, 1] as const) };
  const events = randomRichLog(g, g.int(0, 300));
  return { seed, rules, opts, events };
});
const forAll = (check: (c: (typeof cases)[number]) => void) => cases.forEach(check);

describe('replay properties with every kind of event', () => {
  it('is a pure fold and the same as applying the events one by one', () => {
    forAll(({ rules, opts, events }) => {
      const { states, initial, final } = replay(events, rules, opts);
      const k = Math.floor(events.length / 2);
      expect(replay(events.slice(0, k), rules, opts).final).toEqual(k === 0 ? initial : states[k - 1]);
      expect(events.reduce((s, e) => applyEvent(s, e, rules, opts), initialState(rules, opts))).toEqual(final);
    });
  });

  it('is deterministic and never changes its inputs', () => {
    forAll(({ rules, opts, events }) => {
      const frozen = deepFreeze(events.map((e) => ({ ...e })));
      const first = deepFreeze(replay(frozen, deepFreeze({ ...rules }), opts));
      expect(replay(frozen, rules, opts)).toEqual(first);
    });
  });

  it('a finished match ignores every later event, whatever its kind', () => {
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
    expect(finished).toBeGreaterThan(100);
  });

  it('games, winner and match end stay consistent; every game ends on a score the rules allow', () => {
    forAll(({ seed, rules, opts, events }) => {
      const need = gamesNeeded(rules);
      const legal = ([a, b]: readonly [number, number]) => {
        const [high, low] = a > b ? [a, b] : [b, a];
        if (rules.goldenPointAt !== undefined && low >= rules.goldenPointAt) return high === low + 1;
        return high === rules.target ? high - low >= rules.winBy : high > rules.target && high - low === rules.winBy;
      };
      const broken: string[] = [];
      replay(events, rules, opts).states.forEach((s, i) => {
        const most = Math.max(...s.gamesWon);
        if (!s.games.every(legal)) broken.push(`${i}: illegal game ${JSON.stringify(s.games)}`);
        if (s.games.length !== s.gamesWon[0] + s.gamesWon[1]) broken.push(`${i}: games count`);
        if (s.matchOver !== (most === need)) broken.push(`${i}: match over flag`);
        if ((s.outcome !== null) !== s.matchOver) broken.push(`${i}: outcome`);
      });
      expect({ seed, broken }).toEqual({ seed, broken: [] });
    });
  });

  it('scores only go down through a technical foul (22.E.1), a match forfeit (22.K) or a retirement (23.A.4)', () => {
    forAll(({ seed, rules, opts, events }) => {
      const { initial, states } = replay(events, rules, opts);
      const broken: string[] = [];
      let before = initial;
      states.forEach((after, i) => {
        const rewrites = after.note === 'match_forfeit' || after.note === 'retired';
        if (!rewrites && (after.gamesWon[0] < before.gamesWon[0] || after.gamesWon[1] < before.gamesWon[1])) {
          broken.push(`${i}: games won went down`);
        }
        if (!after.gameOver && !rewrites && after.note !== 'technical_foul') {
          if (after.points[0] < before.points[0] || after.points[1] < before.points[1]) broken.push(`${i}: points down`);
        }
        before = after;
      });
      expect({ seed, broken }).toEqual({ seed, broken: [] });
    });
  });

  it('warnings and fouls never change the server (22.C.2, 22.E.2)', () => {
    forAll(({ rules, opts, events }) => {
      const { initial, states } = replay(events, rules, opts);
      let before = initial;
      const broken = states.filter((after, i) => {
        const event = events[i] as MatchEvent;
        const changed =
          event.type === 'penalty' &&
          !after.gameOver &&
          !after.matchOver &&
          (after.server !== before.server || after.servingPlayer !== before.servingPlayer || after.serverNumber !== before.serverNumber);
        before = after;
        return changed;
      });
      expect(broken).toEqual([]);
    });
  });

  it('the server serves from where they stand and the receiver is diagonally opposite', () => {
    forAll(({ rules, opts, events }) => {
      const broken = replay(events, rules, opts).states.filter((s) => {
        if (s.matchOver) return false;
        const receiving = s.server === 0 ? 1 : 0;
        return (
          s.courtSides[s.server][s.servingPlayer] !== s.serviceCourt ||
          s.courtSides[receiving][s.receivingPlayer] !== s.serviceCourt
        );
      });
      expect(broken).toEqual([]);
    });
  });

  it('never allows more standard time-outs a game than the rules give, nor two medical ones for one player', () => {
    forAll(({ rules, opts, events }) => {
      const { final } = replay(events, rules, opts);
      const used = new Map<string, number>();
      for (const t of final.timeouts) {
        const key = t.kind === 'standard' ? `s${t.game}:${t.side}` : t.kind === 'medical' ? `m${t.side}:${t.player}` : null;
        if (key) used.set(key, (used.get(key) ?? 0) + 1);
      }
      for (const [key, n] of used) expect(n).toBeLessThanOrEqual(key.startsWith('m') ? 1 : rules.timeoutsPerGame);
    });
  });

  it('undo to a rally keeps every other event, and names exactly the rallies it removes', () => {
    forAll(({ rules, opts, events }) => {
      const index = events.findIndex((e, i) => i >= Math.floor(events.length / 3) && e.type === 'rally');
      if (index === -1) return;
      const kept = undoTo(events, index);
      const removed = events.length - kept.length;
      expect(kept.filter((e) => e.type !== 'rally')).toEqual(events.filter((e) => e.type !== 'rally'));
      expect(describeUndoTo(events, index, rules, opts).rallies).toBe(removed);
    });
  });

  it('undo to any other event removes that event and every rally after it, nothing else', () => {
    forAll(({ events }) => {
      const index = events.findIndex((e, i) => i >= Math.floor(events.length / 3) && e.type !== 'rally');
      if (index === -1) return;
      const keep = events.filter((e, i) => i < index || (i > index && e.type !== 'rally'));
      expect(undoTo(events, index)).toEqual(keep);
    });
  });

  it('undo to the last event is undo, whatever its kind', () => {
    forAll(({ events }) => {
      if (events.length === 0) return;
      expect(undoTo(events, events.length - 1)).toEqual(undo(events));
    });
  });

  it('undo of the last event of any kind equals the replay of the log without it', () => {
    forAll(({ rules, opts, events }) => {
      const { initial, states } = replay(events, rules, opts);
      const expected = events.length < 2 ? initial : states[events.length - 2];
      expect(replay(undo(events), rules, opts).final).toEqual(expected);
    });
  });
});
