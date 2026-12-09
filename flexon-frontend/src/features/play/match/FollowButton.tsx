import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { useFollows } from '@/api/hooks';
import { matchCopy } from '@/copy/play-match';
import { Button, Text, type ButtonVariant } from '@/ui';

/** Asks once for notification permission, on the first follow ever (questions-log 12). Web only. */
function askForNotifications() {
  if (Platform.OS !== 'web' || typeof Notification === 'undefined' || Notification.permission !== 'default') return;
  void Notification.requestPermission().catch(() => undefined);
}

/** Follow a match: on the account for players, on the device for visitors (moved to the account at login). */
export function FollowButton({ matchId, variant = 'slab', noteTone = 'on-slab-muted', fullWidth = false }: { matchId: string; variant?: ButtonVariant; noteTone?: 'on-slab-muted' | 'muted'; fullWidth?: boolean }) {
  const { isFollowingMatch, follow, unfollow, isLoading } = useFollows();
  const following = isFollowingMatch(matchId);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);

  const toggle = async () => {
    setBusy(true);
    try {
      if (following) {
        await unfollow({ type: 'match', matchId });
        setNote(matchCopy.unfollowed);
      } else {
        const { isFirstFollow } = await follow({ type: 'match', matchId });
        if (isFirstFollow) askForNotifications();
        setNote(matchCopy.followed);
      }
    } catch {
      setNote(matchCopy.followFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Button
        label={following ? matchCopy.following : matchCopy.follow}
        icon={following ? 'tick' : 'bell'}
        variant={variant}
        size="sm"
        fullWidth={fullWidth}
        selected={following}
        loading={busy}
        disabled={isLoading}
        accessibilityHint={matchCopy.followHint}
        onPress={() => void toggle()}
        testID="match-follow"
      />
      {note ? (
        <Text role="status" aria-live="polite" variant="meta" tone={noteTone} className="mt-2 max-w-[320px]" testID="match-follow-note">
          {note}
        </Text>
      ) : null}
    </View>
  );
}
