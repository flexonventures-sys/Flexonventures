import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { z } from 'zod';

import { useChannel } from '@/api/hooks';
import { play } from '@/copy/play';
import { storage } from '@/storage';
import { Chip, ChipRow, Empty, Text, useHydrated } from '@/ui';

import type { CategoryView } from '../shared/types';

const ALL = 'all';
const keyOf = (tournamentId: string) => `play/category/${tournamentId}`;
const ChoiceSchema = z.string().min(1).max(80);

/**
 * NEW-007: one category choice for Schedule, Standings and Bracket, kept for each tournament on this
 * device (so a reload keeps it) and mirrored in the URL (`?cat=`) so a shared link opens on it.
 */
export function useCategoryChoice(tournamentId: string | null, categories: readonly CategoryView[]) {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ cat?: string }>();
  const [stored, setStored] = useState<string | null>(null);

  useEffect(() => {
    if (!tournamentId) return;
    let alive = true;
    void storage.get(keyOf(tournamentId), ChoiceSchema).then((value) => {
      if (alive) setStored(value ?? ALL);
    });
    return () => {
      alive = false;
    };
  }, [tournamentId]);

  const fromUrl = hydrated && typeof params.cat === 'string' ? params.cat : null;
  const raw = fromUrl ?? stored ?? ALL;
  const value = raw === ALL || categories.some((c) => c.id === raw) ? raw : ALL;

  const choose = useCallback(
    (next: string) => {
      setStored(next);
      router.setParams({ cat: next === ALL ? undefined : next });
      if (tournamentId) void storage.set(keyOf(tournamentId), next);
    },
    [router, tournamentId],
  );
  return { value, isAll: value === ALL, choose, isReady: stored !== null || fromUrl !== null };
}

/** The picker itself: "All categories" (Schedule only) and one chip for each category, in one scrolling row. */
export function CategoryPicker({
  categories,
  value,
  onChange,
  allowAll,
}: {
  categories: readonly CategoryView[];
  value: string;
  onChange: (id: string) => void;
  allowAll: boolean;
}) {
  // A league plays only its team category: the player registration next to it has no matches.
  const shown = categories.some((c) => c.discipline === 'team') ? categories.filter((c) => c.discipline === 'team') : categories;
  return (
    <ChipRow accessibilityLabel={play.tournament.category} testID="category-picker" className="mb-4">
      {allowAll ? <Chip testID="cat-all" label={play.tournament.allCategories} selected={value === ALL} onPress={() => onChange(ALL)} /> : null}
      {shown.map((c) => (
        <Chip key={c.id} testID={`cat-${c.id}`} label={c.name} selected={value === c.id} onPress={() => onChange(c.id)} />
      ))}
    </ChipRow>
  );
}

/** Reads again when the tournament's matches, draws or tables change (the reads keyed by category hear nothing). */
export function TournamentRefetch({ tournamentId, onChange }: { tournamentId: string; onChange: () => void }) {
  const handler = useCallback(
    (event: { type: string }) => {
      if (event.type !== 'places') onChange();
    },
    [onChange],
  );
  useChannel(`tournament:${tournamentId}` as const, handler);
  return null;
}

export function Note({ children, testID }: { children: string; testID?: string }) {
  return (
    <Text testID={testID} variant="body-sm" tone="muted" className="mt-3 max-w-[64ch] leading-[20px]">
      {children}
    </Text>
  );
}

export function Message({ text, icon = 'info', testID }: { text: string; icon?: 'info' | 'cal' | 'cup' | 'time'; testID?: string }) {
  return (
    <View testID={testID}>
      <Empty icon={icon} message={text} />
    </View>
  );
}
