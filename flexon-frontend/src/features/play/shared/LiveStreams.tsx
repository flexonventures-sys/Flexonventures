/**
 * Live on PLAY: the YouTube live videos the organiser chose (Setup, Live on PLAY), on FLEXON PLAY's home. The first
 * plays at once, muted (browsers only start a video by itself without sound); the viewer turns the sound on in
 * YouTube's own controls. With more than one, the viewer picks which plays. YouTube's automatic quality serves the
 * best picture the screen and connection carry, so the player is as wide as the page allows. With reduced motion
 * nothing starts by itself: a press starts it. The list stays current through `site:home`, so a video the organiser
 * switches off or changes goes from an open page without a reload.
 */
import { useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';

import { useLiveStreams } from '@/api/hooks';
import type { SiteLiveStream, YouTubeSource } from '@/contract';
import { play } from '@/copy/play';
import { useReducedMotion } from '@/theme';
import { Band, Icon, SectionHead, Tag, Text, cx } from '@/ui';

import { Wrap } from './ui';

/** The privacy-enhanced YouTube player (the only frame the web app's CSP allows) for a video or a channel's live. */
export function embedUrlOf(source: YouTubeSource, muted: boolean): string {
  const base = source.kind === 'video' ? `https://www.youtube-nocookie.com/embed/${source.id}?` : `https://www.youtube-nocookie.com/embed/live_stream?channel=${source.id}&`;
  return `${base}autoplay=1&playsinline=1&rel=0${muted ? '&mute=1' : ''}`;
}

/** The same video on YouTube itself, for native and for "Watch on YouTube". */
export function watchUrlOf(source: YouTubeSource): string {
  return source.kind === 'video' ? `https://www.youtube.com/watch?v=${source.id}` : `https://www.youtube.com/channel/${source.id}/live`;
}

/**
 * One YouTube player, 16:9 and full width. `autoplay`: start at once, muted (not with reduced motion); otherwise a
 * press on the poster starts it with sound. On native the press opens YouTube.
 */
export function LiveStreamPlayer({ source, title, autoplay, testID }: { source: YouTubeSource; title: string; autoplay: boolean; testID: string }) {
  const reduced = useReducedMotion();
  const auto = autoplay && !reduced;
  const key = `${source.kind}:${source.id}`;
  // A press starts this video only: a different one starts from its poster again (or at once, when it autoplays).
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const pressed = pressedKey === key;

  if (Platform.OS === 'web' && (auto || pressed)) {
    return (
      <View testID={testID} className="aspect-video w-full overflow-hidden bg-ink">
        <iframe
          key={key}
          title={play.liveStreams.playerLabel(title)}
          src={embedUrlOf(source, !pressed)}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ border: 0, width: '100%', height: '100%' }}
          data-testid={`${testID}-frame`}
        />
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      role="button"
      accessibilityLabel={play.liveStreams.playLabel(title)}
      onPress={() => (Platform.OS === 'web' ? setPressedKey(key) : void Linking.openURL(watchUrlOf(source)))}
      className="relative aspect-video w-full items-center justify-center overflow-hidden bg-court-deep"
    >
      <View className="absolute left-3 top-3">
        <Tag label={play.liveStreams.live} tone="live" />
      </View>
      <View className="h-16 w-16 items-center justify-center rounded-full bg-paper">
        <Icon name="play" filled size={26} tone="on-ball" />
      </View>
      <Text variant="body-strong" tone="on-slab" numberOfLines={1} className="absolute bottom-3 left-3 right-3">
        {title}
      </Text>
    </Pressable>
  );
}

function Picker({ streams, current, onPick }: { streams: readonly SiteLiveStream[]; current: string; onPick: (id: string) => void }) {
  return (
    <View role="tablist" accessibilityLabel={play.liveStreams.pick} className="mt-3 flex-row flex-wrap gap-2">
      {streams.map((s) => {
        const on = s.id === current;
        return (
          <Pressable
            key={s.id}
            role="tab"
            aria-selected={on}
            accessibilityLabel={play.liveStreams.pickLabel(s.title)}
            onPress={() => onPick(s.id)}
            testID={`live-stream-pick-${s.id}`}
            className={cx('min-h-[44px] max-w-full flex-row items-center gap-2 rounded-pill border px-4', on ? 'border-ball bg-ball' : 'border-slab-line active:bg-slab-2')}
          >
            <View className={cx('h-2 w-2 rounded-full', on ? 'bg-ink' : 'bg-live')} />
            <Text variant="label-strong" tone={on ? 'on-ball' : 'on-slab'} numberOfLines={1} className="flex-shrink">
              {s.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** PLAY home's live video strip; nothing at all while the organiser has it off or no video is on. */
export function LiveStreams() {
  const q = useLiveStreams();
  const streams = q.data?.streams ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  if (streams.length === 0) return null;
  // The picked video, unless the organiser took it off: then the first.
  const current = streams.find((s) => s.id === picked) ?? streams[0];
  if (!current) return null;
  return (
    <Band testID="live-streams">
      <Wrap>
        <SectionHead title={play.liveStreams.title} onSlab trailing={<Tag label={play.liveStreams.live} tone="live" />} />
        <View className="w-full max-w-[1280px] self-center">
          <LiveStreamPlayer source={current.source} title={current.title} autoplay testID="live-stream-player" />
          <View className="mt-3 flex-row flex-wrap items-center justify-between gap-2">
            <Text variant="card" tone="on-slab" numberOfLines={2} className="flex-shrink" testID="live-stream-title">
              {current.title}
            </Text>
            <Pressable role="link" onPress={() => void Linking.openURL(watchUrlOf(current.source))} testID="live-stream-youtube" className="min-h-[44px] flex-row items-center gap-1.5">
              <Text variant="label-strong" tone="on-slab">
                {play.liveStreams.onYouTube}
              </Text>
              <Icon name="arrow" size={16} tone="on-slab" />
            </Pressable>
          </View>
          {streams.length > 1 ? <Picker streams={streams} current={current.id} onPick={setPicked} /> : null}
        </View>
      </Wrap>
    </Band>
  );
}
