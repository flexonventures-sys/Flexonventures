/**
 * Production: IV-AI, the Tournament Builder Guide (organiser console). The organiser types a format or uploads one
 * (PDF, Word, text); IV-AI answers what to pick on each step of the builder for the sport, and what the builder
 * cannot do. The conversation stays on this screen; nothing is stored.
 */
import Head from 'expo-router/head';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance, type TextInputProps } from 'react-native';

import { useApiMutation } from '@/api/hooks';
import type { GuideAttachment, GuideMessage, GuideReply } from '@/contract';
import { ivAi } from '@/copy/iv-ai';
import { sportNames } from '@/copy/sports';
import { Button, Chip, Field, Icon, Tag, Text, cx } from '@/ui';

import { copyText, pickFiles } from '../create/web';
import { readFormatFile } from './files';
import { Markdown } from './Markdown';

type Turn = { role: 'user'; text: string; file: string | null } | { role: 'assistant'; reply: GuideReply };

const ACCEPT = 'application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,.txt,.md';

export function IvAiScreen() {
  const router = useRouter();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState<GuideAttachment | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const ask = useApiMutation('guide', 'ask');
  const scroll = useRef<ScrollViewInstance>(null);
  const [waited, setWaited] = useState(0);

  // Seconds since the question went: free language models can take a while, so the wait is shown.
  useEffect(() => {
    if (!ask.isPending) return;
    const t = setInterval(() => setWaited((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [ask.isPending]);

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [turns.length, ask.isPending]);

  const history = (): GuideMessage[] =>
    turns.map((t) => (t.role === 'user' ? { role: 'user', text: t.text } : { role: 'assistant', text: t.reply.text.slice(0, 12_000) }));

  const send = (typed?: string) => {
    const text = (typed ?? draft).trim() || (file ? ivAi.attached(file.name) : '');
    if (!text) {
      setProblem(ivAi.errors.empty);
      return;
    }
    if (ask.isPending) return;
    setProblem(null);
    setWaited(0);
    const messages: GuideMessage[] = [...history(), { role: 'user' as const, text: text.slice(0, 12_000) }].slice(-30);
    const attachment = file;
    setTurns((t) => [...t, { role: 'user', text, file: attachment?.name ?? null }]);
    setDraft('');
    setFile(null);
    ask.mutate(
      { messages, attachment },
      {
        onSuccess: (reply) => setTurns((t) => [...t, { role: 'assistant', reply }]),
        onError: () => {
          // The question goes back in the box (and its file back on it) so one tap sends it again.
          setTurns((t) => t.slice(0, -1));
          setDraft(text);
          setFile(attachment);
          setProblem(ivAi.failed);
        },
      },
    );
  };

  // Web: Enter sends, Shift + Enter keeps a new line.
  const onKey: NonNullable<TextInputProps['onKeyPress']> = (e) => {
    const native = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
    if (native.key === 'Enter' && !native.shiftKey && !native.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const attach = async () => {
    const [picked] = await pickFiles(false, ACCEPT);
    if (!picked) return;
    setProblem(null);
    const read = await readFormatFile(picked);
    if (read.ok) setFile(read.attachment);
    else setProblem(ivAi.errors[read.reason]);
  };

  const restart = () => {
    setTurns([]);
    setFile(null);
    setDraft('');
    setProblem(null);
    ask.reset();
  };

  return (
    <View className="flex-1 bg-bg" testID="ivai-screen">
      <Head>
        <title>{ivAi.pageTitle}</title>
      </Head>
      <ScrollView ref={scroll} className="flex-1" contentContainerClassName="px-4 pb-6 md:px-8">
        <View className="w-full max-w-[880px] self-center">
          <View className="mt-6 gap-3 md:flex-row md:items-center md:justify-between">
            <View className="shrink-0 flex-row items-center gap-2.5">
              <Icon name="spark" size={26} />
              <Text variant="title" heading={1} numberOfLines={1}>
                {ivAi.name}
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-2">
              {turns.length > 0 ? <Button label={ivAi.newChat} icon="undo" variant="ghost" size="sm" onPress={restart} testID="ivai-new" /> : null}
              <Button label={ivAi.openBuilder} icon="plus" variant="secondary" size="sm" onPress={() => router.push('/organiser/new' as Href)} testID="ivai-builder" />
            </View>
          </View>
          <Text variant="label" tone="muted" className="mt-1">
            {ivAi.title}
          </Text>
          {turns.length === 0 ? (
            <Text variant="body" tone="muted" className="mb-5 mt-2 max-w-[640px]">
              {ivAi.intro}
            </Text>
          ) : (
            <View className="mb-4" />
          )}

          {turns.length === 0 ? (
            <View className="gap-2" testID="ivai-starters">
              {ivAi.starters.map((s, i) => (
                <Chip key={s} label={s} testID={`ivai-starter-${i}`} onPress={() => send(s)} />
              ))}
            </View>
          ) : null}

          <View className="gap-4" role="log" aria-live="polite" testID="ivai-log">
            {turns.map((t, i) =>
              t.role === 'user' ? (
                <View key={i} className="max-w-[88%] gap-1 self-end bg-sunken px-4 py-3" testID={`ivai-user-${i}`}>
                  <Text variant="meta-strong" tone="muted">
                    {ivAi.you}
                  </Text>
                  <Text variant="body">{t.text}</Text>
                  {t.file ? <Tag label={t.file} icon="list" tone="line" /> : null}
                </View>
              ) : (
                <View key={i} className="gap-2 border-l-2 border-text pl-4" testID={`ivai-reply-${i}`}>
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text variant="meta-strong">{ivAi.name}</Text>
                    {t.reply.sport ? <Tag label={sportNames[t.reply.sport]} tone="line" /> : null}
                    {t.reply.source === 'ai' ? <Tag label={ivAi.online} tone="ok" testID={`ivai-source-${i}`} /> : <Tag label={ivAi.offlineTag} tone="default" testID={`ivai-source-${i}`} />}
                  </View>
                  {t.reply.source === 'offline' ? (
                    <Text variant="meta" tone="muted">
                      {ivAi.offline}
                    </Text>
                  ) : null}
                  <Markdown text={t.reply.text} testID={`ivai-text-${i}`} />
                  <View className="flex-row">
                    <Button
                      label={copied === i ? ivAi.copied : ivAi.copy}
                      icon={copied === i ? 'tick' : 'link'}
                      variant="ghost"
                      size="sm"
                      onPress={() => void copyText(t.reply.text).then((done) => setCopied(done ? i : null))}
                      testID={`ivai-copy-${i}`}
                    />
                  </View>
                </View>
              ),
            )}
            {ask.isPending ? (
              <View className="flex-row items-center gap-2" testID="ivai-thinking">
                <Icon name="time" size={18} tone="muted" />
                <Text variant="body" tone="muted">
                  {ivAi.thinkingFor(waited)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <View className="border-t border-line bg-bg px-4 pb-4 pt-3 md:px-8">
        <View className="w-full max-w-[880px] gap-2 self-center">
          {problem ? (
            <Text variant="body-sm" tone="live" role="alert" testID="ivai-problem">
              {problem}
            </Text>
          ) : null}
          {file ? (
            <View className="flex-row items-center gap-2" testID="ivai-file">
              <Tag label={ivAi.attached(file.name)} icon="list" tone="line" />
              <Button label={ivAi.remove} icon="x" variant="ghost" size="sm" onPress={() => setFile(null)} testID="ivai-file-remove" />
            </View>
          ) : null}
          <Field
            label={ivAi.messageLabel}
            placeholder={ivAi.placeholder}
            value={draft}
            onChangeText={setDraft}
            onKeyPress={onKey}
            multiline
            maxLength={12_000}
            testID="ivai-input"
          />
          <View className={cx('flex-row flex-wrap items-center justify-between gap-2')}>
            <View className="flex-row items-center gap-2">
              <Button label={ivAi.attach} icon="download" variant="outline" size="sm" onPress={() => void attach()} testID="ivai-attach" />
              <Text variant="meta" tone="muted" className="hidden md:flex">
                {ivAi.attachHint} · {ivAi.enterHint}
              </Text>
            </View>
            <Button label={ivAi.send} icon="arrow" variant="primary" onPress={() => send()} loading={ask.isPending} testID="ivai-send" />
          </View>
        </View>
      </View>
    </View>
  );
}
