/**
 * Production: the Tournament Builder end to end on the mock backend: every league template, the preview of the
 * tournament being built, editing a published tournament in the builder, and removing one.
 */
import { RegistrationFormSchema, TournamentDraftSchema } from '@/contract';

import { createTestMock, must, refusal } from '../../../api/mock/__tests__/harness';

import { applyLeagueTemplate, draftForEdit, LEAGUE_TEMPLATES, toEditPayloads, toPayload, validateStep, type WizardDraft } from './draft';
import { previewOf, snakeGroups } from './preview';
import { starterDraft } from './testing';

const ready = (d: WizardDraft, name: string): WizardDraft => ({
  ...d,
  name,
  startsOn: '2027-01-09',
  endsOn: '2027-01-10',
  form: { ...d.form, controls: { ...d.form.controls, opensOn: '2026-12-06', closesOn: '2027-01-05' } },
});
const league = (template: (typeof LEAGUE_TEMPLATES)[number]) =>
  ready(applyLeagueTemplate(starterDraft('league', `client-${template}-0001`, '2026-12-06'), template), `Template ${template}`);
const stepErrors = (d: WizardDraft) => [1, 2, 3, 4, 5].flatMap((s) => Object.entries(validateStep(d, s)));
const outline = (d: WizardDraft) => previewOf(d).parts.flatMap((p) => p.brackets.flatMap((b) => b.rounds.map((r) => `${r.name}: ${r.matches.map((m) => `${m.a} v ${m.b}`).join(' | ')}`)));

describe('Tournament Builder: every league template makes a tournament', () => {
  it.each(LEAGUE_TEMPLATES)('%s', async (template) => {
    const d = league(template);
    expect(stepErrors(d)).toEqual([]);
    const mock = createTestMock();
    await mock.organiser();
    const made = await must(mock.api.tournaments.create(TournamentDraftSchema.parse(toPayload(d))));
    expect(made.type).toBe('league');
    expect(previewOf(d).matches).toBeGreaterThan(0);
  });
});

describe('Tournament Builder: the preview', () => {
  it('works on a draft that has no dates yet (the Format step comes before the entry form)', () => {
    for (const template of LEAGUE_TEMPLATES) {
      const fresh = applyLeagueTemplate(starterDraft('league', 'client-fresh-0001', ''), template);
      const blank = { ...fresh, startsOn: '', endsOn: '', form: { ...fresh.form, controls: { ...fresh.form.controls, opensOn: '', closesOn: '' } } };
      expect(previewOf(blank).matches).toBeGreaterThan(0);
    }
    const doubles = starterDraft('doubles', 'client-fresh-0002', '');
    expect(previewOf({ ...doubles, form: { ...doubles.form, controls: { ...doubles.form.controls, opensOn: '', closesOn: '' } } }).parts).toHaveLength(3);
  });

  it('seeds groups snake-wise', () => {
    expect(snakeGroups(['1', '2', '3', '4', '5', '6', '7', '8'], 3)).toEqual([['1', '6', '7'], ['2', '5', '8'], ['3', '4']]);
  });

  it('shows four groups of three, one table and both cups for the cups template', () => {
    const p = previewOf(league('cups'));
    const part = p.parts[0];
    expect(part?.groups.map((g) => `${g.name}: ${g.entries.join(', ')}`)).toEqual([
      'Group A: Team 1, Team 8, Team 9',
      'Group B: Team 2, Team 7, Team 10',
      'Group C: Team 3, Team 6, Team 11',
      'Group D: Team 4, Team 5, Team 12',
    ]);
    expect(part?.brackets.map((b) => b.title)).toEqual(['Gold Cup', 'Silver Cup']);
    // 12 round-robin ties and 9 playoff ties of five matches.
    expect(p.matches).toBe((12 + 9) * 5);
    expect(outline(league('cups'))).toContain('Qualifier 2: Loser of Qualifier 1 v Winner of Eliminator 3');
  });

  it('crosses group winners and runners-up into quarter-finals', () => {
    expect(outline(league('tiers'))[0]).toBe('Quarter-final: Group A, 1st v Group B, 2nd | Group B, 1st v Group A, 2nd | Group C, 1st v Group D, 2nd | Group D, 1st v Group C, 2nd');
    expect(outline(league('two_groups'))).toEqual([
      'Semi-final: Group A, 1st v Group B, 2nd | Group B, 1st v Group A, 2nd',
      'Final: Winner of Semi-final 1 v Winner of Semi-final 2',
    ]);
  });

  it('shows page playoffs and a plain top-four bracket', () => {
    expect(outline(league('page'))).toEqual([
      'Qualifier, Eliminator: 1st in the table v 2nd in the table | 3rd in the table v 4th in the table',
      'Qualifier 2: Loser of Qualifier 1 v Winner of Eliminator 1',
      'Final: Winner of Qualifier 1 v Winner of Qualifier 2',
    ]);
    expect(outline(league('top4'))[0]).toBe('Semi-final: 1st in the table v 4th in the table | 2nd in the table v 3rd in the table');
  });

  it('works out each category of a doubles tournament from its own format', () => {
    const base = ready(starterDraft('doubles', 'client-doubles-0001', '2026-12-06'), 'Doubles preview');
    const d: WizardDraft = {
      ...base,
      categories: base.categories.map((c, i) => ({
        ...c,
        limit: '8',
        formatId: i === 0 ? 'single_elim' : i === 1 ? 'round_robin' : 'pools_single_elim',
      })),
    };
    const [ko, rr, pools] = previewOf(d).parts;
    expect(ko?.matches).toBe(7 + 1); // seven knockout matches and the third-place match
    expect(ko?.brackets[0]?.rounds.map((r) => r.name)).toEqual(['Quarter-finals', 'Semi-finals', 'Final', 'Third place']);
    expect(rr?.matches).toBe(28);
    expect(pools?.groups).toHaveLength(2);
    expect(pools?.matches).toBe(6 + 6 + 3);
  });

  it('warns when the courts cannot fit the matches in the days', () => {
    const d = league('four_groups');
    const crowded = { ...d, courtCount: 1, endsOn: d.startsOn };
    const p = previewOf(crowded);
    expect(p.minutesPerCourt / 60 / p.days).toBeGreaterThan(10);
  });
});

describe('Tournament Builder: edit and remove', () => {
  it('opens a published league in the builder and saves the changes', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const { api } = mock;
    const made = await must(api.tournaments.create(TournamentDraftSchema.parse(toPayload(league('top4')))));
    const view = await must(api.tournaments.get({ tournamentId: made.id }));
    const form = await must(api.tournaments.getForm({ tournamentId: made.id }));
    const d = draftForEdit(view, RegistrationFormSchema.parse(form));
    expect(d.editing).toEqual({ id: made.id, leagueCategoryId: view.categories[0]?.id ?? null, playerCategoryId: null });
    expect([d.name, d.startsOn, d.form.controls.closesOn]).toEqual(['Template top4', '2027-01-09', '2027-01-05']);
    // The organiser turns it into two groups with cross semi-finals, ten teams, and a new name.
    const changed = applyLeagueTemplate(d, 'two_groups');
    const edited: WizardDraft = { ...changed, name: 'Template top4, edited', league: changed.league ? { ...changed.league, teamCount: 10 } : null };
    expect(stepErrors(edited)).toEqual([]);
    const edits = toEditPayloads(edited);
    await must(api.tournaments.update({ tournamentId: made.id, patch: edits.patch }));
    await must(api.tournaments.saveCategories({ tournamentId: made.id, categories: edits.categories }));
    await must(api.tournaments.updateForm({ tournamentId: made.id, form: edits.form }));
    const after = await must(api.tournaments.get({ tournamentId: made.id }));
    expect(after.name).toBe('Template top4, edited');
    expect(after.league).toMatchObject({ teamCount: 10, groupCount: 2, playoffPlan: 'cross_groups', tableMode: 'per_group' });
    expect(after.categories).toHaveLength(1);
    expect(after.categories[0]?.id).toBe(view.categories[0]?.id);
  });

  it('edits a doubles tournament: renames a category, adds one, keeps the ids', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const { api } = mock;
    const made = await must(api.tournaments.create(TournamentDraftSchema.parse(toPayload(ready(starterDraft('doubles', 'client-edit-dbl-01', '2026-12-06'), 'Doubles to edit')))));
    const view = await must(api.tournaments.get({ tournamentId: made.id }));
    const d = draftForEdit(view, RegistrationFormSchema.parse(await must(api.tournaments.getForm({ tournamentId: made.id }))));
    const first = d.categories[0];
    if (!first) throw new Error('a category');
    const edited: WizardDraft = {
      ...d,
      categories: [{ ...first, name: 'Open doubles' }, ...d.categories.slice(1), { ...first, key: 'c9', id: null, name: '35+ doubles', minAge: '35' }],
    };
    expect(stepErrors(edited)).toEqual([]);
    await must(api.tournaments.saveCategories({ tournamentId: made.id, categories: toEditPayloads(edited).categories }));
    const after = await must(api.tournaments.get({ tournamentId: made.id }));
    expect(after.categories.map((c) => c.name)).toEqual(['Open doubles', "Women's doubles", 'Mixed doubles', '35+ doubles']);
    expect(after.categories[0]?.id).toBe(view.categories[0]?.id);
  });

  it('removes a tournament with no money or results, and refuses one with payments', async () => {
    const mock = createTestMock();
    await mock.organiser();
    const { api } = mock;
    const made = await must(api.tournaments.create(TournamentDraftSchema.parse(toPayload(league('page')))));
    await must(api.teams.create({ tournamentId: made.id, name: 'Draft team', owner: null }));
    expect(await must(api.tournaments.remove({ tournamentId: made.id }))).toEqual({ tournamentId: made.id, removed: true });
    expect((await refusal(api.tournaments.get({ tournamentId: made.id }))).code).toBe('not_found');
    expect((await must(api.teams.list({ tournamentId: made.id }))).items).toEqual([]);
    expect((await refusal(api.tournaments.remove({ tournamentId: 'diwali' }))).code).toBe('invalid_state');
  });
});
