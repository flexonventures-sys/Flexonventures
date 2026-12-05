import { useId } from 'react';

/** A unique id that is safe inside SVG `url(#id)` references on every platform. */
export function useSvgId(prefix: string): string {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}
