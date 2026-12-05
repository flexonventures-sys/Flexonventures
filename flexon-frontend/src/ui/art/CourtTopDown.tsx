import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { pillarArt, useTheme, type PillarName } from '@/theme';

/** How much of the court a tile shows: the full court with a surround, or a close-up of one end. */
export type CourtCrop = 'full' | 'close';

/** Small line motifs drawn over a pillar's court art. */
export type CourtMotif = 'none' | 'builds' | 'events' | 'venues';

const motifs: Record<Exclude<CourtMotif, 'none'>, ReactNode> = {
  builds: <Path d="M-1.5 23h47M-1.5 22v2M45.5 22v2M47 -1.5v23M46 -1.5h2M46 21.5h2" />,
  events: <Path d="M3 3h7v4H3M3 13h7v4H3M10 5h4v10h-4M14 10h5" />,
  venues: (
    <>
      <Path d="M7.5 15.5s-4.5-4.3-4.5-7.5a4.5 4.5 0 0 1 9 0c0 3.2-4.5 7.5-4.5 7.5z" />
      <Circle cx={7.5} cy={8} r={1.4} />
    </>
  ),
};

export type CourtTopDownProps = {
  crop?: CourtCrop;
  /** Court units of surround (overrides the crop): 5 shows the surround, negative zooms in. */
  margin?: number;
  /** Colours of a pillar (play blue by default). */
  pillar?: PillarName;
  motif?: CourtMotif;
  /** Extra drawing in court units (44 x 20). */
  children?: ReactNode;
  testID?: string;
};

/**
 * Top-down court art that fills its parent (position absolute, cover). Used on
 * tournament tiles, pillar cards and the stream placeholder.
 */
export function CourtTopDown({ crop = 'full', margin, pillar = 'play', motif = 'none', children, testID }: CourtTopDownProps) {
  const { colors } = useTheme();
  const m = margin ?? (crop === 'full' ? 5 : -4);
  const align = crop === 'close' || motif !== 'none' ? 'xMinYMid' : 'xMidYMid';
  const art = pillarArt[pillar];
  return (
    <View testID={testID} aria-hidden pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      <Svg width="100%" height="100%" viewBox={`${-m} ${-m} ${44 + 2 * m} ${20 + 2 * m}`} preserveAspectRatio={`${align} slice`}>
        <Rect x={-m} y={-m} width={44 + 2 * m} height={20 + 2 * m} fill={art.sur} />
        <Rect x={0} y={0} width={44} height={20} fill={art.play} />
        <Rect x={15} y={0} width={14} height={20} fill={art.kit} />
        <G fill="none" stroke={colors['court-line']} strokeWidth={0.28}>
          <Rect x={0} y={0} width={44} height={20} />
          <Path d="M15 0V20M29 0V20M0 10H15M29 10H44" />
        </G>
        <Path d="M22 -1.2V21.2" stroke={colors['court-net']} strokeWidth={0.5} opacity={0.85} />
        {motif !== 'none' ? (
          <G fill="none" stroke={colors['court-line']} strokeWidth={0.34} strokeLinecap="round" strokeLinejoin="round">
            {motifs[motif]}
          </G>
        ) : null}
        {children}
      </Svg>
    </View>
  );
}
