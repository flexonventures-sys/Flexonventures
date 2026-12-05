import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useApiMutation, useApiQuery, useSession } from '@/api/hooks';
import { play } from '@/copy/play';
import { formatDate, formatTime } from '@/lib/format';
import { Button, Empty, Icon, Text, cx } from '@/ui';

import { alertHref, alertText } from './alerts/alertText';
import type { AlertItem } from './shared/types';
import { ErrorState, PageTitle, Skeleton, Wrap } from './shared/ui';

function AlertRow({ alert, isNew }: { alert: AlertItem; isNew: boolean }) {
  const router = useRouter();
  const href = alertHref(alert);
  const where = [alert.tournamentName, alert.categoryName].filter(Boolean).join(', ');
  const text = alertText(alert);
  const when = `${formatDate(alert.createdAt)}, ${formatTime(alert.createdAt)}`;
  return (
    <Pressable
      role={href ? 'link' : undefined}
      disabled={!href}
      testID={`alert-${alert.id}`}
      accessibilityLabel={`${isNew ? `${play.alerts.unread}. ` : ''}${where ? `${where}. ` : ''}${text}. ${when}`}
      onPress={href ? () => router.push(href) : undefined}
      className={cx('min-h-[72px] flex-row items-start gap-3 border-b border-line py-3 pl-3 pr-2', isNew && 'bg-play-tint')}
    >
      {/* One unread marker in court blue (red means Live); "New" is in the row's spoken label. */}
      <View testID={isNew ? 'alert-new' : undefined} className={cx('mt-2 h-2.5 w-2.5 rounded-full', isNew ? 'bg-court' : 'bg-transparent')} />
      <View className="min-w-0 flex-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="meta" tone="muted" numberOfLines={1} className="min-w-0 flex-shrink">
            {where}
          </Text>
        </View>
        <Text variant="body-strong" className="mt-1">
          {text}
        </Text>
        <Text variant="meta" tone="muted" className="mt-0.5">
          {when}
        </Text>
      </View>
      {href ? <Icon name="chev" size={18} tone="muted" /> : null}
    </Pressable>
  );
}

function PlayerAlerts() {
  const q = useApiQuery('alerts', 'list', { audience: 'player', limit: 50 });
  const markRead = useApiMutation('alerts', 'markRead');
  const mark = markRead.mutate;
  // What was unread when it arrived stays marked "New" for this visit, while the bell clears at once.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  // Leaving the view ends the visit: coming back, what was read shows as read.
  useFocusEffect(useCallback(() => () => setFresh(new Set()), []));
  const items = q.data?.items ?? [];
  const arrived = items.filter((a) => !a.isRead && !fresh.has(a.id)).map((a) => a.id as string);
  if (arrived.length > 0) setFresh(new Set([...fresh, ...arrived]));
  const toMark = items
    .filter((a) => !a.isRead && fresh.has(a.id))
    .map((a) => a.id)
    .join(',');

  useEffect(() => {
    if (toMark) mark({ alertIds: toMark.split(',') as never });
  }, [toMark, mark]);

  if (q.isPending) return <Skeleton rows={4} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.items.length === 0) {
    return (
      <View testID="alerts-empty">
        <Empty icon="bell" message={play.alerts.emptyPlayer} />
      </View>
    );
  }
  return (
    <View role="list" accessibilityLabel={play.alerts.title} testID="alerts-list" className="border-t border-line">
      {q.data.items.map((a) => (
        <View key={a.id} role="listitem">
          <AlertRow alert={a} isNew={fresh.has(a.id)} />
        </View>
      ))}
    </View>
  );
}

/** PLAY-025: the player's alerts, newest first; opening the view marks them read; each one links where it is about. */
export function PlayAlertsScreen() {
  const router = useRouter();
  const { session } = useSession();
  return (
    <ScrollView testID="alerts-screen" className="flex-1 bg-bg" contentContainerClassName="pb-12">
      <Wrap className="max-w-[760px]">
        <PageTitle title={play.alerts.title} sub={session?.role === 'player' ? play.alerts.sub : undefined} />
        {session === undefined ? (
          <Skeleton rows={3} />
        ) : session?.role === 'player' ? (
          <PlayerAlerts />
        ) : (
          <View testID="alerts-visitor">
            <Empty icon="bell" message={session ? play.alerts.notPlayer : play.alerts.emptyVisitor} />
            <View className="mt-4 flex-row flex-wrap gap-2">
              {session ? null : <Button label={play.alerts.logIn} variant="primary" onPress={() => router.push('/play/login')} />}
              <Button label={play.alerts.browse} variant="outline" onPress={() => router.push('/play/tournaments')} />
            </View>
          </View>
        )}
      </Wrap>
    </ScrollView>
  );
}
