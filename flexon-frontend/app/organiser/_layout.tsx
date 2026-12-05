import { Stack } from 'expo-router';

import { OrganiserShell } from '@/features/organiser/ops/OrganiserShell';

/** Every organiser view sits in the organiser frame (top bar, tab bar on phones, side rail from 1024 px); the login and the venue board do not. */
export default function OrganiserLayout() {
  return (
    <OrganiserShell>
      <Stack screenOptions={{ headerShown: false }} />
    </OrganiserShell>
  );
}
