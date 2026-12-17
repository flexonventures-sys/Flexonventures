import { TIER_IDS } from '@/contract/rules';
import type {
  LineupError,
  LineupPicks,
  LineupRemoval,
  LineupStatus,
  SquadPlayer,
  TieMatchSpec,
  Tier,
  WindowPhase,
} from '@/contract/rules';

/** Production: how strict the league is about who plays what. */
export interface LineupOptions {
  /** A player plays at most one match of the tie (no second match, mixed included). */
  onePlayerOneMatch?: boolean;
}

const TIER_ORDER = Object.fromEntries(TIER_IDS.map((t, i) => [t, i])) as Record<Tier, number>;

/**
 * Whether the players can fill a tiered match's places: a place takes a player
 * of its own category or a weaker one "playing up" (a B in an A place), never
 * a stronger one. Sorting both strongest first, no player may be stronger than
 * their place.
 */
function fitsTiers(players: readonly SquadPlayer[], tiers: readonly Tier[]): boolean {
  if (players.some((p) => !p.tier)) return false;
  const have = players.map((p) => TIER_ORDER[p.tier as Tier]).sort((a, b) => a - b);
  const want = tiers.map((t) => TIER_ORDER[t]).sort((a, b) => a - b);
  return have.length === want.length && have.every((h, i) => h >= (want[i] as number));
}

/**
 * Checks a lineup against the squad and the tie's matches. An empty list
 * means the lineup can be submitted.
 *
 * Rules (proposal §7, audit 8.3 and question 4): each match takes exactly its
 * number of players; they must be confirmed squad members; men's matches take
 * men's players and women's matches women's players; mixed doubles is one of
 * each; a player may play one doubles (or singles) match plus the mixed.
 *
 * Production: an `open` match takes any players; a `veteran` match only
 * players marked veteran, of either gender; a tiered match takes players by
 * category (a B may fill an A place, an A never a B place: the strongest
 * player is reported); and with
 * `onePlayerOneMatch` a player plays one match of the tie at most.
 */
export function validateLineup(
  picks: LineupPicks,
  squad: readonly SquadPlayer[],
  tieMatches: readonly TieMatchSpec[],
  options: LineupOptions = {},
): LineupError[] {
  const players = new Map(squad.map((p) => [p.id, p]));
  const errors: LineupError[] = [];
  /** Player id to how many matches of each kind they are already in. */
  const used = new Map<string, { mixed: number; other: number }>();

  for (const match of tieMatches) {
    const picked = picks[match.id] ?? [];
    const report = (code: LineupError['code'], playerId: string | null = null) =>
      errors.push({ code, matchId: match.id, playerId });

    if (picked.length !== match.players) report('wrong_player_count');

    const unique = [...new Set(picked)];
    picked.filter((id, i) => picked.indexOf(id) !== i).forEach((id) => report('duplicate_player', id));

    const known = unique.flatMap((id) => {
      const player = players.get(id);
      if (!player) report('not_in_squad', id);
      else if (!player.eligible) report('not_eligible', id);
      else if ((match.category === 'mens' || match.category === 'womens') && player.playsIn !== match.category) {
        report('wrong_category', id);
      } else if (match.category === 'veteran' && !player.isVeteran) {
        report('not_veteran', id);
      }
      return player ? [player] : [];
    });

    const complete = known.length === match.players && unique.length === picked.length;
    if (match.category === 'mixed' && match.players === 2 && complete) {
      if (new Set(known.map((p) => p.playsIn)).size !== 2) report('mixed_needs_man_and_woman');
    }
    if (match.tiers && complete && !fitsTiers(known, match.tiers)) {
      const weakest = known.find((p) => !p.tier) ?? [...known].sort((a, b) => TIER_ORDER[a.tier as Tier] - TIER_ORDER[b.tier as Tier])[0];
      report('wrong_tier', weakest?.id ?? null);
    }

    const kind = match.category === 'mixed' && !options.onePlayerOneMatch ? 'mixed' : 'other';
    for (const id of unique) {
      const count = used.get(id) ?? { mixed: 0, other: 0 };
      count[kind] += 1;
      used.set(id, count);
      if (count[kind] > 1) report('too_many_matches', id);
    }
  }

  const ids = new Set(tieMatches.map((m) => m.id));
  for (const matchId of Object.keys(picks)) {
    if (!ids.has(matchId)) errors.push({ code: 'unknown_match', matchId, playerId: null });
  }
  return errors;
}

/**
 * Where a team's lineup stands (audit questions 2 and 3). A submitted lineup
 * is valid at once and editable until the start; at the start the last one
 * stands. No lineup at the start is "missing": nothing is forfeited, the
 * organiser reschedules or awards walkovers by hand.
 */
export function lineupStatus(phase: WindowPhase, submitted: boolean): LineupStatus {
  if (phase === 'closed') return submitted ? 'locked' : 'missing';
  if (submitted) return 'submitted';
  return phase === 'open' ? 'to_submit' : 'not_open';
}

/**
 * A player leaves the squad (audit question 32): every tie match they were
 * picked for is cleared, so the lineup is incomplete until the owner picks again.
 */
export function removeFromLineup(picks: LineupPicks, playerId: string): LineupRemoval {
  const next: LineupPicks = {};
  const clearedMatchIds: string[] = [];
  for (const [matchId, players] of Object.entries(picks)) {
    const affected = players.includes(playerId);
    if (affected) clearedMatchIds.push(matchId);
    next[matchId] = affected ? [] : [...players];
  }
  return { picks: next, clearedMatchIds };
}

/** A squad cannot go below its minimum once the season has started (audit question 32). */
export function canRemoveFromSquad(squadSize: number, minSquad: number, seasonStarted: boolean): boolean {
  return !seasonStarted || squadSize > minSquad;
}
