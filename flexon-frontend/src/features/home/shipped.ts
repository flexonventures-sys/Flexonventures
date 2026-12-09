/**
 * The pictures the web app ships for the four businesses (`assets/images/home`, the seed pictures) and where each
 * keeps its subject in view when a tile crops it. A focal point belongs to that exact picture: a picture the
 * organiser uploads is shown centred.
 */
import { Asset } from 'expo-asset';

import type { Business } from './broadcast';

type Key = Business['key'];

// Metro turns each require into an asset id; the web export serves the files (the review artifact inlines them).
const PICTURE: Record<Key, number> = {
  play: require('../../../assets/images/home/play.webp') as number,
  builds: require('../../../assets/images/home/builds.webp') as number,
  events: require('../../../assets/images/home/events.webp') as number,
  venues: require('../../../assets/images/home/venues.webp') as number,
};
/** CSS `object-position` per shipped picture. */
const FOCUS: Record<Key, string> = { play: '50% 4%', builds: '50% 50%', events: '50% 4%', venues: '50% 50%' };

/** The shipped picture's address, relative, so the static render and the browser agree. */
export function shippedPicture(key: Key): string | null {
  try {
    return Asset.fromModule(PICTURE[key]).uri;
  } catch {
    return null;
  }
}

export const shippedFocus = (key: Key): string => FOCUS[key];

/** The focal point of a business whose picture is still the shipped one; undefined otherwise. */
export function focusOf(key: Key, pictureUrl: string | null): string | undefined {
  const shipped = shippedPicture(key);
  if (!pictureUrl || !shipped || typeof location === 'undefined') return undefined;
  try {
    return new URL(shipped, location.href).href === new URL(pictureUrl, location.href).href ? FOCUS[key] : undefined;
  } catch {
    return undefined;
  }
}
