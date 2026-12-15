/**
 * A league's team (captain) registration is never public: visitors and players see it as not offered, with no
 * fee or Enter for it, and entering it is refused; only the captain link the organiser shares (its secret key)
 * opens it. A new link makes the old one stop working. The player registration stays public.
 */
import { AARAV, KABIR, createTestMock, draft, must, refusal } from './harness';

const leagueDraft = draft({
  clientId: 'wizard-captain',
  name: 'Captain League',
  type: 'league',
  format: { stage: 'rr_playoffs', groupCount: 1, qualifiersPerGroup: 2, matchMinutes: 30, pointsPerWin: 2, firstMatchTime: '17:00', walkoverAfterMinutes: 10 },
  league: { teamCount: 4, squadMin: 2, squadMax: 6, tieMatches: [{ id: 'md', category: 'mens', players: 2, name: "Men's doubles" }], lineupWindowMinutes: 30, playoffTeamCount: 2 },
  categories: [
    { name: 'Team league', discipline: 'team', eligibility: 'open', maxEntries: 4, feePaise: 3_000_000, feeUnit: 'team' },
    { name: 'Player registration', discipline: 'singles', eligibility: 'open', maxEntries: 40, feePaise: 300_000, feeUnit: 'player' },
  ],
});
const keyOf = (link: string | null | undefined) => new URL(link ?? '', 'https://x.in').searchParams.get('key') ?? '';
const teamEntry = (tournamentId: string, categoryId: string, inviteKey?: string) => ({
  tournamentId,
  categoryId,
  answers: { email: 'c@example.com', gender: 'M', dob: '1990-01-01', dupr: '3.5', city: 'Kolkata', club: 'BC' },
  partner: null,
  wantsPartner: false,
  team: { name: 'Dinkers' },
  acceptsRules: true as const,
  ...(inviteKey === undefined ? {} : { inviteKey }),
});

async function published() {
  const mock = createTestMock();
  await mock.organiser();
  const view = await must(mock.api.tournaments.create(leagueDraft));
  const team = view.categories.find((c) => c.discipline === 'team');
  if (!team) throw new Error('team category');
  return { mock, view, team };
}

describe('the captain link', () => {
  it('gives the organiser a private link with a key, and nobody else', async () => {
    const { mock, view, team } = await published();
    expect(view.links.captain).toBe(`/play/enter/${view.id}?category=${team.id}&key=${keyOf(view.links.captain)}`);
    expect(keyOf(view.links.captain)).toMatch(/^[0-9a-f]{32}$/);
    expect(view.categories.find((c) => c.id === team.id)).toMatchObject({ isOffered: true, isInviteOnly: true });
    mock.as(null);
    const seen = await must(mock.api.tournaments.get({ tournamentId: view.id }));
    expect(seen.links.captain).toBeNull();
  });

  it('hides the team registration from the public page, its list tile and its way in', async () => {
    const { mock, view, team } = await published();
    mock.as(null);
    const seen = await must(mock.api.tournaments.get({ tournamentId: view.id }));
    expect(seen.categories.find((c) => c.id === team.id)).toMatchObject({ isOffered: false, offer: 'closed', isInviteOnly: true });
    expect(seen.share).toMatchObject({ feeFromPaise: 300_000, feeUnit: 'player' });
    expect(seen.action).toMatchObject({ kind: 'enter', feeFromPaise: 300_000, feeUnit: 'player' });
    const tile = (await must(mock.api.tournaments.list({ limit: 50 }))).items.find((t) => t.id === view.id);
    expect(tile?.categories.find((c) => c.id === team.id)?.isOffered).toBe(false);
  });

  it('opens it to whoever has the key, and refuses an entry without it', async () => {
    const { mock, view, team } = await published();
    const key = keyOf(view.links.captain);
    await mock.player(AARAV, 'Aarav Captain');
    expect((await must(mock.api.tournaments.get({ tournamentId: view.id, inviteKey: 'wrong' }))).categories.find((c) => c.id === team.id)?.isOffered).toBe(false);
    expect((await must(mock.api.tournaments.get({ tournamentId: view.id, inviteKey: key }))).categories.find((c) => c.id === team.id)?.isOffered).toBe(true);
    expect(await refusal(mock.api.entries.create(teamEntry(view.id, team.id)))).toMatchObject({ code: 'entries_closed', field: 'inviteKey' });
    expect(await refusal(mock.api.entries.create(teamEntry(view.id, team.id, 'wrong')))).toMatchObject({ code: 'entries_closed', field: 'inviteKey' });
    const made = await must(mock.api.entries.create(teamEntry(view.id, team.id, key)));
    expect(made.entry.teamId).not.toBeNull();
  });

  it('makes a new link that stops the old one; organisers only', async () => {
    const { mock, view, team } = await published();
    const old = keyOf(view.links.captain);
    const renewed = await must(mock.api.tournaments.newCaptainLink({ tournamentId: view.id }));
    const key = keyOf(renewed.links.captain);
    expect(key).not.toBe(old);
    await mock.player(KABIR, 'Kabir Captain');
    expect((await refusal(mock.api.tournaments.newCaptainLink({ tournamentId: view.id }))).code).toBe('forbidden');
    expect((await refusal(mock.api.entries.create(teamEntry(view.id, team.id, old)))).code).toBe('entries_closed');
    await must(mock.api.entries.create(teamEntry(view.id, team.id, key)));
  });

  it('refuses a new captain link for a tournament with no team registration', async () => {
    const mock = createTestMock();
    await mock.organiser();
    expect((await refusal(mock.api.tournaments.newCaptainLink({ tournamentId: 'diwali' }))).code).toBe('invalid_state');
  });
});
