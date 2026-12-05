import { useRouter, type Href } from 'expo-router';
import Head from 'expo-router/head';
import type { ReactNode, Ref } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { useSession } from '@/api/hooks';
import { eco, type PillarKey } from '@/copy/eco';
import { AppBar, Ball, Text, TextLink, cx } from '@/ui';

import { useBusinesses } from './businesses';

/** Where each pillar lives. */
export const pillarHref: Record<PillarKey, Href> = {
  play: '/play',
  builds: '/builds',
  events: '/events',
  venues: '/venues',
};

/** Literal classes per pillar (Tailwind reads them from the source). */
export const pillarClass = {
  play: { text: 'text-play', tint: 'bg-play-tint', border: 'border-play', fill: 'bg-court' },
  builds: {
    text: 'text-builds',
    tint: 'bg-builds-tint',
    border: 'border-builds',
    fill: 'bg-builds',
  },
  events: {
    text: 'text-events',
    tint: 'bg-events-tint',
    border: 'border-events',
    fill: 'bg-events',
  },
  venues: {
    text: 'text-venues',
    tint: 'bg-venues-tint',
    border: 'border-venues',
    fill: 'bg-venues',
  },
} as const;

/** The page column: centred, content width, page gutters. */
export function Column({
  children,
  className,
  testID,
}: {
  children: ReactNode;
  className?: string;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      className={cx('w-full max-w-content self-center px-4 md:px-6 lg:px-8', className)}
    >
      {children}
    </View>
  );
}

const roleHome: Record<string, Href> = {
  player: '/play/me',
  owner: '/owner',
  organiser: '/organiser',
  referee: '/ref',
};

function Footer() {
  const router = useRouter();
  // As the organiser set them on the home: their names, and no link to a Coming soon business (D-32).
  const { all } = useBusinesses();
  const keys = (['play', 'builds', 'events', 'venues'] as const).filter((k) => all[k].status !== 'coming_soon');
  return (
    <View testID="eco-footer" role="contentinfo" className="border-t border-slab-line bg-slab py-8">
      <Column className="gap-5 md:flex-row md:items-center md:justify-between">
        <View className="flex-row items-center gap-2">
          <Ball size={22} />
          <Text variant="display-md" tone="on-slab" className="font-display-black tracking-[0.6px]">
            FLEXON
          </Text>
        </View>
        <View
          role="navigation"
          accessibilityLabel={eco.home.ecosystem}
          className="flex-row flex-wrap gap-x-5 gap-y-1"
        >
          <TextLink
            label={eco.views.backHome}
            tone="on-slab"
            onPress={() => router.navigate('/')}
            testID="footer-home"
          />
          {keys.map((k) => (
            <TextLink
              key={k}
              label={all[k].title}
              tone="on-slab"
              onPress={() => router.navigate(pillarHref[k])}
              testID={`footer-${k}`}
            />
          ))}
        </View>
      </Column>
    </View>
  );
}

export type EcoShellProps = {
  title: string;
  children: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
  testID?: string;
  /** No top bar and no footer: the view draws its own (the FLEXON home's broadcast bar, D-33). */
  bare?: boolean;
};

/**
 * The frame of the FLEXON home and the three information views: the black top bar with FLEXON (home) and
 * Log in or the account, one scrolling page, and a footer that links every pillar.
 */
export function EcoShell({ title, children, scrollRef, testID, bare = false }: EcoShellProps) {
  const router = useRouter();
  const { session } = useSession();
  return (
    <View testID={testID} className="flex-1 bg-bg">
      <Head>
        <title>{title}</title>
      </Head>
      {bare ? null : (
        <AppBar
          variant="home"
          testID="eco-appbar"
          user={session ? { name: session.displayName } : undefined}
          onHome={() => router.navigate('/')}
          onLogin={() => router.navigate('/play/login')}
          onAccount={() =>
            router.navigate(session ? (roleHome[session.role] ?? '/play/me') : '/play/login')
          }
        />
      )}
      <ScrollView ref={scrollRef} className="flex-1" contentContainerClassName="min-h-full">
        <View role="main" className="flex-1">
          {children}
        </View>
        {bare ? null : <Footer />}
      </ScrollView>
    </View>
  );
}
