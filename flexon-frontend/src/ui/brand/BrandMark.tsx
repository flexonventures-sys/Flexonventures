import { View } from 'react-native';

import { kit } from '@/copy/en';
import { kitStyle } from '@/theme';

import { Ball } from '../art/Ball';
import { Text } from '../Text';
import { Logo } from './Logo';

export type BrandMarkProps = { onSlab?: boolean; testID?: string };

/** The brand in a bar or a footer: the FLEXON Ventures logo, or the ball and FLEXON in a style without a logo. */
export function BrandMark({ onSlab = false, testID }: BrandMarkProps) {
  if (kitStyle.mark === 'logo') {
    return (
      <View testID={testID} aria-hidden className="self-start">
        <Logo name="secondary" height={30} onSlab={onSlab} decorative />
      </View>
    );
  }
  return (
    <View testID={testID} aria-hidden className="flex-row items-center gap-2">
      <Ball size={22} />
      <Text variant="display-md" tone={onSlab ? 'on-slab' : 'default'} className="font-display-black tracking-[0.6px]">
        {kit.brand.flexon}
      </Text>
    </View>
  );
}
