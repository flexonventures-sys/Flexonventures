/**
 * ORG-022: /organiser/t/[id]. The header (cover or court art, date stamp, name, dates and venue) and the tabs
 * Overview, Registration, Players or Teams, Draw and Schedule. The tab is in the URL (`?tab=`), so a reload keeps it.
 * Players, Teams, Draw and Schedule come from `src/features/organiser/run`.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image, ScrollView, View } from 'react-native';

import { useApiQuery, type OutputOf } from '@/api/hooks';
import { oc } from '@/copy/organiser-create';
import DrawTab from '@/features/organiser/run/DrawTab';
import PlayersTab from '@/features/organiser/run/PlayersTab';
import ScheduleTab from '@/features/organiser/run/ScheduleTab';
import TeamsTab from '@/features/organiser/run/TeamsTab';
import { formatDate, formatDateRange } from '@/lib/format';
import { Button, CourtTopDown, Tabs, Tag, Text, useHydrated, type TabItem } from '@/ui';

import { Overview } from './Overview';
import { Crumb, Failed, Loading, Page } from './parts';
import { RegistrationTab } from './RegistrationTab';

type TournamentView = OutputOf<'tournaments', 'get'>;
type Tab = 'overview' | 'registration' | 'players' | 'teams' | 'draw' | 'schedule';

export const tabsOf = (type: TournamentView['type']): Tab[] => [
  'overview',
  'registration',
  type === 'league' ? 'teams' : 'players',
  'draw',
  'schedule',
];

function Header({ t }: { t: TournamentView }) {
  const [day, month] = formatDate(t.startsOn).split(' ');
  const status =
    t.status === 'live'
      ? { label: oc.view.status.live, tone: 'live' as const }
      : { label: oc.view.status[t.status], tone: 'white' as const };
  return (
    <View testID="org-tournament-header">
      <View className="relative h-[132px] overflow-hidden bg-court-deep md:h-[168px] xl:h-[200px]">
        {t.coverPhoto ? (
          <Image
            testID="org-tournament-cover"
            source={{ uri: t.coverPhoto.url }}
            accessibilityLabel={oc.photos.coverAlt}
            className="absolute inset-0 h-full w-full"
            resizeMode="cover"
          />
        ) : (
          <CourtTopDown crop={t.status === 'live' ? 'close' : 'full'} />
        )}
        <View className="absolute left-4 top-3 z-10 md:left-6 lg:left-8">
          <Tag label={status.label} tone={status.tone} raised />
        </View>
        <View
          aria-hidden
          className="absolute bottom-2 right-4 z-10 items-end md:right-6 lg:right-8"
        >
          <Text variant="stamp" tone="paper" className="leading-[38px]">
            {day}
          </Text>
          <Text variant="display-2xs" tone="paper" className="uppercase tracking-[1.2px]">
            {month}
          </Text>
        </View>
      </View>
      <Page className="pt-2">
        <Crumb label={oc.view.crumb} href="/organiser/tournaments" />
        <Text variant="title" heading={1} testID="org-tournament-name">
          {t.name}
        </Text>
        <Text variant="body" tone="muted" className="mt-1" testID="org-tournament-meta">
          {`${formatDateRange(t.startsOn, t.endsOn)}, ${t.venue.name}`}
        </Text>
      </Page>
    </View>
  );
}

function Loaded({
  t,
  tabParam,
  published,
}: {
  t: TournamentView;
  tabParam: string | null;
  published: boolean;
}) {
  const router = useRouter();
  const tabs = tabsOf(t.type);
  const tab: Tab = tabs.find((x) => x === tabParam) ?? 'overview';
  const items: TabItem<Tab>[] = tabs.map((value) => ({ value, label: oc.view.tabs[value] }));
  return (
    <ScrollView
      testID="org-tournament"
      className="flex-1 bg-bg"
      contentContainerClassName="pb-24 lg:pb-12"
    >
      <Header t={t} />
      <Page className="mt-4">
        {/* Tabs scrolls sideways itself below md, with a fade while there is more: no outer scroller hiding it. */}
        <View className="-mx-4 md:mx-0">
          <Tabs
            testID="org-tournament-tabs"
            accessibilityLabel={oc.view.tabsLabel}
            items={items}
            value={tab}
            onChange={(next) => router.setParams({ tab: next })}
          />
        </View>
        <View className="pt-2">
          {tab === 'overview' ? (
            <Overview
              t={t}
              published={published}
              onHidePublished={() => router.setParams({ published: undefined })}
              onTab={(next) => router.setParams({ tab: next })}
            />
          ) : null}
          {tab === 'registration' ? (
            <View className="pt-4">
              <RegistrationTab t={t} />
            </View>
          ) : null}
          {tab === 'players' ? <PlayersTab tournamentId={t.id} /> : null}
          {tab === 'teams' ? <TeamsTab tournamentId={t.id} /> : null}
          {tab === 'draw' ? <DrawTab tournamentId={t.id} /> : null}
          {tab === 'schedule' ? <ScheduleTab tournamentId={t.id} /> : null}
        </View>
      </Page>
    </ScrollView>
  );
}

export function TournamentScreen() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ id?: string; tab?: string; published?: string }>();
  const id = hydrated && typeof params.id === 'string' ? params.id : null;
  const q = useApiQuery('tournaments', 'get', { tournamentId: id ?? '' }, { enabled: id !== null });

  if (!id || q.isPending) {
    return (
      <View testID="org-tournament-loading" className="flex-1 bg-bg">
        <View className="h-[132px] bg-court-deep md:h-[168px] xl:h-[200px]" />
        <Page className="pt-6">
          <Loading rows={4} />
        </Page>
      </View>
    );
  }
  if (q.isError) {
    if (q.error.code === 'not_found' || q.error.code === 'validation') {
      return (
        <Page className="py-10" testID="org-tournament-not-found">
          <Crumb label={oc.view.crumb} href="/organiser/tournaments" />
          <Text variant="title" heading={1} className="mb-3">
            404
          </Text>
          <Text variant="body-lg" className="mb-6 max-w-[40ch]">
            {oc.view.notFound}
          </Text>
          <View className="flex-row">
            <Button
              label={oc.view.toList}
              onPress={() => router.replace('/organiser/tournaments')}
            />
          </View>
        </Page>
      );
    }
    return (
      <Page className="py-8">
        <Failed error={q.error} onRetry={() => void q.refetch()} testID="org-tournament-error" />
      </Page>
    );
  }
  return (
    <Loaded
      t={q.data}
      tabParam={hydrated && typeof params.tab === 'string' ? params.tab : null}
      published={params.published === '1'}
    />
  );
}
