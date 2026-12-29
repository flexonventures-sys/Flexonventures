/**
 * Production: what a handbook sets for one category, in folds that say what is set while they are closed: rating and
 * age limits, groups and third place, scoring by round, its session, prizes, an early fee and the fewest entries.
 * Everything is optional.
 */
import { View } from 'react-native';

import { CATEGORY_FORMATS, type RoundKey, type ScoringRules } from '@/contract';
import { builder as b } from '@/copy/builder';
import { eligibilityLine, groupsLine, roundKeyName, roundLines, sessionLine } from '@/copy/category';
import { oc } from '@/copy/organiser-create';
import { bountyCopy, secondChance } from '@/copy/second-chance';
import { Button, Checkbox, DateField, Field, Seg, Select, Text } from '@/ui';

import { ageOf, ceilingOf, type CategoryItem, type WizardDraft, type WizardErrors } from './draft';
import { Fold } from './parts';
import { RoundScoring, roundKeysFor } from './RoundScoring';

const numeric = { inputMode: 'numeric', keyboardType: 'number-pad' } as const;
const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : null);

const Problem = ({ text, testID }: { text: string | undefined; testID: string }) =>
  text ? (
    <Text role="alert" variant="label" tone="live" testID={testID}>
      {text}
    </Text>
  ) : null;

type PrizeRow = CategoryItem['prizes'][number];

/** The prize table: a place, its cash, and anything else that comes with it. */
export function PrizeEditor({ value, onChange, error, testID }: { value: readonly PrizeRow[]; onChange: (rows: PrizeRow[]) => void; error?: string | undefined; testID: string }) {
  const set = (i: number, patch: Partial<PrizeRow>) => onChange(value.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  return (
    <View testID={testID} className="gap-3">
      <Text variant="meta" tone="muted">
        {b.prizes.hint}
      </Text>
      {value.map((p, i) => (
        <View key={i} testID={`${testID}-${i}`} className="flex-row flex-wrap items-end gap-2.5 border-b border-line-soft pb-3">
          <View className="min-w-[130px] flex-[2]">
            <Field testID={`${testID}-${i}-place`} label={b.prizes.place} placeholder={b.prizes.placeHint} value={p.place} onChangeText={(place) => set(i, { place })} maxLength={60} />
          </View>
          <View className="min-w-[100px] flex-1">
            <Field testID={`${testID}-${i}-amount`} label={b.prizes.amount} value={p.amount} onChangeText={(amount) => set(i, { amount: amount.replace(/[,\s]/g, '') })} maxLength={9} {...numeric} />
          </View>
          <View className="min-w-[150px] flex-[2]">
            <Field testID={`${testID}-${i}-note`} label={b.prizes.note} placeholder={b.prizes.noteHint} value={p.note} onChangeText={(note) => set(i, { note })} maxLength={160} />
          </View>
          <Button
            testID={`${testID}-${i}-remove`}
            label={oc.categories.remove}
            accessibilityLabel={b.prizes.remove(p.place)}
            icon="x"
            size="sm"
            variant="ghost"
            onPress={() => onChange(value.filter((_, k) => k !== i))}
          />
        </View>
      ))}
      <Problem text={error} testID={`${testID}-error`} />
      <View className="flex-row flex-wrap gap-2">
        {value.length === 0 ? (
          <Button testID={`${testID}-podium`} label={b.prizes.podium} size="sm" variant="outline" onPress={() => onChange(b.prizes.podiumPlaces.map((place) => ({ place, amount: '', note: '' })))} />
        ) : null}
        <Button testID={`${testID}-add`} label={b.prizes.add} icon="plus" size="sm" variant="outline" onPress={() => onChange([...value, { place: '', amount: '', note: '' }])} />
      </View>
    </View>
  );
}

const rupees = (text: string) => `₹${(whole(text) ?? 0).toLocaleString('en-IN')}`;

/** What each fold says while it is closed. */
export function handbookSummary(c: CategoryItem, draft: WizardDraft, base: ScoringRules) {
  const none = b.category.none;
  const [minAge, maxAge] = [ageOf(c.minAge) ?? null, ageOf(c.maxAge) ?? null];
  const who = eligibilityLine({
    ratingCeiling: ceilingOf(c.ceiling) ?? null,
    ratingFloor: ceilingOf(c.floor) ?? null,
    ratingSource: c.ratingSource,
    ageGroup: minAge || maxAge ? { minAge, maxAge } : null,
    ageOn: c.ageOn || null,
    pairAge: ageOf(c.pairAge) ?? null,
  });
  const ownGroups = c.groups.trim() || c.through.trim() || c.wildcards.trim();
  const draw = [
    ownGroups ? groupsLine(whole(c.groups) ?? draft.format.groupCount, whole(c.through) ?? draft.format.qualifiersPerGroup, whole(c.wildcards) ?? 0) : null,
    c.third ? `${oc.format.thirdPlace}: ${oc.format.thirdPlaceOptions[c.third].toLowerCase()}` : null,
  ];
  const money = [c.minEntries.trim() ? `At least ${c.minEntries} entries` : null, c.earlyFee.trim() ? `${rupees(c.earlyFee)} early` : null];
  return {
    who: [c.invited ? secondChance.invited : null, who || null].filter(Boolean).join('. ') || none.who,
    draw: draw.filter(Boolean).join('. ') || none.draw,
    rounds:
      roundLines(base, c.stageRules, draft.sport)
        .map((l) => `${l.label}: ${l.text}`)
        .join('. ') || none.rounds,
    session: sessionLine({ playsOn: c.playsOn || null, startsAt: c.startsAt || null, endsAt: c.endsAt || null }) || none.session,
    prizes:
      [...c.prizes.map((p) => [p.place || '…', p.amount ? rupees(p.amount) : null].filter(Boolean).join(' ')), ...(Object.values(c.bounties).some((v) => (whole(v ?? '') ?? 0) > 0) ? [bountyCopy.summary] : [])].join(', ') || none.prizes,
    second: c.reEntry ? secondChance.foldLine(c.reEntry.places, whole(c.reEntry.fee) ? rupees(c.reEntry.fee) : secondChance.free) : none.second,
    money: money.filter(Boolean).join(', ') || none.money,
  };
}

type Props = { c: CategoryItem; draft: WizardDraft; base: ScoringRules; errors: WizardErrors; onChange: (patch: Partial<CategoryItem>) => void };

function Limits({ c, errors, onChange }: Pick<Props, 'c' | 'errors' | 'onChange'>) {
  const id = `cat-${c.key}`;
  const k = `cat.${c.key}`;
  const e = oc.categories.eligible;
  const aged = !!(c.minAge.trim() || c.maxAge.trim() || c.pairAge.trim());
  return (
    <>
      <Checkbox testID={`${id}-invited`} label={secondChance.invite} detail={secondChance.inviteDetail} checked={c.invited} onChange={(invited) => onChange({ invited })} />
      <View className="gap-1.5">
        <Text variant="label-strong" className="text-[13px]">
          {b.rating.source}
        </Text>
        <Seg
          testID={`${id}-rating-source`}
          accessibilityLabel={`${b.rating.source}, ${c.name}`}
          value={c.ratingSource}
          onChange={(ratingSource) => onChange({ ratingSource })}
          options={(['dupr', 'flexon'] as const).map((v) => ({ value: v, label: b.rating.sources[v] }))}
        />
        <Text variant="meta" tone="muted">
          {b.rating[c.ratingSource]}
        </Text>
      </View>
      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <Field testID={`${id}-floor`} label={b.rating.floor} value={c.floor} onChangeText={(floor) => onChange({ floor })} inputMode="decimal" keyboardType="decimal-pad" maxLength={4} />
        </View>
        <View className="flex-1">
          <Field testID={`${id}-ceiling`} label={b.rating.ceiling} value={c.ceiling} onChangeText={(ceiling) => onChange({ ceiling })} inputMode="decimal" keyboardType="decimal-pad" maxLength={4} />
        </View>
      </View>
      <Problem text={errors[`${k}.ceiling`]} testID={`${id}-ceiling-error`} />
      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <Field testID={`${id}-min-age`} label={e.minAge} value={c.minAge} onChangeText={(minAge) => onChange({ minAge })} maxLength={2} {...numeric} />
        </View>
        <View className="flex-1">
          <Field testID={`${id}-max-age`} label={e.maxAge} value={c.maxAge} onChangeText={(maxAge) => onChange({ maxAge })} maxLength={2} {...numeric} />
        </View>
      </View>
      <Problem text={errors[`${k}.age`]} testID={`${id}-age-error`} />
      {c.discipline !== 'singles' ? (
        <Field testID={`${id}-pair-age`} label={b.rating.pairAge} hint={b.rating.pairAgeHint} value={c.pairAge} onChangeText={(pairAge) => onChange({ pairAge })} error={errors[`${k}.pairAge`]} maxLength={2} {...numeric} />
      ) : null}
      {aged ? <DateField testID={`${id}-age-on`} label={b.rating.ageOn} hint={b.rating.ageOnHint} value={c.ageOn} onChange={(ageOn) => onChange({ ageOn })} /> : null}
    </>
  );
}

function DrawFields({ c, draft, errors, onChange, stage }: Omit<Props, 'base'> & { stage: 'groups' | 'ko' }) {
  const id = `cat-${c.key}`;
  const problem = errors[`cat.${c.key}.groups`];
  const box = (key: 'groups' | 'through' | 'wildcards', label: string, placeholder: string) => (
    <View className="min-w-[90px] flex-1">
      <Field testID={`${id}-${key}`} label={label} placeholder={placeholder} value={c[key]} onChangeText={(v) => onChange({ [key]: v })} maxLength={2} {...numeric} />
    </View>
  );
  return (
    <>
      {stage === 'groups' ? (
        <>
          <View className="flex-row flex-wrap items-end gap-2.5">
            {box('groups', b.draw.groups, String(draft.format.groupCount))}
            {box('through', b.draw.through, String(draft.format.qualifiersPerGroup))}
            {box('wildcards', b.draw.wildcards, String(draft.format.wildcards ?? 0))}
          </View>
          <Problem text={problem} testID={`${id}-groups-error`} />
          {problem ? null : (
            <Text variant="meta" tone="muted">
              {`${b.draw.hint} ${b.draw.wildcardsHint}`}
            </Text>
          )}
        </>
      ) : null}
      <Select<string>
        testID={`${id}-third`}
        label={b.draw.third}
        value={c.third ?? 'tournament'}
        onChange={(v) => onChange({ third: v === 'none' || v === 'match' || v === 'consolation' ? v : null })}
        options={[{ value: 'tournament', label: b.draw.asTournament }, ...(['none', 'match', 'consolation'] as const).map((v) => ({ value: v, label: oc.format.thirdPlaceOptions[v] }))]}
      />
    </>
  );
}

/** Cash for every match won: one box for each round this category has. */
function Bounties({ c, rounds, onChange }: Pick<Props, 'c' | 'onChange'> & { rounds: readonly RoundKey[] }) {
  return (
    <View className="gap-1.5" testID={`cat-${c.key}-bounties`}>
      <Text variant="label-strong" className="text-[13px]">
        {bountyCopy.title}
      </Text>
      <Text variant="meta" tone="muted">
        {bountyCopy.hint}
      </Text>
      <View className="flex-row flex-wrap gap-2.5">
        {rounds.map((round) => (
          <View key={round} className="min-w-[130px] flex-1 basis-[30%]">
            <Field
              testID={`cat-${c.key}-bounty-${round}`}
              label={roundKeyName[round]}
              value={c.bounties[round] ?? ''}
              onChangeText={(v) => onChange({ bounties: { ...c.bounties, [round]: v.replace(/[,\s]/g, '') } })}
              maxLength={7}
              {...numeric}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

/** A second chance for those knocked out in the groups: how many come back, what it costs, and how they play. */
function SecondChanceFields({ c, error, onChange }: Pick<Props, 'c' | 'onChange'> & { error: string | undefined }) {
  const id = `cat-${c.key}`;
  const second = c.reEntry;
  const set = (patch: Partial<NonNullable<CategoryItem['reEntry']>>) => (second ? onChange({ reEntry: { ...second, ...patch } }) : undefined);
  return (
    <>
      <Checkbox testID={`${id}-second-on`} label={secondChance.on} detail={secondChance.onDetail} checked={!!second} onChange={(on) => onChange({ reEntry: on ? { places: '8', fee: c.fee, groups: '0', note: '' } : null })} />
      {second ? (
        <>
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <Field testID={`${id}-second-places`} label={secondChance.places} value={second.places} onChangeText={(places) => set({ places })} maxLength={3} {...numeric} />
            </View>
            <View className="flex-1">
              <Field testID={`${id}-second-fee`} label={secondChance.fee} value={second.fee} onChangeText={(fee) => set({ fee })} maxLength={7} {...numeric} />
            </View>
          </View>
          <Field testID={`${id}-second-groups`} label={secondChance.groups} hint={secondChance.groupsHint} value={second.groups} onChangeText={(groups) => set({ groups })} maxLength={2} {...numeric} />
          <Field testID={`${id}-second-note`} label={secondChance.note} placeholder={secondChance.notePlaceholder} value={second.note} onChangeText={(note) => set({ note })} maxLength={200} />
          <Problem text={error} testID={`${id}-second-error`} />
        </>
      ) : null}
    </>
  );
}

export function CategoryHandbook({ c, draft, base, errors, onChange }: Props) {
  const k = `cat.${c.key}`;
  const id = `cat-${c.key}`;
  const s = b.category.sections;
  const line = handbookSummary(c, draft, base);
  const rounds = roundKeysFor(draft, c);
  const stage = CATEGORY_FORMATS.find((f) => f.id === c.formatId)?.stage ?? draft.format.stage;
  const sessionError = errors[`${k}.session`];
  return (
    <View testID={`${id}-handbook`}>
      <Fold testID={`${id}-who-fold`} title={s.who} summary={line.who} hasError={!!(errors[`${k}.ceiling`] ?? errors[`${k}.age`] ?? errors[`${k}.pairAge`])}>
        <Limits c={c} errors={errors} onChange={onChange} />
      </Fold>
      {stage === 'groups' || stage === 'ko' ? (
        <Fold testID={`${id}-draw-fold`} title={s.draw} summary={line.draw} hasError={!!errors[`${k}.groups`]}>
          <DrawFields c={c} draft={draft} errors={errors} onChange={onChange} stage={stage} />
        </Fold>
      ) : null}
      {rounds.length > 0 ? (
        <Fold testID={`${id}-rounds-fold`} title={s.rounds} summary={line.rounds}>
          <Text variant="meta" tone="muted">
            {b.rounds.introCategory}
          </Text>
          <RoundScoring testID={`${id}-round`} rounds={rounds} base={base} value={c.stageRules} inherited={draft.stageRules} sport={draft.sport} onChange={(stageRules) => onChange({ stageRules })} />
        </Fold>
      ) : null}
      <Fold testID={`${id}-session-fold`} title={s.session} summary={line.session} hasError={!!sessionError}>
        <DateField testID={`${id}-day`} label={b.session.day} value={c.playsOn} min={draft.startsOn || undefined} max={draft.endsOn || undefined} onChange={(playsOn) => onChange({ playsOn })} />
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Field testID={`${id}-from`} label={b.session.from} placeholder="18:00" value={c.startsAt} onChangeText={(startsAt) => onChange({ startsAt })} inputMode="numeric" maxLength={5} />
          </View>
          <View className="flex-1">
            <Field testID={`${id}-until`} label={b.session.to} placeholder="20:30" value={c.endsAt} onChangeText={(endsAt) => onChange({ endsAt })} inputMode="numeric" maxLength={5} />
          </View>
        </View>
        <Problem text={sessionError} testID={`${id}-session-error`} />
        <Text variant="meta" tone="muted">
          {b.session.hint}
        </Text>
      </Fold>
      <Fold testID={`${id}-prizes-fold`} title={s.prizes} summary={line.prizes} hasError={!!errors[`${k}.prizes`]}>
        <PrizeEditor testID={`${id}-prize`} value={c.prizes} onChange={(prizes) => onChange({ prizes })} error={errors[`${k}.prizes`]} />
        {rounds.length > 0 ? <Bounties c={c} rounds={rounds} onChange={onChange} /> : null}
      </Fold>
      {stage === 'groups' ? (
        <Fold testID={`${id}-second-fold`} title={secondChance.fold} summary={line.second} hasError={!!errors[`${k}.reEntry`]}>
          <SecondChanceFields c={c} error={errors[`${k}.reEntry`]} onChange={onChange} />
        </Fold>
      ) : null}
      <Fold testID={`${id}-money-fold`} title={s.money} summary={line.money} hasError={!!(errors[`${k}.early`] ?? errors[`${k}.min`])}>
        <View className="gap-2.5 md:flex-row">
          <View className="md:flex-1">
            <Field testID={`${id}-early-fee`} label={b.money.early} hint={b.money.hint} value={c.earlyFee} onChangeText={(earlyFee) => onChange({ earlyFee })} maxLength={7} {...numeric} />
          </View>
          <View className="md:flex-1">
            <DateField testID={`${id}-early-until`} label={b.money.until} value={c.earlyUntil} max={draft.startsOn || undefined} onChange={(earlyUntil) => onChange({ earlyUntil })} />
          </View>
        </View>
        <Problem text={errors[`${k}.early`]} testID={`${id}-early-error`} />
        <Field testID={`${id}-min-entries`} label={b.money.min} hint={b.money.minHint} value={c.minEntries} onChangeText={(minEntries) => onChange({ minEntries })} error={errors[`${k}.min`]} maxLength={3} {...numeric} />
      </Fold>
    </View>
  );
}
