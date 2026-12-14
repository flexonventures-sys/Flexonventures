import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { groupName, leagueRules, leagueUi, planNote, pointsLine } from '@/copy/league';
import { play } from '@/copy/play';
import { sportScoringLine } from '@/copy/sports';
import type { SportKey } from '@/contract';
import { Text, TextLink } from '@/ui';

import type { CategoryView, TournamentView } from '../shared/types';

function RuleLine({ label, text, detail, testID }: { label: string; text: string; detail?: string; testID?: string }) {
  return (
    <View testID={testID} className="border-b border-line py-3 md:flex-row md:gap-6">
      <Text variant="label-strong" className="mb-1 md:mb-0 md:w-[180px]">
        {label}
      </Text>
      <View className="min-w-0 flex-1">
        {/* Own rules can run to a handbook section: one paragraph a line, "- " lines as bullet points. */}
        {text.split('\n').filter((line) => line.trim()).map((line, i) => {
          const bullet = /^\s*[-*•]\s+/.test(line);
          return (
            <Text key={i} variant="body" className={i > 0 ? 'mt-1' : undefined}>
              {bullet ? `•  ${line.replace(/^\s*[-*•]\s+/, '')}` : line}
            </Text>
          );
        })}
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
function scoringLines(categories: readonly CategoryView[], sport: SportKey) {
  const groups = new Map<string, { rules: CategoryView['rules']; names: string[] }>();
  for (const c of categories) {
    const key = JSON.stringify([c.rules.format, c.rules.scoring, c.rules.target, c.rules.bestOf, c.rules.winBy, c.rules.goldenPointAt ?? null, c.rules.decidingTarget ?? null]);
    const g = groups.get(key);
    if (g) g.names.push(c.name);
    else groups.set(key, { rules: c.rules, names: [c.name] });
  }
  return [...groups.values()].map(({ rules, names }) => {
    if (sport !== 'pickleball') return { format: rules.format, text: sportScoringLine(sport, rules), names: names.join(', '), timeouts: rules };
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

/** Production: a league's structure, points, squads, lineups and playoffs, read from its settings. */
function leagueLines(t: TournamentView): { key: string; label: string; text: string }[] {
  const l = t.league;
  if (!l) return [];
  const R = leagueRules;
  const groups = l.groupCount ?? 1;
  const s = l.squadRules;
  const needs = s
    ? [
        ...(s.minMen ? [R.needMen(s.minMen)] : []),
        ...(s.minWomen ? [R.needWomen(s.minWomen)] : []),
        ...(s.minVeterans ? [R.needVeterans(s.minVeterans, s.veteranAge)] : []),
        ...(s.tiers ? [R.needTiers(s.tiers.A, s.tiers.B, s.tiers.C)] : []),
      ].join(', ')
    : '';
  const lineup = [
    R.lineupLine(l.lineupWindowMinutes),
    ...(l.lineupFinal ? [leagueUi.lineupFinal] : []),
    ...(l.onePlayerOneMatch ? [leagueUi.onePlayerOneMatch] : []),
    ...(l.points && l.points.trump > 0 ? [`${leagueUi.trump}: ${leagueUi.trumpHint}`] : []),
  ].join(' ');
  const playoffs = t.format.stage !== 'rr_playoffs' ? R.noPlayoffs : l.playoffPlan ? planNote[l.playoffPlan] : R.topSeeded(l.playoffTeamCount);
  const stage = [
    ...(l.semiFinalRules ? [leagueUi.stageRules('Semi-finals', l.semiFinalRules.target, l.semiFinalRules.goldenPointAt)] : []),
    ...(l.finalRules ? [leagueUi.stageRules('Finals', l.finalRules.target, l.finalRules.goldenPointAt)] : []),
    ...(l.stopAtMajority ? [leagueUi.majority] : []),
  ].join(' ');
  return [
    { key: 'structure', label: R.structure, text: groups > 1 ? `${leagueUi.groupsLine(groups, l.tableMode ?? 'per_group')} ${Array.from({ length: groups }, (_, g) => groupName(g)).join(', ')}.` : R.oneTable },
    { key: 'ties', label: R.ties, text: R.tieLine(l.tieMatches.map((m) => (m.tiers && !m.name.includes(m.tiers.join('/')) ? `${m.name} (${m.tiers.join('/')})` : m.name)).join(', ')) },
    { key: 'points', label: R.points, text: pointsLine(l.points, t.format.pointsPerWin) },
    { key: 'level', label: R.level, text: R.levelLine[l.tieBreaks ?? 'official'] },
    { key: 'squads', label: R.squads, text: R.squadLine(l.squadMin, l.squadMax, needs) },
    { key: 'lineups', label: R.lineups, text: lineup },
    ...(l.mixedAdvantage ? [{ key: 'mixed', label: leagueUi.mixedAdvantage(l.mixedAdvantage).split(':')[0] ?? '', text: leagueUi.mixedAdvantage(l.mixedAdvantage) }] : []),
    { key: 'playoffs', label: R.playoffs, text: playoffs },
    ...(stage ? [{ key: 'stage', label: R.playoffRules, text: stage }] : []),
  ];
}

/** PLAY-014: this tournament's own rules, read from its categories and format, with links into the guide. */
export function Rules({ t }: { t: TournamentView }) {
  const router = useRouter();
  const lines = scoringLines(t.categories, t.sport);
  const first = t.categories[0]?.rules;
  return (
    <View testID="tab-rules">
      <Text variant="body" tone="muted" className="mb-3">
        {play.tournament.rulesIntro}
      </Text>
      {lines.map((l) => (
        <RuleLine key={l.text + l.names} testID={`rule-${l.format}`} label={play.tournament.rulesFormats[l.format] ?? l.format} text={l.text} detail={l.names} />
      ))}
      {t.type === 'league' && t.league ? (
        leagueLines(t).map((l) => <RuleLine key={l.key} testID={`rule-league-${l.key}`} label={l.label} text={l.text} />)
      ) : (
        <RuleLine testID="rule-standings" label={play.tournament.standingsLabel} text={play.tournament.standingsRule(t.format.pointsPerWin)} />
      )}
      {t.format.stage === 'groups' ? <RuleLine label={play.tournament.knockoutLabel} text={play.tournament.knockoutRule} /> : null}
      {first && first.timeoutsPerGame > 0 ? <RuleLine label={play.tournament.timeoutsLabel} text={play.tournament.timeoutsRule(first.timeoutsPerGame, first.timeoutSeconds)} /> : null}
      <RuleLine testID="rule-late" label={play.tournament.lateLabel} text={play.tournament.lateRule(t.format.walkoverAfterMinutes)} />
      {t.extraRules.map((r, i) => (
        <RuleLine key={`${i}-${r.label}`} label={r.label} text={r.text} />
      ))}
      <View className="mt-4 gap-1">
        {t.sport === 'pickleball' ? <TextLink testID="rules-guide-link" label={play.tournament.guideLink} onPress={() => router.push('/play/rules?section=scoring' as Href)} /> : null}
        <TextLink label={play.tournament.guideLinkStandings} onPress={() => router.push('/play/rules?section=flexon' as Href)} />
      </View>
    </View>
  );
}
