import { Stack } from 'expo-router';

import { OwnerShell } from '@/features/owner/OwnerShell';

/** Every owner view sits in the team owner frame: top bar, tab bar on phones, side rail from 1024 px. */
export default function OwnerLayout() {
  return (
    <OwnerShell>
      <Stack screenOptions={{ headerShown: false }} />
    </OwnerShell>
  );
}
