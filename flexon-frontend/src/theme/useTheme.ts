import { useContext } from 'react';

import { ThemeContext, type ThemeContextValue } from './ThemeProvider';

/**
 * The current theme: `{ preference, scheme, colors, setPreference }`.
 * Use classes for styling; reach for `colors` only where a class cannot go
 * (react-native-svg props, charts, navigation options).
 */
export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme must be used inside <ThemeProvider>.');
  }
  return value;
}
