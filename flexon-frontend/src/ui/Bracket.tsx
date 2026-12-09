import { Pressable, ScrollView, View } from 'react-native';

import { kit } from '@/copy/en';

import { cx } from './cx';
import { LiveStatus } from './Tag';
import { Text } from './Text';

export type BracketEntry = { name: string; score?: string; won?: boolean };

export type BracketMatch = {
  id: string;
  a: BracketEntry | null;
  b: BracketEntry | null;
  live?: boolean;
  /** "1:15 PM, Court 1" for matches not played yet. */
  when?: string;
};

export type BracketRound = { name: string; matches: readonly BracketMatch[] };

export type BracketProps = {
  rounds: readonly BracketRound[];
  /** Makes each match a link (to the match view). The match's `id` is passed. */
  onPressMatch?: (id: string) => void;
  testID?: string;
};

function Entry({ entry, decided }: { entry: BracketEntry | null; decided: boolean }) {
  const lost = decided && entry !== null && !entry.won;
  return (
    <View className="h-9 flex-row items-center gap-2 px-3">
      <Text
        variant="body"
        tone={entry ? (lost ? 'muted' : 'default') : 'muted'}
        numberOfLines={1}
        className={cx('min-w-0 flex-1 text-base', entry?.won && 'font-sans-bold')}
      >
        {entry?.name ?? kit.bracket.tbd}
      </Text>
      {entry?.score ? (
        <Text variant="figure-xs" tone={entry.won ? 'default' : 'muted'}>
          {entry.score}
        </Text>
      ) : null}
    </View>
  );
}

/** A knockout draw: rounds side by side (scrolls sideways on phones), each match a square card. */
export function Bracket({ rounds, onPressMatch, testID }: BracketProps) {
  return (
    <ScrollView testID={testID} horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-6 pb-2 lg:min-w-full">
      {rounds.map((round, r) => (
        <View key={round.name} role="list" accessibilityLabel={round.name} className="w-[256px] lg:min-w-[256px] lg:flex-1">
          <Text variant="overline" tone="muted" className="mb-3">
            {round.name}
          </Text>
          <View className="flex-1 justify-around gap-3">
            {round.matches.map((m) => {
              const decided = Boolean(m.a?.won || m.b?.won);
              const card = (
                <Pressable
                  key={m.id}
                  role={onPressMatch ? 'link' : 'listitem'}
                  disabled={!onPressMatch}
                  onPress={onPressMatch ? () => onPressMatch(m.id) : undefined}
                  testID={testID ? `${testID}-${m.id}` : undefined}
                  accessibilityLabel={`${m.a?.name ?? kit.bracket.tbd} v ${m.b?.name ?? kit.bracket.tbd}${m.live ? `, ${kit.status.live}` : ''}${m.when ? `, ${m.when}` : ''}`}
                  className={cx('relative rounded-tile border-2 bg-surface py-1', m.live ? 'border-ball' : 'border-transparent', onPressMatch && 'min-h-touch')}
                >
                  <Entry entry={m.a} decided={decided} />
                  <View className="mx-3 h-px bg-line" />
                  <Entry entry={m.b} decided={decided} />
                  {m.live ? (
                    <View className="px-3 pb-1">
                      <LiveStatus />
                    </View>
                  ) : m.when ? (
                    <Text variant="caption" tone="muted" className="px-3 pb-1">
                      {m.when}
                    </Text>
                  ) : null}
                  {r < rounds.length - 1 ? <View aria-hidden className="absolute -right-6 top-1/2 h-px w-6 bg-line" /> : null}
                </Pressable>
              );
              // A match that opens is a link inside its list item; one that does not is the list item itself.
              return onPressMatch ? (
                <View key={m.id} role="listitem">
                  {card}
                </View>
              ) : (
                card
              );
            })}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
