/**
 * ORG-002: the organiser frame. The black top bar with the organiser's name, the four destinations (Today,
 * Tournaments, Entries with the review count, Setup) as a tab bar on phones and a side rail from 1024 px,
 * and the command palette (Ctrl K). The login, the venue board and the printable court QR have no frame.
 * Every framed view needs an organiser session; anyone else is sent to the login.
 */
import { usePathname, useRouter, type Href } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApiQuery, useSession } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { ivAi } from '@/copy/iv-ai';
import { AppBar, SideRail, TabBar, type NavItem } from '@/ui';

import { CommandPalette } from './CommandPalette';

export type OrganiserTab = 'today' | 'tournaments' | 'entries' | 'setup' | 'ivai';

const tabHref: Record<OrganiserTab, Href> = {
  today: '/organiser/today',
  tournaments: '/organiser/tournaments',
  entries: '/organiser/entries',
  setup: '/organiser/setup',
  ivai: '/organiser/iv-ai',
};

/** Which destination a path belongs to. */
export function tabOf(pathname: string): OrganiserTab | '' {
  if (/^\/organiser\/(today|match)(\/|$)/.test(pathname)) return 'today';
  if (/^\/organiser\/(tournaments|new|t|players)(\/|$)/.test(pathname)) return 'tournaments';
  if (/^\/organiser\/entries(\/|$)/.test(pathname)) return 'entries';
  if (/^\/organiser\/setup(\/|$)/.test(pathname)) return 'setup';
  if (/^\/organiser\/iv-ai(\/|$)/.test(pathname)) return 'ivai';
  return '';
}

/** Views drawn without the frame: the login, the venue board, the printable court QR. */
export const isBare = (pathname: string) =>
  // A layout stays mounted under a view of another part of the web app (the Stack keeps it): it must not guard that view.
  !/^\/organiser(\/|$)/.test(pathname) || /^\/organiser\/?$/.test(pathname) || /^\/organiser\/(board|setup\/qr)(\/|$)/.test(pathname);

function Framed({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { session, logout } = useSession();
  const isOrganiser = session?.role === 'organiser';
  const [palette, setPalette] = useState(false);
  // Where focus was before the palette opened; it goes back there on close.
  const back = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (session === null || (session && session.role !== 'organiser')) router.replace('/organiser');
  }, [session, router]);

  useEffect(() => {
    if (!isOrganiser || typeof document === 'undefined') return undefined;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement) back.current = document.activeElement;
        setPalette(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOrganiser]);

  useEffect(() => {
    if (palette || !back.current) return undefined;
    // After the modal has gone (it moves focus itself as it leaves), focus goes back to where it was.
    const el = back.current;
    const t = setTimeout(() => {
      el.focus();
      back.current = null;
    }, 80);
    return () => clearTimeout(t);
  }, [palette]);

  const summary = useApiQuery('entries', 'getSummary', {}, { enabled: isOrganiser });
  const board = useApiQuery('organiser', 'getDayBoard', {}, { enabled: isOrganiser });
  // The badge counts every item waiting for review: entries, league teams and lineups.
  const waiting = useApiQuery('entries', 'listReviews', { limit: 100 }, { enabled: isOrganiser });
  const reviews = waiting.data?.items.length ?? summary.data?.reviewCount ?? 0;
  // Today's badge: what needs a decision now (a referee offline, a partner hold ended, a conflict).
  const needsYou = useApiQuery('organiser', 'listNeedsYou', undefined, { enabled: isOrganiser });
  const needs = (needsYou.data ?? []).filter((n) => n.kind !== 'entry_review').length;
  const first = board.data?.tournaments[0];

  const items: NavItem[] = [
    { key: 'today', label: orgOps.shell.tabs.today, icon: 'today', badge: needs, badgeLabel: orgOps.shell.needsBadge(needs) },
    { key: 'tournaments', label: orgOps.shell.tabs.tournaments, icon: 'cal' },
    { key: 'entries', label: orgOps.shell.tabs.entries, icon: 'money', badge: reviews, badgeLabel: orgOps.shell.reviewBadge(reviews) },
    { key: 'setup', label: orgOps.shell.tabs.setup, icon: 'gear' },
    { key: 'ivai', label: ivAi.railLabel, icon: 'spark' },
  ];
  const go = (key: string) => router.replace(tabHref[key as OrganiserTab]);
  const out = async () => {
    await logout.mutateAsync().catch(() => undefined);
    router.replace('/organiser');
  };

  if (!session || session.role !== 'organiser') return <View testID="organiser-guard" className="flex-1 bg-bg" />;

  return (
    <View testID="organiser-shell" className="flex-1 bg-bg">
      <Head>
        <title>{orgOps.pageTitle}</title>
      </Head>
      <AppBar
        variant="organiser"
        testID="organiser-appbar"
        user={{ name: session.displayName }}
        onHome={() => router.replace('/organiser/today')}
        onAccount={() => router.replace('/organiser/setup')}
        onLogout={() => void out()}
      />
      <View className="flex-1 flex-row">
        <SideRail
          testID="organiser-siderail"
          tone="slab"
          items={items}
          activeKey={tabOf(pathname)}
          onChange={go}
          footer={first ? orgOps.shell.railFooter(first.name, first.day ? `Day ${first.day.number} of ${first.day.of}` : '') : undefined}
        />
        <View role="main" className="min-w-0 flex-1">
          {children}
        </View>
      </View>
      <TabBar testID="organiser-tabbar" items={items} activeKey={tabOf(pathname)} onChange={go} />
      <CommandPalette
        visible={palette}
        onClose={() => setPalette(false)}
      />
    </View>
  );
}

export function OrganiserShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isBare(pathname)) return <View className="flex-1 bg-bg">{children}</View>;
  return <Framed>{children}</Framed>;
}
