/**
 * Production: two complex team leagues built and played end to end through the API, as the organiser console
 * and the owner view drive it.
 *
 * - "Dink" style: 12 teams of 10 (3 men, 3 women, 2 veterans at least), a spun draw into 4 groups of 3, one
 *   combined table (win 2, 5-0 sweep +1; league points, matches won, point difference, fewer points against),
 *   then a Gold Cup for places 1 to 6 (Q1, E1, E2, E3, Q2, Final) and a Silver Cup for 7 to 10. Five doubles a
 *   tie (open, men's, veteran, women's, mixed), ten different players, lineups final once submitted, knockout
 *   ties over at three matches, finals with no golden point.
 * - "Monsoon" style: 16 auction teams of 9 (1 A, 4 B, 4 C), 4 groups of 4 drawn at random and played in blocks
 *   (A and B first), a table for each group, group quarter-finals A1 v B2 ..., per-match points (win 3, close
 *   loss 1, sweep +2), a trump match (±2), a mixed pair against a men's pair starting 3 up, semi-finals and
 *   final to 15.
 */
import type { z } from 'zod';

import type { TieViewSchema } from '../../../contract';

import { type TestMock, createTestMock, draft, must, refusal } from './harness';

// Whole leagues are played here: the cleanup hooks after them get the same room as the tests.
jest.setTimeout(300_000);

type TieView = z.infer<typeof TieViewSchema>;
type Picks = Record<string, string[]>;

const pad = (n: number, width = 3) => String(n).padStart(width, '0');

/** Plays one match of a tie: `winner` scores to the end, the loser scores `loserPoints` first. */
async function play(mock: TestMock, matchId: string, court: number, winner: 0 | 1, loserPoints: number) {
  const { api, controls } = mock;
  const started = await api.matches.start({ matchId, firstServer: 0, court });
  if (!started.ok) {
    const m = await must(api.matches.get({ matchId }));
    throw new Error(`${started.error.message} ${JSON.stringify(m.sides)} tieMatch ${m.tieMatchId} at ${await controls.clock.now()} sched ${m.scheduledAt}`);
  }
  let state = await must(api.scoring.claim({ matchId, deviceId: 'desk' }));
  let seq = (state.lastSeq ?? -1) + 1;
  const at = await controls.clock.now();
  const rally = (side: 0 | 1) => ({ type: 'rally' as const, winner: side, clientId: `desk:${matchId}:${seq}`, seq: seq++, at });
  const loser: 0 | 1 = winner === 0 ? 1 : 0;
  state = await must(api.scoring.submit({ matchId, deviceId: 'desk', events: Array.from({ length: loserPoints }, () => rally(loser)) }));
  for (let guard = 0; !state.score.matchOver; guard++) {
    if (guard > 60) throw new Error(`Match ${matchId} does not end: ${JSON.stringify(state.score.points)} games ${JSON.stringify(state.score.gamesWon)}`);
    state = await must(api.scoring.submit({ matchId, deviceId: 'desk', events: [rally(winner)] }));
  }
  await must(api.scoring.confirm({ matchId, deviceId: 'desk' }));
}

/** A team with an owner who logs in by mobile, and a squad that has confirmed its invites. */
async function makeTeam(mock: TestMock, tournamentId: string, name: string, ownerMobile: string, squad: { name: string; mobile: string; playsIn: 'mens' | 'womens'; tier?: 'A' | 'B' | 'C'; isVeteran?: boolean }[]) {
  const { api, controls } = mock;
  const team = await must(api.teams.create({ tournamentId, name, owner: { name: `${name} owner`, mobile: ownerMobile } }));
  for (const player of squad) {
    const view = await must(api.teams.addSquadPlayer({ teamId: team.id, name: player.name, mobile: player.mobile, playsIn: player.playsIn, photoUrl: null, ...(player.tier ? { tier: player.tier } : {}), ...(player.isVeteran ? { isVeteran: true } : {}) }));
    const added = view.squad.at(-1)?.playerId ?? '';
    const token = (await controls.links.squadInvite(team.id, added)) ?? '';
    await must(api.teams.confirmSquadInvite({ token }));
  }
  return must(api.teams.get({ teamId: team.id }));
}

/**
 * Ties that start together: every owner submits in the window first (the start locks every tie of the slot),
 * then the organiser plays each tie's matches as `scores` says. A team with a lineup already standing skips.
 */
async function playSlot(
  mock: TestMock,
  slot: readonly TieView[],
  owners: Map<string, string>,
  lineups: (teamId: string) => { picks: Picks; trumpMatchId?: string | null },
  scores: (tie: TieView) => { winner: 0 | 1; loserPoints: number }[],
) {
  const { api, controls } = mock;
  const startsAt = slot[0]?.startsAt ?? '';
  await controls.clock.set(new Date(Date.parse(startsAt) - 10 * 60_000).toISOString());
  for (const tie of slot) {
    for (const teamId of [tie.teamAId, tie.teamBId]) {
      if (!teamId) throw new Error(`Tie ${tie.id} has no team yet`);
      await mock.owner(owners.get(teamId));
      const standing = await must(api.teams.getLineup({ tieId: tie.id, teamId }));
      if (!standing) await must(api.teams.submitLineup({ tieId: tie.id, teamId, ...lineups(teamId) }));
    }
  }
  await controls.clock.set(startsAt);
  await mock.organiser();
  for (const tie of slot) {
    const plan = scores(tie);
    for (const [i, matchId] of tie.matchIds.entries()) {
      const now = (await must(api.teams.listTies({ tournamentId: tie.tournamentId, limit: 100 }))).items.find((t) => t.id === tie.id);
      if (!now?.matchIds.includes(matchId)) break; // the tie ended at a majority
      const score = plan[i] ?? { winner: 0, loserPoints: 3 };
      await play(mock, matchId, tie.court, score.winner, score.loserPoints);
    }
  }
}

/** Ties grouped by start time, earliest first. */
function slots(list: readonly TieView[]): TieView[][] {
  const map = new Map<string, TieView[]>();
  for (const tie of [...list].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.court - b.court)) map.set(tie.startsAt, [...(map.get(tie.startsAt) ?? []), tie]);
  return [...map.values()];
}

/** The playoffs slot by slot: every tie of the earliest slot left (its teams are known by then), until none is left. */
async function playPlayoffs(mock: TestMock, tournamentId: string, owners: Map<string, string>, lineups: (teamId: string) => { picks: Picks; trumpMatchId?: string | null }, scores: (tie: TieView) => { winner: 0 | 1; loserPoints: number }[]) {
  for (;;) {
    const left = (await ties(mock, tournamentId)).filter((t) => t.stage !== 'round_robin' && t.status === 'scheduled');
    const [slot] = slots(left);
    if (!slot) return;
    await playSlot(mock, slot, owners, lineups, scores);
  }
}

const ties = async (mock: TestMock, tournamentId: string) => (await must(mock.api.teams.listTies({ tournamentId, limit: 100 }))).items;

/** The demo seed has Kolkata matches live on courts 1 to 3; these leagues are weeks later on the same courts. */
async function freeCourts(mock: TestMock) {
  const snapshot = await mock.controls.snapshot.export();
  for (const match of snapshot.db.matches) if (match.status !== 'completed' && match.status !== 'scheduled') Object.assign(match, { status: 'scheduled', startedAt: null, calledAt: null });
  await mock.controls.snapshot.import(snapshot);
}

describe('complex team leagues, built and played through the API', () => {
  it('a league of 12 in four spun groups, one table, Gold and Silver cups', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await freeCourts(mock);
    await mock.organiser();
    const TIE_MATCHES = [
      { id: 'open', category: 'open' as const, players: 2 as const, name: 'Open doubles' },
      { id: 'md', category: 'mens' as const, players: 2 as const, name: "Men's doubles" },
      { id: 'vet', category: 'veteran' as const, players: 2 as const, name: 'Veteran doubles (50+)' },
      { id: 'wd', category: 'womens' as const, players: 2 as const, name: "Women's doubles" },
      { id: 'xd', category: 'mixed' as const, players: 2 as const, name: 'Mixed doubles' },
    ];
    const league = await must(
      api.tournaments.create(
        draft({
          clientId: 'wizard-dink-01',
          name: 'Dink League test',
          type: 'league',
          startsOn: '2026-11-07',
          endsOn: '2026-11-08',
          courtCount: 4,
          format: { stage: 'rr_playoffs', groupCount: 1, qualifiersPerGroup: 1, matchMinutes: 15, pointsPerWin: 2, firstMatchTime: '09:00', walkoverAfterMinutes: 10 },
          league: {
            teamCount: 12,
            squadMin: 10,
            squadMax: 12,
            tieMatches: TIE_MATCHES,
            lineupWindowMinutes: 15,
            playoffTeamCount: 0,
            groupCount: 4,
            tableMode: 'combined',
            playoffPlan: 'gold_silver',
            points: { basis: 'tie', tieWin: 2, tieDraw: 1, matchWin: 3, closeLoss: 0, closeMargin: 2, sweepBonus: 1, trump: 0 },
            tieBreaks: 'matches_points',
            onePlayerOneMatch: true,
            lineupFinal: true,
            stopAtMajority: true,
            finalRules: { target: 11, goldenPointAt: null },
            squadRules: { minMen: 3, minWomen: 3, minVeterans: 2, veteranAge: 50, tiers: null },
            playerFeePaise: 300_000,
          },
          categories: [{ name: 'Team league', discipline: 'team', eligibility: 'open', maxEntries: 12, feePaise: 3_000_000, feeUnit: 'team', rules: { scoring: 'rally', target: 11, bestOf: 1, format: 'doubles', goldenPointAt: 14 } }],
        }),
      ),
    );
    expect(league.league?.playoffPlan).toBe('gold_silver');

    // Twelve teams: four men, four women and two veterans (a man and a woman) each.
    const owners = new Map<string, string>();
    const teamIds: string[] = [];
    for (let t = 0; t < 12; t++) {
      const squad = [
        ...[1, 2, 3, 4].map((i) => ({ name: `D${t} Man ${i}`, mobile: `+91900${pad(t, 2)}${pad(i, 5)}`, playsIn: 'mens' as const })),
        ...[1, 2, 3, 4].map((i) => ({ name: `D${t} Woman ${i}`, mobile: `+91900${pad(t, 2)}${pad(10 + i, 5)}`, playsIn: 'womens' as const })),
        { name: `D${t} Vet M`, mobile: `+91900${pad(t, 2)}${pad(21, 5)}`, playsIn: 'mens' as const, isVeteran: true },
        { name: `D${t} Vet W`, mobile: `+91900${pad(t, 2)}${pad(22, 5)}`, playsIn: 'womens' as const, isVeteran: true },
      ];
      const ownerMobile = `+91910${pad(t, 2)}00000`;
      const team = await makeTeam(mock, league.id, `Dink ${pad(t, 2)}`, ownerMobile, squad);
      expect(team.squadIssues).toEqual([]);
      owners.set(team.id, ownerMobile);
      teamIds.push(team.id);
    }
    const squads = new Map<string, string[]>();
    for (const id of teamIds) squads.set(id, (await must(api.teams.get({ teamId: id }))).squad.map((m) => m.playerId));
    // m1..m4, w1..w4, vet man, vet woman: ten different players over five doubles.
    const lineupOf = (teamId: string) => {
      const [m1 = '', m2 = '', m3 = '', m4 = '', w1 = '', w2 = '', w3 = '', w4 = '', vm = '', vw = ''] = (squads.get(teamId) ?? []).map(String);
      return { picks: { open: [m3, w3], md: [m1, m2], vet: [vm, vw], wd: [w1, w2], xd: [m4, w4] } as Picks };
    };

    await must(api.tournaments.setEntriesClosed({ tournamentId: league.id, isClosed: true }));
    // The spin: Group A to D, three teams each (the console spins the wheel; the API takes the draw).
    const groups = [0, 1, 2, 3].map((g) => [teamIds[g], teamIds[g + 4], teamIds[g + 8]].map(String));
    expect((await refusal(api.teams.generateTies({ tournamentId: league.id, groups: groups.slice(0, 3) }))).code).toBe('validation');
    const made = await must(api.teams.generateTies({ tournamentId: league.id, groups }));
    expect(made).toHaveLength(12);
    expect(new Set(made.map((t) => t.group))).toEqual(new Set([0, 1, 2, 3]));
    for (const id of teamIds) expect(made.filter((t) => t.teamAId === id || t.teamBId === id)).toHaveLength(2);
    expect(made.every((t) => t.matchIds.length === 5)).toBe(true);
    await must(api.schedule.publish({ tournamentId: league.id }));

    // Lineup rules: one player in two matches is refused; a lineup is final once submitted.
    const first = [...made].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] as TieView;
    await mock.controls.clock.set(new Date(Date.parse(first.startsAt) - 10 * 60_000).toISOString());
    await mock.owner(owners.get(first.teamAId ?? ''));
    const good = lineupOf(first.teamAId ?? '');
    const twice = { ...good.picks, xd: [good.picks.md?.[0] ?? '', good.picks.xd?.[1] ?? ''] };
    expect(await refusal(api.teams.submitLineup({ tieId: first.id, teamId: first.teamAId ?? '', picks: twice }))).toMatchObject({ code: 'lineup_invalid', params: { reason: 'too_many_matches' } });
    await must(api.teams.submitLineup({ tieId: first.id, teamId: first.teamAId ?? '', ...good }));
    expect(await refusal(api.teams.submitLineup({ tieId: first.id, teamId: first.teamAId ?? '', ...good }))).toMatchObject({ code: 'lineup_invalid', params: { reason: 'final' } });
    await mock.organiser();

    // The stronger team (lower number) wins 3-2, or 5-0 when the gap is wide.
    const strength = (id: string | null) => teamIds.indexOf(id ?? '');
    const groupScores = (tie: TieView) => {
      const aStronger = strength(tie.teamAId) < strength(tie.teamBId);
      const win: 0 | 1 = aStronger ? 0 : 1;
      const lose: 0 | 1 = aStronger ? 1 : 0;
      const sweep = Math.abs(strength(tie.teamAId) - strength(tie.teamBId)) >= 8;
      return sweep ? Array(5).fill({ winner: win, loserPoints: 4 }) : [{ winner: win, loserPoints: 5 }, { winner: win, loserPoints: 7 }, { winner: win, loserPoints: 9 }, { winner: lose, loserPoints: 6 }, { winner: lose, loserPoints: 8 }];
    };
    for (const slot of slots(made)) await playSlot(mock, slot, owners, lineupOf, groupScores);
    expect((await ties(mock, league.id)).every((t) => t.status === 'completed')).toBe(true);

    // One combined table of all twelve, with the cups' places.
    const table = await must(api.teams.getTable({ tournamentId: league.id }));
    expect(table.rows).toHaveLength(12);
    expect(table.groups).toEqual([]);
    expect(table.zones).toEqual([{ cup: 'gold', from: 1, to: 6 }, { cup: 'silver', from: 7, to: 10 }]);
    expect(table.tieBreakOrder).toEqual(['matches_won', 'point_difference', 'fewer_points_against', 'manual']);
    expect(table.rows.filter((r) => r.qualifies)).toHaveLength(10);
    // Team 0 beat teams 4 (3-2) and 8 (5-0, +1): 2 + 3.
    const top = table.rows.find((r) => r.id === teamIds[0]);
    expect([top?.tablePoints, top?.matchesFor]).toEqual([5, 8]);

    // The cups: Gold Q1 1 v 2, E1 3 v 5, E2 4 v 6; Silver 7 v 10, 8 v 9; the later ties wait.
    const playoffs = await must(api.teams.generatePlayoffs({ tournamentId: league.id }));
    expect(playoffs.map((t) => t.bracketMatchId)).toEqual(['gold-Q1', 'gold-E1', 'gold-E2', 'silver-SF1', 'silver-SF2', 'gold-E3', 'silver-F', 'gold-Q2', 'gold-F']);
    const place = (n: number) => table.rows[n - 1]?.id;
    const byKey = (list: TieView[], key: string) => list.find((t) => t.bracketMatchId === key);
    expect([byKey(playoffs, 'gold-Q1')?.teamAId, byKey(playoffs, 'gold-Q1')?.teamBId]).toEqual([place(1), place(2)]);
    expect([byKey(playoffs, 'gold-E1')?.teamAId, byKey(playoffs, 'gold-E1')?.teamBId]).toEqual([place(3), place(5)]);
    expect([byKey(playoffs, 'silver-SF1')?.teamAId, byKey(playoffs, 'silver-SF1')?.teamBId]).toEqual([place(7), place(10)]);
    expect([byKey(playoffs, 'gold-Q2')?.teamAId, byKey(playoffs, 'gold-F')?.teamAId]).toEqual([null, null]);
    expect(byKey(playoffs, 'gold-F')?.cup).toBe('gold');
    // Finals play with no golden point.
    const finalMatch = await must(api.matches.get({ matchId: byKey(playoffs, 'gold-F')?.matchIds[0] ?? '' }));
    expect(finalMatch.rules.goldenPointAt).toBeUndefined();
    const q1Match = await must(api.matches.get({ matchId: byKey(playoffs, 'gold-Q1')?.matchIds[0] ?? '' }));
    expect(q1Match.rules.goldenPointAt).toBe(14);

    // Side A wins every knockout tie 3-0: each tie ends at the third match.
    const sweepA = () => Array(5).fill({ winner: 0 as const, loserPoints: 5 });
    await playPlayoffs(mock, league.id, owners, lineupOf, sweepA);
    for (const done of (await ties(mock, league.id)).filter((t) => t.stage !== 'round_robin')) {
      expect([done.bracketMatchId, done.status, done.matchIds.length, done.result?.matchesWon]).toEqual([done.bracketMatchId, 'completed', 3, [3, 0]]);
    }
    const after = await ties(mock, league.id);
    // Q2: the loser of Q1 against the winner of E3; the final: the winner of Q1 against the winner of Q2.
    expect(byKey(after, 'gold-Q2')?.teamAId).toBe(place(2));
    expect(byKey(after, 'gold-Q2')?.teamBId).toBe(place(3));
    expect([byKey(after, 'gold-F')?.teamAId, byKey(after, 'gold-F')?.teamBId]).toEqual([place(1), place(2)]);
    expect([byKey(after, 'silver-F')?.teamAId, byKey(after, 'silver-F')?.teamBId]).toEqual([place(7), place(8)]);
    // The champion is the Gold Cup's winner.
    const done = await must(api.tournaments.publishResults({ tournamentId: league.id }));
    expect(done.champions[0]?.teamId).toBe(place(1));
  }, 240_000);

  it('a league of 16 auction teams in four random groups, group quarter-finals, per-match points and trumps', async () => {
    const mock = createTestMock();
    const { api } = mock;
    await freeCourts(mock);
    await mock.organiser();
    const TIE_MATCHES = [
      { id: 'd1', category: 'open' as const, players: 2 as const, tiers: ['A' as const, 'B' as const], name: 'D1 (A/B)' },
      { id: 'd2', category: 'open' as const, players: 2 as const, tiers: ['B' as const, 'C' as const], name: 'D2 (B/C)' },
      { id: 'd3', category: 'open' as const, players: 2 as const, tiers: ['B' as const, 'C' as const], name: 'D3 (B/C)' },
      { id: 'd4', category: 'open' as const, players: 2 as const, tiers: ['C' as const, 'C' as const], name: 'D4 (C/C)' },
      { id: 's1', category: 'open' as const, players: 1 as const, tiers: ['B' as const], name: 'Singles (B)' },
    ];
    const league = await must(
      api.tournaments.create(
        draft({
          clientId: 'wizard-monsoon-01',
          name: 'Monsoon League test',
          type: 'league',
          startsOn: '2026-11-21',
          endsOn: '2026-11-22',
          courtCount: 4,
          format: { stage: 'rr_playoffs', groupCount: 1, qualifiersPerGroup: 1, matchMinutes: 15, pointsPerWin: 3, firstMatchTime: '09:00', walkoverAfterMinutes: 10 },
          league: {
            teamCount: 16,
            squadMin: 9,
            squadMax: 9,
            tieMatches: TIE_MATCHES,
            lineupWindowMinutes: 30,
            playoffTeamCount: 8,
            groupCount: 4,
            tableMode: 'per_group',
            playoffPlan: 'cross_groups',
            points: { basis: 'match', tieWin: 0, tieDraw: 0, matchWin: 3, closeLoss: 1, closeMargin: 2, sweepBonus: 2, trump: 2 },
            onePlayerOneMatch: true,
            mixedAdvantage: 3,
            semiFinalRules: { target: 15, goldenPointAt: null },
            finalRules: { target: 15, goldenPointAt: null },
            squadRules: { minMen: 0, minWomen: 0, minVeterans: 0, veteranAge: null, tiers: { A: 1, B: 4, C: 4 } },
            playerFeePaise: 250_000,
          },
          categories: [{ name: 'Team league', discipline: 'team', eligibility: 'open', maxEntries: 16, feePaise: 0, feeUnit: 'team', rules: { scoring: 'rally', target: 11, bestOf: 1, format: 'doubles' } }],
        }),
      ),
    );

    // Each squad: A (man), B1 (woman), B2-B4 (men), C1 (woman), C2-C4 (men).
    const owners = new Map<string, string>();
    const teamIds: string[] = [];
    for (let t = 0; t < 16; t++) {
      const squad = [
        { name: `M${t} A`, tier: 'A' as const, playsIn: 'mens' as const },
        { name: `M${t} B1`, tier: 'B' as const, playsIn: 'womens' as const },
        ...[2, 3, 4].map((i) => ({ name: `M${t} B${i}`, tier: 'B' as const, playsIn: 'mens' as const })),
        { name: `M${t} C1`, tier: 'C' as const, playsIn: 'womens' as const },
        ...[2, 3, 4].map((i) => ({ name: `M${t} C${i}`, tier: 'C' as const, playsIn: 'mens' as const })),
      ].map((p, i) => ({ ...p, mobile: `+91920${pad(t, 2)}${pad(i + 1, 5)}` }));
      const ownerMobile = `+91930${pad(t, 2)}00000`;
      const team = await makeTeam(mock, league.id, `Monsoon ${pad(t, 2)}`, ownerMobile, squad.slice(0, 8));
      // One short of the auction: the squad check says one C is missing.
      expect(team.squadIssues).toEqual([{ code: 'tier', tier: 'C', need: 4, have: 3 }]);
      const last = squad[8] as (typeof squad)[number];
      const full = await must(api.teams.addSquadPlayer({ teamId: team.id, name: last.name, mobile: last.mobile, playsIn: last.playsIn, photoUrl: null, tier: last.tier }));
      await must(api.teams.confirmSquadInvite({ token: (await mock.controls.links.squadInvite(team.id, full.squad.at(-1)?.playerId ?? '')) ?? '' }));
      expect((await must(api.teams.get({ teamId: team.id }))).squadIssues).toEqual([]);
      owners.set(team.id, ownerMobile);
      teamIds.push(team.id);
    }
    const squads = new Map<string, string[]>();
    for (const id of teamIds) squads.set(id, (await must(api.teams.get({ teamId: id }))).squad.map((m) => m.playerId));
    // A + B2 in D1 (men), B1 (woman) + C2 in D2: a mixed pair when the team is even-numbered, else B3 + C2 (men).
    const lineupOf = (teamId: string) => {
      const [a = '', b1 = '', b2 = '', b3 = '', b4 = '', c1 = '', c2 = '', c3 = '', c4 = ''] = (squads.get(teamId) ?? []).map(String);
      const mixed = teamIds.indexOf(teamId) % 2 === 0;
      const picks: Picks = mixed
        ? { d1: [a, b2], d2: [b1, c2], d3: [b3, c1], d4: [c3, c4], s1: [b4] }
        : { d1: [a, b2], d2: [b3, c2], d3: [b1, c1], d4: [c3, c4], s1: [b4] };
      return { picks: picks as Picks, trumpMatchId: 'd1' };
    };

    await must(api.tournaments.setEntriesClosed({ tournamentId: league.id, isClosed: true }));
    const made = await must(api.teams.generateTies({ tournamentId: league.id }));
    expect(made).toHaveLength(24);
    // Blocks: groups A and B play their three rounds first, then groups C and D.
    const firstBlockEnd = Math.max(...made.filter((t) => (t.group ?? 0) < 2).map((t) => Date.parse(t.startsAt)));
    const secondBlockStart = Math.min(...made.filter((t) => (t.group ?? 0) >= 2).map((t) => Date.parse(t.startsAt)));
    expect(secondBlockStart).toBeGreaterThan(firstBlockEnd);
    await must(api.schedule.publish({ tournamentId: league.id }));

    // A tier rule: the A player in the C/C match is refused.
    const first = [...made].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] as TieView;
    await mock.controls.clock.set(new Date(Date.parse(first.startsAt) - 10 * 60_000).toISOString());
    await mock.owner(owners.get(first.teamAId ?? ''));
    const ok = lineupOf(first.teamAId ?? '');
    const wrong: Picks = { ...ok.picks, d1: [ok.picks.d4?.[0] ?? '', ok.picks.d1?.[1] ?? ''], d4: [ok.picks.d1?.[0] ?? '', ok.picks.d4?.[1] ?? ''] };
    expect(await refusal(api.teams.submitLineup({ tieId: first.id, teamId: first.teamAId ?? '', picks: wrong }))).toMatchObject({ code: 'lineup_invalid', params: { reason: 'wrong_tier' } });
    expect(await refusal(api.teams.submitLineup({ tieId: first.id, teamId: first.teamAId ?? '', picks: ok.picks, trumpMatchId: 's1' }))).toMatchObject({ code: 'lineup_invalid', field: 'trumpMatchId' });
    await mock.organiser();

    // The stronger team wins D1, D2, D3 and the singles; loses D4 by 2 (a close loss). Both trump D1.
    const strength = (id: string | null) => teamIds.indexOf(id ?? '');
    const scores = (tie: TieView) => {
      const win: 0 | 1 = strength(tie.teamAId) < strength(tie.teamBId) ? 0 : 1;
      const lose: 0 | 1 = win === 0 ? 1 : 0;
      return [{ winner: win, loserPoints: 5 }, { winner: win, loserPoints: 5 }, { winner: win, loserPoints: 5 }, { winner: lose, loserPoints: 9 }, { winner: win, loserPoints: 3 }];
    };
    let checkedAdvantage = false;
    for (const slot of slots(made)) {
      await playSlot(mock, slot, owners, lineupOf, scores);
      for (const tie of slot) {
        if (checkedAdvantage) break;
        // D2: a mixed pair against a men's pair starts 3 up in a game to 14.
        const evenA = teamIds.indexOf(tie.teamAId ?? '') % 2 === 0;
        const evenB = teamIds.indexOf(tie.teamBId ?? '') % 2 === 0;
        if (evenA !== evenB) {
          const d2 = await must(api.matches.get({ matchId: tie.matchIds[1] ?? '' }));
          expect([d2.rules.target, d2.rules.startPoints]).toEqual([14, evenA ? [3, 0] : [0, 3]]);
          checkedAdvantage = true;
        }
      }
    }
    expect(checkedAdvantage).toBe(true);

    // A table for each group; each tie gives the winner 4 x 3 + 1 (close loss) + 2 (trump won) and the loser 3 - 2.
    const table = await must(api.teams.getTable({ tournamentId: league.id }));
    expect(table.groups).toHaveLength(4);
    for (const group of table.groups ?? []) {
      expect(group.rows).toHaveLength(4);
      expect(group.rows.map((r) => r.tablePoints)).toEqual([45, 31, 17, 3]);
      expect(group.rows.filter((r) => r.qualifies)).toHaveLength(2);
    }
    expect(table.points?.basis).toBe('match');

    // Quarter-finals A1 v B2, B1 v A2, C1 v D2, D1 v C2; semi-finals and final to 15.
    const playoffs = await must(api.teams.generatePlayoffs({ tournamentId: league.id }));
    expect(playoffs.map((t) => t.bracketMatchId)).toEqual(['QF1', 'QF2', 'QF3', 'QF4', 'SF1', 'SF2', 'F']);
    const g = (group: number, rank: number) => table.groups?.[group]?.rows[rank - 1]?.id;
    const qf = (key: string) => playoffs.find((t) => t.bracketMatchId === key);
    expect([qf('QF1')?.teamAId, qf('QF1')?.teamBId]).toEqual([g(0, 1), g(1, 2)]);
    expect([qf('QF2')?.teamAId, qf('QF2')?.teamBId]).toEqual([g(1, 1), g(0, 2)]);
    expect([qf('QF4')?.teamAId, qf('QF4')?.teamBId]).toEqual([g(3, 1), g(2, 2)]);
    expect((await must(api.matches.get({ matchId: qf('QF1')?.matchIds[0] ?? '' }))).rules.target).toBe(11);
    expect((await must(api.matches.get({ matchId: qf('SF1')?.matchIds[0] ?? '' }))).rules.target).toBe(15);
    await playPlayoffs(mock, league.id, owners, lineupOf, scores);
    const final = (await ties(mock, league.id)).find((t) => t.bracketMatchId === 'F');
    expect(final?.status).toBe('completed');
    const champions = (await must(api.tournaments.publishResults({ tournamentId: league.id }))).champions;
    expect(teamIds.slice(0, 1)).toContain(champions[0]?.teamId);
  }, 300_000);
});
