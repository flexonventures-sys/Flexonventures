import { z } from 'zod';

import {
  type Entry,
  EntrySchema,
  type Match,
  MatchSchema,
  type MatchStatus,
  PlayerSchema,
  TournamentSchema,
} from '../../../../contract';
import type { ScheduleSlot, StandingsMatch } from '../../../../contract/rules';
import { groupKnockout, roundRobin } from '../../../../lib/draw';
import { entryPhase, places } from '../../../../lib/entries';
import { gatewayFee } from '../../../../lib/money';
import { daySummary, findClashes, moveSlot } from '../../../../lib/schedule';
import { replay, resultOf } from '../../../../lib/scoring';
import { leagueStandings, standings, tieResult } from '../../../../lib/standings';
import { validateLineup, windowState } from '../../../../lib/window';
import hub from '../../../../../reference/prototype-data/hub.json';
import { DEMO, SeedSchema, buildSeed, hashPin } from '..';
import { ROUND_ROBIN } from '../builder';

/** 12:10 PM at the venue on 30 Sep 2026, the prototype's matchday. */
const NOW = new Date('2026-09-30T06:40:00.000Z');
const seed = buildSeed(NOW);
const MINUTE = 60_000;

const byId = <T extends { id: string }>(items: readonly T[]) => new Map(items.map((item) => [item.id as string, item]));
const players = byId(seed.players);
const entries = byId(seed.entries);
const matches = byId(seed.matches);
const teams = byId(seed.teams);
const tournaments = byId(seed.tournaments);
const categories = new Map(seed.tournaments.flatMap((t) => t.categories).map((c) => [c.id as string, c]));
const users = byId(seed.users);

const must = <T>(value: T | undefined | null, what: string): T => {
  if (value === undefined || value === null) throw new Error(`seed has no ${what}`);
  return value;
};
const match = (id: string) => must(matches.get(id), `match ${id}`);
const logOf = (id: string) => must(seed.logs[match(id).id], `log of ${id}`);
const lastName = (playerId: string) => must(players.get(playerId), `player ${playerId}`).name.split(' ').at(-1);
const sideName = (m: Match, side: 0 | 1) => m.sides[side].playerIds.map(lastName).join(' / ');
/** The venue's wall-clock time of an instant (India has no daylight saving). */
const venueTime = (instant: string) => new Date(Date.parse(instant) + 330 * MINUTE).toISOString().slice(11, 16);
const onDay = (instant: string, day: string) => new Date(Date.parse(instant) + 330 * MINUTE).toISOString().slice(0, 10) === day;
const HOLDING: Entry['status'][] = ['confirmed', 'pending_partner', 'pending_review'];
const placeEntries = (tournamentId: string) =>
  seed.entries.flatMap((e) => (e.tournamentId === tournamentId && e.status !== 'pending_payment' ? [{ ...e, status: e.status }] : []));
const limits = (tournamentId: string) => must(tournaments.get(tournamentId), tournamentId).categories.map((c) => ({ id: c.id, max: c.maxEntries }));
const finished = (list: readonly Match[]): StandingsMatch[] =>
  list.flatMap((m) => {
    const [a, b] = [m.sides[0].entryId, m.sides[1].entryId];
    return m.result && a && b ? [{ id: m.id, sides: [a, b] as [string, string], result: m.result }] : [];
  });

describe('seed: shape', () => {
  it('parses against the contract, table by table', () => {
    expect(SeedSchema.safeParse(seed).error?.issues ?? []).toEqual([]);
    for (const [table, schema] of Object.entries(SeedSchema.shape)) {
      const rows = seed[table as keyof typeof seed];
      if (!Array.isArray(rows)) continue;
      const item = (schema as z.ZodArray<z.ZodType>).element;
      rows.forEach((row) => expect(item.safeParse(row).success).toBe(true));
    }
  });

  it('is the same every time it is built for the same venue day', () => {
    expect(buildSeed(new Date('2026-09-30T06:40:00.000Z'))).toEqual(seed);
    // 11:45 PM the day before in UTC is 5:15 AM on the 30th at the venue.
    expect(buildSeed(new Date('2026-09-29T23:45:00.000Z'))).toEqual(seed);
  });

  it('rolls with the day (D-04): today is always day 3 of the Kolkata Open and Diwali is open for entry', () => {
    for (const now of ['2026-11-27T04:00:00.000Z', '2027-03-01T12:00:00.000Z']) {
      const rolled = buildSeed(new Date(now));
      const day = rolled.anchor.matchday;
      const kol = must(rolled.tournaments.find((t) => t.id === 'kol26'), 'kol26');
      const daysFrom = (date: string) => Math.round((Date.parse(date) - Date.parse(day)) / (24 * 60 * MINUTE));
      expect([daysFrom(kol.startsOn), daysFrom(kol.endsOn)]).toEqual([-2, 1]);
      const controls = (id: string) => must(rolled.forms.find((f) => f.tournamentId === id), `form of ${id}`).form.controls;
      const phase = (id: string) => entryPhase(rolled.anchor.snapshotAt, { ...controls(id), closedByHand: controls(id).closedByOrganiserAt !== null });
      expect([phase('diwali'), phase('kol26'), phase('league1')]).toEqual(['open', 'closed', 'closed']);
      expect(rolled.matches.filter((m) => m.status === 'live').map((m) => m.id)).toEqual(['m101', 'm102', 'm103']);
      expect(SeedSchema.safeParse(rolled).success).toBe(true);
    }
  });

  it('keeps every instant in UTC and the venue time zone on the tournament', () => {
    const instants = JSON.stringify(seed).match(/\d{4}-\d\d-\d\dT[^"]*/g) ?? [];
    expect(instants.length).toBeGreaterThan(1000);
    expect(instants.filter((value) => !value.endsWith('Z'))).toEqual([]);
    expect(seed.tournaments.map((t) => t.venue.timeZone)).toEqual(Array(5).fill('Asia/Kolkata'));
    expect(seed.anchor).toEqual({ matchday: '2026-09-30', timeZone: 'Asia/Kolkata', snapshotAt: '2026-09-30T06:36:00.000Z' });
  });

  it('holds the five tournaments in their states', () => {
    expect(seed.tournaments.map((t) => [t.id, t.status, t.type]).sort()).toEqual([
      ['diwali', 'upcoming', 'doubles'],
      ['inv25', 'completed', 'doubles'],
      ['kol26', 'live', 'doubles'],
      ['league1', 'live', 'league'],
      ['summer', 'completed', 'doubles'],
    ]);
  });

  it('rejects what the contract forbids', () => {
    const [player] = seed.players;
    const { name: _name, ...nameless } = must(player, 'a player');
    expect(PlayerSchema.safeParse(nameless).success).toBe(false);
    expect(PlayerSchema.safeParse({ ...player, rating: 6.5 }).success).toBe(false);
    expect(TournamentSchema.safeParse({ ...seed.tournaments[0], status: 'postponed' }).success).toBe(false);
    expect(MatchSchema.safeParse({ ...seed.matches[0], scheduledAt: '2026-09-30T12:30:00+05:30' }).success).toBe(false);
    expect(EntrySchema.safeParse({ ...seed.entries[0], teamId: 'team-sls' }).success).toBe(false);
  });
});

describe('seed: every reference points at a row', () => {
  const unique = (ids: readonly string[]) => expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);

  it('has unique ids, entry numbers, receipt numbers and mobiles', () => {
    for (const table of ['users', 'players', 'tournaments', 'entries', 'teams', 'ties', 'matches', 'alerts', 'orders', 'payments', 'refunds', 'audit'] as const) {
      unique(seed[table].map((row) => row.id));
    }
    unique([...categories.keys()]);
    unique(seed.entries.map((e) => e.number));
    unique(seed.payments.flatMap((p) => [p.receiptNumber, p.invoiceNumber]));
    unique(seed.contacts.flatMap((c) => (c.mobile ? [c.mobile] : [])));
    unique(seed.courts.map((c) => String(c.number)));
  });

  it('players, contacts and users belong together', () => {
    expect(seed.contacts.map((c) => c.playerId).sort()).toEqual(seed.players.map((p) => p.id).sort());
    for (const user of seed.users) if (user.playerId) expect(players.has(user.playerId)).toBe(true);
    for (const organiser of seed.organisers) expect(users.get(organiser.userId)?.roles).toEqual(['organiser']);
    // Numbers the acceptance steps use for people who are not registered.
    const reserved = ['+919876543210', '+919876511111', '+919876522222', '+919830055512', '+919876500001', '+919830000000', '+919000000000'];
    expect(seed.contacts.filter((c) => c.mobile && reserved.includes(c.mobile))).toEqual([]);
  });

  it('entries point at their tournament, category, players, team and payment', () => {
    const payments = byId(seed.payments);
    for (const entry of seed.entries) {
      expect(categories.get(entry.categoryId)?.tournamentId).toBe(entry.tournamentId);
      entry.playerIds.forEach((id) => expect(players.has(id)).toBe(true));
      if (entry.teamId) expect(teams.get(entry.teamId)?.entryId).toBe(entry.id);
      expect(users.has(entry.createdBy)).toBe(true);
      const payment = entry.paymentId ? payments.get(entry.paymentId) : undefined;
      expect(payment?.entryId).toBe(entry.paymentId ? entry.id : undefined);
      expect(payment?.paidAt ?? null).toBe(entry.paidAt);
    }
  });

  it('payments, orders and refunds point at their entry and carry the money engine\'s fee', () => {
    const orders = byId(seed.orders);
    for (const payment of seed.payments) {
      const entry = must(entries.get(payment.entryId), `entry of ${payment.id}`);
      expect(payment.tournamentId).toBe(entry.tournamentId);
      expect(payment.amountPaise).toBe(must(categories.get(entry.categoryId), 'category').feePaise);
      expect(payment.gatewayFeePaise).toBe(payment.method === 'desk' ? 0 : gatewayFee(payment.amountPaise).totalPaise);
      expect(payment.orderId === null).toBe(payment.method === 'desk');
      if (payment.orderId) expect(orders.get(payment.orderId)).toMatchObject({ entryId: entry.id, status: 'paid', amountPaise: payment.amountPaise });
      expect(payment.refundedPaise).toBeLessThanOrEqual(payment.amountPaise);
    }
    for (const refund of seed.refunds) {
      expect(seed.payments.find((p) => p.id === refund.paymentId)).toMatchObject({ entryId: refund.entryId, status: 'refund_pending' });
      expect(entries.get(refund.entryId)?.status).toBe('withdrawn');
    }
  });

  it('matches point at their tournament, category, entries and players', () => {
    for (const m of seed.matches) {
      expect(categories.get(m.categoryId)?.tournamentId).toBe(m.tournamentId);
      expect(m.court).toBeLessThanOrEqual(must(tournaments.get(m.tournamentId), m.tournamentId).courtCount);
      for (const side of m.sides) {
        if (side.entryId) expect(entries.get(side.entryId)?.categoryId).toBe(m.categoryId);
        else expect(side.source).not.toBeNull();
        side.playerIds.forEach((id) => expect(players.has(id)).toBe(true));
        const entryPlayers = side.entryId ? must(entries.get(side.entryId), side.entryId).playerIds : [];
        if (m.tieId === null) expect(side.playerIds).toEqual(entryPlayers);
      }
      expect(m.sides[0].entryId === null || m.sides[0].entryId !== m.sides[1].entryId).toBe(true);
    }
  });

  it('draws hold each category\'s entries once, and every tournament has its form', () => {
    for (const draw of seed.draws) {
      const drawn = draw.groups.flat();
      const confirmed = seed.entries.filter((e) => e.categoryId === draw.categoryId && e.status === 'confirmed').map((e) => e.id);
      expect([...drawn].sort()).toEqual([...confirmed].sort());
      expect(draw.groups).toHaveLength(draw.groupCount);
    }
    expect(seed.forms.map((f) => f.tournamentId).sort()).toEqual(seed.tournaments.map((t) => t.id).sort());
  });

  it('teams, ties and lineups belong together', () => {
    const league = must(tournaments.get('league1'), 'league1').league;
    for (const team of seed.teams) {
      expect(entries.get(team.entryId)).toMatchObject({ teamId: team.id, playerIds: [] });
      team.squad.forEach((member) => expect(players.has(member.playerId)).toBe(true));
      if (team.owner?.userId) expect(users.get(team.owner.userId)).toMatchObject({ mobile: team.owner.mobile, roles: ['player', 'owner'] });
    }
    for (const tie of seed.ties) {
      expect(tie.teamAId && teams.has(tie.teamAId) && tie.teamBId && teams.has(tie.teamBId)).toBe(true);
      const tieMatches = tie.matchIds.map(match);
      expect(tieMatches.map((m) => m.tieMatchId)).toEqual(league?.tieMatches.map((spec) => spec.id));
      tieMatches.forEach((m, i) => {
        expect(m).toMatchObject({ tieId: tie.id, court: tie.court });
        expect(Date.parse(m.scheduledAt)).toBe(Date.parse(tie.startsAt) + i * 40 * MINUTE);
      });
      expect(tie.status).toBe(tieMatches.every((m) => m.status === 'completed') ? 'completed' : 'scheduled');
    }
    expect(seed.matches.filter((m) => m.tieId).length).toBe(seed.ties.length * 3);
    for (const lineup of seed.lineups) {
      const tie = must(seed.ties.find((t) => t.id === lineup.tieId), lineup.tieId);
      expect([tie.teamAId, tie.teamBId]).toContain(lineup.teamId);
      const side = tie.teamAId === lineup.teamId ? 0 : 1;
      for (const m of tie.matchIds.map(match)) expect(m.sides[side].playerIds).toEqual(lineup.picks[must(m.tieMatchId, 'tie match id')]);
    }
  });

  it('follows, alerts and the audit log point at rows', () => {
    for (const follow of seed.follows) {
      expect(users.has(follow.userId)).toBe(true);
      follow.matchIds.forEach((id) => expect(matches.has(id)).toBe(true));
      for (const followed of follow.tournaments) {
        const tournament = must(tournaments.get(followed.tournamentId), followed.tournamentId);
        if (followed.categories !== 'all') followed.categories.forEach((id) => expect(tournament.categories.some((c) => c.id === id)).toBe(true));
      }
    }
    for (const entry of seed.audit) {
      if (entry.tournamentId) expect(tournaments.has(entry.tournamentId)).toBe(true);
      if (entry.matchId) expect(matches.has(entry.matchId)).toBe(true);
      if (entry.entryId) expect(entries.has(entry.entryId)).toBe(true);
      if (entry.teamId) expect(teams.has(entry.teamId)).toBe(true);
      if (entry.tieId) expect(seed.ties.some((t) => t.id === entry.tieId)).toBe(true);
      if (entry.actor.userId) expect(users.get(entry.actor.userId)?.name).toBe(entry.actor.name);
      expect(Date.parse(entry.at)).toBeLessThanOrEqual(Date.parse(seed.anchor.snapshotAt));
    }
    expect(seed.audit.length).toBeGreaterThan(50);
  });
});

describe('seed: entries are a valid field (C-13, C-16)', () => {
  it('gives every player at most one live entry in a category', () => {
    const seen = new Set<string>();
    for (const entry of seed.entries.filter((e) => e.status !== 'withdrawn' && e.status !== 'rejected')) {
      for (const player of entry.playerIds) {
        const key = `${entry.categoryId}:${player}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
  });

  it('makes every entry the right size and gender for its category', () => {
    for (const entry of seed.entries) {
      const category = must(categories.get(entry.categoryId), entry.categoryId);
      const genders = entry.playerIds.map((id) => must(players.get(id), id).gender);
      const full = entry.status !== 'pending_partner';
      if (category.discipline === 'team') expect([entry.playerIds.length, entry.teamId === null]).toEqual([0, false]);
      else if (category.discipline === 'singles') expect(genders).toHaveLength(1);
      else expect(genders).toHaveLength(full ? 2 : 1);
      if (category.eligibility === 'men') expect(genders.every((g) => g === 'M')).toBe(true);
      if (category.eligibility === 'women') expect(genders.every((g) => g === 'F')).toBe(true);
      if (category.eligibility === 'mixed' && full) expect([...genders].sort()).toEqual(['F', 'M']);
    }
  });

  it('derives the places from entries: Diwali 18, 14, 11 and 7 of 20, 50 of 80 in all', () => {
    const summary = places(placeEntries('diwali'), limits('diwali'));
    const taken = (key: string) => summary.byCategory[`diwali-${key}`]?.taken;
    expect([taken('md35'), taken('wd35'), taken('xdo'), taken('xd30')]).toEqual([18, 14, 11, 7]);
    expect(summary.total).toMatchObject({ max: 80, taken: 50, left: 30, isFull: false });
    expect(places(placeEntries('league1'), limits('league1')).total).toMatchObject({ max: 8, taken: 5, left: 3 });
    expect(seed.entries.filter((e) => e.tournamentId === 'diwali' && HOLDING.includes(e.status))).toHaveLength(50);
  });

  it('seeds Diwali men\'s doubles 3.5 as 18 confirmed pairs with seeds 1 to 18, Sen / Mehta first', () => {
    const field = seed.entries.filter((e) => e.categoryId === 'diwali-md35' && e.status === 'confirmed');
    expect(field.map((e) => e.seed)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(field[0]).toMatchObject({ number: 'FX-2471', playerIds: ['as', 'km'] });
    // The organiser can still make Aditya Jain the partner, and Tanvi Shah can be invited to Mixed doubles 3.0.
    expect(seed.entries.some((e) => e.categoryId === 'diwali-md35' && e.playerIds.some((id) => id === 'aj'))).toBe(false);
    expect(seed.entries.some((e) => e.categoryId === 'diwali-xd30' && e.playerIds.some((id) => id === 'ts' || id === 'as'))).toBe(false);
    expect(seed.entries.filter((e) => e.tournamentId === 'diwali' && e.playerIds.some((id) => id === 'as'))).toHaveLength(1);
  });

  it('lists what waits for the organiser: two entries to review and one refund', () => {
    const reviews = seed.entries.filter((e) => e.status === 'pending_review').map((e) => [e.categoryId, e.playerIds.map(lastName).join(' / ')]);
    expect(reviews).toEqual([['diwali-wd35', 'Gupta / Pillai'], ['diwali-xdo', 'Banerjee / Roy']]);
    expect(seed.refunds).toMatchObject([{ status: 'requested', amountPaise: 140_000, reason: 'Injury', requestedBy: 'u-dm' }]);
    expect(seed.entries.filter((e) => e.status === 'pending_partner').every((e) => e.partnerInvite !== null && Date.parse(e.partnerInvite.holdUntil) > Date.parse(seed.anchor.snapshotAt))).toBe(true);
  });

  it('has the prototype\'s sixteen players on top and three of them in Salt Lake', () => {
    expect(seed.players).toHaveLength(68);
    const rate = (p: (typeof seed.players)[number]) => p.stats.won / p.stats.played;
    const top = [...seed.players].sort((a, b) => rate(b) - rate(a)).slice(0, 8);
    expect(top.map((p) => p.name.split(' ').at(-1))).toEqual(['Kapoor', 'Sen', 'Rao', 'Banerjee', 'Mehta', 'Bose', 'Nair', 'Roy']);
    expect(seed.players.filter((p) => `${p.name} ${p.area}`.toLowerCase().includes('salt')).map((p) => p.id).sort()).toEqual(['ab', 'aj', 'as']);
    expect(players.get('as')).toMatchObject({ rating: 4.21, area: 'Salt Lake', stats: { played: 41, won: 31, titles: 2 } });
    expect(seed.contacts.find((c) => c.playerId === 'as')?.mobile).toBe('+919830012345');
    seed.players.forEach((p) => expect(p.stats.won).toBeLessThanOrEqual(p.stats.played));
  });
});

describe('seed: rally logs replay to the seeded scores', () => {
  const started = seed.matches.filter((m) => m.status !== 'scheduled');

  it('has a log for every match that has started and for no other', () => {
    expect(Object.keys(seed.logs).sort()).toEqual(started.map((m) => m.id).sort());
    expect(started.length).toBeGreaterThan(100);
  });

  it('numbers and times every log in order, with one id an event', () => {
    for (const [id, log] of Object.entries(seed.logs)) {
      expect(log.map((e) => e.seq)).toEqual(log.map((_, i) => i));
      expect(new Set(log.map((e) => e.clientId)).size).toBe(log.length);
      const times = log.map((e) => Date.parse(e.at));
      expect(times).toEqual([...times].sort((a, b) => a - b));
      const m = match(id);
      expect(must(times[0], 'first event')).toBeGreaterThan(Date.parse(must(m.startedAt, 'startedAt')));
      expect(must(times.at(-1), 'last event')).toBeLessThanOrEqual(Date.parse(m.completedAt ?? seed.anchor.snapshotAt));
    }
  });

  it('replays every completed match to exactly its confirmed result', () => {
    const completed = started.filter((m) => m.status === 'completed');
    for (const m of completed) {
      const { final } = replay(logOf(m.id), m.rules, { firstServer: m.firstServer });
      expect(final.matchOver).toBe(true);
      expect(resultOf(final)).toEqual({ winner: m.result?.winner, games: m.result?.games, gamesWon: m.result?.gamesWon, walkover: false, outcome: 'played', reason: null });
    }
    expect(completed).toHaveLength(started.length - 3);
  });

  it('replays the three live matches to the prototype\'s scores', () => {
    const live = (id: string) => replay(logOf(id), match(id).rules, { firstServer: match(id).firstServer }).final;
    expect(live('m101')).toMatchObject({ games: [[11, 5]], points: [6, 6], gamesWon: [1, 0], server: 0, serverNumber: 2, call: '6–6–2', matchOver: false });
    expect(live('m102')).toMatchObject({ games: [], points: [7, 3], server: 0, serverNumber: 1, call: '7–3–1', matchOver: false });
    expect(live('m103')).toMatchObject({ games: [], points: [12, 7], server: 1, call: '7–12', matchOver: false });
  });

  it('uses the prototype\'s own rally sequences for the live matches', () => {
    for (const source of hub.matches.filter((m) => m.status === 'live')) {
      expect(logOf(source.id).flatMap((e) => (e.type === 'rally' ? [e.winner] : []))).toEqual((source.log ?? []).map((rally) => rally.w));
    }
  });

  it('changes ends where the rules say, so no seeded match is left with a change of ends due', () => {
    for (const m of started) {
      const { states, final } = replay(logOf(m.id), m.rules, { firstServer: m.firstServer });
      // Every end change was due when it was made (the engine refuses one that is not), and the next event follows it.
      logOf(m.id).forEach((e, i) => {
        if (e.type !== 'end_change') return;
        expect([m.id, states[i]?.note]).toEqual([m.id, 'end_change']);
        expect([m.id, states[i - 1]?.endChangeDue]).toEqual([m.id, true]);
      });
      // Genuinely at the point: only a live match whose last rally just reached it may still have the change due.
      const isAtPoint = m.status === 'live' && logOf(m.id).at(-1)?.type === 'rally' && states.at(-2)?.endChangeDue === false;
      if (!isAtPoint) expect([m.id, final.endChangeDue]).toEqual([m.id, false]);
    }
    // Between games 1 and 2 of m101, and at 8 in the one game to 15 of m103.
    const changes = (id: string) => logOf(id).flatMap((e, i) => (e.type === 'end_change' ? [i] : []));
    expect(changes('m101')).toHaveLength(1);
    expect(replay(logOf('m103').slice(0, changes('m103')[0]), match('m103').rules).final.points.some((p) => p === 8)).toBe(true);
    expect(changes('m102')).toEqual([]);
  });
});

describe('seed: draws', () => {
  it('has a confirmed draw for every category of every live tournament (ties for a league)', () => {
    const live = seed.tournaments.filter((t) => t.status === 'live');
    expect(live.length).toBeGreaterThan(0);
    for (const t of live) {
      if (t.type === 'league') {
        expect([t.id, seed.ties.some((tie) => tie.tournamentId === t.id)]).toEqual([t.id, true]);
        continue;
      }
      for (const c of t.categories.filter((cat) => cat.isOffered)) {
        expect([c.id, seed.draws.find((d) => d.categoryId === c.id)?.status]).toEqual([c.id, 'confirmed']);
        // Every match of the category is between entries of its draw.
        const drawn = new Set(seed.draws.find((d) => d.categoryId === c.id)?.groups.flat() ?? []);
        for (const m of seed.matches.filter((x) => x.categoryId === c.id && x.round.kind === 'group')) expect([m.id, m.sides.every((s) => s.entryId !== null && drawn.has(s.entryId))]).toEqual([m.id, true]);
      }
    }
  });
});

describe('seed: the Kolkata Open at 12:06 PM on day 3', () => {
  const day = seed.anchor.matchday;
  const today = seed.matches.filter((m) => m.tournamentId === 'kol26' && onDay(m.scheduledAt, day));
  const status: Record<MatchStatus, 'upcoming' | 'live' | 'done'> = { scheduled: 'upcoming', called: 'upcoming', live: 'live', suspended: 'live', completed: 'done' };

  it('has played 19 of the day\'s 42 matches, with three on court and the next at 12:30 PM', () => {
    const summary = daySummary(today.map((m) => ({ id: m.id, status: status[m.status], startsAt: m.scheduledAt, court: m.court })), seed.anchor.snapshotAt);
    expect(summary).toMatchObject({ played: 19, total: 42, onCourt: 3, onTime: true });
    expect(venueTime(must(summary.nextStart, 'next start'))).toBe('12:30');
  });

  it('shows the prototype\'s four courts', () => {
    const on = (court: number) => must(today.find((m) => m.court === court && m.status === 'live'), `live match on court ${court}`);
    expect([on(1).id, sideName(on(1), 0), sideName(on(1), 1), on(1).round]).toEqual(['m101', 'Sen / Mehta', 'Rao / Nair', { kind: 'quarter_final', group: null, number: 1 }]);
    expect([on(2).id, sideName(on(2), 0), sideName(on(2), 1)]).toEqual(['m102', 'Kapoor / Bose', 'Shah / Iyer']);
    expect([on(3).id, sideName(on(3), 0), sideName(on(3), 1), on(3).rules]).toEqual(['m103', 'Das', 'Malhotra', expect.objectContaining({ scoring: 'rally', target: 15, bestOf: 1 })]);
    expect(today.some((m) => m.court === 4 && m.status === 'live')).toBe(false);
    const next = [...today].filter((m) => m.status === 'scheduled').sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    expect([next[0]?.id, next[0]?.court, venueTime(must(next[0], 'next').scheduledAt)]).toEqual(['m104', 4, '12:30']);
    expect([sideName(match('m104'), 0), sideName(match('m104'), 1)]).toEqual(['Jain / Pillai', 'Qureshi / Gupta']);
    // Nothing is due on Court 3 before m107, so it is "next on this court" once m103 is confirmed.
    expect(next.find((m) => m.court === 3)?.id).toBe('m107');
    expect(seed.courts.map((c) => [c.number, c.refereeName, c.streamUrl !== null])).toEqual([[1, 'S. Ghosh', true], [2, 'P. Dutta', true], [3, 'A. Paul', true], [4, 'R. Sarkar', false]]);
    expect(seed.presence.map((p) => p.court)).toEqual([1, 2, 3]);
  });

  it('keeps the prototype\'s visible results and the two moves behind its alerts (C-14)', () => {
    expect(match('m090').result).toMatchObject({ winner: 0, games: [[11, 7], [11, 9]] });
    expect([sideName(match('m090'), 0), sideName(match('m090'), 1)]).toEqual(['Das / Roy', 'Jain / Pillai']);
    expect(match('m091').result?.games).toEqual([[11, 4], [9, 11], [11, 8]]);
    expect(match('m092').result?.games).toEqual([[11, 6], [11, 3]]);
    expect([sideName(match('m093'), 0), sideName(match('m093'), 1), match('m093').result?.games]).toEqual(['Banerjee', 'Das', [[15, 12]]]);
    const m105 = match('m105');
    expect([venueTime(m105.scheduledAt), m105.court, venueTime(must(m105.movedFrom, 'move').scheduledAt), m105.movedFrom?.court, venueTime(must(m105.movedFrom, 'move').movedAt)]).toEqual(['15:00', 2, '13:15', 1, '12:05']);
    expect([sideName(m105, 0), sideName(m105, 1)]).toEqual(['Banerjee / Malhotra', 'Das / Jain']);
    const m107 = match('m107');
    expect([venueTime(m107.scheduledAt), m107.court, m107.movedFrom?.court, sideName(m107, 0), sideName(m107, 1)]).toEqual(['14:00', 3, 4, 'Banerjee', 'Jain']);
  });

  it('gives every category its four groups and the knockout the draw engine builds from them', () => {
    for (const draw of seed.draws.filter((d) => d.tournamentId === 'kol26')) {
      const bracket = groupKnockout(draw.groupCount, draw.qualifiersPerGroup);
      const knockout = seed.matches.filter((m) => m.categoryId === draw.categoryId && m.bracketMatchId !== null);
      expect(knockout.map((m) => m.bracketMatchId).sort()).toEqual(bracket.rounds.flat().map((b) => b.id).sort());
      for (const slot of bracket.rounds.flat()) {
        const m = must(knockout.find((k) => k.bracketMatchId === slot.id), `${draw.categoryId} ${slot.id}`);
        expect(m.sides.map((s) => s.source)).toEqual(slot.slots.map((s) => s.source));
      }
    }
  });

  it('orders the groups by the round robin of the draw engine', () => {
    for (const size of [3, 4]) {
      const ids = Array.from({ length: size }, (_, i) => String(i));
      const engine = roundRobin(ids).map((round) => round.matches.map((pair) => pair.map(Number).sort()).sort());
      expect((ROUND_ROBIN[size] ?? []).map((round) => round.map((pair) => [...pair].sort()).sort())).toEqual(engine);
    }
  });
});

describe('seed: standings follow from the results (C-15, C-30)', () => {
  it('ranks every finished group in the order the draw lists it, and fills the knockout from it', () => {
    let finishedGroups = 0;
    for (const draw of seed.draws) {
      draw.groups.forEach((groupEntries, g) => {
        const played = seed.matches.filter((m) => m.categoryId === draw.categoryId && m.round.kind === 'group' && m.round.group === g);
        if (played.length === 0 || played.some((m) => m.status !== 'completed')) return;
        finishedGroups += 1;
        expect(played).toHaveLength((groupEntries.length * (groupEntries.length - 1)) / 2);
        const table = standings(groupEntries, finished(played), { qualifiers: draw.qualifiersPerGroup });
        expect(table.map((row) => row.id)).toEqual(groupEntries);
        expect(table.every((row) => row.decidedBy === null)).toBe(true);
      });
    }
    expect(finishedGroups).toBe(8 + 7);
    // A knockout side that is filled from a group is that group's entry at that position.
    for (const m of seed.matches) {
      const draw = seed.draws.find((d) => d.categoryId === m.categoryId);
      for (const side of m.sides) {
        if (side.entryId && side.source?.type === 'group') expect(draw?.groups[side.source.group]?.[side.source.position - 1]).toBe(side.entryId);
      }
    }
  });

  it('moves every knockout winner on, and names the champions the prototype names', () => {
    for (const m of seed.matches.filter((k) => k.bracketMatchId !== null)) {
      const feeds = seed.matches.filter((next) => next.categoryId === m.categoryId && next.sides.some((s) => s.source?.type === 'winner' && s.source.matchId === m.bracketMatchId));
      for (const next of feeds) {
        const side = must(next.sides.find((s) => s.source?.type === 'winner' && s.source.matchId === m.bracketMatchId), 'fed side');
        expect(side.entryId).toBe(m.result ? m.sides[m.result.winner].entryId : null);
      }
    }
    const champions = (id: string) =>
      must(tournaments.get(id), id).champions.map((c) => {
        const final = must(seed.matches.find((m) => m.categoryId === c.categoryId && m.round.kind === 'final'), `final of ${c.categoryId}`);
        expect(final.sides[must(final.result, 'final result').winner].entryId).toBe(c.entryId);
        return c.playerIds.map(lastName).join(' / ');
      });
    expect(champions('summer')).toEqual(['Rao / Nair', 'Kapoor / Bose', 'Das / Roy', 'Banerjee']);
    expect(champions('inv25')).toEqual(['Sen / Mehta', 'Kapoor / Bose', 'Rao / Roy']);
    expect(champions('kol26')).toEqual([]);
  });

  it('puts Das / Roy on two wins from two in Mixed doubles 3.5 Group A, as the prototype shows', () => {
    const draw = must(seed.draws.find((d) => d.categoryId === 'kol26-xd35'), 'draw');
    const groupA = must(draw.groups[0], 'Group A');
    const played = seed.matches.filter((m) => m.categoryId === draw.categoryId && m.round.group === 0 && m.status === 'completed');
    const [first, second] = standings(groupA, finished(played));
    expect(first).toMatchObject({ id: groupA[0], played: 2, won: 2, lost: 0, tablePoints: 4 });
    expect(second).toMatchObject({ played: 2, won: 1, lost: 1 });
  });

  it('gives the league table from the two ties played: Salt Lake Smashers and New Town Dinks on 2 points', () => {
    const ties = seed.ties
      .filter((t) => t.status === 'completed')
      .map((t) => ({ id: t.id, sides: [must(t.teamAId, 'team A'), must(t.teamBId, 'team B')] as [string, string], matches: t.matchIds.map((id) => must(match(id).result, `result of ${id}`)) }));
    expect(ties.map((t) => tieResult(t.matches).matchesWon)).toEqual([[2, 1], [2, 1]]);
    const table = leagueStandings(seed.teams.map((t) => t.id), ties, { qualifiers: 4 });
    const row = (teamId: string) => must(table.find((r) => r.id === teamId), teamId);
    expect(row('team-sls')).toMatchObject({ played: 1, won: 1, lost: 0, tablePoints: 2 });
    expect(row('team-hh')).toMatchObject({ played: 1, won: 0, lost: 1, tablePoints: 0 });
    expect(row('team-ntd')).toMatchObject({ played: 1, won: 1, tablePoints: 2 });
    expect(row('team-bb')).toMatchObject({ played: 0, tablePoints: 0 });
  });
});

describe('seed: nobody and no court is in two places', () => {
  const slotMinutes = (m: Match) => (m.tieId ? 40 : must(tournaments.get(m.tournamentId), m.tournamentId).format.matchMinutes);
  const slot = (m: Match): ScheduleSlot => ({
    fixtureId: m.id,
    court: m.court,
    startsAt: m.scheduledAt,
    endsAt: new Date(Date.parse(m.scheduledAt) + slotMinutes(m) * MINUTE).toISOString(),
    participants: m.sides.flatMap((s): string[] => (s.playerIds.length > 0 ? s.playerIds : s.entryId ? [s.entryId] : [])),
  });
  const todaySlots = seed.matches.filter((m) => onDay(m.scheduledAt, seed.anchor.matchday)).map(slot);

  it('has no court clash and no player on two courts, on any day, by the schedule engine', () => {
    const clashes = findClashes(seed.matches.map(slot)).filter((c) => c.type !== 'back_to_back');
    expect(clashes).toEqual([]);
  });

  it('never has two matches in play on one court', () => {
    for (const court of [1, 2, 3, 4]) {
      const played = seed.matches
        .filter((m) => m.court === court && m.startedAt)
        .map((m) => ({ id: m.id, from: Date.parse(must(m.startedAt, 'startedAt')), to: Date.parse(m.completedAt ?? seed.anchor.snapshotAt) }))
        .sort((a, b) => a.from - b.from);
      played.forEach((m, i) => {
        const next = played[i + 1];
        if (next) expect([m.id, next.id, m.to <= next.from]).toEqual([m.id, next.id, true]);
      });
    }
  });

  it('lets m104 move to 1:00 PM on Court 3, and stops it on Court 2 at 1:15 PM where m106 is due', () => {
    const at = (time: string) => `${seed.anchor.matchday}T${time}:00.000Z`;
    // 1:00 PM and 1:15 PM at the venue are 07:30 and 07:45 UTC.
    expect(moveSlot(todaySlots, 'm104', { startsAt: at('07:30'), court: 3 }).clashes.filter((c) => c.type !== 'back_to_back')).toEqual([]);
    expect(moveSlot(todaySlots, 'm104', { startsAt: at('07:45'), court: 2 }).clashes).toEqual([expect.objectContaining({ type: 'court', fixtureIds: ['m104', 'm106'] })]);
  });
});

describe('seed: the league in season (C-29)', () => {
  const league = must(must(tournaments.get('league1'), 'league1').league, 'league settings');
  const tie = must(seed.ties.find((t) => t.teamAId === 'team-sls' && t.teamBId === 'team-ntd'), "today's tie");

  it('has five of eight teams, with owners, access and squads of 6 to 10', () => {
    expect(seed.teams.map((t) => [t.name, t.owner?.name ?? null, t.isAccessOn, t.squad.length])).toEqual([
      ['Salt Lake Smashers', 'Aarav Sen', true, 8],
      ['New Town Dinks', 'Kabir Mehta', true, 8],
      ['Ballygunge Blasters', 'Vikram Rao', true, 7],
      ['Howrah Heat', 'Dev Malhotra', false, 8],
      ['Park Street Picklers', null, false, 6],
    ]);
    for (const team of seed.teams) {
      expect(team.squad.length).toBeGreaterThanOrEqual(league.squadMin);
      expect(team.squad.length).toBeLessThanOrEqual(league.squadMax);
      for (const member of team.squad) expect(member.playsIn).toBe(must(players.get(member.playerId), member.playerId).gender === 'M' ? 'mens' : 'womens');
    }
    const inTwoTeams = seed.teams.flatMap((t) => t.squad.map((m) => m.playerId)).filter((id, i, all) => all.indexOf(id) !== i);
    expect(inTwoTeams).toEqual([]);
    expect(seed.teams.flatMap((t) => t.squad).filter((m) => m.inviteStatus === 'sent')).toHaveLength(1);
    expect(seed.teams.map((t) => entries.get(t.entryId)?.paidAt !== null)).toEqual([true, true, true, true, false]);
  });

  it('plays Salt Lake Smashers v New Town Dinks today at 3:00 PM, moved from 4:00 PM', () => {
    expect([onDay(tie.startsAt, seed.anchor.matchday), venueTime(tie.startsAt), venueTime(must(tie.movedFrom, 'move').startsAt), tie.status]).toEqual([true, '15:00', '16:00', 'scheduled']);
    // Court 2 has the moved quarter-final at 3:00 PM (C-14), so the tie is on Court 4 (D-C4).
    expect(tie.court).toBe(4);
    expect(seed.lineups.some((l) => l.tieId === tie.id)).toBe(false);
  });

  it('opens the lineup window at 2:30 PM: not open at the snapshot, 18:42 left at 2:41:18 PM, closed at 3:00 PM', () => {
    const options = { openMinutes: league.lineupWindowMinutes };
    expect(windowState(seed.anchor.snapshotAt, tie.startsAt, options)).toMatchObject({ state: 'not_open' });
    expect(venueTime(windowState(seed.anchor.snapshotAt, tie.startsAt, options).opensAt)).toBe('14:30');
    // 2:41:18 PM at the venue is 09:11:18 UTC.
    expect(windowState(`${seed.anchor.matchday}T09:11:18.000Z`, tie.startsAt, options)).toMatchObject({ state: 'open', msLeft: (18 * 60 + 42) * 1000 });
    expect(windowState(tie.startsAt, tie.startsAt, options).state).toBe('closed');
  });

  it('accepts the walkthrough\'s lineup and every lineup of the ties already played', () => {
    const squad = (teamId: string) => must(teams.get(teamId), teamId).squad.map((m) => ({ id: m.playerId, playsIn: m.playsIn, eligible: m.inviteStatus === 'confirmed' }));
    expect(validateLineup({ md: ['as', 'km'], wd: ['ab', 'ir'], xd: ['nb', 'kp'] }, squad('team-sls'), league.tieMatches)).toEqual([]);
    expect(validateLineup({ md: ['as', 'km'], wd: ['ab', 'ir'], xd: ['as', 'nb'] }, squad('team-sls'), league.tieMatches)).toEqual([expect.objectContaining({ code: 'mixed_needs_man_and_woman' })]);
    expect(seed.lineups).toHaveLength(4);
    for (const lineup of seed.lineups) expect(validateLineup(lineup.picks, squad(lineup.teamId), league.tieMatches)).toEqual([]);
  });
});

describe('seed: alerts, courts and logins', () => {
  it('has an event behind every alert (C-14)', () => {
    expect(seed.alerts.map((a) => [a.userId, a.body.kind, a.isRead])).toEqual([
      ['u-as', 'schedule_change', false],
      ['u-as', 'court_change', false],
      ['u-as', 'tie_moved', false],
      ['u-km', 'tie_moved', false],
      ['u-as', 'entries_closing', true],
    ]);
    for (const alert of seed.alerts) {
      const { body } = alert;
      if (body.kind === 'schedule_change' || body.kind === 'court_change') {
        const m = match(body.matchId);
        expect(m.movedFrom).toEqual({ scheduledAt: body.from.startsAt, court: body.from.court, movedAt: alert.createdAt });
        expect([m.scheduledAt, m.court]).toEqual([body.to.startsAt, body.to.court]);
        // The player follows the match's category.
        const follows = must(seed.follows.find((f) => f.userId === alert.userId), 'follows').tournaments.find((t) => t.tournamentId === m.tournamentId);
        expect(follows?.categories).toContain(m.categoryId);
      } else if (body.kind === 'tie_moved') {
        const moved = must(seed.ties.find((t) => t.id === body.tieId), body.tieId);
        expect(moved.movedFrom).toEqual({ ...body.from, movedAt: alert.createdAt });
        expect([moved.teamAId, moved.teamBId].map((id) => must(teams.get(must(id, 'team')), 'team').owner?.userId)).toContain(alert.userId);
      } else if (body.kind === 'entries_closing') {
        expect(body.placesLeft).toBe(places(placeEntries('diwali'), limits('diwali')).total.left);
      }
    }
  });

  it('stores a hash for each court PIN and never the PIN', () => {
    for (const court of seed.courts) {
      expect(court.pinHash).toBe(hashPin(court.number, DEMO.courtPin));
      expect(court.pinHash).toMatch(/^[0-9a-f]{8}$/);
      expect(hashPin(court.number, '0000')).not.toBe(court.pinHash);
    }
    expect(new Set(seed.courts.map((c) => c.pinHash)).size).toBe(4);
    const courtKeys = new Set(seed.courts.flatMap((c) => Object.keys(c)));
    expect([...courtKeys].filter((key) => /pin/i.test(key)).sort()).toEqual(['pinHash', 'pinSetAt']);
  });

  it('has the demo logins: the organiser by work email, and Aarav Sen as player and owner', () => {
    expect(seed.organisers).toMatchObject([{ name: 'S. Mukherjee', email: 'ops@flexonventures.in' }]);
    expect(users.get('u-as')).toMatchObject({ roles: ['player', 'owner'], mobile: '+919830012345', playerId: 'as' });
    expect(seed.teams.filter((t) => t.owner).map((t) => t.owner?.mobile)).toEqual(['+919830012345', '+919830022211', '+919831044556', '+919831177788']);
    expect(seed.settings.loginCodes.channels.filter((c) => c.isOn).map((c) => c.channel)).toEqual(['email', 'whatsapp']);
    expect(seed.settings.payments).toMatchObject({ gateway: 'razorpay', mode: 'demo' });
  });
});
