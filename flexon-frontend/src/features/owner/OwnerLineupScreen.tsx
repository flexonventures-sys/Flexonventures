/**
 * Pick lineup (OWN-007 to OWN-009): two eligible players for each tie match from the squad, with a counter.
 * Men's doubles offers the men, women's doubles the women, mixed doubles one man and one woman (audit
 * question 4); a player whose WhatsApp invite is not confirmed is listed but cannot be chosen (question 32).
 * Submitting needs the window open; it can be changed until the start and is hidden from the other team.
 */
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useApiMutation, type ApiFailure } from '@/api/hooks';
import { leagueUi, tierLabel, tierPlace } from '@/copy/league';
import { owner } from '@/copy/owner';
import { LineupErrorCodeSchema, TIER_IDS, tierNameOf, type LineupPicks, type TeamView, type Tier } from '@/contract';
import { formatTime } from '@/lib/format';
import { Button, Chip, Icon, Screen, Seg, Text, cx } from '@/ui';

import { TieCard } from './OwnerTieScreen';
import { OwnerGate } from './OwnerShell';
import { Failed, Loading, Notice, PageTitle } from './parts';
import { nowFrom, useLiveWindow, useOwnerTeam } from './useOwner';

/** `nameOf`: the league's name for a category (else its letter). */
type Spec = { id: string; name: string; players: number; category: 'mens' | 'womens' | 'mixed' | 'open' | 'veteran'; tiers?: readonly Tier[] | undefined; nameOf: (tier: Tier) => string };
const TIER_RANK = (t: Tier) => TIER_IDS.indexOf(t);
type Member = TeamView['squad'][number];

function PickChip({
  spec,
  member,
  picked,
  locked,
  onToggle,
}: {
  spec: Spec;
  member: Member;
  picked: boolean;
  locked: boolean;
  onToggle: () => void;
}) {
  const eligible = member.inviteStatus === 'confirmed';
  // Production: a tiered match shows each player's category; a veteran match marks veterans.
  const tag = spec.tiers ? (member.tier ? tierLabel(spec.nameOf(member.tier)) : leagueUi.noTier) : undefined;
  return (
    <Chip
      label={member.name}
      selected={picked}
      tick
      disabled={!eligible || locked}
      note={eligible ? tag : owner.lineup.notEligible}
      onPress={onToggle}
      testID={`pick-${spec.id}-${member.playerId}`}
    />
  );
}

function Block({
  spec,
  squad,
  picks,
  error,
  disabled,
  onToggle,
}: {
  spec: Spec;
  squad: readonly Member[];
  picks: readonly string[];
  error: string | null;
  disabled: boolean;
  onToggle: (spec: Spec, member: Member) => void;
}) {
  const full = picks.length === spec.players;
  // Only the locked chips dim: the counts and labels stay readable (4.5:1) while the window is shut.
  const chips = (members: readonly Member[]) => (
    <View className={cx('flex-row flex-wrap gap-2', disabled && 'opacity-60')}>
      {members.map((m) => (
        <PickChip
          key={m.playerId}
          spec={spec}
          member={m}
          picked={picks.includes(m.playerId)}
          locked={disabled}
          onToggle={() => onToggle(spec, m)}
        />
      ))}
    </View>
  );
  const men = squad.filter((m) => m.playsIn === 'mens');
  const women = squad.filter((m) => m.playsIn === 'womens');
  return (
    <View
      testID={`lineup-block-${spec.id}`}
      role="group"
      accessibilityLabel={spec.name}
      className="border-b border-line-soft pb-[18px] pt-4"
    >
      <View className="mb-2.5 flex-row items-center justify-between gap-2.5">
        <Text variant="card" heading={2} className="text-[25px] leading-[25px]">
          {spec.name}
        </Text>
        <View
          className="flex-row items-center gap-1"
          testID={`lineup-count-${spec.id}`}
          accessibilityLabel={`${spec.name}: ${owner.lineup.of(picks.length)}`}
        >
          {full ? <Icon name="tick" size={15} tone="ok" strokeWidth={3} /> : null}
          <Text variant="label-strong" tone={full ? 'ok' : 'muted'} numeric>
            {owner.lineup.of(picks.length, spec.players)}
          </Text>
        </View>
      </View>
      {spec.tiers ? (
        <Text variant="meta" tone="muted" className="mb-2" testID={`lineup-tiers-${spec.id}`}>
          {owner.lineup.tiers(tierPlace(spec.tiers.map(spec.nameOf)))}
        </Text>
      ) : null}
      {spec.category === 'mixed' ? (
        <View className="gap-2">
          <Text variant="meta-strong" tone="muted">
            {owner.lineup.oneMan}
          </Text>
          {chips(men)}
          <Text variant="meta-strong" tone="muted" className="mt-2">
            {owner.lineup.oneWoman}
          </Text>
          {chips(women)}
        </View>
      ) : (
        chips(
          spec.category === 'mens'
            ? men
            : spec.category === 'womens'
              ? women
              : spec.category === 'veteran'
                ? squad.filter((m) => m.isVeteran)
                : spec.tiers
                  ? // A player may play up into a stronger category's place, never down.
                    squad.filter((m) => m.tier && TIER_RANK(m.tier) >= Math.min(...(spec.tiers ?? []).map(TIER_RANK)))
                  : squad,
        )
      )}
      {error ? (
        <Text
          role="alert"
          variant="body-sm"
          tone="live"
          className="mt-2.5"
          testID={`lineup-error-${spec.id}`}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function OwnerLineupScreen() {
  return (
    <OwnerGate>
      <LineupView />
    </OwnerGate>
  );
}

function LineupView() {
  const router = useRouter();
  const { teamId, team, tournament, next } = useOwnerTeam();
  const submit = useApiMutation('teams', 'submitLineup');
  const refetchNext = next.refetch;
  const onBoundary = useCallback(() => void refetchNext(), [refetchNext]);
  const tie = next.data?.tie ?? null;
  const live = useLiveWindow(tie?.window, next.dataUpdatedAt, onBoundary);
  const [picks, setPicks] = useState<LineupPicks | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [trump, setTrump] = useState<string | null | undefined>(undefined);

  // Start from the submitted lineup when there is one (changing it), else empty.
  const submitted = next.data?.lineup?.picks ?? null;

  const league = tournament.data?.league ?? null;
  const specs: Spec[] = (league?.tieMatches ?? []).map((m) => ({ ...m, nameOf: (tier: Tier) => tierNameOf(league?.squadRules, tier) }));
  const trumpPoints = league?.points?.trump ?? 0;
  // Back to Next tie: the screen it came from when there is one, so the stack holds one Next tie.
  const back = () => (router.canGoBack() ? router.back() : router.replace('/owner/tie'));

  const head = (
    <Pressable
      role="link"
      accessibilityLabel={owner.lineup.back}
      onPress={back}
      testID="lineup-back"
      className="mt-4 min-h-touch flex-row items-center gap-1.5 self-start"
    >
      <Icon name="back" size={18} tone="muted" />
      <Text variant="label" tone="muted">
        {owner.lineup.back}
      </Text>
    </Pressable>
  );

  if (!teamId || team.isPending || next.isPending || tournament.isPending) {
    return (
      <Screen testID="owner-lineup" className="pb-16">
        {head}
        <Loading rows={4} />
      </Screen>
    );
  }
  if (team.isError || next.isError || tournament.isError) {
    return (
      <Screen testID="owner-lineup" className="pb-16">
        {head}
        <Failed
          error={team.error ?? next.error ?? tournament.error}
          onRetry={() => void Promise.all([team.refetch(), next.refetch(), tournament.refetch()])}
        />
      </Screen>
    );
  }
  if (!tie || !live) {
    return (
      <Screen testID="owner-lineup" className="pb-16">
        {head}
        <PageTitle title={owner.lineup.title} />
        <Text variant="body" tone="muted" testID="lineup-no-tie">
          {owner.lineup.noTie}
        </Text>
      </Screen>
    );
  }

  // Production: a league whose lineups are final once submitted locks the lineup after the first submit.
  const isFinal = !!league?.lineupFinal && next.data.lineup !== null && next.data.lineup.rejectedAt === null && next.data.lineup.clearedMatchIds.length === 0;
  const open = live.state === 'open' && !isFinal;
  const current = picks ?? submitted ?? {};
  const trumpNow = trump === undefined ? (next.data.lineup?.trumpMatchId ?? null) : trump;
  const squad = team.data.squad;
  const total = specs.reduce((n, s) => n + s.players, 0);
  const chosen = specs.reduce((n, s) => n + Math.min(s.players, (current[s.id] ?? []).length), 0);
  const left = total - chosen;
  const opponent =
    (tie.teamAId === team.data.id ? tie.teamB : tie.teamA)?.name ?? owner.fixtures.tbd;
  const start = formatTime(tie.startsAt);

  const toggle = (spec: Spec, member: Member) => {
    setFormError(null);
    const list = current[spec.id] ?? [];
    let error: string | null = null;
    let nextList = list;
    if (list.includes(member.playerId)) nextList = list.filter((id) => id !== member.playerId);
    else if (list.length >= spec.players) error = owner.lineup.full(spec.name);
    else if (
      spec.category === 'mixed' &&
      list.some((id) => squad.find((m) => m.playerId === id)?.playsIn === member.playsIn)
    )
      error = owner.lineup.mixedOne;
    else nextList = [...list, member.playerId];
    setErrors((e) => ({ ...e, [spec.id]: error ?? '' }));
    if (nextList !== list) setPicks({ ...current, [spec.id]: nextList });
  };

  const send = async () => {
    setFormError(null);
    setErrors({});
    try {
      await submit.mutateAsync({
        tieId: tie.id,
        teamId: team.data.id,
        picks: Object.fromEntries(specs.map((s) => [s.id, current[s.id] ?? []])),
        ...(trumpPoints > 0 ? { trumpMatchId: trumpNow } : {}),
      });
      back();
    } catch (e) {
      const failure = e as ApiFailure;
      if (failure.code === 'lineup_invalid' && (failure.params?.reason === 'final' || failure.params?.reason === 'trump')) {
        setFormError(failure.params.reason === 'final' ? leagueUi.lineupFinal : owner.lineup.trumpInvalid);
        void next.refetch();
      } else if (failure.code === 'lineup_invalid') {
        const spec = specs.find((s) => s.id === failure.field);
        const reason = LineupErrorCodeSchema.safeParse(failure.params?.reason);
        const message = owner.lineup.invalid(
          spec?.name ?? '',
          reason.success ? reason.data : 'not_in_squad',
        );
        if (spec) setErrors({ [spec.id]: message });
        setFormError(message);
      } else if (failure.code === 'window_closed') {
        setFormError(owner.lineup.windowClosed);
        void next.refetch();
      } else if (failure.code === 'forbidden') setFormError(owner.lineup.forbidden);
      else setFormError(owner.lineup.error);
    }
  };

  return (
    <View testID="owner-lineup" className="flex-1 bg-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 40 }}>
        <View className="w-full max-w-content self-center px-4 md:px-6 lg:px-8">
          {head}
          <View className="lg:flex-row lg:items-start lg:gap-12">
            <View className="hidden w-[440px] lg:flex">
              <TieCard
                tie={tie}
                teamId={team.data.id}
                live={live}
                hasLineup={next.data.lineup !== null}
                now={nowFrom(tie.window, next.dataUpdatedAt)}
              />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="title" heading={1} className="mt-1">
                {owner.lineup.title}
              </Text>
              <Text variant="body" tone="muted" className="mt-1" testID="lineup-rule">
                {[league?.onePlayerOneMatch ? leagueUi.onePlayerOneMatch : owner.lineup.rule, ...(league?.lineupFinal ? [leagueUi.lineupFinal] : [])].join(' ')}
              </Text>
              {!open ? (
                <View className="mt-4">
                  <Notice icon="lock" testID="lineup-closed">
                    {isFinal && live.state === 'open'
                      ? owner.lineup.final
                      : live.state === 'not_open'
                        ? owner.lineup.notOpen(formatTime(tie.window.opensAt))
                        : owner.lineup.closed}
                  </Notice>
                </View>
              ) : null}
              {specs.map((spec) => (
                <Block
                  key={spec.id}
                  spec={spec}
                  squad={squad}
                  picks={current[spec.id] ?? []}
                  error={errors[spec.id] || null}
                  disabled={!open}
                  onToggle={toggle}
                />
              ))}
              {trumpPoints > 0 ? (
                <View className="gap-1.5 border-b border-line-soft pb-[18px] pt-4" testID="lineup-trump">
                  <Text variant="card" heading={2} className="text-[25px] leading-[25px]">
                    {leagueUi.trump}
                  </Text>
                  <Text variant="meta" tone="muted">
                    {leagueUi.trumpHint}
                  </Text>
                  <View className={cx(!open && 'opacity-60')} pointerEvents={open ? 'auto' : 'none'}>
                    <Seg
                      testID="lineup-trump-seg"
                      accessibilityLabel={leagueUi.trump}
                      value={trumpNow ?? 'none'}
                      onChange={(v) => setTrump(v === 'none' ? null : v)}
                      options={[{ value: 'none', label: leagueUi.noTrump }, ...specs.filter((s) => s.players === 2).map((s) => ({ value: s.id, label: s.name }))]}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </ScrollView>
      <View className="border-t border-line bg-bg" testID="lineup-dock">
        <View className="w-full max-w-content flex-row items-center gap-3 self-center px-4 py-2.5 md:px-6 lg:px-8">
          <View className="min-w-0 flex-1" role="status">
            {formError ? (
              <Text variant="body-sm" tone="live" role="alert" testID="lineup-form-error">
                {formError}
              </Text>
            ) : (
              <>
                <Text variant="label-strong" testID="lineup-left">
                  {left > 0 ? owner.lineup.toGo(left) : owner.lineup.ready}
                </Text>
                <Text variant="meta" tone="muted">
                  {left > 0
                    ? owner.lineup.toGoNote(specs.length)
                    : owner.lineup.readyNote(opponent, start)}
                </Text>
              </>
            )}
          </View>
          <Button
            label={owner.lineup.submit}
            variant="primary"
            disabled={!open || left > 0}
            accessibilityHint={left > 0 ? owner.lineup.toGo(left) : undefined}
            loading={submit.isPending}
            onPress={() => void send()}
            testID="lineup-submit"
          />
        </View>
      </View>
    </View>
  );
}
