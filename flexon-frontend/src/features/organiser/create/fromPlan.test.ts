/** Production: IV-AI's plan: read out of a model's reply, checked field by field, filled into the builder and published. */
import { TournamentDraftSchema } from '@/contract';
import { analyzeFormat } from '@/lib/guide/analyze';
import { planFromReading, planFromText } from '@/lib/guide/plan';
import { missedGaps } from '@/copy/iv-ai';

import { createTestMock, must } from '../../../api/mock/__tests__/harness';

import { toPayload, validateStep, WizardDraftSchema } from './draft';
import { draftFromPlan } from './fromPlan';

const TODAY = '2026-09-30';
const REPLY = `**Zonals, a two-division doubles event**

### In the builder
- Sport: Pickleball

### What the builder can't do
- DUPR ratings are checked by you.

\`\`\`flexon-plan
{"sport":"pickleball","type":"doubles","name":"Zonals","startsOn":"2026-10-20","endsOn":"2026-10-21","venue":"GoRally","courts":6,"stage":"groups","groups":4,"through":2,
"scoring":{"type":"sideout","target":11,"bestOf":1,"goldenAt":0},
"roundScoring":{"semi_final":{"target":11,"bestOf":3},"final":{"target":15,"bestOf":2}},
"categories":[
 {"name":"Pro men's doubles","plays":"doubles","who":"men","max":"16","fee":5000,"prizes":[{"place":"Gold","amount":75000},{"amount":5}]},
 {"name":"40+ mixed doubles","who":"mixed","ageMin":40,"fee":"a lot","ratingMax":99,},
 {"name":"Intermediate men's singles","max":32,"ratingMax":4.2,"scoring":{"type":"rally","target":15},"roundScoring":{"final":{"type":"rally","target":21}}}
],"rules":[{"label":"Dress code","text":"Non-marking shoes."}],"entriesClose":"2026-10-18"}
\`\`\``;

describe('IV-AI’s plan', () => {
  it('is taken out of the reply, and a wrong value drops alone', () => {
    const { text, plan } = planFromText(REPLY);
    expect(text).not.toContain('flexon-plan');
    expect(text).toContain('DUPR ratings are checked by you.');
    expect(plan?.categories).toHaveLength(3);
    expect(plan?.categories?.[0]).toMatchObject({ name: "Pro men's doubles", max: 16, fee: 5000 });
    // "a lot" is no fee and 99 no rating; best of 2 no best of; the rest of each stays.
    expect(plan?.categories?.[1]?.fee).toBeUndefined();
    expect(plan?.categories?.[1]?.ageMin).toBe(40);
    expect(plan?.roundScoring?.final).toMatchObject({ target: 15 });
    expect(plan?.roundScoring?.final?.bestOf).toBeUndefined();
  });

  it('a reply cut off in the middle of its plan, or with none, still answers', () => {
    expect(planFromText('Just words.')).toEqual({ text: 'Just words.', plan: null });
    const cut = planFromText(REPLY.slice(0, REPLY.indexOf('"categories"') + 60));
    expect(cut.plan).toBeNull();
    expect(cut.text).toContain('In the builder');
  });

  it('fills the builder; the organiser only adds what is missing, and it publishes', async () => {
    const { plan } = planFromText(REPLY);
    const d = draftFromPlan(plan!, 'client-plan-0001', TODAY);
    expect(d).toMatchObject({ fromGuide: true, step: 0, name: 'Zonals', startsOn: '2026-10-20', courtCount: 6, stageRules: { semi_final: { target: 11, bestOf: 3 }, final: { target: 15 } } });
    expect(d.categories.map((c) => [c.discipline, c.eligibility, c.feeUnit])).toEqual([['doubles', 'men', 'pair'], ['mixed', 'mixed', 'pair'], ['singles', 'men', 'player']]);
    expect(d.categories[2]).toMatchObject({ override: { scoring: 'rally', target: 15, bestOf: 1 }, ceiling: '4.20', ratingSource: 'dupr' });
    expect([1, 2, 3, 4].flatMap((s) => Object.keys(validateStep(d, s, TODAY)))).toEqual([]);
    const mock = createTestMock();
    await mock.organiser();
    const made = await must(mock.api.tournaments.create(TournamentDraftSchema.parse(toPayload(d))));
    expect(made.categories.map((c) => c.name)).toEqual(["Pro men's doubles", '40+ mixed doubles', "Intermediate men's singles"]);
  });

  it('never leaves the organiser a draft that does not open, whatever the plan says', () => {
    const wild = planFromText('```flexon-plan\n{"sport":"padel","type":"singles","startsOn":"2020-01-01","courts":900,"groups":31,"categories":[{"name":"x","plays":"singles","who":"mixed","format":"mlp_team"},{"name":"Americano night","format":"americano","max":16,"rounds":6}],"league":{"teams":500}}\n```').plan!;
    const d = draftFromPlan(wild, 'client-plan-0002', TODAY);
    expect(WizardDraftSchema.safeParse(d).success).toBe(true);
    // Padel is played in pairs, a day in the past is left out, and Americano takes single players.
    expect([d.type, d.startsOn, d.courtCount]).toEqual(['doubles', '', 4]);
    expect(d.categories[0]).toMatchObject({ discipline: 'mixed', formatId: null });
    expect(d.categories[1]).toMatchObject({ formatId: 'americano', discipline: 'singles', feeUnit: 'player', rounds: '6' });
  });

  it('a team league with squads by category, a tag match and a second group stage', () => {
    const plan = planFromText(
      '```json\n{"sport":"pickleball","type":"league","league":{"teams":24,"squadMin":8,"squadMax":8,"tiers":[{"name":"A+/A","count":1},{"name":"B","count":3},{"name":"C","count":4}],"matches":[{"name":"Doubles 1","players":2,"tiers":"AB"},{"name":"Tag","players":2,"target":21,"scoring":"rally","stage":"second_group"}],"groups":6,"playoffs":"second_groups","secondSilver":true,"pointsBasis":"match","matchWin":1,"sweepBonus":1,"trump":1,"mixedAdvantage":4}}\n```',
    ).plan!;
    const d = draftFromPlan(plan, 'client-plan-0003', TODAY);
    expect(d.format.stage).toBe('rr_playoffs');
    expect(validateStep(d, 2, TODAY)).toEqual({});
    expect(validateStep(d, 3, TODAY)).toEqual({});
    expect(toPayload({ ...d, startsOn: '2026-10-20', endsOn: '2026-10-22', venueName: 'V', name: 'N', form: { ...d.form, controls: { ...d.form.controls, closesOn: '2026-10-10' } } }).league).toMatchObject({
      teamCount: 24,
      groupCount: 6,
      playoffPlan: 'second_groups',
      secondStage: { qualifiersPerGroup: 2, groupsPerCup: 4, hasSilver: true },
      tieMatches: [{ name: 'Doubles 1', tiers: ['A', 'B'] }, { name: 'Tag', rules: { target: 21, scoring: 'rally' }, stages: ['second_group'] }],
      mixedAdvantage: 4,
    });
  });

  it.each([
    ['Pickleball doubles, 4 groups, top 2 to a knockout, games to 11, final to 15', 'pickleball', { stageRules: { final: { target: 15 } } }],
    ['Padel Americano for 16 players, golden point at deuce', 'padel', { deuce: 'golden' }],
    ["Badminton men's doubles and mixed doubles, 6 groups, top 2, best of 3 to 21 capped at 30", 'badminton', { goldenAt: '29' }],
    ['Tennis singles knockout with consolation, best of 3 sets, match tie-break to 10', 'tennis', { thirdPlace: 'consolation' }],
    ['Table tennis singles, 8 groups, top 2 to a knockout, best of 5 games to 11', 'table_tennis', {}],
    ['Squash box league, best of 5 games to 11', 'squash', {}],
  ] as const)('FLEXON’s own reading fills the builder when IV-AI is away: %s', (text, sport, expected) => {
    const d = draftFromPlan(planFromReading(analyzeFormat(text))!, 'client-plan-0004', TODAY);
    expect(d.sport).toBe(sport);
    expect(d).toMatchObject(expected);
    expect(d.categories.length).toBeGreaterThan(0);
    expect(validateStep(d, 2, TODAY)).toEqual({});
  });

  it('a gap the model did not say is added; one it said is not repeated', () => {
    const { gaps } = analyzeFormat('Team league of 24 teams with a player auction and a tag match. The toss winner selects the first tie. DUPR up to 4.0.');
    expect(gaps).toEqual(expect.arrayContaining(['auction', 'tag_match', 'toss_order', 'dupr_check']));
    const missed = missedGaps(gaps, 'The auction happens outside FLEXON. DUPR is checked by you.');
    expect(missed.join(' ')).toMatch(/tag match/);
    expect(missed.join(' ')).toMatch(/toss/);
    expect(missed.join(' ')).not.toMatch(/auction happens/);
  });
});
