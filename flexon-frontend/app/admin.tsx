import { Redirect } from 'expo-router';

/** Decision C-03: the proposal's `/admin` URL lives on as a redirect to `/organiser`. */
export default function AdminRedirect() {
  return <Redirect href="/organiser" />;
}
