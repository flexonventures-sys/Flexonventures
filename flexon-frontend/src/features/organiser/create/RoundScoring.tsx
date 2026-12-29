/**
 * Production: the scoring of each round in the Tournament Builder ("groups to 11, semi-finals best of 3, final to
 * 15"). A round plays the category's scoring until the organiser gives it its own; one tap puts it back.
 */
import { View } from 'react-native';

import { CATEGORY_FORMATS, type RoundKey, type RoundRules, type ScoringRules, type SportKey, type StageRules } from '@/contract';
import { builder as b } from '@/copy/builder';
import { roundKeyName, scoringText } from '@/copy/category';
import { oc } from '@/copy/organiser-create';
import { sportBuilder as sb } from '@/copy/sports';
import { withRoundRules } from '@/lib/scoring';
import { goldenDefault, sportOf } from '@/lib/sports';
import { Button, Seg, Text, cx } from '@/ui';

import type { CategoryItem, WizardDraft } from './draft';
import { TypedNumber } from './TypedNumber';

/** The rounds a league plan has after its round robin. */
const PLAN_ROUNDS: Record<string, readonly RoundKey[]> = {
  none: [],
  seeded: ['quarter_final', 'semi_final', 'final'],
  cross_groups: ['quarter_final', 'semi_final', 'final'],
  page: ['qualifier', 'final'],
  gold_silver: ['qualifier', 'semi_final', 'final'],
  second_groups: ['second_group', 'quarter_final', 'semi_final', 'final'],
};

/** The rounds a stage has, in playing order; none for the formats that are made round by round. */
export function roundKeysFor(draft: Pick<WizardDraft, 'type' | 'format' | 'thirdPlace' | 'league'>, own?: Pick<CategoryItem, 'formatId' | 'third'>): RoundKey[] {
  if (draft.type === 'league') {
    const plan = draft.league?.playoffPlan ?? (draft.format.stage === 'rr_playoffs' ? 'seeded' : 'none');
    return ['group', ...(PLAN_ROUNDS[plan] ?? [])];
  }
  const format = CATEGORY_FORMATS.find((f) => f.id === own?.formatId);
  const stage = format?.stage ?? (draft.format.stage === 'rr_playoffs' ? 'groups' : draft.format.stage);
  if (stage === 'rounds') return [];
  if (stage === 'rr') return ['group'];
  const third = own?.third ?? format?.thirdPlace ?? draft.thirdPlace;
  return [...(stage === 'groups' ? (['group'] as const) : []), 'round_of_32', 'round_of_16', 'quarter_final', 'semi_final', ...(third === 'match' ? (['third_place'] as const) : []), 'final'];
}

type RowProps = {
  round: RoundKey;
  base: ScoringRules;
  inherited: RoundRules | undefined;
  own: RoundRules | undefined;
  sport: SportKey;
  onChange: (rules: RoundRules | undefined) => void;
  testID: string;
};

function RoundRow({ round, base, inherited, own, sport, onChange, testID }: RowProps) {
  const profile = sportOf(sport);
  const parent = withRoundRules(base, inherited);
  const rules = withRoundRules(parent, own);
  const name = roundKeyName[round];
  const set = (patch: Partial<RoundRules>) => onChange({ ...own, ...patch });
  const golden = rules.goldenPointAt;
  return (
    <View testID={testID} className={cx('border-b border-line-soft py-2.5', own ? 'border-l-4 border-l-text pl-3' : '')}>
      <View className="flex-row items-center gap-3">
        <View className="min-w-0 flex-1">
          <Text variant="label-strong">{name}</Text>
          <Text variant="body-sm" tone={own ? 'default' : 'muted'} testID={`${testID}-line`}>
            {scoringText(rules, sport)}
          </Text>
        </View>
        <Button
          testID={own ? `${testID}-same` : `${testID}-own`}
          label={own ? (inherited ? b.rounds.inherited : b.rounds.same) : b.rounds.own}
          accessibilityLabel={own ? b.rounds.sameOf(name) : b.rounds.ownOf(name)}
          size="sm"
          variant={own ? 'ghost' : 'outline'}
          onPress={() => onChange(own ? undefined : { target: parent.target, bestOf: parent.bestOf, goldenPointAt: parent.goldenPointAt ?? null })}
        />
      </View>
      {own ? (
        <View className="mt-3 gap-3">
          <View className="flex-row flex-wrap gap-3">
            <TypedNumber
              testID={`${testID}-target`}
              label={sb.target(sport)}
              value={rules.target}
              picks={profile.targets}
              min={1}
              max={99}
              format={(n) => sb.targetOption(sport, n)}
              onChange={(target) => set({ target, ...(golden === undefined ? {} : { goldenPointAt: goldenDefault(sport, target) ?? target - 1 }) })}
            />
            <TypedNumber
              testID={`${testID}-bestof`}
              label={sb.bestOf(sport)}
              value={rules.bestOf}
              picks={profile.bestOf}
              min={1}
              max={9}
              odd
              format={(n) => sb.bestOfOption(sport, n)}
              onChange={(bestOf) => set({ bestOf })}
            />
          </View>
          {profile.hasSideout ? (
            <Seg
              testID={`${testID}-scoring`}
              accessibilityLabel={`${oc.format.scoring}, ${name}`}
              value={rules.scoring}
              onChange={(scoring) => set({ scoring })}
              options={(['sideout', 'rally'] as const).map((v) => ({ value: v, label: oc.format.scoringNames[v] }))}
            />
          ) : null}
          {profile.golden !== 'none' ? (
            <View className="gap-3">
              <Seg
                testID={`${testID}-winby`}
                accessibilityLabel={`${sb.winBy(sport)}, ${name}`}
                value={golden === undefined ? 'two' : 'golden'}
                onChange={(v) => set({ goldenPointAt: v === 'golden' ? (goldenDefault(sport, rules.target) ?? rules.target - 1) : null })}
                options={[
                  { value: 'two', label: sb.winBy2(sport) },
                  { value: 'golden', label: sb.golden(sport) },
                ]}
              />
              {golden !== undefined ? (
                <View className="max-w-[260px] flex-row">
                  <TypedNumber testID={`${testID}-golden`} label={sb.goldenAt(sport)} value={golden} picks={[]} min={1} max={99} onChange={(goldenPointAt) => set({ goldenPointAt })} />
                </View>
              ) : null}
            </View>
          ) : null}
          {profile.decidingTargets.length > 0 && rules.bestOf > 1 ? (
            <View className="flex-row">
              <TypedNumber
                testID={`${testID}-deciding`}
                label={sb.deciding}
                hint={sb.decidingHint}
                value={rules.decidingTarget ?? 0}
                picks={[0, ...profile.decidingTargets]}
                min={0}
                max={21}
                format={(n) => (n === 0 ? sb.decidingFull : sb.decidingTo(n))}
                onChange={(n) => set({ decidingTarget: n > 0 ? n : null })}
              />
            </View>
          ) : null}
          <View className="flex-row">
            <TypedNumber
              testID={`${testID}-timeouts`}
              label={oc.format.timeouts}
              value={rules.timeoutsPerGame}
              picks={profile.timeouts}
              min={0}
              max={9}
              onChange={(timeoutsPerGame) => set({ timeoutsPerGame })}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Each round and the scoring it plays; `inherited` is the tournament's (step 4) under a category's own. */
export function RoundScoring({
  rounds,
  base,
  value,
  inherited = null,
  sport,
  onChange,
  testID,
}: {
  rounds: readonly RoundKey[];
  base: ScoringRules;
  value: StageRules | null;
  inherited?: StageRules | null;
  sport: SportKey;
  onChange: (value: StageRules | null) => void;
  testID: string;
}) {
  return (
    <View testID={testID} className="border-t border-line-soft">
      {rounds.map((round) => (
        <RoundRow
          key={round}
          round={round}
          testID={`${testID}-${round}`}
          base={base}
          inherited={inherited?.[round]}
          own={value?.[round]}
          sport={sport}
          onChange={(rules) => {
            const { [round]: _old, ...rest } = value ?? {};
            const next = rules ? { ...rest, [round]: rules } : rest;
            onChange(Object.keys(next).length > 0 ? next : null);
          }}
        />
      ))}
    </View>
  );
}
