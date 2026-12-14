/**
 * The tournament Overview: the six steps with a button on the next one only (ORG-023), reopen entries (ORG-057),
 * results and champions (ORG-025), the set-up editable after publishing (ORG-024), photos (ORG-062), duplicate,
 * export (ORG-073), history (ORG-069), postpone and cancel (ORG-076). After Publish it opens with the
 * "Registration is open" block (ORG-061).
 */
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';

import { ApiFailure, useApi, useApiMutation, useApiQuery, type OutputOf } from '@/api/hooks';
import { oc } from '@/copy/organiser-create';
import { sportNames } from '@/copy/sports';
import { formatDate, formatDateRange } from '@/lib/format';
import { Button, DateField, Icon, Text, cx } from '@/ui';

import { entriesCsv } from './csv';
import { HistorySheet } from './HistorySheet';
import {
  AnnouncementSheet,
  CancelSheet,
  RemoveSheet,
  CategoriesSheet,
  ConfirmSheet,
  PhotosSheet,
  PostponeSheet,
  SetupSheet,
} from './OverviewSheets';
import { Heading, Note, Panel, useNotice } from './parts';
import { RegistrationLinks } from './RegistrationLinks';
import { scoringLines, stageText } from './summary';
import { download } from './web';

type TournamentView = OutputOf<'tournaments', 'get'>;
type StepKey = TournamentView['progress']['steps'][number]['key'];
type Sheet =
  | 'close'
  | 'reopen'
  | 'results'
  | 'setup'
  | 'categories'
  | 'photos'
  | 'history'
  | 'announce'
  | 'postpone'
  | 'cancel'
  | 'remove'
  | null;

const failOf = (e: unknown) => (e instanceof ApiFailure ? e : null);

function StepRow({
  n,
  label,
  state,
  detail,
  action,
  testID,
}: {
  n: number;
  label: string;
  state: 'done' | 'current' | 'todo';
  detail?: string;
  action?: React.ReactNode;
  testID: string;
}) {
  return (
    <View
      testID={testID}
      role="listitem"
      accessibilityLabel={`${label}, ${state === 'done' ? 'done' : state === 'current' ? 'next step' : 'to do'}`}
      className="min-h-[60px] flex-row items-center gap-3.5 border-b border-line py-3"
    >
      <View
        className={cx(
          'h-[30px] w-[30px] items-center justify-center rounded-full',
          state === 'done'
            ? 'bg-ok-fill'
            : state === 'current'
              ? 'bg-ball'
              : 'border-control border-line',
        )}
      >
        {state === 'done' ? (
          <Icon name="tick" size={16} tone="on-ok" />
        ) : (
          <Text variant="display-xs" tone={state === 'current' ? 'on-ball' : 'muted'}>
            {String(n)}
          </Text>
        )}
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="body-strong" tone={state === 'todo' ? 'muted' : 'default'}>
          {label}
        </Text>
        {detail ? (
          <Text testID={`${testID}-detail`} variant="meta" tone="muted" numeric>
            {detail}
          </Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}

function SummaryRow({ label, lines, testID }: { label: string; lines: string[]; testID: string }) {
  return (
    <View testID={testID} className="flex-row gap-3 border-b border-line py-3">
      <Text variant="body-sm" tone="muted" className="w-[96px] md:w-[140px]">
        {label}
      </Text>
      <View className="min-w-0 flex-1">
        {lines.map((line, i) => (
          <Text key={i} variant="label-strong" className="leading-[22px]">
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Champion({ categoryName, entryId }: { categoryName: string; entryId: string }) {
  const q = useApiQuery('entries', 'get', { entryId });
  const who = q.data ? (q.data.teamName ?? q.data.players.map((p) => p.name).join(' / ')) : '…';
  return (
    <View
      testID={`champion-${entryId}`}
      className="flex-row items-center gap-3 border-b border-line py-3"
    >
      <Icon name="cup" size={20} tone="court" />
      <View className="min-w-0 flex-1">
        <Text variant="meta" tone="muted">
          {categoryName}
        </Text>
        <Text variant="body-strong">{who}</Text>
      </View>
    </View>
  );
}

export function Overview({
  t,
  published,
  onHidePublished,
  onTab,
}: {
  t: TournamentView;
  published: boolean;
  onHidePublished: () => void;
  onTab: (tab: 'draw' | 'schedule') => void;
}) {
  const router = useRouter();
  const api = useApi();
  const { notice, show } = useNotice();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [error, setError] = useState<string | null>(null);
  const [newClose, setNewClose] = useState('');
  const [needsDate, setNeedsDate] = useState(false);
  const [exporting, setExporting] = useState(false);
  const setClosed = useApiMutation('tournaments', 'setEntriesClosed');
  const results = useApiMutation('tournaments', 'publishResults');
  const announced = useRef(false);
  const o = oc.overview;

  useEffect(() => {
    if (!published || announced.current) return;
    announced.current = true;
    show(
      t.entryPhase === 'open'
        ? oc.published.toastNow
        : oc.published.toast(formatDate(t.entriesOpenAt)),
    );
  }, [published, show, t.entryPhase, t.entriesOpenAt]);
  const params = useLocalSearchParams<{ saved?: string }>();
  const savedShown = useRef(false);
  useEffect(() => {
    if (params.saved !== '1' || savedShown.current) return;
    savedShown.current = true;
    show(oc.edit.saved);
  }, [params.saved, show]);

  const open = (next: Sheet) => {
    setError(null);
    setNeedsDate(false);
    setSheet(next);
  };
  const done = (message: string) => {
    setSheet(null);
    show(message);
  };

  const closeEntries = async () => {
    try {
      await setClosed.mutateAsync({ tournamentId: t.id, isClosed: true });
      done(o.closed);
    } catch (e) {
      setError(failOf(e)?.message ?? oc.states.error);
    }
  };
  const reopen = async () => {
    try {
      await setClosed.mutateAsync({
        tournamentId: t.id,
        isClosed: false,
        ...(needsDate && newClose
          ? { closesAt: new Date(`${newClose}T23:59:00+05:30`).toISOString() }
          : {}),
      });
      done(o.reopened);
    } catch (e) {
      const f = failOf(e);
      if (f?.field === 'closesAt') {
        setNeedsDate(true);
        setError(o.reopenNeedsDate);
      } else setError(f?.message ?? oc.states.error);
    }
  };
  const publishResults = async () => {
    try {
      await results.mutateAsync({ tournamentId: t.id });
      done(o.resultsDone);
    } catch (e) {
      const f = failOf(e);
      const unfinished = f?.params?.unfinished;
      setError(
        typeof unfinished === 'number'
          ? o.resultsRefused(unfinished)
          : (f?.message ?? oc.states.error),
      );
    }
  };
  const exportCsv = async () => {
    setExporting(true);
    try {
      const form = await api.tournaments.getForm({ tournamentId: t.id });
      if (!form.ok) throw new ApiFailure(form.error);
      const entries = [];
      let cursor: string | undefined;
      do {
        const page = await api.entries.list({
          tournamentId: t.id,
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        if (!page.ok) throw new ApiFailure(page.error);
        entries.push(...page.data.items);
        cursor = page.data.nextCursor ?? undefined;
      } while (cursor);
      download(
        new Blob([`﻿${entriesCsv(entries, form.data)}`], { type: 'text/csv;charset=utf-8' }),
        `${t.id}-entries.csv`,
      );
      show(o.exported(entries.length));
    } catch {
      show(o.exportFailed, 'live');
    } finally {
      setExporting(false);
    }
  };

  const actionFor = (key: StepKey) => {
    if (key === 'close_entries')
      return (
        <Button
          testID="step-action"
          label={o.actions.close_entries}
          size="sm"
          onPress={() => open('close')}
        />
      );
    if (key === 'make_draw')
      return (
        <Button
          testID="step-action"
          label={o.actions.make_draw}
          size="sm"
          onPress={() => onTab('draw')}
        />
      );
    if (key === 'publish_schedule')
      return (
        <Button
          testID="step-action"
          label={o.actions.publish_schedule}
          size="sm"
          onPress={() => onTab('schedule')}
        />
      );
    if (key === 'results')
      return (
        <Button
          testID="step-action"
          label={o.actions.results}
          size="sm"
          onPress={() => open('results')}
        />
      );
    return undefined;
  };
  const detailFor = (key: StepKey) => {
    if (key === 'entries_open')
      return t.entryPhase === 'not_open'
        ? o.opensOn(formatDate(t.entriesOpenAt))
        : o.placesTaken(t.places.taken, t.places.max);
    return undefined;
  };
  const live = t.status !== 'cancelled';
  const canReopen = live && t.progress.next === 'make_draw' && !t.categories.some((c) => c.hasDraw);
  const rules = scoringLines(t.categories, t.sport);
  const nameOf = (id: string) => t.categories.find((c) => c.id === id)?.name ?? '';

  return (
    <View testID="tab-overview">
      {published ? (
        <Panel testID="published" className="mb-6 border-ball">
          <View className="mb-1 flex-row items-start justify-between gap-3">
            <Text variant="section" heading={2} testID="published-title">
              {t.entryPhase === 'open'
                ? oc.published.titleOpen
                : oc.published.titleLater(formatDate(t.entriesOpenAt))}
            </Text>
            <Button
              label={oc.published.dismiss}
              variant="ghost"
              size="sm"
              onPress={onHidePublished}
            />
          </View>
          <Text variant="body" tone="muted" className="mb-3">
            {oc.published.intro}
          </Text>
          <RegistrationLinks t={t} testID="published-links" />
        </Panel>
      ) : null}
      {t.status === 'cancelled' ? (
        <Note testID="overview-cancelled" text={o.cancelledNote} tone="live" />
      ) : null}
      {t.status === 'completed' ? (
        <Note testID="overview-completed" text={o.completedNote} tone="ok" />
      ) : null}

      <View className="lg:flex-row lg:gap-10">
        <View className="min-w-0 lg:flex-1">
          <Heading title={o.progress} />
          <View role="list" testID="progress">
            {t.progress.steps.map((s, i) => (
              <StepRow
                key={s.key}
                n={i + 1}
                testID={`step-${s.key}`}
                label={o.stepLabels[s.key]}
                state={s.state}
                detail={detailFor(s.key)}
                action={s.state === 'current' && live ? actionFor(s.key) : undefined}
              />
            ))}
          </View>
          {canReopen ? (
            <View className="mt-3 flex-row">
              <Button
                testID="reopen-entries"
                label={o.reopen}
                variant="secondary"
                size="sm"
                onPress={() => open('reopen')}
              />
            </View>
          ) : null}

          {t.champions.length > 0 ? (
            <View testID="champions">
              <Heading title={o.champions} />
              {t.champions.map((c) => (
                <Champion
                  key={c.categoryId}
                  categoryName={nameOf(c.categoryId)}
                  entryId={c.entryId}
                />
              ))}
            </View>
          ) : null}

          <Heading
            title={o.setup}
            trailing={
              live ? (
                <Button
                  testID="setup-edit"
                  label={o.editSetup}
                  variant="secondary"
                  size="sm"
                  onPress={() => open('setup')}
                />
              ) : undefined
            }
          />
          <View testID="setup-summary">
            <SummaryRow testID="setup-type" label={o.rows.type} lines={[`${sportNames[t.sport]} · ${oc.type.name[t.type]}`]} />
            <SummaryRow
              testID="setup-dates"
              label={o.rows.dates}
              lines={[formatDateRange(t.startsOn, t.endsOn)]}
            />
            <SummaryRow testID="setup-venue" label={o.rows.venue} lines={[t.venue.name]} />
            <SummaryRow
              testID="setup-stage"
              label={o.rows.stage}
              lines={[stageText(t.format, t.type)]}
            />
            <SummaryRow testID="setup-scoring" label={o.rows.scoring} lines={rules} />
            <SummaryRow
              testID="setup-standings"
              label={o.rows.standings}
              lines={[oc.summary.standings(t.format.pointsPerWin)]}
            />
            <SummaryRow
              testID="setup-courts"
              label={o.rows.courts}
              lines={[oc.summary.courts(t.courtCount, t.format.matchMinutes)]}
            />
            {t.extraRules.length > 0 ? (
              <SummaryRow
                testID="setup-extra"
                label={o.rows.extra}
                lines={t.extraRules.map((r) => `${r.label}: ${r.text}`)}
              />
            ) : null}
          </View>
        </View>

        <View className="min-w-0 lg:w-[340px]">
          <Heading
            title={o.photos}
            trailing={
              <Button
                testID="photos-edit"
                label={o.editPhotos}
                variant="secondary"
                size="sm"
                onPress={() => open('photos')}
              />
            }
          />
          {t.coverPhoto || t.gallery.length > 0 ? (
            <View className="flex-row flex-wrap gap-2 pt-2" testID="overview-photos">
              {[...(t.coverPhoto ? [t.coverPhoto] : []), ...t.gallery].slice(0, 6).map((m, i) => (
                <Image
                  key={m.id}
                  source={{ uri: m.url }}
                  accessibilityLabel={
                    i === 0 && t.coverPhoto
                      ? oc.photos.coverAlt
                      : oc.photos.photoLabel(i, t.gallery.length)
                  }
                  className={cx('aspect-video bg-sunken', i === 0 ? 'w-full' : 'w-[48%]')}
                  resizeMode="cover"
                />
              ))}
            </View>
          ) : (
            <Text variant="body-sm" tone="muted" className="pt-2">
              {o.noPhotos}
            </Text>
          )}

          <Heading title={o.tools} />
          <View className="gap-2 pt-2">
            {t.status !== 'cancelled' ? (
              <Button
                testID="announce-open"
                label={oc.announce.open}
                icon="bell"
                variant="secondary"
                fullWidth
                onPress={() => open('announce')}
              />
            ) : null}
            {t.status !== 'cancelled' && t.status !== 'completed' && t.type !== 'league' ? (
              <Button
                testID="categories-open"
                label={oc.editCategories.open}
                icon="list"
                variant="secondary"
                fullWidth
                onPress={() => open('categories')}
              />
            ) : null}
            <Button
              testID="history-open"
              label={o.history}
              icon="list"
              variant="secondary"
              fullWidth
              onPress={() => open('history')}
            />
            <Button
              testID="export-csv"
              label={o.exportCsv}
              icon="down"
              variant="secondary"
              fullWidth
              loading={exporting}
              onPress={() => void exportCsv()}
            />
            <Button
              testID="duplicate"
              label={o.duplicate}
              icon="plus"
              variant="secondary"
              fullWidth
              onPress={() => router.push(`/organiser/new?from=${t.id}` as Href)}
            />
            {live && t.status !== 'completed' && !t.categories.some((c) => c.hasDraw) && t.schedulePublishedAt === null ? (
              <Button
                testID="edit-in-builder"
                label={o.editInBuilder}
                icon="gear"
                variant="secondary"
                fullWidth
                onPress={() => router.push(`/organiser/new?edit=${t.id}` as Href)}
              />
            ) : null}
            {live && t.status !== 'completed' ? (
              <>
                <Button
                  testID="postpone-open"
                  label={o.postpone}
                  icon="cal"
                  variant="secondary"
                  fullWidth
                  onPress={() => open('postpone')}
                />
                <Button
                  testID="cancel-open"
                  label={o.cancelTournament}
                  icon="x"
                  variant="outline"
                  fullWidth
                  onPress={() => open('cancel')}
                />
              </>
            ) : null}
            {t.status !== 'completed' ? (
              <Button
                testID="remove-open"
                label={o.removeTournament}
                icon="x"
                variant="outline"
                fullWidth
                onPress={() => open('remove')}
              />
            ) : null}
          </View>
        </View>
      </View>

      <ConfirmSheet
        testID="close-sheet"
        visible={sheet === 'close'}
        title={o.closeTitle}
        body={o.closeBody}
        action={o.closeConfirm}
        busy={setClosed.isPending}
        error={error}
        onClose={() => setSheet(null)}
        onConfirm={() => void closeEntries()}
      />
      <ConfirmSheet
        testID="reopen-sheet"
        visible={sheet === 'reopen'}
        title={o.reopenTitle}
        body={o.reopenBody}
        action={o.reopenConfirm}
        busy={setClosed.isPending}
        error={error}
        onClose={() => setSheet(null)}
        onConfirm={() => void reopen()}
      >
        {needsDate ? (
          <View className="mt-4">
            <DateField
              testID="reopen-date"
              label={o.reopenDate}
              value={newClose}
              onChange={setNewClose}
            />
          </View>
        ) : null}
      </ConfirmSheet>
      <ConfirmSheet
        testID="results-sheet"
        visible={sheet === 'results'}
        title={o.resultsTitle}
        body={o.resultsBody}
        action={o.resultsConfirm}
        busy={results.isPending}
        error={error}
        onClose={() => setSheet(null)}
        onConfirm={() => void publishResults()}
      />
      <SetupSheet t={t} visible={sheet === 'setup'} onClose={() => setSheet(null)} onDone={done} />
      <PhotosSheet t={t} visible={sheet === 'photos'} onClose={() => setSheet(null)} />
      <CategoriesSheet
        t={t}
        visible={sheet === 'categories'}
        onClose={() => setSheet(null)}
        onDone={done}
      />
      <AnnouncementSheet
        t={t}
        visible={sheet === 'announce'}
        onClose={() => setSheet(null)}
        onDone={done}
      />
      <PostponeSheet
        t={t}
        visible={sheet === 'postpone'}
        onClose={() => setSheet(null)}
        onDone={done}
      />
      <CancelSheet
        t={t}
        visible={sheet === 'cancel'}
        onClose={() => setSheet(null)}
        onDone={done}
      />
      <RemoveSheet
        t={t}
        visible={sheet === 'remove'}
        onClose={() => setSheet(null)}
        onRemoved={() => router.replace('/organiser/tournaments?removed=1' as Href)}
      />
      <HistorySheet
        tournamentId={t.id}
        visible={sheet === 'history'}
        onClose={() => setSheet(null)}
      />
      {notice}
    </View>
  );
}
