import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { play } from '@/copy/play';
import { sportNames } from '@/copy/sports';
import type { SportKey } from '@/contract';
import { Chip, ChipRow, Empty, Seg, Text, useHydrated } from '@/ui';

import { LiveTournamentTile } from './shared/cards';
import { ErrorState, PageTitle, Skeleton, Wrap } from './shared/ui';

type Status = 'live' | 'upcoming' | 'past';
type Format = 'all' | 'singles' | 'doubles' | 'league';
const statuses: Status[] = ['live', 'upcoming', 'past'];
const formats: Format[] = ['all', 'singles', 'doubles', 'league'];

const pick = <T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T | null =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null;

function List({ status, format, sport }: { status: Status; format: Format; sport: SportKey | null }) {
  const q = useApiQuery('tournaments', 'list', {
    status: status === 'past' ? 'completed' : status,
    ...(format === 'all' ? {} : { type: format }),
    ...(sport ? { sport } : {}),
    limit: 50,
  });
  if (q.isPending) return <Skeleton rows={2} tall testID="tournaments-loading" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const items = q.data.items;
  if (items.length === 0) {
    return (
      <View testID="tournaments-empty">
        <Empty icon="cup" message={play.tournaments.empty(play.tournaments.emptyWords[status], format, sport ? sportNames[sport] : null)} />
      </View>
    );
  }
  return (
    <>
      <Text variant="meta" tone="muted" className="mb-2" testID="tournaments-count">
        {play.tournaments.count(q.data.total)}
      </Text>
      <View role="list" accessibilityLabel={play.tournaments.title} className="-mx-1.5 flex-row flex-wrap">
        {items.map((t) => (
          <View key={t.id} role="listitem" className="w-full p-1.5 md:w-1/2 xl:w-1/3">
            <LiveTournamentTile tournament={t} width="fill" />
          </View>
        ))}
      </View>
    </>
  );
}

/**
 * Tournaments (NEW-001, PLAY-006 to PLAY-009): the sport switcher (all sports, or one of the six, each with its
 * count of tournaments), practice mode coming soon, format chips and Live / Upcoming / Past. The filter lives in the URL.
 */
export function PlayTournamentsScreen() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ status?: string; format?: string; sport?: string }>();
  const sports = useApiQuery('tournaments', 'listSports');
  const counts = useApiQuery('tournaments', 'countBySport');
  const sportKey = (hydrated ? sports.data?.find((s) => s.key === params.sport)?.key : undefined) ?? null;
  const anyLive = useApiQuery('tournaments', 'list', { status: 'live', limit: 1, ...(sportKey ? { sport: sportKey } : {}) });

  const fromUrl = hydrated ? pick(params.status, statuses) : null;
  const status: Status = fromUrl ?? (anyLive.data && anyLive.data.total === 0 ? 'upcoming' : 'live');
  const format: Format = (hydrated ? pick(params.format, formats) : null) ?? 'all';
  const sport = sports.data?.find((s) => s.key === sportKey);
  const isSoon = sport !== undefined && !sport.isLive;
  const countOf = (key: SportKey) => counts.data?.find((c) => c.sport === key)?.tournamentCount;

  return (
    <ScrollView testID="tournaments-screen" className="flex-1 bg-bg" contentContainerClassName="pb-12">
      <Wrap>
        <PageTitle title={play.tournaments.title} sub={play.tournaments.sub} />

        <ChipRow accessibilityLabel={play.tournaments.sport} testID="sport-switcher">
          <Chip testID="sport-all" label={play.tournaments.allSports} selected={sportKey === null} onPress={() => router.setParams({ sport: undefined })} />
          {(sports.data ?? []).map((s) => {
            const n = countOf(s.key);
            const note = s.isLive ? (n === undefined ? undefined : String(n)) : play.tournaments.comingSoon;
            return (
              <Chip
                key={s.key}
                testID={`sport-${s.key}`}
                label={s.name}
                selected={s.key === sportKey}
                note={note}
                accessibilityLabel={s.isLive ? (n === undefined ? s.name : `${s.name}, ${play.tournaments.count(n)}`) : `${s.name}, ${play.tournaments.comingSoon}`}
                onPress={() => router.setParams({ sport: s.key })}
              />
            );
          })}
        </ChipRow>
        <View className="mt-2 flex-row">
          <Chip testID="practice-mode" label={play.tournaments.practice} note={play.tournaments.comingSoon} disabled accessibilityLabel={`${play.tournaments.practice}, ${play.tournaments.comingSoon}`} />
        </View>

        {isSoon ? (
          <View className="mt-8" testID="sport-coming-soon">
            <Empty icon="time" message={play.tournaments.sportSoon(sport.name)} />
          </View>
        ) : (
          <>
            <View className="mt-6 gap-3 md:flex-row md:items-center md:justify-between">
              <View role="group" accessibilityLabel={play.tournaments.format} className="flex-row flex-wrap gap-2" testID="format-chips">
                {formats.map((f) => (
                  <Chip
                    key={f}
                    testID={`format-${f}`}
                    label={play.tournaments.formats[f]}
                    selected={f === format}
                    onPress={() => router.setParams({ format: f === 'all' ? undefined : f })}
                  />
                ))}
              </View>
              <View className="md:w-[360px]">
                <Seg
                  testID="status-seg"
                  accessibilityLabel={play.tournaments.show}
                  options={statuses.map((s) => ({ value: s, label: play.tournaments.statuses[s] }))}
                  value={status}
                  onChange={(s) => router.setParams({ status: s })}
                />
              </View>
            </View>
            <View className="mt-5">{hydrated ? <List status={status} format={format} sport={sportKey} /> : <Skeleton rows={2} tall />}</View>
          </>
        )}
      </Wrap>
    </ScrollView>
  );
}
