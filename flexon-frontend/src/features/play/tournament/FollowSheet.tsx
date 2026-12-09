import { useState } from 'react';
import { View } from 'react-native';

import { useFollows } from '@/api/hooks';
import { play } from '@/copy/play';
import { Button, Checkbox, Sheet, Text, Toast, ToastLayer } from '@/ui';

import { useNotificationPermission } from '../notifications';
import type { TournamentView } from '../shared/types';

/** PLAY-015: the Follow control and its sheet: the whole tournament or chosen categories, Save, Unfollow. */
/** `onSlab`: on the tournament's green band, as a light outline. */
export function FollowControl({ t, onSlab = false }: { t: TournamentView; onSlab?: boolean }) {
  const { followOf, follow, unfollow } = useFollows();
  const current = followOf(t.id);
  const permission = useNotificationPermission();
  const [open, setOpen] = useState(false);
  const [whole, setWhole] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // The sheet opens on what is saved.
  const openSheet = () => {
    setWhole(current?.categories === 'all');
    setPicked(current && current.categories !== 'all' ? [...current.categories] : []);
    setError(null);
    setOpen(true);
  };

  const toggle = (id: string, on: boolean) => {
    setError(null);
    setPicked((list) => (on ? [...list, id] : list.filter((x) => x !== id)));
  };

  const save = async () => {
    if (!whole && picked.length === 0) {
      setError(play.tournament.pickOne);
      return;
    }
    setBusy(true);
    try {
      // `set`: the follow becomes exactly this choice, narrower or wider, in one call.
      const wanted = whole ? 'all' : picked;
      const result = await follow({ type: 'tournament', tournamentId: t.id, categories: wanted as never, mode: 'set' });
      setOpen(false);
      setToast(play.tournament.saved);
      permission.afterFollow(result.isFirstFollow);
    } catch {
      setError(play.states.error);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      await unfollow({ type: 'tournament', tournamentId: t.id });
      setOpen(false);
      setToast(play.tournament.unfollowed);
    } catch {
      setError(play.states.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        testID="follow-tournament"
        label={current ? play.tournament.following : play.tournament.follow}
        icon={current ? 'tick' : 'bell'}
        variant={onSlab ? 'outline-light' : 'secondary'}
        size="sm"
        selected={Boolean(current)}
        onPress={openSheet}
      />
      <Sheet
        testID="follow-sheet"
        visible={open}
        onClose={() => setOpen(false)}
        title={play.tournament.followTitle}
        footer={
          <View className="gap-2">
            <Button testID="follow-save" label={play.tournament.save} variant="primary" fullWidth loading={busy} onPress={() => void save()} />
            {current ? <Button testID="follow-unfollow" label={play.tournament.unfollow} variant="ghost" fullWidth onPress={() => void stop()} /> : null}
          </View>
        }
      >
        <Text variant="body" tone="muted" className="mb-3">
          {play.tournament.followIntro}
        </Text>
        <Checkbox
          testID="follow-whole"
          label={play.tournament.followWhole}
          detail={play.tournament.followWholeDetail}
          checked={whole}
          onChange={(on) => {
            setError(null);
            setWhole(on);
          }}
        />
        {t.categories.map((c) => (
          <Checkbox
            key={c.id}
            testID={`follow-cat-${c.id}`}
            label={c.name}
            checked={whole || picked.includes(c.id)}
            disabled={whole}
            onChange={(on) => toggle(c.id, on)}
          />
        ))}
        {error ? (
          <Text testID="follow-error" role="alert" variant="label" tone="live" className="mt-3">
            {error}
          </Text>
        ) : null}
      </Sheet>
      {toast || permission.notice ? (
        <ToastLayer>
          <Toast
            testID="follow-toast"
            message={permission.notice ?? toast ?? ''}
            tone={permission.notice ? 'default' : 'ok'}
            onDismiss={() => {
              setToast(null);
              permission.dismiss();
            }}
          />
        </ToastLayer>
      ) : null}
    </>
  );
}
