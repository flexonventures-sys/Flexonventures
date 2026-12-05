import { type Alert, AlertIdSchema, type AlertBody, type Match, type Tie } from '../../../contract';

import type { Builder } from './builder';
import { userOf } from './people';

const HOLDING = ['confirmed', 'pending_partner', 'pending_review'];

/**
 * What the demo player (Aarav Sen) follows, and the alerts those follows produced. Every alert here has
 * its event in the seed (C-14): two matches that were moved, entries that close, a tie that was moved.
 */
export function seedAlerts(b: Builder): void {
  const { clock, seed } = b;
  const me = userOf('as');
  const tournament = (id: string) => {
    const found = seed.tournaments.find((t) => t.id === id);
    if (!found) throw new RangeError(`alert seed: no tournament ${id}`);
    return found;
  };
  const kolkata = tournament('kol26');
  const diwali = tournament('diwali');
  const followed = kolkata.categories.filter((c) => c.name === "Men's doubles open" || c.name === "Men's singles").map((c) => c.id);
  seed.follows.push({ userId: me, matchIds: [], tournaments: [{ tournamentId: kolkata.id, categories: followed }, { tournamentId: diwali.id, categories: 'all' }] });

  let count = 0;
  const add = (alert: Omit<Alert, 'id'>) => seed.alerts.push({ id: AlertIdSchema.parse(`alert-${String((count += 1)).padStart(3, '0')}`), ...alert });

  // A match that was moved alerts everyone who follows its category.
  const movedMatches = seed.matches.filter((m): m is Match & { movedFrom: NonNullable<Match['movedFrom']> } => m.movedFrom !== null && followed.includes(m.categoryId));
  for (const match of movedMatches) {
    const slots = { from: { startsAt: match.movedFrom.scheduledAt, court: match.movedFrom.court }, to: { startsAt: match.scheduledAt, court: match.court } };
    const isCourtOnly = match.movedFrom.scheduledAt === match.scheduledAt;
    const body: AlertBody = { kind: isCourtOnly ? 'court_change' : 'schedule_change', matchId: match.id, round: match.round, ...slots };
    add({
      userId: me,
      audience: 'player',
      tournamentId: kolkata.id,
      tournamentName: kolkata.name,
      categoryName: kolkata.categories.find((c) => c.id === match.categoryId)?.name ?? null,
      body,
      link: { type: 'match', matchId: match.id },
      isRead: false,
      createdAt: match.movedFrom.movedAt,
    });
  }

  // Yesterday's reminder that Diwali Doubles Bash closes; the places left are counted from its entries (C-13).
  const taken = seed.entries.filter((e) => e.tournamentId === diwali.id && HOLDING.includes(e.status)).length;
  const places = diwali.categories.reduce((sum, c) => sum + c.maxEntries, 0);
  const closesAt = seed.forms.find((f) => f.tournamentId === diwali.id)?.form.controls.closesAt ?? clock.at(18, '23:59');
  add({
    userId: me,
    audience: 'player',
    tournamentId: diwali.id,
    tournamentName: diwali.name,
    categoryName: null,
    body: { kind: 'entries_closing', closesAt, placesLeft: places - taken },
    link: { type: 'tournament', tournamentId: diwali.id },
    isRead: true,
    createdAt: clock.at(-1, '18:00'),
  });

  // A tie that was moved alerts both owners; its lineup window moved with it.
  const league = tournament('league1');
  for (const tie of seed.ties.filter((t): t is Tie & { movedFrom: NonNullable<Tie['movedFrom']> } => t.movedFrom !== null)) {
    for (const team of seed.teams.filter((t) => t.id === tie.teamAId || t.id === tie.teamBId)) {
      if (!team.owner?.userId) continue;
      add({
        userId: team.owner.userId,
        audience: 'owner',
        tournamentId: league.id,
        tournamentName: league.name,
        categoryName: null,
        body: { kind: 'tie_moved', tieId: tie.id, from: { startsAt: tie.movedFrom.startsAt, court: tie.movedFrom.court }, to: { startsAt: tie.startsAt, court: tie.court } },
        link: { type: 'tie', tieId: tie.id },
        isRead: false,
        createdAt: tie.movedFrom.movedAt,
      });
    }
  }
  seed.alerts.sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt));
}
