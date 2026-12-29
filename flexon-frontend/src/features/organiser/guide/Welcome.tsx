/** Production: IV-AI before the first question: give it a handbook, pick one of the six sports, or ask. */
import { Pressable, View } from 'react-native';

import { builder } from '@/copy/builder';
import { ivAi } from '@/copy/iv-ai';
import { sportNames } from '@/copy/sports';
import { SPORT_KEYS } from '@/lib/sports';
import { Button, Icon, Text } from '@/ui';

export function Welcome({ onAsk, onUpload, onBuilder }: { onAsk: (text: string) => void; onUpload: () => void; onBuilder: () => void }) {
  return (
    <View testID="ivai-starters" className="gap-8 pt-7 md:pt-10">
      <View>
        <Text variant="title" heading={2}>
          {ivAi.heroTitle}
        </Text>
        <Text variant="body" tone="muted" className="mt-2 max-w-[62ch]">
          {ivAi.intro}
        </Text>
        <View className="mt-4 flex-row flex-wrap items-center gap-x-3 gap-y-2">
          <Button label={ivAi.tasks[0]?.label ?? ivAi.attach} icon="list" variant="primary" onPress={onUpload} testID="ivai-upload" />
          <View className="md:hidden">
            <Button label={ivAi.openBuilder} variant="outline" onPress={onBuilder} testID="ivai-builder-phone" />
          </View>
          <Text variant="meta" tone="muted">
            {ivAi.attachHint}
          </Text>
        </View>
      </View>

      <View className="gap-3">
        <Text variant="label-strong">{ivAi.sportsLabel}</Text>
        <View className="flex-row flex-wrap gap-2.5">
          {SPORT_KEYS.map((sport) => (
            <Pressable
              key={sport}
              role="button"
              accessibilityLabel={`${sportNames[sport]}. ${builder.sportHint[sport]}`}
              onPress={() => onAsk(ivAi.sportPrompt(sportNames[sport]))}
              testID={`ivai-sport-${sport}`}
              className="min-h-[76px] min-w-[150px] flex-1 basis-[46%] border-control border-line bg-bg p-3 hover:bg-surface md:basis-[30%]"
            >
              <Text variant="body-strong">{sportNames[sport]}</Text>
              <Text variant="meta" tone="muted" className="mt-0.5">
                {builder.sportHint[sport]}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View className="gap-8 lg:flex-row lg:gap-10">
        <View className="lg:flex-[2]">
          <Text variant="label-strong" className="mb-1">
            {ivAi.tasksLabel}
          </Text>
          {ivAi.tasks.slice(1).map((t, i) => (
            <Line key={t.label} text={t.label} onPress={() => onAsk(t.prompt)} testID={`ivai-task-${i}`} />
          ))}
        </View>
        <View className="lg:flex-[3]">
          <Text variant="label-strong" className="mb-1">
            {ivAi.examplesLabel}
          </Text>
          {ivAi.starters.map((s, i) => (
            <Line key={s} text={s} onPress={() => onAsk(s)} testID={`ivai-starter-${i}`} />
          ))}
        </View>
      </View>
    </View>
  );
}

/** One thing to ask, as a row: it goes at once. */
function Line({ text, onPress, testID }: { text: string; onPress: () => void; testID: string }) {
  return (
    <Pressable role="button" accessibilityLabel={text} onPress={onPress} testID={testID} className="min-h-touch flex-row items-center gap-3 border-b border-line-soft py-2.5 hover:bg-surface">
      <Text variant="body" className="min-w-0 flex-1">
        {text}
      </Text>
      <Icon name="arrow" size={18} tone="muted" />
    </Pressable>
  );
}
