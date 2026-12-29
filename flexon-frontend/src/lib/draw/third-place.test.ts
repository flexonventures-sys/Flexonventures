import type { Bracket, BracketMatch, BracketSlot } from '@/contract/rules';

import { advance, groupKnockout, seededKnockout, setSlot } from './index';

const source = (slot: BracketSlot): string => {
  const s = slot.source;
  if (s.type === 'seed') return `S${s.seed}`;
  if (s.type === 'group') return `G${s.group}.${s.position}`;
  if (s.type === 'best') return `B${s.position}.${s.rank}`;
  return `${s.type === 'winner' ? 'W' : 'L'}(${s.matchId})${slot.bye ? ' bye' : ''}`;
};
const to = (ref: BracketMatch['winnerTo']) => (ref ? `${ref.matchId}.${ref.side}` : '-');
const consolationShape = (bracket: Bracket) =>
  (bracket.consolation ?? []).flat().map((m) => `${m.id}: ${source(m.slots[0])} v ${source(m.slots[1])} > ${to(m.winnerTo)}`);
const consolationWho = (bracket: Bracket) =>
  (bracket.consolation ?? []).flat().map((m) => {
    const name = (slot: BracketSlot) => slot.entryId ?? (slot.bye ? 'bye' : '?');
    const won = m.winner === null ? '' : ` [${m.slots[m.winner].entryId}]`;
    return `${m.id}: ${name(m.slots[0])} v ${name(m.slots[1])}${won}`;
  });
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const playRound = (bracket: Bracket, round: number, winner: 0 | 1 = 0) =>
  (bracket.rounds[round - 1] ?? []).reduce((b, m) => (m.winner === null ? advance(b, m.id, winner) : b), bracket);

describe('third place: none, a match, or a consolation bracket (15.B.2, 15.B.3)', () => {
  it('none and false give no third-place match and no consolation', () => {
    expect(seededKnockout(ids(8), { thirdPlace: 'none' })).toEqual(seededKnockout(ids(8)));
    expect(seededKnockout(ids(8)).consolation).toBeUndefined();
  });

  it('"match" is the third-place match between the losing semi-finalists, as true was', () => {
    expect(seededKnockout(ids(8), { thirdPlace: 'match' })).toEqual(seededKnockout(ids(8), { thirdPlace: true }));
    expect(groupKnockout(2, 2, { thirdPlace: 'match' }).thirdPlace?.id).toBe('third');
  });

  it('a consolation bracket of 8: first-round losers meet, the semi-final losers join, the last two play for third', () => {
    const bracket = seededKnockout(ids(8), { thirdPlace: 'consolation' });
    expect(bracket.thirdPlace).toBeNull();
    expect(consolationShape(bracket)).toEqual([
      'c1m1: L(r1m1) v L(r1m2) > c2m1.0',
      'c1m2: L(r1m3) v L(r1m4) > c2m2.0',
      'c2m1: W(c1m1) v L(r2m2) > c3m1.0',
      'c2m2: W(c1m2) v L(r2m1) > c3m1.1',
      'c3m1: W(c2m1) v W(c2m2) > -',
    ]);
    expect(bracket.rounds.flat().map((m) => to(m.loserTo))).toEqual(['c1m1.0', 'c1m1.1', 'c1m2.0', 'c1m2.1', 'c2m2.1', 'c2m1.1', '-']);
  });

  it('a consolation bracket of 16 alternates feed-in and reduction rounds', () => {
    const rounds = seededKnockout(ids(16), { thirdPlace: 'consolation' }).consolation ?? [];
    expect(rounds.map((r) => r.length)).toEqual([4, 4, 2, 2, 1]);
  });

  it('with 4 entries the consolation is one match between the semi-final losers', () => {
    expect(consolationShape(seededKnockout(ids(4), { thirdPlace: 'consolation' }))).toEqual(['c1m1: L(r1m1) v L(r1m2) > -']);
  });

  it('a final alone, or no knockout at all, has no consolation', () => {
    expect(seededKnockout(ids(2), { thirdPlace: 'consolation' }).consolation).toEqual([]);
    expect(groupKnockout(1, 1, { thirdPlace: 'consolation' })).toEqual({ rounds: [], thirdPlace: null, consolation: [] });
  });

  it('losers move into the consolation as matches are played', () => {
    let bracket = playRound(seededKnockout(ids(8), { thirdPlace: 'consolation' }), 1);
    expect(consolationWho(bracket).slice(0, 2)).toEqual(['c1m1: p8 v p5', 'c1m2: p7 v p6']);
    bracket = playRound(bracket, 2);
    bracket = advance(advance(bracket, 'c1m1', 1), 'c1m2', 0);
    expect(consolationWho(bracket).slice(2, 4)).toEqual(['c2m1: p5 v p3', 'c2m2: p7 v p4']);
  });

  it('a bye in the first round sends the other loser of the pair straight on (6 entries)', () => {
    let bracket = seededKnockout(ids(6), { thirdPlace: 'consolation' });
    expect(consolationShape(bracket).slice(0, 2)).toEqual([
      'c1m1: L(r1m1) bye v L(r1m2) > c2m1.0',
      'c1m2: L(r1m3) bye v L(r1m4) > c2m2.0',
    ]);
    bracket = advance(bracket, 'r1m2', 0);
    expect(consolationWho(bracket)[0]).toBe('c1m1: bye v p5 [p5]');
    expect(consolationWho(bracket)[2]).toBe('c2m1: p5 v ?');
  });

  it('two byes make a match nobody plays, and its place downstream is a bye too (5 entries)', () => {
    let bracket = seededKnockout(ids(5), { thirdPlace: 'consolation' });
    expect(consolationShape(bracket)[1]).toBe('c1m2: L(r1m3) bye v L(r1m4) bye > c2m2.0');
    expect(consolationShape(bracket)[3]).toBe('c2m2: W(c1m2) bye v L(r2m1) > c3m1.1');
    bracket = advance(playRound(bracket, 1), 'r2m1', 0);
    expect(consolationWho(bracket)[3]).toBe('c2m2: bye v p4 [p4]');
    expect(consolationWho(bracket)[4]).toBe('c3m1: ? v p4');
  });

  it('a changed result replaces the loser in the consolation and clears what followed', () => {
    let bracket = advance(seededKnockout(ids(8), { thirdPlace: 'consolation' }), 'r1m2', 0);
    bracket = advance(advance(bracket, 'r1m1', 0), 'c1m1', 0);
    expect(consolationWho(bracket)[0]).toBe('c1m1: p8 v p5 [p8]');
    bracket = advance(bracket, 'r1m2', 1);
    expect(consolationWho(bracket)[0]).toBe('c1m1: p8 v p4');
    expect(consolationWho(setSlot(bracket, 'c1m1', 1, null))[0]).toBe('c1m1: p8 v ?');
  });
});
