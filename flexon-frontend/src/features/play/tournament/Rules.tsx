import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { play } from '@/copy/play';
import { Text, TextLink } from '@/ui';

import type { CategoryView, TournamentView } from '../shared/types';

function RuleLine({ label, text, detail, testID }: { label: string; text: string; detail?: string; testID?: string }) {
  return (
    <View testID={testID} className="border-b border-line py-3 md:flex-row md:gap-6">
      <Text variant="label-strong" className="mb-1 md:mb-0 md:w-[180px]">
        {label}
      </Text>
      <View className="min-w-0 flex-1">
        <Text variant="body">{text}</Text>
        {detail ? (
          <Text variant="meta" tone="muted" className="mt-0.5">
            {detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** One line for each distinct set of scoring rules, labelled by its format and naming the categories it covers. */
function scoringLines(categories: readonly CategoryView[]) {
  const groups = new Map<string, { rules: CategoryView['rules']; names: string[] }>();
  for (const c of categories) {
    const key = JSON.stringify([c.rules.format, c.rules.scoring, c.rules.target, c.rules.bestOf, c.rules.winBy, c.rules.goldenPointAt ?? null]);
    const g = groups.get(key);
    if (g) g.names.push(c.name);
    else groups.set(key, { rules: c.rules, names: [c.name] });
  }
  return [...groups.values()].map(({ rules, names }) => {
    const scoring = play.tournament.scoringWord[rules.scoring] ?? rules.scoring;
    const text =
      rules.format === 'singles'
        ? play.tournament.singlesLine(rules.bestOf, rules.target, rules.winBy, scoring)
        : play.tournament.doublesLine(rules.bestOf, rules.target, rules.winBy, scoring);
    // G-13: a golden point is part of the scoring line ("golden point at 14–14").
    const golden = rules.goldenPointAt === undefined ? '' : `, ${play.tournament.goldenPoint(rules.goldenPointAt)}`;
    return { format: rules.format, text: `${text}${golden}`, names: names.join(', '), timeouts: rules };
  });
}

/** PLAY-014: this tournament's own rules, read from its categories and format, with links into the guide. */
export function Rules({ t }: { t: TournamentView }) {
  const router = useRouter();
  const lines = scoringLines(t.categories);
  const first = t.categories[0]?.rules;
  return (
    <View testID="tab-rules">
      <Text variant="body" tone="muted" className="mb-3">
        {play.tournament.rulesIntro}
      </Text>
      {lines.map((l) => (
        <RuleLine key={l.text + l.names} testID={`rule-${l.format}`} label={play.tournament.rulesFormats[l.format] ?? l.format} text={l.text} detail={l.names} />
      ))}
      <RuleLine testID="rule-standings" label={play.tournament.standingsLabel} text={play.tournament.standingsRule(t.format.pointsPerWin)} />
      {t.format.stage === 'groups' ? <RuleLine label={play.tournament.knockoutLabel} text={play.tournament.knockoutRule} /> : null}
      {first ? <RuleLine label={play.tournament.timeoutsLabel} text={play.tournament.timeoutsRule(first.timeoutsPerGame, first.timeoutSeconds)} /> : null}
      <RuleLine testID="rule-late" label={play.tournament.lateLabel} text={play.tournament.lateRule(t.format.walkoverAfterMinutes)} />
      {t.extraRules.map((r) => (
        <RuleLine key={r.label} label={r.label} text={r.text} />
      ))}
      <View className="mt-4 gap-1">
        <TextLink testID="rules-guide-link" label={play.tournament.guideLink} onPress={() => router.push('/play/rules?section=scoring' as Href)} />
        <TextLink label={play.tournament.guideLinkStandings} onPress={() => router.push('/play/rules?section=flexon' as Href)} />
      </View>
    </View>
  );
}
