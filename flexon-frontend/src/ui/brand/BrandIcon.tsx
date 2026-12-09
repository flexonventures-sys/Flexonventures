import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { useTheme, type PillarName } from '@/theme';

import { cx } from '../cx';
import { pickleballArt } from './art';

export type BrandIconName = 'pickleball' | 'builds' | 'events' | 'venues';

/** Each pillar's brand icon. */
export const pillarIcon: Record<PillarName, BrandIconName> = {
  play: 'pickleball',
  builds: 'builds',
  events: 'events',
  venues: 'venues',
};

const strokes: Record<Exclude<BrandIconName, 'pickleball'>, ReactNode> = {
  builds: (
    <>
      <Path d="M5 21.5V7.5M2.8 7.5h4.4" />
      <Rect x={10} y={10.5} width={11.5} height={11} rx={1.6} />
      <Path d="M10 16h11.5M15.75 10.5v11" />
    </>
  ),
  events: (
    <>
      <Path d="M6.5 4.5h10v5a5 5 0 0 1-10 0z" />
      <Path d="M6.5 6.5H4v.8a3.3 3.3 0 0 0 3.2 3.3M16.5 6.5H19v.8a3.3 3.3 0 0 1-3.2 3.3" />
      <Path d="M11.5 14.5v3.5M7.8 21h7.4" />
    </>
  ),
  venues: <Path d="M12 22s-7.2-6.5-7.2-12.2a7.2 7.2 0 0 1 14.4 0C19.2 15.5 12 22 12 22z" />,
};

/** The lime ball of each stroked icon. */
const dots: Record<Exclude<BrandIconName, 'pickleball'>, { cx: number; cy: number; r: number }> = {
  builds: { cx: 5, cy: 4.2, r: 2.3 },
  events: { cx: 20.6, cy: 16.8, r: 2.4 },
  venues: { cx: 12, cy: 9.8, r: 2.7 },
};

export type BrandIconProps = {
  name: BrandIconName;
  size?: number;
  onSlab?: boolean;
  className?: string;
  testID?: string;
};

/** A pillar's brand icon: strokes in the icon ink with one lime ball. Decorative (the pillar's name is beside it). */
export function BrandIcon({ name, size = 28, onSlab = false, className, testID }: BrandIconProps) {
  const { colors } = useTheme();
  const ink = onSlab ? 'on-slab' : 'icon-ink';
  return (
    <View
      testID={testID}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      className={cx(`text-${ink}`, className)}
      style={{ width: size, height: size }}
    >
      {name === 'pickleball' ? (
        <Svg width={size} height={size} viewBox={`0 0 ${pickleballArt.w} ${pickleballArt.h}`} color={undefined}>
          {pickleballArt.parts.map(([kind, d], i) => (
            <Path key={i} d={d} fill={kind === 'lime' ? colors.ball : 'currentColor'} />
          ))}
        </Svg>
      ) : (
        <Svg width={size} height={size} viewBox="0 0 24 24" color={undefined}>
          <G fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            {strokes[name]}
          </G>
          <Circle {...dots[name]} fill={colors.ball} />
        </Svg>
      )}
    </View>
  );
}
