import type { ReactNode } from 'react';
import { View } from 'react-native';

import { cx } from './cx';
import { Text } from './Text';

export type SectionHeadProps = {
  title: string;
  /** Right side: a TextLink, a count, a muted note. */
  trailing?: ReactNode;
  onSlab?: boolean;
  level?: 2 | 3;
  testID?: string;
};

/** A section's condensed heading with an optional link on the right. */
export function SectionHead({ title, trailing, onSlab = false, level = 2, testID }: SectionHeadProps) {
  return (
    <View testID={testID} className="mb-2 min-h-[44px] flex-row items-center justify-between gap-3">
      <Text variant={level === 2 ? 'section' : 'card'} heading={level} tone={onSlab ? 'on-slab' : 'default'} className="flex-shrink">
        {title}
      </Text>
      {trailing}
    </View>
  );
}

export type BandProps = { children: ReactNode; className?: string; testID?: string };

/** The dark band ("On court now"): slab background, page gutters. */
export function Band({ children, className, testID }: BandProps) {
  return (
    <View testID={testID} className={cx('bg-slab pb-6 pt-[22px]', className)}>
      {children}
    </View>
  );
}
