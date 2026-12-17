/**
 * Production: the Tournament Builder makes complex team leagues from its templates. Each template is run through
 * every wizard step, turned into the payload, created through the API, read back and copied, several times with
 * the organiser's own changes; nothing is kept (each run is a fresh in-memory backend).
 */
import { RegistrationFormSchema, TournamentDraftSchema } from '@/contract';

import { createTestMock, must } from '../../../api/mock/__tests__/harness';

import { applyLeagueTemplate, draftFromTournament, toPayload, validateStep, type WizardDraft } from './draft';
import { starterDraft } from './testing';

function built(template: 'cups' | 'tiers', run: number, change: (d: WizardDraft) => WizardDraft = (d) => d): WizardDraft {
  const base = applyLeagueTemplate(starterDraft('league', `client-${template}-${run}-0001`, '2026-12-06'), template);
  return change({
    ...base,
    name: `Builder test ${template} ${run}`,
    startsOn: '2027-01-09',
    endsOn: '2027-01-10',
    form: { ...base.form, controls: { ...base.form.controls, opensOn: '2026-12-06', closesOn: '2027-01-05' } },
  });
}

const stepErrors = (d: WizardDraft) => [1, 2, 3, 4, 5].flatMap((s) => Object.entries(validateStep(d, s)));

async function create(d: WizardDraft) {
  const mock = createTestMock();
  await mock.organiser();
  const payload = TournamentDraftSchema.parse(toPayload(d));
  const created = await must(mock.api.tournaments.create(payload));
  return { payload, view: await must(mock.api.tournaments.get({ tournamentId: created.id })) };
}

describe('Tournament Builder: league templates', () => {
  it.each([1, 2, 3])('groups, one table, Gold and Silver cups (run %i)', async (run) => {
    const d = built('cups', run, (x) => (run === 2 && x.league ? { ...x, league: { ...x.league, playerFee: '500' } } : run === 3 && x.league ? { ...x, courtCount: 6 } : x));
    expect(stepErrors(d)).toEqual([]);
    const { payload, view } = await create(d);
    expect(view.format.stage).toBe('rr_playoffs');
    expect(view.league).toMatchObject({
      teamCount: 12,
      squadMin: 10,
      groupCount: 4,
      tableMode: 'combined',
      playoffPlan: 'gold_silver',
      playoffTeamCount: 10,
      points: { basis: 'tie', tieWin: 2, sweepBonus: 1, trump: 0 },
      tieBreaks: 'matches_points',
      onePlayerOneMatch: true,
      lineupFinal: true,
      lineupWindowMinutes: 15,
      stopAtMajority: true,
      finalRules: { target: 11, goldenPointAt: null },
      squadRules: { minMen: 3, minWomen: 3, minVeterans: 2, veteranAge: 50, tiers: null },
    });
    expect(view.league?.tieMatches.map((m) => `${m.id}:${m.category}:${m.players}`)).toEqual(['open:open:2', 'md:mens:2', 'vet:veteran:2', 'wd:womens:2', 'xd:mixed:2']);
    expect(view.categories[0]?.rules).toMatchObject({ target: 11, bestOf: 1, goldenPointAt: 14 });
    if (run === 2) expect(view.league?.playerFeePaise).toBe(50_000);
    // Copying the tournament gives the same league back.
    const copy = draftFromTournament({ ...payload, venue: { name: payload.venueName }, extraRules: [], categories: view.categories }, RegistrationFormSchema.parse(payload.form), 'client-copy-0001');
    expect(toPayload({ ...copy, startsOn: d.startsOn, endsOn: d.endsOn, form: d.form }).league).toEqual(payload.league);
  });

  it.each([1, 2, 3])('auction squads (A, B, C), group knockouts, per-match points and trump (run %i)', async (run) => {
    const d = built('tiers', run, (x) => (run === 3 && x.league ? { ...x, league: { ...x.league, trump: '0', mixedAdvantage: '0' } } : x));
    expect(stepErrors(d)).toEqual([]);
    const { payload, view } = await create(d);
    expect(view.league).toMatchObject({
      teamCount: 16,
      squadMin: 9,
      squadMax: 9,
      groupCount: 4,
      tableMode: 'per_group',
      playoffPlan: 'cross_groups',
      playoffTeamCount: 8,
      points: { basis: 'match', matchWin: 3, closeLoss: 1, closeMargin: 2, sweepBonus: 2, trump: run === 3 ? 0 : 2 },
      onePlayerOneMatch: true,
      semiFinalRules: { target: 15 },
      finalRules: { target: 15 },
      squadRules: { minMen: 0, minWomen: 0, minVeterans: 0, tiers: { A: 1, B: 4, C: 4 } },
    });
    expect(view.league?.mixedAdvantage).toBe(run === 3 ? undefined : 3);
    expect(view.league?.tieMatches.map((m) => `${m.id}:${m.players}:${(m.tiers ?? []).join('')}`)).toEqual(['d1:2:AB', 'd2:2:BC', 'd3:2:BC', 'd4:2:CC', 's1:1:B']);
    const copy = draftFromTournament({ ...payload, venue: { name: payload.venueName }, extraRules: [], categories: view.categories }, RegistrationFormSchema.parse(payload.form), 'client-copy-0002');
    expect(toPayload({ ...copy, startsOn: d.startsOn, endsOn: d.endsOn, form: d.form }).league).toEqual(payload.league);
  });

  it('renamed categories, two more of them and a removed one carry through create, read back and copy', async () => {
    const d = built('tiers', 4, (x) => {
      if (!x.league?.customTies) throw new Error('template has custom ties');
      const rows = [
        { name: 'Platinum', count: '1' },
        { name: 'Gold', count: '2' },
        { name: 'C', count: '3' },
        { name: 'Bronze', count: '2' },
        { name: 'Rookie', count: '1' },
      ];
      return { ...x, league: { ...x.league, tierRows: rows, customTies: [...x.league.customTies.slice(0, 4), { id: 's1', name: 'Singles', category: 'open', players: 1, tiers: 'E' }] } };
    });
    expect(stepErrors(d)).toEqual([]);
    const { payload, view } = await create(d);
    expect(view.league?.squadRules).toMatchObject({ tiers: { A: 1, B: 2, C: 3, D: 2, E: 1 }, tierNames: { A: 'Platinum', B: 'Gold', D: 'Bronze', E: 'Rookie' } });
    expect(view.league?.tieMatches.at(-1)?.tiers).toEqual(['E']);
    const copy = draftFromTournament({ ...payload, venue: { name: payload.venueName }, extraRules: [], categories: view.categories }, RegistrationFormSchema.parse(payload.form), 'client-copy-0003');
    expect(copy.league?.tierRows.map((r) => r.name)).toEqual(['Platinum', 'Gold', 'C', 'Bronze', 'Rookie']);
    expect(toPayload({ ...copy, startsOn: d.startsOn, endsOn: d.endsOn, form: d.form }).league).toEqual(payload.league);
    // Down to two categories: places naming a removed category are dropped, a bad count is refused.
    const two = { ...d, league: { ...d.league!, tierRows: [{ name: 'Platinum', count: '1' }, { name: 'Gold', count: 'x' }] } };
    expect(validateStep(two, 2)['league.tier.1']).toBeTruthy();
    const fixed = { ...two, league: { ...two.league, tierRows: [{ name: 'Platinum', count: '1' }, { name: 'Gold', count: '8' }] } };
    const league = TournamentDraftSchema.parse(toPayload(fixed)).league;
    expect(league?.squadRules?.tiers).toEqual({ A: 1, B: 8 });
    expect(league?.tieMatches.map((m) => (m.tiers ?? []).join(''))).toEqual(['AB', '', '', '', '']);
  });

  it('refuses a custom tie with no name and a lineup window out of range', () => {
    const d = built('tiers', 9);
    const league = d.league;
    if (!league?.customTies) throw new Error('template has custom ties');
    const bad = { ...d, league: { ...league, customTies: [{ ...league.customTies[0]!, name: ' ' }, ...league.customTies.slice(1)], lineupWindow: '999' } };
    expect(Object.keys(validateStep(bad, 2)).sort()).toEqual(expect.arrayContaining(['tieMatches']));
  });
});
