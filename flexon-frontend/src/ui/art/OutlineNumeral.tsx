import { Platform, View } from 'react-native';
import Svg, { Text as SvgText } from 'react-native-svg';

import { fonts, kitStyle, useTheme, type SemanticColorName } from '@/theme';

import { cx } from '../cx';

export type OutlineNumeralProps = {
  value: number | string;
  /** Height in px. */
  height?: number;
  /** Stroke colour token: `text` on the page, `slab-line` on the slab. */
  tone?: Extract<SemanticColorName, 'text' | 'slab-line' | 'muted' | 'on-slab'>;
  className?: string;
};

const toneClass = {
  text: 'text-text',
  'slab-line': 'text-slab-line',
  muted: 'text-muted',
  'on-slab': 'text-on-slab',
} as const;

/** A big numeral drawn as an outline only: rank numbers, court numbers on cards. */
export function OutlineNumeral({ value, height = 38, tone = 'text', className }: OutlineNumeralProps) {
  const { colors } = useTheme();
  const text = String(value);
  const width = Math.round(height * 0.62 * Math.max(1, text.length) + 4);
  return (
    <View aria-hidden pointerEvents="none" className={cx(toneClass[tone], className)} style={{ width, height }}>
      <Svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        color={Platform.OS === 'web' ? undefined : colors[tone]}
      >
        <SvgText
          x={1}
          y={height * 0.95}
          fontFamily={kitStyle.numerals === 'score' ? fonts.score : fonts.displayBlack}
          fontSize={height * 1.32}
          fill="none"
          stroke="currentColor"
          strokeWidth={Math.max(1.4, height / 24)}
        >
          {text}
        </SvgText>
      </Svg>
    </View>
  );
}
