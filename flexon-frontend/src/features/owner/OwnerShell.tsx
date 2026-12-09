/**
 * The team owner frame (OWN-002): the black top bar "FLEXON Team owner" with the owner's name, the account
 * (switch to player, Log out) and Log out from 768 px; the four destinations Next tie, Squad, Fixtures and
 * Payments as a tab bar on phones and a side rail from 1024 px. Only an owner session gets past it; a paused
 * team shows the paused message and nothing of the team (OWN-017).
 */
import { usePathname, useRouter, type Href } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useSession } from '@/api/hooks';
import { owner } from '@/copy/owner';
import { AppBar, Button, Screen, Sheet, SideRail, TabBar, Text, type NavItem } from '@/ui';

import { Loading } from './parts';
import { useOwnerTeam } from './useOwner';

type OwnerTab = 'tie' | 'squad' | 'fixtures' | 'payments';

const tabHref: Record<OwnerTab, Href> = {
  tie: '/owner/tie',
  squad: '/owner/squad',
  fixtures: '/owner/fixtures',
  payments: '/owner/payments',
};

/** Which destination a path belongs to; Pick lineup sits under Next tie. */
export function ownerTabOf(pathname: string): OwnerTab | null {
  if (/^\/owner\/(tie|lineup)(\/|$)/.test(pathname)) return 'tie';
  if (/^\/owner\/squad(\/|$)/.test(pathname)) return 'squad';
  if (/^\/owner\/fixtures(\/|$)/.test(pathname)) return 'fixtures';
  if (/^\/owner\/payments(\/|$)/.test(pathname)) return 'payments';
  return null;
}

const items: NavItem[] = [
  { key: 'tie', label: owner.tabs.tie, icon: 'today' },
  { key: 'squad', label: owner.tabs.squad, icon: 'users' },
  { key: 'fixtures', label: owner.tabs.fixtures, icon: 'cal' },
  { key: 'payments', label: owner.tabs.payments, icon: 'money' },
];

/** The paused message: no team data, only what to do (OWN-017). */
export function Paused() {
  return (
    <Screen testID="owner-paused" className="pt-8">
      <View role="alert" className="max-w-[560px] gap-3">
        <Text variant="title" heading={1}>
          {owner.paused.title}
        </Text>
        <Text variant="body-lg">{owner.paused.body}</Text>
        <Text variant="body" tone="muted">
          {owner.paused.contact}
        </Text>
      </View>
    </Screen>
  );
}

/**
 * Wraps each of the four views: the paused message in place of the team (OWN-017), a loading state until an
 * owner session is known. Gating inside the screens keeps the navigator mounted.
 */
export function OwnerGate({ children }: { children: ReactNode }) {
  const { isOwner, paused } = useOwnerTeam();
  if (!isOwner) {
    return (
      <Screen className="pt-8">
        <Loading rows={2} />
      </Screen>
    );
  }
  return paused ? <Paused /> : <>{children}</>;
}

export function OwnerShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLogin = ownerTabOf(pathname) === null;
  const { logout, switchRole } = useSession();
  const { session, isOwner, team, tournament, paused } = useOwnerTeam();
  const [account, setAccount] = useState(false);

  // Only an owner session gets into the four views; anyone else is sent to the owner login.
  useEffect(() => {
    if (!isLogin && session !== undefined && !isOwner) router.replace('/owner');
  }, [isLogin, session, isOwner, router]);

  const out = async () => {
    setAccount(false);
    await logout.mutateAsync().catch(() => undefined);
    router.replace('/owner');
  };
  const toPlayer = async () => {
    await switchRole.mutateAsync({ role: 'player' }).catch(() => undefined);
    setAccount(false);
    router.replace('/play/me');
  };

  const active = ownerTabOf(pathname) ?? '';
  const go = (key: string) => router.navigate(tabHref[key as OwnerTab]);
  // An owner the organiser registered with no name shows the team's name, never a masked mobile.
  const name = session && team.data && /^\+?\d|•/.test(session.displayName) ? team.data.name : (session?.displayName ?? '');
  const user = isOwner && !isLogin && session ? { name } : undefined;
  const footer =
    team.data && tournament.data && !paused
      ? owner.railFooter(team.data.name, tournament.data.name)
      : undefined;

  return (
    <View testID="owner-shell" className="flex-1 bg-bg">
      <Head>
        <title>{owner.pageTitle}</title>
      </Head>
      <AppBar
        variant="owner"
        testID="owner-appbar"
        user={user}
        onHome={() => router.navigate(isOwner ? '/owner/tie' : '/owner')}
        onAccount={() => setAccount(true)}
        onLogout={() => void out()}
      />
      {/* One tree for every route, so the navigator below is never remounted (a remount resets the URL). */}
      <View className="flex-1 flex-row">
        {isLogin ? null : (
          <SideRail testID="owner-siderail" tone="slab" items={items} activeKey={active} onChange={go} footer={footer} />
        )}
        <View role="main" className="min-w-0 flex-1">
          {children}
        </View>
      </View>
      {isLogin ? null : <TabBar testID="owner-tabbar" items={items} activeKey={active} onChange={go} />}
      {account && isOwner && session ? (
        <Sheet
          visible
          onClose={() => setAccount(false)}
          title={owner.account.title}
          variant="dialog"
          testID="owner-account"
        >
          <View className="gap-4">
            <View>
              <Text variant="card" testID="owner-account-name">
                {name}
              </Text>
              {team.data && !paused ? (
                <Text variant="body" tone="muted">
                  {owner.account.teamOf(team.data.name)}
                </Text>
              ) : null}
            </View>
            {session.availableRoles.includes('player') ? (
              <View className="gap-1.5">
                <View className="self-start">
                  <Button
                    label={owner.account.switchToPlayer}
                    variant="outline"
                    loading={switchRole.isPending}
                    onPress={() => void toPlayer()}
                    testID="owner-switch-player"
                  />
                </View>
                <Text variant="meta" tone="muted">
                  {owner.account.switchNote}
                </Text>
              </View>
            ) : null}
            <View className="self-start">
              <Button
                label={owner.logOut}
                variant="primary"
                loading={logout.isPending}
                onPress={() => void out()}
                testID="owner-account-logout"
              />
            </View>
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}
