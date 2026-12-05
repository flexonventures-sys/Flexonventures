import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { privacyCopy } from '@/copy/privacy';
import { Icon, Text, TextLink } from '@/ui';

/** SEC-12: one short line where personal data is collected, saying what and why, with the Privacy link. */
export function PrivacyNotice({ what, onSlab = false }: { what: keyof typeof privacyCopy.notice; onSlab?: boolean }) {
  const router = useRouter();
  return (
    <View testID={`privacy-notice-${what}`} className="flex-row flex-wrap items-center gap-x-2">
      <Icon name="lock" size={16} tone={onSlab ? 'on-slab-muted' : 'muted'} />
      <Text variant="meta" tone={onSlab ? 'on-slab-muted' : 'muted'} className="min-w-0 flex-shrink">
        {privacyCopy.notice[what]}
      </Text>
      <TextLink label={privacyCopy.link} accessibilityLabel={privacyCopy.linkLabel} tone={onSlab ? 'on-slab' : 'default'} onPress={() => router.push('/privacy' as Href)} testID={`privacy-link-${what}`} />
    </View>
  );
}
