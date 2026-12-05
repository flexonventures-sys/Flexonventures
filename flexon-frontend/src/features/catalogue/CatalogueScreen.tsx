import { useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReducedMotionContext, useTheme, type ThemePreference } from '@/theme';
import { Chip, Seg, Switch, Text } from '@/ui';

import { CatalogueContext } from './parts';
import { ButtonsSection, ChoiceSection, FormsSection, OverlaySection, ProgressSection, RowsSection, TagsSection } from './sections/Controls';
import { DataSection, NavSection, RailSection } from './sections/Data';
import { ArtSection, MotionSection, TokensSection } from './sections/Foundations';
import {
  BoardSection,
  FeedSection,
  HeroSection,
  RefereeSection,
  ScoreboardSection,
  ScoreSection,
  TablesSection,
  TilesSection,
} from './sections/Match';

const index = [
  ['tokens', 'Tokens'],
  ['motion', 'Motion'],
  ['art', 'Graphics'],
  ['nav', 'Top bar and nav'],
  ['buttons', 'Buttons'],
  ['tags', 'Tags'],
  ['choice', 'Chips and tabs'],
  ['rows', 'Rows'],
  ['forms', 'Forms'],
  ['overlays', 'Sheets and toasts'],
  ['progress', 'Progress'],
  ['data', 'Stats and people'],
  ['rail', 'Rail'],
  ['hero', 'Hero'],
  ['tiles', 'Tiles'],
  ['score', 'Strip cards'],
  ['scoreboard', 'Scoreboard'],
  ['feed', 'Momentum and feed'],
  ['tables', 'Standings and bracket'],
  ['board', 'Court cards'],
  ['referee', 'Referee'],
] as const;

/**
 * `/_catalogue`: every kit component in every state, grouped, with a theme
 * switch, a light and dark side-by-side mode and a reduced-motion switch. The
 * handover component library.
 */
export function CatalogueScreen() {
  const insets = useSafeAreaInsets();
  const { preference, setPreference } = useTheme();
  const [compare, setCompare] = useState(false);
  const [reduced, setReduced] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const positions = useRef<Record<string, number>>({});
  const onLayoutY = (id: string, y: number) => {
    positions.current[id] = y;
  };

  return (
    <ReducedMotionContext.Provider value={reduced ? true : null}>
      <CatalogueContext.Provider value={{ compare }}>
        <ScrollView ref={scroller} className="flex-1 bg-bg" contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 48 }}>
          <View className="px-4 pb-6 pt-6 md:px-6 lg:px-8">
            <Text variant="overline" tone="muted">
              FLEXON design system, style Original+
            </Text>
            <Text variant="title" heading={1} className="mt-1">
              Component kit
            </Text>
            <Text variant="body" tone="muted" className="mt-2 max-w-[70ch]">
              Every component in `src/ui` in every state. Import from `@/ui`. Colours, type and motion come from
              `src/theme/tokens.ts`; nothing here uses a raw colour.
            </Text>
            <View className="mt-5 gap-3 md:flex-row md:flex-wrap md:items-center">
              <View className="w-full max-w-[360px]">
                <Seg<ThemePreference>
                  accessibilityLabel="Theme"
                  value={preference}
                  onChange={setPreference}
                  testID="theme-seg"
                  options={[
                    { value: 'system', label: 'System' },
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                  ]}
                />
              </View>
              <View className="min-w-[260px]">
                <Switch label="Light and dark side by side" value={compare} onChange={setCompare} testID="compare" />
              </View>
              <View className="min-w-[200px]">
                <Switch label="Reduced motion" value={reduced} onChange={setReduced} testID="reduced" />
              </View>
            </View>
            <View role="navigation" accessibilityLabel="Sections" className="mt-5 flex-row flex-wrap gap-2">
              {index.map(([id, label]) => (
                <Chip
                  key={id}
                  label={label}
                  onPress={() => {
                    const y = positions.current[id];
                    if (y !== undefined) scroller.current?.scrollTo({ y, animated: !reduced });
                  }}
                />
              ))}
            </View>
          </View>
          <TokensSection onLayoutY={onLayoutY} />
          <MotionSection onLayoutY={onLayoutY} />
          <ArtSection onLayoutY={onLayoutY} />
          <NavSection onLayoutY={onLayoutY} />
          <ButtonsSection onLayoutY={onLayoutY} />
          <TagsSection onLayoutY={onLayoutY} />
          <ChoiceSection onLayoutY={onLayoutY} />
          <RowsSection onLayoutY={onLayoutY} />
          <FormsSection onLayoutY={onLayoutY} />
          <OverlaySection onLayoutY={onLayoutY} />
          <ProgressSection onLayoutY={onLayoutY} />
          <DataSection onLayoutY={onLayoutY} />
          <RailSection onLayoutY={onLayoutY} />
          <HeroSection onLayoutY={onLayoutY} />
          <TilesSection onLayoutY={onLayoutY} />
          <ScoreSection onLayoutY={onLayoutY} />
          <ScoreboardSection onLayoutY={onLayoutY} />
          <FeedSection onLayoutY={onLayoutY} />
          <TablesSection onLayoutY={onLayoutY} />
          <BoardSection onLayoutY={onLayoutY} />
          <RefereeSection onLayoutY={onLayoutY} />
        </ScrollView>
      </CatalogueContext.Provider>
    </ReducedMotionContext.Provider>
  );
}
