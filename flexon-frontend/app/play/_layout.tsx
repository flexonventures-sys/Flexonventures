import { Stack } from 'expo-router';

import { PlayShell } from '@/features/play/shell/PlayShell';

/** Every Play view sits in the FLEXON PLAY frame: top bar, tab bar on phones, side rail from 1024 px. */
export default function PlayLayout() {
  return (
    <PlayShell>
      <Stack screenOptions={{ headerShown: false }} />
    </PlayShell>
  );
}
