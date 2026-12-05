import { PlayCourtScreen } from '@/features/play/PlayCourtScreen';

/** The courts of the venue are pre-rendered; any other number still loads the shell and shows not found. */
export function generateStaticParams(): { n: string }[] {
  return ['1', '2', '3', '4'].map((n) => ({ n }));
}

export default PlayCourtScreen;
