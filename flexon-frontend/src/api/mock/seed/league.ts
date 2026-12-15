import { type Category, type CourtNumber, type Lineup, type Pair, TeamIdSchema, TieIdSchema } from '../../../contract';

import { type Builder, cid, LEAGUE_RULES, tid } from './builder';
import { iso, VENUE_TIME_ZONE } from './clock';
import { entryForm } from './forms';
import { ORGANISER, pid, userOf } from './people';

const T = tid('league1');
const MINUTE = 60_000;
const TIE_MATCHES = [
  { id: 'md', category: 'mens', players: 2, name: "Men's doubles" },
  { id: 'wd', category: 'womens', players: 2, name: "Women's doubles" },
  { id: 'xd', category: 'mixed', players: 2, name: 'Mixed doubles' },
] as const;

/** The prototype's five teams and owners; squads of 6 to 10 (C-20). Salt Lake Smashers' squad is walkthrough p.25. */
const TEAMS = [
  { key: 'sls', name: 'Salt Lake Smashers', initials: 'SL', tone: 'ball', owner: 'as', isAccessOn: true, isPaid: true, men: ['as', 'km', 'aj', 'nb'], women: ['ab', 'ir', 'kp', 'pg'] },
  { key: 'ntd', name: 'New Town Dinks', initials: 'NT', tone: 'white', owner: 'km', isAccessOn: true, isPaid: true, men: ['arnab-ghosh', 'sourav-dutta', 'joy-paul', 'ritwik-sarkar'], women: ['shreya-ray', 'diya-bose', 'trisha-dasgupta', 'aditi-roy'] },
  { key: 'bb', name: 'Ballygunge Blasters', initials: 'BB', tone: 'play', owner: 'vr', isAccessOn: true, isPaid: true, men: ['vr', 'an', 'karan-bhatt', 'nikhil-lal'], women: ['rk', 'ts', 'zoya-khan'] },
  { key: 'hh', name: 'Howrah Heat', initials: 'HH', tone: 'events', owner: 'dm', isAccessOn: false, isPaid: true, men: ['dm', 'rd', 'suman-saha', 'bikram-pal'], women: ['mi', 'sq', 'farah-ahmed', 'lakshmi-reddy'] },
  { key: 'psp', name: 'Park Street Picklers', initials: 'PS', tone: 'venues', owner: null, isAccessOn: false, isPaid: false, men: ['anirban-mitra', 'debojit-sen', 'subho-basu'], women: ['payel-mukherjee', 'rimi-ganguly', 'sneha-banik'] },
] as const;
type TeamKey = (typeof TEAMS)[number]['key'];

/** Who played what in the two ties of round 1: one doubles match plus the mixed for nobody twice. */
const LINEUPS: Record<TeamKey, Record<'md' | 'wd' | 'xd', [string, string]> | null> = {
  sls: { md: ['as', 'km'], wd: ['ab', 'ir'], xd: ['nb', 'kp'] },
  hh: { md: ['dm', 'rd'], wd: ['mi', 'sq'], xd: ['suman-saha', 'farah-ahmed'] },
  ntd: { md: ['arnab-ghosh', 'sourav-dutta'], wd: ['shreya-ray', 'diya-bose'], xd: ['joy-paul', 'trisha-dasgupta'] },
  psp: { md: ['anirban-mitra', 'debojit-sen'], wd: ['payel-mukherjee', 'rimi-ganguly'], xd: ['subho-basu', 'sneha-banik'] },
  bb: null,
};

/**
 * Flexon Team League 2026, in season on the rolling matchday (C-29, D-C4): entries closed, five of eight
 * team places taken, round 1 played yesterday, Salt Lake Smashers v New Town Dinks today at 3:00 PM,
 * moved from 4:00 PM. No lineup is in for it yet: its window opens at 2:30 PM, after the 12:06 PM snapshot.
 * The league table is not stored: it follows from the tie results (C-30).
 */
export function seedLeague(b: Builder): void {
  const { clock, seed } = b;
  const category: Category = {
    id: cid('league1-team'),
    tournamentId: T,
    name: 'Team league',
    discipline: 'team',
    eligibility: 'open',
    maxEntries: 8,
    feePaise: 960_000,
    feeUnit: 'team',
    isOffered: true,
    rules: LEAGUE_RULES,
  };
  seed.tournaments.push({
    id: T,
    name: 'Flexon Team League 2026',
    sport: 'pickleball',
    type: 'league',
    status: 'live',
    venue: { name: 'Flexon Arena, Salt Lake', timeZone: VENUE_TIME_ZONE },
    courtCount: 4,
    startsOn: clock.day(-1),
    endsOn: clock.day(7),
    format: { stage: 'rr_playoffs', groupCount: 1, qualifiersPerGroup: 4, matchMinutes: 40, pointsPerWin: 2, firstMatchTime: '17:00', walkoverAfterMinutes: 10 },
    league: { teamCount: 8, squadMin: 6, squadMax: 10, tieMatches: [...TIE_MATCHES], lineupWindowMinutes: 30, playoffTeamCount: 4 },
    categories: [category],
    extraRules: [],
    champions: [],
    coverPhotoId: null,
    galleryIds: [],
    promoVideo: null,
    isFeatured: false,
    publishedAt: clock.at(-46, '12:00'),
    schedulePublishedAt: clock.at(-5, '18:30'),
    resultsPublishedAt: null,
    createdAt: clock.at(-47, '12:00'),
    updatedAt: clock.at(-5, '18:30'),
  });
  seed.forms.push({
    tournamentId: T,
    form: entryForm('league', {
      opensAt: clock.at(-45, '09:00'),
      closesAt: clock.at(-7, '23:59'),
      closedByOrganiserAt: null,
      approval: 'manual',
      whenFull: 'close',
      collectsFee: true,
      refundPolicy: 'organiser_decides',
      allowsPartnerRequests: false,
      partnerHoldHours: 48,
    }),
  });
  b.addAudit({ at: clock.at(-46, '12:00'), action: 'tournament_publish', tournamentId: T });
  b.addAudit({ at: clock.at(-7, '23:59'), action: 'entries_close', by: 'system', tournamentId: T });
  b.addAudit({ at: clock.at(-5, '18:30'), action: 'schedule_publish', tournamentId: T });

  const teamId = (key: TeamKey) => TeamIdSchema.parse(`team-${key}`);
  const entryOf = new Map<TeamKey, ReturnType<Builder['addEntry']>>();
  TEAMS.forEach((team, index) => {
    const id = teamId(team.key);
    const made: [number, string] = [-40 + index * 4, '18:10'];
    const madeAt = clock.at(made[0], made[1]);
    const ownerUser = team.owner ? userOf(team.owner) : null;
    const entryId = b.addEntry({ tournamentId: T, category, players: [], teamId: id, made, paid: team.isPaid ? 'online' : 'none', createdBy: ownerUser ?? ORGANISER.userId });
    entryOf.set(team.key, entryId);
    if (team.key === 'sls' || team.key === 'ntd') b.addAudit({ at: clock.at(made[0] + 1, '10:00'), action: 'entry_approve', tournamentId: T, entryId, teamId: id });
    const owner = seed.users.find((u) => u.id === ownerUser);
    seed.teams.push({
      id,
      tournamentId: T,
      entryId,
      name: team.name,
      crest: { initials: team.initials, tone: team.tone },
      owner: owner?.mobile ? { userId: owner.id, name: owner.name, mobile: owner.mobile } : null,
      isAccessOn: team.isAccessOn,
      squad: [...team.men.map((p) => [p, 'mens'] as const), ...team.women.map((p) => [p, 'womens'] as const)].map(([player, playsIn]) => {
        // One invite is still unanswered, so one player is not eligible for a lineup yet.
        const isConfirmed = player !== 'zoya-khan';
        return { playerId: pid(player), playsIn, inviteStatus: isConfirmed ? 'confirmed' : 'sent', invitedAt: madeAt, confirmedAt: isConfirmed ? clock.at(made[0] + 1, '09:00') : null };
      }),
      createdAt: madeAt,
      updatedAt: madeAt,
    });
  });
  // The prototype's access switch for Howrah Heat is off.
  b.addAudit({ at: clock.at(-1, '21:00'), action: 'access_change', tournamentId: T, teamId: teamId('hh'), before: { isAccessOn: true }, after: { isAccessOn: false } });

  let matchNumber = 0;
  let tieNumber = 0;
  /** A tie and its three matches, 40 minutes apart on one court. `games` are the three results when it was played. */
  const tie = (round: number, a: TeamKey, bKey: TeamKey, day: number, time: string, court: CourtNumber, games?: [Pair, Pair, Pair], movedFrom?: [time: string, movedAt: string]) => {
    tieNumber += 1;
    const id = TieIdSchema.parse(`tie-${String(tieNumber).padStart(2, '0')}`);
    const startMs = clock.ms(day, time);
    const lineups = [LINEUPS[a], LINEUPS[bKey]] as const;
    const matchIds = TIE_MATCHES.map((spec, i) => {
      const game = games?.[i];
      const picks = (team: 0 | 1) => (game ? (lineups[team]?.[spec.id] ?? []).map(pid) : []);
      return b.addMatch({
        id: `l${String((matchNumber += 1)).padStart(2, '0')}`,
        tournamentId: T,
        category,
        round: { kind: 'tie', group: null, number: round },
        court,
        startMs: startMs + i * 40 * MINUTE,
        sides: [
          { entryId: entryOf.get(a) ?? null, playerIds: picks(0) },
          { entryId: entryOf.get(bKey) ?? null, playerIds: picks(1) },
        ],
        play: game ? { state: 'done', games: [game] } : { state: 'scheduled' },
        tieId: id,
        tieMatchId: spec.id,
        slotMinutes: 40,
      }).id;
    });
    seed.ties.push({
      id,
      tournamentId: T,
      round,
      stage: 'round_robin',
      bracketMatchId: null,
      teamAId: teamId(a),
      teamBId: teamId(bKey),
      startsAt: iso(startMs),
      court,
      status: games ? 'completed' : 'scheduled',
      movedFrom: movedFrom ? { startsAt: clock.at(day, movedFrom[0]), court, movedAt: clock.at(day, movedFrom[1]) } : null,
      matchIds,
    });
    if (games) {
      ([a, bKey] as const).forEach((key) => {
        const picks = LINEUPS[key];
        const owner = TEAMS.find((t) => t.key === key)?.owner;
        if (!picks) return;
        const lineup: Lineup = {
          tieId: id,
          teamId: teamId(key),
          picks: { md: picks.md.map(pid), wd: picks.wd.map(pid), xd: picks.xd.map(pid) },
          submittedAt: iso(startMs - 16 * MINUTE),
          // A team without an owner has its lineup entered by the organiser.
          submittedBy: owner ? userOf(owner) : ORGANISER.userId,
          approvedAt: null,
          approvedBy: null,
          clearedMatchIds: [],
          rejectedAt: null,
          rejectedReason: null,
        };
        seed.lineups.push(lineup);
        b.addAudit({ at: lineup.submittedAt, action: 'lineup_submit', by: owner ? { role: 'owner', player: owner } : 'organiser', tournamentId: T, tieId: id, teamId: lineup.teamId });
      });
    }
    return id;
  };

  // Round 1, yesterday: Salt Lake Smashers won 2-1 (walkthrough p.25), New Town Dinks won 2-1.
  tie(1, 'sls', 'hh', -1, '17:00', 1, [[11, 7], [9, 11], [11, 8]]);
  tie(1, 'ntd', 'psp', -1, '17:00', 2, [[11, 6], [11, 9], [8, 11]]);
  // Round 2, today. D-C4: on Court 4, because Court 2 holds the moved quarter-final at 3:00 PM (C-14).
  const moved = tie(2, 'sls', 'ntd', 0, '15:00', 4, undefined, ['16:00', '10:30']);
  b.addAudit({ at: clock.at(0, '10:30'), action: 'tie_move', tournamentId: T, tieId: moved, before: { startsAt: clock.at(0, '16:00') }, after: { startsAt: clock.at(0, '15:00') } });
  tie(2, 'bb', 'hh', 0, '18:00', 1);
  tie(3, 'bb', 'psp', 2, '17:00', 1);
  tie(3, 'hh', 'ntd', 2, '17:00', 2);
  tie(4, 'sls', 'bb', 4, '17:00', 1);
  tie(4, 'hh', 'psp', 4, '17:00', 2);
  tie(5, 'sls', 'psp', 6, '17:00', 1);
  tie(5, 'ntd', 'bb', 6, '17:00', 2);
}
