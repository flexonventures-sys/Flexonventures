/**
 * ORG-012 to ORG-021, ORG-060, ORG-068, ORG-072, ORG-077: the new-tournament wizard at /organiser/new. Six
 * steps with a step bar, Back and Continue, checks on each step and a draft kept on the device. From 1024 px
 * the step list sits beside the form; from 1440 px a live preview of the tile too.
 */
import { useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ApiFailure, useApiMutation, useApiQuery } from '@/api/hooks';
import { LeaguePointsSchema, leagueTiers, tierNameOf } from '@/contract';
import { groupName, leagueRules, leagueUi, leagueWizard, planName, pointsLine, tableModeName, tieMatchName } from '@/copy/league';
import { oc } from '@/copy/organiser-create';
import { sportNames } from '@/copy/sports';
import { builder } from '@/copy/builder';
import { secondChance } from '@/copy/second-chance';
import { easy } from '@/copy/builder-easy';
import { clock, roundLines } from '@/copy/category';
import { formatCopy } from '@/copy/formats';
import { ivAi } from '@/copy/iv-ai';
import { builderInfo } from '@/copy/organiser-create-info';
import { formatDate, formatDateRange } from '@/lib/format';
import { Button, Icon, InfoProvider, Sheet, Steps, Text, TextLink, TournamentTile, cx } from '@/ui';

import {
  draftPayload,
  extraRulesOf,
  finalRules,
  firstBadStep,
  toEditPayloads,
  toPayload,
  validateStep,
  venueDate,
  hasPairs,
  stageRulesOf,
  syncedForm,
  type WizardDraft,
  type WizardErrors,
} from './draft';
import { handbookSummary } from './CategoryHandbook';
import { FormBuilder } from './FormBuilder';
import { StructurePreview } from './StructurePreview';
import { Crumb, Failed, Loading, Note, Page } from './parts';
import { feeText, rulesText, rupees, scoringLines, stageText } from './summary';
import type { PreviewCategory } from './FormPreview';
import { useWizardDraft } from './useWizardDraft';
import { StepCategories, StepDetails, StepFormat, StepType, type StepProps } from './WizardSteps';

const w = oc.wizard;
const STEP_COUNT = 6;

/** The lowest fee of the categories that are on, as "₹1,400 per pair". */
function lowestFee(draft: WizardDraft): string {
  if (draft.type === 'league') return feeText(Number(draft.league?.fee ?? 0) * 100, 'team');
  const on = draft.categories.filter((c) => c.isOffered && /^\d+$/.test(c.fee.trim()));
  if (on.length === 0) return feeText(0, 'pair');
  const low = on.reduce((a, b) => (Number(b.fee) < Number(a.fee) ? b : a));
  return feeText(Number(low.fee) * 100, low.feeUnit);
}
const firstFee = (draft: WizardDraft) => lowestFee(draft).replace(/ per \w+$/, '');

/** The entry form preview's categories: each offered one with its own fee (a league: the team and player registrations). */
function previewCategories(draft: WizardDraft): PreviewCategory[] {
  const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) * 100 : 0);
  if (draft.type === 'league' && draft.league) {
    const l = draft.league;
    return [
      { key: 'team', name: oc.preview.teamEntry, fee: rupees(whole(l.fee)), pair: false },
      ...(whole(l.playerFee) > 0 ? [{ key: 'player', name: leagueWizard.playerCategory, fee: rupees(whole(l.playerFee)), pair: false }] : []),
    ];
  }
  return draft.categories
    .filter((c) => c.isOffered)
    .map((c) => ({ key: c.key, name: c.name || oc.categories.name, fee: rupees(whole(c.fee)), pair: hasPairs({ type: draft.type, categories: [c] }) }));
}

function ReviewRow({
  label,
  lines,
  onEdit,
  testID,
}: {
  label: string;
  lines: string[];
  onEdit: () => void;
  testID: string;
}) {
  return (
    <View testID={testID} className="flex-row gap-3 border-b border-line py-3">
      <Text variant="body-sm" tone="muted" className="w-[92px] md:w-[140px]">
        {label}
      </Text>
      <View className="min-w-0 flex-1">
        {lines.map((line, i) => (
          <Text
            key={i}
            testID={`${testID}-line-${i}`}
            variant="label-strong"
            className="leading-[22px]"
          >
            {line}
          </Text>
        ))}
      </View>
      <TextLink
        testID={`${testID}-edit`}
        label={oc.review.edit}
        accessibilityLabel={oc.review.editOf(label)}
        onPress={onEdit}
      />
    </View>
  );
}

/** The league's matches, structure, points and squad rules as the payload will store them. */
function leagueLines(payload: ReturnType<typeof draftPayload>): string[] {
  const l = payload.league;
  if (!l) return [];
  const lines = [oc.review.tie(l.tieMatches.map((m) => tieMatchName(m, (id) => tierNameOf(l.squadRules, id))).join(', '))];
  const groups = l.groupCount ?? 1;
  if (groups > 1) lines.push(`${leagueUi.groupsLine(groups, l.tableMode ?? 'per_group')} ${Array.from({ length: groups }, (_, g) => groupName(g)).join(', ')}`);
  else lines.push(tableModeName.combined);
  lines.push(payload.format.stage === 'rr' ? planName.none : planName[l.playoffPlan ?? 'seeded']);
  lines.push(pointsLine(l.points ? LeaguePointsSchema.parse(l.points) : undefined, payload.format.pointsPerWin));
  const s = l.squadRules;
  if (s) {
    const needs = [
      ...(s.minMen ? [leagueRules.needMen(s.minMen)] : []),
      ...(s.minWomen ? [leagueRules.needWomen(s.minWomen)] : []),
      ...(s.minVeterans ? [leagueRules.needVeterans(s.minVeterans, s.veteranAge ?? null)] : []),
      ...(s.tiers ? [leagueRules.needTiers(leagueTiers(s))] : []),
    ];
    if (needs.length) lines.push(`${leagueUi.squadRules}: ${needs.join(', ')}`);
  }
  const rules = [
    ...(l.onePlayerOneMatch ? [leagueUi.onePlayerOneMatch] : []),
    ...(l.lineupFinal ? [leagueUi.lineupFinal] : []),
    ...(l.mixedAdvantage ? [leagueUi.mixedAdvantage(l.mixedAdvantage)] : []),
    ...(l.stopAtMajority ? [leagueUi.majority] : []),
    ...(l.secondStage ? [leagueRules.secondStage(l.secondStage)] : []),
    ...(payload.categories[0]?.prizes ?? []).map((p) => `${builder.category.sections.prizes}: ${p.place}${p.amountPaise ? ` ${rupees(p.amountPaise)}` : ''}${p.note ? ` ${p.note}` : ''}`),
    ...(l.semiFinalRules ? [leagueUi.stageRules('Semi-finals', l.semiFinalRules.target, l.semiFinalRules.goldenPointAt)] : []),
    ...(l.finalRules ? [leagueUi.stageRules('Finals', l.finalRules.target, l.finalRules.goldenPointAt)] : []),
  ];
  return [...lines, ...rules];
}

function StepReview({ draft, go }: { draft: WizardDraft; go: (step: number) => void }) {
  const r = oc.review;
  const on = draft.categories.filter((c) => c.isOffered);
  const unitWord = (unit: string) =>
    unit === 'pair' ? 'pairs' : unit === 'player' ? 'players' : 'teams';
  const categoryLines =
    draft.type === 'league' && draft.league
      ? [
          ...r.league(
            draft.league.teamCount,
            feeText((Number(draft.league.fee) || 0) * 100, 'team').replace(/ per team$/, ''),
            Number(draft.league.squadMin),
            Number(draft.league.squadMax),
          ),
          ...(Number(draft.league.playerFee) > 0 ? [r.playerFee(feeText(Number(draft.league.playerFee) * 100, 'player'))] : []),
          ...leagueLines(draftPayload(draft)),
        ]
      : on.map((c) => {
          const line = r.category(
            c.name,
            c.limit.trim() ? `${c.limit} ${unitWord(c.feeUnit)}` : `${unitWord(c.feeUnit)}: ${oc.categories.noLimit.toLowerCase()}`,
            Number(c.fee) > 0 ? feeText(Number(c.fee) * 100, c.feeUnit).replace(/ per \w+$/, '') : easy.categories.free,
          );
          // Everything the handbook fields hold, each in one phrase; nothing for what is left as the tournament's.
          const own = handbookSummary(c, draft, finalRules(draft, c.override));
          const set = (['who', 'draw', 'session', 'rounds', 'prizes', 'second', 'money'] as const).flatMap((f) => (own[f] === builder.category.none[f] ? [] : [f === 'prizes' ? `${builder.category.sections.prizes}: ${own[f]}` : f === 'second' ? `${secondChance.title}: ${own[f]}` : own[f]]));
          // Its own format from the Format Library, with the rounds when they are set.
          const format = c.formatId ? r.categoryFormat(formatCopy[c.formatId].name, c.rounds.trim() ? Number(c.rounds) : null) : null;
          return [line, format, ...set].filter(Boolean).join('. ');
        });
  const rules =
    draft.type === 'league'
      ? [rulesText(finalRules(draft, null), draft.sport)]
      : scoringLines(on.map((c) => ({ name: c.name, rules: finalRules(draft, c.override) })), draft.sport, finalRules(draft, null));
  // The golden point is already in the scoring line; every other rules line shows with its heading.
  const extra = extraRulesOf(draft)
    .filter((l) => l.label !== oc.rulesLines.goldenLabel)
    .map((l) => `${l.label}: ${l.text}`);
  const c = draft.form.controls;
  const asked =
    draft.form.fields.filter((f) => f.state !== 'off').length + draft.form.questions.length;
  const dates = draft.startsOn && draft.endsOn ? formatDateRange(draft.startsOn, draft.endsOn, { year: true }) : '';
  const opens = c.opensOn ? formatDate(c.opensOn, { year: true }) : '';
  return (
    <View testID="step-review">
      <ReviewRow
        testID="review-name"
        label={r.rows.name}
        lines={[draft.name]}
        onEdit={() => go(1)}
      />
      <ReviewRow
        testID="review-type"
        label={r.rows.type}
        lines={[`${sportNames[draft.sport]} · ${oc.type.name[draft.type]}`]}
        onEdit={() => go(0)}
      />
      <ReviewRow testID="review-dates" label={r.rows.dates} lines={[dates]} onEdit={() => go(1)} />
      <ReviewRow
        testID="review-venue"
        label={r.rows.venue}
        lines={[r.venue(draft.venueName, draft.courtCount)]}
        onEdit={() => go(1)}
      />
      <ReviewRow
        testID="review-photos"
        label={r.rows.photos}
        lines={[r.photos(draft.coverPhotoId !== null, draft.galleryIds.length), r.video(draft.promoVideo !== null), r.featured(draft.isFeatured)]}
        onEdit={() => go(1)}
      />
      <ReviewRow
        testID="review-categories"
        label={r.rows.categories}
        lines={categoryLines}
        onEdit={() => go(2)}
      />
      <ReviewRow
        testID="review-format"
        label={r.rows.format}
        lines={[
          // The tournament's stage only plays the categories that have no format of their own.
          draft.type !== 'league' && on.length > 0 && on.every((c) => c.formatId) ? r.ownFormats : draft.type !== 'league' && on.some((c) => c.formatId) ? r.stageForRest(stageText(draft.format, draft.type)) : stageText(draft.format, draft.type),
          ...rules,
          ...roundLines(finalRules(draft, null), stageRulesOf(draft), draft.sport).map((l) => `${l.label}: ${l.text}`),
          oc.summary.timeouts(draft.rules.timeoutsPerGame),
          oc.summary.matchLength(draft.format.matchMinutes, draft.format.firstMatchTime, draft.format.walkoverAfterMinutes),
          ...(draft.format.dayEndsAt ? [`${builder.dayEnds} ${clock(draft.format.dayEndsAt)}`] : []),
          draft.type === 'league' && draft.league ? `${leagueRules.level}: ${leagueRules.levelLine[draft.league.tieBreaks]}` : oc.summary.standings(draft.format.pointsPerWin),
          ...extra,
        ]}
        onEdit={() => go(3)}
      />
      <ReviewRow
        testID="review-form"
        label={r.rows.form}
        lines={[
          r.form(asked, opens, c.closesOn ? formatDate(c.closesOn, { year: true }) : ''),
          r.controls(
            oc.form.approvals[c.approval],
            oc.form.fullOptions[c.whenFull],
            oc.form.refundOptions[c.refundPolicy],
          ),
        ]}
        onEdit={() => go(4)}
      />
      <View className="mt-4 flex-row gap-2.5 bg-sunken p-3.5">
        <Icon name="info" size={18} tone="muted" />
        <Text variant="body-sm" className="min-w-0 flex-1">
          {opens ? r.publishNote(opens) : r.publishNoteToday}
        </Text>
      </View>
      <StructurePreview draft={draft} />
    </View>
  );
}

/** The six steps as a vertical list (from 1024 px). Done steps can be opened again. */
function StepList({ step, go }: { step: number; go: (n: number) => void }) {
  return (
    <View role="list" accessibilityLabel={w.stepList} className="gap-1" testID="wizard-step-list">
      {w.steps.map((title, i) => {
        const state = i < step ? 'done' : i === step ? 'current' : 'todo';
        return (
          <Pressable
            key={title}
            role="listitem"
            accessibilityLabel={`${title}, ${state === 'done' ? 'done' : state === 'current' ? 'current step' : 'to do'}`}
            aria-current={state === 'current' ? 'step' : undefined}
            disabled={state !== 'done'}
            onPress={() => go(i)}
            className={cx(
              'min-h-touch flex-row items-center gap-3 rounded-pill px-3',
              state === 'current' && 'bg-surface',
            )}
          >
            <View
              className={cx(
                'h-7 w-7 items-center justify-center rounded-full',
                state === 'done'
                  ? 'bg-ok-fill'
                  : state === 'current'
                    ? 'bg-ball'
                    : 'border border-line',
              )}
            >
              {state === 'done' ? (
                <Icon name="tick" size={16} tone="on-ok" />
              ) : (
                <Text variant="meta-strong" tone={state === 'current' ? 'on-ball' : 'muted'}>
                  {String(i + 1)}
                </Text>
              )}
            </View>
            <Text variant="label" tone={state === 'todo' ? 'muted' : 'default'}>
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** From 1440 px: the tile as players will see it, filled in as the organiser types. */
function LivePreview({ draft, cover }: { draft: WizardDraft; cover?: string }) {
  const [day, month] = draft.startsOn ? formatDate(draft.startsOn).split(' ') : ['', ''];
  const on = draft.type === 'league' ? 1 : draft.categories.filter((c) => c.isOffered).length;
  return (
    <View testID="wizard-preview" className="gap-3">
      <Text variant="meta-strong" tone="muted">
        {w.preview}
      </Text>
      <TournamentTile
        width="fill"
        cover={cover}
        name={draft.name.trim() || w.previewEmptyName}
        meta={`${draft.startsOn && draft.endsOn && draft.endsOn >= draft.startsOn ? formatDateRange(draft.startsOn, draft.endsOn) : w.previewDates}, ${draft.venueName}`}
        status={{ label: oc.list.status.upcoming, tone: 'white' }}
        stamp={{ day: day ?? '', month: month ?? '' }}
        art={draft.type === 'league' ? 'close' : 'full'}
        placesLabel={`${oc.type.name[draft.type]}. ${w.previewCats(on)}. ${w.previewFee(lowestFee(draft))}`}
      />
      <Text variant="meta" tone="muted">
        {w.previewNote}
      </Text>
    </View>
  );
}

function Shell({
  children,
  side,
  preview,
}: {
  children: ReactNode;
  side?: ReactNode;
  preview?: ReactNode;
}) {
  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="pb-24 lg:pb-12">
      <Page className="pt-2 lg:flex-row lg:gap-10 lg:pt-6">
        {side ? <View className="hidden w-[220px] pt-[88px] lg:flex">{side}</View> : null}
        <View className="min-w-0 flex-1 lg:max-w-[640px]">{children}</View>
        {preview ? <View className="hidden w-[300px] pt-[88px] xl:flex">{preview}</View> : null}
      </Page>
    </ScrollView>
  );
}

export function WizardScreen() {
  const router = useRouter();
  const { state, update, restart, clear } = useWizardDraft();
  const [shown, setShown] = useState<number | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const create = useApiMutation('tournaments', 'create');
  const patch = useApiMutation('tournaments', 'update');
  const saveCategories = useApiMutation('tournaments', 'saveCategories');
  const updateForm = useApiMutation('tournaments', 'updateForm');
  const clientId = state.status === 'ready' ? state.draft.clientId : '';
  const photos = useApiQuery(
    'media',
    'list',
    { ownerId: clientId || 'none', limit: 50 },
    { enabled: clientId !== '', live: false },
  );

  if (state.status === 'loading') {
    return (
      <Shell>
        <Crumb label={w.crumb} href="/organiser/tournaments" />
        <Loading rows={4} testID="wizard-loading" />
      </Shell>
    );
  }
  if (state.status === 'failed') {
    return (
      <Shell>
        <Crumb label={w.crumb} href="/organiser/tournaments" />
        <Failed
          error={null}
          onRetry={() => router.replace('/organiser/tournaments')}
          testID="wizard-failed"
        />
        <Note text={w.duplicateFailed} tone="live" />
      </Shell>
    );
  }

  const { draft } = state;
  const step = draft.step;
  const today = venueDate(new Date().toISOString());
  const errors: WizardErrors = shown === step ? validateStep(draft, step, today) : {};
  const known = photos.data?.items ?? [];
  const coverUrl = draft.coverPhotoId
    ? known.find((m) => m.id === draft.coverPhotoId)?.url
    : undefined;
  const go = (next: number, fromReview = false) => {
    setShown(null);
    update((d) => ({ ...d, step: next, returnToReview: fromReview }));
  };
  const next = () => {
    if (Object.keys(validateStep(draft, step, today)).length > 0) {
      setShown(step);
      return;
    }
    go(draft.returnToReview ? 5 : Math.min(step + 1, STEP_COUNT - 1));
  };
  const publish = async () => {
    setPublishError(null);
    const bad = firstBadStep(draft, today);
    if (bad !== null) {
      go(bad);
      setShown(bad);
      return;
    }
    if (draft.editing) {
      const id = draft.editing.id;
      try {
        const edits = toEditPayloads(draft);
        await patch.mutateAsync({ tournamentId: id, patch: edits.patch });
        await saveCategories.mutateAsync({ tournamentId: id, categories: edits.categories });
        await updateForm.mutateAsync({ tournamentId: id, form: edits.form });
        await clear();
        router.replace(`/organiser/t/${id}?saved=1` as Href);
      } catch (e) {
        setPublishError(e instanceof ApiFailure ? `${w.saveFailed} ${e.message}.` : w.saveFailed);
      }
      return;
    }
    try {
      const made = await create.mutateAsync(toPayload(draft));
      const extraRules = extraRulesOf(draft);
      if (extraRules.length > 0)
        await patch.mutateAsync({ tournamentId: made.id, patch: { extraRules } });
      await clear();
      router.replace(`/organiser/t/${made.id}?published=1` as Href);
    } catch (e) {
      setPublishError(
        e instanceof ApiFailure
          ? `${oc.review.publishFailed} ${e.message}.`
          : oc.review.publishFailed,
      );
    }
  };

  const props: StepProps = { draft, update, errors };
  const problems = [...new Set(Object.values(errors).filter((text) => !!text))].slice(0, 3);
  const title = w.steps[step] ?? '';
  return (
    <InfoProvider lookup={builderInfo}>
    <Shell
      side={<StepList step={step} go={(n) => go(n)} />}
      preview={<LivePreview draft={draft} cover={coverUrl} />}
    >
      <Crumb label={draft.editing ? w.editCrumb : w.crumb} href={(draft.editing ? `/organiser/t/${draft.editing.id}` : '/organiser/tournaments') as Href} />
      <Text variant="title" heading={1} testID="wizard-title">
        {title}
      </Text>
      <View className="mt-2.5">
        <Steps testID="wizard-steps" steps={w.steps.map((s) => ({ title: s }))} current={step} />
      </View>
      <View className="mb-3 mt-2 flex-row flex-wrap items-center justify-between gap-2">
        <Text testID="wizard-step-of" variant="meta" tone="muted">
          {w.stepOf(step + 1)}
        </Text>
        {step > 0 || draft.editing ? <TextLink testID="wizard-ivai" label={ivAi.builderLink} onPress={() => router.push('/organiser/iv-ai' as Href)} /> : null}
      </View>
      <Text variant="body" tone="muted" className="mb-2" testID="wizard-intro">
        {easy.steps[step]}
      </Text>
      {step === 0 && !draft.editing ? (
        <Pressable
          testID="wizard-ivai"
          role="button"
          accessibilityLabel={`${easy.start.title} ${easy.start.body}`}
          onPress={() => router.push('/organiser/iv-ai' as Href)}
          className="my-2 min-h-touch flex-row items-center gap-3 rounded-tile bg-sunken p-4"
        >
          <View className="min-w-0 flex-1">
            <Text variant="body-strong">{easy.start.title}</Text>
            <Text variant="body-sm" tone="muted">
              {easy.start.body}
            </Text>
          </View>
          <Icon name="chev" size={18} tone="muted" />
        </Pressable>
      ) : null}
      {draft.editing ? <Note testID="wizard-editing" text={w.editing(draft.name)} /> : null}
      {draft.fromGuide && !draft.editing ? <Note testID="wizard-from-guide" text={builder.ivAiFilled} tone="ok" /> : null}
      {state.resumed && step > 0 && !draft.editing && !draft.fromGuide ? <Note testID="wizard-resumed" text={w.resumed} /> : null}
      {Object.keys(errors).length > 0 ? (
        <Note testID="wizard-errors" text={w.fixErrors} tone="live" />
      ) : null}
      <View className="mt-3">
        {step === 0 ? <StepType {...props} /> : null}
        {step === 1 ? <StepDetails {...props} photos={known} /> : null}
        {step === 2 ? <StepCategories {...props} /> : null}
        {step === 3 ? <StepFormat {...props} /> : null}
        {step === 4 ? (
          <View testID="step-form">
            <FormBuilder
              type={draft.type}
              value={syncedForm(draft)}
              onChange={(form) => update((d) => ({ ...d, form }))}
              errors={{ opensOn: errors.opensOn, closesOn: errors.closesOn }}
              tournamentName={draft.name}
              fee={firstFee(draft)}
              hasPairs={hasPairs(draft)}
              categories={previewCategories(draft)}
              lastDay={draft.startsOn}
            />
          </View>
        ) : null}
        {step === 5 ? <StepReview draft={draft} go={(n) => go(n, true)} /> : null}
      </View>
      <Note testID="wizard-publish-error" text={publishError} tone="live" />
      {/* Continue is at the bottom, so what stops it is said here too. */}
      <Note testID="wizard-fix" text={problems.length > 0 ? `${easy.fixFirst} ${problems.join(' ')}` : null} tone="live" />
      <View className="mt-6 flex-row gap-2.5 border-t border-line pt-4">
        {step > 0 ? (
          <View className="flex-1">
            <Button
              testID="wizard-back"
              label={w.back}
              variant="secondary"
              fullWidth
              onPress={() => go(draft.returnToReview ? 5 : step - 1)}
            />
          </View>
        ) : null}
        <View className="flex-1">
          {step === STEP_COUNT - 1 ? (
            <Button
              testID="wizard-publish"
              label={draft.editing ? w.save : w.publish}
              fullWidth
              loading={create.isPending || patch.isPending || saveCategories.isPending || updateForm.isPending}
              onPress={() => void publish()}
            />
          ) : (
            <Button
              testID="wizard-continue"
              label={draft.returnToReview ? w.backToReview : w.continue}
              fullWidth
              onPress={next}
            />
          )}
        </View>
      </View>
      <View className="mt-5 flex-row">
        <TextLink
          testID="wizard-restart"
          label={draft.editing ? w.discardEdit : w.startAgain}
          onPress={() => setRestarting(true)}
        />
      </View>
      <Sheet
        visible={restarting}
        onClose={() => setRestarting(false)}
        title={draft.editing ? w.discardEdit : w.startAgain}
        variant="dialog"
        footer={
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <Button
                label={w.keep}
                variant="secondary"
                fullWidth
                onPress={() => setRestarting(false)}
              />
            </View>
            <View className="flex-1">
              <Button
                testID="wizard-restart-confirm"
                label={draft.editing ? w.discardEdit : w.discard}
                variant="danger"
                fullWidth
                onPress={() => {
                  if (draft.editing) {
                    const id = draft.editing.id;
                    void clear().then(() => router.replace(`/organiser/t/${id}` as Href));
                    return;
                  }
                  restart();
                  setShown(null);
                  setRestarting(false);
                }}
              />
            </View>
          </View>
        }
      >
        <Text variant="body">{draft.editing ? w.discardEditConfirm : w.startAgainConfirm}</Text>
      </Sheet>
    </Shell>
    </InfoProvider>
  );
}
