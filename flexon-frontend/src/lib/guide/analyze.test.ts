import { analyzeFormat, planRules } from './analyze';

describe('IV-AI offline: reading a format', () => {
  it('badminton doubles with groups and a knockout, capped at 30', () => {
    const p = analyzeFormat("BWF-style badminton open. Men's doubles and mixed doubles. 4 groups, top 2 from each group to the quarter-finals. Best of 3 games to 21 points, capped at 30. 6 courts at Netaji Indoor Stadium, 12 Jan. Entry ₹1,200 per pair.");
    expect(p).toMatchObject({ sport: 'badminton', type: 'doubles', categories: ['md', 'xd'], stage: 'groups', groupCount: 4, qualifiers: 2, bestOf: 3, target: 21, golden: 29, courts: 6, feeRupees: 1200 });
    expect(p.missing).toEqual([]);
    expect(planRules(p)).toMatchObject({ target: 21, bestOf: 3, scoring: 'rally', golden: 29 });
  });

  it('padel Americano with a golden point at deuce, and a timed round the builder cannot do', () => {
    const p = analyzeFormat('Padel Americano for 16 players, new partner every round. Golden point at deuce. Timed matches: 20 minutes per round, whoever leads when the bell rings wins.');
    expect(p).toMatchObject({ sport: 'padel', type: 'doubles', formatId: 'americano', deuce: 'golden' });
    expect(p.gaps).toContain('timed_matches');
    expect(p.gaps).not.toContain('multi_sport');
  });

  it('tennis with a match tie-break in place of the third set', () => {
    const p = analyzeFormat('Tennis singles knockout. Best of 3 sets with tie-break at 6-6; a match tie-break to 10 replaces the third set. No-ad scoring.');
    expect(p).toMatchObject({ sport: 'tennis', type: 'singles', stage: 'ko', bestOf: 3, golden: 6, decidingTarget: 10, deuce: 'golden' });
    expect(planRules(p)).toMatchObject({ target: 6, decidingTarget: 10 });
  });

  it('a table tennis team league; table tennis is not tennis', () => {
    const p = analyzeFormat('Table tennis team league like the Swaythling Cup: 8 teams, each tie has 5 singles matches, best of 5 games to 11.');
    expect(p).toMatchObject({ sport: 'table_tennis', type: 'league', teamCount: 8, bestOf: 5, target: 11 });
    expect(p.gaps).not.toContain('multi_sport');
    expect(analyzeFormat('Table tennis open on 8 tables').courts).toBe(8);
  });

  it('flags what the builder does not offer', () => {
    const p = analyzeFormat('Squash and badminton festival, 80 teams with a player auction, best of 7, live stream on YouTube, prize money ₹50,000, payment online by UPI.');
    expect(p.gaps).toEqual(expect.arrayContaining(['multi_sport', 'teams_over_64', 'auction', 'online_payment']));
    // Streams, prize tables and best of 7 are settings now.
    expect(p.gaps).toHaveLength(4);
  });

  it('padel singles is flagged; a pickleball league reads its ties', () => {
    expect(analyzeFormat('Padel singles open').gaps).toContain('pairs_only');
    const p = analyzeFormat("Pickleball team league, 12 teams. Each tie: men's doubles, women's doubles and mixed doubles, games to 15, side-out scoring.");
    expect(p).toMatchObject({ sport: 'pickleball', type: 'league', teamCount: 12, target: 15, scoring: 'sideout', ties: ["men's doubles", "women's doubles", 'mixed doubles'] });
  });

  it('a question with no format in it finds nothing', () => {
    const p = analyzeFormat('How do I add a cover photo?');
    expect([p.sport, p.type, p.stage, p.formatId]).toEqual([null, null, null, null]);
  });
});
