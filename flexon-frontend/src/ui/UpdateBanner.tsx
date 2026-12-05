import { View } from 'react-native';

import { kit } from '@/copy/en';

import { Icon } from './art/Icon';
import { Button } from './Button';
import { Text } from './Text';

export type UpdateBannerProps = {
  /** Reloads into the new version (`useAppUpdate().apply`). */
  onRefresh: () => void;
  /** Hides it for this visit. */
  onDismiss?: () => void;
  testID?: string;
};

/**
 * A calm one-line notice under the top bar that a new version of the web app is ready (SEC-21), with Refresh.
 * Shown by a shell when `useAppUpdate().isAvailable`; it never reloads by itself.
 */
export function UpdateBanner({ onRefresh, onDismiss, testID }: UpdateBannerProps) {
  return (
    <View testID={testID} role="status" aria-live="polite" className="flex-row flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-surface px-4 py-1.5 md:px-6 lg:px-8">
      <Icon name="info" size={18} tone="muted" />
      <Text variant="label" className="min-w-0 flex-1 text-[14px]">
        {kit.update.message}
      </Text>
      <Button label={kit.update.refresh} variant="primary" size="sm" align="center" onPress={onRefresh} testID={testID ? `${testID}-refresh` : undefined} />
      {onDismiss ? <Button label={kit.update.later} variant="ghost" size="sm" align="center" onPress={onDismiss} testID={testID ? `${testID}-later` : undefined} /> : null}
    </View>
  );
}
