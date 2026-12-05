/**
 * PLAY-045: the player's own profile photo. Chosen on the device, resized there (`resizeImage`, purpose
 * `profile_photo`), uploaded with `media.upload`, then set with `players.updateMe({ photoId })` (D-C40).
 * Remove sends `photoId: null`. The public profile shows it.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { resizeImage, useApiMutation, type ApiFailure } from '@/api/hooks';
import { entryCopy, meCopy } from '@/copy/play-match';
import { Avatar, Button, Text, useHydrated } from '@/ui';

import { canPick, chooseFile } from '../entry/PhotoField';

const copy = meCopy.photo;

export function ProfilePhoto({ playerId, name, photoUrl }: { playerId: string; name: string; photoUrl: string | null }) {
  const hydrated = useHydrated();
  const upload = useApiMutation('media', 'upload');
  const update = useApiMutation('players', 'updateMe');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'live' } | null>(null);

  const choose = async () => {
    setMessage(null);
    const file = await chooseFile();
    if (!file) return;
    setBusy(true);
    try {
      const resized = await resizeImage(file, 'profile_photo');
      if (!resized.ok) {
        const code = resized.error.code;
        return setMessage({ text: code === 'too_large' ? entryCopy.photoTooLarge : code === 'unsupported_type' ? entryCopy.photoUnsupported : entryCopy.photoFailed, tone: 'live' });
      }
      const media = await upload.mutateAsync({ purpose: 'profile_photo', ownerId: playerId, ...resized.data });
      await update.mutateAsync({ photoId: media.id });
      setMessage({ text: copy.saved, tone: 'ok' });
    } catch (e) {
      setMessage({ text: (e as ApiFailure).code === 'network' ? meCopy.edit.offline : copy.failed, tone: 'live' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setMessage(null);
    try {
      await update.mutateAsync({ photoId: null });
      setMessage({ text: copy.removed, tone: 'ok' });
    } catch {
      setMessage({ text: copy.failed, tone: 'live' });
    }
  };

  return (
    <View testID="me-photo" className="mt-5 gap-2">
      <View className="flex-row items-center gap-4">
        <Avatar name={name} size="xl" photoUrl={photoUrl} testID="me-photo-avatar" />
        <View className="min-w-0 flex-1 gap-2">
          <Text variant="label-strong" className="text-[13px]">
            {copy.label}
          </Text>
          {hydrated && canPick ? (
            <View className="flex-row flex-wrap gap-2">
              <Button label={photoUrl ? copy.change : copy.add} icon="user" variant="outline" size="sm" loading={busy} onPress={() => void choose()} testID="me-photo-choose" />
              {photoUrl ? <Button label={copy.remove} accessibilityLabel={copy.removeLabel} variant="ghost" size="sm" loading={update.isPending && !busy} onPress={() => void remove()} testID="me-photo-remove" /> : null}
            </View>
          ) : null}
        </View>
      </View>
      <Text variant="meta" tone="muted">
        {copy.hint}
      </Text>
      {message ? (
        <Text role={message.tone === 'live' ? 'alert' : 'status'} aria-live="polite" variant="label" tone={message.tone} className="text-[13.5px]" testID="me-photo-message">
          {message.text}
        </Text>
      ) : null}
    </View>
  );
}
