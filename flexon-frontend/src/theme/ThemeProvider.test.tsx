import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { z } from 'zod';

import { createMemoryStorage } from '@/storage';

import { THEME_PREFERENCE_KEY, ThemeProvider } from './ThemeProvider';
import { useTheme } from './useTheme';

function Probe() {
  const { preference, setPreference } = useTheme();
  return (
    <Pressable testID="dark" onPress={() => setPreference('dark')}>
      <Text testID="pref">{preference}</Text>
    </Pressable>
  );
}

const Schema = z.string();

describe('ThemeProvider persistence', () => {
  it('restores the kept choice after the first render', async () => {
    const storage = createMemoryStorage();
    await storage.set(THEME_PREFERENCE_KEY, 'dark');
    await render(
      <ThemeProvider storage={storage}>
        <Probe />
      </ThemeProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('pref').props.children).toBe('dark'));
  });

  it('keeps a new choice', async () => {
    const storage = createMemoryStorage();
    await render(
      <ThemeProvider storage={storage}>
        <Probe />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByTestId('dark'));
    expect(screen.getByTestId('pref').props.children).toBe('dark');
    await waitFor(async () => expect(await storage.get(THEME_PREFERENCE_KEY, Schema)).toBe('dark'));
  });

  it('ignores a stored value that is not a theme', async () => {
    const storage = createMemoryStorage();
    await storage.set(THEME_PREFERENCE_KEY, 'purple');
    await render(
      <ThemeProvider storage={storage}>
        <Probe />
      </ThemeProvider>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('pref').props.children).toBe('system');
  });
});
