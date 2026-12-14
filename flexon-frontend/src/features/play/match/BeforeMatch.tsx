/**
 * The match centre's right pane before the first rally (from lg): the players with their Flexon rating,
 * win rate and form, and the format and referee, so the second pane is never an empty half page.
 * Below lg it is not drawn: the phone page is the slab's upcoming card alone.
 */
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { matchCopy } from '@/copy/play-match';
import { matchFormatLine } from '@/copy/sports';
import { type MatchView, type PlayerRef, isRated } from '@/contract';
import { Avatar, FormSquares, Icon, Text, cx } from '@/ui';

import { playerHref, winRate } from '../shared/format';
import { Section } from './parts';

export function BeforeMatch({ match, names }: { match: MatchView; names: readonly [string, string] }) {
  return (
    <View testID="match-before" className="hidden min-w-0 flex-1 px-8 pb-16 pt-1 lg:flex">
      <Section title={matchCopy.players} note={matchCopy.versus(names[0], names[1])}>
        <View className="gap-6 xl:flex-row">
          {match.players.map((side, i) => (
            <View key={i} className="min-w-0 xl:flex-1">
              <View className="mb-1 flex-row items-center gap-2.5 border-b-2 border-text pb-2">
                <View aria-hidden className={cx('h-5 w-1', i === 0 ? 'bg-side-a' : 'bg-side-b')} />
                <Text variant="body-strong" className="min-w-0 flex-1">
                  {match.sideNames[i] ?? matchCopy.sidesTbd}
                </Text>
              </View>
              {side.map((p) => (
                <PlayerLine key={p.id} player={p} />
              ))}
            </View>
          ))}
        </View>
      </Section>
      <Section title={matchCopy.before}>
        <View className="flex-row flex-wrap gap-x-10 gap-y-3">
          <View>
            <Text variant="meta" tone="muted">
              {matchCopy.format}
            </Text>
            <Text variant="label">{matchFormatLine(match.rules) ?? matchCopy.formatLine(match.rules.bestOf, match.rules.target, match.rules.scoring)}</Text>
          </View>
          <View>
            <Text variant="meta" tone="muted">
              {matchCopy.referee}
            </Text>
            <Text variant="label">{match.refereeName ?? matchCopy.noReferee}</Text>
          </View>
        </View>
      </Section>
    </View>
  );
}

function PlayerLine({ player }: { player: PlayerRef }) {
  const router = useRouter();
  const q = useApiQuery('players', 'get', { playerId: player.id });
  const p = q.data;
  return (
    <Pressable
      role="link"
      accessibilityLabel={p ? `${p.name}. ${matchCopy.playerLine(isRated(p) ? p.rating.toFixed(2) : null, winRate(p.stats))}` : player.name}
      onPress={() => router.push(playerHref(player.id))}
      className="min-h-[64px] flex-row items-center gap-3 border-b border-line-soft py-2.5"
      testID={`before-player-${player.id}`}
    >
      <Avatar name={player.name} />
      <View className="min-w-0 flex-1">
        <Text variant="body-strong" numberOfLines={1}>
          {player.name}
        </Text>
        <Text variant="meta" tone="muted">
          {p ? matchCopy.playerLine(isRated(p) ? p.rating.toFixed(2) : null, winRate(p.stats)) : ' '}
        </Text>
        {p && p.form.length > 0 ? (
          <View className="mt-1.5">
            <FormSquares results={[...p.form].reverse()} accessibilityLabel={matchCopy.form} />
          </View>
        ) : null}
      </View>
      <Icon name="chev" size={18} tone="muted" />
    </Pressable>
  );
}
