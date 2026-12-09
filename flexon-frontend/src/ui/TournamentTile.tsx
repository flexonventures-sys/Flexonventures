import { Image, View } from 'react-native';

import { kit } from '@/copy/en';

import { CourtPerspective } from './art/CourtPerspective';
import { CourtTopDown } from './art/CourtTopDown';
import { Button } from './Button';
import { cx } from './cx';
import { LoopVideo } from './LoopVideo';
import { PressScale } from './motion/PressScale';
import { ProgressBar } from './ProgressBar';
import { Tag, type TagTone } from './Tag';
import { Text } from './Text';

/** The art on the tile: the full court, a close-up of one end, or the perspective court (live event). */
export type TileArt = 'full' | 'close' | 'perspective';

export type DateStamp = { day: string; month: string } | { dayOfEvent: string };

export type TournamentTileProps = {
  name: string;
  /** "24 to 25 Oct, Flexon Arena, Salt Lake". */
  meta: string;
  status: { label: string; tone: Extract<TagTone, 'open' | 'white' | 'live'> };
  stamp: DateStamp;
  art?: TileArt;
  /** The tournament's cover photo (D-25), cropped to fill; the court art shows when there is none. */
  cover?: string;
  /** The tournament's promo video (production): plays muted over the cover, with a video tag. */
  video?: string;
  /** 0 to 1 places taken. */
  places?: number;
  /** The line under the places bar (or the status line when there is no bar). */
  placesLabel?: string;
  /** Primary action: "Enter, ₹1,400 per pair". */
  cta?: { label: string; onPress: () => void };
  onPress?: () => void;
  /** `fill` stretches to the grid cell; default is the 272 px rail width. */
  width?: 'rail' | 'fill';
  testID?: string;
};

function Stamp({ stamp }: { stamp: DateStamp }) {
  const small = 'uppercase tracking-[1.2px]';
  return (
    <View aria-hidden className="absolute bottom-0 right-0 z-10 items-end bg-slab px-2.5 pb-1.5 pt-1">
      {'dayOfEvent' in stamp ? (
        <>
          <Text variant="display-2xs" tone="paper" className={cx(small, 'mb-0.5')}>
            Day
          </Text>
          <Text variant="stamp" tone="paper" className="leading-[38px]">
            {stamp.dayOfEvent}
          </Text>
        </>
      ) : (
        <>
          <Text variant="stamp" tone="paper" className="leading-[38px]">
            {stamp.day}
          </Text>
          <Text variant="display-2xs" tone="paper" className={small}>
            {stamp.month}
          </Text>
        </>
      )}
    </View>
  );
}

/**
 * A tournament tile: court art with a status pill and a big date stamp, the
 * name in display type, meta, a places bar that fills, and one action.
 */
export function TournamentTile({
  name,
  meta,
  status,
  stamp,
  art = 'full',
  cover,
  video,
  places,
  placesLabel,
  cta,
  onPress,
  width = 'rail',
  testID,
}: TournamentTileProps) {
  const when = 'dayOfEvent' in stamp ? `Day ${stamp.dayOfEvent}` : `${stamp.day} ${stamp.month}`;
  return (
    <View testID={testID} className={cx('focus-parent overflow-hidden rounded-tile bg-surface shadow-card', width === 'rail' ? 'w-[272px]' : 'w-full', 'flex-1')}>
      <PressScale
        role="link"
        accessibilityLabel={`${name}. ${status.label}. ${when}. ${meta}`}
        onPress={onPress}
        scaleTo={0.985}
        disabled={!onPress}
      >
        <View className={cx('relative h-[124px] overflow-hidden lg:h-[150px]', art === 'perspective' && 'bg-court-deep')}>
          {cover ? (
            <Image testID={testID ? `${testID}-cover` : undefined} source={{ uri: cover }} resizeMode="cover" className="absolute inset-0 h-full w-full" accessibilityIgnoresInvertColors />
          ) : art === 'perspective' ? (
            <CourtPerspective fit="tile" bottom={-8} />
          ) : (
            <CourtTopDown crop={art} />
          )}
          {video ? <LoopVideo src={video} poster={cover} label={kit.video.promo(name)} toggle={false} testID={testID ? `${testID}-video` : undefined} /> : null}
          <View className="absolute left-2.5 top-2.5 z-10 flex-row gap-1.5">
            <Tag label={status.label} tone={status.tone} raised />
            {video ? <Tag label={kit.video.tag} tone="white" raised /> : null}
          </View>
          <Stamp stamp={stamp} />
        </View>
        <View className="px-3.5 pt-3.5">
          <Text variant="card" heading={3} className="mb-1.5">
            {name}
          </Text>
          <Text variant="body-sm" tone="muted">
            {meta}
          </Text>
        </View>
      </PressScale>
      <View className="flex-1 px-3.5 pb-4">
        {/* The places and the action sit at the foot, so tiles in a row line up whatever their meta. */}
        <View className="flex-1" />
        {places !== undefined ? (
          <View className="mt-3.5">
            <ProgressBar value={places} label={placesLabel} />
          </View>
        ) : placesLabel ? (
          <Text variant="meta" tone="muted" className="mt-3.5">
            {placesLabel}
          </Text>
        ) : null}
        {cta ? (
          <Button label={cta.label} onPress={cta.onPress} size="sm" fullWidth className="mt-3.5" />
        ) : null}
      </View>
    </View>
  );
}
