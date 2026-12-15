import { useRouter, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { play } from '@/copy/play';
import { formatDate, formatWhen } from '@/lib/format';
import { Button, Icon, Text } from '@/ui';

import { enterHref, fee, matchHref, middayOf, roundName, venueToday } from '../shared/format';
import type { TournamentView } from '../shared/types';

const frame =
  'w-full flex-row items-center gap-3 border-t border-line bg-bg px-4 py-3 md:px-6 lg:w-[340px] lg:flex-col lg:items-stretch lg:gap-4 lg:border-l lg:border-t-0 lg:px-6 lg:py-8';

/**
 * NEW-006: the one thing to do here, always in reach: on phones a bar under the page, from 1024 px the
 * right-hand column. The way in (fee, places left, closing date, Enter), or the person's next match or entry.
 */
export function ActionBar({ t }: { t: TournamentView }) {
  const router = useRouter();
  const a = t.action;
  if (t.status === 'completed' || t.status === 'cancelled') return null;

  if (a.kind === 'enter') {
    return (
      <View testID="action-bar" role="region" accessibilityLabel={play.tournament.enter} className={frame}>
        <View className="min-w-0 flex-1 lg:flex-none">
          <Text variant="display-sm" testID="action-fee">
            {fee(a.feeFromPaise, a.feeUnit)}
          </Text>
          <Text variant="meta" tone="muted" testID="action-places">
            {`${play.tournament.actionPlaces(a.placesLeft, t.type === 'league' ? undefined : t.places.max)}, ${play.tournament.actionCloses(formatDate(a.closesAt))}`}
          </Text>
        </View>
        <Button
          testID="action-enter"
          label={a.offer === 'waitlist' ? play.tournament.joinWaitlist : play.tournament.enter}
          variant="primary"
          onPress={() => router.push(enterHref(t.id))}
        />
      </View>
    );
  }
  if (a.kind === 'not_open') {
    return (
      <View testID="action-bar" className={frame}>
        <Text variant="body">{play.tournament.entriesNotOpen(formatDate(a.opensAt))}</Text>
      </View>
    );
  }
  if (a.kind === 'your_next_match') {
    const now = middayOf(venueToday(t) ?? t.startsOn);
    return (
      <Pressable
        testID="action-bar"
        role="link"
        accessibilityLabel={`${play.tournament.yourNextMatch}: ${roundName(a.round)}, ${formatWhen(a.scheduledAt, now, { court: a.court })}, ${play.tournament.versus(a.opponentNames.join(' / '))}`}
        onPress={() => router.push(matchHref(a.matchId))}
        className={frame}
      >
        <View className="min-w-0 flex-1 lg:flex-none">
          <Text variant="overline" tone="muted">
            {play.tournament.yourNextMatch}
          </Text>
          <Text variant="display-sm" testID="action-match-when">
            {formatWhen(a.scheduledAt, now, { court: a.court })}
          </Text>
          <Text variant="meta" tone="muted" numberOfLines={1}>
            {`${roundName(a.round)}, ${play.tournament.versus(a.opponentNames.join(' / '))}`}
          </Text>
        </View>
        <View className="min-h-touch flex-row items-center justify-center gap-2 rounded-pill bg-text px-4">
          <Text variant="label-strong" tone="bg" className="hidden lg:flex">
            {play.tournament.openMatch}
          </Text>
          <Icon name="arrow" size={20} tone="bg" />
        </View>
      </Pressable>
    );
  }
  if (a.kind === 'your_entry') {
    return (
      <View testID="action-bar" className={frame}>
        <View className="min-w-0 flex-1 lg:flex-none">
          <Text variant="overline" tone="muted">
            {play.tournament.yourEntry}
          </Text>
          <Text variant="body-strong">{play.tournament.entryStatus[a.status] ?? a.status}</Text>
        </View>
        <Button label={play.tournament.seeEntry} variant="outline" onPress={() => router.push('/play/me' as Href)} />
      </View>
    );
  }
  return null;
}
