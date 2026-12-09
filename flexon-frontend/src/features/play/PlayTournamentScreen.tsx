import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { kit } from '@/copy/en';
import { play } from '@/copy/play';
import { formatDate, formatDateRange } from '@/lib/format';
import { Text, TournamentHeader, TournamentHeaderSkeleton, useHydrated, type TabItem } from '@/ui';

import { formatTime, tileStatus } from './shared/format';
import type { TournamentView } from './shared/types';
import { ErrorState, NotFound, Skeleton, Wrap } from './shared/ui';
import { ActionBar } from './tournament/ActionBar';
import { FollowControl } from './tournament/FollowSheet';
import { Overview } from './tournament/Overview';
import { Rules } from './tournament/Rules';
import { Schedule } from './tournament/Schedule';
import { useCategoryChoice } from './tournament/shared';
import { defaultTab, tabsFor, type TournamentTab } from './tournament/tabs';
import { BracketTab, Standings } from './tournament/Tables';

/** One line under the title: places and the closing date, "Entries closed", or the day of a live event. */
function stateLine(t: TournamentView): string {
  if (t.status === 'live' && t.day) return `${play.day.ofEvent(t.day.number, t.day.of)}. ${play.tournament.entriesClosed}`;
  if (t.status === 'completed') return play.status.completed;
  if (t.entryPhase === 'open') return `${play.places.left(t.places.left, t.places.max)}. Entries close ${formatDate(t.entriesCloseAt)} at ${formatTime(t.entriesCloseAt)}.`;
  if (t.entryPhase === 'not_open') return play.tournament.entriesNotOpen(formatDate(t.entriesOpenAt));
  return play.tournament.entriesClosed;
}

/** The status on the band: "Live · Day 3 of 4" while live, else the tile's status ("Entries open"). */
function headerStatus(t: TournamentView): { label: string; live: boolean } {
  if (t.status === 'live') return { label: t.day ? `${kit.status.live} · ${play.day.ofEvent(t.day.number, t.day.of)}` : kit.status.live, live: true };
  return { label: tileStatus(t).label, live: false };
}

function Loaded({ t, tabParam }: { t: TournamentView; tabParam: string | null }) {
  const router = useRouter();
  const tabs = tabsFor(t);
  const tab: TournamentTab = tabs.find((x) => x === tabParam) ?? defaultTab(t);
  const category = useCategoryChoice(t.id, t.categories);
  const items: TabItem<TournamentTab>[] = tabs.map((value) => ({
    value,
    label: value === 'overview' && t.status === 'completed' ? play.tournament.tabs.results : play.tournament.tabs[value],
  }));

  return (
    <View className="flex-1 lg:flex-row">
      <ScrollView testID="tournament-scroll" className="flex-1" contentContainerClassName="pb-10">
        <TournamentHeader
          testID="tournament-header"
          partIDs={{ title: 'tournament-name', meta: 'tournament-meta', cover: 'tournament-cover', video: 'tournament-video', tabs: 'tournament-tabs' }}
          title={t.name}
          status={headerStatus(t)}
          meta={`${formatDateRange(t.startsOn, t.endsOn)} · ${t.venue.name}`}
          back={{ label: play.tournament.crumb, onPress: () => router.navigate('/play/tournaments') }}
          cover={t.coverPhoto?.url ?? null}
          video={t.promoVideo?.url ?? null}
          tabs={{ items, value: tab, onChange: (next) => router.setParams({ tab: next }), accessibilityLabel: play.tournament.tabsLabel }}
        >
          <Text variant="label" tone="on-slab" testID="tournament-state">
            {stateLine(t)}
          </Text>
          <View className="mt-3 flex-row">
            <FollowControl t={t} onSlab />
          </View>
        </TournamentHeader>
        <Wrap>
          <View className="pt-5">
            {tab === 'overview' ? <Overview t={t} /> : null}
            {tab === 'schedule' ? <Schedule t={t} category={category.value} onCategory={category.choose} /> : null}
            {tab === 'standings' ? <Standings t={t} category={category.value} onCategory={category.choose} /> : null}
            {tab === 'bracket' ? <BracketTab t={t} category={category.value} onCategory={category.choose} /> : null}
            {tab === 'rules' ? <Rules t={t} /> : null}
          </View>
        </Wrap>
      </ScrollView>
      <ActionBar t={t} />
    </View>
  );
}

/** The tournament page (PLAY-010 to PLAY-015, NEW-006 to NEW-009). */
export function PlayTournamentScreen() {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ id?: string; tab?: string }>();
  const id = hydrated && typeof params.id === 'string' ? params.id : null;
  const q = useApiQuery('tournaments', 'get', { tournamentId: id ?? '' }, { enabled: id !== null });

  if (!id || q.isPending) {
    return (
      <View testID="tournament-loading" className="flex-1 bg-bg">
        <TournamentHeaderSkeleton action />
        <Wrap className="pt-6">
          <Skeleton rows={4} />
        </Wrap>
      </View>
    );
  }
  if (q.isError) {
    if (q.error.code === 'not_found' || q.error.code === 'validation') {
      return <NotFound testID="tournament-not-found" message={play.tournament.notFound} backLabel={play.tournament.toTournaments} backHref="/play/tournaments" />;
    }
    return (
      <Wrap className="py-8">
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </Wrap>
    );
  }
  return <Loaded t={q.data} tabParam={typeof params.tab === 'string' ? params.tab : null} />;
}
