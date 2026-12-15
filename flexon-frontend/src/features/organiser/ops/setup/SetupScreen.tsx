/**
 * ORG-049: the Setup menu: Courts and referees, Live streams, Login codes, Payments, the FLEXON home's
 * businesses (ORG-HOME, D-31), its sliding text (ORG-TICKER, D-35), Live on PLAY (YouTube live videos on the PLAY
 * home) and the enquiries inbox, the theme switch, and Log out.
 */
import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useApiQuery, useSession } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { useTheme, type ThemePreference } from '@/theme';
import { Badge, Button, Row, Screen, Seg, Text, type IconName } from '@/ui';

const ITEMS: { key: string; title: string; meta: string; icon: IconName; href: Href }[] = [
  { key: 'courts', title: orgOps.setup.courts, meta: orgOps.setup.courtsMeta, icon: 'whistle', href: '/organiser/setup/courts' },
  { key: 'streams', title: orgOps.setup.streams, meta: orgOps.setup.streamsMeta, icon: 'play', href: '/organiser/setup/streams' },
  { key: 'logins', title: orgOps.setup.logins, meta: orgOps.setup.loginsMeta, icon: 'lock', href: '/organiser/setup/logins' },
  { key: 'payments', title: orgOps.setup.payments, meta: orgOps.setup.paymentsMeta, icon: 'money', href: '/organiser/setup/payments' },
  { key: 'home', title: orgOps.setup.home, meta: orgOps.setup.homeMeta, icon: 'home', href: '/organiser/setup/home' as Href },
  { key: 'ticker', title: orgOps.setup.ticker, meta: orgOps.setup.tickerMeta, icon: 'list', href: '/organiser/setup/ticker' as Href },
  { key: 'live', title: orgOps.setup.live, meta: orgOps.setup.liveMeta, icon: 'play', href: '/organiser/setup/live' as Href },
  { key: 'enquiries', title: orgOps.setup.enquiries, meta: orgOps.setup.enquiriesMeta, icon: 'info', href: '/organiser/setup/enquiries' as Href },
];

export function SetupScreen() {
  const router = useRouter();
  const { logout } = useSession();
  const { preference, setPreference } = useTheme();
  // Enquiries not read yet: the row's badge, until "Mark all as read" in the inbox.
  const enquiries = useApiQuery('enquiries', 'list', { isNew: true, limit: 1 });
  const fresh = enquiries.data?.total ?? 0;
  const out = async () => {
    await logout.mutateAsync().catch(() => undefined);
    router.replace('/organiser');
  };
  return (
    <Screen testID="setup-screen" className="pb-16 pt-6 lg:pt-8">
      <Text variant="title" heading={1}>
        {orgOps.setup.title}
      </Text>
      <View className="mt-4 gap-10 lg:flex-row">
        <View role="list" className="border-t border-line lg:flex-1">
          {ITEMS.map((item) => (
            <View key={item.key} role="listitem">
            <Row
              title={item.title}
              meta={item.key === 'enquiries' && fresh > 0 ? `${item.meta}. ${orgOps.setup.enquiriesNew(fresh)}` : item.meta}
              icon={item.icon}
              attention={item.key === 'enquiries' && fresh > 0}
              trailing={item.key === 'enquiries' && fresh > 0 ? <Badge count={fresh} size="md" accessibilityLabel={orgOps.setup.enquiriesNew(fresh)} /> : undefined}
              onPress={() => router.navigate(item.href)}
              testID={`setup-${item.key}`}
            />
            </View>
          ))}
        </View>
        <View className="gap-6 lg:w-[340px]">
          <View className="gap-2">
            <Text variant="label-strong">{orgOps.setup.theme}</Text>
            <Seg<ThemePreference>
              options={(['light', 'dark', 'system'] as const).map((p) => ({ value: p, label: orgOps.setup.themeOptions[p] }))}
              value={preference}
              onChange={setPreference}
              accessibilityLabel={orgOps.setup.theme}
              testID="setup-theme"
            />
          </View>
          <Button label={orgOps.setup.logout} variant="outline" icon="arrow" loading={logout.isPending} onPress={() => void out()} testID="setup-logout" />
        </View>
      </View>
    </Screen>
  );
}
