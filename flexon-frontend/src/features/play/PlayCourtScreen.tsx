import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useApiQuery, useFollows } from '@/api/hooks';
import { play } from '@/copy/play';
import { Button, Empty, SectionHead, Text, Toast, ToastLayer, useHydrated } from '@/ui';

import { useNotificationPermission } from './notifications';
import { LiveMatchRow } from './shared/cards';
import { matchHref } from './shared/format';
import { ErrorState, NotFound, PageTitle, Skeleton, Wrap } from './shared/ui';

/**
 * What is on a court with nothing live: the next match with a Follow control and, beside it from 1024 px (under it
 * on phones), the rest of the court's schedule, so a desktop is two panes and never one stretched row (NEW-004).
 */
function NextOnCourt({ court }: { court: number }) {
  const next = useApiQuery('matches', 'list', { court, status: 'scheduled', limit: 6 });
  const { isFollowingMatch, follow, unfollow } = useFollows();
  const permission = useNotificationPermission();
  const [busy, setBusy] = useState(false);
  if (next.isPending) return <Skeleton rows={1} />;
  if (next.isError) return <ErrorState error={next.error} onRetry={() => void next.refetch()} />;
  const [m, ...later] = next.data.items;
  if (!m) return <Empty icon="time" message={play.court.nothing} />;
  const following = isFollowingMatch(m.id);
  return (
    <View className="gap-8 lg:flex-row lg:items-start lg:gap-10">
      <View testID="court-next" className="w-full max-w-[720px] lg:flex-1">
        <SectionHead title={play.court.next} />
        <View className="border border-line px-4 pb-4 md:px-5">
          <LiveMatchRow match={m} testID={`court-next-${m.id}`} />
          <View className="mt-4 flex-row">
            <Button
              testID="court-follow"
              label={following ? play.tournament.following : play.court.follow}
              icon={following ? 'tick' : 'bell'}
              variant="secondary"
              selected={following}
              loading={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  if (following) await unfollow({ type: 'match', matchId: m.id });
                  else permission.afterFollow((await follow({ type: 'match', matchId: m.id })).isFirstFollow);
                } finally {
                  setBusy(false);
                }
              }}
            />
          </View>
        </View>
      </View>
      <View testID="court-later" className="w-full max-w-[720px] lg:w-[400px] lg:max-w-none">
        <SectionHead title={play.court.later(court)} />
        {later.length > 0 ? (
          <View role="list" accessibilityLabel={play.court.later(court)}>
            {later.map((x) => (
              <View key={x.id} role="listitem">
                <LiveMatchRow match={x} testID={`court-later-${x.id}`} />
              </View>
            ))}
          </View>
        ) : (
          <Text variant="body" tone="muted" testID="court-later-none">
            {play.court.nothingLater}
          </Text>
        )}
      </View>
      {permission.notice ? (
        <ToastLayer>
          <Toast message={permission.notice} onDismiss={permission.dismiss} />
        </ToastLayer>
      ) : null}
    </View>
  );
}

function Court({ court }: { court: number }) {
  const router = useRouter();
  const live = useApiQuery('matches', 'list', { court, status: 'live', limit: 1 });
  const liveId = live.data?.items[0]?.id;
  useEffect(() => {
    if (liveId) router.replace(matchHref(liveId));
  }, [liveId, router]);
  return (
    <ScrollView testID="court-screen" className="flex-1 bg-bg" contentContainerClassName="pb-12">
      <Wrap>
        <PageTitle title={play.court.title(court)} />
        {live.isPending || liveId ? (
          <View role="status" accessibilityLabel={play.court.opening}>
            <Skeleton rows={1} />
          </View>
        ) : live.isError ? (
          <ErrorState error={live.error} onRetry={() => void live.refetch()} />
        ) : (
          <NextOnCourt court={court} />
        )}
      </Wrap>
    </ScrollView>
  );
}

/** NEW-004: the court's QR code opens this; it goes to the match on the court, or shows the next one. */
export function PlayCourtScreen() {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ n?: string }>();
  const courts = useApiQuery('matches', 'listCourts');
  const n = hydrated && typeof params.n === 'string' && /^\d{1,2}$/.test(params.n) ? Number(params.n) : null;
  if (!hydrated || courts.isPending) {
    return (
      <Wrap className="pt-8">
        <Skeleton rows={2} />
      </Wrap>
    );
  }
  if (courts.isError) {
    return (
      <Wrap className="pt-8">
        <ErrorState error={courts.error} onRetry={() => void courts.refetch()} />
      </Wrap>
    );
  }
  if (n === null || !courts.data.some((c) => c.number === n)) {
    return <NotFound testID="court-not-found" message={play.court.notFound} backLabel={play.home.allMatches} backHref="/play/matches" />;
  }
  return <Court court={n} />;
}
