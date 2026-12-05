import { Link, usePathname, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useTheme, type PillarName, type ThemePreference } from '@/theme';
import { Screen, Text, cx, useHydrated, type TextTone } from '@/ui';

import {
  findRoute,
  hrefOf,
  phaseByView,
  routes,
  routesOfView,
  viewLabels,
  type RouteEntry,
} from './routes';

const pillarLinks: { pillar: PillarName; path: string; tint: string; tone: TextTone }[] = [
  { pillar: 'play', path: '/play', tint: 'bg-play-tint', tone: 'play' },
  { pillar: 'builds', path: '/builds', tint: 'bg-builds-tint', tone: 'builds' },
  { pillar: 'events', path: '/events', tint: 'bg-events-tint', tone: 'events' },
  { pillar: 'venues', path: '/venues', tint: 'bg-venues-tint', tone: 'venues' },
];

const roleViewPaths = ['/organiser', '/ref', '/owner', '/_catalogue'];

const preferences: ThemePreference[] = ['system', 'light', 'dark'];

function RouteLink({ route }: { route: RouteEntry }) {
  return (
    <Link href={hrefOf(route) as Href} className="border-b border-line-soft py-3">
      <Text variant="body-strong" tone="accent">
        {route.title}
      </Text>
      <Text variant="caption" tone="muted">
        {'  '}
        {route.path}
      </Text>
    </Link>
  );
}

function ThemeSwitch() {
  const { preference, setPreference } = useTheme();
  return (
    <View className="flex-row gap-2" role="radiogroup" aria-label="Theme">
      {preferences.map((option) => {
        const selected = option === preference;
        return (
          <Pressable
            key={option}
            role="radio"
            aria-checked={selected}
            testID={`theme-${option}`}
            onPress={() => setPreference(option)}
            className={cx(
              'min-h-touch justify-center rounded-pill border px-4',
              selected ? 'border-court bg-court' : 'border-line bg-surface',
            )}
          >
            <Text variant="label" tone={selected ? 'on-court' : 'default'}>
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Stand-in for a view that is not built yet: shows the view name, the route and
 * the phase it arrives in, with links so the whole route skeleton can be
 * clicked through. Replace the screen in `src/features/<view>/` to retire it.
 */
export function PlaceholderScreen({ path }: { path: string }) {
  const route = findRoute(path);
  const pathname = usePathname();
  // Dynamic routes are served from a shared shell: show the real URL only after hydration.
  const hydrated = useHydrated();
  const isHome = route.view === 'home';
  const siblings = routesOfView(route.view).filter((other) => other.path !== route.path);
  const roleViews = routes.filter((other) => roleViewPaths.includes(other.path));

  return (
    <Screen testID="placeholder-screen">
      <View className="gap-6 py-6 md:py-10">
        <View className="bg-slab p-5 md:p-8">
          <Text variant="overline" tone="ball">
            {viewLabels[route.view]}
          </Text>
          <Text
            variant={isHome ? 'hero' : 'display-xl'}
            tone="on-slab"
            heading={1}
            className="mt-2"
          >
            {route.title}
          </Text>
          <Text variant="body" tone="on-slab-muted" className="mt-3" testID="route-path">
            Route {route.path}
            {hydrated && route.example ? `  (now at ${pathname})` : ''}
          </Text>
          <View className="mt-4 flex-row items-center gap-2">
            <View className="h-2 w-2 rounded-full bg-live" />
            <Text variant="label" tone="on-slab">
              Coming in phase {phaseByView[route.view]}
            </Text>
          </View>
        </View>

        {isHome ? (
          <View className="gap-3 md:flex-row md:flex-wrap">
            {pillarLinks.map(({ pillar, path: pillarPath, tint, tone }) => (
              <Link
                key={pillar}
                href={pillarPath as Href}
                className={cx('p-5 md:min-w-[45%] md:flex-1', tint)}
              >
                <Text variant="display-md" tone={tone}>
                  FLEXON {pillar.toUpperCase()}
                </Text>
              </Link>
            ))}
          </View>
        ) : null}

        <View>
          <Text variant="display-sm" heading={2}>
            {isHome ? 'Role views' : `More in ${viewLabels[route.view]}`}
          </Text>
          <View className="mt-2">
            {(isHome ? roleViews : siblings).map((other) => (
              <RouteLink key={other.path} route={other} />
            ))}
            {isHome ? null : <RouteLink route={findRoute('/')} />}
          </View>
        </View>

        <View className="gap-2">
          <Text variant="label" tone="muted">
            Theme
          </Text>
          <ThemeSwitch />
        </View>
      </View>
    </Screen>
  );
}
