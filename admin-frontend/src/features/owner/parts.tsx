/** Small pieces the owner views share: loading, error, page title, the yellow-edged notice. */
import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { ApiFailure } from '@/api/hooks';
import { owner } from '@/copy/owner';
import { Empty, Icon, Text, cx, type IconName } from '@/ui';

/** Grey blocks in the shape of what is loading; announced once as "Loading". */
export function Loading({
  rows = 3,
  tall = false,
  testID,
}: {
  rows?: number;
  tall?: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      role="progressbar"
      accessibilityLabel={owner.states.loading}
      aria-busy
      className="gap-2.5 py-2"
    >
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className={cx('w-full bg-sunken', tall && i === 0 ? 'h-72' : 'h-14')} />
      ))}
    </View>
  );
}

/** A read that failed: what happened, and a retry that reads again. */
export function Failed({
  error,
  onRetry,
  testID,
}: {
  error: ApiFailure | null;
  onRetry: () => void;
  testID?: string;
}) {
  return (
    <View testID={testID} role="alert">
      <Empty
        icon="warn"
        message={error?.code === 'network' ? owner.states.offline : owner.states.error}
        actionLabel={owner.states.retry}
        onAction={onRetry}
      />
    </View>
  );
}

/** The view title and the muted line under it. */
export function PageTitle({
  title,
  sub,
  testID,
  subTestID,
}: {
  title: string;
  sub?: string;
  testID?: string;
  subTestID?: string;
}) {
  return (
    <View className="mb-4 mt-6 md:mt-9">
      <Text variant="title" heading={1} testID={testID}>
        {title}
      </Text>
      {sub ? (
        <Text variant="body" tone="muted" className="mt-1" testID={subTestID}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

/** A notice with a coloured edge: yellow for what changed, red for what needs doing. */
export function Notice({
  children,
  icon = 'info',
  tone = 'ball',
  testID,
  action,
}: {
  children: string;
  icon?: IconName;
  tone?: 'ball' | 'live';
  testID?: string;
  action?: ReactNode;
}) {
  return (
    <View testID={testID} role="note" className="flex-row overflow-hidden rounded-tile bg-surface">
      <View
        className={cx(
          'w-11 items-center justify-center',
          tone === 'ball' ? 'bg-ball' : 'bg-live-fill',
        )}
      >
        <Icon name={icon} size={20} tone={tone === 'ball' ? 'on-ball' : 'on-live'} />
      </View>
      <View className="min-w-0 flex-1 gap-2.5 px-3.5 py-3">
        <Text variant="body-sm" className="text-[14px] leading-[20px]">
          {children}
        </Text>
        {action}
      </View>
    </View>
  );
}
