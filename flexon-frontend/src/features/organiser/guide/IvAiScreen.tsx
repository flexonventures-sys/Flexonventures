/**
 * Production: IV-AI, the Tournament Builder Guide (organiser console). The organiser picks a sport, describes a
 * tournament or gives its handbook (PDF, Word, text, up to 10 MB, read on the device); IV-AI answers what to pick on
 * each step, what the builder cannot do, and hands over a plan that fills the builder. The organiser checks and
 * publishes there. The conversation is kept while the web app is open; nothing is stored.
 */
import Head from 'expo-router/head';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { useApiMutation } from '@/api/hooks';
import type { BuilderPlan, GuideMessage, GuideReply } from '@/contract';
import { ivAi } from '@/copy/iv-ai';
import { sportNames } from '@/copy/sports';
import { Button, Icon, Sheet, Tag, Text } from '@/ui';

import { planFacts } from '../create/fromPlan';
import { savedDraft, startFromPlan } from '../create/useWizardDraft';
import { copyText, pickFiles } from '../create/web';
import { Composer } from './Composer';
import { readFormatFile, type Picked } from './files';
import { Markdown } from './Markdown';
import { useFileDrop } from './useFileDrop';
import { Welcome } from './Welcome';

type Turn = { role: 'user'; text: string; file: string | null } | { role: 'assistant'; reply: GuideReply };

const ACCEPT = 'application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,.txt,.md';

/** The conversation while the web app is open: going to the builder and back does not lose it. */
let kept: Turn[] = [];

/** Seconds since the question went, and what is being done: a long handbook takes a while. */
function Thinking() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <View className="gap-2.5 border border-line bg-surface p-4" testID="ivai-thinking" role="status">
      <View className="flex-row items-center gap-2.5">
        <Icon name="spark" size={18} />
        <Text variant="label-strong" className="min-w-0 flex-1">
          {ivAi.thinking[Math.min(ivAi.thinking.length - 1, Math.floor(seconds / 6))]}
        </Text>
        <Text variant="meta" tone="muted" numeric>
          {ivAi.seconds(seconds)}
        </Text>
      </View>
      <View className="h-1 w-full bg-sunken" aria-hidden>
        <View className="h-1 bg-text" style={{ width: `${Math.min(94, 8 + seconds * 2)}%` }} />
      </View>
      {seconds >= 12 ? (
        <Text variant="meta" tone="muted">
          {ivAi.slow}
        </Text>
      ) : null}
    </View>
  );
}

/** The plan IV-AI read, and the one button that matters: fill the builder with it. */
function PlanCard({ plan, onFill, testID }: { plan: BuilderPlan; onFill: () => void; testID: string }) {
  const f = planFacts(plan);
  const p = ivAi.plan;
  const facts = [
    plan.sport ? sportNames[plan.sport] : null,
    f.teams ? p.teams(f.teams) : null,
    f.categories > 0 ? p.categories(f.categories) : null,
    f.prizes > 0 ? p.prizes(f.prizes) : null,
    f.rules > 0 ? p.rules(f.rules) : null,
  ].filter((x): x is string => x !== null);
  return (
    <View testID={testID} className="gap-3 border-2 border-text bg-surface p-4 md:flex-row md:items-center md:gap-5">
      <View className="min-w-0 md:flex-1">
        <Text variant="card" numberOfLines={2}>
          {plan.name ?? p.title}
        </Text>
        <Text variant="body-sm" tone="muted" className="mt-0.5">
          {p.body}
        </Text>
        <View className="mt-2.5 flex-row flex-wrap gap-1.5">
          {facts.map((x) => (
            <Tag key={x} label={x} tone="line" />
          ))}
        </View>
      </View>
      <Button label={p.fill} icon="arrow" variant="primary" onPress={onFill} testID={`${testID}-fill`} />
    </View>
  );
}

function Reply({ reply, index, onFill }: { reply: GuideReply; index: number; onFill: (plan: BuilderPlan) => void }) {
  const [copied, setCopied] = useState(false);
  const plan = reply.plan ?? null;
  return (
    <View className="gap-4" testID={`ivai-reply-${index}`}>
      <View className="flex-row flex-wrap items-center gap-2">
        <Icon name="spark" size={18} />
        <Text variant="label-strong">{ivAi.name}</Text>
        {reply.sport ? <Tag label={sportNames[reply.sport]} tone="line" /> : null}
        {reply.source === 'offline' ? <Tag label={ivAi.offlineTag} tone="default" testID={`ivai-source-${index}`} /> : null}
      </View>
      {reply.source === 'offline' ? (
        <Text variant="meta" tone="muted">
          {ivAi.offline}
        </Text>
      ) : null}
      {plan ? <PlanCard plan={plan} onFill={() => onFill(plan)} testID={`ivai-plan-${index}`} /> : null}
      <Markdown text={reply.text} testID={`ivai-text-${index}`} />
      <View className="flex-row flex-wrap items-center gap-2 border-t border-line-soft pt-2">
        <Button
          label={copied ? ivAi.copied : ivAi.copy}
          icon={copied ? 'tick' : 'list'}
          variant="ghost"
          size="sm"
          onPress={() => void copyText(reply.text).then((done) => setCopied(done))}
          testID={`ivai-copy-${index}`}
        />
        {plan ? <Button label={ivAi.plan.fill} variant="ghost" size="sm" onPress={() => onFill(plan)} testID={`ivai-fill-${index}`} /> : null}
      </View>
    </View>
  );
}

export function IvAiScreen() {
  const router = useRouter();
  const [turns, setTurnsState] = useState<Turn[]>(kept);
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState<Picked | null>(null);
  const [reading, setReading] = useState<{ name: string; page: number; of: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<{ plan: BuilderPlan; name: string } | null>(null);
  const ask = useApiMutation('guide', 'ask');
  const scroll = useRef<ScrollViewInstance>(null);
  const answerTop = useRef(0);

  const setTurns = (next: Turn[]) => {
    kept = next;
    setTurnsState(next);
  };

  // A question goes to the bottom; an answer is read from its top, not from its last line.
  const count = turns.length;
  const answered = turns[count - 1]?.role === 'assistant';
  useEffect(() => {
    if (count === 0) return undefined;
    const t = setTimeout(() => {
      if (answered) scroll.current?.scrollTo({ y: Math.max(0, answerTop.current - 16), animated: true });
      else scroll.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(t);
  }, [count, answered]);

  const take = useCallback(async (picked: File) => {
    setProblem(null);
    setFile(null);
    setReading({ name: picked.name, page: 0, of: 0 });
    const read = await readFormatFile(picked, (page, of) => setReading({ name: picked.name, page, of }));
    setReading(null);
    if (read.ok) setFile(read);
    else setProblem(ivAi.errors[read.reason]);
  }, []);
  const dropping = useFileDrop(take);
  const attach = async () => {
    const [picked] = await pickFiles(false, ACCEPT);
    if (picked) await take(picked);
  };

  const send = (typed?: string) => {
    if (ask.isPending || reading) return;
    const text = (typed ?? draft).trim() || (file ? ivAi.attached(file.attachment.name) : '');
    if (!text) {
      setProblem(ivAi.errors.empty);
      return;
    }
    setProblem(null);
    const history: GuideMessage[] = turns.map((t) => (t.role === 'user' ? { role: 'user', text: t.text } : { role: 'assistant', text: t.reply.text.slice(0, 12_000) || ivAi.name }));
    const messages: GuideMessage[] = [...history, { role: 'user' as const, text: text.slice(0, 12_000) }].slice(-30);
    const sent = file;
    const before = turns;
    const asked: Turn[] = [...before, { role: 'user', text, file: sent?.attachment.name ?? null }];
    setTurns(asked);
    setDraft('');
    setFile(null);
    ask.mutate(
      { messages, attachment: sent?.attachment ?? null },
      {
        onSuccess: (reply) => setTurns([...asked, { role: 'assistant', reply }]),
        onError: () => {
          // The question goes back in the box (and its file back on it) so one tap sends it again.
          setTurns(before);
          setDraft(text);
          setFile(sent);
          setProblem(ivAi.failed);
        },
      },
    );
  };

  const restart = () => {
    setTurns([]);
    setFile(null);
    setDraft('');
    setProblem(null);
    ask.reset();
  };

  const fill = async (plan: BuilderPlan) => {
    const stamp = await startFromPlan(plan);
    setReplacing(null);
    router.push(`/organiser/new?plan=${stamp}` as Href);
  };
  const offerFill = async (plan: BuilderPlan) => {
    // A draft the organiser typed is never lost without asking; one IV-AI filled is.
    const saved = await savedDraft();
    if (saved && !saved.fromGuide) setReplacing({ plan, name: saved.name.trim() });
    else await fill(plan);
  };
  const openBuilder = () => router.push('/organiser/new' as Href);

  return (
    <View className="flex-1 bg-bg" testID="ivai-screen">
      <Head>
        <title>{ivAi.pageTitle}</title>
      </Head>
      <View className="border-b border-line bg-bg px-4 md:px-8">
        <View className="min-h-[60px] w-full max-w-[860px] flex-row items-center gap-3 self-center py-2">
          <Icon name="spark" size={24} />
          <View className="min-w-0 flex-1">
            <Text variant="card" heading={1} numberOfLines={1}>
              {ivAi.name}
            </Text>
            <Text variant="meta" tone="muted" numberOfLines={1}>
              {ivAi.title}
            </Text>
          </View>
          {turns.length > 0 ? <Button label={ivAi.newChat} variant="ghost" size="sm" onPress={restart} testID="ivai-new" /> : null}
          <View className="hidden md:flex">
            <Button label={ivAi.openBuilder} variant="outline" size="sm" onPress={openBuilder} testID="ivai-builder" />
          </View>
        </View>
      </View>

      <ScrollView ref={scroll} className="flex-1" contentContainerClassName="grow px-4 pb-8 md:px-8" keyboardShouldPersistTaps="handled">
        <View className="w-full max-w-[860px] self-center">
          {turns.length === 0 && !ask.isPending ? <Welcome onAsk={send} onUpload={() => void attach()} onBuilder={openBuilder} /> : null}
          <View className="gap-6 pt-6" role="log" aria-live="polite" testID="ivai-log">
            {turns.map((t, i) =>
              t.role === 'user' ? (
                <View key={i} className="max-w-[92%] gap-1.5 self-end bg-sunken px-4 py-3 md:max-w-[78%]" testID={`ivai-user-${i}`}>
                  <Text variant="body">{t.text}</Text>
                  {t.file ? (
                    <View className="flex-row">
                      <Tag label={t.file} icon="list" tone="line" />
                    </View>
                  ) : null}
                </View>
              ) : (
                <View
                  key={i}
                  onLayout={(e) => {
                    if (i === turns.length - 1) answerTop.current = e.nativeEvent.layout.y;
                  }}
                >
                  <Reply reply={t.reply} index={i} onFill={(plan) => void offerFill(plan)} />
                </View>
              ),
            )}
            {ask.isPending ? <Thinking /> : null}
          </View>
        </View>
      </ScrollView>

      <Composer value={draft} onChange={setDraft} onSend={() => send()} onAttach={() => void attach()} onRemove={() => setFile(null)} file={file} reading={reading} problem={problem} busy={ask.isPending} />

      {dropping ? (
        <View className="pointer-events-none absolute inset-0 items-center justify-center bg-bg/90" testID="ivai-drop">
          <View className="items-center gap-3 border-2 border-dashed border-text px-10 py-8">
            <Icon name="list" size={32} />
            <Text variant="card">{ivAi.drop}</Text>
            <Text variant="meta" tone="muted">
              {ivAi.attachHint}
            </Text>
          </View>
        </View>
      ) : null}

      <Sheet
        visible={replacing !== null}
        onClose={() => setReplacing(null)}
        title={ivAi.plan.replaceTitle}
        variant="dialog"
        testID="ivai-replace"
        footer={
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <Button label={ivAi.plan.keep} variant="secondary" fullWidth onPress={() => setReplacing(null)} testID="ivai-replace-keep" />
            </View>
            <View className="flex-1">
              <Button label={ivAi.plan.replace} fullWidth onPress={() => (replacing ? void fill(replacing.plan) : undefined)} testID="ivai-replace-confirm" />
            </View>
          </View>
        }
      >
        <Text variant="body">{ivAi.plan.replaceBody(replacing?.name ?? '')}</Text>
      </Sheet>
    </View>
  );
}
