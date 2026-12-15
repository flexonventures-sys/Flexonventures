import type { Category, Discipline, Eligibility, EntryId, ScoringRules } from '../../../contract';

import { type Builder, cid, DOUBLES_RULES, placeInSlots, ROUND_ROBIN, SINGLES_RULES, tid } from './builder';
import { VENUE_TIME_ZONE } from './clock';
import { entryForm } from './forms';

type CategorySpec = [key: string, name: string, discipline: Discipline, eligibility: Eligibility, rules: ScoringRules, entries: string[][]];

/**
 * A completed tournament, kept small: each category is one group of four in finishing order, then a final
 * between the top two, which the first entry won. The champions are the prototype's.
 */
function seedCompleted(b: Builder, spec: { id: string; name: string; firstDay: number; courtCount: number; categories: CategorySpec[] }): void {
  const { clock, seed } = b;
  const T = tid(spec.id);
  const lastDay = spec.firstDay + 2;
  const categories = spec.categories.map(([key, name, discipline, eligibility, rules]): Category => ({
    id: cid(`${spec.id}-${key}`),
    tournamentId: T,
    name,
    discipline,
    eligibility,
    maxEntries: 24,
    feePaise: 140_000,
    feeUnit: discipline === 'singles' ? 'player' : 'pair',
    isOffered: true,
    rules,
  }));
  seed.forms.push({
    tournamentId: T,
    form: entryForm('doubles', {
      opensAt: clock.at(spec.firstDay - 41, '09:00'),
      closesAt: clock.at(spec.firstDay - 10, '23:59'),
      closedByOrganiserAt: null,
      approval: 'auto',
      whenFull: 'waitlist',
      collectsFee: true,
      refundPolicy: 'until_close',
      allowsPartnerRequests: true,
      partnerHoldHours: 48,
    }),
  });

  let made = 0;
  const groups = spec.categories.map(([, , , , , entries], c) =>
    entries.map((players): EntryId => {
      made += 1;
      const category = categories[c];
      if (!category) throw new RangeError('history seed: no such category');
      return b.addEntry({ tournamentId: T, category, players, made: [spec.firstDay - 35 + made, '19:00'] });
    }),
  );
  let number = 0;
  let scoreSeed = spec.firstDay * -1;
  const play = (day: number, fixtures: { category: Category; g: EntryId[]; i: number; j: number; isFinal: boolean }[]) =>
    placeInSlots(
      fixtures.map((f) => ({ ...f, players: [...(b.entryPlayers.get(f.g[f.i] ?? ('' as EntryId)) ?? []), ...(b.entryPlayers.get(f.g[f.j] ?? ('' as EntryId)) ?? [])] })),
      clock.ms(day, '09:00'),
      45,
      spec.courtCount,
    ).forEach((f) =>
      b.addMatch({
        id: `${spec.id}-m${String((number += 1)).padStart(2, '0')}`,
        tournamentId: T,
        category: f.category,
        round: f.isFinal ? { kind: 'final', group: null, number: null } : { kind: 'group', group: 0, number: null },
        bracketMatchId: f.isFinal ? 'r1m1' : undefined,
        court: f.court,
        startMs: f.startMs,
        sides: [
          { entryId: f.g[f.i] ?? null, source: f.isFinal ? { type: 'group', group: 0, position: f.i + 1 } : undefined },
          { entryId: f.g[f.j] ?? null, source: f.isFinal ? { type: 'group', group: 0, position: f.j + 1 } : undefined },
        ],
        // The better-placed entry won; the final went to the champion.
        play: { state: 'done', games: b.scoreline(f.i < f.j ? 0 : 1, f.category.rules, (scoreSeed += 1)) },
        slotMinutes: 45,
      }),
    );
  const round = (r: number) =>
    categories.flatMap((category, c) => (ROUND_ROBIN[4]?.[r] ?? []).map(([i, j]) => ({ category, g: groups[c] ?? [], i, j, isFinal: false })));
  play(spec.firstDay, [...round(0), ...round(1)]);
  play(spec.firstDay + 1, round(2));
  play(lastDay, categories.map((category, c) => ({ category, g: groups[c] ?? [], i: 0, j: 1, isFinal: true })));

  categories.forEach((category, c) => {
    seed.draws.push({
      tournamentId: T,
      categoryId: category.id,
      groupCount: 1,
      qualifiersPerGroup: 2,
      groups: [groups[c] ?? []],
      manualOrder: [],
      status: 'confirmed',
      generatedAt: clock.at(spec.firstDay - 9, '11:00'),
      confirmedAt: clock.at(spec.firstDay - 8, '17:30'),
    });
  });
  seed.tournaments.push({
    id: T,
    name: spec.name,
    sport: 'pickleball',
    type: 'doubles',
    status: 'completed',
    venue: { name: 'Flexon Arena, Salt Lake', timeZone: VENUE_TIME_ZONE },
    courtCount: spec.courtCount,
    startsOn: clock.day(spec.firstDay),
    endsOn: clock.day(lastDay),
    // D-C5: one group of four and a final, where the prototype's config says four groups.
    format: { stage: 'groups', groupCount: 1, qualifiersPerGroup: 2, matchMinutes: 30, pointsPerWin: 2, firstMatchTime: '09:00', walkoverAfterMinutes: 10 },
    league: null,
    categories,
    extraRules: [],
    champions: categories.map((category, c) => {
      const entryId = groups[c]?.[0];
      if (!entryId) throw new RangeError('history seed: a category has no entries');
      return { categoryId: category.id, entryId, playerIds: b.entryPlayers.get(entryId) ?? [], teamId: null };
    }),
    coverPhotoId: null,
    galleryIds: [],
    promoVideo: null,
    isFeatured: false,
    publishedAt: clock.at(spec.firstDay - 45, '10:00'),
    schedulePublishedAt: clock.at(spec.firstDay - 6, '18:00'),
    resultsPublishedAt: clock.at(lastDay, '18:00'),
    createdAt: clock.at(spec.firstDay - 46, '16:00'),
    updatedAt: clock.at(lastDay, '18:00'),
  });
  b.addAudit({ at: clock.at(spec.firstDay - 45, '10:00'), action: 'tournament_publish', tournamentId: T });
  b.addAudit({ at: clock.at(lastDay, '18:00'), action: 'results_publish', tournamentId: T });
}

/** Summer Slam 2026 (12 to 14 Jun against a 30 Sep matchday) and Flexon Invitational 2025 (5 to 7 Dec 2025). */
export function seedHistory(b: Builder): void {
  seedCompleted(b, {
    id: 'summer',
    name: 'Summer Slam 2026',
    firstDay: -110,
    courtCount: 4,
    categories: [
      ['md', "Men's doubles open", 'doubles', 'men', DOUBLES_RULES, [['vr', 'an'], ['as', 'km'], ['nb', 'dm'], ['rd', 'aj']]],
      ['wd', "Women's doubles", 'doubles', 'women', DOUBLES_RULES, [['rk', 'ab'], ['ts', 'mi'], ['ir', 'sq'], ['kp', 'pg']]],
      ['xd', 'Mixed doubles open', 'mixed', 'mixed', DOUBLES_RULES, [['rd', 'ir'], ['aj', 'kp'], ['km', 'ts'], ['an', 'mi']]],
      ['ms', "Men's singles", 'singles', 'men', SINGLES_RULES, [['nb'], ['rd'], ['dm'], ['as']]],
    ],
  });
  seedCompleted(b, {
    id: 'inv25',
    name: 'Flexon Invitational 2025',
    firstDay: -299,
    courtCount: 3,
    categories: [
      ['md', "Men's doubles open", 'doubles', 'men', DOUBLES_RULES, [['as', 'km'], ['vr', 'an'], ['nb', 'dm'], ['rd', 'aj']]],
      ['wd', "Women's doubles", 'doubles', 'women', DOUBLES_RULES, [['rk', 'ab'], ['ts', 'mi'], ['ir', 'sq'], ['kp', 'pg']]],
      ['xd', 'Mixed doubles open', 'mixed', 'mixed', DOUBLES_RULES, [['vr', 'ir'], ['rd', 'rk'], ['aj', 'kp'], ['km', 'ts']]],
    ],
  });
}
