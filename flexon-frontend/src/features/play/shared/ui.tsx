import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import type { ApiFailure } from '@/api/hooks';
import { play } from '@/copy/play';
import { Button, Empty, Icon, Text, cx } from '@/ui';

/** The page column: centred, the content width, the page gutters. */
export function Wrap({ children, className, testID }: { children: ReactNode; className?: string; testID?: string }) {
  return (
    <View testID={testID} className={cx('w-full max-w-content self-center px-4 md:px-6 lg:px-8', className)}>
      {children}
    </View>
  );
}

/** Grey blocks in the shape of what is loading; announced once as "Loading". */
export function Skeleton({ rows = 3, tall = false, testID }: { rows?: number; tall?: boolean; testID?: string }) {
  return (
    <View testID={testID} role="progressbar" accessibilityLabel={play.states.loading} aria-busy className="gap-2.5 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className={cx('w-full bg-sunken', tall ? 'h-40' : 'h-14')} />
      ))}
    </View>
  );
}

/** A read that failed: what happened, and a retry that reads again. */
export function ErrorState({ error, onRetry, testID }: { error: ApiFailure | null; onRetry: () => void; testID?: string }) {
  const message = error?.code === 'network' ? play.states.offline : play.states.error;
  return (
    <View testID={testID} role="alert">
      <Empty icon="warn" message={message} actionLabel={play.states.retry} onAction={onRetry} />
    </View>
  );
}

/** The not-found state of a profile or a tournament, with the way back to its list. */
export function NotFound({ message, backLabel, backHref, testID }: { message: string; backLabel: string; backHref: Href; testID?: string }) {
  const router = useRouter();
  return (
    <Wrap className="py-10" testID={testID}>
      <Text variant="title" heading={1} className="mb-3">
        404
      </Text>
      <Text variant="body-lg" className="mb-6 max-w-[40ch]">
        {message}
      </Text>
      <View className="flex-row">
        <Button label={backLabel} variant="primary" onPress={() => router.replace(backHref)} />
      </View>
    </Wrap>
  );
}

/** A small "back to the list" link above a page title. */
export function Crumb({ label, onPress, onSlab = false }: { label: string; onPress: () => void; onSlab?: boolean }) {
  return (
    <Pressable role="link" accessibilityLabel={label} onPress={onPress} className="min-h-touch flex-row items-center gap-1.5 self-start">
      <Icon name="back" size={18} tone={onSlab ? 'on-slab' : 'muted'} />
      <Text variant="label" tone={onSlab ? 'on-slab-muted' : 'muted'}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Page title and the muted line under it, as the demo's list views have them. */
export function PageTitle({ title, sub, trailing }: { title: string; sub?: string; trailing?: ReactNode }) {
  return (
    <View className="mb-5 mt-6 flex-row flex-wrap items-end justify-between gap-3 md:mt-9">
      <View className="min-w-0 flex-shrink">
        <Text variant="title" heading={1}>
          {title}
        </Text>
        {sub ? (
          <Text variant="body" tone="muted" className="mt-1">
            {sub}
          </Text>
        ) : null}
      </View>
      {trailing}
    </View>
  );
}
