/**
 * The FLEXON home's first screen on iOS and Android (D-33): the same businesses, statuses, buttons and ticker
 * items as the web (`Broadcast.web.tsx`), drawn with the kit, with the stills only: no intro, no loops, no crawl.
 * Each tile opens its view (D-35). It scrolls on a phone too small for it, as native has no `dvh`.
 */
import { useRouter, type Href } from 'expo-router';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { useHome } from '@/api/hooks';
import { eco } from '@/copy/eco';
import { kit } from '@/copy/en';
import { pillarHref } from '@/features/eco/EcoShell';
import { ErrorState } from '@/features/play/shared/ui';
import { pillarArt } from '@/theme';
import { Ball, Text, cx } from '@/ui';

import { actionOf, chipOf, nameOf, tilesOf, type Business } from './broadcast';
import { useTicker } from './useTicker';

function Tile({ b, hero }: { b: Business; hero: boolean }) {
  const router = useRouter();
  const { tag, word } = nameOf(b.title);
  const action = actionOf(b);
  const label = eco.pillarLink(b.title, b.line, action);
  const soon = b.status === 'coming_soon';
  const art = pillarArt[b.key];
  const chip = chipOf(b.status);
  const body = (
    <View className={cx('overflow-hidden', hero ? '' : 'flex-row')} style={{ backgroundColor: art.play }}>
      <View className={cx('relative bg-slab', hero ? 'h-[220px]' : 'w-[40%]')}>
        {b.photo ? <Image source={{ uri: b.photo.url }} accessibilityIgnoresInvertColors className="absolute inset-0" style={{ width: '100%', height: '100%', opacity: soon ? 0.5 : 1 }} resizeMode="cover" /> : null}
        {chip ? (
          <View className={cx('absolute left-3 top-3 rounded-pill px-2.5 py-1', b.status === 'active' ? 'bg-ball' : 'bg-slab')}>
            <Text variant="label-strong" tone={b.status === 'active' ? 'on-ball' : 'on-slab'} className="text-[12px]">
              {chip}
            </Text>
          </View>
        ) : null}
      </View>
      {/* The yellow edge where the picture meets the panel, as on the web (top on the hero, left beside the picture). */}
      <View className={cx('flex-1 gap-2 border-ball p-4', hero ? 'border-t-4' : 'border-l-4')}>
        {tag ? (
          <View className="self-start bg-ball px-1.5">
            <Text variant="display-xs" tone="on-ball" className="tracking-[2px]">
              {tag}
            </Text>
          </View>
        ) : null}
        <Text variant="hero" tone="paper" heading={2} className={hero ? 'text-[80px] leading-[72px]' : 'text-[32px] leading-[30px]'}>
          {word}
        </Text>
        <Text variant="body" tone="paper">
          {b.line}
        </Text>
        {soon ? null : (
          <View aria-hidden className="mt-1 min-h-[44px] justify-center self-start rounded-pill bg-paper px-5">
            <Text variant="label" tone="ink" className="font-sans-semibold text-[14px]">
              {action}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
  if (soon) return <View testID={`pillar-${b.key}`}>{body}</View>;
  return (
    <Pressable
      role="link"
      accessibilityLabel={label}
      testID={`pillar-${b.key}`}
      onPress={() => router.push(pillarHref[b.key])}
    >
      {body}
    </Pressable>
  );
}

export function Broadcast() {
  const router = useRouter();
  const home = useHome();
  const items = useTicker();
  const tiles = home.data ? tilesOf(home.data.businesses) : [];
  return (
    <ScrollView className="flex-1 bg-surface" contentContainerClassName="min-h-full" testID="home-broadcast">
      <View role="banner" className="h-14 flex-row items-center gap-3 bg-slab px-4">
        <Ball size={26} />
        <Text variant="display-lg" tone="on-slab" heading={1} className="font-display-black text-[27px] leading-[27px]">
          {kit.brand.flexon}
        </Text>
        <View className="bg-ball px-3 py-1">
          <Text variant="display-2xs" tone="on-ball" className="uppercase tracking-[2px]">
            {eco.home.tagline}
          </Text>
        </View>
      </View>
      <View testID="pillars" accessibilityLabel={eco.home.businesses} className="gap-1.5 p-3">
        {home.isError ? <ErrorState error={home.error} onRetry={() => void home.refetch()} testID="pillars-error" /> : null}
        <View testID="pillars-list" className="gap-1.5">
          {tiles.map((b, i) => (
            <Tile key={b.key} b={b} hero={i === 0} />
          ))}
        </View>
      </View>
      <View role="region" accessibilityLabel={eco.home.ticker.label} className="flex-row border-t-2 border-ball bg-slab" testID="home-ticker">
        <View className="justify-center bg-ball px-3">
          <Text variant="display-2xs" tone="on-ball" className="uppercase tracking-[2px]">
            {eco.home.ticker.tag}
          </Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="items-center gap-6 px-4 py-3">
          {items.map((x) => (
            <Pressable key={x.key} disabled={!x.href} role={x.href ? 'link' : undefined} onPress={() => x.href && router.push(x.href as Href)} className="min-h-[44px] flex-row items-center gap-2">
              {x.title ? (
                <Text variant="label-strong" tone={x.kind === 'live' ? 'live-slab' : 'ball'}>
                  {x.title}
                </Text>
              ) : null}
              <Text variant="label" tone="on-slab" className={x.href ? 'underline' : undefined}>
                {x.detail}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </ScrollView>
  );
}
