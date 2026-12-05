import { courtNumbers } from '@/features/placeholder';
import { RefCourtScreen } from '@/features/ref/RefCourtScreen';

/**
 * Pre-rendered ids. Any other id still works on a hard refresh: the server
 * falls back to this route's `[n].html` shell (see scripts/serve-dist.mjs).
 */
export function generateStaticParams(): { n: string }[] {
  return courtNumbers.map((n) => ({ n }));
}

export default RefCourtScreen;
