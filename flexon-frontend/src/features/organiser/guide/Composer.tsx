/** Production: IV-AI's message box: it grows with the text, holds the file, and keeps Send under the thumb on a phone. */
import { useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { ivAi } from '@/copy/iv-ai';
import { useTheme } from '@/theme';
import { Button, Icon, Text, cx } from '@/ui';

import type { Picked } from './files';

const LINE = 24;
const MIN = 48;
const MAX = 168;

export function Composer({
  value,
  onChange,
  onSend,
  onAttach,
  onRemove,
  file,
  reading,
  problem,
  busy,
}: {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  onAttach: () => void;
  onRemove: () => void;
  file: Picked | null;
  reading: { name: string; page: number; of: number } | null;
  problem: string | null;
  busy: boolean;
}) {
  const { colors } = useTheme();
  const [height, setHeight] = useState(MIN);
  const [focused, setFocused] = useState(false);
  const ready = !busy && !reading && (value.trim() !== '' || file !== null);

  // Web: Enter sends, Shift + Enter keeps a new line.
  const onKey: NonNullable<TextInputProps['onKeyPress']> = (e) => {
    const native = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
    if (native.key !== 'Enter' || native.shiftKey || native.isComposing) return;
    e.preventDefault();
    if (ready) onSend();
  };

  return (
    <View className="border-t border-line bg-bg px-3 pb-3 pt-2.5 md:px-8 md:pb-5">
      <View className="w-full max-w-[860px] gap-2 self-center">
        {problem ? (
          <Text variant="body-sm" tone="live" role="alert" testID="ivai-problem">
            {problem}
          </Text>
        ) : null}
        <View className={cx('border-control bg-bg', focused ? 'border-text' : 'border-outline')}>
          {reading ? (
            <View className="flex-row items-center gap-2.5 border-b border-line-soft px-3 py-2.5" role="status" testID="ivai-reading">
              <Icon name="time" size={18} tone="muted" />
              <Text variant="body-sm" className="min-w-0 flex-1" numberOfLines={1}>
                {ivAi.reading(reading.name)}
              </Text>
              {reading.of > 0 ? (
                <Text variant="meta" tone="muted" numeric>
                  {ivAi.readingPage(reading.page, reading.of)}
                </Text>
              ) : null}
            </View>
          ) : null}
          {file ? (
            <View className="flex-row items-center gap-2.5 border-b border-line-soft bg-surface py-1.5 pl-3 pr-1" testID="ivai-file">
              <Icon name="list" size={18} />
              <View className="min-w-0 flex-1">
                <Text variant="label-strong" numberOfLines={1}>
                  {file.attachment.name}
                </Text>
                <Text variant="meta" tone="muted" testID="ivai-file-facts">
                  {file.facts.read < file.facts.pages ? ivAi.fileCut(file.facts.read, file.facts.pages) : ivAi.fileFacts(file.facts.pages, file.facts.pictures)}
                </Text>
              </View>
              <Pressable role="button" accessibilityLabel={ivAi.remove} onPress={onRemove} testID="ivai-file-remove" className="h-11 w-11 items-center justify-center">
                <Icon name="x" size={18} tone="muted" />
              </Pressable>
            </View>
          ) : null}
          <View className="flex-row items-end gap-1 p-1">
            <Pressable role="button" accessibilityLabel={`${ivAi.attach}. ${ivAi.attachHint}`} disabled={!!reading || busy} onPress={onAttach} testID="ivai-attach" className="h-12 w-12 items-center justify-center hover:bg-surface">
              <Icon name="plus" size={22} tone={reading || busy ? 'muted' : undefined} />
            </Pressable>
            <TextInput
              testID="ivai-input"
              accessibilityLabel={ivAi.messageLabel}
              value={value}
              onChangeText={(text) => {
                onChange(text);
                if (text === '') setHeight(MIN);
              }}
              onKeyPress={onKey}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onContentSizeChange={(e) => setHeight(value === '' ? MIN : Math.min(MAX, Math.max(MIN, Math.ceil(e.nativeEvent.contentSize.height))))}
              multiline
              maxLength={12_000}
              placeholder={ivAi.placeholder}
              placeholderTextColor={colors.muted}
              className="min-w-0 flex-1 px-1.5 font-sans text-base text-text outline-none"
              style={{ height, lineHeight: LINE, paddingVertical: (MIN - LINE) / 2, textAlignVertical: 'top' }}
            />
            <Button label={ivAi.send} variant="primary" disabled={!ready} loading={busy} onPress={onSend} testID="ivai-send" />
          </View>
        </View>
        <Text variant="meta" tone="muted" className="hidden md:flex">
          {`${ivAi.attachHint}. ${ivAi.enterHint}.`}
        </Text>
      </View>
    </View>
  );
}
