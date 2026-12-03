/**
 * Today (ORG-003, ORG-004, ORG-070, NEW-013 to NEW-016): the day's tiles, the court board with every court at
 * once, "Needs you", "Up next" with one action to start on a free court and who has checked in, "Later today",
 * check-in and the activity log. The board follows the chosen tournament: a court busy with another event
 * says so. Phones stack it; from 1024 px the board and the log sit beside a column of Needs you and Up next,
 * with the tournament choice on the title row so all four courts fit a 900 px screen.
 */
import { useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { useApiMutation, useApiQuery, useChannel, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatTime } from '@/lib/format';
import { breakpoints } from '@/theme';
import { Badge, Button, CourtCard, Empty, KV, Row, Screen, SectionHead, Seg, Text, TextLink, type CourtCardProps, type IconName, useHydrated } from '@/ui';

import { ActivityLogSection } from './ActivityLog';
import { CheckInSheet } from './CheckInSheet';
import { categoryLine, games, isDecided, sideNames, startOffers, versus, type CourtBoard, type DayBoard, type MatchView, type NeedsYouItem } from './model';
import { Loadable, useNotice } from './parts';

const UP_NEXT = 5;

export const scorerHref = (court: number, matchId: string): Href => `/ref/court/${court}?from=${encodeURIComponent(`/organiser/match/${matchId}`)}` as Href;
const matchHref = (id: string): Href => `/organiser/match/${id}` as Href;

function timeParts(instant: string): { value: string; unit: string } {
  const [value = '', unit = ''] = formatTime(instant).split(' ');
  return { value, unit };
}

/** ORG-070: who of a match not started has checked in at the desk. */
export function presenceText(m: MatchView): string {
  const [a, b] = sideNames(m);
  if (m.checkIn[0] && m.checkIn[1]) return orgOps.match.ready;
  return [a, b].map((name, i) => `${name}: ${m.checkIn[i] ? orgOps.match.checkIn.here : orgOps.match.checkIn.notHere}`).join('. ');
}

function cardOf(c: CourtBoard, tournamentId: string | null, go: (href: Href) => void, start: (m: MatchView, court: number) => void): CourtCardProps {
  const base = { court: c.court, referee: c.refereeName, testID: `court-${c.court}` };
  const stream = c.hasStream ? orgOps.court.stream : orgOps.court.noStream;
  const other = c.match && tournamentId && c.match.tournamentId !== tournamentId ? c.match : null;
  if (other) {
    // The court is busy with another event: say which, and keep Manage, but no score of another tournament.
    return { ...base, state: 'free', statusLabel: orgOps.court.inUse, category: orgOps.court.otherEvent(other.tournamentName, categoryLine(other)), note: stream, onManage: () => go(matchHref(other.id)) };
  }
  const nextOwn = c.next && (!tournamentId || c.next.tournamentId === tournamentId) ? c.next : null;
  if (c.state === 'free' || c.state === 'called') {
    const m = c.state === 'called' ? c.match : nextOwn;
    if (!m) return { ...base, state: 'free', category: orgOps.court.nothing, note: stream };
    const [a, b] = sideNames(m);
    const decided = m.sides.every((s) => s.entryId !== null);
    const presence = decided ? presenceText(m) : null;
    return {
      ...base,
      state: 'free',
      statusLabel: c.state === 'called' ? orgOps.court.called : undefined,
      statusTone: c.state === 'called' ? 'open' : undefined,
      category: categoryLine(m),
      note: [c.state === 'called' && m.calledAt ? `${orgOps.court.calledAt(formatTime(m.calledAt))}.` : null, presence, stream].filter(Boolean).join('\n'),
      next: { time: formatTime(m.scheduledAt), a, b },
      startLabel: orgOps.court.start,
      onStart: decided ? () => start(m, c.court) : undefined,
      onManage: () => go(matchHref(m.id)),
    };
  }
  const m = c.match;
  if (!m) return { ...base, state: 'free', category: orgOps.court.nothing, note: stream };
  const [a, b] = sideNames(m);
  const played = c.elapsedSeconds === null ? null : Math.floor(c.elapsedSeconds / 60);
  const over = played !== null && played > m.plannedMinutes;
  const offline = c.referee.state === 'offline';
  const awaiting = c.state === 'awaiting_confirm';
  const suspended = m.status === 'suspended' && m.suspension ? m.suspension : null;
  const problem = suspended
    ? orgOps.court.suspendedWhy(suspended.reason)
    : offline
      ? orgOps.court.offline(c.referee.queuedCount)
      : over && !awaiting
        ? orgOps.court.overBy(played - m.plannedMinutes)
        : undefined;
  return {
    ...base,
    state: problem ? 'problem' : 'live',
    statusLabel: suspended ? orgOps.court.suspended : awaiting ? orgOps.court.awaiting : undefined,
    category: categoryLine(m),
    refereeOnline: !offline,
    note: played === null ? stream : over ? `${stream}, ${orgOps.court.overBy(played - m.plannedMinutes).toLowerCase()}` : `${stream}, ${orgOps.court.minutes(played, m.plannedMinutes)}`,
    elapsed: c.elapsedSeconds === null ? undefined : c.elapsedSeconds / 60 / m.plannedMinutes,
    problem,
    score: awaiting
      ? { a, b, state: 'final', games: games(m.score.games), points: { a: m.score.gamesWon[0], b: m.score.gamesWon[1] }, winner: m.score.winner === null ? null : m.score.winner === 0 ? 'a' : 'b' }
      : { a, b, state: 'live', games: games(m.score.games), points: { a: m.score.points[0], b: m.score.points[1] }, serving: m.score.server === 0 ? 'a' : 'b' },
    onScore: () => go(scorerHref(c.court, m.id)),
    onManage: () => go(matchHref(m.id)),
  };
}

function needsRow(item: NeedsYouItem): { key: string; title: string; meta: string; icon: IconName; attention: boolean; href: Href } {
  switch (item.kind) {
    case 'entry_review':
      return { key: item.id, title: orgOps.needs.reviews(1), meta: orgOps.needs.reviewsMeta, icon: 'money', attention: true, href: '/organiser/entries' };
    case 'partner_hold_ended':
      return { key: item.id, title: orgOps.needs.hold(item.names.join(', ')), meta: orgOps.needs.holdMeta, icon: 'user', attention: false, href: '/organiser/entries' };
    case 'referee_offline':
      return { key: item.id, title: orgOps.needs.offline(item.court, item.refereeName), meta: orgOps.needs.offlineMeta(item.queuedCount), icon: 'nowifi', attention: true, href: item.matchId ? matchHref(item.matchId) : '/organiser/setup/courts' };
    case 'court_idle':
      return { key: item.id, title: orgOps.needs.idle(item.court), meta: orgOps.needs.idleMeta, icon: 'time', attention: false, href: item.nextMatchId ? matchHref(item.nextMatchId) : '/organiser/today' };
    case 'lineup_missing':
      return { key: item.id, title: orgOps.needs.lineup(item.teamName), meta: orgOps.needs.lineupMeta(formatTime(item.startsAt)), icon: 'users', attention: false, href: '/organiser/entries' };
    case 'walkover_available':
    case 'game_forfeit_available':
      return { key: item.id, title: `${orgOps.needs.gameForfeit}: ${item.matchId}`, meta: orgOps.needs.forfeitMeta(item.court), icon: 'warn', attention: true, href: matchHref(item.matchId) };
    case 'match_forfeit_available':
      return { key: item.id, title: `${orgOps.needs.matchForfeit}: ${item.matchId}`, meta: orgOps.needs.forfeitMeta(item.court), icon: 'warn', attention: true, href: matchHref(item.matchId) };
  }
}

type PinLockout = { court: number; failedToday: number; lockedUntil: string | null };

function NeedsYou({ items, lockouts, go }: { items: DayBoard['needsYou']; lockouts: PinLockout[]; go: (href: Href) => void }) {
  const reviews = items.filter((i) => i.kind === 'entry_review');
  const rows = [
    // SEC-03: a court's PIN locked by wrong tries; a new PIN in Setup unlocks it.
    ...lockouts.map((l) => ({
      key: `pin_lockout:${l.court}`,
      title: orgOps.needs.pinLocked(l.court),
      meta: orgOps.needs.pinLockedMeta(l.lockedUntil ? formatTime(l.lockedUntil) : null, l.failedToday),
      icon: 'lock' as IconName,
      attention: true,
      href: '/organiser/setup/courts' as Href,
    })),
    ...items.filter((i) => i.kind !== 'entry_review').map(needsRow),
  ];
  if (reviews.length > 0) rows.unshift({ key: 'reviews', title: orgOps.needs.reviews(reviews.length), meta: orgOps.needs.reviewsMeta, icon: 'money', attention: true, href: '/organiser/entries' });
  return (
    <View testID="needs-you">
      <SectionHead title={orgOps.needs.title} trailing={<Badge count={rows.length} size="md" accessibilityLabel={`${rows.length}`} />} />
      <View className="border-t border-line">
        {rows.length === 0 ? (
          <View className="pt-3">
            <Empty icon="tick" message={orgOps.needs.empty} testID="needs-empty" />
          </View>
        ) : (
          rows.map((r) => <Row key={r.key} title={r.title} meta={r.meta} icon={r.icon} attention={r.attention} onPress={() => go(r.href)} testID={`needs-${r.key}`} />)
        )}
      </View>
    </View>
  );
}

function MatchLine({ m, onOpen, action }: { m: MatchView; onOpen: () => void; action?: React.ReactNode }) {
  const [a, b] = sideNames(m);
  const t = timeParts(m.scheduledAt);
  return (
    <View testID={`queue-${m.id}`} className="border-b border-line py-3">
      <Pressable role="link" accessibilityLabel={`${versus(m)}, ${formatTime(m.scheduledAt)}, Court ${m.court}`} onPress={onOpen} className="min-h-[44px] flex-row items-start gap-3">
        <View className="min-w-0 flex-1">
          <Text variant="meta" tone="muted" numberOfLines={1}>
            <Text variant="meta-strong">{`Court ${m.court}  `}</Text>
            {categoryLine(m)}
          </Text>
          <Text variant="body" className="mt-1">
            {`${a}\n${b}`}
          </Text>
          {isDecided(m) ? (
            <Text variant="meta" tone={m.checkIn[0] && m.checkIn[1] ? 'ok' : 'muted'} className="mt-1" testID={`presence-${m.id}`}>
              {presenceText(m)}
            </Text>
          ) : null}
        </View>
        <Text variant="display-md" className="text-[28px] leading-[30px]">
          {t.value}
          <Text variant="display-2xs" tone="muted">{` ${t.unit}`}</Text>
        </Text>
      </Pressable>
      {action ? <View className="mt-2">{action}</View> : null}
    </View>
  );
}

export function TodayScreen() {
  const router = useRouter();
  const go = (href: Href) => router.navigate(href);
  const [tournamentId, setTournamentId] = useState<string | null>(null);
  const board = useApiQuery('organiser', 'getDayBoard', tournamentId ? { tournamentId } : {}, { refetchInterval: 15_000 });
  const startMatch = useApiMutation('matches', 'start');
  const [starting, setStarting] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<{ matchId: string; message: string } | null>(null);
  const [checkIn, setCheckIn] = useState(false);
  const [lockouts, setLockouts] = useState<PinLockout[]>([]);
  const onOrganiserEvent = useCallback((event: { type: string } & Partial<PinLockout>) => {
    if (event.type !== 'pin_lockout' || typeof event.court !== 'number') return;
    const lock: PinLockout = { court: event.court, failedToday: event.failedToday ?? 0, lockedUntil: event.lockedUntil ?? null };
    setLockouts((list) => [lock, ...list.filter((l) => l.court !== lock.court)]);
  }, []);
  useChannel('organiser:today', onOrganiserEvent);
  const notice = useNotice();
  const d = board.data;

  const start = async (m: MatchView, court: number) => {
    setStarting(m.id);
    setRefusal(null);
    try {
      await startMatch.mutateAsync({ matchId: m.id, firstServer: 0, ...(court !== m.court ? { court } : {}) });
      notice.show(orgOps.upNext.started(court));
    } catch (e) {
      setRefusal({ matchId: m.id, message: (e as ApiFailure).message });
    } finally {
      setStarting(null);
    }
  };

  const chosen = d?.tournaments.find((t) => t.tournamentId === d.tournamentId);
  const own = (c: CourtBoard) => !c.match || !d?.tournamentId || c.match.tournamentId === d.tournamentId;
  const live = d?.courts.filter((c) => own(c) && (c.state === 'live' || c.state === 'awaiting_confirm')).length ?? 0;
  const free = d?.courts.filter((c) => c.state === 'free').length ?? 0;
  const offers = d ? startOffers(d.courts, d.upNext) : new Map<string, number>();
  const onCards = new Set(d?.courts.flatMap((c) => [c.match?.id, c.state === 'free' ? c.next?.id : undefined]).filter(Boolean));
  const upNext = d?.upNext.slice(0, UP_NEXT) ?? [];
  const later = d?.upNext.slice(UP_NEXT).filter((m) => !onCards.has(m.id)) ?? [];
  const next = d?.summary.nextStart ? timeParts(d.summary.nextStart) : null;
  const rows: CourtBoard[][] = [];
  for (let i = 0; i < (d?.courts.length ?? 0); i += 2) rows.push(d?.courts.slice(i, i + 2) ?? []);
  const { width } = useWindowDimensions();
  const wide = useHydrated() && width >= breakpoints.lg;
  const choice =
    d && d.tournaments.length > 1 ? (
      <Seg
        options={d.tournaments.map((t) => ({ value: t.tournamentId as string, label: t.name }))}
        value={(d.tournamentId ?? '') as string}
        onChange={(v) => setTournamentId(v)}
        accessibilityLabel={orgOps.today.tournament}
        testID="today-tournament"
      />
    ) : null;

  return (
    <View className="flex-1">
      <Screen testID="today-screen" className="pb-16 pt-6 lg:pt-6">
        <View className="flex-row flex-wrap items-end justify-between gap-3">
          <View className="min-w-0 flex-shrink">
            <Text variant="title" heading={1} className="lg:text-[46px] lg:leading-[44px]">
              {orgOps.today.title}
            </Text>
            <Text variant="body" tone="muted" className="mt-1" testID="today-subtitle">
              {chosen ? orgOps.today.subtitle(chosen.name, chosen.day) : ' '}
            </Text>
          </View>
          <View className="flex-row flex-wrap items-center gap-3">
            {wide && choice ? <View className="w-[520px]">{choice}</View> : null}
            {d?.tournamentId ? <Button label={orgOps.checkIn.open} icon="tick" variant="outline" size="sm" onPress={() => setCheckIn(true)} testID="today-checkin" /> : null}
          </View>
        </View>

        <Loadable isPending={board.isPending} error={board.error} onRetry={() => void board.refetch()} loading={orgOps.today.loading} failed={orgOps.today.error} testID="today">
          {d ? (
            <>
              {!wide && choice ? <View className="mt-4 max-w-[560px]">{choice}</View> : null}
              <View className="mt-4">
                <KV
                  testID="today-tiles"
                  items={[
                    { label: orgOps.today.played, value: d.summary.played, unit: orgOps.today.of(d.summary.total), rolling: true },
                    { label: orgOps.today.onCourt, value: live, unit: orgOps.today.of(d.courts.length), rolling: true },
                    next ? { label: orgOps.today.nextStart, value: next.value, unit: next.unit } : { label: orgOps.today.nextStart, value: orgOps.today.none },
                    { label: orgOps.today.schedule, value: d.summary.onTime ? orgOps.today.onTime : orgOps.today.late(d.summary.lateMinutes), tone: d.summary.onTime ? 'ok' : 'warn' },
                  ]}
                />
              </View>

              <View className="mt-8 gap-8 lg:mt-5 lg:flex-row">
                <View className="min-w-0 lg:flex-1">
                  <SectionHead
                    title={orgOps.today.courts}
                    trailing={
                      <View className="flex-row items-center gap-4">
                        <Text variant="meta" tone="muted">
                          {orgOps.today.courtsNote(live, free)}
                        </Text>
                        <TextLink label={orgOps.today.venueBoard} onPress={() => go('/organiser/board' as Href)} testID="today-board" />
                      </View>
                    }
                  />
                  <View testID="court-board" className="gap-2 lg:gap-3">
                    {rows.map((row) => (
                      <View key={row.map((c) => c.court).join('-')} className="flex-row gap-2 lg:gap-3">
                        {row.map((c) => (
                          <CourtCard key={c.court} {...cardOf(c, d.tournamentId, go, (m, court) => void start(m, court))} />
                        ))}
                        {row.length === 1 ? <View className="min-w-0 flex-1" /> : null}
                      </View>
                    ))}
                  </View>
                  {wide ? <ActivityLogSection day={d.date} /> : null}
                </View>

                <View className="gap-8 lg:w-[360px] xl:w-[380px]">
                  <NeedsYou items={d.needsYou} lockouts={lockouts} go={go} />
                  <View testID="up-next">
                    <SectionHead title={orgOps.upNext.title} />
                    <View className="border-t border-line">
                      {upNext.length === 0 ? (
                        <View className="pt-3">
                          <Empty icon="cal" message={orgOps.upNext.empty} />
                        </View>
                      ) : (
                        upNext.map((m) => {
                          const court = offers.get(m.id);
                          const undecided = !m.sides.every((s) => s.entryId !== null);
                          return (
                            <MatchLine
                              key={m.id}
                              m={m}
                              onOpen={() => go(matchHref(m.id))}
                              action={
                                <>
                                  {court !== undefined ? (
                                    <Button
                                      label={orgOps.court.startOn(court)}
                                      variant="yellow"
                                      size="sm"
                                      loading={starting === m.id}
                                      onPress={() => void start(m, court)}
                                      testID={`start-${m.id}`}
                                    />
                                  ) : undecided ? (
                                    <Text variant="meta" tone="muted">
                                      {orgOps.upNext.undecided}
                                    </Text>
                                  ) : null}
                                  {refusal?.matchId === m.id ? (
                                    <Text variant="label" tone="live" role="alert" className="mt-1" testID={`start-error-${m.id}`}>
                                      {refusal.message}
                                    </Text>
                                  ) : null}
                                </>
                              }
                            />
                          );
                        })
                      )}
                    </View>
                  </View>
                  {later.length > 0 ? (
                    <View testID="later-today">
                      <SectionHead title={orgOps.upNext.later} level={3} />
                      <View className="border-t border-line">
                        {later.map((m) => (
                          <MatchLine key={m.id} m={m} onOpen={() => go(matchHref(m.id))} />
                        ))}
                      </View>
                    </View>
                  ) : null}
                  {wide ? null : <ActivityLogSection day={d.date} />}
                </View>
              </View>
            </>
          ) : null}
        </Loadable>
      </Screen>
      {checkIn && d?.tournamentId ? <CheckInSheet tournamentId={d.tournamentId} date={d.date} visible onClose={() => setCheckIn(false)} /> : null}
      {notice.view}
    </View>
  );
}
