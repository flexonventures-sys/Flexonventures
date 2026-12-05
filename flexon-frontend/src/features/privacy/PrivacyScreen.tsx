import { View } from 'react-native';

import { privacyCopy } from '@/copy/privacy';
import { Column, EcoShell } from '@/features/eco/EcoShell';
import { Icon, Text } from '@/ui';

/** SEC-12: what the web app collects, why, who sees it; retention and contact wait for Flexon (draft). */
export function PrivacyScreen() {
  return (
    <EcoShell title={privacyCopy.pageTitle} testID="privacy-screen">
      <Column className="pb-16 pt-8 md:pt-12">
        <View className="max-w-[720px]">
          <Text variant="title" heading={1}>
            {privacyCopy.title}
          </Text>
          <View testID="privacy-draft" className="mt-4 flex-row items-start gap-3 bg-surface px-4 py-3">
            <Icon name="info" size={20} tone="muted" />
            <Text variant="body" className="min-w-0 flex-1">
              {privacyCopy.draft}
            </Text>
          </View>
          {privacyCopy.sections.map((section) => (
            <View key={section.title} className="mt-8">
              <Text variant="section" heading={2} className="mb-2">
                {section.title}
              </Text>
              {section.lines.map((line) => (
                <View key={line} className="flex-row gap-2.5 border-b border-line-soft py-2.5">
                  <View aria-hidden className="mt-2 h-1.5 w-1.5 bg-text" />
                  <Text variant="body" className="min-w-0 flex-1">
                    {line}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </Column>
    </EcoShell>
  );
}
