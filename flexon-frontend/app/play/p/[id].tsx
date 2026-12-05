import { playerIds } from '@/features/placeholder';
import { PlayPlayerScreen } from '@/features/play/PlayPlayerScreen';

/**
 * Pre-rendered ids. Any other id still works on a hard refresh: the server
 * falls back to this route's `[id].html` shell (see scripts/serve-dist.mjs).
 */
export function generateStaticParams(): { id: string }[] {
  return playerIds.map((id) => ({ id }));
}

export default PlayPlayerScreen;
