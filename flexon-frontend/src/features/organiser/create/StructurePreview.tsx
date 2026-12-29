/**
 * The Tournament Builder's preview of the tournament being built: groups, ties, the playoff and knockout
 * brackets, how many matches and how long they take on the courts. It follows every change in the steps, so a
 * new combination can be seen before anything is made.
 */
import { useMemo } from 'react';
import { View } from 'react-native';

import { easy } from '@/copy/builder-easy';
import { builderPreview as bp } from '@/copy/league';
import { Bracket, SectionHead, StatTile, Text } from '@/ui';

import type { WizardDraft } from './draft';
import { Fold, Note } from './parts';
import { previewOf, type PreviewPart } from './preview';

function Part({ part }: { part: PreviewPart }) {
  return (
    <View testID={`preview-part-${part.key}`} className="mt-5">
      <SectionHead title={part.title} level={3} trailing={<Text variant="meta" tone="muted">{bp.matches(part.matches)}</Text>} />
      {part.lines.map((line, i) => (
        <Text key={i} variant="body-sm" className="leading-[20px]">
          {line}
        </Text>
      ))}
      {part.groups.length > 0 ? (
        <View testID={`preview-groups-${part.key}`} className="mt-3 flex-row flex-wrap gap-2.5">
          {part.groups.map((g) => (
            <View key={g.name} className="w-[47%] border border-line bg-surface p-3 md:w-[23%]">
              <Text variant="label-strong" className="mb-1">
                {g.name}
              </Text>
              {g.entries.map((e) => (
                <Text key={e} variant="body-sm" tone="muted">
                  {e}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {part.brackets.map((b, i) => (
        <View key={`${b.title}-${i}`} className="mt-4">
          {b.title ? <Text variant="label-strong" className="mb-2">{b.title}</Text> : null}
          <Bracket
            testID={`preview-bracket-${part.key}-${i}`}
            rounds={b.rounds.map((r) => ({ name: r.name, matches: r.matches.map((m) => ({ id: m.id, a: { name: m.a }, b: { name: m.b }, when: m.title })) }))}
          />
        </View>
      ))}
    </View>
  );
}

export function StructurePreview({ draft }: { draft: WizardDraft }) {
  const p = useMemo(() => previewOf(draft), [draft]);
  const hours = p.minutesPerCourt / 60;
  const perDay = hours / p.days;
  return (
    <Fold testID="structure-preview" title={easy.format.preview} summary={p.matches > 0 ? easy.format.previewLine(p.matches, bp.hours(hours)) : easy.format.previewNone} hasError={perDay > 10}>
      <Text variant="body-sm" tone="muted" className="mb-3">
        {bp.intro}
      </Text>
      <View className="flex-row flex-wrap gap-px bg-line">
        <StatTile compact testID="preview-matches" label={bp.matchesLabel} value={p.matches} />
        <StatTile compact testID="preview-hours" label={bp.hoursLabel(p.courts)} value={bp.hours(hours)} />
        <StatTile compact testID="preview-per-day" label={bp.perDayLabel(p.days)} value={bp.hours(perDay)} />
      </View>
      <Note testID="preview-busy" tone="live" text={perDay > 10 ? bp.tooLong(p.matchMinutes) : null} />
      {p.parts.length === 0 ? <Text variant="body-sm" tone="muted" className="mt-3">{bp.empty}</Text> : null}
      {p.parts.map((part) => (
        <Part key={part.key} part={part} />
      ))}
    </Fold>
  );
}
