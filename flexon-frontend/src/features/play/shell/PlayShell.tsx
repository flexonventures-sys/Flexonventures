import { usePathname, useRouter, type Href } from 'expo-router';
import Head from 'expo-router/head';
import { useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApiQuery, useAppUpdate, useChannel, useSession } from '@/api/hooks';
import { play } from '@/copy/play';
import { useBusinesses } from '@/features/eco/businesses';
import { AppBar, SideRail, TabBar, UpdateBanner, type NavItem } from '@/ui';

import { NotificationBridge } from '../notifications';

export type PlayTab = 'home' | 'matches' | 'tournaments' | 'players';

const tabHref: Record<PlayTab, Href> = {
  home: '/play',
  matches: '/play/matches',
  tournaments: '/play/tournaments',
  players: '/play/players',
};

/** Which of the four destinations a path belongs to; null for pages outside them (alerts, login, rules). */
export function tabOf(pathname: string): PlayTab | null {
  if (pathname === '/play' || pathname === '/play/') return 'home';
  if (/^\/play\/(matches|match|court)(\/|$)/.test(pathname)) return 'matches';
  if (/^\/play\/(tournaments|t|enter)(\/|$)/.test(pathname)) return 'tournaments';
  if (/^\/play\/(players|p)(\/|$)/.test(pathname)) return 'players';
  return null;
}

const pillarHref: Record<string, Href> = { home: '/', builds: '/builds', events: '/events', venues: '/venues' };

/** Refetches when anything in a live tournament changes status, so the live count follows the day. */
function LiveListener({ tournamentId, onChange }: { tournamentId: string; onChange: () => void }) {
  const handler = useCallback(
    (event: { type: string }) => {
      if (event.type === 'match' || event.type === 'schedule' || event.type === 'updated') onChange();
    },
    [onChange],
  );
  useChannel(`tournament:${tournamentId}`, handler);
  return null;
}

/**
 * The FLEXON PLAY frame around every Play view: the black top bar (bell, Log in or the account), the four
 * destinations as a tab bar on phones and a side rail from 1024 px with the pillars as a second group.
 */
export function PlayShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { session } = useSession();
  // The player's own photo in the top bar, once they upload one in Me.
  const me = useApiQuery('players', 'getMe', undefined, { enabled: session?.role === 'player' });
  const isPlayer = session?.role === 'player';
  const update = useAppUpdate();
  const [updateLater, setUpdateLater] = useState(false);

  const unread = useApiQuery('alerts', 'getUnreadCount', { audience: 'player' }, { enabled: isPlayer });
  const live = useApiQuery('matches', 'list', { status: 'live', limit: 1 });
  const liveTournaments = useApiQuery('tournaments', 'list', { status: 'live' });
  const refetchLive = live.refetch;
  const onLiveChange = useCallback(() => void refetchLive(), [refetchLive]);

  const { all: businesses } = useBusinesses();
  const liveCount = live.data?.total ?? 0;
  const items: NavItem[] = [
    { key: 'home', label: play.shell.tabs.home, icon: 'home' },
    { key: 'matches', label: play.shell.tabs.matches, icon: 'grid', badge: liveCount, badgeLabel: play.shell.liveBadge(liveCount) },
    { key: 'tournaments', label: play.shell.tabs.tournaments, icon: 'cup' },
    { key: 'players', label: play.shell.tabs.players, icon: 'users' },
  ];
  // The businesses as the organiser named them on the home; a Coming soon one opens nothing, so it has no link (D-32).
  const pillars: NavItem[] = [
    { key: 'home', label: play.shell.pillarNames.home, icon: 'home' },
    ...([
      ['builds', 'builds'],
      ['events', 'events'],
      ['venues', 'venues'],
    ] as const)
      .filter(([key]) => businesses[key].status !== 'coming_soon')
      .map(([key, icon]): NavItem => ({ key, label: businesses[key].title, icon })),
  ];
  const active = tabOf(pathname) ?? '';
  const go = (key: string) => router.navigate(tabHref[key as PlayTab]);
  const featured = liveTournaments.data?.items.slice().sort((a, b) => b.liveMatchCount - a.liveMatchCount)[0];

  return (
    <View testID="play-shell" className="flex-1 bg-bg">
      <Head>
        <title>{play.shell.pageTitle}</title>
      </Head>
      <AppBar
        variant="play"
        testID="play-appbar"
        unread={isPlayer ? (unread.data?.unread ?? 0) : 0}
        user={session && isPlayer ? { name: session.displayName, photoUrl: session.role === 'player' ? (me.data?.player.photoUrl ?? null) : null } : undefined}
        onHome={() => router.navigate('/play')}
        onBell={() => router.navigate('/play/alerts')}
        onLogin={() => router.navigate('/play/login')}
        onRegister={() => router.navigate('/play/register')}
        onAccount={() => router.navigate('/play/me')}
      />
      {update.isAvailable && !updateLater ? <UpdateBanner testID="play-update" onRefresh={update.apply} onDismiss={() => setUpdateLater(true)} /> : null}
      <View className="flex-1 flex-row">
        <SideRail
          testID="play-siderail"
          items={items}
          activeKey={active}
          onChange={go}
          secondary={{ label: play.shell.pillars, items: pillars, onChange: (key) => router.navigate(pillarHref[key] ?? '/') }}
          footer={featured ? play.shell.railFooter(featured.name, featured.venue.name) : undefined}
        />
        <View role="main" className="min-w-0 flex-1">
          {children}
        </View>
      </View>
      <TabBar testID="play-tabbar" items={items} activeKey={active} onChange={go} />
      {liveTournaments.data?.items.map((t) => (
        <LiveListener key={t.id} tournamentId={t.id} onChange={onLiveChange} />
      ))}
      <NotificationBridge />
    </View>
  );
}
