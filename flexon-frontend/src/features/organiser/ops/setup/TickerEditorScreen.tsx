/**
 * ORG-TICKER (D-35): Setup, Sliding text. The ticker under the FLEXON home's tiles: the organiser's own messages (text,
 * an optional link inside the web app, on or off, an optional start and end) and a switch for each automatic fact
 * from FLEXON PLAY, in one order moved up and down. Every change saves at once, is logged, and reaches an open home
 * without a reload; the preview is the crawl as the home shows it now.
 */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, View } from 'react-native';

import { ApiFailure, useApiQuery, useSiteTicker, useTickerSettings, useUpdateTickerSettings } from '@/api/hooks';
import { TICKER_TEXT_MAX, TickerRouteSchema } from '@/contract';
import { orgOps } from '@/copy/organiser-ops';
import { tickerOf, type TickerItem } from '@/features/home/broadcast';
import { broadcast, useReducedMotion } from '@/theme';
import { Button, DateField, Field, Icon, Screen, Select, Sheet, Switch, Tag, Text, cx } from '@/ui';

import { AuditRows, Loadable, useNotice } from '../parts';

import { MoveButton } from './HomeEditorScreen';
import { HALF_HOURS, checkDraft, draftOf, emptyDraft, messageOf, moved, newMessageId, stateOf, timeLabel, whenText, type Draft, type DraftErrors, type Message, type Slot } from './tickerModel';

const copy = orgOps.siteTicker;

/** What a slot is called in the list, the move buttons' names and the toasts. */
const nameOf = (slot: Slot) => (slot.kind === 'fact' ? copy.facts[slot.fact].title : slot.text);

/** The link picker's choices: no link, the public views, and each tournament the organiser has. */
function useLinkOptions() {
  const tournaments = useApiQuery('tournaments', 'list', { limit: 50 });
  return [
    { value: 'none', label: copy.noLink },
    ...TickerRouteSchema.options.map((path) => ({ value: `route:${path}`, label: copy.routes[path] })),
    ...(tournaments.data?.items ?? []).filter((t) => t.status !== 'cancelled').map((t) => ({ value: `tournament:${t.id}`, label: copy.tournament(t.name) })),
  ];
}

const timeOptions = HALF_HOURS.map((t) => ({ value: t, label: timeLabel(t) }));

function MessageSheet({ draft: start, isNew, onClose, onSave, onRemove, saving }: { draft: Draft; isNew: boolean; onClose: () => void; onSave: (d: Draft) => Promise<string | null>; onRemove: () => void; saving: boolean }) {
  const [draft, setDraft] = useState<Draft>(start);
  const [errors, setErrors] = useState<DraftErrors & { form?: string }>({});
  const links = useLinkOptions();
  const length = draft.text.trim().length;
  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    // A field's error goes the moment that field changes.
    setErrors((e) => {
      const next = { ...e, form: undefined };
      for (const key of Object.keys(patch) as (keyof Draft)[]) {
        if (key === 'text') next.text = undefined;
        if (key === 'startTime' || key === 'startDate') [next.startTime, next.endDate] = [undefined, undefined];
        if (key === 'endTime' || key === 'endDate') [next.endTime, next.endDate] = [undefined, undefined];
      }
      return next;
    });
  };
  const save = async () => {
    const found = checkDraft(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const failed = await onSave(draft);
    if (failed) setErrors({ form: failed });
  };
  const textError = errors.text === 'empty' ? copy.errors.text : errors.text === 'long' ? copy.errors.textLong(TICKER_TEXT_MAX) : undefined;
  return (
    <Sheet
      visible
      onClose={onClose}
      title={isNew ? copy.sheetAdd : copy.sheetEdit}
      testID="ticker-sheet"
      footer={
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Button label={copy.cancel} variant="secondary" fullWidth onPress={onClose} testID="ticker-cancel" />
          </View>
          <View className="flex-1">
            <Button label={copy.save} fullWidth loading={saving} onPress={() => void save()} testID="ticker-save" />
          </View>
        </View>
      }
    >
      <View className="gap-5">
        <View className="gap-1">
          <Field label={copy.text} value={draft.text} onChangeText={(t) => set({ text: t })} error={textError} hint={copy.textHint} testID="ticker-text" />
          <Text variant="meta" tone={length > TICKER_TEXT_MAX ? 'live' : 'muted'} numeric testID="ticker-text-count">
            {length > TICKER_TEXT_MAX ? `${copy.count(length, TICKER_TEXT_MAX)}, ${copy.over(length - TICKER_TEXT_MAX)}` : copy.count(length, TICKER_TEXT_MAX)}
          </Text>
        </View>
        <Select label={copy.link} options={links} value={draft.link} onChange={(v) => set({ link: v })} hint={copy.linkHint} testID="ticker-link" />
        <View className="gap-2">
          <Text variant="label-strong" className="text-[13px]">
            {copy.schedule}
          </Text>
          <Text variant="meta" tone="muted">
            {copy.scheduleHint}
          </Text>
          <View className="gap-3 md:flex-row">
            <View className="md:flex-1">
              <DateField label={copy.startDate} value={draft.startDate} onChange={(v) => set({ startDate: v })} testID="ticker-start-date" />
            </View>
            <View className="md:flex-1">
              <Select label={copy.startTime} options={timeOptions} value={draft.startTime || null} onChange={(v) => set({ startTime: v })} placeholder={copy.startOfDay} error={errors.startTime ? copy.errors.timeWithoutDate : undefined} testID="ticker-start-time" />
            </View>
          </View>
          <View className="gap-3 md:flex-row">
            <View className="md:flex-1">
              <DateField label={copy.endDate} value={draft.endDate} onChange={(v) => set({ endDate: v })} error={errors.endDate ? copy.errors.endBeforeStart : undefined} testID="ticker-end-date" />
            </View>
            <View className="md:flex-1">
              <Select label={copy.endTime} options={timeOptions} value={draft.endTime || null} onChange={(v) => set({ endTime: v })} placeholder={copy.endOfDay} error={errors.endTime ? copy.errors.timeWithoutDate : undefined} testID="ticker-end-time" />
            </View>
          </View>
        </View>
        <Switch label={copy.enabled} value={draft.enabled} onChange={(v) => set({ enabled: v })} testID="ticker-enabled" />
        {errors.form ? (
          <Text variant="label" tone="live" role="alert" testID="ticker-error">
            {errors.form}
          </Text>
        ) : null}
        {isNew ? null : (
          <View className="self-start">
            <Button label={copy.remove} variant="ghost" icon="x" onPress={onRemove} testID="ticker-remove" />
          </View>
        )}
      </View>
    </Sheet>
  );
}

/** What a message's row says about when it shows. */
function scheduleText(m: Message): string {
  if (m.startsAt && m.endsAt) return copy.between(whenText(m.startsAt), whenText(m.endsAt));
  if (m.startsAt) return copy.from(whenText(m.startsAt));
  if (m.endsAt) return copy.until(whenText(m.endsAt));
  return copy.always;
}

function SlotRow({ slot, index, count, busy, now, linkLabel, onMove, onToggle, onEdit }: { slot: Slot; index: number; count: number; busy: boolean; now: string | null; linkLabel: (m: Message) => string | null; onMove: (by: -1 | 1) => void; onToggle: (on: boolean) => void; onEdit: () => void }) {
  const name = nameOf(slot);
  const key = slot.kind === 'fact' ? `fact-${slot.fact}` : `msg-${slot.id}`;
  const state = slot.kind === 'message' && now ? stateOf(slot, now) : null;
  const link = slot.kind === 'message' ? linkLabel(slot) : null;
  return (
    <View testID={`ticker-row-${key}`} className="flex-row gap-3 border border-line bg-surface p-3 md:gap-4 md:p-4">
      <View className="min-w-0 flex-1 gap-1.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="meta" tone="muted" numeric>
            {copy.position(index + 1, count)}
          </Text>
          <Tag label={slot.kind === 'fact' ? copy.automatic : copy.message} tone={slot.kind === 'fact' ? 'line' : 'default'} />
        </View>
        <Text variant="card" heading={2} testID={`ticker-name-${key}`}>
          {name}
        </Text>
        {slot.kind === 'fact' ? (
          <Text variant="body-sm" tone="muted">
            {copy.facts[slot.fact].detail}
          </Text>
        ) : (
          <View className="gap-0.5">
            {link ? (
              <Text variant="body-sm" tone="muted">
                {copy.linksTo(link)}
              </Text>
            ) : null}
            <Text variant="body-sm" tone="muted">
              {scheduleText(slot)}
            </Text>
            {state === 'scheduled' || state === 'ended' ? (
              <Text variant="meta" tone="muted" testID={`ticker-state-${key}`}>
                {state === 'scheduled' ? copy.scheduled : copy.ended}
              </Text>
            ) : null}
          </View>
        )}
        <View className="mt-1 flex-row flex-wrap items-center gap-x-4 gap-y-2">
          <View className="min-w-[200px] flex-1">
            <Switch label={slot.enabled ? copy.on : copy.off} detail={copy.showOn(name)} value={slot.enabled} disabled={busy} onChange={onToggle} testID={`ticker-switch-${key}`} />
          </View>
          {slot.kind === 'message' ? <Button label={copy.edit} variant="outline" size="sm" onPress={onEdit} accessibilityLabel={copy.editLabel(name)} testID={`ticker-edit-${key}`} /> : null}
        </View>
      </View>
      <View className="gap-2">
        <MoveButton up label={copy.up(name)} disabled={busy || index === 0} onPress={() => onMove(-1)} testID={`ticker-up-${key}`} />
        <MoveButton up={false} label={copy.down(name)} disabled={busy || index === count - 1} onPress={() => onMove(1)} testID={`ticker-down-${key}`} />
      </View>
    </View>
  );
}

/** The crawl as the home shows it now (`site.getTicker`), on the home's dark strip, with its own Pause. */
function CrawlPreview({ items }: { items: TickerItem[] }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [width, setWidth] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  const still = reduced || paused || width === 0;
  useEffect(() => {
    if (still) return undefined;
    x.setValue(0);
    const run = Animated.loop(Animated.timing(x, { toValue: -width, duration: (width / broadcast.crawl) * 1000, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    run.start();
    return () => run.stop();
  }, [still, width, x]);
  const row = (hidden: boolean) => (
    <View className="shrink-0 flex-row items-center" aria-hidden={hidden || undefined} onLayout={hidden ? undefined : (e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {items.map((i) => (
        <View key={i.key} className="shrink-0 flex-row items-center gap-2 px-3.5">
          {i.title ? (
            <Text variant="label-strong" tone={i.kind === 'live' ? 'live-slab' : 'ball'}>
              {i.title}
            </Text>
          ) : null}
          <Text variant="label" tone="on-slab" className={i.href ? 'underline' : undefined}>
            {i.detail}
          </Text>
          <View aria-hidden className="ml-3 h-1.5 w-1.5 rounded-full bg-ball" />
        </View>
      ))}
    </View>
  );
  return (
    <View testID="ticker-preview" accessibilityLabel={copy.previewLabel} className="flex-row items-stretch border-t-2 border-ball bg-slab">
      {items.length === 0 ? (
        <Text variant="body-sm" tone="on-slab" className="px-4 py-3">
          {copy.previewEmpty}
        </Text>
      ) : reduced ? (
        <ScrollView horizontal className="min-h-[46px] flex-1" contentContainerClassName="items-center">
          {row(false)}
        </ScrollView>
      ) : (
        <View className="min-h-[46px] flex-1 justify-center overflow-hidden">
          <Animated.View style={{ flexDirection: 'row', alignSelf: 'flex-start', transform: [{ translateX: x }] }}>
            {row(false)}
            {row(true)}
          </Animated.View>
        </View>
      )}
      {items.length > 0 && !reduced ? (
        <Pressable role="button" accessibilityLabel={paused ? copy.playLabel : copy.pauseLabel} onPress={() => setPaused((p) => !p)} testID="ticker-preview-pause" className="min-h-[46px] min-w-[44px] flex-row items-center justify-center gap-2 border-l border-slab-line px-3">
          <Icon name={paused ? 'play' : 'time'} size={16} tone="on-slab" />
          <Text variant="label" tone="on-slab" className="hidden md:flex">
            {paused ? copy.play : copy.pause}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function TickerEditorScreen() {
  const router = useRouter();
  const settings = useTickerSettings();
  const shown = useSiteTicker();
  const update = useUpdateTickerSettings();
  const clock = useApiQuery('system', 'now');
  const history = useApiQuery('audit', 'list', { action: 'ticker_edit', limit: 8 });
  const links = useLinkOptions();
  const notice = useNotice();
  const [editing, setEditing] = useState<{ draft: Draft; isNew: boolean } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const items = settings.data?.items ?? [];
  const linkLabel = (m: Message) => (m.link ? (links.find((o) => o.value === (m.link?.type === 'route' ? `route:${m.link.path}` : `tournament:${m.link?.tournamentId}`))?.label ?? null) : null);

  /** Saves the whole order; answers the error to show, or null. */
  const save = async (next: Slot[], done: string): Promise<string | null> => {
    setFailed(null);
    try {
      await update.mutateAsync({ items: next });
      notice.show(done);
      return null;
    } catch (e) {
      const f = e instanceof ApiFailure ? e : null;
      return f?.field?.endsWith('endsAt') ? copy.errors.endBeforeStart : copy.errors.failed;
    }
  };
  const saveList = async (next: Slot[], done: string) => {
    const problem = await save(next, done);
    if (problem) setFailed(problem);
  };
  const saveDraft = async (d: Draft) => {
    const message = messageOf(d);
    const at = items.findIndex((s) => s.kind === 'message' && s.id === d.id);
    const next = at >= 0 ? items.map((s, i) => (i === at ? message : s)) : [message, ...items];
    const problem = await save(next, copy.saved);
    if (!problem) setEditing(null);
    return problem;
  };
  const remove = async (id: string) => {
    const problem = await save(items.filter((s) => !(s.kind === 'message' && s.id === id)), copy.removed);
    if (problem) setFailed(problem);
    else setEditing(null);
  };

  return (
    <View className="flex-1">
      <Screen testID="ticker-editor" className="pb-16 pt-4 lg:pt-6">
        <View className="self-start">
          <Button label={orgOps.setup.back} icon="back" variant="ghost" size="sm" onPress={() => router.replace('/organiser/setup')} />
        </View>
        <Text variant="title" heading={1}>
          {copy.title}
        </Text>
        <Text variant="body" tone="muted" className="mt-1 max-w-[64ch]">
          {copy.lead}
        </Text>
        <Loadable isPending={settings.isPending} error={settings.error} onRetry={() => void settings.refetch()} loading={orgOps.setup.loading} failed={orgOps.setup.error} testID="ticker-editor">
          <View className="mt-5 gap-8 lg:flex-row">
            <View className="gap-3 lg:flex-1">
              <View className="flex-row flex-wrap items-center justify-between gap-3">
                <Text variant="label-strong" heading={2} className="text-[15px]">
                  {copy.list}
                </Text>
                <Button label={copy.add} icon="plus" size="sm" onPress={() => setEditing({ draft: emptyDraft(newMessageId()), isNew: true })} testID="ticker-add" />
              </View>
              <View role="list" accessibilityLabel={copy.list} className="gap-3" testID="ticker-list">
                {items.map((slot, i) => (
                  <View key={slot.kind === 'fact' ? slot.fact : slot.id} role="listitem">
                    <SlotRow
                      slot={slot}
                      index={i}
                      count={items.length}
                      busy={update.isPending}
                      now={clock.data?.now ?? null}
                      linkLabel={linkLabel}
                      onMove={(by) => void saveList(moved(items, i, by), copy.moved(nameOf(slot), i + by + 1))}
                      onToggle={(on) => void saveList(items.map((s, j) => (j === i ? { ...s, enabled: on } : s)), copy.saved)}
                      onEdit={() => slot.kind === 'message' && setEditing({ draft: draftOf(slot), isNew: false })}
                    />
                  </View>
                ))}
              </View>
              {failed ? (
                <Text variant="label" tone="live" role="alert" testID="ticker-list-error">
                  {failed}
                </Text>
              ) : null}
            </View>
            <View className={cx('gap-8 lg:w-[400px]')}>
              <View className="gap-2">
                <Text variant="label-strong" heading={2} className="text-[15px]">
                  {copy.preview}
                </Text>
                <CrawlPreview items={tickerOf(shown.data?.items ?? [])} />
              </View>
              <View testID="ticker-history">
                <Text variant="label-strong" heading={2} className="mb-2 text-[15px]">
                  {copy.history}
                </Text>
                <AuditRows items={history.data?.items ?? []} empty={copy.historyEmpty} />
              </View>
            </View>
          </View>
        </Loadable>
      </Screen>
      {editing ? (
        <MessageSheet key={editing.draft.id} draft={editing.draft} isNew={editing.isNew} saving={update.isPending} onClose={() => setEditing(null)} onSave={saveDraft} onRemove={() => void remove(editing.draft.id)} />
      ) : null}
      {notice.view}
    </View>
  );
}
