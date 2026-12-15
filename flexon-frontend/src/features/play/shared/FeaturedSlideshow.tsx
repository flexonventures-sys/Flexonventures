/**
 * The home page slideshow: the tournaments the organiser featured, each shown by its creative (the promo video,
 * else the cover photo), live ones first. Only a featured tournament with a creative is in it (the backend's
 * `featured` filter). It moves on every few seconds, stops while a person points at it, focuses in it or presses
 * Pause, and never moves with reduced motion. Swipe on phones; arrows and dots everywhere.
 */
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, ScrollView, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { play } from '@/copy/play';
import { useReducedMotion } from '@/theme';
import { Button, Icon, LoopVideo, Tag, Text, cx } from '@/ui';

import { formatDateRange, tournamentHref } from './format';
import type { TournamentView } from './types';

const ADVANCE_MS = 6000;

function Slide({ t, width, active }: { t: TournamentView; width: number; active: boolean }) {
  const router = useRouter();
  const cover = t.coverPhoto?.url ?? null;
  const video = t.promoVideo?.url ?? null;
  const live = t.status === 'live';
  const open = t.entryPhase === 'open';
  return (
    <View style={{ width }} testID={`slide-${t.id}`} accessibilityLabel={play.slideshow.slideLabel(t.name)} className="lg:h-full">
      <View className="relative aspect-video w-full overflow-hidden bg-court-deep lg:absolute lg:inset-0 lg:aspect-auto lg:h-full">
        {cover ? <Image source={{ uri: cover }} accessibilityIgnoresInvertColors resizeMode="cover" className="absolute inset-0 h-full w-full" testID={`slide-${t.id}-cover`} /> : null}
        {/* One video plays at a time: the slide in view. */}
        {video && active ? <LoopVideo src={video} poster={cover ?? undefined} label={play.slideshow.videoLabel(t.name)} toggle={false} testID={`slide-${t.id}-video`} /> : null}
      </View>
      <View className="gap-2 bg-slab px-5 pb-6 pt-4 md:px-8 lg:absolute lg:bottom-10 lg:left-10 lg:max-w-[560px] lg:rounded-tile lg:p-7">
        <View className="flex-row flex-wrap items-center gap-2">
          {live ? <Tag label={play.slideshow.live} tone="live" /> : <Tag label={play.slideshow.featured} tone="open" />}
          {open ? <Tag label={play.slideshow.entriesOpen} tone="white" /> : null}
        </View>
        <Text variant="display-lg" tone="on-slab" heading={2} numberOfLines={2} testID={`slide-${t.id}-name`}>
          {t.name}
        </Text>
        <Text variant="body" tone="on-slab-muted" numberOfLines={2}>
          {play.slideshow.meta(formatDateRange(t.startsOn, t.endsOn), t.venue.name)}
        </Text>
        <View className="mt-2 flex-row flex-wrap gap-2">
          {live ? (
            <Button label={play.home.liveMatches} variant="yellow" size="sm" onPress={() => router.push('/play/matches')} testID={`slide-${t.id}-live`} />
          ) : open ? (
            <Button label={play.tournament.enter} variant="yellow" size="sm" onPress={() => router.push(`/play/enter/${t.id}` as Href)} testID={`slide-${t.id}-enter`} />
          ) : null}
          <Button label={play.home.tournamentPage} variant="outline-light" size="sm" onPress={() => router.push(tournamentHref(t.id))} testID={`slide-${t.id}-page`} />
        </View>
      </View>
    </View>
  );
}

function RoundButton({ icon, label, onPress, testID }: { icon: 'back' | 'chev' | 'pause' | 'play'; label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable role="button" accessibilityLabel={label} onPress={onPress} testID={testID} className="h-11 w-11 items-center justify-center rounded-full bg-slab">
      <Icon name={icon} size={20} tone="on-slab" />
    </Pressable>
  );
}

export function FeaturedSlideshow({ tournaments }: { tournaments: readonly TournamentView[] }) {
  const reduced = useReducedMotion();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const count = tournaments.length;
  const moving = count > 1 && !reduced && !paused && !held;

  const go = useCallback(
    (to: number) => {
      if (count === 0 || width === 0) return;
      const next = (to + count) % count;
      setIndex(next);
      scroller.current?.scrollTo({ x: next * width, animated: !reduced });
    },
    [count, width, reduced],
  );

  useEffect(() => {
    if (!moving) return undefined;
    const timer = setTimeout(() => go(index + 1), ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [moving, index, go]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width === 0) return;
    const at = Math.round(e.nativeEvent.contentOffset.x / width);
    if (at !== index && at >= 0 && at < count) setIndex(at);
  };
  if (count === 0) return null;

  return (
    <View
      testID="featured-slideshow"
      role="region"
      aria-roledescription={play.slideshow.roleDescription}
      accessibilityLabel={play.slideshow.title}
      onLayout={onLayout}
      // Pointing at it or moving focus into it holds the slide (WCAG 2.2.2).
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="relative bg-slab lg:h-[540px]"
    >
      {width > 0 ? (
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={64}
          className="lg:h-full"
          contentContainerClassName="lg:h-full"
        >
          {tournaments.map((t, i) => (
            <Slide key={t.id} t={t} width={width} active={i === index} />
          ))}
        </ScrollView>
      ) : (
        <View className="aspect-video w-full bg-court-deep lg:h-full" />
      )}
      {count > 1 ? (
        <View className="absolute right-3 top-3 flex-row gap-2 md:right-6 md:top-6">
          <RoundButton icon="back" label={play.slideshow.previous} onPress={() => go(index - 1)} testID="slideshow-prev" />
          {reduced ? null : (
            <RoundButton icon={paused ? 'play' : 'pause'} label={paused ? play.slideshow.play : play.slideshow.pause} onPress={() => setPaused((p) => !p)} testID="slideshow-pause" />
          )}
          <RoundButton icon="chev" label={play.slideshow.next} onPress={() => go(index + 1)} testID="slideshow-next" />
        </View>
      ) : null}
      {count > 1 ? (
        <View className="flex-row justify-center gap-1 bg-slab pb-3 lg:absolute lg:bottom-4 lg:right-10 lg:bg-transparent lg:pb-0" testID="slideshow-dots">
          {tournaments.map((t, i) => (
            <Pressable
              key={t.id}
              role="button"
              aria-current={i === index}
              accessibilityLabel={play.slideshow.goTo(i + 1, count, t.name)}
              onPress={() => go(i)}
              testID={`slideshow-dot-${i}`}
              className="h-11 w-8 items-center justify-center"
            >
              <View className={cx('h-2 rounded-full', i === index ? 'w-6 bg-ball' : 'w-2 bg-on-slab-muted')} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
