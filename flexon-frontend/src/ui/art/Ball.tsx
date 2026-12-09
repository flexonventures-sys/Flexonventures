import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

import { ballHoles } from './geometry';
import { useSvgId } from './useSvgId';

const holes = ballHoles();

export type BallProps = {
  /** Diameter in px. */
  size?: number;
  /** Lighter fill, for the ball on the game-won panel. */
  bright?: boolean;
  /** Spoken name when the ball means something; decorative otherwise. */
  accessibilityLabel?: string;
  testID?: string;
};

/** The pickleball: a shaded yellow sphere with 34 holes on a spiral. */
export function Ball({ size = 44, bright = false, accessibilityLabel, testID }: BallProps) {
  const { colors } = useTheme();
  const id = useSvgId('ball');
  return (
    <View
      testID={testID}
      style={{ width: size, height: size }}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      role={accessibilityLabel ? 'img' : undefined}
      aria-hidden={!accessibilityLabel}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="36%" cy="30%" r="78%">
            <Stop offset="0" stopColor={colors['ball-hi']} />
            <Stop offset="0.55" stopColor={bright ? colors['ball-hi'] : colors.ball} />
            <Stop offset="1" stopColor={colors['ball-lo']} />
          </RadialGradient>
        </Defs>
        <Circle cx={50} cy={50} r={48} fill={`url(#${id})`} />
        <G fill={colors['ball-hole']} opacity={0.62}>
          {holes.map((h, i) => (
            <Ellipse key={i} cx={h.x} cy={h.y} rx={h.rx} ry={h.ry} transform={`rotate(${h.rotate} ${h.x} ${h.y})`} />
          ))}
        </G>
      </Svg>
    </View>
  );
}

export type BallTextureProps = { size?: number };

/** The ball's hole pattern, very large and tone on tone: the hero's texture. */
export function BallTexture({ size }: BallTextureProps) {
  const { colors } = useTheme();
  return (
    <Svg width={size ?? '100%'} height={size ?? '100%'} viewBox="0 0 100 100" aria-hidden>
      <Circle cx={50} cy={50} r={48} fill={colors['hero-tex']} />
      <G fill={colors['court-deep']}>
        {holes.map((h, i) => (
          <Ellipse key={i} cx={h.x} cy={h.y} rx={h.rx} ry={h.ry} transform={`rotate(${h.rotate} ${h.x} ${h.y})`} />
        ))}
      </G>
    </Svg>
  );
}

/** `onZone`: on a side's zone colour (the court's side A), in the zone's own ball shades. */
export type ServeDotProps = { size?: number; className?: string; onZone?: boolean };

/** The small serving dot: flat ball yellow with a shaded edge. */
export function ServeDot({ size = 11, onZone = false }: ServeDotProps) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 22 22" aria-hidden>
      <Circle cx={11} cy={11} r={11} fill={onZone ? colors['zone-a-ball-lo'] : colors['ball-lo']} />
      <Circle cx={10} cy={10} r={10} fill={onZone ? colors['zone-a-ball'] : colors.ball} />
    </Svg>
  );
}
