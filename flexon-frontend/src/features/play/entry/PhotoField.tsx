/** PLAY-043: the entry form's photo: choose a JPEG, PNG or WebP up to 8 MB, resized on the device, with a preview. */
import { useState } from 'react';
import { Image, Platform, View } from 'react-native';

import { resizeImage, type ResizedImage } from '@/api/hooks';
import { entryCopy } from '@/copy/play-match';
import { Button, Text, cx } from '@/ui';

export type PickedPhoto = { image: ResizedImage; preview: string; mediaId?: string };

export const canPick = Platform.OS === 'web' && typeof document !== 'undefined';

export function chooseFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.setAttribute('data-testid', 'field-photo-file');
    input.style.display = 'none';
    input.onchange = () => {
      resolve(input.files?.[0] ?? null);
      input.remove();
    };
    document.body.appendChild(input);
    input.click();
  });
}

export function PhotoField({ label, photo, onPhoto, error }: { label: string; photo: PickedPhoto | null; onPhoto: (p: PickedPhoto | null) => void; error?: string }) {
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A "required" message from the last Continue goes once a photo is chosen.
  const shown = refused ?? (photo ? undefined : error);

  const pick = async () => {
    setRefused(null);
    const file = await chooseFile();
    if (!file) return;
    setBusy(true);
    try {
      const resized = await resizeImage(file, 'entry_photo');
      if (!resized.ok) {
        setRefused(resized.error.code === 'too_large' ? entryCopy.photoTooLarge : resized.error.code === 'unsupported_type' ? entryCopy.photoUnsupported : entryCopy.photoFailed);
        return;
      }
      onPhoto({ image: resized.data, preview: URL.createObjectURL(resized.data.file) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View testID="field-photo" className="gap-1.5">
      <Text variant="label-strong" className="text-[13px]">
        {label}
      </Text>
      <View className={cx('flex-row items-center gap-3 border-control p-2', shown ? 'border-live' : 'border-outline')}>
        <View className="h-[72px] w-[72px] items-center justify-center overflow-hidden bg-surface">
          {photo ? <Image source={{ uri: photo.preview }} accessibilityLabel={entryCopy.photoPreview} className="h-full w-full" resizeMode="cover" testID="field-photo-preview" /> : null}
        </View>
        <View className="min-w-0 flex-1 gap-1">
          {canPick ? <Button label={photo ? entryCopy.photoChange : entryCopy.photoChoose} variant="outline" size="sm" loading={busy} onPress={() => void pick()} testID="field-photo-choose" /> : null}
          <Text variant="meta" tone="muted">
            {entryCopy.photoHint}
          </Text>
        </View>
      </View>
      {shown ? (
        <Text role="alert" aria-live="assertive" variant="label" tone="live" className="text-[13.5px]" testID="field-photo-error">
          {shown}
        </Text>
      ) : null}
    </View>
  );
}
