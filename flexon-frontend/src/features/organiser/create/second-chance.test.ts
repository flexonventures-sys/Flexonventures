/** Production: Turf XL Bounty Bash end to end: cash for every match won, a second chance after the groups, and events by invitation. */
import { RegistrationFormSchema, TournamentDraftSchema, type RoundKey } from '@/contract';

import { createTestMock, must, refusal, type TestMock } from '../../../api/mock/__tests__/harness';

import { newCategoryItem } from './combine';
import { createDraft, draftFromTournament, draftForEdit, toEditPayloads, toPayload, validateStep, type CategoryItem, type WizardDraft } from './draft';
import { draftFromPlan } from './fromPlan';

const TODAY = '2026-10-01';
const cat = (name: string, change: Partial<CategoryItem>) => newCategoryItem({ name, discipline: 'doubles', eligibility: 'open', feeUnit: 'pair', ceiling: '', minAge: '', maxAge: '', limit: '16', fee: '2000', ...change }, 'pickleball', name.length);
const bounties: Partial<Record<RoundKey, string>> = { group: '250', quarter_final: '500', semi_final: '1000' };

function bash(change: Partial<CategoryItem> = {}): WizardDraft {
  const d = createDraft('doubles', 'client-bounty-0001', TODAY);
  return {
    ...d,
    name: 'Bounty Bash',
    venueName: 'Turf XL',
    startsOn: '2026-10-10',
    endsOn: '2026-10-11',
    courtCount: 6,
    format: { ...d.format, groupCount: 4, qualifiersPerGroup: 2, matchMinutes: 20 },
    rules: { ...d.rules, bestOf: 1 },
    stageRules: { final: { target: 15 } },
    categories: [cat('Beginner doubles', { ceiling: '3.5', minEntries: '16', bounties, reEntry: { places: '8', fee: '2000', groups: '2', note: 'More entries, bigger pool' }, ...change })],
    form: { ...d.form, controls: { ...d.form.controls, opensOn: TODAY, closesOn: '2026-10-09' } },
  };
}
const publish = async (mock: TestMock, d: WizardDraft) => {
  expect([1, 2, 3, 4].flatMap((s) => Object.entries(validateStep(d, s, TODAY)))).toEqual([]);
  await mock.organiser();
  return must(mock.api.tournaments.create(TournamentDraftSchema.parse(toPayload(d))));
};
const matchesOf = async ({ api }: TestMock, tournamentId: string, categoryId: string) => (await must(api.matches.list({ tournamentId, categoryId, limit: 100 }))).items;
let clock = Date.parse('2026-10-10T03:00:00.000Z');
async function play(mock: TestMock, tournamentId: string, categoryId: string, only: (kind: string) => boolean) {
  for (let guard = 0; guard < 8; guard += 1) {
    const open = (await matchesOf(mock, tournamentId, categoryId)).filter((m) => m.status === 'scheduled' && only(m.round.kind) && m.sides.every((s) => s.entryId));
    if (open.length === 0) return;
    for (const m of open.sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))) {
      clock = Math.max(clock, Date.parse(m.scheduledAt) + 11 * 60_000);
      await mock.controls.clock.set(new Date(clock).toISOString());
      await mock.organiser();
      await must(mock.api.matches.awardWalkover({ matchId: m.id, winner: 0, reason: 'Test result' }));
    }
  }
}

it('keeps the bounties, the second chance and the invitation through storage and back', async () => {
  const mock = createTestMock();
  const d = bash({ invited: true });
  const view = await publish(mock, d);
  expect(view.categories[0]).toMatchObject({ bounties: { group: 25_000, quarter_final: 50_000, semi_final: 100_000 }, reEntry: { places: 8, feePaise: 200_000, groupCount: 2 }, isInvitational: true, offer: 'closed' });
  const copy = draftFromTournament(view, RegistrationFormSchema.parse(toPayload(d).form), 'client-copy-0002');
  expect(toPayload({ ...copy, startsOn: d.startsOn, endsOn: d.endsOn, form: d.form }).categories).toEqual(toPayload(d).categories);
});

it('runs the groups, brings eight pairs back, pays every win, and an edit leaves the second chance alone', async () => {
  const mock = createTestMock();
  const { api } = mock;
  const view = await publish(mock, bash());
  const [first] = view.categories;
  if (!first) throw new Error('no category');
  for (let i = 0; i < 16; i += 1) {
    const person = async (n: number) => (await must(api.players.create({ name: `Player ${n}`, mobile: `+9190000${String(10_000 + n)}`, email: null, gender: 'M' }))).player.id;
    await must(api.entries.addAtDesk({ tournamentId: view.id, categoryId: first.id, players: [], teamName: null, playerIds: [await person(i * 2), await person(i * 2 + 1)], isPaidAtDesk: true, allowException: true }));
  }
  await must(api.tournaments.setEntriesClosed({ tournamentId: view.id, isClosed: true }));
  await must(api.draw.generate({ categoryId: first.id, groupCount: 4, qualifiersPerGroup: 2 }));
  await must(api.draw.confirm({ categoryId: first.id }));
  await must(api.schedule.build({ tournamentId: view.id, firstMatchTime: '09:00', matchMinutes: 20 }));
  await must(api.schedule.publish({ tournamentId: view.id }));
  expect((await must(api.draw.getSecondChance({ categoryId: first.id }))).isReady).toBe(false);
  expect((await refusal(api.draw.makeSecondChance({ categoryId: first.id, entryIds: ['nobody-1', 'nobody-2'] }))).code).toBe('invalid_state');

  await play(mock, view.id, first.id, (k) => k === 'group');
  const ready = await must(api.draw.getSecondChance({ categoryId: first.id }));
  expect([ready.isReady, ready.candidates.length]).toEqual([true, 8]);
  const made = await must(api.draw.makeSecondChance({ categoryId: first.id, entryIds: ready.candidates.map((c) => c.entryId) }));
  // Two groups of four, then semi-finals and a final.
  expect(made.matchCount).toBe(15);
  expect((await refusal(api.draw.makeSecondChance({ categoryId: first.id, entryIds: ready.candidates.map((c) => c.entryId) }))).code).toBe('invalid_state');

  // No court and no player twice at once.
  const all = [...(await matchesOf(mock, view.id, first.id)), ...(await matchesOf(mock, view.id, made.categoryId))].filter((m) => m.status !== 'completed');
  for (const [i, a] of all.entries())
    for (const b of all.slice(i + 1)) if (Math.abs(Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)) < 20 * 60_000) expect(a.court).not.toBe(b.court);

  // Saving the builder again keeps it.
  const now = await must(api.tournaments.get({ tournamentId: view.id }));
  const form = RegistrationFormSchema.parse(await must(api.tournaments.getForm({ tournamentId: view.id })));
  const edit = draftForEdit(now, form);
  expect(edit.categories.map((c) => c.name)).toEqual(['Beginner doubles']);
  await must(api.tournaments.saveCategories({ tournamentId: view.id, categories: toEditPayloads(edit).categories }));

  await play(mock, view.id, first.id, () => true);
  await play(mock, view.id, made.categoryId, () => true);
  const done = await must(api.tournaments.get({ tournamentId: view.id }));
  expect(done.categories).toHaveLength(2);
  // 24 group wins, 4 quarter-finals, 2 semi-finals; the final pays its prize, not a bounty.
  const total = (id: string) => (done.categories.find((c) => c.id === id)?.bountiesWon ?? []).reduce((sum, w) => sum + w.amountPaise, 0);
  expect(total(first.id)).toBe((24 * 250 + 4 * 500 + 2 * 1000) * 100);
  expect(total(made.categoryId)).toBe((12 * 250 + 2 * 1000) * 100);
});

it('fills both from IV-AI’s plan, and neither from empty ones', () => {
  const plan = (extra: object) => draftFromPlan({ sport: 'pickleball', type: 'doubles', stage: 'groups', categories: [{ name: 'Open doubles', fee: 3000, ...extra }] }, 'client-plan-0009', TODAY).categories[0];
  expect(plan({ winCash: { group: 350 }, secondChance: { places: 8, groups: 2 }, invited: true })).toMatchObject({ bounties: { group: '350' }, reEntry: { places: '8', fee: '3000', groups: '2' }, invited: true });
  expect(plan({ winCash: {}, secondChance: {} })).toMatchObject({ bounties: {}, reEntry: null, invited: false });
});
