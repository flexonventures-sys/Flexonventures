import { leaguePlayoffPlan, playoffZones, resolvePlayoffs } from './index';

const outline = (plan: ReturnType<typeof leaguePlayoffPlan>) =>
  plan.map((s) => `${s.key}:${s.sources.map((x) => (x.type === 'rank' ? `${x.group === null ? '' : 'ABCD'[x.group]}${x.rank}` : x.type === 'qualifier' ? `${x.cup[0]}${x.rank}` : x.type === 'second' ? `${x.cup[0]}${'ABCD'[x.group]}${x.rank}` : `${x.type === 'winner' ? 'W' : 'L'}(${x.key})`)).join('v')}`);

describe('leaguePlayoffPlan', () => {
  it('seeded four: 1 v 4, 2 v 3, final', () => {
    expect(outline(leaguePlayoffPlan('seeded', { teams: 4, groupCount: 1 }))).toEqual(['SF1:1v4', 'SF2:2v3', 'F:W(SF1)vW(SF2)']);
  });
  it('seeded six: the top two seeds wait in the semi-finals', () => {
    const plan = leaguePlayoffPlan('seeded', { teams: 6, groupCount: 1 });
    expect(outline(plan)).toEqual(['QF1:4v5', 'QF2:3v6', 'SF1:1vW(QF1)', 'SF2:2vW(QF2)', 'F:W(SF1)vW(SF2)']);
  });
  it('group quarter-finals: A1 v B2, B1 v A2, C1 v D2, D1 v C2, then the winners in order', () => {
    const plan = leaguePlayoffPlan('cross_groups', { teams: 8, groupCount: 4 });
    expect(outline(plan)).toEqual(['QF1:A1vB2', 'QF2:B1vA2', 'QF3:C1vD2', 'QF4:D1vC2', 'SF1:W(QF1)vW(QF2)', 'SF2:W(QF3)vW(QF4)', 'F:W(SF1)vW(SF2)']);
    expect(plan.map((s) => s.stage)).toEqual(['quarter_final', 'quarter_final', 'quarter_final', 'quarter_final', 'semi_final', 'semi_final', 'final']);
  });
  it('page playoffs', () => {
    expect(outline(leaguePlayoffPlan('page', { teams: 4, groupCount: 1 }))).toEqual(['Q1:1v2', 'E1:3v4', 'Q2:L(Q1)vW(E1)', 'F:W(Q1)vW(Q2)']);
  });
  it('Gold Cup for 1 to 6 and Silver Cup for 7 to 10', () => {
    const plan = leaguePlayoffPlan('gold_silver', { teams: 12, groupCount: 4 });
    expect(outline(plan)).toEqual([
      'gold-Q1:1v2',
      'gold-E1:3v5',
      'gold-E2:4v6',
      'silver-SF1:7v10',
      'silver-SF2:8v9',
      'gold-E3:W(gold-E1)vW(gold-E2)',
      'silver-F:W(silver-SF1)vW(silver-SF2)',
      'gold-Q2:L(gold-Q1)vW(gold-E3)',
      'gold-F:W(gold-Q1)vW(gold-Q2)',
    ]);
    expect(playoffZones('gold_silver', 12)).toEqual([{ cup: 'gold', from: 1, to: 6 }, { cup: 'silver', from: 7, to: 10 }]);
  });
});

describe('resolvePlayoffs', () => {
  it('fills places from the tables and later ties from results', () => {
    const plan = leaguePlayoffPlan('page', { teams: 4, groupCount: 1 });
    const tables = { league: ['t1', 't2', 't3', 't4', 't5'], groups: [] };
    const before = resolvePlayoffs(plan, tables, new Map());
    expect(before.get('Q1')).toEqual(['t1', 't2']);
    expect(before.get('Q2')).toEqual([null, null]);
    const after = resolvePlayoffs(plan, tables, new Map([['Q1', { winner: 't2', loser: 't1' }], ['E1', { winner: 't3', loser: 't4' }]]));
    expect(after.get('Q2')).toEqual(['t1', 't3']);
    expect(after.get('F')).toEqual(['t2', null]);
  });
});
