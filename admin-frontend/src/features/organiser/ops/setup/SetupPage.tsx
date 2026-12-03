/** The frame of a Setup page: back to Setup, the title, an optional lead line. */
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { orgOps } from '@/copy/organiser-ops';
import { Button, Screen, Text } from '@/ui';

export function SetupPage({ title, lead, children, testID }: { title: string; lead?: string; children: ReactNode; testID?: string }) {
  const router = useRouter();
  return (
    <Screen testID={testID} className="pb-16 pt-4 lg:pt-6">
      <View className="self-start">
        <Button label={orgOps.setup.back} icon="back" variant="ghost" size="sm" onPress={() => router.replace('/organiser/setup')} />
      </View>
      <View className="w-full max-w-[720px]">
        <Text variant="title" heading={1}>
          {title}
        </Text>
        {lead ? (
          <Text variant="body" tone="muted" className="mt-1">
            {lead}
          </Text>
        ) : null}
        <View className="mt-5">{children}</View>
      </View>
    </Screen>
  );
}
