/**
 * ORG-HOME (D-31): Setup, FLEXON home. The four businesses the public home opens on, in order, each moved up or
 * down and edited in a sheet: name, one line, status (FLEXON PLAY stays Active), picture (the cover's crop and
 * resize) and button label, with a live preview of the tile. Every change is logged and reaches an open home at once.
 */
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';

import {
  ApiFailure,
  resizeImage,
  useApiMutation,
  useApiQuery,
  useHome,
  useReorderBusinesses,
  useUpdateBusiness,
  type CropRect,
  type OutputOf,
} from '@/api/hooks';
import { BUSINESS_ACTION_MAX, BUSINESS_LINE_MAX, BUSINESS_TITLE_MAX, MEDIA_MAX_BYTES, MediaMimeSchema, type BusinessStatus, type MediaRef } from '@/contract';
import { eco } from '@/copy/eco';
import { orgOps } from '@/copy/organiser-ops';
import { chipOf } from '@/features/home/broadcast';
import { CropSheet, type Picked } from '@/features/organiser/create/PhotosEditor';
import { imageSize, pickFiles } from '@/features/organiser/create/web';
import { Button, CourtTopDown, Field, Icon, Screen, Seg, Sheet, Tag, Text, cx, type TagTone } from '@/ui';

import { AuditRows, Loadable, useNotice } from '../parts';

type Business = OutputOf<'site', 'getHome'>['businesses'][number];
type Draft = Pick<Business, 'key' | 'title' | 'line' | 'status' | 'photo'> & { action: string };

const copy = orgOps.siteHome;
const STATUSES: BusinessStatus[] = ['active', 'enquire', 'coming_soon'];
const statusTone: Record<BusinessStatus, TagTone> = { active: 'ok', enquire: 'default', coming_soon: 'line' };

/** What the tile's button says: the organiser's label, or the status's, as the home shows it. */
const defaultAction = (key: Business['key'], status: BusinessStatus) => (status === 'active' ? (key === 'play' ? eco.home.action.play : eco.home.action.active) : eco.home.action[status]);

/** The picture, or the business's court art where there is none. */
function Thumb({ business, photo, className }: { business: Pick<Business, 'key' | 'title'>; photo: MediaRef | null; className: string }) {
  return (
    <View className={cx('relative overflow-hidden bg-court-deep', className)}>
      {photo ? (
        <Image source={{ uri: photo.url }} accessibilityLabel={copy.pictureAlt(business.title)} resizeMode="cover" className="absolute inset-0 h-full w-full" />
      ) : (
        <CourtTopDown pillar={business.key} crop="close" motif={business.key === 'play' ? 'none' : business.key} />
      )}
    </View>
  );
}

/**
 * The tile as the home will show it, from the sheet's fields: the home's chip rule (D-35: "Open now" and "Coming
 * soon", none on an Enquire tile, whose button says it), and no button on a Coming soon tile.
 */
function TilePreview({ draft }: { draft: Draft }) {
  const action = draft.action.trim() || defaultAction(draft.key, draft.status);
  const isPlay = draft.key === 'play';
  const chip = chipOf(draft.status);
  return (
    <View testID="business-preview" accessibilityLabel={copy.previewLabel(draft.title)} className={cx('overflow-hidden md:flex-row', isPlay ? 'bg-court' : 'bg-surface')}>
      <View className="relative aspect-video w-full md:aspect-auto md:min-h-[180px] md:w-[44%]">
        <Thumb business={draft} photo={draft.photo} className="absolute inset-0" />
        {chip ? (
          <View className={cx('absolute left-3 top-3 rounded-pill px-2.5 py-1', draft.status === 'active' ? 'bg-ball' : 'bg-slab')} testID="business-preview-chip">
            <Text variant="label-strong" tone={draft.status === 'active' ? 'on-ball' : 'on-slab'} className="text-[12px]">
              {chip}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="flex-1 gap-2 p-4">
        <Text variant="display-lg" tone={isPlay ? 'on-court' : 'default'}>
          {draft.title}
        </Text>
        <Text variant="body-sm" tone={isPlay ? 'on-court' : 'muted'}>
          {draft.line}
        </Text>
        {draft.status === 'coming_soon' ? null : (
          <View className={cx('mt-1 min-h-[44px] justify-center self-start rounded-pill px-5', isPlay ? 'bg-paper' : 'border-control border-text')}>
            <Text variant="label" tone={isPlay ? 'ink' : 'default'} className="font-sans-semibold text-[14px]" testID="business-preview-action">
              {action}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

type Errors = { title?: string; line?: string; action?: string; form?: string };
type Problem = 'unsupported_type' | 'too_large';
const problemOf = (file: File): Problem | null => (!MediaMimeSchema.safeParse(file.type).success ? 'unsupported_type' : file.size > MEDIA_MAX_BYTES ? 'too_large' : null);

function checkDraft(d: Draft): Errors {
  const title = d.title.trim();
  const line = d.line.trim();
  const action = d.action.trim();
  return {
    title: title.length < 2 || title.length > BUSINESS_TITLE_MAX ? copy.errors.name : undefined,
    line: line.length < 10 ? copy.errors.lineShort : line.length > BUSINESS_LINE_MAX ? copy.errors.lineLong(BUSINESS_LINE_MAX) : undefined,
    action: action && (action.length < 2 || action.length > BUSINESS_ACTION_MAX) ? copy.errors.action : undefined,
  };
}

function BusinessSheet({ business, onClose, onSaved }: { business: Business; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState<Draft>({ key: business.key, title: business.title, line: business.line, status: business.status, photo: business.photo, action: business.actionLabel ?? '' });
  const [errors, setErrors] = useState<Errors>({});
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const update = useUpdateBusiness();
  const upload = useApiMutation('media', 'upload');
  const remove = useApiMutation('media', 'remove');
  // Pictures sent while the sheet is open: the ones not kept are removed when it closes.
  const sent = useRef<string[]>([]);
  const isPlay = business.key === 'play';
  const length = draft.line.trim().length;

  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked]);

  const set = (patch: Partial<Draft>, field?: keyof Errors) => {
    setDraft((d) => ({ ...d, ...patch }));
    if (field) setErrors((e) => (e[field] || e.form ? { ...e, [field]: undefined, form: undefined } : e));
  };
  const discard = (keep: string | null) => {
    for (const id of sent.current) if (id !== keep) remove.mutate({ mediaId: id });
    sent.current = [];
  };
  const close = () => {
    discard(null);
    onClose();
  };

  const choose = async () => {
    setErrors((e) => ({ ...e, form: undefined }));
    const [file] = await pickFiles(false);
    if (!file) return;
    const problem = problemOf(file);
    const size = problem ? null : await imageSize(file);
    if (!size) return setErrors((e) => ({ ...e, form: copy.errors.picture }));
    setPicked({ file, url: URL.createObjectURL(file), ...size });
  };
  const confirmCrop = async (crop: CropRect) => {
    if (!picked) return;
    setBusy(true);
    const resized = await resizeImage(picked.file, 'site_photo', { crop });
    try {
      if (!resized.ok) throw new ApiFailure(resized.error);
      const ref = await upload.mutateAsync({ purpose: 'site_photo', ownerId: business.key, ...resized.data });
      sent.current.push(ref.id);
      set({ photo: ref });
    } catch {
      setErrors((e) => ({ ...e, form: copy.errors.picture }));
    }
    setBusy(false);
    setPicked(null);
  };

  const save = async () => {
    const found = checkDraft(draft);
    setErrors(found);
    if (found.title || found.line || found.action) return;
    try {
      await update.mutateAsync({ key: business.key, title: draft.title.trim(), line: draft.line.trim(), status: isPlay ? 'active' : draft.status, photoId: draft.photo?.id ?? null, actionLabel: draft.action.trim() || null });
    } catch (e) {
      const f = e instanceof ApiFailure ? e : null;
      if (f?.code === 'play_status_locked') return setErrors({ form: copy.errors.playLocked });
      if (f?.code === 'validation' && f.field === 'line') return setErrors({ line: copy.errors.lineLong(BUSINESS_LINE_MAX) });
      if (f?.code === 'validation' && f.field === 'title') return setErrors({ title: copy.errors.name });
      if (f?.code === 'validation' && f.field === 'actionLabel') return setErrors({ action: copy.errors.action });
      return setErrors({ form: f?.field === 'photoId' ? copy.errors.picture : copy.errors.failed });
    }
    // The picture it had before, once replaced or removed, goes; so do pictures sent and not kept.
    const kept = draft.photo?.id ?? null;
    if (business.photo && business.photo.id !== kept) remove.mutate({ mediaId: business.photo.id });
    discard(kept);
    onSaved();
  };

  return (
    <>
      <Sheet
        visible={!picked}
        onClose={close}
        title={copy.sheetTitle(business.title)}
        testID="business-sheet"
        footer={
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <Button label={copy.cancel} variant="secondary" fullWidth onPress={close} testID="business-cancel" />
            </View>
            <View className="flex-1">
              <Button label={copy.save} fullWidth loading={update.isPending} disabled={busy} onPress={() => void save()} testID="business-save" />
            </View>
          </View>
        }
      >
        <View className="gap-5">
          <Field label={copy.name} value={draft.title} onChangeText={(t) => set({ title: t }, 'title')} error={errors.title} maxLength={BUSINESS_TITLE_MAX} autoCapitalize="characters" testID="business-title" />
          <View className="gap-1">
            <Field label={copy.line} value={draft.line} onChangeText={(t) => set({ line: t }, 'line')} error={errors.line} hint={copy.lineHint} multiline testID="business-line" />
            <Text variant="meta" tone={length > BUSINESS_LINE_MAX ? 'live' : 'muted'} numeric testID="business-line-count">
              {length > BUSINESS_LINE_MAX ? `${copy.count(length, BUSINESS_LINE_MAX)}, ${copy.over(length - BUSINESS_LINE_MAX)}` : copy.count(length, BUSINESS_LINE_MAX)}
            </Text>
          </View>
          <View className="gap-1.5">
            <Text variant="label-strong" className="text-[13px]">
              {copy.statusLabel}
            </Text>
            {isPlay ? (
              <View testID="business-status-locked" className="gap-1.5">
                <View className="min-h-[44px] flex-row items-center gap-2 self-start rounded-pill bg-surface px-4">
                  <Icon name="lock" size={16} tone="text" />
                  <Text variant="label">{copy.status.active}</Text>
                </View>
                <Text variant="meta" tone="muted">
                  {copy.playLocked}
                </Text>
              </View>
            ) : (
              <>
                <Seg<BusinessStatus>
                  options={STATUSES.map((s) => ({ value: s, label: copy.status[s] }))}
                  value={draft.status}
                  onChange={(s) => set({ status: s })}
                  accessibilityLabel={copy.statusLabel}
                  testID="business-status"
                />
                <Text variant="meta" tone="muted">
                  {copy.statusHint[draft.status]}
                </Text>
              </>
            )}
          </View>
          <View className="gap-2">
            <Text variant="label-strong" className="text-[13px]">
              {copy.picture}
            </Text>
            {draft.photo ? (
              <Image testID="business-picture" source={{ uri: draft.photo.url }} accessibilityLabel={copy.pictureAlt(draft.title)} resizeMode="cover" className="aspect-video w-full bg-sunken md:w-[320px]" />
            ) : (
              <Text variant="meta" tone="muted">
                {copy.noPicture}
              </Text>
            )}
            <View className="flex-row flex-wrap gap-2">
              <Button label={draft.photo ? copy.pictureChange : copy.pictureAdd} icon={draft.photo ? undefined : 'plus'} variant="secondary" size="sm" loading={busy} onPress={() => void choose()} testID="business-picture-change" />
              {draft.photo ? <Button label={copy.pictureRemove} variant="ghost" size="sm" onPress={() => set({ photo: null })} testID="business-picture-remove" /> : null}
            </View>
          </View>
          <Field label={copy.action} value={draft.action} onChangeText={(t) => set({ action: t }, 'action')} error={errors.action} hint={copy.actionHint(defaultAction(business.key, draft.status))} maxLength={BUSINESS_ACTION_MAX} testID="business-action" />
          <View className="gap-2">
            <Text variant="label-strong" className="text-[13px]">
              {copy.preview}
            </Text>
            <TilePreview draft={{ ...draft, title: draft.title.trim() || business.title, line: draft.line.trim() || business.line }} />
          </View>
          {errors.form ? (
            <Text variant="label" tone="live" role="alert" testID="business-error">
              {errors.form}
            </Text>
          ) : null}
        </View>
      </Sheet>
      {picked ? <CropSheet key={picked.url} picked={picked} busy={busy} onCancel={() => setPicked(null)} onConfirm={(crop) => void confirmCrop(crop)} /> : null}
    </>
  );
}

/** A round 44 px button that moves a business one place. */
export function MoveButton({ up, label, disabled, describedBy, onPress, testID }: { up: boolean; label: string; disabled: boolean; describedBy?: string; onPress: () => void; testID: string }) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      aria-describedby={describedBy}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      className={cx('h-11 w-11 items-center justify-center rounded-full border border-line', disabled ? 'opacity-30' : 'active:bg-sunken')}
    >
      <View style={up ? { transform: [{ rotate: '180deg' }] } : undefined}>
        <Icon name="down" size={20} tone="text" />
      </View>
    </Pressable>
  );
}

function BusinessCard({ b, index, count, moving, onMove, onEdit }: { b: Business; index: number; count: number; moving: boolean; onMove: (by: -1 | 1) => void; onEdit: () => void }) {
  // PLAY always leads the home (D-33): it never moves, and nothing moves above it.
  const isPlay = b.key === 'play';
  return (
    <View testID={`home-business-${b.key}`} className="flex-row gap-3 border border-line bg-surface p-3 md:gap-4 md:p-4">
      <Thumb business={b} photo={b.photo} className="aspect-[4/3] w-[92px] self-start md:w-[200px]" />
      <View className="min-w-0 flex-1 gap-1.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="meta" tone="muted" numeric>
            {copy.position(index + 1, count)}
          </Text>
          <Tag label={copy.status[b.status]} tone={statusTone[b.status]} testID={`home-status-${b.key}`} />
        </View>
        <Text variant="card" heading={2}>
          {b.title}
        </Text>
        <Text variant="body-sm" tone="muted" testID={`home-line-${b.key}`}>
          {b.line}
        </Text>
        {isPlay ? (
          <Text variant="meta" tone="muted" nativeID="home-play-first" testID="home-play-first">
            {copy.playFirst}
          </Text>
        ) : null}
        <View className="mt-1 flex-row">
          <Button label={copy.edit} variant="outline" size="sm" onPress={onEdit} accessibilityLabel={copy.editLabel(b.title)} testID={`home-edit-${b.key}`} />
        </View>
      </View>
      <View className="gap-2">
        <MoveButton up label={copy.up(b.title)} disabled={moving || isPlay || index <= 1} describedBy={isPlay ? 'home-play-first' : undefined} onPress={() => onMove(-1)} testID={`home-up-${b.key}`} />
        <MoveButton up={false} label={copy.down(b.title)} disabled={moving || isPlay || index === count - 1} describedBy={isPlay ? 'home-play-first' : undefined} onPress={() => onMove(1)} testID={`home-down-${b.key}`} />
      </View>
    </View>
  );
}

function Pane({ title, children, className, testID }: { title: string; children: ReactNode; className?: string; testID?: string }) {
  return (
    <View className={className} testID={testID}>
      <Text variant="label-strong" heading={2} className="mb-2 text-[15px]">
        {title}
      </Text>
      {children}
    </View>
  );
}

export function HomeEditorScreen() {
  const router = useRouter();
  const home = useHome();
  const reorder = useReorderBusinesses();
  const history = useApiQuery('audit', 'list', { action: 'site_edit', limit: 8 });
  const [editing, setEditing] = useState<Business['key'] | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const notice = useNotice();
  // PLAY first, then the other three in the organiser's order: the order the home shows.
  const saved = home.data?.businesses ?? [];
  const list = [...saved.filter((b) => b.key === 'play'), ...saved.filter((b) => b.key !== 'play')];
  const open = list.find((b) => b.key === editing) ?? null;

  const move = async (index: number, by: -1 | 1) => {
    const keys = list.map((b) => b.key);
    const [key] = keys.splice(index, 1);
    if (!key) return;
    keys.splice(index + by, 0, key);
    setOrderError(null);
    try {
      await reorder.mutateAsync({ keys });
      const title = list[index]?.title ?? '';
      notice.show(copy.moved(title, index + by + 1));
    } catch {
      setOrderError(copy.errors.orderFailed);
    }
  };

  return (
    <View className="flex-1">
      <Screen testID="home-editor" className="pb-16 pt-4 lg:pt-6">
        <View className="self-start">
          <Button label={orgOps.setup.back} icon="back" variant="ghost" size="sm" onPress={() => router.replace('/organiser/setup')} />
        </View>
        <Text variant="title" heading={1}>
          {copy.title}
        </Text>
        <Text variant="body" tone="muted" className="mt-1 max-w-[64ch]">
          {copy.lead}
        </Text>
        <Loadable isPending={home.isPending} error={home.error} onRetry={() => void home.refetch()} loading={orgOps.setup.loading} failed={orgOps.setup.error} testID="home-editor">
          <View className="mt-5 gap-8 lg:flex-row">
            <Pane title={copy.list} className="lg:flex-1">
              <View role="list" accessibilityLabel={copy.list} className="gap-3" testID="home-businesses">
                {list.map((b, i) => (
                  <View key={b.key} role="listitem">
                    <BusinessCard b={b} index={i} count={list.length} moving={reorder.isPending} onMove={(by) => void move(i, by)} onEdit={() => setEditing(b.key)} />
                  </View>
                ))}
              </View>
              {orderError ? (
                <Text variant="label" tone="live" role="alert" className="mt-2" testID="home-order-error">
                  {orderError}
                </Text>
              ) : null}
            </Pane>
            <Pane title={copy.history} className="lg:w-[360px]" testID="home-history">
              <AuditRows items={history.data?.items ?? []} empty={copy.historyEmpty} />
            </Pane>
          </View>
        </Loadable>
      </Screen>
      {open ? (
        <BusinessSheet
          key={open.key}
          business={open}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            notice.show(copy.saved);
          }}
        />
      ) : null}
      {notice.view}
    </View>
  );
}
