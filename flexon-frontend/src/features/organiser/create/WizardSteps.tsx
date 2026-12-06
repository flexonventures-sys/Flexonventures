/** The first four steps of the wizard: Type, Details (with Photos), Categories, Format and scoring. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  CATEGORY_FORMATS,
  PARTNER_FORMAT_IDS,
  TEAM_FORMATS,
  formatInfo,
  type FormatId,
  type MediaRef,
  type TournamentType,
} from '@/contract';
import { familyCopy, formatCopy, formatsUi } from '@/copy/formats';
import { oc } from '@/copy/organiser-create';
import { timeoutsForTarget } from '@/lib/scoring';
import { Button, Checkbox, Chip, DateField, Field, Icon, Seg, Select, Sheet, Text, cx } from '@/ui';

import {
  setType,
  TIE_KEYS,
  type CategoryItem,
  type Override,
  type WizardDraft,
  type WizardErrors,
} from './draft';
import { useFormErrors } from '../errors';

import { Heading, Note, Panel } from './parts';
import { PhotosEditor, PromoVideoEditor } from './PhotosEditor';

export type StepProps = {
  draft: WizardDraft;
  update: (change: (draft: WizardDraft) => WizardDraft) => void;
  errors: WizardErrors;
};

function Label({ text }: { text: string }) {
  return (
    <Text variant="label-strong" className="text-[13px]">
      {text}
    </Text>
  );
}

/** A labelled segmented control for numbers. */
function NumberSeg({
  label,
  value,
  options,
  onChange,
  format = String,
  testID,
}: {
  label: string;
  value: number;
  options: readonly number[];
  onChange: (n: number) => void;
  format?: (n: number) => string;
  testID: string;
}) {
  return (
    <View className="min-w-0 flex-1 gap-1.5">
      <Label text={label} />
      <Seg
        testID={testID}
        accessibilityLabel={label}
        value={String(value)}
        onChange={(v) => onChange(Number(v))}
        options={options.map((n) => ({ value: String(n), label: format(n) }))}
      />
    </View>
  );
}

// ---------- step 1: type ----------

export function StepType({ draft, update }: StepProps) {
  const types: TournamentType[] = ['singles', 'doubles', 'league'];
  return (
    <View
      role="radiogroup"
      accessibilityLabel={oc.type.label}
      className="gap-2.5"
      testID="step-type"
    >
      {types.map((type) => {
        const selected = draft.type === type;
        const o = oc.type.options[type];
        return (
          <Pressable
            key={type}
            testID={`type-${type}`}
            role="radio"
            aria-checked={selected}
            accessibilityLabel={`${o.title}. ${o.detail}`}
            onPress={() => update((d) => setType(d, type))}
            className={cx(
              'min-h-[72px] flex-row items-center gap-3.5 rounded-tile border-control px-4 py-3.5',
              selected ? 'border-text bg-bg' : 'border-line bg-bg',
            )}
          >
            <View
              className={cx(
                'h-[22px] w-[22px] items-center justify-center rounded-full border-control',
                selected ? 'border-text' : 'border-outline',
              )}
            >
              {selected ? <View className="h-3 w-3 rounded-full bg-text" /> : null}
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="card">{o.title}</Text>
              <Text variant="body-sm" tone="muted">
                {o.detail}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- step 2: details ----------

export function StepDetails({
  draft,
  update,
  errors,
  photos,
}: StepProps & { photos: readonly MediaRef[] }) {
  const d = oc.details;
  return (
    <View className="gap-4" testID="step-details">
      <Field
        testID="details-name"
        label={d.name}
        value={draft.name}
        onChangeText={(name) => update((x) => ({ ...x, name }))}
        placeholder={d.namePlaceholder}
        error={errors.name}
        maxLength={80}
      />
      <View className="gap-4 md:flex-row">
        <View className="md:flex-1">
          <DateField
            testID="details-starts"
            label={d.starts}
            value={draft.startsOn}
            onChange={(startsOn) =>
              update((x) => ({ ...x, startsOn, endsOn: x.endsOn || startsOn }))
            }
            error={errors.startsOn}
          />
        </View>
        <View className="md:flex-1">
          <DateField
            testID="details-ends"
            label={d.ends}
            value={draft.endsOn}
            min={draft.startsOn || undefined}
            onChange={(endsOn) => update((x) => ({ ...x, endsOn }))}
            error={errors.endsOn}
          />
        </View>
      </View>
      <Field
        testID="details-venue"
        label={d.venue}
        value={draft.venueName}
        onChangeText={(venueName) => update((x) => ({ ...x, venueName }))}
        error={errors.venueName}
        maxLength={120}
      />
      <Select
        testID="details-courts"
        label={d.courts}
        value={String(draft.courtCount)}
        onChange={(v) => update((x) => ({ ...x, courtCount: Number(v) }))}
        options={Array.from({ length: 12 }, (_, i) => ({
          value: String(i + 1),
          label: d.courtsOption(i + 1),
        }))}
      />
      <Heading title={oc.photos.title} />
      <PhotosEditor
        ownerId={draft.clientId}
        value={{ coverPhotoId: draft.coverPhotoId, galleryIds: draft.galleryIds }}
        known={photos}
        onChange={(next) => {
          update((x) => ({ ...x, ...next }));
          return true;
        }}
      />
      <PromoVideoEditor
        value={draft.promoVideo}
        poster={photos.find((p) => p.id === draft.coverPhotoId)?.url}
        onChange={(promoVideo) => {
          update((x) => ({ ...x, promoVideo }));
          return true;
        }}
      />
    </View>
  );
}

// ---------- step 3: categories ----------

function CategorySheet({
  visible,
  title,
  action,
  initial,
  unit,
  onClose,
  onSave,
}: {
  visible: boolean;
  title: string;
  action: string;
  initial: { name: string; limit: string };
  unit: CategoryItem['feeUnit'];
  onClose: () => void;
  onSave: (v: { name: string; limit: string }) => void;
}) {
  const [name, setName] = useState(initial.name);
  const [limit, setLimit] = useState(initial.limit);
  const [errors, setErrors, clearError] = useFormErrors<'name' | 'limit'>();
  const save = () => {
    const next = {
      name: name.trim() ? undefined : oc.errors.categoryName,
      limit: /^\d+$/.test(limit.trim()) && Number(limit) >= 1 ? undefined : oc.errors.limit,
    };
    setErrors(next);
    if (!next.name && !next.limit) onSave({ name: name.trim(), limit: limit.trim() });
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      variant="dialog"
      testID="category-sheet"
      footer={<Button testID="category-save" label={action} fullWidth onPress={save} />}
    >
      <View className="gap-4">
        <Field
          testID="category-name"
          label={oc.categories.name}
          value={name}
          onChangeText={(v) => {
            setName(v);
            clearError('name');
          }}
          error={errors.name}
          maxLength={80}
        />
        <Field
          testID="category-limit"
          label={oc.categories.limit[unit]}
          value={limit}
          onChangeText={(v) => {
            setLimit(v);
            clearError('limit');
          }}
          error={errors.limit}
          inputMode="numeric"
          keyboardType="number-pad"
        />
      </View>
    </Sheet>
  );
}

/** ORG-077: a rating ceiling for the higher-rated player and an age group by date of birth. */
export function EligibilityFields({
  c,
  errors,
  onChange,
}: {
  c: Pick<CategoryItem, 'key' | 'name' | 'ceiling' | 'minAge' | 'maxAge'>;
  errors: WizardErrors;
  onChange: (patch: Partial<CategoryItem>) => void;
}) {
  const k = `cat.${c.key}`;
  const e = oc.categories.eligible;
  return (
    <View className="gap-3" testID={`cat-${c.key}-eligible`}>
      <Field
        testID={`cat-${c.key}-ceiling`}
        label={e.ceiling}
        hint={e.ceilingHint}
        placeholder={e.ceilingPlaceholder}
        value={c.ceiling}
        onChangeText={(ceiling) => onChange({ ceiling })}
        error={errors[`${k}.ceiling`]}
        inputMode="decimal"
        keyboardType="decimal-pad"
        maxLength={4}
      />
      <View className="gap-1.5">
        <Label text={e.age} />
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Field
              testID={`cat-${c.key}-min-age`}
              label={e.minAge}
              value={c.minAge}
              onChangeText={(minAge) => onChange({ minAge })}
              inputMode="numeric"
              keyboardType="number-pad"
              maxLength={2}
            />
          </View>
          <View className="flex-1">
            <Field
              testID={`cat-${c.key}-max-age`}
              label={e.maxAge}
              value={c.maxAge}
              onChangeText={(maxAge) => onChange({ maxAge })}
              inputMode="numeric"
              keyboardType="number-pad"
              maxLength={2}
            />
          </View>
        </View>
        {errors[`${k}.age`] ? (
          <Text variant="label" tone="live" role="alert" testID={`cat-${c.key}-age-error`}>
            {errors[`${k}.age`]}
          </Text>
        ) : (
          <Text variant="meta" tone="muted">
            {e.ageHint}
          </Text>
        )}
      </View>
    </View>
  );
}

/** Production: the category's format from the Format Library, its rounds, and singles or doubles. */
export function CategoryFormatFields({
  c,
  onChange,
}: {
  c: Pick<CategoryItem, 'key' | 'name' | 'discipline' | 'eligibility' | 'feeUnit' | 'formatId' | 'rounds'>;
  onChange: (patch: Partial<CategoryItem>) => void;
}) {
  const info = c.formatId ? formatInfo(c.formatId) : null;
  const partner = !!c.formatId && PARTNER_FORMAT_IDS.includes(c.formatId);
  const options = [
    { value: 'tournament', label: formatsUi.tournament, note: formatsUi.tournamentNote },
    ...CATEGORY_FORMATS.map((f) => ({
      value: f.id,
      label: formatCopy[f.id].name,
      note: `${familyCopy[f.family]}. ${formatCopy[f.id].detail}`,
    })),
  ];
  return (
    <View className="gap-3" testID={`cat-${c.key}-format-fields`}>
      <Select<string>
        testID={`cat-${c.key}-format`}
        label={formatsUi.label}
        hint={info ? formatCopy[info.id].detail : formatsUi.hint}
        value={c.formatId ?? 'tournament'}
        onChange={(v) => {
          const formatId = v === 'tournament' ? null : (v as FormatId);
          // Partner formats take single players: each entry is one player, matches are doubles.
          const solo = !!formatId && PARTNER_FORMAT_IDS.includes(formatId);
          onChange({
            formatId,
            rounds: '',
            ...(solo ? { discipline: 'singles', feeUnit: 'player', eligibility: c.eligibility === 'mixed' ? 'open' : c.eligibility } : {}),
          });
        }}
        options={options}
      />
      {info?.stage === 'rounds' ? (
        <Field
          testID={`cat-${c.key}-rounds`}
          label={formatsUi.rounds}
          hint={formatsUi.roundsHint}
          placeholder={info.rounds ? String(info.rounds) : formatsUi.roundsUntil}
          value={c.rounds}
          onChangeText={(rounds) => onChange({ rounds: rounds.replace(/\D/g, '').slice(0, 2) })}
          inputMode="numeric"
          keyboardType="number-pad"
          maxLength={2}
        />
      ) : null}
      {partner ? (
        <Text variant="meta" tone="muted" testID={`cat-${c.key}-solo`}>
          {formatsUi.playersEnter}
        </Text>
      ) : (
        <View className="gap-1.5">
          <Label text={formatsUi.plays} />
          <Seg
            testID={`cat-${c.key}-plays`}
            accessibilityLabel={`${formatsUi.plays}, ${c.name}`}
            value={c.discipline === 'singles' ? 'singles' : 'doubles'}
            onChange={(v) =>
              onChange(
                v === 'singles'
                  ? { discipline: 'singles', feeUnit: 'player', eligibility: c.eligibility === 'mixed' ? 'open' : c.eligibility }
                  : { discipline: c.eligibility === 'mixed' ? 'mixed' : 'doubles', feeUnit: 'pair' },
              )
            }
            options={[
              { value: 'singles', label: formatsUi.singles },
              { value: 'doubles', label: formatsUi.doubles },
            ]}
          />
        </View>
      )}
    </View>
  );
}

function CategoryPanel({
  c,
  errors,
  onChange,
  onRename,
  onRemove,
}: {
  c: CategoryItem;
  errors: WizardErrors;
  onChange: (c: CategoryItem) => void;
  onRename: () => void;
  onRemove: (() => void) | null;
}) {
  const k = `cat.${c.key}`;
  return (
    <Panel testID={`cat-${c.key}`}>
      <View className="flex-row items-center gap-2">
        <View className="min-w-0 flex-1">
          <Checkbox
            testID={`cat-${c.key}-on`}
            label={c.name || oc.categories.name}
            checked={c.isOffered}
            onChange={(isOffered) => onChange({ ...c, isOffered })}
            error={errors[`${k}.name`]}
          />
        </View>
        <Button
          label={oc.categories.rename}
          accessibilityLabel={`${oc.categories.rename} ${c.name}`}
          variant="ghost"
          size="sm"
          onPress={onRename}
          testID={`cat-${c.key}-rename`}
        />
        {onRemove ? (
          <Button
            label={oc.categories.remove}
            accessibilityLabel={`${oc.categories.remove} ${c.name}`}
            variant="ghost"
            size="sm"
            onPress={onRemove}
            testID={`cat-${c.key}-remove`}
          />
        ) : null}
      </View>
      {c.isOffered ? (
        <View className="mt-3 gap-3">
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <Field
                testID={`cat-${c.key}-limit`}
                label={oc.categories.limit[c.feeUnit]}
                value={c.limit}
                onChangeText={(limit) => onChange({ ...c, limit })}
                error={errors[`${k}.limit`]}
                inputMode="numeric"
                keyboardType="number-pad"
              />
            </View>
            <View className="flex-1">
              <Field
                testID={`cat-${c.key}-fee`}
                label={oc.categories.fee}
                value={c.fee}
                onChangeText={(fee) => onChange({ ...c, fee })}
                error={errors[`${k}.fee`]}
                inputMode="numeric"
                keyboardType="number-pad"
              />
            </View>
          </View>
          <View className="gap-1.5">
            <Label text={oc.categories.who} />
            <Seg
              testID={`cat-${c.key}-who`}
              accessibilityLabel={`${oc.categories.who}, ${c.name}`}
              value={c.eligibility}
              onChange={(eligibility) =>
                onChange({
                  ...c,
                  eligibility,
                  discipline:
                    c.discipline === 'singles'
                      ? 'singles'
                      : eligibility === 'mixed'
                        ? 'mixed'
                        : 'doubles',
                })
              }
              options={(c.discipline === 'singles'
                ? (['men', 'women', 'open'] as const)
                : (['men', 'women', 'mixed', 'open'] as const)
              ).map((v) => ({ value: v, label: oc.categories.eligibility[v] }))}
            />
          </View>
          <CategoryFormatFields c={c} onChange={(patch) => onChange({ ...c, ...patch })} />
          <EligibilityFields
            c={c}
            errors={errors}
            onChange={(patch) => onChange({ ...c, ...patch })}
          />
        </View>
      ) : null}
    </Panel>
  );
}

function LeagueSettings({ draft, update, errors }: StepProps) {
  const league = draft.league;
  if (!league) return null;
  const l = oc.categories.league;
  const set = (patch: Partial<typeof league>) =>
    update((x) => (x.league ? { ...x, league: { ...x.league, ...patch } } : x));
  const team = formatCopy[league.formatId];
  return (
    <View className="gap-4" testID="league-settings">
      <Select<string>
        testID="league-format"
        label={formatsUi.teamFormat}
        hint={team.detail}
        value={league.formatId}
        onChange={(v) => {
          const formatId = v as typeof league.formatId;
          // MLP-style: women's, men's and mixed doubles, then playoffs; a team knockout ends in playoff ties.
          update((x) =>
            x.league
              ? {
                  ...x,
                  league: { ...x.league, formatId, ...(formatId === 'mlp_team' ? { tieMatches: ['wd', 'md', 'xd'] as typeof league.tieMatches } : {}) },
                  format: { ...x.format, stage: formatId === 'team_custom' ? x.format.stage : 'rr_playoffs' },
                }
              : x,
          );
        }}
        options={TEAM_FORMATS.map((f) => ({ value: f.id, label: formatCopy[f.id].name, note: formatCopy[f.id].detail }))}
      />
      <View className="gap-4 md:flex-row">
        <View className="md:flex-1">
          <Select
            testID="league-teams"
            label={l.teams}
            value={String(league.teamCount)}
            onChange={(v) => set({ teamCount: Number(v) })}
            options={[4, 6, 8].map((n) => ({ value: String(n), label: l.teamsOption(n) }))}
          />
        </View>
        <View className="md:flex-1">
          <Field
            testID="league-fee"
            label={l.fee}
            value={league.fee}
            onChangeText={(fee) => set({ fee })}
            error={errors.leagueFee}
            inputMode="numeric"
            keyboardType="number-pad"
          />
        </View>
      </View>
      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <Field
            testID="league-min"
            label={l.squadMin}
            value={league.squadMin}
            onChangeText={(squadMin) => set({ squadMin })}
            error={errors.squadMin}
            inputMode="numeric"
            keyboardType="number-pad"
          />
        </View>
        <View className="flex-1">
          <Field
            testID="league-max"
            label={l.squadMax}
            value={league.squadMax}
            onChangeText={(squadMax) => set({ squadMax })}
            error={errors.squadMax}
            inputMode="numeric"
            keyboardType="number-pad"
          />
        </View>
      </View>
      <View className="gap-1.5">
        <Label text={l.tie} />
        <View
          role="group"
          accessibilityLabel={l.tie}
          className="flex-row flex-wrap gap-2"
          testID="league-tie"
        >
          {TIE_KEYS.map((key) => {
            const on = league.tieMatches.includes(key);
            return (
              <Chip
                key={key}
                testID={`tie-${key}`}
                label={l.tieNames[key]}
                selected={on}
                tick
                onPress={() =>
                  set({
                    tieMatches: on
                      ? league.tieMatches.filter((x) => x !== key)
                      : TIE_KEYS.filter((x) => x === key || league.tieMatches.includes(x)),
                  })
                }
              />
            );
          })}
        </View>
        <Note testID="league-tie-error" text={errors.tieMatches ?? null} tone="live" />
      </View>
    </View>
  );
}

export function StepCategories(props: StepProps) {
  const { draft, update, errors } = props;
  const [sheet, setSheet] = useState<{ mode: 'add' } | { mode: 'rename'; key: string } | null>(
    null,
  );
  if (draft.type === 'league') return <LeagueSettings {...props} />;
  const first = draft.categories[0];
  const setCat = (c: CategoryItem) =>
    update((x) => ({ ...x, categories: x.categories.map((y) => (y.key === c.key ? c : y)) }));
  const renaming =
    sheet?.mode === 'rename' ? draft.categories.find((c) => c.key === sheet.key) : undefined;
  const initial = renaming
    ? { name: renaming.name, limit: renaming.limit }
    : { name: '', limit: first?.limit ?? '16' };
  return (
    <View className="gap-3" testID="step-categories">
      <Text variant="body" tone="muted">
        {oc.categories.intro}
      </Text>
      {draft.categories.map((c) => (
        <CategoryPanel
          key={c.key}
          c={c}
          errors={errors}
          onChange={setCat}
          onRename={() => setSheet({ mode: 'rename', key: c.key })}
          onRemove={
            c.key.startsWith('add-')
              ? () =>
                  update((x) => ({ ...x, categories: x.categories.filter((y) => y.key !== c.key) }))
              : null
          }
        />
      ))}
      <Note testID="categories-error" text={errors.categories ?? null} tone="live" />
      <Button
        testID="category-add"
        label={oc.categories.add}
        icon="plus"
        variant="secondary"
        fullWidth
        onPress={() => setSheet({ mode: 'add' })}
      />
      <Text variant="meta" tone="muted">
        {oc.categories.eligibilityNote}
      </Text>
      {sheet ? (
        <CategorySheet
          key={sheet.mode === 'rename' ? sheet.key : 'add'}
          visible
          title={sheet?.mode === 'rename' ? oc.categories.renameTitle : oc.categories.addTitle}
          action={sheet?.mode === 'rename' ? oc.categories.save : oc.categories.addAction}
          initial={initial}
          unit={first?.feeUnit ?? 'pair'}
          onClose={() => setSheet(null)}
          onSave={({ name, limit }) => {
            if (sheet?.mode === 'rename')
              update((x) => ({
                ...x,
                categories: x.categories.map((y) =>
                  y.key === sheet.key ? { ...y, name, limit } : y,
                ),
              }));
            else if (first) {
              const doubles = draft.type === 'doubles';
              const added: CategoryItem = {
                ...first,
                key: `add-${Date.now().toString(36)}`,
                name,
                limit,
                isOffered: true,
                override: null,
                discipline: doubles ? 'doubles' : 'singles',
                feeUnit: doubles ? 'pair' : 'player',
                eligibility: first.eligibility,
                formatId: null,
                rounds: '',
              };
              update((x) => ({ ...x, categories: [...x.categories, added] }));
            }
            setSheet(null);
          }}
        />
      ) : null}
    </View>
  );
}

// ---------- step 4: format and scoring ----------

const TARGETS = [11, 15, 21] as const;

function OverrideRow({
  c,
  base,
  onChange,
}: {
  c: CategoryItem;
  base: Override;
  onChange: (o: Override | null) => void;
}) {
  const f = oc.format;
  const o = c.override;
  return (
    <View testID={`override-${c.key}`} className="border-b border-line py-3">
      <Checkbox
        testID={`override-${c.key}-on`}
        label={f.ownScoring(c.name)}
        checked={o !== null}
        onChange={(on) => onChange(on ? base : null)}
      />
      {o ? (
        <View className="mt-2 gap-3 md:flex-row">
          <View className="min-w-0 gap-1.5 md:flex-1">
            <Label text={f.scoring} />
            <Seg
              testID={`override-${c.key}-scoring`}
              accessibilityLabel={`${f.scoring}, ${c.name}`}
              value={o.scoring}
              onChange={(scoring) => onChange({ ...o, scoring })}
              options={(['sideout', 'rally'] as const).map((v) => ({
                value: v,
                label: f.scoringNames[v],
              }))}
            />
          </View>
          <NumberSeg
            testID={`override-${c.key}-target`}
            label={f.target}
            value={o.target}
            options={TARGETS}
            onChange={(target) => onChange({ ...o, target })}
          />
          <NumberSeg
            testID={`override-${c.key}-bestof`}
            label={f.bestOf}
            value={o.bestOf}
            options={[1, 3]}
            onChange={(bestOf) => onChange({ ...o, bestOf })}
          />
        </View>
      ) : null}
    </View>
  );
}

export function StepFormat({ draft, update, errors }: StepProps) {
  const f = oc.format;
  const { format, rules } = draft;
  const league = draft.type === 'league';
  const stages = league ? (['rr', 'rr_playoffs'] as const) : (['rr', 'ko', 'groups'] as const);
  const setFormat = (patch: Partial<WizardDraft['format']>) =>
    update((x) => ({ ...x, format: { ...x.format, ...patch } }));
  const setRules = (patch: Partial<WizardDraft['rules']>) =>
    update((x) => ({ ...x, rules: { ...x.rules, ...patch } }));
  const knockout = format.stage !== 'rr';
  return (
    <View className="gap-4" testID="step-format">
      <View className="gap-1.5">
        <Label text={f.stage} />
        <Seg
          testID="format-stage"
          accessibilityLabel={f.stage}
          value={format.stage}
          onChange={(stage) => setFormat({ stage })}
          options={stages.map((s) => ({ value: s, label: f.stages[s] }))}
        />
      </View>
      {format.stage === 'groups' && !league ? (
        <View className="flex-row gap-3" testID="format-groups-row">
          <NumberSeg
            testID="format-groups"
            label={f.groups}
            value={format.groupCount}
            options={[1, 2, 4]}
            onChange={(n) => setFormat({ groupCount: n as 1 | 2 | 4 })}
          />
          <NumberSeg
            testID="format-top"
            label={f.qualifiers}
            value={format.qualifiersPerGroup}
            options={[1, 2]}
            onChange={(n) => setFormat({ qualifiersPerGroup: n as 1 | 2 })}
          />
        </View>
      ) : null}
      <View className="gap-1.5">
        <Label text={f.scoring} />
        <Seg
          testID="format-scoring"
          accessibilityLabel={f.scoring}
          value={rules.scoring}
          onChange={(scoring) => setRules({ scoring })}
          options={(['sideout', 'rally'] as const).map((v) => ({
            value: v,
            label: f.scoringNames[v],
          }))}
        />
      </View>
      <View className="flex-row gap-3">
        <NumberSeg
          testID="format-target"
          label={f.target}
          value={rules.target}
          options={TARGETS}
          onChange={(target) => setRules({ target, timeoutsPerGame: timeoutsForTarget(target) })}
        />
        <NumberSeg
          testID="format-bestof"
          label={f.bestOf}
          value={rules.bestOf}
          options={[1, 3]}
          onChange={(bestOf) => setRules({ bestOf })}
        />
      </View>
      <View className="gap-1.5">
        <Label text={f.winBy} />
        <Seg
          testID="format-winby"
          accessibilityLabel={f.winBy}
          value={draft.golden ? 'golden' : 'two'}
          onChange={(v) => update((x) => ({ ...x, golden: v === 'golden' }))}
          options={[
            { value: 'two', label: f.winBy2 },
            { value: 'golden', label: f.golden },
          ]}
        />
        {draft.golden ? (
          <Text testID="format-golden-note" variant="meta" tone="muted">
            {f.goldenNote(rules.target - 1)}
          </Text>
        ) : null}
      </View>
      <View className="gap-1">
        <View className="flex-row">
          <NumberSeg
            testID="format-timeouts"
            label={f.timeouts}
            value={rules.timeoutsPerGame}
            options={[1, 2, 3]}
            onChange={(timeoutsPerGame) => setRules({ timeoutsPerGame })}
          />
        </View>
        <Text variant="meta" tone="muted">
          {f.timeoutsNote}
        </Text>
      </View>
      {knockout ? (
        <View className="gap-1.5">
          <Label text={f.thirdPlace} />
          <Seg
            testID="format-third"
            accessibilityLabel={f.thirdPlace}
            value={draft.thirdPlace}
            onChange={(thirdPlace) => update((x) => ({ ...x, thirdPlace }))}
            options={(['none', 'match', 'consolation'] as const).map((v) => ({
              value: v,
              label: f.thirdPlaceOptions[v],
            }))}
          />
        </View>
      ) : null}
      <View className="flex-row gap-3">
        <NumberSeg
          testID="format-length"
          label={f.matchLength}
          value={format.matchMinutes}
          options={[20, 30, 40]}
          onChange={(matchMinutes) => setFormat({ matchMinutes })}
        />
        <NumberSeg
          testID="format-points"
          label={f.pointsPerWin}
          value={format.pointsPerWin}
          options={[1, 2, 3]}
          onChange={(pointsPerWin) => setFormat({ pointsPerWin })}
        />
      </View>
      <Field
        testID="format-rest"
        label={f.rest}
        hint={f.restHint}
        value={draft.restMinutes}
        onChangeText={(restMinutes) => update((x) => ({ ...x, restMinutes }))}
        error={errors.restMinutes}
        inputMode="numeric"
        keyboardType="number-pad"
        maxLength={4}
      />
      {!league && draft.categories.some((c) => c.isOffered) ? (
        <View testID="format-overrides">
          <Heading title={f.overrides} />
          <Text variant="body-sm" tone="muted" className="mb-1">
            {f.overridesIntro}
          </Text>
          {draft.categories
            .filter((c) => c.isOffered)
            .map((c) => (
              <OverrideRow
                key={c.key}
                c={c}
                base={{ scoring: rules.scoring, target: rules.target, bestOf: rules.bestOf }}
                onChange={(override) =>
                  update((x) => ({
                    ...x,
                    categories: x.categories.map((y) => (y.key === c.key ? { ...y, override } : y)),
                  }))
                }
              />
            ))}
        </View>
      ) : null}
      <View testID="format-tiebreak" className="flex-row gap-2.5 bg-sunken p-3.5">
        <Icon name="info" size={18} tone="muted" />
        <View className="min-w-0 flex-1">
          <Text variant="label-strong">{f.tieBreakTitle}</Text>
          <Text variant="body-sm" className="mt-1 leading-[20px]">
            {f.tieBreak}
          </Text>
        </View>
      </View>
    </View>
  );
}
