import type { OutputOf } from '@/api/hooks';

type TournamentView = OutputOf<'tournaments', 'get'>;
type Fields = Pick<TournamentView, 'status' | 'entryPhase' | 'liveMatchCount' | 'startsOn'>;

/**
 * What the FLEXON home's first band shows (NEW-005): the live tournament with most matches on court, and
 * the tournaments open for entry, soonest first. Null when there is neither: the pillars come first.
 */
export function onNowOf<T extends Fields>(list: readonly T[]): { live: T | null; open: T[] } | null {
  const live = list.filter((t) => t.status === 'live').sort((a, b) => b.liveMatchCount - a.liveMatchCount)[0] ?? null;
  const open = list
    .filter((t) => t !== live && t.entryPhase === 'open' && (t.status === 'upcoming' || t.status === 'live'))
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return live || open.length > 0 ? { live, open } : null;
}
