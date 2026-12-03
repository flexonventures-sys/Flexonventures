/**
 * The FLEXON home's picture loops on the web (D-33): one fixed 4.5 s loop per business, made from the night still
 * the web app ships for it (`assets/images/home`, the seed picture). A loop belongs to that exact picture, so a
 * tile plays it only while its business still shows that still; a picture the organiser uploads replaces the still
 * and switches the loop off. A loop field the organiser can upload is a future contract field (docs/open-questions.md).
 */
import { Asset } from 'expo-asset';

import type { Business } from './broadcast';

type Key = Business['key'];

// Metro turns each require into an asset id; the web export serves the files (the review artifact inlines them).
const STILL: Record<Key, number> = {
  play: require('../../../assets/images/home/play.webp') as number,
  builds: require('../../../assets/images/home/builds.webp') as number,
  events: require('../../../assets/images/home/events.webp') as number,
  venues: require('../../../assets/images/home/venues.webp') as number,
};
const LOOP: Record<Key, number> = {
  play: require('../../../assets/video/home/play.mp4') as number,
  builds: require('../../../assets/video/home/builds.mp4') as number,
  events: require('../../../assets/video/home/events.mp4') as number,
  venues: require('../../../assets/video/home/venues.mp4') as number,
};
/** Where each shipped still keeps its subject in view when the tile crops it (CSS `object-position`). */
const FOCUS: Record<Key, string> = { play: '42% 30%', builds: '62% 50%', events: '60% 58%', venues: '50% 62%' };

const absolute = (module: number) => new URL(Asset.fromModule(module).uri, location.href).href;

/** The loop and focal point of a business whose picture is still the shipped one; null otherwise. */
export function shippedOf(key: Key, pictureUrl: string | null): { loop: string; focus: string } | null {
  if (!pictureUrl || typeof location === 'undefined') return null;
  try {
    return absolute(STILL[key]) === new URL(pictureUrl, location.href).href ? { loop: absolute(LOOP[key]), focus: FOCUS[key] } : null;
  } catch {
    return null;
  }
}

/**
 * The shipped PLAY still, for the first pass (the static page): the big tile shows it faintly under the unlit arena
 * until the businesses are read, as the intro's first frame does. Relative, so the static render and the browser agree.
 */
export function firstStill(): string | null {
  try {
    return Asset.fromModule(STILL.play).uri;
  } catch {
    return null;
  }
}

const blobs = new Map<string, string>();
/**
 * A loop's address for a `<video>`: as is, except an inlined `data:` loop (the one-file review artifact), which plays
 * from a blob URL made from it once, because seeking and looping a data URI is unreliable.
 */
export function playableSrc(src: string): string {
  if (!src.startsWith('data:') || typeof Blob === 'undefined' || typeof URL.createObjectURL !== 'function') return src;
  const made = blobs.get(src);
  if (made) return made;
  try {
    const comma = src.indexOf(',');
    const bin = atob(src.slice(comma + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: src.slice(5, src.indexOf(';')) }));
    blobs.set(src, url);
    return url;
  } catch {
    return src;
  }
}
