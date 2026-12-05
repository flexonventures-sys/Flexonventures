/**
 * PLAY-042: the rule events under the scoreboard, on the slab (never over the stream, C-38): who serves and
 * who receives, a change of ends that is due, the time-out in progress with its kind and clock, the
 * time-outs left, warnings and fouls, and a suspension. Everything is read from the replayed state.
 */
import { View } from 'react-native';

import { matchCopy } from '@/copy/play-match';
import type { MatchView } from '@/contract';
import { formatCountdown, formatTime } from '@/lib/format';
import { Icon, Text, cx } from '@/ui';

import { useServerNow } from '../shared/clock';

type Names = readonly [string, string];

/** A player's name from the side and index, or the side's name. */
export function playerName(match: Pick<MatchView, 'players'>, names: Names, side: 0 | 1, index: number): string {
  return match.players[side][index]?.name ?? names[side];
}

export function RuleEvents({ match, names }: { match: MatchView; names: Names }) {
  const { score } = match;
  const live = match.status === 'live' || match.status === 'suspended';
  if (!live || score.matchOver) return null;
  const receiver = score.server === 0 ? 1 : 0;
  return (
    <View testID="rule-events" className="mt-3 gap-2">
      {match.status === 'suspended' && match.suspension ? (
        <View role="status" testID="match-suspended" className="flex-row items-start gap-2 bg-slab-2 px-3 py-2.5">
          <Icon name="warn" size={18} tone="warn-slab" />
          <View className="min-w-0 flex-1">
            <Text variant="label-strong" tone="on-slab">
              {matchCopy.rules.suspended(match.suspension.reason)}
            </Text>
            <Text variant="meta" tone="on-slab-muted">
              {matchCopy.rules.suspendedNote}
            </Text>
          </View>
        </View>
      ) : null}
      <Text variant="body-sm" tone="on-slab-muted" testID="serve-line" className="text-[13px]">
        {matchCopy.rules.serving(playerName(match, names, score.server, score.servingPlayer), playerName(match, names, receiver, score.receivingPlayer))}
      </Text>
      {score.endChangeDue ? (
        <View testID="ends-due" className="flex-row items-center gap-2 self-start bg-ball px-2.5 py-1">
          <Icon name="arrow" size={14} tone="on-ball" />
          <Text variant="meta-strong" tone="on-ball">
            {matchCopy.rules.changeEnds}
          </Text>
        </View>
      ) : null}
      {score.activeTimeout ? <TimeoutPanel match={match} names={names} /> : null}
      <Text variant="meta" tone="on-slab-muted" testID="timeouts-left" className="text-[12.5px]">
        {matchCopy.rules.timeoutsLeft(names[0], score.timeoutsLeft[0], names[1], score.timeoutsLeft[1])}
      </Text>
      {score.penalties.length > 0 ? (
        <View testID="penalties" accessibilityLabel={matchCopy.rules.penaltiesTitle} role="list" className="gap-1">
          {score.penalties.map((p, i) => {
            const label = matchCopy.rules.penalty[p.applied] ?? p.applied;
            const foul = p.applied !== 'verbal' && p.applied !== 'technical_warning';
            return (
              <View key={`${p.at}-${i}`} role="listitem" testID={`penalty-${i}`} className="flex-row items-center gap-2">
                <View aria-hidden className={cx('h-3.5 w-2.5', foul ? 'bg-live-fill' : 'bg-ball')} />
                <Text variant="meta" tone="on-slab" className="min-w-0 flex-1 text-[12.5px]">
                  {matchCopy.rules.penaltyLine(label, names[p.side], p.game, p.reason)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function TimeoutPanel({ match, names }: { match: MatchView; names: Names }) {
  const t = match.score.activeTimeout;
  const now = useServerNow(1000, t !== null);
  if (!t) return null;
  const kind = matchCopy.rules.timeoutKind[t.kind] ?? matchCopy.rules.timeoutKind.standard ?? '';
  const who = t.kind === 'medical' && t.player !== null ? playerName(match, names, t.side, t.player) : names[t.side];
  const left = t.seconds === null || now === null ? null : Date.parse(t.at) + t.seconds * 1000 - now;
  return (
    <View role="status" testID="timeout-active" className="flex-row items-center gap-3 border border-slab-line bg-slab-2 px-3 py-2.5">
      <Icon name="time" size={20} tone="ball" />
      <View className="min-w-0 flex-1">
        <Text variant="label-strong" tone="on-slab" testID="timeout-kind">
          {matchCopy.rules.timeoutOn(kind, who)}
        </Text>
        <Text variant="meta" tone="on-slab-muted" testID="timeout-clock">
          {t.seconds === null ? matchCopy.rules.clockReferee : left !== null && left <= 0 ? matchCopy.rules.clockOver : matchCopy.rules.clockEnds(formatTime(new Date(Date.parse(t.at) + t.seconds * 1000).toISOString()))}
        </Text>
      </View>
      {left !== null && left > 0 ? (
        <Text variant="display-md" tone="ball" numeric accessibilityLabel={matchCopy.rules.clockLeft(formatCountdown(left))} testID="timeout-left">
          {formatCountdown(left)}
        </Text>
      ) : null}
    </View>
  );
}
