import { kitStyle } from '@/theme';

import { webStyle } from './webStyle';

/** A style with a slant cuts the ends of bars and tabs on the diagonal; a square style draws nothing. */
const slanted = kitStyle.slant > 0;

/** Both ends cut on the diagonal by `run` px (progress bars, small indicators). */
export function slantEnds(run = 3) {
  return slanted
    ? webStyle({ clipPath: `polygon(${run}px 0, 100% 0, calc(100% - ${run}px) 100%, 0 100%)` })
    : {};
}

/** The right end cut on the diagonal, for a box `height` px high (a tab, a header strip). */
export function slantRight(height: number) {
  return slanted
    ? webStyle({
        clipPath: `polygon(0 0, 100% 0, calc(100% - ${Math.round(height * kitStyle.slant)}px) 100%, 0 100%)`,
      })
    : {};
}

/**
 * A top edge that steps down by `step` px after `at` (a CSS length): the brand's stepped band, as on the hero and
 * the tournament header.
 */
export function steppedTop(step: number, at: string) {
  return slanted
    ? webStyle({
        clipPath: `polygon(0 0, ${at} 0, calc(${at} + ${Math.round(step * kitStyle.slant)}px) ${step}px, 100% ${step}px, 100% 100%, 0 100%)`,
      })
    : {};
}
