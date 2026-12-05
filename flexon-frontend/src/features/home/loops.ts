/**
 * Native: the FLEXON home shows the stills only, no loops (D-33). The web build reads `loops.web.ts`.
 */
import type { Business } from './broadcast';

export function shippedOf(_key: Business['key'], _pictureUrl: string | null): { loop: string; focus: string } | null {
  return null;
}

export const playableSrc = (src: string): string => src;

export const firstStill = (): string | null => null;
