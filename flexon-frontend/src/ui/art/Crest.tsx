import { View } from 'react-native';

import { Text } from '../Text';
import { cx } from '../cx';

export type CrestProps = {
  /** Two letters: `SL`. */
  initials: string;
  /** Spoken team name. */
  name: string;
  /** Ball yellow (your team) or white (the other team). */
  tone?: 'ball' | 'white';
  size?: 'md' | 'lg';
};

/** A team crest: a round badge with the team's initials in display type. */
export function Crest({ initials, name, tone = 'ball', size = 'lg' }: CrestProps) {
  return (
    <View
      accessible
      role="img"
      accessibilityLabel={name}
      className={cx(
        'items-center justify-center rounded-full',
        tone === 'ball' ? 'bg-ball' : 'bg-paper',
        size === 'lg' ? 'h-16 w-16' : 'h-11 w-11',
      )}
    >
      <Text
        variant={size === 'lg' ? 'display-md' : 'display-2xs'}
        tone="ink"
        className={cx('font-display-black tracking-wide', size === 'lg' ? 'text-[25px] leading-[25px]' : undefined)}
      >
        {initials}
      </Text>
    </View>
  );
}
