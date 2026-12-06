/**
 * ORG-060, ORG-062: the Photos section (D-25). One cover cut to 16:9 (the organiser picks the part to keep) and
 * up to 12 gallery photos, moved and removed in place. Used by wizard step 2 and by Edit photos after publishing.
 */
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import {
  ApiFailure,
  COVER_ASPECT,
  centredCrop,
  resizeImage,
  useApiMutation,
  type CropRect,
} from '@/api/hooks';
import { PROMO_VIDEO_MIMES, uploadPromoVideo } from '@/api/promo-video';
import { GALLERY_MAX, MEDIA_MAX_BYTES, MediaMimeSchema, type MediaRef, type PromoVideo } from '@/contract';
import { oc } from '@/copy/organiser-create';
import { Button, Icon, LoopVideo, Seg, Sheet, Text, cx } from '@/ui';

import { Note } from './parts';
import { imageSize, pickFiles } from './web';

export type Photos = { coverPhotoId: string | null; galleryIds: string[] };

type Problem = 'unsupported_type' | 'too_large' | 'other';
const problemOf = (file: File): Problem | null =>
  !MediaMimeSchema.safeParse(file.type).success
    ? 'unsupported_type'
    : file.size > MEDIA_MAX_BYTES
      ? 'too_large'
      : null;
const messageOf = (error: unknown) => {
  const code = error instanceof ApiFailure ? error.code : null;
  return code === 'unsupported_type' || code === 'too_large'
    ? oc.photos.errors[code]
    : oc.photos.errors.other;
};

export type Picked = { file: File; url: string; width: number; height: number };
type Place = 'start' | 'centre' | 'end';

/** The 16:9 crop at the start, the centre or the end of the long side. */
export function cropAt(width: number, height: number, place: Place): CropRect {
  const centred = centredCrop(width, height, COVER_ASPECT);
  const wide = width / height > COVER_ASPECT;
  const room = wide ? width - centred.width : height - centred.height;
  const offset = place === 'start' ? 0 : place === 'end' ? room : Math.round(room / 2);
  return wide ? { ...centred, x: offset } : { ...centred, y: offset };
}

/** The cover's 16:9 crop, also used for the FLEXON home's pictures (D-31). */
export function CropSheet({
  picked,
  busy,
  onCancel,
  onConfirm,
}: {
  picked: Picked | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (crop: CropRect) => void;
}) {
  const [place, setPlace] = useState<Place>('centre');
  const [box, setBox] = useState(320);
  if (!picked) return null;
  const wide = picked.width / picked.height > COVER_ASPECT;
  const crop = cropAt(picked.width, picked.height, place);
  const scale = Math.min(box / picked.width, 300 / picked.height);
  const w = picked.width * scale;
  const h = picked.height * scale;
  const shade = 'absolute bg-ink/60';
  return (
    <Sheet
      visible
      onClose={onCancel}
      title={oc.photos.cropTitle}
      variant="dialog"
      testID="crop-sheet"
      footer={
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Button label={oc.photos.cancel} variant="secondary" fullWidth onPress={onCancel} />
          </View>
          <View className="flex-1">
            <Button
              testID="crop-confirm"
              label={oc.photos.useCrop}
              fullWidth
              loading={busy}
              onPress={() => onConfirm(crop)}
            />
          </View>
        </View>
      }
    >
      <Text variant="body" tone="muted" className="mb-3">
        {oc.photos.cropIntro}
      </Text>
      <View
        onLayout={(e) => setBox(Math.max(200, e.nativeEvent.layout.width))}
        className="w-full items-center"
      >
        <View
          aria-hidden
          style={{ width: w, height: h }}
          className="relative overflow-hidden bg-sunken"
        >
          <Image
            source={{ uri: picked.url }}
            style={{ width: w, height: h }}
            resizeMode="stretch"
          />
          <View className={shade} style={{ left: 0, top: 0, width: w, height: crop.y * scale }} />
          <View
            className={shade}
            style={{
              left: 0,
              top: (crop.y + crop.height) * scale,
              width: w,
              height: h - (crop.y + crop.height) * scale,
            }}
          />
          <View
            className={shade}
            style={{
              left: 0,
              top: crop.y * scale,
              width: crop.x * scale,
              height: crop.height * scale,
            }}
          />
          <View
            className={shade}
            style={{
              left: (crop.x + crop.width) * scale,
              top: crop.y * scale,
              width: w - (crop.x + crop.width) * scale,
              height: crop.height * scale,
            }}
          />
          <View
            testID="crop-frame"
            className="absolute border-2 border-ball"
            style={{
              left: crop.x * scale,
              top: crop.y * scale,
              width: crop.width * scale,
              height: crop.height * scale,
            }}
          />
        </View>
      </View>
      {Math.abs(picked.width / picked.height - COVER_ASPECT) > 0.01 ? (
        <View className="mt-4">
          <Seg
            testID="crop-place"
            accessibilityLabel={oc.photos.cropPosition}
            value={place}
            onChange={setPlace}
            options={[
              { value: 'start', label: wide ? oc.photos.cropStart.wide : oc.photos.cropStart.tall },
              { value: 'centre', label: oc.photos.cropCentre },
              { value: 'end', label: wide ? oc.photos.cropEnd.wide : oc.photos.cropEnd.tall },
            ]}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

/** A round 44 px icon button that moves a gallery photo. */
function MoveButton({
  icon,
  label,
  disabled,
  onPress,
  testID,
}: {
  icon: 'back' | 'chev';
  label: string;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      className={cx(
        'h-11 w-11 items-center justify-center rounded-full',
        disabled ? 'opacity-30' : 'active:bg-surface',
      )}
    >
      <Icon name={icon} size={20} tone="text" />
    </Pressable>
  );
}

export type PhotosEditorProps = {
  /** The tournament id, or the wizard draft's `clientId` before publishing. */
  ownerId: string;
  value: Photos;
  /** Photos already known by id (from the tournament or the draft's photo list). */
  known: readonly MediaRef[];
  onChange: (next: Photos) => Promise<boolean> | boolean;
  /** After the event: the add button reads "Add match-day photos". */
  matchDay?: boolean;
  testID?: string;
};

export function PhotosEditor({
  ownerId,
  value,
  known,
  onChange,
  matchDay = false,
  testID = 'photos',
}: PhotosEditorProps) {
  const upload = useApiMutation('media', 'upload');
  const remove = useApiMutation('media', 'remove');
  const [added, setAdded] = useState<MediaRef[]>([]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState<'cover' | 'gallery' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const byId = useMemo(
    () => new Map([...known, ...added].map((m) => [m.id as string, m])),
    [known, added],
  );
  const cover = value.coverPhotoId ? byId.get(value.coverPhotoId) : undefined;
  const gallery = value.galleryIds.flatMap((id) => byId.get(id) ?? []);
  const left = GALLERY_MAX - value.galleryIds.length;

  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked]);

  const chooseCover = async () => {
    setError(null);
    const [file] = await pickFiles(false);
    if (!file) return;
    const problem = problemOf(file);
    if (problem) return setError(oc.photos.errors[problem]);
    const size = await imageSize(file);
    if (!size) return setError(oc.photos.errors.unsupported_type);
    setPicked({ file, url: URL.createObjectURL(file), ...size });
  };

  const send = async (
    file: File,
    purpose: 'tournament_cover' | 'tournament_gallery',
    crop?: CropRect,
  ): Promise<MediaRef | null> => {
    const resized = await resizeImage(file, purpose, { crop });
    if (!resized.ok) {
      setError(messageOf(new ApiFailure(resized.error)));
      return null;
    }
    try {
      const ref = await upload.mutateAsync({ purpose, ownerId, ...resized.data });
      setAdded((list) => [...list, ref]);
      return ref;
    } catch (e) {
      setError(messageOf(e));
      return null;
    }
  };

  const confirmCover = async (crop: CropRect) => {
    if (!picked) return;
    setBusy('cover');
    const ref = await send(picked.file, 'tournament_cover', crop);
    setBusy(null);
    setPicked(null);
    if (!ref) return;
    const old = value.coverPhotoId;
    if ((await onChange({ ...value, coverPhotoId: ref.id })) && old)
      remove.mutate({ mediaId: old });
  };

  const addGallery = async () => {
    setError(null);
    const files = await pickFiles(true);
    if (files.length === 0) return;
    const problem = files.map(problemOf).find((p) => p !== null);
    if (problem) setError(oc.photos.errors[problem]);
    const usable = files.filter((f) => problemOf(f) === null);
    if (usable.length > left) setError(oc.photos.errors.tooMany(left));
    setBusy('gallery');
    const ids: string[] = [];
    for (const file of usable.slice(0, left)) {
      const ref = await send(file, 'tournament_gallery');
      if (ref) ids.push(ref.id);
    }
    setBusy(null);
    if (ids.length > 0) await onChange({ ...value, galleryIds: [...value.galleryIds, ...ids] });
  };

  const move = (index: number, by: -1 | 1) => {
    const next = [...value.galleryIds];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(index + by, 0, item);
    void onChange({ ...value, galleryIds: next });
  };

  const drop = async (id: string, isCover: boolean) => {
    setError(null);
    const ok = await onChange(
      isCover
        ? { ...value, coverPhotoId: null }
        : { ...value, galleryIds: value.galleryIds.filter((g) => g !== id) },
    );
    if (ok) remove.mutate({ mediaId: id });
  };

  return (
    <View testID={testID}>
      <Text variant="body-sm" tone="muted" className="mb-3 max-w-[64ch]">
        {oc.photos.intro}
      </Text>
      <Text variant="label-strong" className="mb-1.5 text-[13px]">
        {oc.photos.cover}
      </Text>
      {cover ? (
        <View className="gap-2.5 md:flex-row md:items-end">
          <Image
            testID={`${testID}-cover`}
            source={{ uri: cover.url }}
            accessibilityLabel={oc.photos.coverAlt}
            className="aspect-video w-full bg-sunken md:w-[320px]"
            resizeMode="cover"
          />
          <View className="flex-row gap-2">
            <Button
              testID={`${testID}-cover-change`}
              label={oc.photos.change}
              variant="secondary"
              size="sm"
              loading={busy === 'cover'}
              onPress={() => void chooseCover()}
            />
            <Button
              testID={`${testID}-cover-remove`}
              label={oc.photos.remove}
              variant="ghost"
              size="sm"
              onPress={() => void drop(cover.id, true)}
            />
          </View>
        </View>
      ) : (
        <View className="gap-2.5">
          <Text variant="meta" tone="muted">
            {oc.photos.noCover}
          </Text>
          <View className="flex-row">
            <Button
              testID={`${testID}-cover-add`}
              label={oc.photos.addCover}
              icon="plus"
              variant="secondary"
              size="sm"
              loading={busy === 'cover'}
              onPress={() => void chooseCover()}
            />
          </View>
        </View>
      )}

      <View className="mb-1.5 mt-5 flex-row items-end justify-between">
        <Text variant="label-strong" className="text-[13px]">
          {oc.photos.gallery}
        </Text>
        <Text testID={`${testID}-count`} variant="meta" tone="muted" numeric>
          {oc.photos.count(value.galleryIds.length, GALLERY_MAX)}
        </Text>
      </View>
      {gallery.length > 0 ? (
        <View role="list" testID={`${testID}-gallery`} className="mb-3 flex-row flex-wrap gap-2.5">
          {gallery.map((photo, i) => (
            <View
              key={photo.id}
              role="listitem"
              testID={`${testID}-item-${i}`}
              {...{ dataSet: { mediaId: photo.id } }}
              className="w-[47%] md:w-[180px]"
            >
              <Image
                source={{ uri: photo.url }}
                accessibilityLabel={oc.photos.photoLabel(i + 1, gallery.length)}
                className="aspect-video w-full bg-sunken"
                resizeMode="cover"
              />
              <View className="mt-1 flex-row">
                <MoveButton
                  icon="back"
                  label={`${oc.photos.earlier}, ${oc.photos.photoLabel(i + 1, gallery.length)}`}
                  disabled={i === 0}
                  onPress={() => move(i, -1)}
                  testID={`${testID}-earlier-${i}`}
                />
                <MoveButton
                  icon="chev"
                  label={`${oc.photos.later}, ${oc.photos.photoLabel(i + 1, gallery.length)}`}
                  disabled={i === gallery.length - 1}
                  onPress={() => move(i, 1)}
                  testID={`${testID}-later-${i}`}
                />
                <View className="flex-1" />
                <Button
                  label={oc.photos.remove}
                  accessibilityLabel={`${oc.photos.remove}, ${oc.photos.photoLabel(i + 1, gallery.length)}`}
                  variant="ghost"
                  size="sm"
                  onPress={() => void drop(photo.id, false)}
                  testID={`${testID}-remove-${i}`}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      <View className={cx('flex-row', left <= 0 && 'opacity-60')}>
        <Button
          testID={`${testID}-gallery-add`}
          label={matchDay ? oc.photos.addMatchDay : oc.photos.addPhotos}
          icon="plus"
          variant="secondary"
          size="sm"
          disabled={left <= 0}
          loading={busy === 'gallery'}
          onPress={() => void addGallery()}
        />
      </View>
      {left <= 0 ? <Note text={oc.photos.full} /> : null}
      <Note testID={`${testID}-error`} text={error} tone="live" />
      <CropSheet
        key={picked?.url ?? 'none'}
        picked={picked}
        busy={busy === 'cover'}
        onCancel={() => setPicked(null)}
        onConfirm={(crop) => void confirmCover(crop)}
      />
    </View>
  );
}

/**
 * Production: the tournament's promo video, under the photos. It plays muted in the tournament header on FLEXON
 * PLAY and the tile carries a video tag. Uploaded straight to file storage; removing it clears the tournament's link.
 */
export function PromoVideoEditor({
  value,
  poster,
  onChange,
  testID = 'promo-video',
}: {
  value: PromoVideo | null;
  poster?: string;
  onChange: (next: PromoVideo | null) => Promise<boolean> | boolean;
  testID?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choose = async () => {
    setError(null);
    const [file] = await pickFiles(false, PROMO_VIDEO_MIMES.join(','));
    if (!file) return;
    setBusy(true);
    const result = await uploadPromoVideo(file);
    setBusy(false);
    if (!result.ok) return setError(oc.photos.videoErrors[result.code]);
    await onChange(result.video);
  };
  return (
    <View testID={testID} className="mt-5">
      <Text variant="label-strong" className="mb-1.5 text-[13px]">
        {oc.photos.video}
      </Text>
      <Text variant="body-sm" tone="muted" className="mb-3 max-w-[64ch]">
        {oc.photos.videoIntro}
      </Text>
      {value ? (
        <View className="gap-2.5 md:flex-row md:items-end">
          <View className="relative aspect-video w-full overflow-hidden bg-sunken md:w-[320px]">
            <LoopVideo src={value.url} poster={poster} label={oc.photos.videoLabel} controls testID={`${testID}-player`} />
          </View>
          <View className="flex-row gap-2">
            <Button
              testID={`${testID}-change`}
              label={oc.photos.change}
              variant="secondary"
              size="sm"
              loading={busy}
              onPress={() => void choose()}
            />
            <Button
              testID={`${testID}-remove`}
              label={oc.photos.remove}
              variant="ghost"
              size="sm"
              onPress={() => void onChange(null)}
            />
          </View>
        </View>
      ) : (
        <View className="gap-2.5">
          <Text variant="meta" tone="muted">
            {oc.photos.noVideo}
          </Text>
          <View className="flex-row">
            <Button
              testID={`${testID}-add`}
              label={busy ? oc.photos.videoUploading : oc.photos.addVideo}
              icon="plus"
              variant="secondary"
              size="sm"
              loading={busy}
              onPress={() => void choose()}
            />
          </View>
        </View>
      )}
      <Note testID={`${testID}-error`} text={error} tone="live" />
    </View>
  );
}
