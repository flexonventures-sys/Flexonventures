import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image, ScrollView, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { play } from '@/copy/play';
import { formatDate, formatDateRange } from '@/lib/format';
import { CourtTopDown, LoopVideo, Tabs, Tag, Text, useHydrated, webStyle, type TabItem } from '@/ui';

import { formatTime, tileStatus } from './shared/format';
import type { TournamentView } from './shared/types';
import { Crumb, ErrorState, NotFound, Skeleton, Wrap } from './shared/ui';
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

function Header({ t }: { t: TournamentView }) {
  const router = useRouter();
  const status = tileStatus(t);
  const [day, month] = formatDate(t.startsOn).split(' ');
  return (
    <View testID="tournament-header">
      <View className={t.promoVideo ? 'relative h-[200px] overflow-hidden bg-court-deep md:h-[300px] lg:h-[360px]' : 'relative h-[132px] overflow-hidden bg-court-deep md:h-[168px]'}>
        {t.coverPhoto ? (
          <Image testID="tournament-cover" source={{ uri: t.coverPhoto.url }} resizeMode="cover" className="absolute inset-0 h-full w-full" accessibilityIgnoresInvertColors />
        ) : null}
        {t.promoVideo ? <LoopVideo testID="tournament-video" src={t.promoVideo.url} poster={t.coverPhoto?.url} label={`${t.name} promo video`} /> : null}
        {t.coverPhoto || t.promoVideo ? (
          // Keeps the date stamp readable over any photo.
          <View aria-hidden pointerEvents="none" className="absolute inset-0" style={webStyle({ backgroundImage: 'linear-gradient(to bottom, transparent 35%, rgb(var(--color-slab) / 0.72))' })} />
        ) : (
          <CourtTopDown crop={t.status === 'live' ? 'close' : 'full'} />
        )}
        <View className="absolute left-4 top-3 z-10 md:left-6 lg:left-8">
          <Tag label={status.label} tone={status.tone} raised />
        </View>
        <View aria-hidden className="absolute bottom-2 right-4 z-10 items-end md:right-6 lg:right-8">
          {t.status === 'live' && t.day ? (
            <>
              <Text variant="display-2xs" tone="paper" className="uppercase tracking-[1.2px]">
                {play.day.stamp}
              </Text>
              <Text variant="stamp" tone="paper" className="leading-[38px]">
                {t.day.number}
              </Text>
            </>
          ) : (
            <>
              <Text variant="stamp" tone="paper" className="leading-[38px]">
                {day}
              </Text>
              <Text variant="display-2xs" tone="paper" className="uppercase tracking-[1.2px]">
                {month}
              </Text>
            </>
          )}
        </View>
      </View>
      <Wrap className="pt-2">
        <Crumb label={play.tournament.crumb} onPress={() => router.navigate('/play/tournaments')} />
        <Text variant="title" heading={1} testID="tournament-name">
          {t.name}
        </Text>
        <Text variant="body" tone="muted" className="mt-1" testID="tournament-meta">
          {`${formatDateRange(t.startsOn, t.endsOn)}, ${t.venue.name}`}
        </Text>
        <Text variant="label" className="mt-2" testID="tournament-state">
          {stateLine(t)}
        </Text>
        <View className="mt-3 flex-row">
          <FollowControl t={t} />
        </View>
      </Wrap>
    </View>
  );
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
        <Header t={t} />
        <Wrap className="mt-5">
          <View className="-mx-4 md:mx-0">
            <Tabs testID="tournament-tabs" accessibilityLabel={play.tournament.tabsLabel} items={items} value={tab} onChange={(next) => router.setParams({ tab: next })} />
          </View>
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
        <View className="h-[132px] bg-court-deep md:h-[168px]" />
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
