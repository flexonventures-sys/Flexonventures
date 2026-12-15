/**
 * Setup, Live on PLAY: the YouTube live videos FLEXON PLAY's home plays. The switch at the top turns the whole strip
 * on or off at once and saves at once. Below it, the videos in order: a title, the pasted link, a switch for each,
 * a preview of what will play, move up and down, remove. The list saves with Save videos; open PLAY pages update by
 * themselves (`site:home`). Every save is logged.
 */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ApiFailure, useLiveStreamSettings, useUpdateLiveStreamSettings } from '@/api/hooks';
import { LIVE_STREAM_TITLE_MAX, LIVE_STREAMS_MAX, LiveStreamIdSchema, youtubeSourceOf, type LiveStreamSlot } from '@/contract';
import { orgOps } from '@/copy/organiser-ops';
import { LiveStreamPlayer } from '@/features/play/shared/LiveStreams';
import { Button, Field, Screen, Switch, Text } from '@/ui';

import { Loadable, useNotice } from '../parts';

import { MoveButton } from './HomeEditorScreen';

const copy = orgOps.liveOnPlay;

type Draft = { id: string; title: string; url: string; enabled: boolean };
type Errors = Record<string, { title?: string; url?: string }>;

function newStreamId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const raw = c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `live-${raw.toLowerCase()}`;
}

const draftsOf = (streams: readonly LiveStreamSlot[]): Draft[] => streams.map((s) => ({ id: s.id, title: s.title, url: s.url, enabled: s.enabled }));
const same = (a: readonly Draft[], b: readonly Draft[]) => JSON.stringify(a) === JSON.stringify(b);

/** Each draft's problems, by id; empty when every video can be saved. */
function check(drafts: readonly Draft[]): Errors {
  const errors: Errors = {};
  for (const d of drafts) {
    const title = d.title.trim().length < 2 || d.title.trim().length > LIVE_STREAM_TITLE_MAX ? copy.titleInvalid : undefined;
    const url = youtubeSourceOf(d.url) ? undefined : copy.linkInvalid;
    if (title || url) errors[d.id] = { title, url };
  }
  return errors;
}

function StreamCard({
  draft,
  index,
  count,
  errors,
  busy,
  onChange,
  onMove,
  onRemove,
}: {
  draft: Draft;
  index: number;
  count: number;
  errors: { title?: string; url?: string } | undefined;
  busy: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [preview, setPreview] = useState(false);
  const name = draft.title.trim() || copy.video(index + 1);
  const source = youtubeSourceOf(draft.url);
  const key = `live-${index}`;
  return (
    <View className="gap-3 rounded-tile border border-line bg-surface p-4" testID={`live-card-${index}`}>
      <View className="flex-row items-center justify-between gap-3">
        <Text variant="label-strong" heading={3}>
          {copy.video(index + 1)}
        </Text>
        <View className="flex-row gap-2">
          <MoveButton up label={copy.up(name)} disabled={busy || index === 0} onPress={() => onMove(-1)} testID={`${key}-up`} />
          <MoveButton up={false} label={copy.down(name)} disabled={busy || index === count - 1} onPress={() => onMove(1)} testID={`${key}-down`} />
        </View>
      </View>
      <Field
        label={copy.titleLabel}
        value={draft.title}
        onChangeText={(t) => onChange({ title: t })}
        placeholder={copy.titlePlaceholder}
        maxLength={LIVE_STREAM_TITLE_MAX}
        error={errors?.title}
        testID={`${key}-title`}
      />
      <Field
        label={copy.link}
        value={draft.url}
        onChangeText={(t) => {
          onChange({ url: t });
          setPreview(false);
        }}
        placeholder={copy.linkPlaceholder}
        hint={copy.linkHint}
        error={errors?.url}
        inputMode="url"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        testID={`${key}-url`}
      />
      <Switch label={copy.show} detail={copy.showOn(name)} value={draft.enabled} disabled={busy} onChange={(v) => onChange({ enabled: v })} testID={`${key}-enabled`} />
      {preview && source ? <LiveStreamPlayer source={source} title={name} autoplay testID={`${key}-preview`} /> : null}
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={preview ? copy.hidePreview : copy.preview}
          icon="play"
          variant="outline"
          size="sm"
          disabled={!source}
          onPress={() => setPreview((p) => !p)}
          testID={`${key}-preview-toggle`}
        />
        <Button label={copy.remove} icon="x" variant="ghost" size="sm" accessibilityLabel={copy.removeLabel(name)} disabled={busy} onPress={onRemove} testID={`${key}-remove`} />
      </View>
    </View>
  );
}

export function LiveOnPlayScreen() {
  const router = useRouter();
  const settings = useLiveStreamSettings();
  const update = useUpdateLiveStreamSettings();
  const notice = useNotice();
  const saved = settings.data;
  const savedDrafts = saved ? draftsOf(saved.streams) : [];
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [failed, setFailed] = useState<string | null>(null);
  // The list starts from what is saved, and starts again from it after each save.
  useEffect(() => {
    if (saved) setDrafts(draftsOf(saved.streams));
  }, [saved]);
  const list = drafts ?? savedDrafts;
  const dirty = !same(list, savedDrafts);
  const playing = saved ? saved.streams.filter((s) => s.enabled).length : 0;

  const fail = (e: unknown) => {
    const f = e as ApiFailure;
    if (f.code === 'validation' && typeof f.field === 'string') {
      // `streams.<n>.<field>` from the backend points at one card.
      const [, at, field] = f.field.split('.');
      const d = list[Number(at)];
      if (d && (field === 'title' || field === 'url')) {
        setErrors({ [d.id]: { [field]: field === 'url' ? copy.linkInvalid : copy.titleInvalid } });
        setFailed(copy.fixErrors);
        return;
      }
    }
    setFailed(f.message);
  };

  const toggleAll = async (on: boolean) => {
    if (!saved) return;
    setFailed(null);
    try {
      await update.mutateAsync({ isOn: on, streams: saved.streams });
      notice.show(on ? copy.turnedOn : copy.turnedOff);
    } catch (e) {
      fail(e);
    }
  };

  const save = async () => {
    if (!saved) return;
    const found = check(list);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFailed(copy.fixErrors);
      return;
    }
    setFailed(null);
    try {
      await update.mutateAsync({
        isOn: saved.isOn,
        streams: list.map((d) => ({ id: LiveStreamIdSchema.parse(d.id), title: d.title.trim(), url: d.url.trim(), enabled: d.enabled })),
      });
      notice.show(copy.saved);
    } catch (e) {
      fail(e);
    }
  };

  const change = (id: string, patch: Partial<Draft>) => {
    setDrafts(list.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    setErrors((e) => {
      const { [id]: mine, ...rest } = e;
      if (!mine) return e;
      return { ...rest, [id]: { title: 'title' in patch ? undefined : mine.title, url: 'url' in patch ? undefined : mine.url } };
    });
  };
  const move = (i: number, by: -1 | 1) => {
    const next = [...list];
    const [d] = next.splice(i, 1);
    if (!d) return;
    next.splice(i + by, 0, d);
    setDrafts(next);
  };

  return (
    <View className="flex-1">
      <Screen testID="live-on-play" className="pb-16 pt-4 lg:pt-6">
        <View className="self-start">
          <Button label={orgOps.setup.back} icon="back" variant="ghost" size="sm" onPress={() => router.replace('/organiser/setup')} />
        </View>
        <Text variant="title" heading={1}>
          {copy.title}
        </Text>
        <Text variant="body" tone="muted" className="mt-1 max-w-[64ch]">
          {copy.lead}
        </Text>
        <Loadable isPending={settings.isPending} error={settings.error} onRetry={() => void settings.refetch()} loading={orgOps.setup.loading} failed={orgOps.setup.error} testID="live-on-play">
          {saved ? (
            <View className="mt-5 max-w-[880px] gap-6">
              <View className="gap-1 rounded-tile border border-line bg-surface p-4">
                <Switch
                  label={copy.master}
                  value={saved.isOn}
                  disabled={update.isPending}
                  onChange={(v) => void toggleAll(v)}
                  testID="live-master"
                />
                <Text variant="label" tone={saved.isOn && playing > 0 ? 'ok' : 'muted'} testID="live-master-status">
                  {saved.isOn ? copy.masterOn(playing) : copy.masterOff}
                </Text>
              </View>

              <View className="gap-3">
                <View className="flex-row flex-wrap items-center justify-between gap-3">
                  <View className="gap-0.5">
                    <Text variant="label-strong" heading={2} className="text-[15px]">
                      {copy.list}
                    </Text>
                    <Text variant="label" tone="muted">
                      {list.length >= LIVE_STREAMS_MAX ? copy.full(LIVE_STREAMS_MAX) : copy.listHint}
                    </Text>
                  </View>
                  <Button
                    label={copy.add}
                    icon="plus"
                    size="sm"
                    disabled={list.length >= LIVE_STREAMS_MAX}
                    onPress={() => setDrafts([...list, { id: newStreamId(), title: '', url: '', enabled: true }])}
                    testID="live-add"
                  />
                </View>
                {list.length === 0 ? (
                  <Text variant="body" tone="muted" testID="live-empty">
                    {copy.empty}
                  </Text>
                ) : (
                  <View role="list" accessibilityLabel={copy.list} className="gap-3">
                    {list.map((d, i) => (
                      <View key={d.id} role="listitem">
                        <StreamCard
                          draft={d}
                          index={i}
                          count={list.length}
                          errors={errors[d.id]}
                          busy={update.isPending}
                          onChange={(patch) => change(d.id, patch)}
                          onMove={(by) => move(i, by)}
                          onRemove={() => setDrafts(list.filter((x) => x.id !== d.id))}
                        />
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {failed ? (
                <Text variant="label" tone="live" role="alert" testID="live-error">
                  {failed}
                </Text>
              ) : dirty ? (
                <Text variant="label" tone="warn" testID="live-dirty">
                  {copy.unsaved}
                </Text>
              ) : null}
              <View className="flex-row flex-wrap gap-2">
                <Button label={copy.save} loading={update.isPending} disabled={!dirty} onPress={() => void save()} testID="live-save" />
                {dirty ? <Button label={copy.discard} variant="ghost" onPress={() => { setDrafts(savedDrafts); setErrors({}); setFailed(null); }} testID="live-discard" /> : null}
                <Button label={copy.viewPlay} variant="outline" icon="arrow" onPress={() => router.push('/play')} testID="live-open-play" />
              </View>
            </View>
          ) : null}
        </Loadable>
      </Screen>
      {notice.view}
    </View>
  );
}
