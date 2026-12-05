import { EnterScreen } from '@/features/play/entry/EnterScreen';

/**
 * Pre-rendered ids. Any other id still works on a hard refresh: the server falls back to this route's
 * `[id].html` shell (see scripts/serve-dist.mjs). `?partner=<token>` opens the partner's confirmation.
 */
export function generateStaticParams(): { id: string }[] {
  return ['diwali', 'kol26', 'league1'].map((id) => ({ id }));
}

export default EnterScreen;
