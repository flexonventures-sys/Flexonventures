import { type Category, type CourtNumber, DeviceIdSchema, type Discipline, type Eligibility, type EntryId, type Pair, type Round, type ScoringRules, type SlotSource } from '../../../contract';

import { type Builder, cid, DOUBLES_RULES, type MatchPlay, placeInSlots, ROUND_ROBIN, SINGLES_RULES, type SideSpec, tid } from './builder';
import { iso, VENUE_TIME_ZONE } from './clock';
import { entryForm } from './forms';

const T = tid('kol26');
const MINUTE = 60_000;
/** The tournament's match length: one slot on a court. */
const SLOT_MINUTES = 30;

const group = (g: number): Round => ({ kind: 'group', group: g, number: null });
const quarter = (n: number): Round => ({ kind: 'quarter_final', group: null, number: n });
const semi = (n: number): Round => ({ kind: 'semi_final', group: null, number: n });
const FINAL: Round = { kind: 'final', group: null, number: null };
const fromGroup = (g: number, position: number): SlotSource => ({ type: 'group', group: g, position });
const winnerOf = (bracketMatchId: string): SlotSource => ({ type: 'winner', matchId: bracketMatchId });

type Cell = [time: string, court: CourtNumber];
/** Free court slots of today's morning, in time order: with the five fixed results they make the 19 played. */
const MORNING: Cell[] = [
  ['09:00', 1], ['09:00', 2], ['09:00', 3], ['09:30', 3],
  ['10:00', 1], ['10:00', 2], ['10:00', 4],
  ['10:30', 1], ['10:30', 2], ['10:45', 3],
  ['11:00', 1], ['11:00', 2], ['11:00', 4], ['11:15', 3],
];
/**
 * Free court slots after 12:30 PM. Court 3 has nothing before m107 at 2:00 PM, and Court 4 is the league
 * tie's from 3:00 to 5:00 PM (D-C4).
 */
const AFTERNOON: Cell[] = [
  ['13:00', 1], ['13:00', 4], ['13:30', 1], ['13:30', 4],
  ['14:00', 1], ['14:00', 2], ['14:00', 4],
  ['14:30', 2], ['14:30', 3], ['14:30', 4], ['15:00', 3],
  ['15:30', 1], ['15:30', 2], ['15:30', 3],
  ['16:00', 1], ['16:00', 2], ['16:00', 3],
  ['16:30', 1], ['16:30', 2], ['16:30', 3],
  ['17:00', 1], ['17:00', 2], ['17:00', 4],
];

/**
 * Kolkata Open 2026: live, day 3 of 4, four courts, groups then knockout. Rebuilt as entries with one pair
 * per player per category (C-16); the prototype's match ids, live scores and visible results are kept where
 * they are possible (D-C5 lists what moved). Today holds 42 matches, 19 of them played at the snapshot.
 */
export function seedKolkata(b: Builder): void {
  const { clock, seed } = b;
  const category = (key: string, name: string, discipline: Discipline, eligibility: Eligibility, rules: ScoringRules): Category => ({
    id: cid(`kol26-${key}`),
    tournamentId: T,
    name,
    discipline,
    eligibility,
    maxEntries: 24,
    feePaise: 140_000,
    feeUnit: discipline === 'singles' ? 'player' : 'pair',
    isOffered: true,
    rules,
  });
  const md = category('md', "Men's doubles open", 'doubles', 'men', DOUBLES_RULES);
  const wd = category('wd', "Women's doubles", 'doubles', 'women', DOUBLES_RULES);
  const xd = category('xd35', 'Mixed doubles 3.5', 'mixed', 'mixed', DOUBLES_RULES);
  const ms = category('ms', "Men's singles", 'singles', 'men', SINGLES_RULES);

  seed.tournaments.push({
    id: T,
    name: 'Kolkata Open 2026',
    sport: 'pickleball',
    type: 'doubles',
    status: 'live',
    venue: { name: 'Flexon Arena, Salt Lake', timeZone: VENUE_TIME_ZONE },
    courtCount: 4,
    startsOn: clock.day(-2),
    endsOn: clock.day(1),
    format: { stage: 'groups', groupCount: 4, qualifiersPerGroup: 2, matchMinutes: SLOT_MINUTES, pointsPerWin: 2, firstMatchTime: '09:00', walkoverAfterMinutes: 10 },
    league: null,
    categories: [md, wd, xd, ms],
    extraRules: [{ label: 'Paddles', text: 'Approved paddles only, checked before play' }],
    champions: [],
    coverPhotoId: null,
    galleryIds: [],
    promoVideo: null,
    isFeatured: false,
    publishedAt: clock.at(-45, '10:00'),
    schedulePublishedAt: clock.at(-6, '18:00'),
    resultsPublishedAt: null,
    createdAt: clock.at(-46, '16:00'),
    updatedAt: clock.at(-6, '18:00'),
  });
  seed.forms.push({
    tournamentId: T,
    form: entryForm('doubles', {
      opensAt: clock.at(-41, '09:00'),
      closesAt: clock.at(-10, '23:59'),
      closedByOrganiserAt: null,
      approval: 'auto',
      whenFull: 'waitlist',
      collectsFee: true,
      refundPolicy: 'until_close',
      allowsPartnerRequests: true,
      partnerHoldHours: 48,
    }),
  });
  b.addAudit({ at: clock.at(-45, '10:00'), action: 'tournament_publish', tournamentId: T });
  b.addAudit({ at: clock.at(-10, '23:59'), action: 'entries_close', by: 'system', tournamentId: T });

  // Four groups a category, each in finishing order where the group is over: the first two go through.
  let made = 0;
  const enter = (cat: Category, players: string[]): EntryId => {
    made += 1;
    // Two entries were paid at the desk; everyone else paid online.
    return b.addEntry({ tournamentId: T, category: cat, players, made: [-40 + (made % 28), `${10 + (made % 9)}:${made % 2 ? '15' : '40'}`], paid: made % 19 === 0 ? 'desk' : 'online' });
  };
  const groupsOf = (cat: Category, groups: string[][][]) => groups.map((g) => g.map((players) => enter(cat, players)));
  const mdGroups = groupsOf(md, [
    [['as', 'km'], ['rd', 'aj'], ['arnab-ghosh', 'sourav-dutta']],
    [['nb', 'dm'], ['vr', 'an'], ['joy-paul', 'ritwik-sarkar']],
    [['rahul-chatterjee', 'sayan-dey'], ['anirban-mitra', 'debojit-sen'], ['karan-bhatt', 'nikhil-lal']],
    [['subho-basu', 'tanmoy-kar'], ['abhishek-sinha', 'pritam-nag'], ['suman-saha', 'bikram-pal']],
  ]);
  // Roy / Qureshi and Pillai / Gupta went out in their groups: the prototype had them in quarter-final 4
  // at 1:15 PM, 45 minutes after Qureshi and Pillai start their mixed match on Court 4 (D-C5).
  const wdGroups = groupsOf(wd, [
    [['shreya-ray', 'diya-bose'], ['payel-mukherjee', 'rimi-ganguly'], ['sneha-banik', 'ankita-majumdar']],
    [['trisha-dasgupta', 'aditi-roy'], ['zoya-khan', 'farah-ahmed'], ['neha-agarwal', 'priya-jalan']],
    [['rk', 'ab'], ['lakshmi-reddy', 'divya-menon'], ['kp', 'pg']],
    [['mou-chakraborty', 'riddhi-biswas'], ['ts', 'mi'], ['ir', 'sq']],
  ]);
  // "Qureshi / Gupta" is Sana Qureshi with Rohit Gupta: a mixed pair is one man and one woman (C-16).
  const xdGroups = groupsOf(xd, [
    [['rd', 'ir'], ['sq', 'rohit-gupta'], ['dm', 'ab'], ['aj', 'kp']],
    [['arnab-ghosh', 'shreya-ray'], ['sourav-dutta', 'payel-mukherjee'], ['joy-paul', 'rimi-ganguly'], ['ritwik-sarkar', 'sneha-banik']],
    [['varun-reddy', 'diya-bose'], ['harsh-jalan', 'trisha-dasgupta'], ['pranav-menon', 'aditi-roy'], ['sagar-biswas', 'ankita-majumdar']],
    [['tushar-ganguly', 'neha-agarwal'], ['mohit-sharma', 'priya-jalan'], ['deep-majumdar', 'isha-sharma'], ['kunal-shaw', 'tania-sen']],
  ]);
  const msGroups = groupsOf(ms, [
    [['anirban-mitra'], ['subho-basu'], ['rahul-chatterjee'], ['abhishek-sinha']],
    [['nb'], ['rd'], ['dm'], ['aj']],
    [['karan-bhatt'], ['nikhil-lal'], ['suman-saha'], ['bikram-pal']],
    [['aman-verma'], ['siddharth-roy'], ['yash-agarwal'], ['imran-khan']],
  ]);

  for (const [cat, groups] of [[md, mdGroups], [wd, wdGroups], [xd, xdGroups], [ms, msGroups]] as const) {
    seed.draws.push({
      tournamentId: T,
      categoryId: cat.id,
      groupCount: 4,
      qualifiersPerGroup: 2,
      groups,
      manualOrder: [],
      status: 'confirmed',
      generatedAt: clock.at(-9, '11:00'),
      confirmedAt: clock.at(-8, '17:30'),
    });
    b.addAudit({ at: clock.at(-8, '17:30'), action: 'draw_confirm', tournamentId: T, after: { category: cat.name } });
  }
  b.addAudit({ at: clock.at(-6, '18:00'), action: 'schedule_publish', tournamentId: T });

  let number = 0;
  const nextId = () => `m${String((number += 1)).padStart(3, '0')}`;
  type Fixture = { cat: Category; round: Round; a: EntryId; b: EntryId; games: Pair[]; players: string[] };
  let fixtureCount = 0;
  /**
   * A group match between two positions of its group. Every other match lists the pair the other way round,
   * so side A does not always win; `games` is the score when it is played: the better-placed entry wins.
   */
  const fixture = (cat: Category, g: number, entries: EntryId[], first: number, second: number): Fixture => {
    fixtureCount += 1;
    const [i, j] = fixtureCount % 2 === 0 ? [second, first] : [first, second];
    const [a, bEntry] = [entries[i], entries[j]];
    if (!a || !bEntry) throw new RangeError('kol26 seed: no such entry in the group');
    return {
      cat,
      round: group(g),
      a,
      b: bEntry,
      games: b.scoreline(i < j ? 0 : 1, cat.rules, fixtureCount),
      players: [...(b.entryPlayers.get(a) ?? []), ...(b.entryPlayers.get(bEntry) ?? [])],
    };
  };
  /** The matches of one round of a group of four, as the draw engine orders them. */
  const roundOf = (cat: Category, groups: EntryId[][], g: number, r: number): Fixture[] =>
    (ROUND_ROBIN[4]?.[r] ?? []).map(([i, j]) => fixture(cat, g, groups[g] ?? [], i, j));
  const addPlayed = (fixtures: Fixture[], day: number) =>
    placeInSlots(fixtures, clock.ms(day, '09:00'), 45, 4).forEach((f) =>
      b.addMatch({ id: nextId(), tournamentId: T, category: f.cat, round: f.round, court: f.court, startMs: f.startMs, sides: [{ entryId: f.a }, { entryId: f.b }], play: { state: 'done', games: f.games }, slotMinutes: 45 }),
    );

  // Day 1: every group match of both doubles categories (groups of three).
  const dayOne: Fixture[] = [];
  (ROUND_ROBIN[3] ?? []).forEach((round) => {
    for (const [cat, groups] of [[md, mdGroups], [wd, wdGroups]] as const) {
      groups.forEach((entries, g) => round.forEach(([i, j]) => dayOne.push(fixture(cat, g, entries, i, j))));
    }
  });
  addPlayed(dayOne, -2);

  // Day 2: three matches each of mixed Group A and singles Group B, as the prototype's table implies, and
  // round 1 of mixed Groups B and C and singles Groups A and C.
  const xdA = xdGroups[0] ?? [];
  const msB = msGroups[1] ?? [];
  addPlayed(
    [
      fixture(xd, 0, xdA, 0, 1), fixture(ms, 1, msB, 2, 3), // Das / Roy beat Qureshi / Gupta; Malhotra beat Jain
      fixture(xd, 0, xdA, 2, 3), fixture(ms, 1, msB, 0, 2), // Malhotra / Bose beat Jain / Pillai; Banerjee beat Malhotra
      fixture(xd, 0, xdA, 1, 2), fixture(ms, 1, msB, 1, 3), // Qureshi / Gupta beat Malhotra / Bose; Das beat Jain
      ...roundOf(xd, xdGroups, 1, 0), ...roundOf(xd, xdGroups, 2, 0), ...roundOf(ms, msGroups, 0, 0), ...roundOf(ms, msGroups, 2, 0),
    ],
    -1,
  );

  // Day 3, today, as the prototype shows it at 12:06 PM.
  const entry = (groups: EntryId[][], g: number, position: number): EntryId => {
    const found = groups[g]?.[position - 1];
    if (!found) throw new RangeError('kol26 seed: no such qualifier');
    return found;
  };
  /** A knockout side whose group is over: the entry, and where it came from. */
  const qualifier = (groups: EntryId[][], g: number, position: number): SideSpec => ({ entryId: entry(groups, g, position), source: fromGroup(g, position) });
  /** Everyone with a match today and when, so that no generated match puts a player on two courts. */
  const booked: { players: string[]; startMs: number }[] = [];
  const isFree = (players: string[], startMs: number) =>
    booked.every((x) => Math.abs(x.startMs - startMs) >= SLOT_MINUTES * MINUTE || !x.players.some((p) => players.includes(p)));
  const today = (id: string, cat: Category, round: Round, court: CourtNumber, time: string, sides: [SideSpec, SideSpec], play: MatchPlay, extra: { bracketMatchId?: string; movedFrom?: [time: string, court: CourtNumber, movedAt: string] } = {}) => {
    booked.push({ players: sides.flatMap((s) => (s.entryId ? (b.entryPlayers.get(s.entryId) ?? []) : [])), startMs: clock.ms(0, time) });
    return b.addMatch({
      id,
      tournamentId: T,
      category: cat,
      round,
      court,
      startMs: clock.ms(0, time),
      sides,
      play,
      bracketMatchId: extra.bracketMatchId,
      movedFrom: extra.movedFrom ? { scheduledAt: clock.at(0, extra.movedFrom[0]), court: extra.movedFrom[1], movedAt: clock.at(0, extra.movedFrom[2]) } : null,
      slotMinutes: SLOT_MINUTES,
    });
  };
  const xdSide = (position: number): SideSpec => ({ entryId: entry(xdGroups, 0, position) });
  const msSide = (position: number): SideSpec => ({ entryId: entry(msGroups, 1, position) });

  today('m091', md, quarter(2), 1, '09:30', [qualifier(mdGroups, 2, 1), qualifier(mdGroups, 3, 2)], { state: 'done', games: [[11, 4], [9, 11], [11, 8]] }, { bracketMatchId: 'r1m2' });
  today('m092', wd, quarter(1), 2, '09:30', [qualifier(wdGroups, 0, 1), qualifier(wdGroups, 1, 2)], { state: 'done', games: [[11, 6], [11, 3]] }, { bracketMatchId: 'r1m1' });
  today('m090', xd, group(0), 4, '09:30', [xdSide(1), xdSide(4)], { state: 'done', games: [[11, 7], [11, 9]] });
  today('m093', ms, group(1), 3, '10:15', [msSide(1), msSide(2)], { state: 'done', games: [[15, 12]] });
  today('m109', wd, quarter(3), 4, '10:30', [qualifier(wdGroups, 1, 1), qualifier(wdGroups, 0, 2)], { state: 'done', games: [[11, 9], [7, 11], [11, 6]] }, { bracketMatchId: 'r1m3' });
  // The three live matches, with the prototype's own rally sequences (audit section 4).
  today('m101', md, quarter(1), 1, '11:30', [qualifier(mdGroups, 0, 1), qualifier(mdGroups, 1, 2)], { state: 'live', rallies: '001001010101010110010110100100000010000101011101111001' }, { bracketMatchId: 'r1m1' });
  today('m102', wd, quarter(2), 2, '11:45', [qualifier(wdGroups, 2, 1), qualifier(wdGroups, 3, 2)], { state: 'live', rallies: '00100000011111000' }, { bracketMatchId: 'r1m2' });
  today('m103', ms, group(1), 3, '11:50', [msSide(2), msSide(3)], { state: 'live', rallies: '0000000111000101101' });
  today('m104', xd, group(0), 4, '12:30', [xdSide(4), xdSide(2)], { state: 'scheduled' });
  today('m106', wd, quarter(4), 2, '13:15', [qualifier(wdGroups, 3, 1), qualifier(wdGroups, 2, 2)], { state: 'scheduled' }, { bracketMatchId: 'r1m4' });
  // C-14: the court change and the move behind the prototype's two alerts are real events.
  today('m107', ms, group(1), 3, '14:00', [msSide(1), msSide(4)], { state: 'scheduled' }, { movedFrom: ['14:00', 4, '11:40'] });
  today('m108', md, quarter(4), 1, '14:45', [qualifier(mdGroups, 3, 1), qualifier(mdGroups, 2, 2)], { state: 'scheduled' }, { bracketMatchId: 'r1m4' });
  today('m105', md, quarter(3), 2, '15:00', [qualifier(mdGroups, 1, 1), qualifier(mdGroups, 0, 2)], { state: 'scheduled' }, { bracketMatchId: 'r1m3', movedFrom: ['13:15', 1, '12:05'] });
  today('m110', xd, group(0), 3, '17:00', [xdSide(1), xdSide(3)], { state: 'scheduled' });

  /**
   * The rest of today's group matches: each free court slot, in time order, takes the first match whose
   * players are free then, going back a step when a later slot would be left with nobody to fill it. A slot
   * stays empty only when there are slots to spare. Every match must find a slot, or the seed does not build.
   */
  const fill = (cells: Cell[], fixtures: Fixture[], firstId: number, isPlayed: boolean) => {
    type Placed = { fixture: Fixture; cell: Cell };
    const place = (from: number, waiting: Fixture[], placed: Placed[]): Placed[] | null => {
      if (waiting.length === 0) return placed;
      const cell = cells[from];
      if (!cell || cells.length - from < waiting.length) return null;
      const startMs = clock.ms(0, cell[0]);
      const clashes = (f: Fixture) =>
        placed.some((x) => Math.abs(clock.ms(0, x.cell[0]) - startMs) < SLOT_MINUTES * MINUTE && x.fixture.players.some((p) => f.players.includes(p)));
      for (const next of waiting) {
        if (!isFree(next.players, startMs) || clashes(next)) continue;
        const done = place(from + 1, waiting.filter((f) => f !== next), [...placed, { fixture: next, cell }]);
        if (done) return done;
      }
      return place(from + 1, waiting, placed);
    };
    const placed = place(0, fixtures, []);
    if (!placed) throw new RangeError("kol26 seed: today's matches do not fit the free court slots");
    placed.forEach(({ fixture: f, cell: [time, court] }, i) =>
      today(`m${String(firstId + i).padStart(3, '0')}`, f.cat, f.round, court, time, [{ entryId: f.a }, { entryId: f.b }], isPlayed ? { state: 'done', games: f.games } : { state: 'scheduled' }),
    );
  };
  /** A group's rounds from `from` on, in order. */
  const rounds = (cat: Category, groups: EntryId[][], g: number, from: number) => [from, from + 1, from + 2].flatMap((r) => roundOf(cat, groups, g, r));
  // Groups that played round 1 yesterday play round 2 this morning and round 3 this afternoon; Group D of
  // both categories plays all six of its matches today, three before noon.
  const rest: [Fixture[], splitAt: number][] = [
    [rounds(xd, xdGroups, 1, 1), 2], [rounds(xd, xdGroups, 2, 1), 2], [rounds(xd, xdGroups, 3, 0), 3],
    [rounds(ms, msGroups, 0, 1), 2], [rounds(ms, msGroups, 2, 1), 2], [rounds(ms, msGroups, 3, 0), 3],
  ];
  fill(MORNING, rest.flatMap(([fixtures, splitAt]) => fixtures.slice(0, splitAt)), 76, true);
  fill(AFTERNOON, rest.flatMap(([fixtures, splitAt]) => fixtures.slice(splitAt)), 111, false);

  b.addAudit({ at: clock.at(0, '11:40'), action: 'move', tournamentId: T, matchId: seed.matches.find((m) => m.id === 'm107')?.id, before: { court: 4 }, after: { court: 3 }, reason: 'Court 4 is kept for the league tie' });
  b.addAudit({ at: clock.at(0, '12:05'), action: 'move', tournamentId: T, matchId: seed.matches.find((m) => m.id === 'm105')?.id, before: { court: 1, scheduledAt: clock.at(0, '13:15') }, after: { court: 2, scheduledAt: clock.at(0, '15:00') }, reason: 'Players asked for a later start' });
  for (const match of seed.matches.filter((m) => m.tournamentId === T && m.startedAt && Date.parse(m.scheduledAt) >= clock.ms(0, '00:00'))) {
    b.addAudit({ at: match.startedAt ?? match.scheduledAt, action: 'match_start', tournamentId: T, matchId: match.id });
    if (match.result) b.addAudit({ at: match.result.confirmedAt, action: 'confirm', by: { court: match.court }, tournamentId: T, matchId: match.id });
  }

  // Day 4, tomorrow: the mixed and singles quarter-finals, every semi-final and final. A side is filled in
  // once its group or its match is over.
  let lastId = 124;
  const tomorrow = (cat: Category, round: Round, bracketMatchId: string, court: CourtNumber, time: string, sides: [SideSpec, SideSpec]) =>
    b.addMatch({ id: `m${(lastId += 1)}`, tournamentId: T, category: cat, round, bracketMatchId, court, startMs: clock.ms(1, time), sides, play: { state: 'scheduled' } });
  const waits = (source: SlotSource): SideSpec => ({ entryId: null, source });
  // Group winners meet runners-up from another group: A1 v B2, C1 v D2, B1 v A2, D1 v C2 (L-10).
  const QUARTERS: [number, number][] = [[0, 1], [2, 3], [1, 0], [3, 2]];
  for (const [cat, time] of [[xd, '09:00'], [ms, '09:30']] as const) {
    QUARTERS.forEach(([winner, runnerUp], i) =>
      tomorrow(cat, quarter(i + 1), `r1m${i + 1}`, i + 1, time, [waits(fromGroup(winner, 1)), waits(fromGroup(runnerUp, 2))]),
    );
  }
  tomorrow(md, semi(1), 'r2m1', 1, '10:00', [waits(winnerOf('r1m1')), { entryId: entry(mdGroups, 2, 1), source: winnerOf('r1m2') }]);
  tomorrow(md, semi(2), 'r2m2', 2, '10:00', [waits(winnerOf('r1m3')), waits(winnerOf('r1m4'))]);
  tomorrow(wd, semi(1), 'r2m1', 3, '10:00', [{ entryId: entry(wdGroups, 0, 1), source: winnerOf('r1m1') }, waits(winnerOf('r1m2'))]);
  tomorrow(wd, semi(2), 'r2m2', 4, '10:00', [{ entryId: entry(wdGroups, 1, 1), source: winnerOf('r1m3') }, waits(winnerOf('r1m4'))]);
  tomorrow(xd, semi(1), 'r2m1', 1, '11:30', [waits(winnerOf('r1m1')), waits(winnerOf('r1m2'))]);
  tomorrow(xd, semi(2), 'r2m2', 2, '11:30', [waits(winnerOf('r1m3')), waits(winnerOf('r1m4'))]);
  tomorrow(ms, semi(1), 'r2m1', 3, '11:30', [waits(winnerOf('r1m1')), waits(winnerOf('r1m2'))]);
  tomorrow(ms, semi(2), 'r2m2', 4, '11:30', [waits(winnerOf('r1m3')), waits(winnerOf('r1m4'))]);
  tomorrow(ms, FINAL, 'r3m1', 1, '14:00', [waits(winnerOf('r2m1')), waits(winnerOf('r2m2'))]);
  tomorrow(xd, FINAL, 'r3m1', 2, '14:30', [waits(winnerOf('r2m1')), waits(winnerOf('r2m2'))]);
  tomorrow(wd, FINAL, 'r3m1', 1, '15:15', [waits(winnerOf('r2m1')), waits(winnerOf('r2m2'))]);
  tomorrow(md, FINAL, 'r3m1', 1, '16:00', [waits(winnerOf('r2m1')), waits(winnerOf('r2m2'))]);

  // Courts 1 to 3 have a scorer online; nobody has opened Court 4's yet.
  seed.presence.push(
    ...([1, 2, 3] as const).map((court) => ({
      court,
      deviceId: DeviceIdSchema.parse(`device-court-${court}`),
      lastSeenAt: iso(clock.snapshotMs - 4000 - court * 1000),
      queuedCount: 0,
    })),
  );
}

/**
 * REF-015 step 5 (D-C31): a Kolkata Open category played to 21, one game, three standard time-outs a game, with
 * one match on Court 4 tomorrow that a test can start today. Seeded after everything else, so no other id moves.
 * Its two pairs make one group with a confirmed draw, like every Kolkata Open category.
 */
export function seedPlayedTo21(b: Builder): void {
  const { clock, seed } = b;
  const tournament = seed.tournaments.find((t) => t.id === T);
  if (!tournament) return;
  const rules: ScoringRules = { ...DOUBLES_RULES, target: 21, bestOf: 1, timeoutsPerGame: 3 };
  const md21: Category = { id: cid('kol26-md21'), tournamentId: T, name: "Men's doubles to 21", discipline: 'doubles', eligibility: 'men', maxEntries: 8, feePaise: 140_000, feeUnit: 'pair', isOffered: true, rules };
  tournament.categories.push(md21);
  const [a, c] = [
    ['joy-paul', 'ritwik-sarkar'],
    ['karan-bhatt', 'nikhil-lal'],
  ].map((players) => b.addEntry({ tournamentId: T, category: md21, players, made: [-20, '11:00'], paid: 'desk' }));
  // Two pairs: one group, one match, no knockout. The draw is confirmed with the others, so the tournament's
  // six steps read as they did before this category (ORG-023, ORG-025).
  if (a && c) {
    seed.draws.push({ tournamentId: T, categoryId: md21.id, groupCount: 1, qualifiersPerGroup: 1, groups: [[a, c]], manualOrder: [], status: 'confirmed', generatedAt: clock.at(-9, '11:00'), confirmedAt: clock.at(-8, '17:30') });
    b.addAudit({ at: clock.at(-8, '17:30'), action: 'draw_confirm', tournamentId: T, after: { category: md21.name } });
  }
  b.addMatch({ id: 'm201', tournamentId: T, category: md21, round: group(0), court: 4, startMs: clock.ms(1, '17:30'), sides: [{ entryId: a ?? null }, { entryId: c ?? null }], play: { state: 'scheduled' } });
}
