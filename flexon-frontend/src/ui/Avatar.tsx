import { Image, View } from 'react-native';

import { kitStyle } from '@/theme';

import { cx } from './cx';
import { Text } from './Text';

export type AvatarTone = 'blue' | 'green' | 'black';

const fills: Record<AvatarTone, string> = {
  blue: 'bg-court',
  green: 'bg-ok-fill',
  black: 'bg-ink',
};

const sizes = {
  sm: { box: 'h-[30px] w-[30px]', text: 'text-display-2xs leading-[13px]' },
  md: { box: 'h-11 w-11', text: 'text-display-md leading-[18px]' },
  lg: { box: 'h-[52px] w-[52px]', text: 'text-display-section leading-[21px]' },
  xl: { box: 'h-14 w-14', text: 'text-display-section leading-[22px]' },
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
  /** On the slab (a dark bar): lime with a brand avatar, black otherwise. */
  onSlab?: boolean;
  testID?: string;
};

/**
 * A round avatar with initials in display type, or the person's photo. With brand avatars every one is the brand
 * green (lime on the slab); otherwise each name keeps its own colour (blue, green or black).
 */
export function Avatar({ name, tone, size = 'md', photoUrl, onSlab = false, testID }: AvatarProps) {
  if (photoUrl) {
    return (
      <View
        testID={testID}
        accessible
        role="img"
        accessibilityLabel={name}
        className={cx('overflow-hidden rounded-full border border-slab-line bg-sunken', sizes[size].box)}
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
  const brand = kitStyle.avatars === 'brand';
  const fill = brand ? (onSlab ? 'bg-ball' : 'bg-court') : fills[onSlab ? 'black' : (tone ?? avatarToneOf(name))];
  return (
    <View
      testID={testID}
      accessible
      role="img"
      accessibilityLabel={name}
      className={cx('items-center justify-center rounded-full border border-slab-line', sizes[size].box, fill)}
    >
      <Text variant="display-xs" tone={brand && onSlab ? 'on-ball' : 'on-court'} className={cx('tracking-wide', sizes[size].text)}>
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
            r === 'W' ? (onSlab ? 'bg-ball' : 'bg-ok-fill') : cx('border', onSlab ? 'border-on-slab-muted' : 'border-outline'),
          )}
        >
          <Text
            variant="display-2xs"
            tone={r === 'W' ? (onSlab ? 'on-ball' : 'on-ok') : onSlab ? 'on-slab-muted' : 'muted'}
            className="leading-[13px]"
          >
            {r}
          </Text>
        </View>
      ))}
    </View>
  );
}
