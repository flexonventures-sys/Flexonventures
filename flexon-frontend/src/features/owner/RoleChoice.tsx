/**
 * NEW-002: after the one log-in entry, a person who is a player and a team owner chooses the role to act in.
 * A paused owner is offered the player role only, with the paused message. Switching later needs no new code.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useSession } from '@/api/hooks';
import { owner } from '@/copy/owner';
import type { Session } from '@/contract';
import { Row, Text } from '@/ui';

export function RoleChoice({ session }: { session: Session }) {
  const router = useRouter();
  const { switchRole } = useSession();
  const [error, setError] = useState<string | null>(null);
  const paused = session.teamIds.length === 0 && session.pausedTeamIds.length > 0;

  const choose = async (role: 'player' | 'owner') => {
    setError(null);
    try {
      if (session.role !== role) await switchRole.mutateAsync({ role });
      router.replace(role === 'owner' ? '/owner/tie' : '/play/me');
    } catch {
      setError(owner.login.failed);
    }
  };

  return (
    <View testID="role-choice" className="mt-6 gap-2">
      <Text variant="card" heading={2}>
        {owner.roleChoice.title}
      </Text>
      <Text variant="body" tone="muted" className="mb-2">
        {owner.roleChoice.intro}
      </Text>
      <Row
        icon="user"
        title={owner.roleChoice.player.title}
        meta={owner.roleChoice.player.meta}
        onPress={() => void choose('player')}
        testID="role-choice-player"
      />
      {paused ? (
        <Text
          role="alert"
          variant="body-sm"
          tone="live"
          testID="role-choice-paused"
          className="py-2"
        >
          {owner.roleChoice.paused}
        </Text>
      ) : (
        <Row
          icon="users"
          title={owner.roleChoice.owner.title}
          meta={owner.roleChoice.owner.meta}
          onPress={() => void choose('owner')}
          testID="role-choice-owner"
        />
      )}
      {error ? (
        <Text role="alert" variant="body-sm" tone="live">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
