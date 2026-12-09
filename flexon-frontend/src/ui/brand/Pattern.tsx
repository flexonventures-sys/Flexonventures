import { View } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern as SvgPattern, Rect } from 'react-native-svg';

import { kitStyle, staticColors, useTheme, type PillarName } from '@/theme';

import { useSvgId } from '../art/useSvgId';
import { cx } from '../cx';
import { patternArt, type PatternKind } from './art';

/** Each pillar's pattern. */
export const pillarPattern: Record<PillarName, PatternKind> = {
  play: 'dots',
  builds: 'stripes',
  events: 'fmark',
  venues: 'frag',
};

/** The repeat of the tiled patterns, in px. */
const tiles = { dots: { w: 34, h: 43 }, fmark: { w: 36, h: 26 } } as const;

export type PatternProps = {
  kind: PatternKind;
  /** On the slab: lime dots and marks, or darker green blocks for stripes and fragments. */
  onSlab?: boolean;
  /** Position and size (the pattern is absolutely placed): `inset-0`, `right-0 top-0 h-full w-[280px]`. */
  className?: string;
  testID?: string;
};

/**
 * A brand pattern behind content: F marks or dots tiled over the box, or a block of stripes or symbol fragments set
 * to its right. Faint on the page, stronger on the slab. Decorative, and drawn only in a style with a brand mark.
 */
export function Pattern({ kind, onSlab = false, className, testID }: PatternProps) {
  const { colors, scheme } = useTheme();
  const id = useSvgId('pat');
  if (kitStyle.pattern.slab === 0) return null;
  const block = kind === 'stripes' || kind === 'frag';
  const fill = onSlab ? (block ? staticColors['pat-block-slab'] : colors.ball) : 'currentColor';
  const opacity = onSlab ? (block ? 1 : kitStyle.pattern.slab) : kitStyle.pattern[scheme];
  let art;
  if (kind === 'dots' || kind === 'fmark') {
    const tile = tiles[kind];
    const source = patternArt[kind];
    art = (
      <>
        <Defs>
          <SvgPattern id={id} patternUnits="userSpaceOnUse" width={tile.w} height={tile.h} viewBox={`0 0 ${source.w} ${source.h}`}>
            {kind === 'dots' ? (
              patternArt.dots.centres.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={patternArt.dots.r} fill={fill} />)
            ) : (
              <G transform={`matrix(1 0 0 -1 0 ${patternArt.fmark.h})`}>
                {patternArt.fmark.paths.map((d, i) => (
                  <Path key={i} d={d} fill={fill} />
                ))}
              </G>
            )}
          </SvgPattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </>
    );
  } else {
    const source = patternArt[kind];
    art = (
      <Svg width="100%" height="100%" viewBox={`0 0 ${source.w} ${source.h}`} preserveAspectRatio="xMaxYMid meet" color={undefined}>
        {source.paths.map((d, i) => (
          <Path key={i} d={d} fill={fill} />
        ))}
      </Svg>
    );
  }
  return (
    <View
      testID={testID}
      aria-hidden
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      className={cx('absolute', onSlab ? undefined : 'text-pat-ink', className)}
      style={{ opacity }}
    >
      {block ? (
        art
      ) : (
        <Svg width="100%" height="100%" color={undefined}>
          {art}
        </Svg>
      )}
    </View>
  );
}
