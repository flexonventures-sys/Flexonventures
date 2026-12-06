/**
 * ORG-011, ORG-072: /organiser/tournaments. Live, Upcoming and Past; each tile with its cover or court art and the
 * next of the six steps; New; Duplicate on past tournaments.
 */
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { View, ScrollView } from 'react-native';

import { useApiQuery, type OutputOf } from '@/api/hooks';
import { oc } from '@/copy/organiser-create';
import { formatDate, formatDateRange } from '@/lib/format';
import {
  Button,
  Empty,
  Seg,
  Text,
  TournamentTile,
  useHydrated,
  type TournamentTileProps,
} from '@/ui';

import { Failed, Loading, Note, Page } from './parts';

type TournamentView = OutputOf<'tournaments', 'list'>['items'][number];
type Bucket = 'live' | 'upcoming' | 'past';

const bucketOf = (t: TournamentView): Bucket =>
  t.status === 'live' ? 'live' : t.status === 'upcoming' ? 'upcoming' : 'past';

/** "Next: step 3 of 6, Close entries", "All steps done" or "Cancelled". */
export function nextStepLine(t: Pick<TournamentView, 'status' | 'progress'>): string {
  if (t.status === 'cancelled') return oc.list.cancelled;
  const next = t.progress.next;
  if (!next) return oc.list.allDone;
  return oc.list.nextStep(t.progress.done + 1, oc.overview.stepLabels[next]);
}

function statusOf(t: TournamentView): TournamentTileProps['status'] {
  const s = oc.list.status;
  if (t.status === 'live') return { label: s.live, tone: 'live' };
  if (t.status === 'completed') return { label: s.completed, tone: 'white' };
  if (t.status === 'cancelled') return { label: s.cancelled, tone: 'white' };
  if (t.entryPhase === 'open') return { label: s.open, tone: 'open' };
  return { label: t.entryPhase === 'closed' ? s.closed : s.upcoming, tone: 'white' };
}

export function TournamentsScreen() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ show?: string; removed?: string; saved?: string }>();
  const raw = hydrated && typeof params.show === 'string' ? params.show : null;
  const q = useApiQuery('tournaments', 'list', { limit: 100 });
  const all = q.data?.items ?? [];
  const fallback: Bucket = all.some((t) => bucketOf(t) === 'live') ? 'live' : 'upcoming';
  const bucket: Bucket = raw === 'live' || raw === 'upcoming' || raw === 'past' ? raw : fallback;
  const shown = all.filter((t) => bucketOf(t) === bucket);

  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="pb-24 lg:pb-12">
      <Page>
        <View className="mb-5 mt-6 flex-row flex-wrap items-end justify-between gap-3 md:mt-9">
          <View className="min-w-0 flex-shrink">
            <Text variant="title" heading={1}>
              {oc.list.title}
            </Text>
            <Text variant="body" tone="muted" className="mt-1">
              {oc.list.sub}
            </Text>
            {hydrated && params.removed === '1' ? <Note testID="tournament-removed" tone="ok" text={oc.remove.done} /> : null}
          </View>
          <Button
            testID="tournaments-new"
            label={oc.list.new}
            accessibilityLabel={oc.list.newLabel}
            icon="plus"
            onPress={() => router.push('/organiser/new')}
          />
        </View>
        <View className="mb-5 md:max-w-[420px]">
          <Seg
            testID="tournaments-filter"
            accessibilityLabel={oc.list.filter}
            value={bucket}
            onChange={(show) => router.setParams({ show })}
            options={(['live', 'upcoming', 'past'] as const).map((value) => ({
              value,
              label: oc.list.seg[value],
            }))}
          />
        </View>
        {q.isPending ? <Loading rows={3} testID="tournaments-loading" /> : null}
        {q.isError ? (
          <Failed error={q.error} onRetry={() => void q.refetch()} testID="tournaments-error" />
        ) : null}
        {q.isSuccess && shown.length === 0 ? (
          <View testID="tournaments-empty">
            <Empty
              icon="cal"
              message={oc.list.empty}
              actionLabel={oc.list.newLabel}
              onAction={() => router.push('/organiser/new')}
            />
          </View>
        ) : null}
        <View role="list" testID={`tournaments-${bucket}`} className="flex-row flex-wrap gap-4">
          {shown.map((t) => {
            const [day, month] = formatDate(t.startsOn).split(' ');
            const past = bucket === 'past';
            return (
              <View key={t.id} role="listitem" className="w-full md:w-[48%] xl:w-[31.8%]">
                <TournamentTile
                  testID={`tile-${t.id}`}
                  width="fill"
                  name={t.name}
                  meta={`${formatDateRange(t.startsOn, t.endsOn)}, ${t.venue.name}`}
                  status={statusOf(t)}
                  stamp={
                    t.status === 'live' && t.day
                      ? { dayOfEvent: String(t.day.number) }
                      : { day: day ?? '', month: month ?? '' }
                  }
                  art={t.status === 'live' ? 'perspective' : t.type === 'league' ? 'close' : 'full'}
                  cover={t.coverPhoto?.url}
                  places={t.status === 'cancelled' ? undefined : t.progress.done / 6}
                  placesLabel={nextStepLine(t)}
                  cta={
                    past
                      ? {
                          label: oc.list.duplicate,
                          onPress: () => router.push(`/organiser/new?from=${t.id}` as Href),
                        }
                      : undefined
                  }
                  onPress={() => router.push(`/organiser/t/${t.id}` as Href)}
                />
              </View>
            );
          })}
        </View>
      </Page>
    </ScrollView>
  );
}
