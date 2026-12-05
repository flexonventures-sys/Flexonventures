import type { TeamsApi } from '../client';

import { NotImplemented } from './not-implemented';

/** League teams, squads, ties, lineups and the league table. */
export const teams = {
  /**
   * Tables: `teams`, `squad_members`, `players`. View `team_views` nulls mobiles unless `owns_team(id)` or the
   * organiser role. Access: RLS select for anyone; mobiles by the view. Realtime: `team:{teamId}` (`squad`).
   */
  list: () => {
    throw new NotImplemented('teams.list');
  },
  /**
   * Tables: as `list`. Access: RLS as `list`. Realtime: `team:{teamId}`.
   */
  get: () => {
    throw new NotImplemented('teams.get');
  },
  /**
   * Tables: `teams` where `owner_user_id = auth.uid()` and `is_access_on`. Access: owner role, own teams. Realtime:
   * `team:{teamId}` (`access`).
   */
  listMine: () => {
    throw new NotImplemented('teams.listMine');
  },
  /**
   * RPC: `create_team(input)` inserts `teams` and its `entries` row within the league's team limit; queues the owner
   * invite in `outbox`; writes `audit_log`. Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`places`).
   */
  create: () => {
    throw new NotImplemented('teams.create');
  },
  /**
   * Tables: `teams` (name, crest); `audit_log`. Access: RLS update where `owns_team(id)` or the organiser role.
   * Realtime: `team:{teamId}` (`squad`).
   */
  update: () => {
    throw new NotImplemented('teams.update');
  },
  /**
   * RPC: `remove_team(id)` refuses a team with a played tie; writes `audit_log`. Access: organiser role
   * (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`places`).
   */
  remove: () => {
    throw new NotImplemented('teams.remove');
  },
  /**
   * RPC: `assign_owner(team_id, name, mobile)` sets the owner columns, switches access on, queues the WhatsApp
   * invite in `outbox`; writes `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `team:{teamId}`
   * (`access`).
   */
  assignOwner: () => {
    throw new NotImplemented('teams.assignOwner');
  },
  /**
   * Tables: `teams.is_access_on`; `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `team:{teamId}`
   * (`access`).
   */
  setAccess: () => {
    throw new NotImplemented('teams.setAccess');
  },
  /**
   * RPC: `add_squad_player(input)` checks the squad limit, inserts `players` as needed and `squad_members`, queues
   * the WhatsApp invite in `outbox`; writes `audit_log`. Access: `owns_team(team_id)` or the organiser role.
   * Realtime: `team:{teamId}` (`squad`).
   */
  addSquadPlayer: () => {
    throw new NotImplemented('teams.addSquadPlayer');
  },
  /**
   * Tables: `squad_members`, `players` (name, photo: `photo_media_id`, a `squad_photo` of this team in `media`); `audit_log`. Access: `owns_team(team_id)` or the organiser
   * role. Realtime: `team:{teamId}` (`squad`).
   */
  updateSquadPlayer: () => {
    throw new NotImplemented('teams.updateSquadPlayer');
  },
  /**
   * RPC: `remove_squad_player(team_id, player_id)` checks the squad minimum once the season has started and clears
   * the player from `lineups`; writes `audit_log`; alerts the owner. Access: `owns_team(team_id)` or the organiser
   * role. Realtime: `team:{teamId}` (`squad`, `lineup`).
   */
  removeSquadPlayer: () => {
    throw new NotImplemented('teams.removeSquadPlayer');
  },
  /**
   * RPC: `confirm_squad_invite(token)` (security definer) sets `squad_members.confirmed_at`. Access: anyone holding
   * the token. Realtime: `team:{teamId}` (`squad`).
   */
  confirmSquadInvite: () => {
    throw new NotImplemented('teams.confirmSquadInvite');
  },
  /**
   * Tables: `ties`, `teams`, `matches`. View `tie_views` adds the window (from `starts_at` and the league's minutes)
   * and the tie result. Access: RLS select for anyone. Realtime: `tournament:{tournamentId}` (`schedule`);
   * `team:{teamId}` (`tie`).
   */
  listTies: () => {
    throw new NotImplemented('teams.listTies');
  },
  /**
   * Edge Function: `generate-ties` (the draw engine's round robin) inserts `ties` and their `matches`; writes
   * `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `tournament:{tournamentId}` (`schedule`);
   * `team:{teamId}` (`tie`).
   */
  generateTies: () => {
    throw new NotImplemented('teams.generateTies');
  },
  /**
   * Edge Function: `generate-playoffs` (league table, then the draw engine's bracket) inserts the semi-final and
   * final `ties` and their `matches`; writes `audit_log`. Access: organiser role (`is_organiser()`). Realtime:
   * `tournament:{tournamentId}` (`schedule`, `draw`); `team:{teamId}` (`tie`).
   */
  generatePlayoffs: () => {
    throw new NotImplemented('teams.generatePlayoffs');
  },
  /**
   * RPC: `move_tie(input)` checks the court, moves the tie and its `matches`, sets `moved_from`, alerts both owners;
   * writes `audit_log`. Access: organiser role (`is_organiser()`). Realtime: `team:{teamId}` (`tie`);
   * `match:{matchId}` (`moved`); `court:{courtNumber}` (`assignment`); `alerts:{userId}`.
   */
  moveTie: () => {
    throw new NotImplemented('teams.moveTie');
  },
  /**
   * RPC: `next_tie(team_id)` returns the tie, the window state at `now()`, the team's lineup and, only once the tie
   * has started, the opponent's. Access: `owns_team(team_id)` or the organiser role. Realtime: `team:{teamId}`
   * (`tie`, `lineup`).
   */
  getNextTie: () => {
    throw new NotImplemented('teams.getNextTie');
  },
  /**
   * Tables: `lineups`. Access: RLS select where `owns_team(team_id)`, or the organiser role, or the tie's `starts_at
   * <= now()` (L-13); others get no row. Realtime: `team:{teamId}` (`lineup`).
   */
  getLineup: () => {
    throw new NotImplemented('teams.getLineup');
  },
  /**
   * Edge Function: `submit-lineup` (the window and lineup engines) checks the window at `now()`, access and
   * eligibility, upserts `lineups`; writes `audit_log`. Access: `owns_team(team_id)` with access on. Realtime:
   * `team:{teamId}` (`lineup`); `organiser:entries` (`review`).
   */
  submitLineup: () => {
    throw new NotImplemented('teams.submitLineup');
  },
  /**
   * RPC: `reject_lineup(tie_id, team_id, reason)` while the window is open; alerts the owner; writes `audit_log`.
   * Access: organiser role (`is_organiser()`). Realtime: `team:{teamId}` (`lineup`); `alerts:{userId}`.
   */
  rejectLineup: () => {
    throw new NotImplemented('teams.rejectLineup');
  },
  /**
   * Edge Function: `league-table` (the standings engine over completed `ties` and `matches`, withdrawn teams as `removed`); cached per tournament.
   * Access: anyone. Realtime: `tournament:{tournamentId}` (`standings`).
   */
  getTable: () => {
    throw new NotImplemented('teams.getTable');
  },
  /**
   * Tables: `teams` where `owner_user_id` is the player's user or `owner_mobile` is the player's `player_contacts.mobile`.
   * Access: organiser role (`is_organiser()`). Realtime: `team:{teamId}`.
   */
  listOwnedBy: () => {
    throw new NotImplemented('teams.listOwnedBy');
  },
  /**
   * RPC: `approve_lineup(tie_id, team_id)` sets `lineups.approved_at`, `approved_by` (refused while `cleared_match_ids` is
   * not empty); writes `audit_log` (`lineup_approve`). Access: organiser role (`is_organiser()`). Realtime:
   * `organiser:entries` (`review`); `team:{teamId}` (`lineup`).
   */
  approveLineup: () => {
    throw new NotImplemented('teams.approveLineup');
  },
} satisfies TeamsApi;
