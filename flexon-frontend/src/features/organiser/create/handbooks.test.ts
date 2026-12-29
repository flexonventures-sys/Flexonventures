/**
 * Production: the reference handbooks (Picklebay Zonals, Road to D9, the Turf XL Showdowns, Bounty Bash, Super
 * League, DPL, MPL, PXFC) entered in the Tournament Builder's own draft, published through the API, drawn,
 * scheduled and played to their champions; then random combinations of every builder choice across the six sports.
 * Nothing here is shipped as a template: the values are typed in the test, as an organiser would.
 */
import { RegistrationFormSchema, TournamentDraftSchema, categoryStructure, type SportKey, type StageRules, type TournamentType } from '@/contract';
import { SPORT_KEYS, sportOf } from '@/lib/sports';

import { type TestMock, createTestMock, must } from '../../../api/mock/__tests__/harness';

import { combineCategories, newCategoryItem, withFormat } from './combine';
import { createDraft, draftFromTournament, extraRulesOf, toPayload, validateStep, type CategoryItem, type WizardDraft } from './draft';
import { previewOf } from './preview';

jest.setTimeout(300_000);

const TODAY = '2026-09-30';
let serial = 0;

const base = (type: TournamentType, name: string, sport: SportKey = 'pickleball', change: Partial<WizardDraft> = {}): WizardDraft => {
  const d = createDraft(type, `client-hb-${(serial += 1)}-0001`, TODAY, sport);
  return { ...d, name, venueName: 'Test Arena, Kolkata', startsOn: '2026-10-10', endsOn: '2026-10-11', form: { ...d.form, controls: { ...d.form.controls, opensOn: TODAY, closesOn: '2026-10-08', approval: 'auto' } }, ...change };
};
const cat = (name: string, plays: 'singles' | 'doubles', who: CategoryItem['eligibility'], change: Partial<CategoryItem> = {}, sport: SportKey = 'pickleball'): CategoryItem =>
  newCategoryItem(
    { name, discipline: plays === 'singles' ? 'singles' : who === 'mixed' ? 'mixed' : 'doubles', eligibility: who, feeUnit: plays === 'singles' ? 'player' : 'pair', ceiling: '', minAge: '', maxAge: '', limit: '16', fee: '1000', ...change },
    sport,
    (serial += 1),
  );
const errorsOf = (d: WizardDraft) => [1, 2, 3, 4].flatMap((s) => Object.entries(validateStep(d, s, TODAY)));

async function publish(d: WizardDraft) {
  expect(errorsOf(d)).toEqual([]);
  const mock = createTestMock();
  await mock.organiser();
  const payload = TournamentDraftSchema.parse(toPayload(d));
  const view = await must(mock.api.tournaments.create(payload));
  await must(mock.api.tournaments.update({ tournamentId: view.id, patch: { extraRules: extraRulesOf(d) } }));
  // Everything set survives storage and comes back into the builder as it was.
  const copy = draftFromTournament(view, RegistrationFormSchema.parse(payload.form), 'client-copy-0001');
  const again = toPayload({ ...copy, startsOn: d.startsOn, endsOn: d.endsOn, form: d.form, categories: copy.categories.map((c, i) => ({ ...c, playsOn: view.categories[i]?.playsOn ?? '', earlyUntil: view.categories[i]?.earlyFee?.until ?? '' })) });
  expect(again.categories).toEqual(toPayload(d).categories);
  expect(again.league).toEqual(toPayload(d).league);
  return { mock, view };
}

/** Fills the categories with confirmed entries (made in the store, as hundreds of desk entries would be). */
async function fill(mock: TestMock, tournamentId: string, counts: readonly number[]) {
  const { db, ...rest } = await mock.controls.snapshot.export();
  const player = db.players[0];
  const entry = db.entries.find((e) => e.status === 'confirmed' && !e.teamId);
  const t = db.tournaments.find((x) => x.id === tournamentId);
  if (!player || !entry || !t) throw new Error('the seed has a player and an entry to copy');
  for (const match of db.matches) if (match.status !== 'completed' && match.status !== 'scheduled') Object.assign(match, { status: 'scheduled', startedAt: null, calledAt: null });
  let n = 0;
  t.categories.forEach((c, i) => {
    for (let k = 0; k < (counts[i] ?? 0); k += 1) {
      const ids = Array.from({ length: c.discipline === 'singles' ? 1 : 2 }, () => {
        n += 1;
        const id = `hb-${n}` as typeof player.id;
        db.players.push({ ...player, id, name: `Player ${n}` });
        return id;
      });
      db.entries.push({ ...entry, id: `${tournamentId}-hb${n}` as typeof entry.id, number: entry.number.replace(/\d+$/, String(50000 + n)), tournamentId: t.id, categoryId: c.id, playerIds: ids, createdBy: entry.createdBy, seed: null, checkedInAt: null, partnerInvite: null });
    }
  });
  await mock.controls.snapshot.import({ ...rest, db });
}

const random = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

type M = { id: string; categoryId: string; status: string; round: { kind: string }; rules: { target: number; bestOf: number; scoring: string; goldenPointAt?: number | undefined }; sides: { entryId: string | null }[]; scheduledAt: string };
async function matchesOf(mock: TestMock, tournamentId: string): Promise<M[]> {
  const out: M[] = [];
  let cursor: string | undefined;
  do {
    const page = await must(mock.api.matches.list({ tournamentId, limit: 100, ...(cursor ? { cursor } : {}) }));
    out.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out;
}

/** Closes entries, draws and confirms every category, builds and publishes the schedule. */
async function run(mock: TestMock, tournamentId: string, d: WizardDraft) {
  const { api } = mock;
  await must(api.tournaments.setEntriesClosed({ tournamentId, isClosed: true }));
  const view = await must(api.tournaments.get({ tournamentId }));
  for (const c of view.categories) {
    const s = categoryStructure(view.format, c);
    const plain = s.stage === 'groups' ? s : { ...s, groupCount: 1, qualifiersPerGroup: 1, wildcards: 0 };
    await must(api.draw.generate({ categoryId: c.id, groupCount: plain.groupCount, qualifiersPerGroup: plain.qualifiersPerGroup, ...(plain.wildcards ? { wildcards: plain.wildcards } : {}) }));
    await must(api.draw.confirm({ categoryId: c.id }));
  }
  const draft = await must(api.schedule.build({ tournamentId, firstMatchTime: d.format.firstMatchTime, matchMinutes: d.format.matchMinutes }));
  expect(draft.unscheduled).toEqual([]);
  expect(draft.clashes.filter((c) => c.type === 'court' || c.type === 'participant')).toEqual([]);
  await must(api.schedule.publish({ tournamentId }));
  return view;
}

/** Plays every match (results by walkover, at random) until none can be played; makes the next rounds as it goes. */
async function playAll(mock: TestMock, tournamentId: string, seed = 7) {
  const { api, controls } = mock;
  const next = random(seed);
  await controls.clock.set('2026-10-20T06:00:00.000Z');
  await mock.organiser();
  const view = await must(api.tournaments.get({ tournamentId }));
  const roundsOf = view.categories.filter((c) => categoryStructure(view.format, c).stage === 'rounds');
  for (let guard = 0; guard < 80; guard += 1) {
    const open = (await matchesOf(mock, tournamentId)).filter((m) => m.status === 'scheduled' && m.sides.every((s) => s.entryId));
    for (const m of open) {
      await controls.clock.set(new Date(Math.max(Date.parse('2026-10-20T06:00:00.000Z'), Date.parse(m.scheduledAt) + 3_600_000)).toISOString());
      await mock.organiser();
      await must(api.matches.awardWalkover({ matchId: m.id, winner: next() < 0.5 ? 0 : 1, reason: 'Test result' }));
    }
    let made = 0;
    for (const c of roundsOf) {
      const round = await api.draw.nextRound({ categoryId: c.id });
      if (round.ok) made += 1;
      else if (round.error.params?.reason !== 'complete') throw new Error(`${c.name}: ${round.error.message}`);
    }
    if (open.length === 0 && made === 0) return;
  }
  throw new Error('the tournament never ends');
}

async function champions(mock: TestMock, tournamentId: string) {
  const left = (await matchesOf(mock, tournamentId)).filter((m) => m.status !== 'completed');
  expect(left).toEqual([]);
  const done = await must(mock.api.tournaments.publishResults({ tournamentId }));
  return done.champions;
}
const rulesOf = (ms: readonly M[], categoryId: string, kind: string) => {
  const m = ms.find((x) => x.categoryId === categoryId && x.round.kind === kind);
  return m ? { target: m.rules.target, bestOf: m.rules.bestOf, scoring: m.rules.scoring, golden: m.rules.goldenPointAt ?? null } : null;
};
const one = (target: number, goldenPointAt: number | null = null, scoring?: 'sideout' | 'rally') => ({ target, bestOf: 1, goldenPointAt, ...(scoring ? { scoring } : {}) });
const bestOf3 = { target: 11, bestOf: 3, goldenPointAt: null };

describe('the handbooks, built in the Tournament Builder and played', () => {
  it('Turf XL Doubles Showdown: three DUPR levels on three evenings, 4 groups of 4, final to 15', async () => {
    const levels = combineCategories(['open'], ['doubles'], 'Beginner 3.5, Intermediate 4.0, Open', '');
    expect(levels.map((c) => c.name)).toEqual(['Beginner open doubles', 'Intermediate open doubles', 'Open doubles']);
    const d = base('doubles', 'Doubles Showdown', 'pickleball', {
      startsOn: '2026-10-09',
      endsOn: '2026-10-11',
      courtCount: 6,
      categories: levels.map((c, i) => ({ ...newCategoryItem({ ...c, limit: '16', fee: String(2000 + i * 500) }, 'pickleball', i), minEntries: '16', playsOn: `2026-10-${['09', '10', '11'][i]}`, startsAt: '18:00', endsAt: '22:30', prizes: [{ place: '1st', amount: '10000', note: '' }, { place: '2nd', amount: '6000', note: '' }] })),
      stageRules: { final: one(15) },
      rules: { ...createDraft('doubles', 'client-rules-01', TODAY).rules, target: 11, bestOf: 1 },
    });
    d.format = { ...d.format, groupCount: 4, qualifiersPerGroup: 2, matchMinutes: 20 };
    const { mock, view } = await publish(d);
    expect(view.categories[0]).toMatchObject({ ratingSource: 'dupr', ratingCeiling: 3.5, minEntries: 16, prizes: [{ place: '1st', amountPaise: 1_000_000 }, { place: '2nd', amountPaise: 600_000 }] });
    // The DUPR limit asks every player for the DUPR ID.
    expect((await must(mock.api.tournaments.getForm({ tournamentId: view.id }))).fields.find((f) => f.key === 'dupr')?.state).toBe('required');
    await fill(mock, view.id, [16, 16, 16]);
    await run(mock, view.id, d);
    const ms = await matchesOf(mock, view.id);
    expect(ms).toHaveLength(3 * (24 + 7));
    view.categories.forEach((c, i) => {
      const own = ms.filter((m) => m.categoryId === c.id);
      expect(new Set(own.map((m) => new Date(Date.parse(m.scheduledAt) + 330 * 60_000).toISOString().slice(0, 10)))).toEqual(new Set([`2026-10-${['09', '10', '11'][i]}`]));
      expect(own.map((m) => new Date(Date.parse(m.scheduledAt) + 330 * 60_000).toISOString().slice(11, 16)).sort()[0]).toBe('18:00');
      expect(rulesOf(ms, c.id, 'semi_final')).toMatchObject({ target: 11 });
      expect(rulesOf(ms, c.id, 'final')).toMatchObject({ target: 15 });
    });
    await playAll(mock, view.id);
    expect(await champions(mock, view.id)).toHaveLength(3);
  });

  it('Road to D9: nine categories in one day, golden point until the semi-finals, split-age pairs', async () => {
    const open: StageRules = { quarter_final: one(15, 14), semi_final: bestOf3, final: bestOf3 };
    const at = (startsAt: string) => ({ startsAt, limit: '12' });
    const d = base('doubles', 'Road to D9', 'pickleball', {
      startsOn: '2026-10-11',
      endsOn: '2026-10-11',
      courtCount: 12,
      golden: true,
      goldenAt: '10',
      stageRules: { semi_final: one(11), final: one(11) },
      categories: [
        cat("Intermediate men's doubles", 'doubles', 'men', { ...at('08:45'), ceiling: '4.00' }),
        cat("Intermediate women's doubles", 'doubles', 'women', { ...at('08:45'), ceiling: '4.00' }),
        cat("Beginner men's doubles", 'doubles', 'men', { ...at('10:45'), ceiling: '3.50' }),
        cat('Open mixed doubles', 'doubles', 'mixed', { ...at('10:45'), limit: '8', groups: '2', stageRules: { semi_final: bestOf3, final: bestOf3 } }),
        cat("Open men's doubles", 'doubles', 'men', { ...at('12:45'), stageRules: open }),
        cat("Intermediate men's singles", 'singles', 'men', at('14:45')),
        cat("Beginner men's singles", 'singles', 'men', at('14:45')),
        cat('Split age doubles', 'doubles', 'open', { ...at('16:45'), limit: '16', groups: '4', through: '2', wildcards: '0', pairAge: '35', stageRules: { semi_final: one(15), final: one(15) } }),
      ],
    });
    // 12 entries: three groups of four, the top two and the two best third places go through.
    d.format = { ...d.format, groupCount: 3, qualifiersPerGroup: 2, wildcards: 2, matchMinutes: 20, dayEndsAt: '23:30' };
    d.rules = { ...d.rules, target: 11, bestOf: 1 };
    d.categories = d.categories.map((c) => (c.groups === '2' ? { ...c, wildcards: '0' } : c));
    const { mock, view } = await publish(d);
    await fill(mock, view.id, [12, 12, 12, 8, 12, 12, 12, 16]);
    await run(mock, view.id, d);
    const ms = await matchesOf(mock, view.id);
    const [, , , mixed, men, , , split] = view.categories;
    expect(rulesOf(ms, men!.id, 'group')).toEqual({ target: 11, bestOf: 1, scoring: 'sideout', golden: 10 });
    expect(rulesOf(ms, men!.id, 'quarter_final')).toEqual({ target: 15, bestOf: 1, scoring: 'sideout', golden: 14 });
    expect(rulesOf(ms, men!.id, 'final')).toEqual({ target: 11, bestOf: 3, scoring: 'sideout', golden: null });
    expect(rulesOf(ms, mixed!.id, 'semi_final')).toMatchObject({ bestOf: 3 });
    expect(rulesOf(ms, split!.id, 'final')).toMatchObject({ target: 15, golden: null });
    expect(ms.filter((m) => m.categoryId === men!.id && m.round.kind === 'quarter_final')).toHaveLength(4);
    await playAll(mock, view.id);
    expect(await champions(mock, view.id)).toHaveLength(8);
  });

  it('Picklebay Zonals: groups to 11, last 16 to 15, best-of-three semi-finals, rally divisions, ages on a date', async () => {
    const pro: StageRules = { round_of_16: one(15), quarter_final: one(15), semi_final: bestOf3, third_place: one(15), final: bestOf3 };
    const d = base('doubles', 'Zonals', 'pickleball', {
      startsOn: '2026-10-05',
      endsOn: '2026-10-11',
      courtCount: 8,
      thirdPlace: 'match',
      categories: [
        cat("Pro men's doubles", 'doubles', 'men', { limit: '40', groups: '8', through: '2', stageRules: pro, earlyFee: '850', earlyUntil: '2026-10-02' }),
        cat("Intermediate men's singles", 'singles', 'men', { limit: '32', groups: '8', third: 'none', override: { scoring: 'rally', target: 15, bestOf: 1 }, stageRules: { final: one(21, null, 'rally') }, ceiling: '4.2' }),
        cat("40+ women's doubles", 'doubles', 'women', { limit: '12', groups: '4', minAge: '40', ageOn: '2027-01-01', stageRules: { semi_final: one(15), third_place: one(15), final: one(15) } }),
        cat('50+ doubles', 'doubles', 'open', { limit: '8', groups: '2', minAge: '50' }),
      ],
    });
    d.form = { ...d.form, controls: { ...d.form.controls, closesOn: '2026-10-03' } };
    d.rules = { ...d.rules, target: 11, bestOf: 1 };
    d.format = { ...d.format, matchMinutes: 20 };
    const { mock, view } = await publish(d);
    expect(view.categories[0]).toMatchObject({ feePaise: 100_000, feeNowPaise: 85_000 });
    await fill(mock, view.id, [40, 32, 12, 8]);
    await run(mock, view.id, d);
    const ms = await matchesOf(mock, view.id);
    const [p, inter] = view.categories;
    expect(ms.filter((m) => m.categoryId === p!.id && m.round.kind === 'knockout')).toHaveLength(8);
    expect(rulesOf(ms, p!.id, 'knockout')).toMatchObject({ target: 15 });
    expect(rulesOf(ms, p!.id, 'semi_final')).toMatchObject({ target: 11, bestOf: 3 });
    expect(rulesOf(ms, inter!.id, 'group')).toMatchObject({ target: 15, scoring: 'rally' });
    expect(rulesOf(ms, inter!.id, 'final')).toMatchObject({ target: 21, scoring: 'rally' });
    const bracket = await must(mock.api.draw.getBracket({ categoryId: p!.id }));
    expect(bracket.thirdPlace).not.toBeNull();
    await playAll(mock, view.id);
    expect(await champions(mock, view.id)).toHaveLength(4);
  });

  it('Super League: divisions of ten, everyone plays nine, the top two meet in the final', async () => {
    const d = base('doubles', 'Super League', 'pickleball', {
      startsOn: '2026-10-09',
      endsOn: '2026-10-18',
      courtCount: 6,
      categories: ['Div 1', 'Div 2'].flatMap((x) => [cat(`Men singles ${x}`, 'singles', 'men', { limit: '10', ceiling: '4.49' }), cat(`Men doubles ${x}`, 'doubles', 'men', { limit: '10' })]),
    });
    d.format = { ...d.format, groupCount: 1, qualifiersPerGroup: 2, matchMinutes: 20, firstMatchTime: '16:30' };
    const { mock, view } = await publish(d);
    await fill(mock, view.id, [10, 10, 10, 10]);
    await run(mock, view.id, d);
    expect(await matchesOf(mock, view.id)).toHaveLength(4 * 46);
    await playAll(mock, view.id);
    expect(await champions(mock, view.id)).toHaveLength(4);
  });

  it('Bounty Bash: a re-entry bracket as its own category, win bounties in the prize table', async () => {
    const d = base('doubles', 'Bounty Bash', 'pickleball', {
      courtCount: 6,
      stageRules: { final: one(15) },
      categories: [
        cat('Beginner doubles', 'doubles', 'open', { ceiling: '3.5', prizes: [{ place: 'Winner', amount: '6000', note: '' }, { place: 'Each quarter-final won', amount: '500', note: 'bounty' }] }),
        cat('Beginner re-entry', 'doubles', 'open', { limit: '8', groups: '2', startsAt: '15:00', playsOn: '2026-10-11' }),
      ],
    });
    d.format = { ...d.format, groupCount: 4, matchMinutes: 20 };
    const { mock, view } = await publish(d);
    await fill(mock, view.id, [16, 8]);
    await run(mock, view.id, d);
    await playAll(mock, view.id);
    expect(await champions(mock, view.id)).toHaveLength(2);
  });

  it('PXFC: 24 teams, six groups, a Super 12 for the Gold and the Silver Cup with a tag match only there', async () => {
    const d = base('league', 'Friendship Cup', 'pickleball', { startsOn: '2026-10-05', endsOn: '2026-10-11', courtCount: 8 });
    const league = d.league!;
    d.league = {
      ...league,
      teamCount: 24,
      fee: '40000',
      playerFee: '3500',
      squadMin: '8',
      squadMax: '8',
      tiered: true,
      tierRows: [{ name: 'A+/A', count: '1' }, { name: 'B+/B', count: '3' }, { name: 'C+/C', count: '4' }],
      customTies: [
        ...['AB', 'BC', 'BC', 'CC'].map((tiers, i) => ({ id: `d${i + 1}`, name: `Doubles ${i + 1}`, category: 'open' as const, players: 2 as const, tiers })),
        { id: 'tag', name: 'Tag match', category: 'open' as const, players: 2 as const, tiers: '', target: '21', scoring: 'rally' as const, stages: ['second_group' as const] },
        // "A decider match, if needed": a fifth match in the playoffs, played only when a tie stands at 2-2.
        { id: 'decider', name: 'Decider', category: 'open' as const, players: 2 as const, tiers: '', stages: ['playoffs' as const] },
      ],
      stopAtMajority: true,
      groupCount: 6,
      playoffPlan: 'second_groups',
      secondThrough: 2,
      secondGroups: 4,
      secondSilver: true,
      pointsBasis: 'match',
      matchWin: '1',
      sweepBonus: '1',
      trump: '1',
      mixedAdvantage: '4',
    };
    d.form = { ...d.form, controls: { ...d.form.controls, closesOn: '2026-10-03' } };
    d.leaguePrizes = [{ place: 'Gold Cup winners', amount: '200000', note: 'and ₹14,000 a player' }];
    d.format = { ...d.format, stage: 'rr_playoffs', matchMinutes: 15, firstMatchTime: '09:00' };
    d.rules = { ...d.rules, target: 11, bestOf: 1 };
    d.stageRules = { semi_final: one(15), final: one(15) };
    const { mock, view } = await publish(d);
    const { api, controls } = mock;
    for (let i = 1; i <= 24; i += 1) await must(api.teams.create({ tournamentId: view.id, name: `Team ${i}`, owner: null }));
    await must(api.tournaments.setEntriesClosed({ tournamentId: view.id, isClosed: true }));
    expect(await must(api.teams.generateTies({ tournamentId: view.id }))).toHaveLength(36);
    const ties = async () => {
      const first = await must(api.teams.listTies({ tournamentId: view.id, limit: 100 }));
      return first.items;
    };
    await controls.clock.set('2026-10-25T06:00:00.000Z');
    await mock.organiser();
    const next = random(3);
    const playTies = async (stages: readonly string[]) => {
      for (const tie of (await ties()).filter((t) => stages.includes(t.stage) && t.status !== 'completed')) {
        for (const matchId of tie.matchIds) {
          // A playoff tie ends once it is won: what is left of it is taken off.
          if (!(await api.matches.get({ matchId })).ok) break;
          await must(api.matches.awardWalkover({ matchId, winner: next() < 0.5 ? 0 : 1, reason: 'Test result' }));
        }
      }
    };
    await playTies(['round_robin']);
    const made = await must(api.teams.generatePlayoffs({ tournamentId: view.id }));
    // Two cups, each: four groups of three (12 ties), two semi-finals and a final.
    expect(made).toHaveLength(2 * 15);
    const second = made.filter((t) => t.stage === 'second_group');
    expect(second).toHaveLength(24);
    expect(second.every((t) => t.teamAId && t.teamBId && t.matchIds.length === 5)).toBe(true);
    // Gold holds each group's first two, Silver its next two; nobody is in both.
    const gold = new Set(second.filter((t) => t.cup === 'gold').flatMap((t) => [t.teamAId, t.teamBId]));
    const silver = new Set(second.filter((t) => t.cup === 'silver').flatMap((t) => [t.teamAId, t.teamBId]));
    expect([gold.size, silver.size, [...gold].filter((x) => silver.has(x)).length]).toEqual([12, 12, 0]);
    const tag = await must(api.matches.get({ matchId: second[0]!.matchIds[4]! }));
    expect(tag.rules).toMatchObject({ target: 21, scoring: 'rally', bestOf: 1 });
    await playTies(['second_group']);
    const table = await must(api.teams.getTable({ tournamentId: view.id }));
    expect(table.secondGroups).toHaveLength(8);
    const semis = (await ties()).filter((t) => t.stage === 'semi_final');
    expect(semis).toHaveLength(4);
    expect(semis.every((t) => t.teamAId && t.teamBId && t.matchIds.length === 5)).toBe(true);
    expect((await must(api.matches.get({ matchId: semis[0]!.matchIds[0]! }))).rules.target).toBe(15);
    await playTies(['semi_final']);
    await playTies(['final']);
    await must(api.schedule.publish({ tournamentId: view.id }));
    expect((await must(api.tournaments.publishResults({ tournamentId: view.id }))).champions).toHaveLength(1);
  });
});

/** Every builder choice, picked at random for a sport; the pick must publish, draw, schedule and finish. */
function randomDraft(sport: SportKey, seed: number): { d: WizardDraft; counts: number[] } {
  const next = random(seed);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const p = sportOf(sport);
  const d = base('doubles', `${sport} mix ${seed}`, sport, { endsOn: '2026-10-14', courtCount: 12 });
  d.format = { ...d.format, stage: pick(['rr', 'ko', 'groups'] as const), groupCount: pick([1, 2, 3, 4, 5, 6]), qualifiersPerGroup: pick([1, 2, 3]), wildcards: pick([0, 0, 1, 2]), matchMinutes: 30, dayEndsAt: '23:30' };
  d.format.wildcards = Math.min(d.format.wildcards ?? 0, d.format.groupCount);
  d.thirdPlace = pick(['none', 'match', 'consolation'] as const);
  d.rules = { ...d.rules, target: pick(p.targets), bestOf: pick(p.bestOf) };
  if (next() < 0.7) d.stageRules = { semi_final: { target: pick(p.targets), bestOf: pick(p.bestOf) }, final: { target: pick(p.targets), bestOf: pick(p.bestOf), ...(p.golden === 'none' ? {} : { goldenPointAt: null }) } };
  const made = combineCategories(pick([['men'], ['women', 'open'], ['mixed', 'men']] as const), p.hasSingles ? pick([['singles'], ['doubles'], ['singles', 'doubles']] as const) : ['doubles'], pick(['', 'Beginner 3.5, Open']), pick(['', '35+']));
  const chosen = made.slice(0, 3);
  // Room for a group of (through + 1) in every group.
  const size = Math.max(6, d.format.groupCount * (d.format.qualifiersPerGroup + 1));
  d.categories = (chosen.length ? chosen : combineCategories(['open'], ['doubles'], '', '')).map((c, i) => {
    const item = newCategoryItem({ ...c, limit: String(size), fee: '500' }, sport, i);
    return next() < 0.35 ? withFormat(item, pick(p.formats)) : item;
  });
  return { d, counts: d.categories.map(() => size) };
}

describe('random combinations across the six sports', () => {
  it.each(SPORT_KEYS.flatMap((sport) => [11, 22, 33, 44, 55, 66].map((seed) => [sport, seed] as const)))('%s, mix %i publishes, draws, schedules and finishes', async (sport, seed) => {
    const { d, counts } = randomDraft(sport, seed * 97 + SPORT_KEYS.indexOf(sport));
    const { mock, view } = await publish(d);
    expect(view.sport).toBe(sport);
    await fill(mock, view.id, counts);
    // Partner formats need four players; six are always there.
    await run(mock, view.id, d);
    await playAll(mock, view.id, seed);
    expect((await champions(mock, view.id)).length).toBe(d.categories.length);
    // The preview counted the same matches the draw made, for every category drawn at once.
    if (d.categories.every((c) => !c.formatId)) expect(previewOf(d).matches).toBe((await matchesOf(mock, view.id)).length);
  });
});
