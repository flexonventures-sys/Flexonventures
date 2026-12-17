/** The first four steps of the wizard: Type, Details (with Photos), Categories, Format and scoring. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  CATEGORY_FORMATS,
  PARTNER_FORMAT_IDS,
  RULE_LABEL_MAX,
  RULE_TEXT_MAX,
  TIER_IDS,
  formatInfo,
  type FormatId,
  type MediaRef,
  type TournamentType,
} from '@/contract';
import { familyCopy, formatCopy, formatsUi } from '@/copy/formats';
import { leagueRules, leagueWizard as lw, planName, tableModeName, tierPlace } from '@/copy/league';
import { oc } from '@/copy/organiser-create';
import { sportBuilder as sb, sportDetail, sportNames } from '@/copy/sports';
import { timeoutsForTarget } from '@/lib/scoring';
import { SPORT_KEYS, goldenDefault, sportOf } from '@/lib/sports';
import { Button, Checkbox, Chip, DateField, Field, Icon, LabelWithInfo, Seg, Select, Sheet, Text, WithInfo, cx } from '@/ui';


import { StructurePreview } from './StructurePreview';
import {
  goldenFor,
  venueDate,
  PLAYOFF_PLANS,
  setSport,
  setType,
  TIE_KEYS,
  type CategoryItem,
  type TieItem,
  type TierRow,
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

/**
 * Part A rule 1: a number is typed, with three or four quick picks under it. Only a valid number is kept; the
 * limits come from the rules (best of is odd), not from the screen.
 */
export function TypedNumber({
  label,
  value,
  picks,
  min,
  max,
  odd = false,
  onChange,
  format = String,
  hint,
  testID,
}: {
  label: string;
  value: number;
  picks: readonly number[];
  min: number;
  max: number;
  odd?: boolean;
  onChange: (n: number) => void;
  format?: (n: number) => string;
  hint?: string;
  testID: string;
}) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(String(value));
  }
  const t = oc.format.typed;
  const problem = (typed: string): string | null => {
    if (!/^\d{1,3}$/.test(typed.trim())) return t.whole;
    const n = Number(typed);
    if (n < min || n > max) return t.range(min, max);
    if (odd && n % 2 === 0) return t.odd;
    return null;
  };
  const error = problem(text);
  return (
    <View className="min-w-[140px] flex-1 gap-1.5">
      <Field
        testID={testID}
        label={label}
        hint={hint}
        value={text}
        onChangeText={(typed) => {
          setText(typed);
          if (problem(typed) === null) {
            setSeen(Number(typed));
            onChange(Number(typed));
          }
        }}
        error={error ?? undefined}
        inputMode="numeric"
        keyboardType="number-pad"
        maxLength={3}
      />
      <View role="group" accessibilityLabel={t.picks(label)} className="flex-row flex-wrap gap-1.5">
        {picks.map((n) => (
          <Chip
            key={n}
            testID={`${testID}-pick-${n}`}
            label={format(n)}
            selected={value === n && error === null}
            onPress={() => {
              setText(String(n));
              setSeen(n);
              onChange(n);
            }}
          />
        ))}
      </View>
    </View>
  );
}

/** A venue clock typed as "17:30", kept only when it is a real time. */
function TypedClock({ label, hint, value, onChange, picks, testID }: { label: string; hint: string; value: string; onChange: (v: string) => void; picks: readonly string[]; testID: string }) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value);
  }
  const valid = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim());
  return (
    <View className="min-w-[160px] flex-1 gap-1.5">
      <Field
        testID={testID}
        label={label}
        hint={hint}
        value={text}
        onChangeText={(typed) => {
          setText(typed);
          if (valid(typed)) {
            setSeen(typed.trim());
            onChange(typed.trim());
          }
        }}
        error={valid(text) ? undefined : oc.format.firstMatchError}
        inputMode="numeric"
        maxLength={5}
      />
      <View role="group" accessibilityLabel={oc.format.typed.picks(label)} className="flex-row flex-wrap gap-1.5">
        {picks.map((v) => (
          <Chip key={v} testID={`${testID}-pick-${v.replace(':', '')}`} label={v} selected={value === v} onPress={() => (setText(v), setSeen(v), onChange(v))} />
        ))}
      </View>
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
        <LabelWithInfo id="sport-picker" label={sb.sportLabel}>
          <Label text={sb.sportLabel} />
        </LabelWithInfo>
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
          <WithInfo key={type} id={`type-${type}`} title={o.title} grow>
          <Pressable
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
          </WithInfo>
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
            min={draft.editing ? undefined : venueDate(new Date().toISOString())}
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
      <View className="flex-row">
        <TypedNumber
          testID="details-courts"
          label={d.courts}
          value={draft.courtCount}
          picks={[2, 4, 6, 8]}
          min={1}
          max={24}
          onChange={(courtCount) => update((x) => ({ ...x, courtCount }))}
        />
      </View>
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
                maxLength={RULE_LABEL_MAX}
              />
              <Field
                testID={`own-rule-${i}-text`}
                label={oc.ownRules.text(i + 1)}
                hint={oc.ownRules.textHint}
                value={rule.text}
                onChangeText={(text) => setRule({ text })}
                maxLength={RULE_TEXT_MAX}
                multiline
              />
              <View className="flex-row gap-2">
                {i > 0 ? (
                  <Button
                    label={oc.ownRules.moveUp}
                    accessibilityLabel={oc.ownRules.moveUpOf(rule.label || oc.ownRules.text(i + 1))}
                    variant="secondary"
                    size="sm"
                    onPress={() =>
                      update((x) => {
                        const list = [...x.ownRules];
                        const [moved] = list.splice(i, 1);
                        if (moved) list.splice(i - 1, 0, moved);
                        return { ...x, ownRules: list };
                      })
                    }
                    testID={`own-rule-${i}-up`}
                  />
                ) : null}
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
        <View className="flex-row">
          <Button
            testID="own-rule-add"
            label={oc.ownRules.add}
            icon="plus"
            variant="secondary"
            onPress={() => update((x) => ({ ...x, ownRules: [...x.ownRules, { label: '', text: '' }] }))}
          />
        </View>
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
      <Heading title={oc.featured.title} />
      <Checkbox
        testID="wizard-featured"
        label={oc.featured.label}
        detail={draft.coverPhotoId || draft.promoVideo ? oc.featured.ready : oc.featured.needsCreative}
        checked={draft.isFeatured}
        error={errors.isFeatured}
        onChange={(isFeatured) => update((x) => ({ ...x, isFeatured }))}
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
  plays = null,
}: {
  visible: boolean;
  title: string;
  action: string;
  initial: { name: string; limit: string };
  unit: CategoryItem['feeUnit'];
  onClose: () => void;
  onSave: (v: { name: string; limit: string; plays: 'singles' | 'doubles' }) => void;
  /** Adding: Singles or Doubles is asked each time (no starter categories). Null when renaming. */
  plays?: { initial: 'singles' | 'doubles'; pairsOnly: boolean } | null;
}) {
  const [name, setName] = useState(initial.name);
  const [limit, setLimit] = useState(initial.limit);
  const [playsAs, setPlaysAs] = useState<'singles' | 'doubles'>(plays?.initial ?? 'doubles');
  const [errors, setErrors, clearError] = useFormErrors<'name' | 'limit'>();
  const save = () => {
    const next = {
      name: name.trim() ? undefined : oc.errors.categoryName,
      limit: !limit.trim() || (/^\d+$/.test(limit.trim()) && Number(limit) >= 1 && Number(limit) <= 512) ? undefined : oc.errors.limit,
    };
    setErrors(next);
    if (!next.name && !next.limit) onSave({ name: name.trim(), limit: limit.trim(), plays: playsAs });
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
        {plays ? (
          <View className="gap-1.5">
            <Label text={formatsUi.plays} />
            <Seg
              testID="category-plays"
              accessibilityLabel={formatsUi.plays}
              value={playsAs}
              onChange={setPlaysAs}
              options={[
                ...(plays.pairsOnly ? [] : [{ value: 'singles' as const, label: formatsUi.singles }]),
                { value: 'doubles' as const, label: formatsUi.doubles },
              ]}
            />
          </View>
        ) : null}
        <Field
          testID="category-limit"
          label={oc.categories.limit[plays ? (playsAs === 'singles' ? 'player' : 'pair') : unit]}
          hint={oc.categories.limitHint}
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
                hint={oc.categories.limitHint}
                placeholder={oc.categories.noLimit}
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

/** A tie match's possible places for `count` categories: any, one category, or a pair (strongest first). */
const tierOptions = (players: 1 | 2, count: number): string[] => {
  const ids = TIER_IDS.slice(0, count);
  return ['', ...(players === 1 ? ids : ids.flatMap((a, i) => ids.slice(i).map((b) => a + b)))];
};

/** Production: the squads' categories, strongest first: rename, set how many a squad needs, add or remove. */
function TierEditor({ rows, onChange, errors }: { rows: TierRow[]; onChange: (rows: TierRow[]) => void; errors: WizardErrors }) {
  const set = (i: number, patch: Partial<TierRow>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <View className="gap-2" testID="league-tiers">
      <Text variant="meta" tone="muted">
        {lw.tierHint}
      </Text>
      {rows.map((r, i) => {
        const shown = r.name.trim() || (TIER_IDS[i] ?? '');
        return (
          <View key={i} className="flex-row flex-wrap items-end gap-2.5" testID={`league-tier-row-${i}`}>
            <View className="min-w-[160px] flex-[2]">
              <Field testID={`league-tier-name-${i}`} label={lw.tierName(i + 1)} value={r.name} placeholder={TIER_IDS[i]} onChangeText={(name) => set(i, { name })} maxLength={24} />
            </View>
            <SmallNumber testID={`league-tier-count-${i}`} label={lw.tierPlayers} value={r.count} onChange={(count) => set(i, { count })} error={errors[`league.tier.${i}`]} />
            <Button label={oc.photos.remove} icon="x" size="sm" variant="ghost" accessibilityLabel={lw.removeTier(shown)} onPress={() => onChange(rows.filter((_, k) => k !== i))} disabled={rows.length <= 1} testID={`league-tier-remove-${i}`} />
          </View>
        );
      })}
      {rows.length < TIER_IDS.length ? (
        <View className="flex-row">
          <Button label={lw.addTier} icon="plus" size="sm" variant="outline" onPress={() => onChange([...rows, { name: TIER_IDS[rows.length] ?? '', count: '' }])} testID="league-tier-add" />
        </View>
      ) : null}
    </View>
  );
}

/** Production: the matches of a tie, one row each: name, who plays, singles or doubles, the places' categories. */
function TieEditor({ ties, tiers, onChange, pairsOnly = false }: { ties: TieItem[]; tiers: TierRow[] | null; onChange: (ties: TieItem[]) => void; pairsOnly?: boolean }) {
  const nameOf = (id: string) => tiers?.[TIER_IDS.indexOf(id as (typeof TIER_IDS)[number])]?.name.trim() || id;
  const placesLabel = (t: string) => (t ? tierPlace(t.split('').map(nameOf)) : lw.anyPlaces);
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
            {tiers ? (
              <View className="md:flex-1">
                <Select<string> testID={`tie-tiers-${i}`} label={lw.places} value={tierOptions(t.players, tiers.length).includes(t.tiers) ? t.tiers : ''} onChange={(places) => set(i, { tiers: places })} options={tierOptions(t.players, tiers.length).map((v) => ({ value: v, label: placesLabel(v) }))} />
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
  const standardTies = (): TieItem[] => league.tieMatches.map((key) => ({ id: key, name: l.tieNames[key], category: key === 'md' || key === 'ms' ? 'mens' : key === 'xd' ? 'mixed' : 'womens', players: key === 'ms' || key === 'ws' ? 1 : 2, tiers: '' }));
  return (
    <View className="gap-4" testID="league-settings">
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
          <TierEditor rows={league.tierRows} onChange={(tierRows) => set({ tierRows })} errors={errors} />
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
          <TieEditor ties={league.customTies} tiers={league.tiered ? league.tierRows : null} pairsOnly={!sportOf(draft.sport).hasSingles} onChange={(customTies) => set({ customTies })} />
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
function LeagueStructure({ draft, update, errors = {} }: Pick<StepProps, 'draft' | 'update'> & { errors?: WizardErrors }) {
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
        <Seg
          testID="league-groups"
          accessibilityLabel={lw.groups}
          value={String(league.groupCount)}
          // Crossed groups need 1, 2, 4 or 8 groups: another count falls back to a seeded playoff.
          onChange={(v) => set({ groupCount: Number(v), ...(league.playoffPlan === 'cross_groups' && ![1, 2, 4, 8].includes(Number(v)) ? { playoffPlan: 'seeded' as const } : {}) })}
          options={[1, 2, 3, 4, 6, 8].map((n) => ({ value: String(n), label: String(n) }))}
        />
        <Note testID="league-groups-error" text={errors['league.groups'] ?? null} tone="live" />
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
        error={errors['league.playoffs']}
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
    : { name: '', limit: '' };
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
          plays={sheet.mode === 'add' ? { initial: draft.type === 'singles' ? 'singles' : 'doubles', pairsOnly: !sportOf(draft.sport).hasSingles } : null}
          onClose={() => setSheet(null)}
          onSave={({ name, limit, plays }) => {
            if (sheet?.mode === 'rename')
              update((x) => ({
                ...x,
                categories: x.categories.map((y) =>
                  y.key === sheet.key ? { ...y, name, limit } : y,
                ),
              }));
            else {
              // A new category: nothing pre-filled but its name, limit and Singles or Doubles.
              const singles = plays === 'singles';
              const added: CategoryItem = {
                key: `add-${Date.now().toString(36)}`,
                name,
                discipline: singles ? 'singles' : 'doubles',
                eligibility: 'open',
                limit,
                fee: '',
                feeUnit: singles ? 'player' : 'pair',
                isOffered: true,
                override: null,
                ceiling: '',
                minAge: '',
                maxAge: '',
                formatId: null,
                rounds: '',
                id: null,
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
          <TypedNumber
            testID={`override-${c.key}-target`}
            label={sb.target(sport)}
            value={o.target}
            picks={prof.targets}
            min={1}
            max={99}
            format={(n) => sb.targetOption(sport, n)}
            onChange={(target) => onChange({ ...o, target })}
          />
          <TypedNumber
            testID={`override-${c.key}-bestof`}
            label={sb.bestOf(sport)}
            value={o.bestOf}
            picks={prof.bestOf}
            min={1}
            max={9}
            odd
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
        <LeagueStructure draft={draft} update={update} errors={errors} />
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
      <View className="flex-row flex-wrap gap-3">
        <TypedNumber
          testID="format-target"
          label={sb.target(sport)}
          value={rules.target}
          picks={prof.targets}
          min={1}
          max={99}
          format={(n) => sb.targetOption(sport, n)}
          onChange={setTarget}
        />
        <TypedNumber
          testID="format-bestof"
          label={sb.bestOf(sport)}
          value={rules.bestOf}
          picks={prof.bestOf}
          min={1}
          max={9}
          odd
          format={(n) => sb.bestOfOption(sport, n)}
          onChange={(bestOf) => setRules({ bestOf })}
        />
        {prof.unit === 'points' && !draft.golden ? (
          <TypedNumber
            testID="format-winby-n"
            label={f.winByLead}
            hint={f.winByHint}
            value={rules.winBy}
            picks={[1, 2]}
            min={1}
            max={5}
            onChange={(winBy) => setRules({ winBy })}
          />
        ) : null}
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
          <TypedNumber
            testID="format-timeouts"
            label={f.timeouts}
            value={rules.timeoutsPerGame}
            picks={pickleball ? [1, 2, 3] : prof.timeouts}
            min={0}
            max={9}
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
      <View className="flex-row flex-wrap gap-3">
        <TypedNumber
          testID="format-length"
          label={f.matchLength}
          value={format.matchMinutes}
          picks={pickleball ? [15, 20, 30, 40] : prof.unit === 'games' ? [45, 60, 90, 120] : [20, 30, 40, 60]}
          min={10}
          max={120}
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
      <View className="flex-row flex-wrap gap-3">
        <TypedClock
          testID="format-first-match"
          label={f.firstMatch}
          hint={f.firstMatchHint}
          value={format.firstMatchTime}
          picks={['07:00', '09:00', '17:00', '19:00']}
          onChange={(firstMatchTime) => setFormat({ firstMatchTime })}
        />
        <TypedNumber
          testID="format-walkover"
          label={f.walkover}
          hint={f.walkoverHint}
          value={format.walkoverAfterMinutes}
          picks={[5, 10, 15]}
          min={0}
          max={60}
          onChange={(walkoverAfterMinutes) => setFormat({ walkoverAfterMinutes })}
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
