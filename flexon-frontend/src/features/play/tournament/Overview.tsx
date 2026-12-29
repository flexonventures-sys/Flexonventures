import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { categoryCopy, eligibilityLine, prizeText, roundKeyName, sessionLine } from '@/copy/category';
import { formatCopy } from '@/copy/formats';
import { play } from '@/copy/play';
import { bountyCopy, secondChance } from '@/copy/second-chance';
import { ROUND_KEYS } from '@/contract';
import { formatInr } from '@/lib/category-format';
import { formatDateRange } from '@/lib/format';
import { Avatar, KV, SectionHead, Text, TextLink, cx } from '@/ui';

import { fee, matchHref, playerHref } from '../shared/format';
import { Gallery, PhoneMedia } from './Gallery';
import type { TournamentView } from '../shared/types';

/** The tournament's format, or its categories' own formats from the Format Library. */
function formatsLine(t: TournamentView): string {
  const own = [...new Set(t.categories.filter((c) => c.isOffered && c.formatId).map((c) => c.formatId as NonNullable<typeof c.formatId>))];
  if (own.length === 1 && own[0]) return formatCopy[own[0]].name;
  if (own.length > 1) return `${own.length} formats`;
  return play.tournament.formats[t.format.stage];
}

function Facts({ t }: { t: TournamentView }) {
  const league = t.type === 'league';
  return (
    <View testID="overview-facts" className="mb-8">
      <KV
        items={[
          { label: play.tournament.facts.dates, value: formatDateRange(t.startsOn, t.endsOn) },
          {
            label: league ? play.tournament.facts.teams : play.tournament.facts.entries,
            value: String(t.places.taken),
            unit: play.tournament.entriesOf(t.places.max),
          },
        ]}
      />
      <View className="-mt-px">
        <KV
          items={[
            { label: play.tournament.facts.courts, value: String(t.courtCount) },
            { label: play.tournament.facts.format, value: formatsLine(t) },
          ]}
        />
      </View>
    </View>
  );
}

function Categories({ t }: { t: TournamentView }) {
  const open = t.entryPhase === 'open';
  return (
    <View testID="overview-categories" className="mb-8">
      <SectionHead title={play.tournament.categories} />
      {t.categories
        .filter((c) => c.isOffered)
        .map((c) => (
          <View key={c.id} testID={`category-${c.id}`} className="min-h-[56px] flex-row items-center justify-between gap-3 border-b border-line py-2">
            <View className="min-w-0 flex-shrink">
              <Text variant="body-strong">{c.name}</Text>
              {c.formatId ? (
                <Text variant="meta" tone="muted" testID={`category-${c.id}-format`}>
                  {formatCopy[c.formatId].name}
                </Text>
              ) : null}
              {eligibilityLine(c) ? (
                <Text variant="meta" tone="muted" testID={`category-${c.id}-eligible`}>
                  {eligibilityLine(c)}
                </Text>
              ) : null}
              {c.isInvitational ? (
                <Text variant="meta" tone="muted" testID={`category-${c.id}-invited`}>
                  {secondChance.invited}
                </Text>
              ) : null}
              {c.reEntry ? (
                <Text variant="meta" tone="muted" testID={`category-${c.id}-second`}>
                  {[secondChance.play(c.reEntry.places, c.reEntry.feePaise > 0 ? formatInr(c.reEntry.feePaise) : null), c.reEntry.note].filter(Boolean).join(' ')}
                </Text>
              ) : null}
              {sessionLine(c) ? (
                <Text variant="meta" tone="muted" testID={`category-${c.id}-session`}>
                  {`${categoryCopy.session} ${sessionLine(c)}`}
                </Text>
              ) : null}
              {c.minEntries && open && c.places.taken < c.minEntries ? (
                <Text variant="meta" tone="muted" testID={`category-${c.id}-min`}>
                  {categoryCopy.needs(c.minEntries, c.feeUnit === 'player' ? 'players' : c.feeUnit === 'team' ? 'teams' : 'pairs')}
                </Text>
              ) : null}
              {c.earlyFee && (c.feeNowPaise ?? c.feePaise) < c.feePaise ? (
                <Text variant="meta" tone="ok" testID={`category-${c.id}-early`}>
                  {categoryCopy.early(c.earlyFee.until, c.feePaise)}
                </Text>
              ) : null}
              {open && !c.isInvitational && !c.reEntryOf ? (
                <Text variant="meta" tone={c.places.isFull ? 'live' : 'muted'}>
                  {c.places.isFull ? play.places.full : play.tournament.categoryPlaces(c.places.left, c.places.max)}
                </Text>
              ) : null}
            </View>
            <Text variant="body-sm" tone="muted">
              {c.isInvitational && c.feePaise === 0 ? '' : fee(c.feeNowPaise ?? c.feePaise, c.feeUnit)}
            </Text>
          </View>
        ))}
    </View>
  );
}

/** Production: the prize table of every category that has one. */
function Prizes({ t }: { t: TournamentView }) {
  const withPrizes = t.categories.filter((c) => (c.isOffered || t.type === 'league') && ((c.prizes ?? []).length > 0 || Object.keys(c.bounties ?? {}).length > 0));
  if (withPrizes.length === 0) return null;
  return (
    <View testID="overview-prizes" className="mb-8">
      <SectionHead title={categoryCopy.prizes} />
      <View className="lg:-mx-3 lg:flex-row lg:flex-wrap">
        {withPrizes.map((c) => (
          <View key={c.id} testID={`prizes-${c.id}`} className="mb-5 lg:w-1/2 lg:px-3">
            {withPrizes.length > 1 || t.type !== 'league' ? (
              <Text variant="overline" tone="muted" className="mb-1">
                {c.name}
              </Text>
            ) : null}
            {(c.prizes ?? []).map((p, i) => (
              <View key={i} className="min-h-[44px] flex-row items-center justify-between gap-3 border-b border-line-soft py-2">
                <Text variant="body-strong" className="min-w-0 flex-1">
                  {p.place}
                </Text>
                <Text variant="body" numeric className="min-w-0 max-w-[60%] text-right">
                  {prizeText(p)}
                </Text>
              </View>
            ))}
            <Bounties c={c} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Production: cash for every match won, by round, and who has won how much so far. */
function Bounties({ c }: { c: TournamentView['categories'][number] }) {
  const rounds = ROUND_KEYS.filter((k) => (c.bounties?.[k] ?? 0) > 0);
  if (rounds.length === 0) return null;
  const won = c.bountiesWon ?? [];
  const row = (key: string, label: string, value: string) => (
    <View key={key} className="min-h-[36px] flex-row items-center justify-between gap-3 py-1">
      <Text variant="body-sm" className="min-w-0 flex-1">
        {label}
      </Text>
      <Text variant="body-sm" numeric>
        {value}
      </Text>
    </View>
  );
  return (
    <View testID={`bounties-${c.id}`} className="mt-3 bg-surface px-3 py-2">
      <Text variant="label-strong" className="mb-1">
        {bountyCopy.play}
      </Text>
      {rounds.map((k) => row(k, roundKeyName[k], formatInr(c.bounties?.[k] ?? 0)))}
      {won.length > 0 ? (
        <Text variant="label-strong" className="mb-1 mt-3">
          {bountyCopy.won}
        </Text>
      ) : null}
      {won.slice(0, 10).map((w) => row(w.entryId, `${w.name}, ${bountyCopy.wins(w.wins)}`, formatInr(w.amountPaise)))}
    </View>
  );
}

/** Completed tournaments: who won each category (each name opens the profile) and how each final went. */
function Results({ t }: { t: TournamentView }) {
  const router = useRouter();
  const people = useApiQuery('players', 'list', { limit: 100 });
  const finals = useApiQuery('matches', 'list', { tournamentId: t.id, status: 'completed', limit: 100 });
  const names = new Map((people.data?.items ?? []).map((p) => [p.id as string, p.name]));
  const finalOf = (categoryId: string) => finals.data?.items.find((m) => m.categoryId === categoryId && m.round.kind === 'final');

  return (
    <View testID="overview-results" className="mb-8">
      <SectionHead title={play.tournament.champions} />
      {t.champions.length === 0 ? (
        <Text variant="body" tone="muted">
          {play.tournament.noChampions}
        </Text>
      ) : (
        <View className="lg:flex-row lg:flex-wrap lg:gap-x-6">
          {t.champions.map((c) => {
            const category = t.categories.find((k) => k.id === c.categoryId);
            const final = finalOf(c.categoryId);
            const won = final?.result?.winner ?? 0;
            const loser = final ? final.sideNames[won === 0 ? 1 : 0] : null;
            return (
              <View key={c.categoryId} testID={`champion-${c.categoryId}`} className="border-b border-line py-3 lg:w-[47%]">
                <Text variant="overline" tone="muted" className="mb-2">
                  {category?.name ?? ''}
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {c.playerIds.map((id) => (
                    <Pressable
                      key={id}
                      role="link"
                      testID={`champion-player-${id}`}
                      accessibilityLabel={names.get(id) ?? id}
                      onPress={() => router.push(playerHref(id))}
                      className="min-h-touch flex-row items-center gap-2 rounded-pill border border-line pl-1 pr-4"
                    >
                      <Avatar name={names.get(id) ?? id} size="sm" />
                      <Text variant="label-strong">{names.get(id) ?? ''}</Text>
                    </Pressable>
                  ))}
                </View>
                {final && loser ? (
                  <View className="mt-2 flex-row flex-wrap items-center gap-x-2">
                    <Text variant="meta" tone="muted">
                      {`${play.tournament.finals}: ${play.tournament.finalLine(final.sideNames[won] ?? '', loser)}, ${(final.result?.games ?? []).map(([a, b]) => `${a}–${b}`).join(', ')}`}
                    </Text>
                    <TextLink label={play.tournament.openMatch} onPress={() => router.push(matchHref(final.id))} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** NEW-009: players who asked for a partner, by category; only when the organiser allows partner requests. */
function PartnersWanted({ t }: { t: TournamentView }) {
  const open = t.entryPhase === 'open' && t.type !== 'league';
  const form = useApiQuery('tournaments', 'getForm', { tournamentId: t.id }, { enabled: open });
  const allowed = form.data?.controls.allowsPartnerRequests === true;
  const list = useApiQuery('entries', 'listPartnerRequests', { tournamentId: t.id, limit: 100 }, { enabled: open && allowed });
  const items = list.data?.items ?? [];
  if (!open || !allowed || items.length === 0) return null;
  const byCategory = new Map<string, typeof items>();
  for (const r of items) byCategory.set(r.categoryName, [...(byCategory.get(r.categoryName) ?? []), r]);
  return (
    <View testID="partners-wanted" className="mb-8">
      <SectionHead title={play.tournament.partnersWanted} />
      <Text variant="body-sm" tone="muted" className="mb-3 max-w-[60ch]">
        {play.tournament.partnersWantedNote}
      </Text>
      {[...byCategory.entries()].map(([category, rows]) => (
        <View key={category} className="mb-3">
          <Text variant="overline" tone="muted" className="mb-1">
            {category}
          </Text>
          {rows.map((r, i) => (
            <View key={r.entryId} testID={`partner-request-${r.entryId}`} className={cx('min-h-[56px] flex-row items-center gap-3 py-2', i > 0 && 'border-t border-line-soft')}>
              <Avatar name={r.player.name} size="sm" />
              <View className="min-w-0 flex-1">
                <Text variant="body-strong">{r.player.name}</Text>
                <Text variant="meta" tone="muted">
                  {[r.area, play.tournament.rating(r.rating.toFixed(2))].filter(Boolean).join(', ')}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Overview({ t }: { t: TournamentView }) {
  return (
    <View testID="tab-overview">
      <PhoneMedia t={t} />
      {t.status === 'completed' ? <Results t={t} /> : null}
      <Facts t={t} />
      <PartnersWanted t={t} />
      <Categories t={t} />
      <Prizes t={t} />
      <Gallery t={t} />
    </View>
  );
}
