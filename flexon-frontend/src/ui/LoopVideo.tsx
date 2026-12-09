import { createElement, useState } from 'react';
import { Platform } from 'react-native';

import { kit } from '@/copy/en';

import { Icon } from './art/Icon';
import { PressScale } from './motion/PressScale';

export type LoopVideoProps = {
  /** A same-origin `/media/...` video. */
  src: string;
  /** The picture shown until the video plays (the cover photo). */
  poster?: string;
  /** What the video is, for screen readers. */
  label: string;
  /** Plays muted in a loop (headers, tiles); `controls` shows the player's own buttons instead. */
  controls?: boolean;
  /** A looping video carries its own Pause and Play in the corner (WCAG 2.2.2); off where the corner is taken. */
  toggle?: boolean;
  testID?: string;
};

/**
 * A tournament's promo video filling its box: muted, inline and looping, the way the header and the tile show it.
 * Reduced motion keeps it still on the poster until Play is pressed. A video that fails to load goes away, so the
 * cover shows. Web only: elsewhere nothing renders and the cover shows.
 */
export function LoopVideo({ src, poster, label, controls = false, toggle = true, testID }: LoopVideoProps) {
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [el, setEl] = useState<HTMLVideoElement | null>(null);
  if (Platform.OS !== 'web' || failed) return null;
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const ownToggle = !controls && toggle;
  const video = createElement('video', {
    ref: setEl,
    src,
    poster,
    'aria-label': label,
    'data-testid': testID,
    muted: true,
    playsInline: true,
    loop: !controls,
    autoPlay: !controls && !still,
    controls: controls || (still && !ownToggle),
    preload: 'metadata',
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onError: () => setFailed(true),
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' },
  });
  if (!ownToggle) return video;
  return (
    <>
      {video}
      <PressScale
        role="button"
        accessibilityLabel={playing ? kit.video.pause : kit.video.play}
        onPress={() => {
          if (!el) return;
          if (el.paused) el.play().catch(() => undefined);
          else el.pause();
        }}
        className="absolute bottom-0 right-0 h-11 w-11 items-center justify-center bg-ink/70"
        testID={testID ? `${testID}-toggle` : undefined}
      >
        <Icon name={playing ? 'pause' : 'play'} size={18} tone="on-slab" filled={!playing} />
      </PressScale>
    </>
  );
}
