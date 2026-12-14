/** Entry confirmed (PLAY-032): the ticket with entry number, category, dates, player and amount. */
import { useRouter } from 'expo-router';
import { Platform, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { entryCopy, entryStatusCopy, meCopy } from '@/copy/play-match';
import type { CategoryView, EntryView, Payment, TournamentView } from '@/contract';
import { formatDateRange } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { Ball, Button, Screen, Tag, Text } from '@/ui';

import { ShareButton } from '../match/ShareButton';

export function Ticket({ tournament: t, entry: made, payment, playerCategory = null }: { tournament: TournamentView; entry: EntryView; payment: Payment | null; playerCategory?: CategoryView | null }) {
  const router = useRouter();
  const fresh = useApiQuery('entries', 'get', { entryId: made.id });
  const entry = fresh.data ?? made;
  const isTeam = entry.teamId !== null;
  const waitlist = entry.status === 'waitlist';
  const title = waitlist ? entryCopy.waitlistTitle : entry.status === 'confirmed' ? entryCopy.confirmedTitle : entryCopy.submittedTitle;
  const statusText = waitlist ? entryCopy.waitlistPosition(entry.waitlistPosition ?? 1) : entryStatusCopy[entry.status];
  const statusLine = isTeam ? entryCopy.ownerNext : entry.status in entryCopy.statusLine ? entryCopy.statusLine[entry.status as keyof typeof entryCopy.statusLine] : null;
  const url = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/play/t/${t.id}` : `/play/t/${t.id}`;

  return (
    <Screen testID="entry-ticket" className="pb-16 pt-6">
      <View className="w-full max-w-[560px] self-center lg:self-start">
        <Text variant="title" heading={1}>
          {title}
        </Text>
        <View className="mt-5 bg-court px-5 pb-5 pt-4" testID="ticket">
          <View className="flex-row items-start justify-between gap-3">
            <Text variant="label-strong" tone="on-court" className="flex-1">
              {t.name}
            </Text>
            <Ball size={28} />
          </View>
          <Text variant="meta-strong" tone="on-court-muted" className="mt-4">
            {entryCopy.entryNumber}
          </Text>
          <Text variant="display-xl" tone="on-court" testID="ticket-number">
            {`#${entry.number}`}
          </Text>
          <View className="mt-4 gap-1 border-t border-dashed border-court-line pt-3">
            <Text variant="body-strong" tone="on-court" testID="ticket-category">
              {entry.categoryName}
            </Text>
            <Text variant="body-sm" tone="on-court" testID="ticket-dates">
              {formatDateRange(t.startsOn, t.endsOn)}
            </Text>
            <Text variant="body-sm" tone="on-court" testID="ticket-player">
              {entry.teamName ?? entry.players.map((p) => p.name).join(' and ')}
            </Text>
            <Text variant="body-strong" tone="on-court" testID="ticket-paid">
              {payment ? entryCopy.paidBy(formatInr(payment.amountPaise), meCopy.methods[payment.method]) : entryCopy.noFee}
            </Text>
          </View>
        </View>

        <View className="mt-4 flex-row flex-wrap items-center gap-2">
          <Text variant="label-strong">{entryCopy.status}</Text>
          <Tag label={statusText} tone={entry.status === 'confirmed' ? 'ok' : 'open'} testID="ticket-status" />
        </View>
        {statusLine ? (
          <Text variant="body" tone="muted" className="mt-2" testID="ticket-status-line">
            {statusLine}
          </Text>
        ) : null}
        {isTeam && playerCategory ? (
          <Text variant="body-strong" className="mt-3" testID="ticket-also-player">
            {entryCopy.alsoPlayer(playerCategory.name, formatInr(playerCategory.feePaise))}
          </Text>
        ) : null}

        <View className="mt-6 flex-row flex-wrap gap-2.5">
          {isTeam && playerCategory ? (
            <Button label={entryCopy.registerAsPlayer} variant="primary" onPress={() => router.push(`/play/enter/${encodeURIComponent(t.id)}?category=${encodeURIComponent(playerCategory.id)}`)} testID="ticket-register-player" />
          ) : null}
          {isTeam ? <Button label={entryCopy.openOwner} variant={playerCategory ? 'outline' : 'primary'} onPress={() => router.push('/owner')} testID="ticket-owner" /> : null}
          <Button label={entryCopy.myEntries} variant={isTeam ? 'outline' : 'primary'} onPress={() => router.push('/play/me')} testID="ticket-my-entries" />
          {payment ? (
            <>
              <Button label={entryCopy.receipt} variant="secondary" onPress={() => router.push(`/play/me?receipt=${payment.id}`)} testID="ticket-receipt" />
              <Button label={entryCopy.invoice} variant="secondary" onPress={() => router.push(`/play/me?invoice=${payment.id}`)} testID="ticket-invoice" />
            </>
          ) : null}
          <ShareButton
            testID="ticket-share"
            payload={() => ({
              title: entryCopy.shareInTitle(t.name),
              text: entryCopy.shareInText(t.name, entry.categoryName),
              url,
              fileName: `flexon-${t.id}-in.png`,
              card: { kicker: t.name, lines: ['I’m in'], highlight: entry.categoryName, footer: `${formatDateRange(t.startsOn, t.endsOn)}. FLEXON PLAY` },
            })}
          />
        </View>
      </View>
    </Screen>
  );
}
