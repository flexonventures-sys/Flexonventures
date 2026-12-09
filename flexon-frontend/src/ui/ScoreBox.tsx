import type { ReactNode } from 'react';
import { View } from 'react-native';

import { kitStyle } from '@/theme';

import { cx } from './cx';
import { Text, type TextTone } from './Text';

type Face = 'score' | 'figure';

/**
 * The width of a box that holds `digits`/2 numerals at `fontSize` in the given face, with `pad` px each side: two
 * digits of the score face by default. Scores stay put as they change (11 is as wide as 1).
 */
export function scoreBoxWidth(fontSize: number, face: Face = 'score', pad = 8): number {
  const advance = face === 'score' ? kitStyle.numeralAdvance : kitStyle.figureAdvance;
  return Math.ceil(fontSize * advance * 2 + pad * 2);
}

export type ScoreBoxProps = {
  value?: number | string | null;
  fontSize: number;
  face?: Face;
  pad?: number;
  height?: number;
  className?: string;
  tone?: TextTone;
  textClassName?: string;
  /** Something other than the number (a rolling number): drawn in the box instead. */
  children?: ReactNode;
  testID?: string;
};

/** A fixed-width box for a score or a figure, centred, so a column of scores lines up. */
export function ScoreBox({ value, fontSize, face = 'score', pad = 8, height, className, tone = 'inherit', textClassName, children, testID }: ScoreBoxProps) {
  return (
    <View testID={testID} className={cx('items-center justify-center rounded-box', className)} style={{ width: scoreBoxWidth(fontSize, face, pad), height }}>
      {children ?? (
        <Text variant={face === 'score' ? 'score' : 'figure-sm'} tone={tone} className={cx('text-center', textClassName)} style={{ fontSize, lineHeight: fontSize }}>
          {String(value ?? '')}
        </Text>
      )}
    </View>
  );
}
