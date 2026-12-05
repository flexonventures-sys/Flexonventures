import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { toQR } from 'toqr';

import { staticColors } from '@/theme';

/** The modules of a QR code for `value`: `size` by `size`, true for a dark module. Quiet zone not included. */
export function qrModules(value: string): {
  size: number;
  dark: (x: number, y: number) => boolean;
} {
  const bits = toQR(value);
  const size = Math.round(Math.sqrt(bits.length));
  return { size, dark: (x, y) => bits[y * size + x] === 1 };
}

/** One SVG path for every dark module: small to render, sharp at any size. */
export function qrPath(value: string): { size: number; d: string } {
  const { size, dark } = qrModules(value);
  let d = '';
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) if (dark(x, y)) d += `M${x} ${y}h1v1h-1z`;
  return { size, d };
}

export type QrCodeProps = {
  /** What the code holds: a full URL. */
  value: string;
  /** Spoken name: "QR code for the entry link". */
  accessibilityLabel: string;
  /** Edge in px, quiet zone included. */
  size?: number;
  testID?: string;
};

/**
 * A QR code drawn with react-native-svg. Always dark on white with a four-module quiet zone, whatever the
 * theme, so every phone camera reads it on screen and in print.
 */
export function QrCode({ value, accessibilityLabel, size = 184, testID }: QrCodeProps) {
  const { size: modules, d } = useMemo(() => qrPath(value), [value]);
  const box = modules + 8;
  // The encoded text, for tests and for anyone inspecting the page (react-native-web writes it as `data-qr-value`).
  const data = { dataSet: { qrValue: value } };
  return (
    <View
      testID={testID}
      accessible
      role="img"
      accessibilityLabel={accessibilityLabel}
      {...data}
      className="self-start"
    >
      <Svg width={size} height={size} viewBox={`-4 -4 ${box} ${box}`}>
        <Rect x={-4} y={-4} width={box} height={box} fill={staticColors.paper} />
        <Path d={d} fill={staticColors.ink} />
      </Svg>
    </View>
  );
}
