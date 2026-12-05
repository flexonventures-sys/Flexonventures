/**
 * Match control (ORG-005 to ORG-010, ORG-066): the sides, court, time and referee; the four status steps
 * (Scheduled, Called, Live, Completed); the score; the actions the status allows; the late-arrival notice
 * counted from the call; and the match's history. Two panes from 1024 px: control beside history.
 */
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatTime } from '@/lib/format';
import { Button, Empty, Icon, ScoreLines, Screen, SectionHead, Steps, Tag, Text, TextLink, useHydrated } from '@/ui';

import { MoveSheet, CorrectSheet, ExtendSheet, ForfeitSheet, StartSheet, SuspendSheet } from './MatchSheets';
import { categoryLine, games, gamesText, sideNames, versus, type MatchView } from './model';
import { Actions, AuditRows, Loadable, useNotice } from './parts';
import { scorerHref } from './TodayScreen';

type SheetName = 'start' | 'move' | 'forfeit' | 'correct' | 'suspend' | 'extend' | null;
const STEP_OF = { scheduled: 0, called: 1, live: 2, suspended: 2, completed: 3 } as const;

function ScoreBlock({ m }: { m: MatchView }) {
  const [a, b] = sideNames(m);
  if (m.status === 'scheduled' || m.status === 'called') return <ScoreLines a={a} b={b} state="next" nextTime={formatTime(m.scheduledAt)} size="row" testID="match-score" />;
  if (m.status === 'completed') {
    const r = m.result;
    const list = r?.games ?? m.score.games;
    const won = r?.gamesWon ?? m.score.gamesWon;
    const w = r?.winner ?? m.score.winner;
    return <ScoreLines a={a} b={b} state="final" games={games(list)} points={{ a: won[0], b: won[1] }} winner={w === null ? null : w === 0 ? 'a' : 'b'} size="row" testID="match-score" />;
  }
  return <ScoreLines a={a} b={b} state="live" games={games(m.score.games)} points={{ a: m.score.points[0], b: m.score.points[1] }} serving={m.score.server === 0 ? 'a' : 'b'} size="row" testID="match-score" />;
}

/** ORG-070: who has checked in at the desk today, until the match starts. */
function CheckInLine({ m }: { m: MatchView }) {
  if (m.status !== 'scheduled' && m.status !== 'called') return null;
  const [a, b] = sideNames(m);
  const ready = m.checkIn[0] && m.checkIn[1];
  return (
    <View className="flex-row flex-wrap items-center gap-2" testID="match-checkin">
      {ready ? (
        <Tag label={orgOps.match.ready} tone="ok" testID="match-ready" />
      ) : (
        ([a, b] as const).map((name, i) => <Tag key={i} label={`${name}: ${m.checkIn[i] ? orgOps.match.checkIn.here : orgOps.match.checkIn.notHere}`} tone={m.checkIn[i] ? 'ok' : 'line'} testID={`match-checkin-${i}`} />)
      )}
    </View>
  );
}

function ForfeitNotice({ m }: { m: MatchView }) {
  const f = m.forfeit;
  if (m.status !== 'called' || !f) return null;
  const now = f.available !== 'none';
  const text =
    f.available === 'match_forfeit'
      ? orgOps.match.matchForfeitNow
      : f.available === 'game_forfeit'
        ? orgOps.match.gameForfeitNow
        : f.gameForfeitAt
          ? orgOps.match.forfeitIn(formatTime(f.gameForfeitAt))
          : orgOps.match.matchForfeitIn(formatTime(f.matchForfeitAt));
  return (
    <View testID="forfeit-notice" role={now ? 'alert' : undefined} className={now ? 'flex-row items-center gap-2.5 bg-ball px-4 py-3' : 'flex-row items-center gap-2.5 bg-surface px-4 py-3'}>
      <Icon name={now ? 'warn' : 'time'} size={18} tone={now ? 'on-ball' : 'muted'} />
      <Text variant="body-strong" tone={now ? 'on-ball' : 'default'} testID={now ? 'forfeit-available' : 'forfeit-later'} className="min-w-0 flex-1">
        {text}
      </Text>
    </View>
  );
}

export function MatchControlScreen() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ id?: string }>();
  const matchId = hydrated && typeof params.id === 'string' ? params.id : '';
  const query = useApiQuery('matches', 'get', { matchId }, { enabled: Boolean(matchId), refetchInterval: 15_000, retry: (n, e) => e.code !== 'not_found' && n < 2 });
  const history = useApiQuery('audit', 'list', { matchId, limit: 100 }, { enabled: Boolean(matchId) });
  const call = useApiMutation('matches', 'call');
  const resume = useApiMutation('matches', 'resume');
  const [sheet, setSheet] = useState<SheetName>(null);
  const [error, setError] = useState<string | null>(null);
  const notice = useNotice();
  const m = query.data;

  const doCall = async () => {
    setError(null);
    try {
      await call.mutateAsync({ matchId });
    } catch (e) {
      setError((e as ApiFailure).message);
    }
  };
  const doResume = async () => {
    setError(null);
    try {
      await resume.mutateAsync({ matchId });
      notice.show(orgOps.match.resumed);
    } catch (e) {
      setError((e as ApiFailure).message);
    }
  };

  if (query.error?.code === 'not_found') {
    return (
      <Screen testID="match-not-found" className="pb-16 pt-6">
        <TextLink label={orgOps.match.back} onPress={() => router.navigate('/organiser/today')} />
        <View className="mt-4">
          <Empty icon="search" message={orgOps.match.notFound} actionLabel={orgOps.match.back} onAction={() => router.navigate('/organiser/today')} />
        </View>
      </Screen>
    );
  }

  const status = m?.status;
  const statusText = !m
    ? ''
    : m.status === 'called' && m.calledAt
      ? orgOps.match.calledAt(formatTime(m.calledAt))
      : m.status === 'suspended' && m.suspension
        ? orgOps.match.suspended(formatTime(m.suspension.at), m.suspension.reason)
        : orgOps.match.status[m.status];
  const result = m?.result;

  return (
    <View className="flex-1">
      <Screen testID="match-control" className="pb-16 pt-4 lg:pt-6">
        <View className="self-start">
          <Button label={orgOps.match.back} icon="back" variant="ghost" size="sm" onPress={() => router.replace('/organiser/today')} testID="match-back" />
        </View>
        <Loadable isPending={!m && !query.error} error={query.error} onRetry={() => void query.refetch()} loading={orgOps.match.loading} failed={orgOps.match.error} testID="match">
          {m ? (
            <View className="mt-2 gap-8 lg:flex-row">
              <View className="min-w-0 gap-5 lg:flex-1">
                <View className="gap-1">
                  <Text variant="meta-strong" tone="muted" testID="match-tournament">
                    {m.tournamentName}
                  </Text>
                  <Text variant="title" heading={1} testID="match-title" className="text-[34px] leading-[36px] md:text-[44px] md:leading-[46px]">
                    {versus(m)}
                  </Text>
                  <Text variant="body" tone="muted" testID="match-meta">
                    {`${categoryLine(m)} · ${orgOps.match.court(m.court)} · ${formatTime(m.scheduledAt)} · ${orgOps.match.referee} ${m.refereeName ?? orgOps.match.noReferee}`}
                  </Text>
                  {m.movedFrom ? (
                    <Text variant="meta" tone="muted" testID="match-moved">
                      {orgOps.match.movedFrom(formatTime(m.movedFrom.scheduledAt), m.movedFrom.court)}
                    </Text>
                  ) : null}
                </View>

                <View className="gap-2">
                  <Text variant="body-strong" role="status" testID="match-status">
                    {statusText}
                  </Text>
                  <Steps
                    testID="match-steps"
                    current={STEP_OF[m.status]}
                    steps={[
                      { title: orgOps.match.steps.scheduled, detail: orgOps.match.stepDetail.scheduled },
                      { title: orgOps.match.steps.called, detail: m.calledAt ? orgOps.match.stepDetail.called(formatTime(m.calledAt)) : undefined },
                      { title: orgOps.match.steps.live, detail: m.status === 'suspended' ? orgOps.match.stepDetail.suspended : orgOps.match.stepDetail.live },
                      { title: orgOps.match.steps.completed, detail: orgOps.match.stepDetail.completed },
                    ]}
                  />
                </View>

                <View className="bg-surface px-4 py-3">
                  <ScoreBlock m={m} />
                  {result ? (
                    <View className="mt-2 flex-row flex-wrap items-center gap-2" testID="match-result">
                      <Text variant="body-strong">{`${orgOps.match.winner(sideNames(m)[result.winner])} ${gamesText(result.games)}`}</Text>
                      {result.outcome && result.outcome !== 'played' ? <Tag label={orgOps.match.outcome[result.outcome]} tone="open" testID="match-outcome" /> : result.walkover ? <Tag label={orgOps.match.outcome.walkover} tone="open" /> : null}
                      {m.corrections.length ? <Tag label={orgOps.match.corrected(m.corrections.length)} tone="line" /> : null}
                    </View>
                  ) : null}
                </View>

                <CheckInLine m={m} />
                <ForfeitNotice m={m} />

                <View className="gap-2">
                  <Text variant="label-strong" tone="muted" heading={2}>
                    {orgOps.match.actions}
                  </Text>
                  <Actions testID="match-actions">
                    {status === 'scheduled' ? <Button label={orgOps.match.call} variant="outline" loading={call.isPending} onPress={() => void doCall()} testID="action-call" /> : null}
                    {status === 'scheduled' || status === 'called' ? <Button label={orgOps.match.start} variant="yellow" onPress={() => setSheet('start')} testID="action-start" /> : null}
                    {status === 'live' ? <Button label={orgOps.match.score} variant="yellow" onPress={() => router.navigate(scorerHref(m.court, m.id))} testID="action-score" /> : null}
                    {status === 'suspended' ? <Button label={orgOps.match.resume} variant="yellow" loading={resume.isPending} onPress={() => void doResume()} testID="action-resume" /> : null}
                    {status === 'live' ? <Button label={orgOps.match.suspend} variant="outline" onPress={() => setSheet('suspend')} testID="action-suspend" /> : null}
                    {status === 'called' ? <Button label={orgOps.match.extend} variant="outline" onPress={() => setSheet('extend')} testID="action-extend" /> : null}
                    {status !== 'completed' ? <Button label={orgOps.match.move} variant="outline" onPress={() => setSheet('move')} testID="action-move" /> : null}
                    {status !== 'completed' && status !== 'suspended' ? (
                      <Button label={orgOps.match.forfeit} variant={m.forfeit && m.forfeit.available !== 'none' ? 'danger' : 'outline'} onPress={() => setSheet('forfeit')} testID="action-forfeit" />
                    ) : null}
                    {status === 'completed' ? <Button label={orgOps.match.correct} variant="outline" onPress={() => setSheet('correct')} testID="action-correct" /> : null}
                  </Actions>
                  {error ? (
                    <Text variant="label" tone="live" role="alert" testID="action-error">
                      {error}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View className="lg:w-[380px] xl:w-[420px]" testID="match-history">
                <SectionHead title={orgOps.match.history} />
                <Loadable isPending={history.isPending} error={history.error} onRetry={() => void history.refetch()} loading={orgOps.match.loading} failed={orgOps.match.error}>
                  <AuditRows items={history.data?.items ?? []} empty={orgOps.match.historyEmpty} testID="history-rows" />
                </Loadable>
              </View>

              {sheet === 'start' ? (
                <StartSheet
                  match={m}
                  visible
                  onClose={() => setSheet(null)}
                  onStarted={(after) => {
                    setSheet(null);
                    router.navigate(scorerHref(after.court, after.id) as Href);
                  }}
                />
              ) : null}
              {sheet === 'move' ? (
                <MoveSheet
                  match={m}
                  visible
                  onClose={() => setSheet(null)}
                  onMoved={(after) => {
                    setSheet(null);
                    notice.show(orgOps.move.done(formatTime(after.scheduledAt), after.court));
                  }}
                />
              ) : null}
              {sheet === 'forfeit' ? <ForfeitSheet match={m} visible onClose={() => setSheet(null)} onDone={() => setSheet(null)} /> : null}
              {sheet === 'suspend' ? (
                <SuspendSheet
                  match={m}
                  visible
                  onClose={() => setSheet(null)}
                  onDone={() => {
                    setSheet(null);
                    notice.show(orgOps.match.suspendedDone);
                  }}
                />
              ) : null}
              {sheet === 'extend' ? (
                <ExtendSheet
                  match={m}
                  visible
                  onClose={() => setSheet(null)}
                  onDone={(after) => {
                    setSheet(null);
                    notice.show(orgOps.match.extended(after.callExtendedMinutes));
                  }}
                />
              ) : null}
              {sheet === 'correct' ? <CorrectSheet match={m} visible onClose={() => setSheet(null)} onDone={() => setSheet(null)} /> : null}
            </View>
          ) : null}
        </Loadable>
      </Screen>
      {notice.view}
    </View>
  );
}
