import { tournamentIds } from '@/features/placeholder';
import { TournamentScreen } from '@/features/organiser/create/TournamentScreen';

/**
 * Pre-rendered ids. Any other id (a tournament published from the wizard) still works on a hard refresh: the
 * server falls back to this route's `[id].html` shell (see scripts/serve-dist.mjs).
 */
export function generateStaticParams(): { id: string }[] {
  return tournamentIds.map((id) => ({ id }));
}

export default TournamentScreen;
