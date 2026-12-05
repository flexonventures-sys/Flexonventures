/**
 * What every owner view reads: the session's team, the team with its squad, the league and the next tie.
 * The next-tie read is the one that answers `access_paused`, so it is polled every 30 seconds (OWN-017).
 */
import { useEffect, useState } from 'react';

import { useApiQuery, useSession } from '@/api/hooks';
import type { WindowPhase, WindowState } from '@/contract';

export const PAUSE_POLL_MS = 30_000;

export function useOwnerTeam() {
  const { session } = useSession();
  const isOwner = session?.role === 'owner';
  const teamId = isOwner ? (session.teamIds[0] ?? null) : null;
  const sessionPaused = isOwner && session.teamIds.length === 0 && session.pausedTeamIds.length > 0;
  const team = useApiQuery('teams', 'get', { teamId: teamId ?? '' }, { enabled: teamId !== null });
  const tournamentId = team.data?.tournamentId ?? null;
  const tournament = useApiQuery(
    'tournaments',
    'get',
    { tournamentId: tournamentId ?? '' },
    { enabled: tournamentId !== null },
  );
  const next = useApiQuery(
    'teams',
    'getNextTie',
    { teamId: teamId ?? '' },
    { enabled: teamId !== null, refetchInterval: PAUSE_POLL_MS },
  );
  const paused =
    sessionPaused || next.error?.code === 'access_paused' || next.error?.code === 'forbidden';
  return { session, isOwner, teamId, team, tournament, next, paused };
}

/** The venue's "now" as the API last told it, from a window that has not closed: what "Today" is measured against. */
export function nowFrom(window: WindowState | null | undefined, readAt: number): string {
  const elapsed = Math.max(0, Date.now() - readAt);
  if (window?.state === 'not_open')
    return new Date(Date.parse(window.opensAt) - window.msUntilOpen + elapsed).toISOString();
  if (window?.state === 'open')
    return new Date(Date.parse(window.closesAt) - window.msLeft + elapsed).toISOString();
  return new Date().toISOString();
}

export type LiveWindow = { state: WindowPhase; msLeft: number; msUntilOpen: number };

/**
 * The lineup window ticking on this device between reads: it starts from what the API said at `readAt` and
 * counts down each second. When it crosses a boundary (opens, closes) `onBoundary` reads the tie again.
 */
export function useLiveWindow(
  window: WindowState | null | undefined,
  readAt: number,
  onBoundary: () => void,
): LiveWindow | null {
  const [now, setNow] = useState(() => Date.now());
  const ticking = window !== null && window !== undefined && window.state !== 'closed';
  // A new read starts from elapsed 0 (`now` before `readAt` counts as 0), so only the ticks set `now`.
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking, readAt]);
  const live = window ? liveWindow(window, Math.max(0, now - readAt)) : null;
  const crossed =
    window !== null && window !== undefined && live !== null && live.state !== window.state;
  useEffect(() => {
    if (crossed) onBoundary();
  }, [crossed, onBoundary]);
  return live;
}

/** The window `elapsed` ms after it was read. */
export function liveWindow(window: WindowState, elapsed: number): LiveWindow {
  const msUntilOpen = Math.max(0, window.msUntilOpen - elapsed);
  const msLeft = Math.max(0, window.msLeft - elapsed);
  const state: WindowPhase =
    window.state === 'not_open' && msUntilOpen === 0
      ? 'open'
      : window.state === 'open' && msLeft === 0
        ? 'closed'
        : window.state;
  return { state, msLeft, msUntilOpen };
}
