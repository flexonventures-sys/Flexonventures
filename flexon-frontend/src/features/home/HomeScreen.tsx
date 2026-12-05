import Head from 'expo-router/head';
import { View } from 'react-native';

import { eco } from '@/copy/eco';

import { Broadcast } from './Broadcast';

/**
 * FLEXON home (`/`, D-31 to D-35): the four businesses as a night match broadcast (`Broadcast`): the bar with the
 * mark and no role logins, PLAY big, the others as the organiser set them (`site.getHome`, kept current by
 * `site:home`), and the organiser's sliding text. One screen with nothing below it (D-35): BUILDS, EVENTS and VENUES
 * open their own views, where the enquiry form is. No page scroller here, so the home never scrolls; the other
 * views keep theirs (`EcoShell`).
 */
export function HomeScreen() {
  return (
    <View testID="flexon-home" className="flex-1 bg-bg">
      <Head>
        <title>{eco.pageTitle.home}</title>
      </Head>
      <View role="main" className="flex-1">
        <Broadcast />
      </View>
    </View>
  );
}
