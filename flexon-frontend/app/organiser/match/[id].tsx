import { matchIds } from '@/features/placeholder';
import { MatchControlScreen } from '@/features/organiser/ops/MatchControlScreen';

/**
 * Pre-rendered ids. Any other id still works on a hard refresh: the server
 * falls back to this route's `[id].html` shell (see scripts/serve-dist.mjs).
 */
export function generateStaticParams(): { id: string }[] {
  return matchIds.map((id) => ({ id }));
}

export default MatchControlScreen;
