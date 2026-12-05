import { Image, View } from 'react-native';

import { cx } from './cx';
import { Text } from './Text';

export type AvatarTone = 'blue' | 'green' | 'black';

const fills: Record<AvatarTone, string> = {
  blue: 'bg-court',
  green: 'bg-ok-fill',
  black: 'bg-ink border border-slab-line',
};

const sizes = {
  sm: { box: 'h-[30px] w-[30px]', text: 'text-[13px] leading-[13px]' },
  md: { box: 'h-11 w-11', text: 'text-[18px] leading-[18px]' },
  lg: { box: 'h-[52px] w-[52px]', text: 'text-[21px] leading-[21px]' },
  xl: { box: 'h-14 w-14', text: 'text-[22px] leading-[22px]' },
} as const;

export type AvatarSize = keyof typeof sizes;

/** `Aarav Sen` -> `AS`; `S. Mukherjee` -> `SM`. */
export function initialsOf(name: string): string {
  const parts = name
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** A stable colour for a name, so a player keeps their colour everywhere. */
export function avatarToneOf(name: string): AvatarTone {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (['blue', 'green', 'black'] as const)[h % 3] ?? 'blue';
}

export type AvatarProps = {
  name: string;
  tone?: AvatarTone;
  size?: AvatarSize;
  /** A photo in place of the initials (a squad player's). */
  photoUrl?: string | null;
  testID?: string;
};

/** A round avatar with initials in display type (blue, green or black), or the person's photo. */
export function Avatar({ name, tone, size = 'md', photoUrl, testID }: AvatarProps) {
  if (photoUrl) {
    return (
      <View
        testID={testID}
        accessible
        role="img"
        accessibilityLabel={name}
        className={cx('overflow-hidden rounded-full bg-sunken', sizes[size].box)}
      >
        <Image
          source={{ uri: photoUrl }}
          className="h-full w-full"
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }
  return (
    <View
      testID={testID}
      accessible
      role="img"
      accessibilityLabel={name}
      className={cx(
        'items-center justify-center rounded-full',
        sizes[size].box,
        fills[tone ?? avatarToneOf(name)],
      )}
    >
      <Text variant="display-xs" tone="on-court" className={cx('tracking-wide', sizes[size].text)}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

export type FormSquaresProps = {
  /** Most recent last: `['W','W','W','L','W']`. */
  results: readonly ('W' | 'L')[];
  accessibilityLabel: string;
  onSlab?: boolean;
};

/** W and L squares for a player's last matches. */
export function FormSquares({ results, accessibilityLabel, onSlab = false }: FormSquaresProps) {
  return (
    <View accessible role="img" accessibilityLabel={accessibilityLabel} className="flex-row gap-1">
      {results.map((r, i) => (
        <View
          key={i}
          className={cx(
            'h-6 w-6 items-center justify-center rounded-box',
            r === 'W' ? 'bg-ok-fill' : onSlab ? 'bg-slab-3' : 'bg-muted',
          )}
        >
          <Text
            variant="display-2xs"
            tone={r === 'W' ? 'on-ok' : onSlab ? 'on-slab-muted' : 'inherit'}
            className={cx(
              'text-[13px] leading-[13px]',
              r === 'L' && !onSlab ? 'text-bg' : undefined,
            )}
          >
            {r}
          </Text>
        </View>
      ))}
    </View>
  );
}
