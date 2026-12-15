/**
 * Production: a league with a fee per player has two registrations: captains enter the team (the team fee) and
 * players register on their own (the player fee). A captain who plays registers for both. Each has its own link.
 */
import { RegistrationFormSchema, TournamentDraftSchema } from '@/contract';

import { AARAV, KABIR, createTestMock, must } from '../../../api/mock/__tests__/harness';

import { applyLeagueTemplate, draftForEdit, toEditPayloads, toPayload, type WizardDraft } from './draft';
import { starterDraft } from './testing';

function league(playerFee: string): WizardDraft {
  const base = applyLeagueTemplate(starterDraft('league', `client-players-${playerFee || 'none'}-01`, '2026-09-01'), 'cups');
  return {
    ...base,
    name: 'Players league',
    startsOn: '2026-11-01',
    endsOn: '2026-11-02',
    league: base.league ? { ...base.league, fee: '30000', playerFee } : null,
    form: { ...base.form, controls: { ...base.form.controls, opensOn: '2026-09-01', closesOn: '2026-10-20' } },
  };
}

async function published(d: WizardDraft) {
  const mock = createTestMock();
  await mock.organiser();
  const made = await must(mock.api.tournaments.create(TournamentDraftSchema.parse(toPayload(d))));
  return { mock, id: made.id, view: await must(mock.api.tournaments.get({ tournamentId: made.id })) };
}

describe('League: captain and player registration', () => {
  it('makes a player registration next to the team entry when the league has a player fee', async () => {
    const { view } = await published(league('3000'));
    expect(view.categories.map((c) => [c.name, c.discipline, c.feePaise, c.feeUnit, c.maxEntries])).toEqual([
      ['Team league', 'team', 3_000_000, 'team', 12],
      ['Player registration', 'singles', 300_000, 'player', 144],
    ]);
    // The league is still one type, and its places are its teams.
    expect(view.disciplines).toEqual(['league']);
    expect(view.places.max).toBe(12);
    // The way in quotes the player fee with the player places.
    expect(view.action).toMatchObject({ kind: 'enter', feeFromPaise: 300_000, feeUnit: 'player', placesLeft: 144 });
  });

  it('keeps a league without a player fee to the team entry alone', async () => {
    const { view } = await published(league(''));
    expect(view.categories.map((c) => c.discipline)).toEqual(['team']);
  });

  it('lets a captain enter the team and register as a player, and a player register alone', async () => {
    const { mock, id, view } = await published(league('3000'));
    const [team, players] = view.categories;
    if (!team || !players) throw new Error('two categories');
    const inviteKey = new URL(view.links.captain ?? '', 'https://x.in').searchParams.get('key') ?? '';
    await mock.player(AARAV, 'Aarav Captain');
    const teamEntry = await must(mock.api.entries.create({ tournamentId: id, categoryId: team.id, answers: { email: 'aarav@example.com', gender: 'M', dob: '1990-01-01', dupr: '3.5', city: 'Kolkata', club: 'BC' }, partner: null, wantsPartner: false, team: { name: 'Dinkers' }, acceptsRules: true, inviteKey }));
    const asPlayer = await must(mock.api.entries.create({ tournamentId: id, categoryId: players.id, answers: { email: 'p@example.com', gender: 'M', dob: '1990-01-01', dupr: '3.5', city: 'Kolkata', club: 'BC' }, partner: null, wantsPartner: false, team: null, acceptsRules: true }));
    expect(teamEntry.entry.teamId).not.toBeNull();
    expect(asPlayer.entry.categoryId).toBe(players.id);
    // Registering twice as a player is refused.
    const again = await mock.api.entries.create({ tournamentId: id, categoryId: players.id, answers: { email: 'p@example.com', gender: 'M', dob: '1990-01-01', dupr: '3.5', city: 'Kolkata', club: 'BC' }, partner: null, wantsPartner: false, team: null, acceptsRules: true });
    expect(again.ok ? 'ok' : again.error.code).toBe('duplicate_entry');
    await mock.player(KABIR, 'Kabir Player');
    await must(mock.api.entries.create({ tournamentId: id, categoryId: players.id, answers: { email: 'p@example.com', gender: 'M', dob: '1990-01-01', dupr: '3.5', city: 'Kolkata', club: 'BC' }, partner: null, wantsPartner: false, team: null, acceptsRules: true }));
    mock.as('organiser');
    const listed = await must(mock.api.entries.list({ tournamentId: id, limit: 50 }));
    const byCategory = (categoryId: string) => listed.items.filter((e) => e.categoryId === categoryId).map((e) => e.teamName ?? e.players.map((p) => p.name).join(''));
    expect(byCategory(team.id)).toEqual(['Dinkers']);
    expect(byCategory(players.id).sort()).toEqual(['Aarav Sen', 'Kabir Mehta']);
  });

  it('keeps both ids when the league is edited, and switches the player registration off when its fee is cleared', async () => {
    const { mock, id, view } = await published(league('3000'));
    const form = RegistrationFormSchema.parse(await must(mock.api.tournaments.getForm({ tournamentId: id })));
    const d = draftForEdit(view, form);
    expect(d.editing).toEqual({ id, leagueCategoryId: view.categories[0]?.id, playerCategoryId: view.categories[1]?.id });
    const raised = toEditPayloads({ ...d, league: d.league ? { ...d.league, playerFee: '3500' } : null });
    await must(mock.api.tournaments.saveCategories({ tournamentId: id, categories: raised.categories }));
    let after = await must(mock.api.tournaments.get({ tournamentId: id }));
    expect(after.categories.map((c) => [c.id, c.feePaise, c.isOffered])).toEqual([
      [view.categories[0]?.id, 3_000_000, true],
      [view.categories[1]?.id, 350_000, true],
    ]);
    const cleared = toEditPayloads({ ...d, league: d.league ? { ...d.league, playerFee: '' } : null });
    await must(mock.api.tournaments.saveCategories({ tournamentId: id, categories: cleared.categories }));
    after = await must(mock.api.tournaments.get({ tournamentId: id }));
    expect(after.categories.map((c) => [c.id, c.isOffered])).toEqual([
      [view.categories[0]?.id, true],
      [view.categories[1]?.id, false],
    ]);
  });

  it('adds the player registration to a league published without one', async () => {
    const { mock, id, view } = await published(league(''));
    const d = draftForEdit(view, RegistrationFormSchema.parse(await must(mock.api.tournaments.getForm({ tournamentId: id }))));
    const edits = toEditPayloads({ ...d, league: d.league ? { ...d.league, playerFee: '3000' } : null });
    await must(mock.api.tournaments.update({ tournamentId: id, patch: edits.patch }));
    await must(mock.api.tournaments.saveCategories({ tournamentId: id, categories: edits.categories }));
    const after = await must(mock.api.tournaments.get({ tournamentId: id }));
    expect(after.categories.map((c) => [c.name, c.feePaise])).toEqual([
      ['Team league', 3_000_000],
      ['Player registration', 300_000],
    ]);
    expect(after.categories[0]?.id).toBe(view.categories[0]?.id);
    expect(after.league?.playerFeePaise).toBe(300_000);
  });
});
