import { Link } from 'expo-router';
import { View } from 'react-native';

import { Screen, Text } from '@/ui';

export default function NotFoundScreen() {
  return (
    <Screen testID="not-found-screen">
      <View className="gap-4 py-10">
        <Text variant="overline" tone="muted">
          FLEXON
        </Text>
        <Text variant="display-xl" heading={1}>
          View not found
        </Text>
        <Text tone="muted">This address does not match any view in the web app.</Text>
        <Link href="/">
          <Text variant="body-strong" tone="accent">
            Back to FLEXON home
          </Text>
        </Link>
      </View>
    </Screen>
  );
}
