import '../global.css';

import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiProvider, useRealmReset } from '@/api/hooks';
import { DemoDock } from '@/features/demo';
import { GestureRoot } from '@/ui/GestureRoot';
import { useLinkKeys } from '@/ui/useLinkKeys';
import { ThemeProvider, fontMap, fonts, useTheme } from '@/theme';

// Native: hold the splash until the fonts are in. Web never waits (fonts swap in).
void SplashScreen.preventAutoHideAsync().catch(() => {});

function Navigation({ children }: { children: ReactNode }) {
  const { scheme, colors } = useTheme();
  const navigationTheme = useMemo(
    () => ({
      ...DefaultTheme,
      dark: scheme === 'dark',
      colors: {
        ...DefaultTheme.colors,
        primary: colors.court,
        // Transparent: the page background comes from the theme classes, so the
        // static HTML carries no hard-coded light colour.
        background: 'transparent',
        card: colors.surface,
        text: colors.text,
        border: colors.line,
        notification: colors.live,
      },
      fonts: {
        regular: { fontFamily: fonts.text, fontWeight: '400' as const },
        medium: { fontFamily: fonts.textSemibold, fontWeight: '400' as const },
        bold: { fontFamily: fonts.textBold, fontWeight: '400' as const },
        heavy: { fontFamily: fonts.displayBlack, fontWeight: '400' as const },
      },
    }),
    [scheme, colors],
  );

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View className="flex-1 bg-bg">{children}</View>
    </NavigationThemeProvider>
  );
}

/** Each view has its own login: crossing to another view reads the session again. */
function RealmWatch() {
  useRealmReset(usePathname());
  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontMap);
  const ready = fontsLoaded || fontError !== null;
  useLinkKeys();

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready]);

  if (!ready && Platform.OS !== 'web') {
    return null;
  }

  return (
    <GestureRoot style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ApiProvider>
          <ThemeProvider>
            <Navigation>
              <Stack screenOptions={{ headerShown: false }} />
              <RealmWatch />
              {/* D-27: mock builds only; on the scorer it sits in the header instead. */}
              <DemoDock where="float" />
            </Navigation>
          </ThemeProvider>
        </ApiProvider>
      </SafeAreaProvider>
    </GestureRoot>
  );
}
