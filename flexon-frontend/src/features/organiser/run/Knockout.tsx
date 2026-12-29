/**
 * The organiser's knockout board: rounds side by side, each match a square card with its two sides. A side not
 * known yet says where it comes from ("Winner Group A", "Winner of Semi-final 1"). In edit mode each side is a
 * button: tap two to swap them.
 */
import { Pressable, ScrollView, View } from 'react-native';

import { bestPlacedLabel } from '@/copy/league';
import { run } from '@/copy/organiser-run';
import { Text, cx } from '@/ui';

import { groupName, roundText, type BracketCard, type BracketView } from './shared';

export type SlotRef = { card: BracketCard; side: 0 | 1 };

/** Where a side comes from, in words. */
export function sourceText(card: BracketCard, side: 0 | 1, all: readonly BracketCard[]): string {
  const slot = card.slots[side];
  if (slot.bye) return run.draw.bye;
  const s = slot.source;
  switch (s.type) {
    case 'group':
      return s.position === 1 ? run.draw.winner(groupName(s.group)) : s.position === 2 ? run.draw.runnerUp(groupName(s.group)) : run.draw.position(groupName(s.group), s.position);
    case 'best':
      return bestPlacedLabel(s.position, s.rank);
    case 'seed':
      return run.draw.seedSlot(s.seed);
    case 'winner':
    case 'loser': {
      const from = all.find((c) => c.id === s.matchId);
      const label = from ? roundText(from.matchRound) : s.matchId;
      return s.type === 'winner' ? run.draw.winnerOf(label) : run.draw.loserOf(label);
    }
  }
}

export const isLocked = (card: BracketCard) => card.status === 'live' || card.status === 'completed' || card.status === 'called';

export function KnockoutBoard({ view, editing, selected, onPick, testID = 'knockout' }: { view: BracketView; editing: boolean; selected: SlotRef | null; onPick?: (ref: SlotRef) => void; testID?: string }) {
  const all = [...view.rounds.flat(), ...(view.thirdPlace ? [view.thirdPlace] : []), ...view.consolation.flat()];
  const total = view.rounds.length;
  const titleOf = (r: number) => (r === total - 1 ? 'Final' : r === total - 2 ? 'Semi-finals' : r === total - 3 ? 'Quarter-finals' : `Round ${r + 1}`);
  const column = (title: string, cards: readonly BracketCard[], key: string) => (
    <View key={key} role="list" accessibilityLabel={title} className="w-[236px]">
      <Text variant="meta-strong" tone="muted" className="mb-3">
        {title}
      </Text>
      <View className="flex-1 justify-around gap-3">
        {cards.map((card) => (
          <View key={card.id} role="listitem" testID={`${testID}-${card.id}`} className={cx('bg-surface', card.status === 'live' && 'border-2 border-ball')}>
            {([0, 1] as const).map((side) => {
              const name = card.names[side];
              const label = name ?? sourceText(card, side, all);
              const winner = card.winner === side;
              const isSel = selected?.card.id === card.id && selected.side === side;
              const can = editing && !isLocked(card) && !card.slots[side].bye && onPick;
              const body = (
                <View className={cx('min-h-touch flex-row items-center gap-2 px-3', side === 1 && 'border-t border-line', isSel && 'bg-ball')}>
                  <Text variant="body" numberOfLines={1} tone={isSel ? 'on-ball' : name ? 'default' : 'muted'} className={cx('min-w-0 flex-1 text-[14px]', winner && 'font-sans-bold')}>
                    {label}
                  </Text>
                  {card.games.length > 0 ? (
                    <Text variant="figure-xs" tone={winner ? 'default' : 'muted'}>
                      {card.games.map((g) => g[side]).join(' ')}
                    </Text>
                  ) : null}
                </View>
              );
              return can ? (
                <Pressable key={side} role="button" aria-pressed={isSel} accessibilityLabel={`${roundText(card.matchRound)}, ${label}`} onPress={() => onPick({ card, side })} testID={`${testID}-${card.id}-${side}`}>
                  {body}
                </Pressable>
              ) : (
                <View key={side} testID={`${testID}-${card.id}-${side}`} accessibilityLabel={`${roundText(card.matchRound)}, ${label}`}>
                  {body}
                </View>
              );
            })}
            {card.status === 'live' || card.status === 'completed' ? (
              <Text variant="meta-strong" tone={card.status === 'live' ? 'live' : 'muted'} className="px-3 pb-1.5">
                {card.status === 'live' ? run.schedule.live : run.schedule.done}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
  return (
    <ScrollView testID={testID} horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-6 pb-2">
      {view.rounds.map((cards, r) => column(titleOf(r), cards, `r${r}`))}
      {view.thirdPlace ? column(run.draw.thirdPlace, [view.thirdPlace], 'third') : null}
      {view.consolation.map((cards, r) => column(`${run.draw.thirdConsolation} ${r + 1}`, cards, `c${r}`))}
    </ScrollView>
  );
}
