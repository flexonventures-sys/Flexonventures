/** The home's arrival timings (`homeIntro` in `src/theme/tokens.ts`) and how long the whole of it runs. */
import { homeIntro } from '@/theme';

export const INTRO = homeIntro;

/** From the mark's first stroke to the last thing settling, in ms. */
export const introLength = (): number => {
  const a = INTRO.arrive;
  return (
    INTRO.mark.done +
    Math.max(
      a.dock.at + a.dock.d,
      a.veil.at + a.veil.d,
      a.word.at + a.word.d,
      a.tiles.at + 3 * a.tiles.step + a.tiles.d,
      a.content.at + 3 * a.content.step + a.content.d,
      a.ticker.at + a.ticker.d,
    )
  );
};
