import { Redirect } from 'expo-router';

/** D-24: the sport and format funnel is folded into the Tournaments list (NEW-001); the old address goes there. */
export function PlayPickleballScreen() {
  return <Redirect href="/play/tournaments" />;
}
