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
import { leagueRules, leagueWizard as lw, planName, tableModeName } from '@/copy/league';
import { oc } from '@/copy/organiser-create';
import { sportBuilder as sb, sportDetail, sportNames } from '@/copy/sports';
import { timeoutsForTarget } from '@/lib/scoring';
import { SPORT_KEYS, goldenDefault, sportOf } from '@/lib/sports';
import { Button, Checkbox, Chip, DateField, Field, Icon, Seg, Select, Sheet, Text, cx } from '@/ui';


import { StructurePreview } from './StructurePreview';
import {
  applyLeagueTemplate,
  goldenFor,
  LEAGUE_TEMPLATES,
  PLAYOFF_PLANS,
  setSport,
  setType,
  TIE_KEYS,
  type CategoryItem,
  type TieItem,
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
  const pairsOnly = !sportOf(draft.sport).hasSingles;
  return (
    <View className="gap-5" testID="step-type">
      <View className="gap-2" testID="sport-picker">
        <Label text={sb.sportLabel} />
        <View role="radiogroup" accessibilityLabel={sb.sportLabel} className="flex-row flex-wrap gap-2">
          {SPORT_KEYS.map((sport) => (
            <Chip
              key={sport}
              testID={`wizard-sport-${sport}`}
              label={sportNames[sport]}
              selected={draft.sport === sport}
              disabled={!!draft.editing && draft.sport !== sport}
              accessibilityLabel={`${sportNames[sport]}. ${sportDetail[sport]}`}
              onPress={() => update((d) => setSport(d, sport))}
            />
          ))}
        </View>
        <Text testID="sport-detail" variant="body-sm" tone="muted">
          {draft.editing ? sb.sportLocked : sportDetail[draft.sport]}
        </Text>
      </View>
    <View
      role="radiogroup"
      accessibilityLabel={oc.type.label}
      className="gap-2.5"
    >
      {draft.editing ? <Note testID="type-locked" text={oc.wizard.typeLocked} /> : null}
      {pairsOnly ? <Note testID="type-pairs-only" text={sb.pairsOnly(sportNames[draft.sport])} /> : null}
      {types.map((type) => {
        const selected = draft.type === type;
        const o = oc.type.options[type];
        const off = (!!draft.editing && !selected) || (pairsOnly && type === 'singles');
        return (
          <Pressable
            key={type}
            testID={`type-${type}`}
            role="radio"
            aria-checked={selected}
            accessibilityLabel={`${o.title}. ${o.detail}`}
            disabled={off}
            aria-disabled={off}
            onPress={() => (draft.editing || off ? undefined : update((d) => setType(d, type)))}
            className={cx(
              'min-h-[72px] flex-row items-center gap-3.5 rounded-tile border-control px-4 py-3.5',
              selected ? 'border-text bg-bg' : 'border-line bg-bg',
              off && !selected ? 'opacity-50' : '',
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
      <Heading title={oc.ownRules.title} />
      <Text variant="body-sm" tone="muted">
        {oc.ownRules.intro}
      </Text>
      <View className="gap-3" testID="own-rules">
        {draft.ownRules.map((rule, i) => {
          const setRule = (patch: Partial<typeof rule>) =>
            update((x) => ({ ...x, ownRules: x.ownRules.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
          return (
            <View key={i} className="gap-2 border-b border-line pb-3" testID={`own-rule-${i}`}>
              <Field
                testID={`own-rule-${i}-label`}
                label={oc.ownRules.label(i + 1)}
                value={rule.label}
                placeholder={oc.ownRules.labelPlaceholder}
                onChangeText={(label) => setRule({ label })}
                maxLength={40}
              />
              <Field
                testID={`own-rule-${i}-text`}
                label={oc.ownRules.text(i + 1)}
                value={rule.text}
                onChangeText={(text) => setRule({ text })}
                maxLength={200}
                multiline
              />
              <View className="flex-row">
                <Button
                  label={oc.ownRules.removeShort}
                  accessibilityLabel={oc.ownRules.remove(rule.label || oc.ownRules.text(i + 1))}
                  variant="secondary"
                  size="sm"
                  onPress={() => update((x) => ({ ...x, ownRules: x.ownRules.filter((_, j) => j !== i) }))}
                  testID={`own-rule-${i}-remove`}
                />
              </View>
            </View>
          );
        })}
        {draft.ownRules.length < 20 ? (
          <View className="flex-row">
            <Button
              testID="own-rule-add"
              label={oc.ownRules.add}
              icon="plus"
              variant="secondary"
              onPress={() => update((x) => ({ ...x, ownRules: [...x.ownRules, { label: '', text: '' }] }))}
            />
          </View>
        ) : null}
      </View>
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
  sport = 'pickleball',
}: {
  c: Pick<CategoryItem, 'key' | 'name' | 'discipline' | 'eligibility' | 'feeUnit' | 'formatId' | 'rounds'>;
  onChange: (patch: Partial<CategoryItem>) => void;
  sport?: WizardDraft['sport'];
}) {
  const info = c.formatId ? formatInfo(c.formatId) : null;
  const partner = !!c.formatId && PARTNER_FORMAT_IDS.includes(c.formatId);
  const popular = sportOf(sport).formats;
  // The sport's most used formats first, marked; the rest of the library after them.
  const ordered = [...CATEGORY_FORMATS].sort((a, b) => (popular.includes(a.id) ? popular.indexOf(a.id) : 99) - (popular.includes(b.id) ? popular.indexOf(b.id) : 99));
  const options = [
    { value: 'tournament', label: formatsUi.tournament },
    ...ordered.map((f) => ({
      value: f.id,
      label: formatCopy[f.id].name,
      note: popular.includes(f.id) ? `${familyCopy[f.family]} · ${sb.recommended(sportNames[sport])}` : familyCopy[f.family],
    })),
  ];
  const pairsOnly = !sportOf(sport).hasSingles;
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
              ...(pairsOnly && c.discipline !== 'singles' ? [] : [{ value: 'singles', label: formatsUi.singles }]),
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
  sport,
}: {
  sport: WizardDraft['sport'];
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
          <CategoryFormatFields c={c} sport={sport} onChange={(patch) => onChange({ ...c, ...patch })} />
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

/** A small number field ("3"), as typed. */
function SmallNumber({ label, value, onChange, error, testID }: { label: string; value: string; onChange: (v: string) => void; error?: string | undefined; testID: string }) {
  return (
    <View className="min-w-[120px] flex-1">
      <Field testID={testID} label={label} value={value} onChangeText={onChange} error={error} inputMode="numeric" keyboardType="number-pad" maxLength={3} />
    </View>
  );
}

const TIER_OPTIONS: Record<1 | 2, string[]> = { 1: ['', 'A', 'B', 'C'], 2: ['', 'AB', 'BC', 'CC', 'BB', 'AA', 'AC'] };
const tierLabel = (t: string) => (t ? t.split('').join(' + ') : lw.anyPlaces);

/** Production: the matches of a tie, one row each: name, who plays, singles or doubles, the places' categories. */
function TieEditor({ ties, tiered, onChange, pairsOnly = false }: { ties: TieItem[]; tiered: boolean; onChange: (ties: TieItem[]) => void; pairsOnly?: boolean }) {
  const set = (i: number, patch: Partial<TieItem>) => onChange(ties.map((t, k) => (k === i ? { ...t, ...patch } : t)));
  const nextId = () => {
    for (let n = ties.length + 1; ; n++) if (!ties.some((t) => t.id === `m${n}`)) return `m${n}`;
  };
  return (
    <View className="gap-3" testID="tie-editor">
      {ties.map((t, i) => (
        <View key={t.id} className="gap-2 bg-surface p-3" testID={`tie-row-${i}`}>
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <Field testID={`tie-name-${i}`} label={lw.matchName(i + 1)} value={t.name} onChangeText={(name) => set(i, { name })} maxLength={60} />
            </View>
            <Button label={oc.photos.remove} icon="x" size="sm" variant="ghost" accessibilityLabel={lw.removeMatch(t.name)} onPress={() => onChange(ties.filter((_, k) => k !== i))} disabled={ties.length <= 1} testID={`tie-remove-${i}`} />
          </View>
          <View className="gap-2 md:flex-row">
            <View className="md:flex-[2]">
              <Select<TieItem['category']>
                testID={`tie-kind-${i}`}
                label={lw.kind}
                value={t.category}
                onChange={(category) => set(i, { category, ...(category === 'mixed' ? { players: 2 as const } : {}) })}
                options={(['open', 'mens', 'womens', 'mixed', 'veteran'] as const).map((k) => ({ value: k, label: lw.kinds[k] }))}
              />
            </View>
            <View className="gap-1.5 md:flex-1">
              <Label text={lw.size} />
              <Seg
                testID={`tie-size-${i}`}
                accessibilityLabel={lw.size}
                value={String(t.players)}
                onChange={(v) => set(i, { players: v === '1' ? 1 : 2, tiers: '' })}
                options={[
                  { value: '2', label: lw.doubles },
                  ...(t.category === 'mixed' || pairsOnly ? [] : [{ value: '1', label: lw.singles }]),
                ]}
              />
            </View>
            {tiered ? (
              <View className="md:flex-1">
                <Select<string> testID={`tie-tiers-${i}`} label={lw.places} value={t.tiers} onChange={(tiers) => set(i, { tiers })} options={TIER_OPTIONS[t.players].map((v) => ({ value: v, label: tierLabel(v) }))} />
              </View>
            ) : null}
          </View>
        </View>
      ))}
      {ties.length < 7 ? (
        <View className="flex-row">
          <Button label={lw.addMatch} icon="plus" size="sm" variant="outline" onPress={() => onChange([...ties, { id: nextId(), name: '', category: 'open', players: 2, tiers: '' }])} testID="tie-add" />
        </View>
      ) : null}
    </View>
  );
}

function LeagueSettings({ draft, update, errors }: StepProps) {
  const league = draft.league;
  if (!league) return null;
  const l = oc.categories.league;
  const set = (patch: Partial<typeof league>) =>
    update((x) => (x.league ? { ...x, league: { ...x.league, ...patch } } : x));
  const team = formatCopy[league.formatId];
  const standardTies = (): TieItem[] => league.tieMatches.map((key) => ({ id: key, name: l.tieNames[key], category: key === 'md' || key === 'ms' ? 'mens' : key === 'xd' ? 'mixed' : 'womens', players: key === 'ms' || key === 'ws' ? 1 : 2, tiers: '' }));
  return (
    <View className="gap-4" testID="league-settings">
      <Select<(typeof LEAGUE_TEMPLATES)[number]>
        testID="league-template"
        label={lw.template}
        hint={lw.templateHint}
        value={league.template}
        onChange={(template) => update((x) => applyLeagueTemplate(x, template))}
        options={LEAGUE_TEMPLATES.map((v) => ({ value: v, label: lw.templates[v].label, note: lw.templates[v].note }))}
      />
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
                  league: { ...x.league, formatId, ...(formatId === 'mlp_team' ? { tieMatches: ['wd', 'md', 'xd'] as typeof league.tieMatches, customTies: null } : {}) },
                  format: { ...x.format, stage: formatId === 'team_custom' ? x.format.stage : 'rr_playoffs' },
                }
              : x,
          );
        }}
        options={TEAM_FORMATS.map((f) => ({ value: f.id, label: formatCopy[f.id].name }))}
      />
      <View className="gap-4 md:flex-row">
        <View className="md:flex-1">
          <Select
            testID="league-teams"
            label={l.teams}
            value={String(league.teamCount)}
            onChange={(v) => set({ teamCount: Number(v) })}
            options={[4, 6, 8, 10, 12, 14, 16, 20, 24, 32].map((n) => ({ value: String(n), label: l.teamsOption(n) }))}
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
        <View className="md:flex-1">
          <Field testID="league-player-fee" label={lw.playerFee} hint={lw.playerFeeHint} value={league.playerFee} onChangeText={(playerFee) => set({ playerFee })} error={errors['league.playerFee']} inputMode="numeric" keyboardType="number-pad" />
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
      <View className="gap-2" testID="league-squad-rules">
        <Label text={lw.squadRules} />
        <Text variant="meta" tone="muted">
          {lw.squadRulesHint}
        </Text>
        <View className="flex-row flex-wrap gap-2.5">
          <SmallNumber testID="league-min-men" label={lw.minMen} value={league.minMen} onChange={(minMen) => set({ minMen })} error={errors['league.minMen']} />
          <SmallNumber testID="league-min-women" label={lw.minWomen} value={league.minWomen} onChange={(minWomen) => set({ minWomen })} error={errors['league.minWomen']} />
          <SmallNumber testID="league-min-vets" label={lw.minVeterans} value={league.minVeterans} onChange={(minVeterans) => set({ minVeterans })} error={errors['league.minVeterans']} />
          <SmallNumber testID="league-vet-age" label={lw.veteranAge} value={league.veteranAge} onChange={(veteranAge) => set({ veteranAge })} />
        </View>
        <Checkbox testID="league-tiered" label={lw.tiered} checked={league.tiered} onChange={(tiered) => set({ tiered })} />
        {league.tiered ? (
          <View className="flex-row flex-wrap gap-2.5">
            <SmallNumber testID="league-tier-a" label={lw.tierCount('A')} value={league.tierA} onChange={(tierA) => set({ tierA })} error={errors['league.tierA']} />
            <SmallNumber testID="league-tier-b" label={lw.tierCount('B')} value={league.tierB} onChange={(tierB) => set({ tierB })} error={errors['league.tierB']} />
            <SmallNumber testID="league-tier-c" label={lw.tierCount('C')} value={league.tierC} onChange={(tierC) => set({ tierC })} error={errors['league.tierC']} />
          </View>
        ) : null}
      </View>
      <View className="gap-1.5">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Label text={l.tie} />
          <Button
            label={league.customTies ? lw.standard : lw.customise}
            size="sm"
            variant="ghost"
            onPress={() => set({ customTies: league.customTies ? null : standardTies() })}
            testID="league-tie-mode"
          />
        </View>
        {league.customTies ? (
          <TieEditor ties={league.customTies} tiered={league.tiered} pairsOnly={!sportOf(draft.sport).hasSingles} onChange={(customTies) => set({ customTies })} />
        ) : (
          <View
            role="group"
            accessibilityLabel={l.tie}
            className="flex-row flex-wrap gap-2"
            testID="league-tie"
          >
            {TIE_KEYS.filter((key) => sportOf(draft.sport).hasSingles || (key !== 'ms' && key !== 'ws')).map((key) => {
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
        )}
        <Note testID="league-tie-error" text={errors.tieMatches ?? null} tone="live" />
      </View>
      <View className="gap-1" testID="league-lineup-rules">
        <Label text={lw.lineup} />
        <Checkbox testID="league-one-match" label={lw.onePlayerOneMatch} checked={league.onePlayerOneMatch} onChange={(onePlayerOneMatch) => set({ onePlayerOneMatch })} />
        <Checkbox testID="league-lineup-final" label={lw.lineupFinal} checked={league.lineupFinal} onChange={(lineupFinal) => set({ lineupFinal })} />
        <View className="max-w-[360px]">
          <Field testID="league-lineup-window" label={lw.lineupWindow} value={league.lineupWindow} onChangeText={(lineupWindow) => set({ lineupWindow })} error={errors['league.lineupWindow']} inputMode="numeric" keyboardType="number-pad" maxLength={3} />
        </View>
      </View>
    </View>
  );
}

/** Production: groups, table, playoffs, stage scoring and table points of a league (step 4). */
function LeagueStructure({ draft, update }: Pick<StepProps, 'draft' | 'update'>) {
  const league = draft.league;
  if (!league) return null;
  const set = (patch: Partial<typeof league>) => update((x) => (x.league ? { ...x, league: { ...x.league, ...patch } } : x));
  const plan = league.playoffPlan ?? (draft.format.stage === 'rr_playoffs' ? 'seeded' : 'none');
  const targets = ['', '11', '15', '21'];
  return (
    <View className="gap-4" testID="league-structure">
      <Heading title={lw.structure} />
      <View className="gap-1.5">
        <Label text={lw.groups} />
        <Seg testID="league-groups" accessibilityLabel={lw.groups} value={String(league.groupCount)} onChange={(v) => set({ groupCount: Number(v) })} options={[1, 2, 3, 4, 6, 8].map((n) => ({ value: String(n), label: String(n) }))} />
      </View>
      {league.groupCount > 1 ? (
        <View className="gap-1.5">
          <Label text={lw.tableMode} />
          <Seg testID="league-table-mode" accessibilityLabel={lw.tableMode} value={league.tableMode} onChange={(tableMode) => set({ tableMode })} options={(['per_group', 'combined'] as const).map((v) => ({ value: v, label: tableModeName[v] }))} />
        </View>
      ) : null}
      <Select<(typeof PLAYOFF_PLANS)[number]>
        testID="league-playoffs"
        label={lw.playoffs}
        value={plan}
        onChange={(playoffPlan) => update((x) => (x.league ? { ...x, league: { ...x.league, playoffPlan }, format: { ...x.format, stage: playoffPlan === 'none' ? 'rr' : 'rr_playoffs' } } : x))}
        options={PLAYOFF_PLANS.map((v) => ({ value: v, label: planName[v], disabled: v === 'cross_groups' && ![2, 4, 8].includes(league.groupCount) }))}
      />
      {plan === 'seeded' ? (
        <View className="flex-row">
          <NumberSeg testID="league-playoff-teams" label={lw.playoffTeams} value={league.playoffTeams} options={[2, 4, 6, 8]} onChange={(playoffTeams) => set({ playoffTeams, playoffPlan: 'seeded' })} />
        </View>
      ) : null}
      {plan !== 'none' ? (
        <View className="gap-3">
          <Checkbox testID="league-majority" label={lw.stopAtMajority} checked={league.stopAtMajority} onChange={(stopAtMajority) => set({ stopAtMajority })} />
          <View className="gap-3 md:flex-row">
            <View className="md:flex-1">
              <Select<string> testID="league-semi-target" label={lw.semiTarget} value={league.semiTarget} onChange={(semiTarget) => set({ semiTarget })} options={targets.map((v) => ({ value: v, label: v || lw.sameTarget }))} />
            </View>
            <View className="md:flex-1">
              <Select<string> testID="league-final-target" label={lw.finalTarget} value={league.finalTarget} onChange={(finalTarget) => set({ finalTarget })} options={targets.map((v) => ({ value: v, label: v || lw.sameTarget }))} />
            </View>
          </View>
          <Checkbox testID="league-final-nocap" label={lw.finalNoCap} checked={league.finalNoCap} onChange={(finalNoCap) => set({ finalNoCap })} />
        </View>
      ) : null}
      <View className="gap-1.5">
        <Label text={lw.points} />
        <Seg
          testID="league-points-basis"
          accessibilityLabel={lw.points}
          value={league.pointsBasis ?? 'default'}
          onChange={(v) => set({ pointsBasis: v === 'default' ? null : (v as 'tie' | 'match') })}
          options={[
            { value: 'default', label: lw.pointsDefault },
            { value: 'match', label: lw.pointsBasis.match },
          ]}
        />
      </View>
      <View className="flex-row flex-wrap gap-2.5">
        {league.pointsBasis === 'match' ? (
          <>
            <SmallNumber testID="league-match-win" label={lw.matchWin} value={league.matchWin} onChange={(matchWin) => set({ matchWin })} />
            <SmallNumber testID="league-close-loss" label={lw.closeLoss} value={league.closeLoss} onChange={(closeLoss) => set({ closeLoss })} />
            <SmallNumber testID="league-close-margin" label={lw.closeMargin} value={league.closeMargin} onChange={(closeMargin) => set({ closeMargin })} />
          </>
        ) : null}
        <SmallNumber testID="league-sweep" label={lw.sweepBonus} value={league.sweepBonus} onChange={(sweepBonus) => set({ sweepBonus, pointsBasis: league.pointsBasis ?? 'tie' })} />
        <SmallNumber testID="league-trump" label={lw.trump} value={league.trump} onChange={(trump) => set({ trump, pointsBasis: league.pointsBasis ?? 'tie' })} />
        <SmallNumber testID="league-mixed-adv" label={lw.mixedAdvantage} value={league.mixedAdvantage} onChange={(mixedAdvantage) => set({ mixedAdvantage })} />
      </View>
      <View className="gap-1.5">
        <Label text={lw.tieBreaks} />
        <Seg testID="league-tiebreaks" accessibilityLabel={lw.tieBreaks} value={league.tieBreaks} onChange={(tieBreaks) => set({ tieBreaks })} options={(['official', 'matches_points'] as const).map((v) => ({ value: v, label: lw.tieBreakNames[v] }))} />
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
          sport={draft.sport}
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

function OverrideRow({
  c,
  base,
  onChange,
  sport,
}: {
  c: CategoryItem;
  base: Override;
  onChange: (o: Override | null) => void;
  sport: WizardDraft['sport'];
}) {
  const f = oc.format;
  const o = c.override;
  const prof = sportOf(sport);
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
          {prof.hasSideout ? (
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
          ) : null}
          <NumberSeg
            testID={`override-${c.key}-target`}
            label={sb.target(sport)}
            value={o.target}
            options={prof.targets}
            format={(n) => sb.targetOption(sport, n)}
            onChange={(target) => onChange({ ...o, target })}
          />
          <NumberSeg
            testID={`override-${c.key}-bestof`}
            label={sb.bestOf(sport)}
            value={o.bestOf}
            options={sport === 'pickleball' ? [1, 3] : prof.bestOf}
            format={(n) => sb.bestOfOption(sport, n)}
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
  // A league's own playoff plan decides every place, and per-match points replace the points for a tie won.
  const planned = league && !!draft.league?.playoffPlan;
  const perMatch = league && draft.league?.pointsBasis === 'match';
  const sport = draft.sport;
  const prof = sportOf(sport);
  const pickleball = sport === 'pickleball';
  const goldenAt = goldenFor(draft, rules.target);
  const setTarget = (target: number) =>
    update((x) => ({
      ...x,
      rules: { ...x.rules, target, ...(pickleball ? { timeoutsPerGame: timeoutsForTarget(target) } : {}) },
      // Another sport's cap or tie-break moves with the target (29 all in a game to 21, 6 all in a set of 6).
      ...(pickleball ? {} : { goldenAt: String(goldenDefault(sport, target) ?? '') }),
    }));
  const setDeciding = (value: number) =>
    update((x) => {
      const { decidingTarget: _old, ...rest } = x.rules;
      return { ...x, rules: value > 0 ? { ...rest, decidingTarget: value } : rest };
    });
  return (
    <View className="gap-4" testID="step-format">
      {league ? (
        <LeagueStructure draft={draft} update={update} />
      ) : (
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
      )}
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
      {prof.hasSideout ? (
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
      ) : null}
      {sb.scoreUnitNote(sport) ? (
        <Text testID="format-unit-note" variant="meta" tone="muted">
          {sb.scoreUnitNote(sport)}
        </Text>
      ) : null}
      <View className="flex-row gap-3">
        <NumberSeg
          testID="format-target"
          label={sb.target(sport)}
          value={rules.target}
          options={prof.targets}
          format={(n) => sb.targetOption(sport, n)}
          onChange={setTarget}
        />
        <NumberSeg
          testID="format-bestof"
          label={sb.bestOf(sport)}
          value={rules.bestOf}
          options={pickleball ? [1, 3] : prof.bestOf}
          format={(n) => sb.bestOfOption(sport, n)}
          onChange={(bestOf) => setRules({ bestOf })}
        />
      </View>
      {prof.decidingTargets.length > 0 && rules.bestOf > 1 ? (
        <View className="gap-1.5">
          <Label text={sb.deciding} />
          <Seg
            testID="format-deciding"
            accessibilityLabel={sb.deciding}
            value={String(rules.decidingTarget ?? 0)}
            onChange={(v) => setDeciding(Number(v))}
            options={[0, ...prof.decidingTargets].map((n) => ({ value: String(n), label: n === 0 ? sb.decidingFull : sb.decidingTo(n) }))}
          />
          {rules.decidingTarget !== undefined ? (
            <Text variant="meta" tone="muted">
              {sb.decidingNote}
            </Text>
          ) : null}
        </View>
      ) : null}
      {prof.golden !== 'none' ? (
        <View className="gap-1.5">
          <Label text={sb.winBy(sport)} />
          <Seg
            testID="format-winby"
            accessibilityLabel={sb.winBy(sport)}
            value={draft.golden ? 'golden' : 'two'}
            onChange={(v) =>
              update((x) => ({
                ...x,
                golden: v === 'golden',
                ...(v === 'golden' && !pickleball && !x.goldenAt ? { goldenAt: String(goldenDefault(sport, x.rules.target) ?? '') } : {}),
              }))
            }
            options={[
              { value: 'two', label: sb.winBy2(sport) },
              { value: 'golden', label: sb.golden(sport) },
            ]}
          />
          {draft.golden ? (
            <Text testID="format-golden-note" variant="meta" tone="muted">
              {pickleball ? f.goldenNote(goldenAt) : sb.goldenNote(sport, goldenAt)}
            </Text>
          ) : null}
          {draft.golden ? (
            <View className="max-w-[260px]">
              <Field testID="format-golden-at" label={pickleball ? lw.goldenAt : sb.goldenAt(sport)} hint={lw.goldenAtHint(goldenDefault(sport, rules.target) ?? rules.target - 1)} value={draft.goldenAt} onChangeText={(value) => update((x) => ({ ...x, goldenAt: value }))} inputMode="numeric" keyboardType="number-pad" maxLength={2} />
            </View>
          ) : null}
        </View>
      ) : null}
      {prof.deuce.length > 0 ? (
        <View className="gap-1.5">
          <Label text={sb.deuce} />
          <Seg
            testID="format-deuce"
            accessibilityLabel={sb.deuce}
            value={draft.deuce}
            onChange={(deuce) => update((x) => ({ ...x, deuce }))}
            options={prof.deuce.map((d) => ({ value: d, label: sb.deuceNames[d] }))}
          />
        </View>
      ) : null}
      <View className="gap-1">
        <View className="flex-row">
          <NumberSeg
            testID="format-timeouts"
            label={f.timeouts}
            value={rules.timeoutsPerGame}
            options={pickleball ? [1, 2, 3] : prof.timeouts}
            onChange={(timeoutsPerGame) => setRules({ timeoutsPerGame })}
          />
        </View>
        <Text variant="meta" tone="muted">
          {sb.timeoutsNote(sport)}
        </Text>
      </View>
      {knockout && !planned ? (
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
          options={pickleball ? [15, 20, 30, 40] : prof.unit === 'games' ? [45, 60, 90, 120] : [20, 30, 40, 60]}
          onChange={(matchMinutes) => setFormat({ matchMinutes })}
        />
        {perMatch ? null : (
          <NumberSeg
            testID="format-points"
            label={f.pointsPerWin}
            value={format.pointsPerWin}
            options={[1, 2, 3]}
            onChange={(pointsPerWin) => setFormat({ pointsPerWin })}
          />
        )}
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
                sport={sport}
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
            {league && draft.league ? leagueRules.levelLine[draft.league.tieBreaks] : f.tieBreak}
          </Text>
        </View>
      </View>
      <StructurePreview draft={draft} />
    </View>
  );
}
