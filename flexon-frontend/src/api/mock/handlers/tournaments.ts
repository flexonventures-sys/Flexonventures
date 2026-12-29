/** Tournaments and their six steps (state machine 1). */
import { type Category, CategorySchema, type Champion, type Tournament, TournamentSchema, channels } from '../../../contract';
import { sportOf, sportRules } from '../../../lib/sports';
import { type Ctx, alertUsers, audit, emit, fail, formOf, need, notStarted, ownerOf, page, tournamentFollowers, tournamentOf, usersOfEntry } from '../ctx';
import { isOver, withdrawEntry } from '../domain/entries';
import { isInviteOnly, newCaptainKey } from '../domain/invite';
import { isTournamentPhoto, setTournamentPhotos } from '../domain/media';
import { bracketOf, drawOf, groupTables, knockoutWinner, leagueTable, playoffTies, refreshRules } from '../domain/tables';
import { disciplinesOf, phaseOf, tournamentView } from '../views';

import type { Handlers } from './types';

/** Production: every sport runs tournaments now. */
const SPORTS = [
  { key: 'pickleball', name: 'Pickleball', isLive: true },
  { key: 'padel', name: 'Padel', isLive: true },
  { key: 'badminton', name: 'Badminton', isLive: true },
  { key: 'tennis', name: 'Tennis', isLive: true },
  { key: 'table_tennis', name: 'Table tennis', isLive: true },
  { key: 'squash', name: 'Squash', isLive: true },
] as const;

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tournament';
const updated = (ctx: Ctx, tournament: Tournament) => {
  tournament.updatedAt = ctx.at;
  emit(ctx, channels.tournament(tournament.id), { type: 'updated', tournamentId: tournament.id });
};
/** Organisers also see drafts and cancelled tournaments; everyone else what is published. */
const isVisible = (ctx: Ctx, tournament: Tournament) => tournament.publishedAt !== null || ctx.session?.role === 'organiser';

/** The champion of each category: the final's winner, or the top of the table when there is no knockout. */
function championsOf(ctx: Ctx, tournament: Tournament): Champion[] {
  const { db } = ctx;
  return tournament.categories.flatMap((category): Champion[] => {
    // A league's player registration is not played: only its teams have a champion.
    if (tournament.type === 'league' && category.discipline !== 'team') return [];
    let entryId: string | null = null;
    if (tournament.type === 'league') {
      // Production: with Gold and Silver cups the champion is the Gold Cup's winner.
      const final = playoffTies(db, tournament.id).find((t) => t.stage === 'final' && t.cup !== 'silver');
      const winner = final ? knockoutWinner(db, tournament, final) : null;
      const teamId = final && winner !== null ? (winner === 0 ? final.teamAId : final.teamBId) : (leagueTable(db, tournament)[0]?.id ?? null);
      entryId = db.teams.find((t) => t.id === teamId)?.entryId ?? null;
    } else {
      const rounds = bracketOf(db, tournament, category).rounds;
      const final = rounds[rounds.length - 1]?.[0];
      const draw = drawOf(db, category.id);
      if (final) entryId = final.winner === null ? null : final.slots[final.winner].entryId;
      else if (draw) entryId = groupTables(db, tournament, draw)[0]?.rows[0]?.id ?? null;
    }
    const entry = db.entries.find((e) => e.id === entryId);
    return entry ? [{ categoryId: category.id, entryId: entry.id, playerIds: entry.playerIds, teamId: entry.teamId }] : [];
  });
}

/**
 * Who hears from the organiser about a tournament or some of its categories: the people of every entry that is
 * still in (owners of league teams in the owner view), and the followers of the tournament or of those categories.
 */
function audienceOf(ctx: Ctx, tournament: Tournament, categoryIds: 'all' | readonly string[]): { players: string[]; owners: string[] } {
  const { db } = ctx;
  const chosen = categoryIds === 'all' ? null : categoryIds.map((id) => need(tournament.categories.find((c) => c.id === id), `category ${id}`).id as string);
  const inScope = (categoryId: string) => chosen === null || chosen.includes(categoryId);
  const entries = db.entries.filter((e) => e.tournamentId === tournament.id && inScope(e.categoryId) && !isOver(e));
  const owners = new Set(entries.flatMap((e) => ownerOf(db, e.teamId) ?? []));
  const followers = db.follows
    .filter((f) => f.tournaments.some((t) => t.tournamentId === tournament.id && (chosen === null || t.categories === 'all' || t.categories.some((id) => chosen.includes(id)))))
    .map((f) => f.userId);
  const players = new Set([...entries.filter((e) => !e.teamId).flatMap((e) => usersOfEntry(db, e)), ...followers]);
  return { players: [...players], owners: [...owners] };
}
const recipients = (audience: { players: string[]; owners: string[] }) => new Set([...audience.players, ...audience.owners]).size;

const FEATURED_NEEDS_CREATIVE = 'A featured tournament needs a cover photo or a promo video: the home slideshow is made of them';
/** In the home slideshow: featured, with a creative to show, and not over. */
const isInSlideshow = (t: Tournament) => (t.isFeatured ?? false) && ((t.coverPhotoId ?? null) !== null || (t.promoVideo ?? null) !== null) && (t.status === 'upcoming' || t.status === 'live');

export const tournaments: Handlers<'tournaments'> = {
  list: (input, ctx) => {
    const found = ctx.db.tournaments
      .filter((t) => isVisible(ctx, t))
      .filter((t) => (input.status === undefined || t.status === input.status) && (input.type === undefined || disciplinesOf(t).includes(input.type)))
      .filter((t) => input.sport === undefined || t.sport === input.sport)
      .filter((t) => input.isOpenForEntry === undefined || (phaseOf(ctx, t.id) === 'open') === input.isOpenForEntry)
      .filter((t) => input.featured === undefined || isInSlideshow(t) === input.featured)
      .sort((a, b) => (a.startsOn < b.startsOn ? 1 : a.startsOn > b.startsOn ? -1 : 0));
    // The slideshow: live first, then the soonest.
    if (input.featured) found.sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live') || a.startsOn.localeCompare(b.startsOn));
    const { items, ...rest } = page(found, input);
    return { items: items.map((t) => tournamentView(ctx, t)), ...rest };
  },

  get: (input, ctx) => {
    const tournament = tournamentOf(ctx.db, input.tournamentId);
    return isVisible(ctx, tournament) ? tournamentView(ctx, tournament, input.inviteKey) : fail('not_found', 'There is no such tournament');
  },

  getForm: (input, ctx) => formOf(ctx.db, tournamentOf(ctx.db, input.tournamentId).id),

  countByFormat: (_input, ctx) =>
    (['singles', 'doubles', 'league'] as const).map((type) => ({
      type,
      tournamentCount: ctx.db.tournaments.filter((t) => t.publishedAt !== null && t.status !== 'cancelled' && disciplinesOf(t).includes(type)).length,
    })),

  listSports: () => [...SPORTS],

  countBySport: (_input, ctx) =>
    SPORTS.map((s) => ({
      sport: s.key,
      tournamentCount: ctx.db.tournaments.filter((t) => t.publishedAt !== null && t.status !== 'cancelled' && t.sport === s.key).length,
    })),

  create: (input, ctx) => {
    const { db } = ctx;
    const key = `tournament:${input.clientId}`;
    const made = db.tournaments.find((t) => t.id === db.runtime.clientIds[key]);
    if (made) return tournamentView(ctx, made);
    if (input.endsOn < input.startsOn) fail('validation', 'The end date is before the start date', 'endsOn');
    if (Date.parse(input.form.controls.closesAt) <= Date.parse(input.form.controls.opensAt)) fail('validation', 'Entries must close after they open', 'form.controls.closesAt');
    if (input.type === 'league' && !input.league) fail('validation', 'A league needs its team and squad settings', 'league');
    if (!sportOf(input.sport).hasSingles && input.type === 'singles') fail('validation', 'This sport is played in pairs', 'type');
    // Padel: a category of single players only for partner formats (Americano, Mexicano), whose matches are doubles.
    if (!sportOf(input.sport).hasSingles && input.categories.some((c) => c.discipline === 'singles' && c.rules?.format !== 'doubles')) fail('validation', 'This sport is played in pairs', 'categories');
    if (input.league && input.league.squadMin > input.league.squadMax) fail('validation', 'The squad minimum is above the maximum', 'league.squadMin');
    if (input.isFeatured && !input.coverPhotoId && !input.promoVideo) fail('validation', FEATURED_NEEDS_CREATIVE, 'isFeatured');
    let id = slug(input.name);
    for (let n = 2; db.tournaments.some((t) => t.id === id); n += 1) id = `${slug(input.name)}-${n}`;
    const tournament = TournamentSchema.parse({
      id,
      name: input.name,
      sport: input.sport,
      type: input.type,
      status: 'upcoming',
      venue: { name: input.venueName, timeZone: db.anchor.timeZone },
      courtCount: input.courtCount,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      format: input.format,
      league: input.type === 'league' ? input.league : null,
      // C-18: singles starts as one game to 15 with rally scoring; everything else as best of 3 to 11, side-out.
      categories: input.categories.map((c, i) => ({ ...c, id: `${id}-c${i + 1}`, tournamentId: id, isOffered: c.isOffered ?? true, rules: c.rules ?? sportRules(input.sport, c.discipline === 'singles' ? 'singles' : 'doubles') })),
      extraRules: [],
      champions: [],
      coverPhotoId: null,
      galleryIds: [],
      promoVideo: input.promoVideo ?? null,
      isFeatured: input.isFeatured ?? false,
      publishedAt: ctx.at,
      schedulePublishedAt: null,
      resultsPublishedAt: null,
      createdAt: ctx.at,
      updatedAt: ctx.at,
    });
    // D-25: the photos uploaded for the draft become the tournament's.
    for (const photo of db.media) if (photo.ownerId === input.clientId && isTournamentPhoto(photo.purpose)) photo.ownerId = tournament.id;
    setTournamentPhotos(ctx, tournament, input, '');
    db.tournaments.push(tournament);
    db.forms.push({ tournamentId: tournament.id, form: input.form });
    db.runtime.clientIds[key] = tournament.id;
    // A league's team registration opens only from the captain link the organiser shares.
    if (tournament.categories.some((c) => isInviteOnly(tournament, c))) newCaptainKey(db, tournament.id);
    audit(ctx, 'tournament_publish', { tournamentId: tournament.id });
    updated(ctx, tournament);
    return tournamentView(ctx, tournament);
  },

  newCaptainLink: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    if (!tournament.categories.some((c) => isInviteOnly(tournament, c))) fail('invalid_state', 'Only a league with team registration has a captain link');
    newCaptainKey(db, tournament.id);
    audit(ctx, 'tournament_edit', { tournamentId: tournament.id, reason: 'New captain link: the old one no longer opens the team registration' });
    return tournamentView(ctx, tournament);
  },

  update: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    const { patch } = input;
    const before = { name: tournament.name, venueName: tournament.venue.name, startsOn: tournament.startsOn, endsOn: tournament.endsOn, courtCount: tournament.courtCount, format: tournament.format };
    // What is still free (state machine 1): the draw's numbers until a draw is confirmed; courts and dates until the schedule is published.
    const hasDraw = db.draws.some((d) => d.tournamentId === tournament.id && d.status === 'confirmed') || db.ties.some((t) => t.tournamentId === tournament.id);
    const format = patch.format;
    if (format && hasDraw && (format.stage !== tournament.format.stage || format.groupCount !== tournament.format.groupCount || format.qualifiersPerGroup !== tournament.format.qualifiersPerGroup)) {
      fail('invalid_state', 'The draw is confirmed: groups and qualifiers can no longer change', 'patch.format');
    }
    const isScheduleOut = tournament.schedulePublishedAt !== null;
    const changesDay = format !== undefined && (format.matchMinutes !== tournament.format.matchMinutes || format.firstMatchTime !== tournament.format.firstMatchTime);
    if (isScheduleOut && (patch.courtCount !== undefined || patch.startsOn !== undefined || patch.endsOn !== undefined || changesDay)) {
      fail('invalid_state', 'The schedule is published: courts, dates and match times can no longer change', 'patch');
    }
    if (patch.league !== undefined && hasDraw) fail('invalid_state', 'The ties are made: the league settings can no longer change', 'patch.league');
    const next = { ...tournament, ...patch };
    if ((patch.endsOn ?? tournament.endsOn) < (patch.startsOn ?? tournament.startsOn)) fail('validation', 'The end date is before the start date', 'patch.endsOn');
    // Featuring needs a creative: the cover photo or the promo video it will have after this change.
    const coverAfter = patch.coverPhotoId !== undefined ? patch.coverPhotoId : tournament.coverPhotoId;
    const videoAfter = patch.promoVideo !== undefined ? patch.promoVideo : tournament.promoVideo;
    if (patch.isFeatured && !coverAfter && !videoAfter) fail('validation', FEATURED_NEEDS_CREATIVE, 'patch.isFeatured');
    Object.assign(tournament, {
      name: next.name,
      startsOn: next.startsOn,
      endsOn: next.endsOn,
      courtCount: next.courtCount,
      format: next.format,
      league: tournament.type === 'league' ? (patch.league ?? tournament.league) : null,
      extraRules: next.extraRules,
      venue: { ...tournament.venue, name: patch.venueName ?? tournament.venue.name },
    } satisfies Partial<Tournament>);
    setTournamentPhotos(ctx, tournament, patch, 'patch.');
    if (patch.promoVideo !== undefined) tournament.promoVideo = patch.promoVideo;
    if (patch.isFeatured !== undefined) tournament.isFeatured = patch.isFeatured;
    audit(ctx, 'tournament_edit', { tournamentId: tournament.id, before, after: { name: tournament.name, venueName: tournament.venue.name, startsOn: tournament.startsOn, endsOn: tournament.endsOn, courtCount: tournament.courtCount, format: tournament.format } });
    // ORG-076: new dates (a postponement) reach everyone entered and every follower.
    if (before.startsOn !== tournament.startsOn || before.endsOn !== tournament.endsOn) {
      const people = audienceOf(ctx, tournament, 'all');
      const body = { kind: 'tournament_dates' as const, from: { startsOn: before.startsOn, endsOn: before.endsOn }, to: { startsOn: tournament.startsOn, endsOn: tournament.endsOn } };
      const link = { type: 'tournament' as const, tournamentId: tournament.id };
      alertUsers(ctx, people.players, { audience: 'player', tournamentId: tournament.id, body, link });
      alertUsers(ctx, people.owners, { audience: 'owner', tournamentId: tournament.id, body, link });
    }
    updated(ctx, tournament);
    return tournamentView(ctx, tournament);
  },

  saveCategories: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    const kept = new Set(input.categories.flatMap((c) => c.id ?? []));
    for (const category of tournament.categories) {
      if (!kept.has(category.id) && !category.reEntryOf && db.entries.some((e) => e.categoryId === category.id && !isOver(e))) fail('conflict', `${category.name} has entries and cannot be removed`, 'categories');
    }
    let made = tournament.categories.length;
    // A second chance is made on the Draw tab, not in the builder: an edit that does not name it leaves it alone.
    const kept2 = tournament.categories.filter((c) => c.reEntryOf && !kept.has(c.id));
    tournament.categories = [...input.categories.map((draft): Category => {
      const current = tournament.categories.find((c) => c.id === draft.id);
      if (draft.id && !current) fail('not_found', `There is no category ${draft.id}`);
      const rules = draft.rules ?? current?.rules ?? sportRules(tournament.sport, draft.discipline === 'singles' ? 'singles' : 'doubles');
      // A category's scoring is free until it has a result.
      if (current && JSON.stringify(rules) !== JSON.stringify(current.rules) && db.matches.some((m) => m.categoryId === current.id && !notStarted(m))) {
        fail('conflict', `${current.name} has results: its scoring can no longer change`, 'categories');
      }
      // A category's format is free until its draw is made.
      if (current && (draft.formatId ?? null) !== (current.formatId ?? null) && db.draws.some((d) => d.categoryId === current.id)) {
        fail('conflict', `${current.name} has a draw: its format can no longer change`, 'categories');
      }
      return CategorySchema.parse({ ...draft, id: current?.id ?? `${tournament.id}-c${(made += 1)}`, tournamentId: tournament.id, isOffered: draft.isOffered ?? current?.isOffered ?? true, rules });
    }), ...kept2];
    for (const category of tournament.categories) refreshRules(db, tournament, category);
    audit(ctx, 'tournament_edit', { tournamentId: tournament.id, after: { categories: tournament.categories.map((c) => c.name) } });
    updated(ctx, tournament);
    return tournamentView(ctx, tournament);
  },

  updateForm: (input, ctx) => {
    const tournament = tournamentOf(ctx.db, input.tournamentId);
    if (Date.parse(input.form.controls.closesAt) <= Date.parse(input.form.controls.opensAt)) fail('validation', 'Entries must close after they open', 'form.controls.closesAt');
    const stored = ctx.db.forms.find((f) => f.tournamentId === tournament.id);
    if (stored) stored.form = input.form;
    else ctx.db.forms.push({ tournamentId: tournament.id, form: input.form });
    audit(ctx, 'tournament_edit', { tournamentId: tournament.id, after: { form: true } });
    updated(ctx, tournament);
    return input.form;
  },

  setEntriesClosed: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    const { controls } = formOf(db, tournament.id);
    const isClosed = phaseOf(ctx, tournament.id) === 'closed';
    if (input.isClosed) {
      if (controls.closedByOrganiserAt === null && !isClosed) {
        controls.closedByOrganiserAt = ctx.at;
        for (const entry of db.entries.filter((e) => e.tournamentId === tournament.id && e.status === 'pending_payment' && !e.teamId)) withdrawEntry(ctx, entry, 'withdrawn', 'Entries closed before the fee was paid', 'none');
        audit(ctx, 'entries_close', { tournamentId: tournament.id });
        updated(ctx, tournament);
      }
      return tournamentView(ctx, tournament);
    }
    if (!isClosed) return tournamentView(ctx, tournament);
    if (db.draws.some((d) => d.tournamentId === tournament.id && d.status === 'confirmed') || db.ties.some((t) => t.tournamentId === tournament.id)) {
      fail('invalid_state', 'A draw is confirmed: entries cannot be reopened');
    }
    const closesAt = input.closesAt ?? controls.closesAt;
    if (Date.parse(closesAt) <= ctx.now) fail('validation', 'Give a closing date in the future', 'closesAt');
    controls.closesAt = closesAt;
    controls.closedByOrganiserAt = null;
    db.draws = db.draws.filter((d) => d.tournamentId !== tournament.id);
    audit(ctx, 'entries_reopen', { tournamentId: tournament.id, after: { closesAt } });
    updated(ctx, tournament);
    return tournamentView(ctx, tournament);
  },

  publishResults: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    if (tournament.status === 'completed') return tournamentView(ctx, tournament);
    if (tournament.status === 'cancelled' || tournament.schedulePublishedAt === null) fail('invalid_state', 'The schedule is not published yet');
    const unfinished = db.matches.filter((m) => m.tournamentId === tournament.id && m.status !== 'completed').length;
    if (unfinished > 0) fail('invalid_state', `${unfinished} matches are not completed yet`, undefined, { unfinished });
    tournament.status = 'completed';
    tournament.resultsPublishedAt = ctx.at;
    tournament.champions = championsOf(ctx, tournament);
    for (const playerId of tournament.champions.flatMap((c) => c.playerIds)) {
      const player = db.players.find((p) => p.id === playerId);
      if (player) player.stats.titles += 1;
    }
    audit(ctx, 'results_publish', { tournamentId: tournament.id, after: { champions: tournament.champions.map((c) => c.entryId) } });
    updated(ctx, tournament);
    alertUsers(ctx, tournamentFollowers(db, tournament.id), {
      audience: 'player',
      tournamentId: tournament.id,
      body: { kind: 'results_published' },
      link: { type: 'tournament', tournamentId: tournament.id },
    });
    return tournamentView(ctx, tournament);
  },

  // Open point 10: who is told beyond the entrants, and what a part-played tournament refunds, is not decided.
  cancel: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    if (tournament.status === 'cancelled') return tournamentView(ctx, tournament);
    if (tournament.status === 'completed') fail('invalid_state', 'A completed tournament cannot be cancelled');
    tournament.status = 'cancelled';
    for (const entry of db.entries.filter((e) => e.tournamentId === tournament.id && !isOver(e))) withdrawEntry(ctx, entry, 'withdrawn', input.reason, 'full');
    audit(ctx, 'tournament_cancel', { tournamentId: tournament.id, reason: input.reason });
    updated(ctx, tournament);
    return tournamentView(ctx, tournament);
  },

  remove: (input, ctx) => {
    const { db } = ctx;
    const tournament = tournamentOf(db, input.tournamentId);
    const id = tournament.id;
    const entryIds = new Set(db.entries.filter((e) => e.tournamentId === id).map((e) => e.id as string));
    if (db.orders.some((o) => entryIds.has(o.entryId) && o.status === 'paid') || db.payments.some((p) => p.tournamentId === id))
      fail('invalid_state', 'Money was paid for this tournament: cancel it instead, so the refunds and records stay', 'tournamentId');
    if (db.matches.some((m) => m.tournamentId === id && m.status !== 'scheduled'))
      fail('invalid_state', 'A match of this tournament has started: cancel it instead, so the results stay', 'tournamentId');
    const matchIds = new Set(db.matches.filter((m) => m.tournamentId === id).map((m) => m.id as string));
    const tieIds = new Set(db.ties.filter((t) => t.tournamentId === id).map((t) => t.id as string));
    db.tournaments = db.tournaments.filter((t) => t.id !== id);
    db.forms = db.forms.filter((f) => f.tournamentId !== id);
    db.entries = db.entries.filter((e) => e.tournamentId !== id);
    db.teams = db.teams.filter((t) => t.tournamentId !== id);
    db.lineups = db.lineups.filter((l) => !tieIds.has(l.tieId));
    db.ties = db.ties.filter((t) => t.tournamentId !== id);
    db.draws = db.draws.filter((d) => d.tournamentId !== id);
    db.matches = db.matches.filter((m) => m.tournamentId !== id);
    for (const matchId of matchIds) delete db.logs[matchId as keyof typeof db.logs];
    db.alerts = db.alerts.filter((a) => a.tournamentId !== id);
    for (const f of db.follows) {
      f.tournaments = f.tournaments.filter((t) => t.tournamentId !== id);
      f.matchIds = f.matchIds.filter((m) => !matchIds.has(m));
    }
    for (const [key, made] of Object.entries(db.runtime.clientIds)) if (made === id) delete db.runtime.clientIds[key];
    delete db.runtime.scheduleDrafts[id];
    audit(ctx, 'tournament_remove', { tournamentId: id, reason: tournament.name });
    emit(ctx, channels.tournament(id), { type: 'updated', tournamentId: id });
    return { tournamentId: id, removed: true as const };
  },

  previewAnnouncement: (input, ctx) => ({ recipientCount: recipients(audienceOf(ctx, tournamentOf(ctx.db, input.tournamentId), input.categoryIds)), isSent: false }),

  announce: (input, ctx) => {
    const tournament = tournamentOf(ctx.db, input.tournamentId);
    const people = audienceOf(ctx, tournament, input.categoryIds);
    const body = { kind: 'announcement' as const, message: input.message };
    const link = { type: 'tournament' as const, tournamentId: tournament.id };
    const categoryId = input.categoryIds !== 'all' && input.categoryIds.length === 1 ? input.categoryIds[0] : null;
    // C-22: an alert in the web app and the browser only; nothing goes to the WhatsApp outbox.
    alertUsers(ctx, people.players, { audience: 'player', tournamentId: tournament.id, categoryId, body, link });
    alertUsers(ctx, people.owners, { audience: 'owner', tournamentId: tournament.id, categoryId, body, link });
    const recipientCount = recipients(people);
    audit(ctx, 'announcement', { tournamentId: tournament.id, after: { message: input.message, categoryIds: input.categoryIds, recipientCount } });
    return { recipientCount, isSent: true };
  },
};
