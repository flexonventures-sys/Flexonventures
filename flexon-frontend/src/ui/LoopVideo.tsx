import { createElement, useEffect, useRef, useState } from 'react';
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

/** The person asked the browser to save data: a video loads only when they press Play. */
const savesData = () => (typeof navigator === 'undefined' ? false : ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData ?? false));

/**
 * A tournament's promo video filling its box: muted, inline and looping, the way the header and the tile show it.
 * It loads nothing until it is on screen, plays only while it is, and stops when it leaves, so a list of tournaments
 * never plays (or downloads) videos nobody sees. Reduced motion and Save-Data keep it still on the poster until Play
 * is pressed. A video that fails to load goes away, so the cover shows. Web only: elsewhere the cover shows.
 */
export function LoopVideo({ src, poster, label, controls = false, toggle = true, testID }: LoopVideoProps) {
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [near, setNear] = useState(false);
  const [el, setEl] = useState<HTMLVideoElement | null>(null);
  /** Paused by hand: coming back on screen does not start it again. */
  const stopped = useRef(false);
  const still = Platform.OS === 'web' && typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || savesData());
  const auto = !controls && !still;

  useEffect(() => {
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      queueMicrotask(() => setNear(true));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const seen = entries.some((e) => e.isIntersecting);
        if (seen) setNear(true);
        if (seen && auto && !stopped.current) el.play().catch(() => undefined);
        else if (!seen) el.pause();
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [el, auto]);

  // The source arrives once it is on screen: start it then.
  useEffect(() => {
    if (near && el && auto && !stopped.current) el.play().catch(() => undefined);
  }, [near, el, auto]);

  if (Platform.OS !== 'web' || failed) return null;
  const ownToggle = !controls && toggle;
  const video = createElement('video', {
    ref: setEl,
    ...(near || controls ? { src } : {}),
    poster,
    'aria-label': label,
    'data-testid': testID,
    muted: true,
    playsInline: true,
    loop: !controls,
    controls: controls || (still && !ownToggle),
    preload: 'metadata',
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onError: () => (near || controls ? setFailed(true) : undefined),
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
          stopped.current = !el.paused;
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
