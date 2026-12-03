/**
 * `/ref` (REF-001): the referee picks the court and enters its 4-digit PIN. The organiser login's Referee
 * switch links here (`/ref?court=3` picks the court). A referee only ever sees their own court's scorer.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { useSession } from '@/api/hooks';
import { refLoginCopy as copy } from '@/copy/ref';
import { Ball, Button, Screen, Text, TextLink, useHydrated } from '@/ui';

import { PinForm } from './PinForm';

export function RefLoginScreen() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ court?: string }>();
  const asked = hydrated && typeof params.court === 'string' ? Number(params.court) : NaN;
  const initialCourt = Number.isInteger(asked) && asked > 0 ? asked : null;
  const { session, logout } = useSession();
  const referee = session?.role === 'referee' && session.court !== null ? session.court : null;

  return (
    <Screen testID="ref-login">
      <View className="w-full max-w-[560px] gap-6 self-center pb-10 pt-8 lg:pt-16">
        <View className="gap-2">
          {/* The referee view has no top bar, so the FLEXON mark sits here (not an uppercase kicker). */}
          <View aria-hidden className="mb-2 flex-row items-center gap-2">
            <Ball size={22} />
            <Text variant="display-md" className="font-display-black tracking-[0.6px]">
              FLEXON
            </Text>
          </View>
          <Text variant="title" heading={1}>
            {copy.title}
          </Text>
          <Text variant="body" tone="muted">
            {copy.lead}
          </Text>
        </View>
        {!hydrated || session === undefined ? null : referee !== null ? (
          <View className="gap-4 border border-line bg-surface p-4" testID="ref-logged-in">
            <Text variant="body-strong">{copy.loggedIn(referee)}</Text>
            <View className="flex-row flex-wrap gap-3">
              <Button label={copy.open(referee)} variant="primary" onPress={() => router.push(`/ref/court/${referee}`)} testID="ref-open" />
              <Button
                label={copy.logOut}
                variant="outline"
                onPress={() => void logout.mutateAsync(undefined).catch(() => undefined)}
                loading={logout.isPending}
                testID="ref-logout"
              />
            </View>
          </View>
        ) : (
          <PinForm key={initialCourt ?? 'none'} initialCourt={initialCourt} onLoggedIn={(s) => s.court !== null && router.replace(`/ref/court/${s.court}`)} />
        )}
        <Text variant="body-sm" tone="muted">
          {copy.only}
        </Text>
        <View className="gap-3 border-t border-line pt-5">
          <TextLink label={copy.organiser} onPress={() => router.push('/organiser')} testID="ref-organiser-link" />
          <View className="flex-row flex-wrap items-center gap-2">
            <Text variant="body-sm" tone="muted">
              {copy.scores}
            </Text>
            <TextLink label={copy.scoresLink} onPress={() => router.push('/play')} testID="ref-play-link" />
          </View>
        </View>
      </View>
    </Screen>
  );
}
