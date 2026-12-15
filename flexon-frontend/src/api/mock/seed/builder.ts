import {
  type AuditAction,
  type AuditEntry,
  AuditIdSchema,
  type Category,
  CategoryIdSchema,
  type CourtNumber,
  type Entry,
  type EntryId,
  EntryIdSchema,
  type Instant,
  type Match,
  type MatchId,
  MatchIdSchema,
  type MatchSide,
  OrderIdSchema,
  type Pair,
  PaymentIdSchema,
  type PaymentMethod,
  type PlayerId,
  type Round,
  type ScoringRules,
  type Side,
  type SlotSource,
  type TeamId,
  type TieId,
  type TournamentId,
  TournamentIdSchema,
  type UserId,
} from '../../../contract';

import { gatewayFee } from '../../../lib/money';

import { type SeedClock, iso, seedClock, VENUE_TIME_ZONE } from './clock';
import { buildPeople, ORGANISER, pid, userOf } from './people';
import { type Random, gamesFor, lcg, rallyEvents, rallyWinners, withEndChanges } from './rally';
import type { Seed } from './schema';

export const tid = (id: string): TournamentId => TournamentIdSchema.parse(id);
export const cid = (id: string) => CategoryIdSchema.parse(id);
export const mid = (id: string): MatchId => MatchIdSchema.parse(id);

export const DOUBLES_RULES: ScoringRules = {
  scoring: 'sideout',
  target: 11,
  winBy: 2,
  bestOf: 3,
  format: 'doubles',
  timeoutsPerGame: 2,
  timeoutSeconds: 60,
};
/** C-17: the Kolkata Open's men's singles is one game to 15 with rally scoring. */
export const SINGLES_RULES: ScoringRules = { ...DOUBLES_RULES, scoring: 'rally', target: 15, bestOf: 1, format: 'singles' };
/** The league plays one game to 11 in each match of a tie. */
export const LEAGUE_RULES: ScoringRules = { ...DOUBLES_RULES, bestOf: 1 };

export const REFEREES = ['S. Ghosh', 'P. Dutta', 'A. Paul', 'R. Sarkar'];
const MINUTE = 60_000;

export interface EntrySpec {
  tournamentId: TournamentId;
  category: Category;
  /** Player ids, or none for a league team. */
  players: string[];
  teamId?: TeamId;
  status?: Entry['status'];
  seed?: number;
  /** Day offset and venue time the entry was made at. */
  made: [day: number, time: string];
  /** How the fee was paid; `none` leaves the entry unpaid. */
  paid?: 'online' | 'desk' | 'none';
  partnerInvite?: Entry['partnerInvite'];
  wantsPartner?: boolean;
  number?: string;
  createdBy?: UserId;
  answers?: Record<string, string>;
}

export type MatchPlay =
  | { state: 'scheduled' }
  /** Played: the games as they ended. */
  | { state: 'done'; games: Pair[] }
  /** On court now: the winner of every rally so far, 0 for side A. */
  | { state: 'live'; rallies: string };

export interface MatchSpec {
  id: string;
  tournamentId: TournamentId;
  category: Category;
  round: Round;
  bracketMatchId?: string;
  court: CourtNumber;
  /** Scheduled start in milliseconds. */
  startMs: number;
  sides: [SideSpec, SideSpec];
  play: MatchPlay;
  tieId?: TieId;
  tieMatchId?: string;
  rules?: ScoringRules;
  movedFrom?: Match['movedFrom'];
  /** Minutes until the next match on the court: a played match's log ends inside them. Default 30. */
  slotMinutes?: number;
}
/** An entry (with the players on court, when they differ from the entry's) or where the side will come from. */
export type SideSpec = { entryId: EntryId | null; playerIds?: PlayerId[]; source?: SlotSource };

/** Collects the seed while the tournament files add to it, and keeps the counters that number things. */
export function createBuilder(now: Date) {
  const clock: SeedClock = seedClock(now);
  const people = buildPeople(clock);
  const seed: Seed = {
    anchor: { matchday: clock.day(0), timeZone: VENUE_TIME_ZONE, snapshotAt: iso(clock.snapshotMs) },
    users: people.users,
    organisers: [{ userId: ORGANISER.userId, name: ORGANISER.name, email: ORGANISER.email, addedAt: clock.at(-400, '10:00') }],
    players: people.players,
    contacts: people.contacts,
    tournaments: [],
    forms: [],
    entries: [],
    teams: [],
    ties: [],
    lineups: [],
    draws: [],
    matches: [],
    logs: {},
    courts: [],
    presence: [],
    follows: [],
    alerts: [],
    orders: [],
    payments: [],
    refunds: [],
    outbox: [],
    audit: [],
    enquiries: [],
    site: [],
    siteTicker: { items: [], updatedAt: null },
    siteStreams: { isOn: false, streams: [], updatedAt: null },
    media: [],
    mediaData: {},
    settings: {
      loginCodes: {
        channels: [
          { channel: 'email', isOn: true, costMinPaise: 0, costMaxPaise: 0, requirement: 'none' },
          { channel: 'whatsapp', isOn: true, costMinPaise: 12, costMaxPaise: 12, requirement: 'meta_business_verification' },
          { channel: 'sms', isOn: false, costMinPaise: 15, costMaxPaise: 25, requirement: 'dlt_registration' },
        ],
      },
      payments: {
        gateway: 'razorpay',
        mode: 'demo',
        isConnected: true,
        accountName: 'Flexon Ventures',
        feeBasisPoints: 200,
        feeGstBasisPoints: 1800,
        invoiceChannels: ['email', 'whatsapp'],
      },
    },
  };

  let entryCount = 0;
  let paymentCount = 0;
  let auditCount = 0;
  let matchCount = 0;
  const entryPlayers = new Map<EntryId, PlayerId[]>();

  function addEntry(spec: EntrySpec): EntryId {
    entryCount += 1;
    const id = EntryIdSchema.parse(`${spec.tournamentId}-e${String(entryCount).padStart(3, '0')}`);
    const createdAt = clock.at(spec.made[0], spec.made[1]);
    const playerIds = spec.players.map(pid);
    const createdBy = spec.createdBy ?? (playerIds[0] ? userOf(playerIds[0]) : ORGANISER.userId);
    const paid = spec.paid ?? 'online';
    let paymentId: Entry['paymentId'] = null;
    let paidAt: Instant | null = null;
    if (paid !== 'none') {
      paymentCount += 1;
      const n = String(paymentCount).padStart(4, '0');
      paymentId = PaymentIdSchema.parse(`pay-${n}`);
      paidAt = iso(Date.parse(createdAt) + 3 * MINUTE);
      const amountPaise = spec.category.feePaise;
      const method: PaymentMethod = paid === 'desk' ? 'desk' : (['upi', 'upi', 'card', 'upi', 'netbanking'] as const)[paymentCount % 5] ?? 'upi';
      const orderId = paid === 'desk' ? null : OrderIdSchema.parse(`ord-${n}`);
      if (orderId) {
        seed.orders.push({
          id: orderId,
          entryId: id,
          amountPaise,
          currency: 'INR',
          status: 'paid',
          gatewayOrderId: `order_demo${n}`,
          createdBy,
          createdAt,
        });
      }
      seed.payments.push({
        id: paymentId,
        orderId,
        entryId: id,
        tournamentId: spec.tournamentId,
        amountPaise,
        gatewayFeePaise: paid === 'desk' ? 0 : gatewayFee(amountPaise).totalPaise,
        refundedPaise: 0,
        method,
        status: 'paid',
        gatewayPaymentId: paid === 'desk' ? null : `pay_demo${n}`,
        receiptNumber: `FXR-${n}`,
        invoiceNumber: `FXI-${n}`,
        paidBy: createdBy,
        paidAt,
      });
    }
    seed.entries.push({
      id,
      number: spec.number ?? `FX-${2500 + entryCount}`,
      tournamentId: spec.tournamentId,
      categoryId: spec.category.id,
      checkedInAt: null,
      playerIds,
      teamId: spec.teamId ?? null,
      seed: spec.seed ?? null,
      status: spec.status ?? 'confirmed',
      partnerInvite: spec.partnerInvite ?? null,
      wantsPartner: spec.wantsPartner ?? false,
      answers: spec.answers ?? {},
      acceptedRulesAt: createdAt,
      paymentId,
      paidAt,
      isPaidAtDesk: paid === 'desk',
      createdBy,
      createdAt,
      updatedAt: paidAt ?? createdAt,
    });
    entryPlayers.set(id, playerIds);
    return id;
  }

  /** A side made of an entry: the entry's players are the players on court. */
  const side = (spec: SideSpec): MatchSide => ({
    entryId: spec.entryId,
    playerIds: spec.playerIds ?? (spec.entryId ? (entryPlayers.get(spec.entryId) ?? []) : []),
    source: spec.source ?? null,
  });

  function addMatch(spec: MatchSpec): Match {
    matchCount += 1;
    const id = mid(spec.id);
    const rules = spec.rules ?? spec.category.rules;
    const rand: Random = lcg(1000 + matchCount * 17);
    const referee = REFEREES[spec.court - 1] ?? 'Referee';
    const match: Match = {
      id,
      tournamentId: spec.tournamentId,
      categoryId: spec.category.id,
      tieId: spec.tieId ?? null,
      tieMatchId: spec.tieMatchId ?? null,
      round: spec.round,
      bracketMatchId: spec.bracketMatchId ?? null,
      court: spec.court,
      scheduledAt: iso(spec.startMs),
      status: 'scheduled',
      sides: [side(spec.sides[0]), side(spec.sides[1])],
      rules,
      firstServer: 0,
      calledAt: null,
      callExtendedMinutes: 0,
      suspension: null,
      startedAt: null,
      completedAt: null,
      result: null,
      movedFrom: spec.movedFrom ?? null,
      corrections: [],
    };
    if (spec.play.state === 'done') {
      const { games } = spec.play;
      const startedAt = spec.startMs + 2 * MINUTE;
      const span = ((spec.slotMinutes ?? 30) - 5) * MINUTE;
      const { events, endMs } = rallyEvents(id, rallyWinners(games, rules, 0, rand), startedAt, rand, span);
      const gamesWon: Pair = [games.filter((g) => g[0] > g[1]).length, games.filter((g) => g[1] > g[0]).length];
      const confirmedAt = iso(endMs + 45_000);
      seed.logs[id] = withEndChanges(id, events, rules, 0);
      Object.assign(match, {
        status: 'completed',
        calledAt: iso(spec.startMs - 5 * MINUTE),
        startedAt: iso(startedAt),
        completedAt: confirmedAt,
        result: {
          winner: gamesWon[0] > gamesWon[1] ? 0 : 1,
          games,
          gamesWon,
          walkover: false,
          walkoverReason: null,
          confirmedAt,
          confirmedBy: referee,
        },
      } satisfies Partial<Match>);
    } else if (spec.play.state === 'live') {
      const winners = [...spec.play.rallies].map((w): Side => (w === '0' ? 0 : 1));
      // Timed backwards from the snapshot: the last rally is a few seconds old.
      const { events, endMs } = rallyEvents(id, winners, 0, rand);
      const shift = clock.snapshotMs - 20_000 - endMs;
      seed.logs[id] = withEndChanges(id, events.map((event) => ({ ...event, at: iso(Date.parse(event.at) + shift) })), rules, 0);
      Object.assign(match, {
        status: 'live',
        calledAt: iso(shift - 4 * MINUTE),
        startedAt: iso(shift),
      } satisfies Partial<Match>);
    }
    seed.matches.push(match);
    return match;
  }

  function addAudit(entry: {
    at: Instant;
    action: AuditAction;
    /** Who did it: the organiser (default), the system, a court's referee, or a player or owner by their player id. */
    by?: 'organiser' | 'system' | { court: CourtNumber } | { role: 'player' | 'owner'; player: string };
    tournamentId?: TournamentId;
    matchId?: MatchId;
    tieId?: TieId;
    entryId?: EntryId;
    teamId?: TeamId;
    paymentId?: AuditEntry['paymentId'];
    reason?: string;
    before?: AuditEntry['before'];
    after?: AuditEntry['after'];
  }): void {
    auditCount += 1;
    const by = entry.by ?? 'organiser';
    const actor: AuditEntry['actor'] =
      by === 'organiser'
        ? { role: 'organiser', userId: ORGANISER.userId, name: ORGANISER.name, court: null }
        : by === 'system'
          ? { role: 'system', userId: null, name: 'Flexon', court: null }
          : 'court' in by
            ? { role: 'referee', userId: null, name: REFEREES[by.court - 1] ?? 'Referee', court: by.court }
            : { role: by.role, userId: userOf(by.player), name: people.players.find((p) => p.id === by.player)?.name ?? by.player, court: null };
    seed.audit.push({
      id: AuditIdSchema.parse(`audit-${String(auditCount).padStart(4, '0')}`),
      at: entry.at,
      actor,
      action: entry.action,
      tournamentId: entry.tournamentId ?? null,
      matchId: entry.matchId ?? null,
      tieId: entry.tieId ?? null,
      entryId: entry.entryId ?? null,
      teamId: entry.teamId ?? null,
      paymentId: entry.paymentId ?? null,
      reason: entry.reason ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
    });
  }

  /** A result for a seeded match that the prototype gives no score for. `seedNumber` keeps it stable. */
  const scoreline = (winner: Side, rules: ScoringRules, seedNumber: number): Pair[] => {
    const rand = lcg(seedNumber * 7919 + 13);
    return gamesFor(winner, rand() < 0.7, rules, rand);
  };

  return { clock, seed, addEntry, addMatch, addAudit, scoreline, entryPlayers };
}
export type Builder = ReturnType<typeof createBuilder>;

/** Round-robin pairings as the draw engine orders them (circle method), as positions in the group. */
export const ROUND_ROBIN: Record<number, [number, number][][]> = {
  3: [[[1, 2]], [[0, 2]], [[0, 1]]],
  4: [
    [[0, 3], [1, 2]],
    [[0, 2], [3, 1]],
    [[0, 1], [2, 3]],
  ],
};

/**
 * Gives each item a court and a start: slots `gapMinutes` apart from `firstMs`, at most `courtCount` items
 * in a slot, and nobody in two items of one slot. Fixture authoring for the seed only: a published schedule
 * comes from the schedule engine.
 */
export function placeInSlots<T extends { players: readonly string[] }>(
  items: readonly T[],
  firstMs: number,
  gapMinutes: number,
  courtCount: number,
): (T & { court: CourtNumber; startMs: number })[] {
  const slots: { busy: Set<string>; count: number }[] = [];
  return items.map((item) => {
    let index = slots.findIndex((slot) => slot.count < courtCount && item.players.every((p) => !slot.busy.has(p)));
    if (index === -1) index = slots.push({ busy: new Set(), count: 0 }) - 1;
    const slot = slots[index] as { busy: Set<string>; count: number };
    item.players.forEach((p) => slot.busy.add(p));
    slot.count += 1;
    return { ...item, court: slot.count, startMs: firstMs + index * gapMinutes * MINUTE };
  });
}
