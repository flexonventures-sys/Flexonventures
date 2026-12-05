/**
 * ThemeProvider: follows the device by default, with a user override of
 * `light | dark | system`.
 *
 * How the theme reaches the UI:
 *   - Classes (`bg-bg`, `text-muted` ...) read CSS variables.
 *       web:    the variables live in the stylesheet (see tailwind.config.js). This
 *               provider only sets `data-theme` on <html> when the user overrides.
 *       native: this provider sets the variables on its root View with `vars()`.
 *   - JS values (react-native-svg, charts): `useTheme().colors` holds the hex values
 *     of the resolved scheme.
 *
 * The override is kept through `src/storage` (key `theme/preference`): read after
 * the first render, so the static export never touches storage, and written on
 * every change. A choice made before the stored one arrives wins. On the web it
 * is mirrored to `localStorage` (`THEME_LOCAL_KEY`), which the inline script in
 * `app/+html.tsx` reads to set `data-theme` before the first paint.
 */
import { vars } from 'nativewind';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Appearance, Platform, View } from 'react-native';
import { z } from 'zod';

import { storage as deviceStorage, type Storage } from '@/storage';

import {
  colors,
  cssVariables,
  type ColorScheme,
  type SemanticColors,
  type ThemePreference,
} from './tokens';

export type ThemeContextValue = {
  /** What the user chose: `system` follows the device. */
  preference: ThemePreference;
  /** The scheme actually on screen. */
  scheme: ColorScheme;
  /** Hex values of the scheme on screen, for SVG and other non-class styling. */
  colors: SemanticColors;
  setPreference: (preference: ThemePreference) => void;
};

export const ThemeContext = createContext<ThemeContextValue | null>(null);

const nativeVars: Record<ColorScheme, ReturnType<typeof vars>> = {
  light: vars(cssVariables('light')),
  dark: vars(cssVariables('dark')),
};

function subscribeToDevice(onChange: () => void): () => void {
  const subscription = Appearance.addChangeListener(onChange);
  return () => subscription.remove();
}

function getDeviceScheme(): ColorScheme {
  return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
}

// The static export is rendered once, as light. Hydration must start from the
// same value, then React re-renders with the device scheme.
function getServerScheme(): ColorScheme {
  return 'light';
}

/** The device colour scheme, safe for static rendering and hydration. */
export function useDeviceScheme(): ColorScheme {
  return useSyncExternalStore(subscribeToDevice, getDeviceScheme, getServerScheme);
}

export type ThemeProviderProps = {
  children: ReactNode;
  /** The override before the stored one is read. Defaults to `system`. */
  initialPreference?: ThemePreference;
  /** Called when the user changes the override. */
  onPreferenceChange?: (preference: ThemePreference) => void;
  /** Where the override is kept; the device storage by default, `null` to keep it in memory only. */
  storage?: Storage | null;
};

/** Where the theme choice is kept in `src/storage`. */
export const THEME_PREFERENCE_KEY = 'theme/preference';
/**
 * A copy of the choice in `localStorage` (web only), so the inline script in `app/+html.tsx` can set
 * `data-theme` before the first paint; IndexedDB cannot be read that early. Keep the two in step.
 */
export const THEME_LOCAL_KEY = 'flexon/theme';
const PreferenceSchema = z.enum(['system', 'light', 'dark']);

function readLocal(): ThemePreference | null {
  if (Platform.OS !== 'web') return null;
  try {
    const kept = PreferenceSchema.safeParse(globalThis.localStorage?.getItem(THEME_LOCAL_KEY));
    return kept.success ? kept.data : null;
  } catch {
    return null;
  }
}

function writeLocal(preference: ThemePreference): void {
  if (Platform.OS !== 'web') return;
  try {
    globalThis.localStorage?.setItem(THEME_LOCAL_KEY, preference);
  } catch {
    // Private mode or storage full: the IndexedDB copy still holds the choice.
  }
}

// Runs before paint on the web; on the server (static export) it never runs.
const useBeforePaint = Platform.OS === 'web' && typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function ThemeProvider({
  children,
  initialPreference = 'system',
  onPreferenceChange,
  storage = deviceStorage,
}: ThemeProviderProps) {
  const [preference, setPreferenceState] = useState<ThemePreference>(initialPreference);
  const deviceScheme = useDeviceScheme();
  const scheme: ColorScheme = preference === 'system' ? deviceScheme : preference;
  const chosen = useRef(false);

  // Until the kept choice is known, leave the `data-theme` the inline script set alone.
  const restored = useRef(false);

  // Restore the kept choice after the first render (never during the static export's server render):
  // the localStorage copy at once, before paint; then the stored one, which wins and refreshes the copy.
  useBeforePaint(() => {
    if (!storage) {
      restored.current = true;
      return;
    }
    const local = readLocal();
    if (local && !chosen.current) {
      restored.current = true;
      setPreferenceState(local);
    }
    let live = true;
    void storage
      .get(THEME_PREFERENCE_KEY, PreferenceSchema)
      .then((kept) => {
        restored.current = true;
        if (!live || chosen.current) return;
        if (kept) {
          setPreferenceState(kept);
          writeLocal(kept);
        }
      })
      .catch(() => {
        restored.current = true;
      });
    return () => {
      live = false;
    };
  }, [storage]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      chosen.current = true;
      setPreferenceState(next);
      onPreferenceChange?.(next);
      if (storage) writeLocal(next);
      void storage?.set(THEME_PREFERENCE_KEY, next).catch(() => undefined);
    },
    [onPreferenceChange, storage],
  );

  // Web: the stylesheet does the work; the override is one attribute on <html>.
  useBeforePaint(() => {
    if (Platform.OS !== 'web') return;
    const root = document.documentElement;
    if (preference === 'system') {
      // Before the kept choice is read, `system` is only the default: keep what the inline script set.
      if (!restored.current && !chosen.current) return;
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', preference);
    }
  }, [preference]);

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, scheme, colors: colors[scheme], setPreference }),
    [preference, scheme, setPreference],
  );

  return (
    <ThemeContext.Provider value={value}>
      <View style={[{ flex: 1 }, Platform.OS === 'web' ? null : nativeVars[scheme]]}>
        {children}
      </View>
    </ThemeContext.Provider>
  );
}

export type ThemeScopeProps = {
  scheme: ColorScheme;
  children: ReactNode;
  className?: string;
};

/**
 * Pins a subtree to one scheme, whatever the page uses: classes and
 * `useTheme().colors` inside it are that scheme's. Used by the catalogue to show
 * light and dark side by side.
 */
export function ThemeScope({ scheme, children, className }: ThemeScopeProps) {
  const parent = useContext(ThemeContext);
  const value = useMemo<ThemeContextValue>(
    () => ({
      preference: scheme,
      scheme,
      colors: colors[scheme],
      setPreference: parent?.setPreference ?? (() => {}),
    }),
    [scheme, parent],
  );
  const web = Platform.OS === 'web';
  const scopeProps = web ? { dataSet: { theme: scheme } } : {};
  return (
    <ThemeContext.Provider value={value}>
      <View {...scopeProps} className={className} style={web ? undefined : nativeVars[scheme]}>
        {children}
      </View>
    </ThemeContext.Provider>
  );
}
