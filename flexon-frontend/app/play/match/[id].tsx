import { MatchScreen } from '@/features/play/match/MatchScreen';

/**
 * Pre-rendered ids: the matchday's matches. Any other id still works on a hard refresh: the server falls
 * back to this route's `[id].html` shell (see scripts/serve-dist.mjs).
 */
export function generateStaticParams(): { id: string }[] {
  return ['m090', 'm101', 'm102', 'm103', 'm104', 'm105'].map((id) => ({ id }));
}

export default MatchScreen;
