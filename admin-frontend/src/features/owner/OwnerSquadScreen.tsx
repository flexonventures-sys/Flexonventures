/**
 * Squad (OWN-010 to OWN-012): player cards with photo and category, "In lineup" tags and the league's limits;
 * a card opens the edit sheet (photo, name, plays in, Remove, Save; the mobile is the player's own); Add player
 * asks for photo, name, mobile and plays in, and the player gets a WhatsApp invite to confirm. Photos go
 * through `media.upload` with purpose `squad_photo`.
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { resizeImage, useApiMutation, type ApiFailure } from '@/api/hooks';
import { owner } from '@/copy/owner';
import type { PlaysIn, TeamView } from '@/contract';
import { formatPhone } from '@/lib/format';
import {
  Avatar,
  Button,
  Field,
  Icon,
  PhoneInput,
  Screen,
  Seg,
  Sheet,
  Tag,
  Text,
  Toast,
  ToastLayer,
} from '@/ui';

import { OwnerGate } from './OwnerShell';
import { Failed, Loading, PageTitle } from './parts';
import { useOwnerTeam } from './useOwner';

type Member = TeamView['squad'][number];
type Photo = { id: string; url: string };

/** Web: the browser's file chooser. Native has no picker wired yet (TODO: expo-image-picker), so no photo control. */
const canPickPhoto = Platform.OS === 'web' && typeof document !== 'undefined';
function chooseFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

/** Picks, resizes and uploads one squad photo; answers its id and URL. */
function usePhotoUpload(teamId: string) {
  const upload = useApiMutation('media', 'upload');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (): Promise<Photo | null> => {
    setError(null);
    const file = await chooseFile();
    if (!file) return null;
    setBusy(true);
    try {
      const resized = await resizeImage(file, 'squad_photo');
      if (!resized.ok) {
        setError(owner.squad.photoError);
        return null;
      }
      const media = await upload.mutateAsync({
        purpose: 'squad_photo',
        ownerId: teamId,
        ...resized.data,
      });
      return { id: media.id, url: media.url };
    } catch {
      setError(owner.squad.photoError);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { pick, error, busy };
}

function PlaysInSeg({
  value,
  onChange,
  testID,
}: {
  value: PlaysIn;
  onChange: (v: PlaysIn) => void;
  testID: string;
}) {
  return (
    <View className="gap-1.5">
      <Text variant="label-strong" className="text-[13px]">
        {owner.squad.plays}
      </Text>
      <Seg<PlaysIn>
        options={[
          { value: 'mens', label: owner.squad.mens },
          { value: 'womens', label: owner.squad.womens },
        ]}
        value={value}
        onChange={onChange}
        accessibilityLabel={owner.squad.plays}
        testID={testID}
      />
    </View>
  );
}

function PlayerCard({ member, onPress }: { member: Member; onPress: () => void }) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={owner.squad.edit(member.name)}
      accessibilityHint={owner.squad.editHint}
      onPress={onPress}
      testID={`squad-card-${member.playerId}`}
      className="min-h-[188px] items-center gap-1 rounded-tile bg-surface px-3 pb-3.5 pt-5"
    >
      <Avatar
        name={member.name}
        size="xl"
        tone="green"
        photoUrl={member.photoUrl}
        testID={`squad-avatar-${member.playerId}`}
      />
      <Text
        variant="body-strong"
        numberOfLines={1}
        className="mt-2 text-center text-[15px]"
        testID={`squad-name-${member.playerId}`}
      >
        {member.name}
      </Text>
      <Text variant="meta" tone="muted" className="text-center">
        {owner.squad.playsIn[member.playsIn]}
      </Text>
      {member.isInNextLineup ? (
        <View className="mt-1">
          <Tag
            label={owner.squad.inLineup}
            tone="ok"
            testID={`squad-inlineup-${member.playerId}`}
          />
        </View>
      ) : null}
      {member.inviteStatus === 'sent' ? (
        <View className="mt-1">
          <Tag
            label={owner.squad.waiting}
            tone="line"
            testID={`squad-waiting-${member.playerId}`}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

function PhotoControl({
  name,
  url,
  busy,
  error,
  onPick,
  empty,
}: {
  name: string;
  url: string | null;
  busy: boolean;
  error: string | null;
  onPick: () => void;
  empty: boolean;
}) {
  if (!canPickPhoto) return null;
  return (
    <View className="gap-1.5">
      {empty && !url ? (
        <>
          <Text variant="label-strong" className="text-[13px]">
            {owner.squad.photo}
          </Text>
          <Pressable
            role="button"
            accessibilityLabel={owner.squad.addPhoto}
            onPress={onPick}
            testID="squad-photo-add"
            className="h-24 items-center justify-center gap-1.5 border border-dashed border-outline"
          >
            <Icon name="plus" tone="muted" />
            <Text variant="label" tone="muted">
              {busy ? owner.squad.uploading : owner.squad.addPhoto}
            </Text>
          </Pressable>
        </>
      ) : (
        <View className="flex-row items-center gap-3">
          <Avatar
            name={name || owner.squad.photo}
            size="xl"
            tone="green"
            photoUrl={url}
            testID="squad-photo-preview"
          />
          <Button
            label={busy ? owner.squad.uploading : owner.squad.changePhoto}
            variant="secondary"
            size="sm"
            loading={busy}
            onPress={onPick}
            testID="squad-photo-change"
          />
        </View>
      )}
      {error ? (
        <Text variant="meta" tone="live" role="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function EditSheet({
  team,
  member,
  onClose,
  onDone,
}: {
  team: TeamView;
  member: Member;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const update = useApiMutation('teams', 'updateSquadPlayer');
  const remove = useApiMutation('teams', 'removeSquadPlayer');
  const photo = usePhotoUpload(team.id);
  const [name, setName] = useState(member.name);
  const [playsIn, setPlaysIn] = useState<PlaysIn>(member.playsIn);
  const [newPhoto, setNewPhoto] = useState<Photo | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    setNameError(null);
    if (!name.trim()) return setNameError(owner.squad.nameMissing);
    try {
      await update.mutateAsync({
        teamId: team.id,
        playerId: member.playerId,
        ...(name.trim() !== member.name ? { name: name.trim() } : {}),
        ...(playsIn !== member.playsIn ? { playsIn } : {}),
        ...(newPhoto ? { photoId: newPhoto.id } : {}),
      });
      onDone(owner.squad.saved(name.trim()));
    } catch {
      setError(owner.squad.failed);
    }
  };

  const confirmRemove = async () => {
    setError(null);
    try {
      await remove.mutateAsync({ teamId: team.id, playerId: member.playerId });
      onDone(owner.squad.removed(member.name));
    } catch (e) {
      setAsking(false);
      setError(
        (e as ApiFailure).code === 'squad_limit'
          ? owner.squad.minReached(team.squadMin, team.squadMax)
          : owner.squad.failed,
      );
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={owner.squad.editTitle}
      testID="squad-edit"
      footer={
        asking ? (
          <View className="gap-2.5" testID="squad-remove-ask">
            <Text variant="body-strong">{owner.squad.removeAsk(member.name)}</Text>
            <Text variant="meta" tone="muted">
              {owner.squad.removeNote}
            </Text>
            <View className="flex-row gap-2.5">
              <Button
                label={owner.squad.removeConfirm}
                variant="danger"
                loading={remove.isPending}
                onPress={() => void confirmRemove()}
                testID="squad-remove-confirm"
              />
              <Button
                label={owner.squad.keep}
                variant="outline"
                onPress={() => setAsking(false)}
                testID="squad-remove-keep"
              />
            </View>
          </View>
        ) : (
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <Button
                label={owner.squad.remove}
                variant="secondary"
                fullWidth
                onPress={() => setAsking(true)}
                testID="squad-remove"
              />
            </View>
            <View className="flex-1">
              <Button
                label={owner.squad.save}
                variant="primary"
                fullWidth
                loading={update.isPending}
                disabled={photo.busy}
                onPress={() => void save()}
                testID="squad-save"
              />
            </View>
          </View>
        )
      }
    >
      <View className="gap-4">
        <PhotoControl
          name={name}
          url={newPhoto?.url ?? member.photoUrl}
          busy={photo.busy}
          error={photo.error}
          empty={false}
          onPick={() => void photo.pick().then((p) => p && setNewPhoto(p))}
        />
        <Field
          label={owner.squad.name}
          value={name}
          onChangeText={setName}
          error={nameError ?? undefined}
          autoComplete="name"
          testID="squad-name"
        />
        <Field
          label={owner.squad.mobile}
          value={member.mobile ? formatPhone(member.mobile) : ''}
          onChangeText={() => undefined}
          editable={false}
          hint={owner.squad.mobileFixed}
          testID="squad-mobile"
        />
        <PlaysInSeg value={playsIn} onChange={setPlaysIn} testID="squad-plays" />
        {error ? (
          <Text variant="body-sm" tone="live" role="alert" testID="squad-edit-error">
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

function AddSheet({
  team,
  onClose,
  onDone,
}: {
  team: TeamView;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const add = useApiMutation('teams', 'addSquadPlayer');
  const photo = usePhotoUpload(team.id);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [playsIn, setPlaysIn] = useState<PlaysIn>('mens');
  const [newPhoto, setNewPhoto] = useState<Photo | null>(null);
  const [errors, setErrors] = useState<{ name?: string; mobile?: string; form?: string }>({});

  const save = async () => {
    const next: typeof errors = {};
    if (!name.trim()) next.name = owner.squad.nameMissing;
    if (!/^[6-9]\d{9}$/.test(mobile)) next.mobile = owner.squad.mobileInvalid;
    setErrors(next);
    if (next.name || next.mobile) return;
    try {
      await add.mutateAsync({
        teamId: team.id,
        name: name.trim(),
        mobile: `+91${mobile}`,
        playsIn,
        photoUrl: null,
        photoId: newPhoto?.id ?? null,
      });
      onDone(owner.squad.added(name.trim()));
    } catch (e) {
      const failure = e as ApiFailure;
      if (failure.code === 'squad_limit')
        setErrors({ form: owner.squad.limit(team.squadMin, team.squadMax) });
      else if (failure.code === 'conflict') setErrors({ mobile: owner.squad.duplicate });
      else if (failure.code === 'validation') setErrors({ mobile: owner.squad.mobileInvalid });
      else setErrors({ form: owner.squad.failed });
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={owner.squad.addTitle}
      testID="squad-add"
      footer={
        <Button
          label={owner.squad.addToSquad}
          variant="primary"
          fullWidth
          loading={add.isPending}
          disabled={photo.busy}
          onPress={() => void save()}
          testID="squad-add-save"
        />
      }
    >
      <View className="gap-4">
        <Text variant="body" tone="muted">
          {owner.squad.addIntro}
        </Text>
        <PhotoControl
          name={name}
          url={newPhoto?.url ?? null}
          busy={photo.busy}
          error={photo.error}
          empty
          onPick={() => void photo.pick().then((p) => p && setNewPhoto(p))}
        />
        <Field
          label={owner.squad.name}
          value={name}
          onChangeText={setName}
          placeholder={owner.squad.namePlaceholder}
          error={errors.name}
          autoComplete="name"
          testID="squad-add-name"
        />
        <PhoneInput
          label={owner.squad.mobile}
          value={mobile}
          onChangeDigits={setMobile}
          error={errors.mobile}
          testID="squad-add-mobile"
        />
        <PlaysInSeg value={playsIn} onChange={setPlaysIn} testID="squad-add-plays" />
        {errors.form ? (
          <Text variant="body-sm" tone="live" role="alert" testID="squad-add-error">
            {errors.form}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

export function OwnerSquadScreen() {
  return (
    <OwnerGate>
      <SquadView />
    </OwnerGate>
  );
}

function SquadView() {
  const { teamId, team } = useOwnerTeam();
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  if (!teamId || team.isPending) {
    return (
      <Screen testID="owner-squad" className="pb-16">
        <PageTitle title={owner.squad.title} />
        <Loading rows={4} />
      </Screen>
    );
  }
  if (team.isError) {
    return (
      <Screen testID="owner-squad" className="pb-16">
        <PageTitle title={owner.squad.title} />
        <Failed error={team.error} onRetry={() => void team.refetch()} />
      </Screen>
    );
  }

  const t = team.data;
  const member = t.squad.find((m) => m.playerId === editing) ?? null;
  const done = (message: string) => {
    setEditing(null);
    setAdding(false);
    setToast(message);
  };

  return (
    <View className="flex-1">
      <Screen testID="owner-squad" className="pb-16">
        <PageTitle
          title={owner.squad.title}
          sub={owner.squad.count(t.squad.length, t.squadMin, t.squadMax)}
          testID="squad-title"
          subTestID="squad-count"
        />
        <View className="-mx-1 flex-row flex-wrap" testID="squad-grid">
          {t.squad.map((m) => (
            <View key={m.playerId} className="w-1/2 p-1 md:w-1/3 xl:w-1/4">
              <PlayerCard member={m} onPress={() => setEditing(m.playerId)} />
            </View>
          ))}
          <View className="w-1/2 p-1 md:w-1/3 xl:w-1/4">
            <Pressable
              role="button"
              accessibilityLabel={owner.squad.add}
              onPress={() => setAdding(true)}
              testID="squad-add-open"
              className="min-h-[188px] items-center justify-center gap-2 rounded-tile border border-dashed border-outline p-4"
            >
              <View className="h-14 w-14 items-center justify-center rounded-full border-control border-outline">
                <Icon name="plus" size={24} />
              </View>
              <Text variant="body-strong">{owner.squad.add}</Text>
              <Text variant="meta" tone="muted">
                {owner.squad.addNote}
              </Text>
            </Pressable>
          </View>
        </View>
        {member ? (
          <EditSheet
            key={member.playerId}
            team={t}
            member={member}
            onClose={() => setEditing(null)}
            onDone={done}
          />
        ) : null}
        {adding ? <AddSheet team={t} onClose={() => setAdding(false)} onDone={done} /> : null}
      </Screen>
      {toast ? (
        <ToastLayer>
          <Toast message={toast} tone="ok" onDismiss={() => setToast(null)} testID="squad-toast" />
        </ToastLayer>
      ) : null}
    </View>
  );
}
