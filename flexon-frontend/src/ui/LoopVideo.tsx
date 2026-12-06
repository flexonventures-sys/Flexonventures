import { createElement } from 'react';
import { Platform } from 'react-native';

export type LoopVideoProps = {
  /** A same-origin `/media/...` video. */
  src: string;
  /** The picture shown until the video plays (the cover photo). */
  poster?: string;
  /** What the video is, for screen readers. */
  label: string;
  /** Plays muted in a loop (headers, tiles); `controls` shows the player's own buttons instead. */
  controls?: boolean;
  testID?: string;
};

/**
 * A tournament's promo video filling its box: muted, inline and looping, the way the header and the tile show it.
 * Reduced motion keeps it still on the poster until pressed. Web only: elsewhere nothing renders and the cover shows.
 */
export function LoopVideo({ src, poster, label, controls = false, testID }: LoopVideoProps) {
  if (Platform.OS !== 'web') return null;
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return createElement('video', {
    src,
    poster,
    'aria-label': label,
    'data-testid': testID,
    muted: true,
    playsInline: true,
    loop: !controls,
    autoPlay: !controls && !still,
    controls: controls || still,
    preload: 'metadata',
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' },
  });
}
