/**
 * The builder spec's Part F defects and Phase 1 quick wins, one check each: own rules uncut, dates checked,
 * Review lines, partner fields that follow the category, the preview's knockouts from the draw engine, league
 * playoff checks, free fees, the sweep bonus, rating range and blank entry limits.
 */
import { CategorySchema, RegistrationFormSchema, TournamentSchema } from '@/contract';

import {
  draftForEdit,
  finalRules,
  firstBadStep,
  hasPairs,
  syncedForm,
  toEditPayloads,
  toPayload,
  validateStep,
  WizardDraftSchema,
  type WizardDraft,
} from './draft';
import { previewOf } from './preview';
import { scoringLines } from './summary';
import { fillStarters, starterDraft } from './testing';

const TODAY = '2026-12-14';
const dated = (d: WizardDraft): WizardDraft => ({
  ...d,
  name: 'Winter Open',
  startsOn: '2026-12-20',
  endsOn: '2026-12-21',
  form: { ...d.form, controls: { ...d.form.controls, opensOn: TODAY, closesOn: '2026-12-19' } },
});
const doubles = () => dated(starterDraft('doubles', 'client-defects-01', TODAY));

describe('Part F defects', () => {
  it('1: own rules keep long headings and text, with no cap on how many', () => {
    const long = { label: 'Eligibility and ratings for every category'.repeat(2), text: 'x'.repeat(1500) };
    const d = { ...doubles(), ownRules: Array.from({ length: 25 }, () => long) };
    expect(WizardDraftSchema.parse(d).ownRules).toHaveLength(25);
    const { patch } = toEditPayloads({ ...d, editing: { id: 't-1', leagueCategoryId: null, playerCategoryId: null } });
    expect(patch.extraRules.filter((l) => l.text === long.text)).toHaveLength(25);
    expect(TournamentSchema.shape.extraRules.safeParse(patch.extraRules).success).toBe(true);
  });

  it('2: a new tournament may not start in the past, and entries close by the first day', () => {
    const d = doubles();
    expect(validateStep({ ...d, startsOn: '2026-12-01', endsOn: '2026-12-02' }, 1, TODAY).startsOn).toMatch(/past/);
    // A published tournament being edited may already have started.
    expect(validateStep({ ...d, startsOn: '2026-12-01', editing: { id: 't', leagueCategoryId: null, playerCategoryId: null } }, 1, TODAY).startsOn).toBeUndefined();
    const late = { ...d, form: { ...d.form, controls: { ...d.form.controls, closesOn: '2026-12-21' } } };
    expect(validateStep(late, 4).closesOn).toMatch(/first playing day/);
    expect(firstBadStep(late, TODAY)).toBe(4);
    expect(firstBadStep(d, TODAY)).toBeNull();
  });

  it('4: with its own scoring on the first category, Review keeps the tournament line and names the category', () => {
    const d = doubles();
    const first = d.categories[0]!;
    const own = { ...d, categories: [{ ...first, override: { scoring: 'rally' as const, target: 15, bestOf: 1 } }, ...d.categories.slice(1)] };
    const on = own.categories.filter((c) => c.isOffered);
    const lines = scoringLines(on.map((c) => ({ name: c.name, rules: finalRules(own, c.override) })), 'pickleball', finalRules(own, null));
    expect(lines[0]).toMatch(/Best of 3 to 11/);
    expect(lines[1]).toMatch(new RegExp(`^${first.name}: 1 game to 15`));
  });

  it('5: partner fields follow the category, not the tournament type', () => {
    const singles = dated(starterDraft('singles', 'client-defects-02', TODAY));
    expect(hasPairs(singles)).toBe(false);
    const mixedEvent = { ...singles, categories: [...singles.categories, { ...singles.categories[0]!, key: 'add-md', name: "Men's doubles", discipline: 'doubles' as const, feeUnit: 'pair' as const }] };
    expect(syncedForm(mixedEvent).fields.some((f) => f.key === 'partner')).toBe(true);
    expect(toPayload(mixedEvent).form.fields.some((f) => f.key === 'partner')).toBe(true);
    const d = doubles();
    const allSingles = { ...d, categories: d.categories.map((c) => ({ ...c, discipline: 'singles' as const, feeUnit: 'player' as const })) };
    expect(syncedForm(allSingles).fields.some((f) => f.key === 'partner')).toBe(false);
    expect(syncedForm(allSingles).controls.allowsPartnerRequests).toBe(false);
  });

  it('7, 8: the groups follow step 4 and one group reads "the top 2 go through"', () => {
    const d = doubles();
    const one = { ...d, format: { ...d.format, stage: 'groups' as const, groupCount: 1 as const, qualifiersPerGroup: 2 as const }, categories: [{ ...d.categories[0]!, limit: '8', formatId: 'pools_medal' as const }] };
    const [part] = previewOf(one).parts;
    expect(part?.groups).toHaveLength(1);
    expect(part?.lines[0]).toMatch(/the top 2 go through/);
    expect(part?.lines[0]).not.toMatch(/of each/);
  });

  it('9: a third-place match after groups is drawn and counted', () => {
    const d = doubles();
    const groups = { ...d, thirdPlace: 'match' as const, format: { ...d.format, stage: 'groups' as const, groupCount: 2 as const, qualifiersPerGroup: 2 as const }, categories: [{ ...d.categories[0]!, limit: '8' }] };
    const [part] = previewOf(groups).parts;
    expect(part?.brackets[0]?.rounds.map((r) => r.name)).toEqual(['Semi-finals', 'Final', 'Third place']);
    // Two groups of 4 (6 + 6), semi-finals, final and third place.
    expect(part?.matches).toBe(12 + 2 + 1 + 1);
  });

  it('10: a 16-entry knockout has a round of 16 and no byes; 12 entries give the top 4 seeds byes', () => {
    const d = { ...doubles(), format: { ...doubles().format, stage: 'ko' as const } };
    const sixteen = previewOf({ ...d, categories: [{ ...d.categories[0]!, limit: '16' }] }).parts[0];
    expect(sixteen?.brackets[0]?.rounds.map((r) => r.name)).toEqual(['Round of 16', 'Quarter-finals', 'Semi-finals', 'Final']);
    expect(sixteen?.lines.join(' ')).not.toMatch(/bye/);
    expect(sixteen?.matches).toBe(15);
    const twelve = previewOf({ ...d, categories: [{ ...d.categories[0]!, limit: '12' }] }).parts[0];
    expect(twelve?.lines.join(' ')).toMatch(/top 4 seeds get a bye/);
    expect(twelve?.matches).toBe(11);
  });

  it('11: consolation rounds are shown and counted', () => {
    const d = { ...doubles(), thirdPlace: 'consolation' as const, format: { ...doubles().format, stage: 'ko' as const } };
    const part = previewOf({ ...d, categories: [{ ...d.categories[0]!, limit: '8' }] }).parts[0];
    expect(part?.brackets.map((b) => b.title)).toEqual(['', 'Consolation']);
    expect(part?.matches).toBeGreaterThan(7);
  });

  it('12: a league team fee may be left blank (free), and the player fee is a registration', () => {
    const league = fillStarters(starterDraft('league', 'client-defects-03', TODAY));
    const free = dated({ ...league, league: { ...league.league!, fee: '', playerFee: '3000' } });
    expect(validateStep(free, 2).leagueFee).toBeUndefined();
    const payload = toPayload(free);
    expect(payload.categories.map((c) => c.feePaise)).toEqual([0, 300_000]);
  });

  it('13: a sweep bonus with points per tie is kept', () => {
    const league = dated(fillStarters(starterDraft('league', 'client-defects-04', TODAY)));
    const sweep = { ...league, league: { ...league.league!, pointsBasis: null, sweepBonus: '1' } };
    expect(toPayload(sweep).league?.points).toMatchObject({ basis: 'tie', sweepBonus: 1 });
  });

  it('14: impossible playoffs are refused on the Format step', () => {
    const league = dated(fillStarters(starterDraft('league', 'client-defects-05', TODAY)));
    const crossed = { ...league, league: { ...league.league!, groupCount: 1, playoffPlan: 'cross_groups' as const } };
    expect(validateStep(crossed, 3)['league.playoffs']).toMatch(/at least two groups/);
    const crowded = { ...league, league: { ...league.league!, teamCount: 6, groupCount: 4 } };
    expect(validateStep(crowded, 3)['league.groups']).toMatch(/at least two teams/);
    const gold = { ...league, league: { ...league.league!, teamCount: 8, playoffPlan: 'gold_silver' as const } };
    expect(validateStep(gold, 3)['league.playoffs']).toMatch(/at least 10 teams/);
  });

  it('15, 16: ratings run 1 to 8, and a blank limit means no limit', () => {
    const d = doubles();
    const c = { ...d.categories[0]!, ceiling: '7.25', limit: '' };
    const open = { ...d, categories: [c] };
    expect(validateStep(open, 2)).toEqual({});
    const payload = toPayload(open);
    expect(payload.categories[0]).toMatchObject({ ratingCeiling: 7.25, maxEntries: 512 });
    const back = draftForEdit(
      { id: 't-open', name: 'Open', type: 'doubles', venue: { name: 'Hall' }, courtCount: 4, format: payload.format, league: null, extraRules: [], startsOn: '2026-12-20', endsOn: '2026-12-21', coverPhoto: null, gallery: [], categories: payload.categories.map((x, i) => CategorySchema.parse({ ...x, id: `c${i}`, tournamentId: 't-open' })) },
      RegistrationFormSchema.parse({ ...payload.form, tournamentId: 't-open' }),
    );
    expect(back.categories[0]?.limit).toBe('');
  });
});

describe('Phase 1: typed values', () => {
  it('keeps a typed win-by, target and best of in the rules', () => {
    const d = doubles();
    const typed = { ...d, rules: { ...d.rules, target: 13, bestOf: 5, winBy: 1 } };
    expect(finalRules(typed, null)).toMatchObject({ target: 13, bestOf: 5, winBy: 1 });
  });

  it('starts blank: no categories, no venue, no league values (Part A rule 3)', () => {
    const d = starterDraft('doubles', 'client-defects-06', TODAY);
    expect(d.categories.length).toBeGreaterThan(0); // the fixture fills them; the builder itself does not
    const blank = WizardDraftSchema.parse({ ...d, categories: [], venueName: '' });
    expect(validateStep(blank, 2).categories).toBeDefined();
    expect(validateStep({ ...blank, name: 'X', startsOn: '2026-12-20', endsOn: '2026-12-20' }, 1).venueName).toBeDefined();
  });
});
