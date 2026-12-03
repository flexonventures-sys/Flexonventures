/** Enquiries from Builds, Events and Venues (L-01), the audit log, and the organiser's day board. */
import type { z } from 'zod';

import { type CourtBoardSchema, EnquirySchema, channels } from '../../../contract';
import { daySummary } from '../../../lib/schedule';
import { audit as log, emit, fail, isOnCourt, need, nextId, notStarted, page } from '../ctx';
import { needsYou } from '../domain/board';
import { courtState } from '../domain/play';
import { daysBetween, venueDate } from '../time';
import { matchView, refereeConnection } from '../views';

import type { Handlers } from './types';

const HOUR = 3_600_000;
/** SEC-15: enquiries one device, or one mobile, may send in an hour. The backend also counts per IP and asks for a bot check. */
export const ENQUIRIES_PER_HOUR = 5;

export const enquiries: Handlers<'enquiries'> = {
  create: (input, ctx) => {
    const { db } = ctx;
    const key = `enquiry:${input.clientId}`;
    const sent = db.enquiries.find((e) => e.id === db.runtime.clientIds[key]);
    if (sent) return sent;
    // SEC-15: at most ENQUIRIES_PER_HOUR an hour from one device, and as many for one mobile; a repeat of the same `clientId` above is free.
    const recent = db.enquiries.filter((e) => ctx.now - Date.parse(e.createdAt) < HOUR);
    const fromDevice = recent.filter((e) => db.runtime.clientIds[`enquiry-origin:${e.id}`] === ctx.origin);
    const fromMobile = recent.filter((e) => e.mobile === input.mobile);
    for (const list of [fromDevice, fromMobile]) {
      const oldest = list[list.length - 1];
      if (oldest && list.length >= ENQUIRIES_PER_HOUR) fail('rate_limited', 'Too many enquiries: try again later', undefined, { retryAt: new Date(Date.parse(oldest.createdAt) + HOUR).toISOString() });
    }
    const { clientId: _clientId, ...fields } = input;
    const enquiry = EnquirySchema.parse({ ...fields, id: nextId(db, 'enquiry', 'enq'), createdAt: ctx.at });
    db.runtime.clientIds[`enquiry-origin:${enquiry.id}`] = ctx.origin;
    db.enquiries.unshift(enquiry);
    db.runtime.clientIds[key] = enquiry.id;
    emit(ctx, channels.organiserEntries, { type: 'enquiry', enquiryId: enquiry.id });
    return enquiry;
  },

  list: (input, ctx) => page(ctx.db.enquiries.filter((e) => (input.pillar === undefined || e.pillar === input.pillar) && (input.isNew === undefined || e.isNew === input.isNew)), input),

  markRead: (input, ctx) => {
    const read = ctx.db.enquiries.filter((e) => e.isNew && (input.enquiryIds === 'all' || input.enquiryIds.includes(e.id)));
    for (const enquiry of read) enquiry.isNew = false;
    const [first] = read;
    if (first) {
      log(ctx, 'enquiry_read', { after: { enquiryIds: read.map((e) => e.id) } });
      emit(ctx, channels.organiserEntries, { type: 'enquiry', enquiryId: first.id });
    }
    return { newCount: ctx.db.enquiries.filter((e) => e.isNew).length };
  },
};

export const system: Handlers<'system'> = {
  now: (_input, ctx) => ({ now: ctx.at, venueDate: venueDate(ctx.now, ctx.db.anchor.timeZone), timeZone: ctx.db.anchor.timeZone }),
};

export const audit: Handlers<'audit'> = {
  list: (input, ctx) => {
    const zone = ctx.db.anchor.timeZone;
    const found = ctx.db.audit
      .filter((a) => (input.tournamentId === undefined || a.tournamentId === input.tournamentId) && (input.matchId === undefined || a.matchId === input.matchId))
      .filter((a) => (input.entryId === undefined || a.entryId === input.entryId) && (input.teamId === undefined || a.teamId === input.teamId))
      .filter((a) => (input.action === undefined || a.action === input.action) && (input.day === undefined || venueDate(a.at, zone) === input.day))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (a.id < b.id ? 1 : -1));
    return page(found, input);
  },
};

export const organiser: Handlers<'organiser'> = {
  getDayBoard: (input, ctx) => {
    const { db } = ctx;
    const zoneOf = (tournamentId: string) => db.tournaments.find((t) => t.id === tournamentId)?.venue.timeZone ?? db.anchor.timeZone;
    const date = input.date ?? venueDate(ctx.now, db.anchor.timeZone);
    const today = db.matches.filter((m) => venueDate(m.scheduledAt, zoneOf(m.tournamentId)) === date);
    const tournaments = db.tournaments
      .map((t) => ({ tournament: t, matchCount: today.filter((m) => m.tournamentId === t.id).length }))
      .filter((t) => t.matchCount > 0)
      .sort((a, b) => b.matchCount - a.matchCount)
      .map(({ tournament, matchCount }) => {
        const of = daysBetween(tournament.startsOn, tournament.endsOn) + 1;
        const number = daysBetween(tournament.startsOn, date) + 1;
        return { tournamentId: tournament.id, name: tournament.name, day: number >= 1 && number <= of ? { number, of } : null, matchCount };
      });
    if (input.tournamentId) need(db.tournaments.find((t) => t.id === input.tournamentId), `tournament ${input.tournamentId}`);
    const chosen = input.tournamentId ?? tournaments[0]?.tournamentId ?? null;
    const mine = today.filter((m) => m.tournamentId === chosen);
    return {
      date,
      tournaments,
      tournamentId: chosen,
      summary: daySummary(mine.map((m) => ({ id: m.id, status: m.status === 'completed' ? ('done' as const) : isOnCourt(m) ? ('live' as const) : ('upcoming' as const), startsAt: m.scheduledAt, court: m.court })), ctx.at),
      courts: db.courts.map((court): z.input<typeof CourtBoardSchema> => {
        const { state, match, next } = courtState(ctx, court.number);
        return {
          court: court.number,
          refereeName: court.refereeName,
          hasStream: court.streamUrl !== null,
          state,
          match: match ? matchView(ctx, match) : null,
          elapsedSeconds: match?.startedAt ? Math.max(0, Math.round((ctx.now - Date.parse(match.startedAt)) / 1000)) : null,
          referee: refereeConnection(ctx, court.number),
          next: next ? matchView(ctx, next) : null,
        };
      }),
      upNext: mine
        .filter(notStarted)
        .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt) || a.court - b.court)
        .map((m) => matchView(ctx, m)),
      needsYou: needsYou(ctx),
    };
  },

  listNeedsYou: (_input, ctx) => needsYou(ctx),
};
