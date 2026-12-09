import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { kit } from '@/copy/en';
import { useTheme } from '@/theme';

import { cx } from '../cx';
import { logoArt, type LogoName } from './art';

export type LogoProps = {
  /** `secondary`: the symbol with FLEXON and Ventures; `symbol`: the F mark and the dot alone. */
  name?: LogoName;
  /** Height in px; the width follows the logo's proportions. */
  height?: number;
  /** On the slab the mark is white. */
  onSlab?: boolean;
  /** Spoken name, when it is not "FLEXON Ventures". */
  accessibilityLabel?: string;
  /** Next to visible words that already say the name: hidden from screen readers. */
  decorative?: boolean;
  className?: string;
  testID?: string;
};

/**
 * The FLEXON Ventures logo. The symbol and the word take the logo ink (white on the slab); the dot and "Ventures"
 * are lime. Never flipped, reversed, rearranged or recoloured, and never put on lime.
 */
export function Logo({
  name = 'secondary',
  height = 24,
  onSlab = false,
  accessibilityLabel,
  decorative = false,
  className,
  testID,
}: LogoProps) {
  const { colors } = useTheme();
  const art = logoArt[name];
  const width = Math.round((height * art.w) / art.h);
  const ink = onSlab ? 'on-slab' : 'logo-ink';
  return (
    <View
      testID={testID}
      role={decorative ? undefined : 'img'}
      accessible={!decorative}
      accessibilityLabel={decorative ? undefined : (accessibilityLabel ?? kit.brand.ventures)}
      aria-hidden={decorative}
      className={cx(`text-${ink}`, className)}
      style={{ width, height }}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${art.w} ${art.h}`} color={undefined} aria-hidden>
        {art.parts.map(([kind, d], i) => (
          <Path key={i} d={d} fill={kind === 'symbol' || kind === 'word' ? 'currentColor' : colors.ball} />
        ))}
      </Svg>
    </View>
  );
}
