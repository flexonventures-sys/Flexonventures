import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';

import { kit } from '@/copy/en';

import { CourtTopDown } from './art/CourtTopDown';
import { Icon } from './art/Icon';
import { Pattern } from './brand/Pattern';
import { Photo } from './brand/Photo';
import { cx } from './cx';
import { LoopVideo } from './LoopVideo';
import { LiveStatus } from './Tag';
import { Tabs, type TabItem } from './Tabs';
import { Text } from './Text';

/** Below this width the text takes the whole row and a cover shows as a thumbnail by the status. */
const SIDE_BY_SIDE = 592;
const COVER_FOCUS = '50% 40%';
const THUMB = 'h-14 w-14 overflow-hidden rounded-tile bg-court-deep md:hidden';
const patternBox = (panel: boolean) => cx('right-0 top-0 h-[112px] w-[176px] md:h-[152px] md:w-[248px]', panel && 'md:hidden');

type Art = 'video' | 'photo' | 'court' | 'none';

/** The art panel beside the text from md: a video, the cover photo, or a small court when no cover is set. */
function useArtPanel(art: Art) {
  const hasArt = art !== 'none';
  const [width, setWidth] = useState(0);
  const measure = useCallback((el: unknown) => {
    if (typeof HTMLElement !== 'undefined' && el instanceof HTMLElement) setWidth(Math.round(el.getBoundingClientRect().width));
  }, []);
  const beside = hasArt && (width === 0 || width >= SIDE_BY_SIDE);
  const panel =
    art === 'video'
      ? beside
        ? 'hidden overflow-hidden bg-court-deep md:flex md:w-[200px] md:self-stretch'
        : undefined
      : art === 'photo'
        ? cx('hidden overflow-hidden bg-court-deep md:flex md:aspect-video', beside ? 'md:mt-2 md:w-[240px]' : 'md:mb-4 md:w-full md:max-w-[360px]')
        : art === 'court' && beside
          ? 'hidden overflow-hidden bg-court-deep md:mt-2 md:flex md:aspect-video md:w-[136px]'
          : undefined;
  return {
    measure: hasArt ? measure : undefined,
    onLayout: hasArt ? (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)) : undefined,
    row: cx(beside && 'md:flex-row-reverse md:items-start md:gap-8'),
    panel,
  };
}

export type TournamentHeaderProps<T extends string = string> = {
  title: string;
  /** Live shows the pulsing status; otherwise the words in muted text. */
  status?: { label: string; live?: boolean };
  /** "7 to 10 Dec · Flexon Arena, Salt Lake · 4 courts". */
  meta?: string;
  /** The way back, on its own row above the status. */
  back?: { label: string; onPress: () => void };
  /** Actions at the end of the way-back row (a bell). */
  trailing?: ReactNode;
  /** Tabs on the band, under the text. */
  tabs?: { items: readonly TabItem<T>[]; value: T; onChange: (value: T) => void; accessibilityLabel: string };
  /** The cover photo; `null` draws the small court (no cover set); undefined draws nothing. */
  cover?: string | null;
  video?: string | null;
  /** Under the meta line: a state line, an action. */
  children?: ReactNode;
  /** Test ids of the parts, where a screen keeps its own (`title`, `meta`, `cover`, `video`, `tabs`, `back`). */
  partIDs?: Partial<Record<'title' | 'meta' | 'cover' | 'video' | 'tabs' | 'back', string>>;
  testID?: string;
};

/**
 * A tournament's head on the green band: the way back, the status (live pulses), the name, the meta line, what
 * the screen adds under it, and the tabs on the band. The stripes pattern sits at the top right; a cover shows as a
 * thumbnail by the status on phones and a 16:9 panel beside the text from md, never under it.
 */
export function TournamentHeader<T extends string>({ title, status, meta, back, trailing, tabs, cover, video, children, partIDs = {}, testID }: TournamentHeaderProps<T>) {
  const art: Art = video ? 'video' : cover ? 'photo' : cover === null ? 'court' : 'none';
  const { measure, onLayout, row, panel } = useArtPanel(art);
  const id = (part: keyof NonNullable<TournamentHeaderProps['partIDs']> | 'status' | 'thumb' | 'court' | 'trailing') =>
    (partIDs as Record<string, string | undefined>)[part] ?? (testID ? `${testID}-${part}` : undefined);
  const topRow = Boolean(back || trailing);
  return (
    <View testID={testID} className="relative overflow-hidden bg-slab">
      <Pattern kind="stripes" onSlab className={patternBox(Boolean(panel))} />
      <View className={cx('w-full max-w-content self-center px-4 md:px-6 lg:px-8', topRow ? 'pt-1' : 'pt-5', tabs ? 'pb-3' : 'pb-5')}>
        {topRow ? (
          <View className="min-h-touch flex-row items-center justify-between gap-2">
            {back ? (
              <Pressable role="link" accessibilityLabel={back.label} onPress={back.onPress} className="min-h-touch flex-row items-center gap-1.5 self-start" testID={id('back')}>
                <Icon name="back" size={18} tone="on-slab" />
                <Text variant="label" tone="on-slab">
                  {back.label}
                </Text>
              </Pressable>
            ) : (
              <View />
            )}
            {trailing ? (
              <View className="flex-row items-center gap-2" testID={id('trailing')}>
                {trailing}
              </View>
            ) : null}
          </View>
        ) : null}
        <View ref={measure as never} onLayout={onLayout} className={row}>
          {panel ? (
            <View className={panel}>
              {art === 'video' && video ? (
                <LoopVideo src={video} poster={cover ?? undefined} label={kit.video.promo(title)} testID={id('video')} />
              ) : art === 'photo' && cover ? (
                <Photo source={cover} position={COVER_FOCUS} testID={id('cover')} />
              ) : (
                <CourtTopDown crop="full" testID={id('court')} />
              )}
            </View>
          ) : null}
          <View className={cx(cover ? 'min-h-[184px]' : 'min-h-[141px]', 'md:min-h-0 md:min-w-0 md:flex-1')}>
            {status || cover ? (
              <View className={cx('mb-2 flex-row items-center gap-3', cover && 'mt-1 md:mt-0')}>
                {cover ? (
                  <View className={THUMB}>
                    <Photo source={cover} position={COVER_FOCUS} testID={id('thumb')} />
                  </View>
                ) : null}
                {status ? (
                  <View className="min-w-0 shrink" testID={id('status')}>
                    {status.live ? (
                      <LiveStatus onSlab label={status.label} />
                    ) : (
                      <Text variant="meta-strong" tone="on-slab-muted">
                        {status.label}
                      </Text>
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}
            <Text variant="title-band" tone="on-slab" heading={1} testID={id('title')}>
              {title}
            </Text>
            {meta ? (
              <Text variant="body" tone="on-slab-muted" className="mt-1" testID={id('meta')}>
                {meta}
              </Text>
            ) : null}
            {children ? <View className="mt-3">{children}</View> : null}
          </View>
        </View>
      </View>
      {tabs ? (
        <View className="w-full max-w-content self-center md:px-6 lg:px-8">
          <Tabs onSlab items={tabs.items} value={tabs.value} onChange={tabs.onChange} accessibilityLabel={tabs.accessibilityLabel} testID={id('tabs')} />
        </View>
      ) : null}
    </View>
  );
}

/** The head while the tournament loads: the same size as the live head (way back, status, title, meta, tabs). */
export function TournamentHeaderSkeleton({ action = false, cover = false, testID }: { action?: boolean; cover?: boolean; testID?: string }) {
  const { measure, onLayout, row, panel } = useArtPanel(cover ? 'photo' : 'none');
  return (
    <View testID={testID} aria-hidden className="relative overflow-hidden bg-slab">
      <Pattern kind="stripes" onSlab className={patternBox(Boolean(panel))} />
      <View className="w-full max-w-content self-center px-4 pb-3 pt-1 md:px-6 lg:px-8">
        <View className="min-h-touch" />
        <View ref={measure as never} onLayout={onLayout} className={row}>
          {panel ? <View className={panel} /> : null}
          <View className="md:min-w-0 md:flex-1">
            <View className={cx(cover ? 'h-[184px]' : 'h-[141px]', 'md:h-[85px] xl:h-[95px]')} />
            {action ? <View className="h-14" /> : null}
          </View>
        </View>
      </View>
      <View className="h-[49px]" />
    </View>
  );
}
