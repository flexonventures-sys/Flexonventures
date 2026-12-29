/**
 * Production: a tournament's pictures on its page. On a phone, where the head has room for a thumbnail only, the
 * promo video (or the cover photo) shows in full here; the gallery shows on every size, and a photo opens large with
 * the ones before and after it. Photos load as they come near the screen.
 */
import { createElement, useCallback, useEffect, useState } from 'react';
import { Image, Modal, Platform, Pressable, View, useWindowDimensions } from 'react-native';

import { play } from '@/copy/play';
import { Icon, LoopVideo, Photo, SectionHead, Text } from '@/ui';

import type { TournamentView } from '../shared/types';

/** A photo filling its box, asked for only as it comes near the screen (the browser's own lazy loading). */
function LazyPhoto({ url, testID }: { url: string; testID?: string }) {
  if (Platform.OS !== 'web') return <Image source={{ uri: url }} resizeMode="cover" className="h-full w-full" testID={testID} accessibilityIgnoresInvertColors />;
  return createElement('img', { src: url, alt: '', loading: 'lazy', decoding: 'async', draggable: false, 'data-testid': testID, style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } });
}

/** The promo video, else the cover photo, across the page on phones; from md the head shows it. */
export function PhoneMedia({ t }: { t: TournamentView }) {
  const video = t.promoVideo?.url ?? null;
  const cover = t.coverPhoto?.url ?? null;
  if (!video && !cover) return null;
  return (
    <View testID="overview-media" className="relative -mx-4 mb-6 aspect-video overflow-hidden bg-court-deep md:hidden">
      {cover ? <Photo source={cover} testID="overview-cover" /> : null}
      {video ? <LoopVideo src={video} poster={cover ?? undefined} label={play.slideshow.videoLabel(t.name)} testID="overview-video" /> : null}
    </View>
  );
}

function RoundButton({ icon, label, onPress, testID }: { icon: 'back' | 'chev' | 'x'; label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable role="button" accessibilityLabel={label} onPress={onPress} testID={testID} className="h-12 w-12 items-center justify-center rounded-full bg-slab">
      <Icon name={icon} size={22} tone="on-slab" />
    </Pressable>
  );
}

function Viewer({ t, at, onClose, onMove }: { t: TournamentView; at: number; onClose: () => void; onMove: (to: number) => void }) {
  const { width, height } = useWindowDimensions();
  const count = t.gallery.length;
  const photo = t.gallery[at];
  const step = useCallback((by: number) => onMove((at + by + count) % count), [at, count, onMove]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [step]);

  if (!photo) return null;
  // The photo at its own shape, as large as the screen allows beside the buttons.
  const scale = Math.min((width - 24) / photo.width, (height - 160) / photo.height, 1.5);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View testID="gallery-viewer" role="dialog" aria-modal accessibilityLabel={play.tournament.gallery} className="flex-1 bg-ink">
        <View className="h-16 flex-row items-center justify-between px-3">
          <Text variant="label" tone="on-slab" numeric className="pl-2" testID="gallery-count">
            {play.tournament.photoOf(at + 1, count)}
          </Text>
          <RoundButton icon="x" label={play.tournament.closePhoto} onPress={onClose} testID="gallery-close" />
        </View>
        <Pressable accessibilityLabel={play.tournament.closePhoto} onPress={onClose} className="flex-1 items-center justify-center">
          <View className="relative overflow-hidden" style={{ width: Math.round(photo.width * scale), height: Math.round(photo.height * scale) }}>
            <Photo key={photo.id} source={photo.url} testID="gallery-photo" />
          </View>
        </Pressable>
        <View className="h-20 flex-row items-center justify-center gap-6">
          {count > 1 ? (
            <>
              <RoundButton icon="back" label={play.slideshow.previous} onPress={() => step(-1)} testID="gallery-prev" />
              <RoundButton icon="chev" label={play.slideshow.next} onPress={() => step(1)} testID="gallery-next" />
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

export function Gallery({ t }: { t: TournamentView }) {
  const [open, setOpen] = useState<number | null>(null);
  if (t.gallery.length === 0) return null;
  return (
    <View testID="overview-gallery" className="mb-8">
      <SectionHead title={play.tournament.gallery} />
      <View className="mt-3 flex-row flex-wrap gap-2">
        {t.gallery.map((p, i) => (
          <Pressable
            key={p.id}
            role="button"
            accessibilityLabel={play.tournament.openPhoto(i + 1, t.gallery.length)}
            onPress={() => setOpen(i)}
            testID={`gallery-${i}`}
            className="relative aspect-[4/3] w-[48%] overflow-hidden bg-sunken md:w-[32%] lg:w-[24%]"
          >
            <LazyPhoto url={p.url} />
          </Pressable>
        ))}
      </View>
      {open !== null ? <Viewer t={t} at={open} onClose={() => setOpen(null)} onMove={setOpen} /> : null}
    </View>
  );
}
