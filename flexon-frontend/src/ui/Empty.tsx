import { View } from 'react-native';

import { Icon, type IconName } from './art/Icon';
import { Button } from './Button';
import { Text } from './Text';

export type EmptyProps = {
  message: string;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
};

/** An empty state: outlined icon disc and one line that says what to do. */
export function Empty({ message, icon = 'bell', actionLabel, onAction, testID }: EmptyProps) {
  return (
    <View testID={testID} className="flex-row items-center gap-3.5 rounded-tile bg-surface p-4">
      <View className="h-11 w-11 items-center justify-center rounded-full border-control border-outline">
        <Icon name={icon} tone="muted" />
      </View>
      <View className="min-w-0 flex-1 gap-2">
        <Text variant="body-sm" tone="muted" className="text-[14px]">
          {message}
        </Text>
        {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} variant="outline" size="sm" /> : null}
      </View>
    </View>
  );
}
