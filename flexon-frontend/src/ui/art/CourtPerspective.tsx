import { Platform, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Polygon, Polyline } from 'react-native-svg';

import { staticColors, useTheme } from '@/theme';

import { cx } from '../cx';
import { courtPoint, courtPoints, heroCourt } from './geometry';

type Pt = readonly [number, number];
const outer: Pt[] = [
  [0, 0],
  [44, 0],
  [44, 20],
  [0, 20],
];
const kitchen: Pt[] = [
  [15, 0],
  [29, 0],
  [29, 20],
  [15, 20],
];
const lines: Pt[][] = [
  [
    [15, 0],
    [15, 20],
  ],
  [
    [29, 0],
    [29, 20],
  ],
  [
    [0, 10],
    [15, 10],
  ],
  [
    [29, 10],
    [44, 10],
  ],
];
const netNear = courtPoint(22, -1.4);
const netFar = courtPoint(22, 21.4, 1.6);

/** A ball on the court with its soft shadow (static: D-19, no rally animation). */
function RestingBall({ x, d }: { x: number; d: number }) {
  const { colors } = useTheme();
  const [px, py, s] = courtPoint(x, d);
  return (
    <>
      <Ellipse cx={px} cy={py + 3} rx={17 * s} ry={6 * s} fill={colors['court-shadow']} opacity={0.55} />
      <Circle cx={px} cy={py - 14 * s} r={16 * s} fill={colors['ball-lo']} />
      <Circle cx={px - 2.2 * s} cy={py - 16.4 * s} r={13.3 * s} fill={colors.ball} />
    </>
  );
}

/** How wide the court is drawn, as in the demo: wider than the hero on a phone, cropped at both sides. */
export type CourtPerspectiveFit = 'hero' | 'band' | 'tile';

const webWidth: Record<CourtPerspectiveFit, string> = {
  hero: 'w-[max(170vw,660px)] md:w-[max(120vw,900px)] lg:w-[min(84vw,1180px)]',
  band: 'w-[max(130vw,700px)] md:w-[min(100vw,1300px)]',
  tile: 'w-[158%]',
};

function nativeWidth(fit: CourtPerspectiveFit, vw: number, parent: number): number {
  if (fit === 'tile') return parent * 1.58;
  if (fit === 'band') return vw >= 768 ? Math.min(vw, 1300) : Math.max(1.3 * vw, 700);
  if (vw >= 1024) return Math.min(0.84 * vw, 1180);
  if (vw >= 768) return Math.max(1.2 * vw, 900);
  return Math.max(1.7 * vw, 660);
}

export type CourtPerspectiveProps = {
  fit?: CourtPerspectiveFit;
  /** A ball resting on the court, in court units (x 0..44 along, d 0..20 away). Static. */
  ball?: { x: number; d: number } | null;
  /** Muted grey court (the enquiry band). */
  muted?: boolean;
  /** Width of the parent, for `tile` on native. */
  parentWidth?: number;
  /** Bottom offset in px (tiles sit 8 px below their frame). */
  bottom?: number;
  testID?: string;
};

/**
 * The perspective court seen from the sideline, with the net at its centre.
 * It sits at the foot of its parent (position absolute, centred).
 */
export function CourtPerspective({
  fit = 'hero',
  ball = null,
  muted = false,
  parentWidth = 272,
  bottom = 0,
  testID,
}: CourtPerspectiveProps) {
  const { colors } = useTheme();
  const { width: vw } = useWindowDimensions();
  const play = muted ? staticColors['court-muted-play'] : colors.court;
  const kit = muted ? staticColors['court-muted-kit'] : colors['court-kit'];
  const line = muted ? staticColors['court-muted-line'] : colors['court-line'];
  const net = muted ? staticColors['court-muted-net'] : colors['court-net'];

  const web = Platform.OS === 'web';
  const width = web ? undefined : nativeWidth(fit, vw, parentWidth);

  return (
    <View
      testID={testID}
      aria-hidden
      pointerEvents="none"
      className={cx('absolute self-center', web ? webWidth[fit] : undefined)}
      style={{
        bottom,
        left: '50%',
        width,
        aspectRatio: heroCourt.width / heroCourt.height,
        transform: [{ translateX: '-50%' }],
        opacity: muted ? 0.5 : 1,
      }}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${heroCourt.width} ${heroCourt.height}`} style={{ overflow: 'visible' }}>
        <Polygon points={courtPoints(outer)} fill={play} />
        <Polygon points={courtPoints(kitchen)} fill={kit} />
        <G fill="none" stroke={line} strokeWidth={3} strokeLinejoin="round">
          <Polygon points={courtPoints(outer)} />
          {lines.map((l, i) => (
            <Polyline key={i} points={courtPoints(l)} />
          ))}
        </G>
        <Line
          x1={netNear[0]}
          y1={netNear[1]}
          x2={netFar[0]}
          y2={netFar[1]}
          stroke={net}
          strokeWidth={6}
          strokeLinecap="round"
        />
        {ball ? <RestingBall x={ball.x} d={ball.d} /> : null}
      </Svg>
    </View>
  );
}
