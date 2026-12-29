/** Production: one tournament holds any mix of singles, doubles and mixed events, in every sport that has them. */
import { TournamentDraftSchema } from '@/contract';
import { analyzeFormat } from '@/lib/guide/analyze';
import { dropFalseGaps, repairPlan, repairRupees } from '@/lib/guide/plan';
import { SPORT_KEYS, sportOf } from '@/lib/sports';

import { createTestMock, must } from '../../../api/mock/__tests__/harness';

import { combineCategories, newCategoryItem } from './combine';
import { createDraft, storedType, toPayload, validateStep, type WizardDraft } from './draft';

const TODAY = '2026-12-06';
function built(sport: (typeof SPORT_KEYS)[number], plays: ('singles' | 'doubles')[]): WizardDraft {
  const base = createDraft('doubles', `client-mix-${sport}-${plays.join('-')}`, TODAY, sport);
  const made = combineCategories(['men', 'women', 'mixed', 'open'], plays, 'Beginner, Open', '');
  return {
    ...base,
    name: `Mix ${sport}`,
    venueName: 'Arena',
    startsOn: '2027-01-09',
    endsOn: '2027-01-10',
    categories: made.map((c, i) => newCategoryItem({ ...c, limit: '16', fee: '500' }, sport, i)),
    form: { ...base.form, controls: { ...base.form.controls, opensOn: TODAY, closesOn: '2027-01-05' } },
  };
}

it.each(SPORT_KEYS)('%s: men, women, mixed and open, singles and doubles, in one tournament', async (sport) => {
  const singles = sportOf(sport).hasSingles;
  const d = built(sport, singles ? ['singles', 'doubles'] : ['doubles']);
  expect(d.categories).toHaveLength(singles ? 14 : 8);
  expect([1, 2, 3, 4, 5].flatMap((s) => Object.entries(validateStep(d, s)))).toEqual([]);
  const { api, organiser } = createTestMock();
  await organiser();
  const t = await must(api.tournaments.create(TournamentDraftSchema.parse(toPayload(d))));
  expect(t.type).toBe('doubles');
  const seen = await must(api.tournaments.get({ tournamentId: t.id }));
  expect(seen.categories.map((c) => [c.name, c.discipline, c.rules.format])).toEqual(d.categories.map((c) => [c.name, c.discipline, c.discipline === 'singles' ? 'singles' : 'doubles']));
  // Players find it under both words.
  for (const type of singles ? (['singles', 'doubles'] as const) : (['doubles'] as const)) {
    expect((await must(api.tournaments.list({ type, limit: 50 }))).items.some((x) => x.id === t.id)).toBe(true);
  }
});

it('is stored as singles only when every event is singles', () => {
  expect(storedType(built('tennis', ['singles']))).toBe('singles');
  expect(storedType(built('tennis', ['singles', 'doubles']))).toBe('doubles');
});

it('repairs what a model guesses or loses', () => {
  const given = '6 groups of 4. Games to 11. Semi-finals and the final to 15 points.';
  const reading = analyzeFormat(given);
  const plan = repairPlan(
    { sport: 'pickleball', type: 'league', scoring: { type: 'rally', target: 11 }, league: { teams: 12, playoffs: 'seeded', matches: [{ name: 'Doubles 1', stage: 'round_robin' }] } },
    given,
    reading,
  );
  expect([plan.league?.teams, plan.league?.groups, plan.league?.matches?.[0]?.stage, plan.scoring?.type, plan.roundScoring?.final?.target]).toEqual([24, 6, undefined, undefined, 15]);
});

it('takes the format’s own trump and sweep points and its group knockout', () => {
  const given = 'Trump Match: win your trump - +2 | lose it -2\nClean Sweep: win all 5 matches of a tie: +2 bonus points\n4 groups x 4 teams. Top 2 per group qualify.';
  const l = repairPlan({ type: 'league', league: { teams: 16, groups: 4, table: 'combined', playoffs: 'seeded', playoffTeams: 8, trump: 1, sweepBonus: 1 } }, given, analyzeFormat(given)).league;
  expect([l?.teams, l?.trump, l?.sweepBonus, l?.table, l?.playoffs]).toEqual([16, 2, 2, 'per_group', 'cross_groups']);
});

it('never lists a setting as a gap', () => {
  const text = "### What the builder can't do\n- Trump match bonus (+2 / −2): adjust by hand.\n- Auction wallet: outside FLEXON.\n\n### Before you publish\n- Trump match: which one?";
  expect(dropFalseGaps(text)).toBe("### What the builder can't do\n- Auction wallet: outside FLEXON.\n\n### Before you publish\n- Trump match: which one?");
});

it('puts right a rupee sign read as a number, and leaves real amounts alone', () => {
  const read = repairRupees({ categories: [{ name: 'Beginner', fee: 32000, secondChance: { fee: 32000 }, prizes: [{ place: '1st', amount: 6000 }, { place: '2nd', amount: 4000 }] }, { name: 'Open', fee: 33000, prizes: [{ place: '1st', amount: 39000 }, { place: '2nd', amount: 36000 }] }] }, 'Fee: ₹32,000. Open ₹33,000.');
  expect(read.plan.categories?.map((c) => [c.fee, ...(c.prizes ?? []).map((p) => p.amount)])).toEqual([[2000, 6000, 4000], [3000, 9000, 6000]]);
  expect(read.plan.categories?.[0]?.secondChance?.fee).toBe(2000);
  expect(read.text).toBe('Fee: ₹2,000. Open ₹3,000.');
  const fine = { categories: [{ name: 'Open', fee: 3000, prizes: [{ place: '1st', amount: 25000 }, { place: '2nd', amount: 15000 }] }] };
  expect(repairRupees(fine, 'x').plan.categories?.[0]?.prizes?.map((p) => p.amount)).toEqual([25000, 15000]);
});

it('reads a scanned doubles handbook offline: its sport, its type and its groups', () => {
  const text = 'TT] Turf XL PICKLEBALL TOURNAMENT. A high-energy doubles pickleball tournament. STRUCTURED LEAGUE KNOCKOUT FORMAT, minimum 16 teams. 4 Groups of 4 Teams each, Top 2 teams from each group qualify. Quarter Finals, Semi Finals, Final. First to 11 points. FINALS First to 15 points.';
  const p = analyzeFormat(text);
  expect([p.sport, p.type, p.stage, p.groupCount, p.qualifiers]).toEqual(['pickleball', 'doubles', 'groups', 4, 2]);
});
