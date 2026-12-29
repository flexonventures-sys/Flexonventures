/**
 * The Overview's sheets: confirm a step, edit the set-up (ORG-024) and the categories after publishing,
 * photos (ORG-062), an announcement with its preview (ORG-074), postpone and cancel (ORG-076).
 */
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { ApiFailure, useApiMutation, useApiQuery, type OutputOf } from '@/api/hooks';
import { PARTNER_FORMAT_IDS, type FormatId } from '@/contract';
import { oc } from '@/copy/organiser-create';
import { NO_ENTRY_LIMIT } from '@/copy/places';
import { formatDate } from '@/lib/format';
import { Button, Chip, DateField, Field, Icon, Seg, Select, Sheet, Text } from '@/ui';

import { useFormErrors } from '../errors';

import { ageOf, ceilingOf } from './draft';
import { Note } from './parts';
import { TypedNumber } from './TypedNumber';
import { PhotosEditor, PromoVideoEditor } from './PhotosEditor';
import { CategoryFormatFields, EligibilityFields } from './WizardSteps';

type TournamentView = OutputOf<'tournaments', 'get'>;
const failText = (e: unknown) => (e instanceof ApiFailure ? e.message : oc.states.error);

export function ConfirmSheet({
  visible,
  title,
  body,
  action,
  danger = false,
  busy,
  error,
  children,
  onClose,
  onConfirm,
  testID,
}: {
  visible: boolean;
  title: string;
  body: string;
  action: string;
  danger?: boolean;
  busy: boolean;
  error: string | null;
  children?: ReactNode;
  onClose: () => void;
  onConfirm: () => void;
  testID: string;
}) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      variant="dialog"
      testID={testID}
      footer={
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Button label={oc.overview.cancel} variant="secondary" fullWidth onPress={onClose} />
          </View>
          <View className="flex-1">
            <Button
              testID={`${testID}-confirm`}
              label={action}
              variant={danger ? 'danger' : 'primary'}
              fullWidth
              loading={busy}
              onPress={onConfirm}
            />
          </View>
        </View>
      }
    >
      <Text variant="body">{body}</Text>
      {children}
      <Note testID={`${testID}-error`} text={error} tone="live" />
    </Sheet>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <View className="gap-4 md:flex-row">{children}</View>;
}
function Cell({ children }: { children: ReactNode }) {
  return <View className="md:flex-1">{children}</View>;
}

function SetupForm({ t, onDone }: { t: TournamentView; onDone: (message: string) => void }) {
  const update = useApiMutation('tournaments', 'update');
  const [name, setName] = useState(t.name);
  const [venue, setVenue] = useState(t.venue.name);
  const [startsOn, setStartsOn] = useState(t.startsOn);
  const [endsOn, setEndsOn] = useState(t.endsOn);
  const [courts, setCourts] = useState(String(t.courtCount));
  const [format, setFormat] = useState(t.format);
  const [errors, setErrors, clearError] = useFormErrors<'name' | 'venue' | 'endsOn' | 'api'>();
  const drawLocked = t.categories.some((c) => c.hasDraw);
  const scheduleLocked = t.schedulePublishedAt !== null;
  const league = t.type === 'league';
  const f = oc.format;

  const save = async () => {
    const next = {
      name: name.trim() ? undefined : oc.errors.name,
      venue: venue.trim() ? undefined : oc.errors.venue,
      endsOn: endsOn < startsOn ? oc.errors.endBeforeStart : undefined,
    };
    setErrors(next);
    if (next.name || next.venue || next.endsOn) return;
    const patch: Record<string, unknown> = {};
    if (name.trim() !== t.name) patch.name = name.trim();
    if (venue.trim() !== t.venue.name) patch.venueName = venue.trim();
    if (!scheduleLocked && startsOn !== t.startsOn) patch.startsOn = startsOn;
    if (!scheduleLocked && endsOn !== t.endsOn) patch.endsOn = endsOn;
    if (!scheduleLocked && Number(courts) !== t.courtCount) patch.courtCount = Number(courts);
    if (JSON.stringify(format) !== JSON.stringify(t.format)) patch.format = format;
    if (Object.keys(patch).length === 0) return onDone(oc.edit.saved);
    try {
      await update.mutateAsync({ tournamentId: t.id, patch });
      onDone(oc.edit.saved);
    } catch (e) {
      setErrors({ api: failText(e) });
    }
  };

  return (
    <View className="gap-4" testID="setup-form">
      <Field
        testID="setup-name"
        label={oc.details.name}
        value={name}
        onChangeText={(v) => {
          setName(v);
          clearError('name', 'api');
        }}
        error={errors.name}
        maxLength={80}
      />
      <Field
        testID="setup-venue"
        label={oc.details.venue}
        value={venue}
        onChangeText={(v) => {
          setVenue(v);
          clearError('venue', 'api');
        }}
        error={errors.venue}
        maxLength={120}
      />
      <Row>
        <Cell>
          {scheduleLocked ? (
            <Text variant="body">{`${oc.details.starts}: ${formatDate(t.startsOn, { year: true })}`}</Text>
          ) : (
            <DateField
              testID="setup-starts"
              label={oc.details.starts}
              value={startsOn}
              onChange={(v) => {
                setStartsOn(v);
                clearError('endsOn');
              }}
            />
          )}
        </Cell>
        <Cell>
          {scheduleLocked ? (
            <Text variant="body">{`${oc.details.ends}: ${formatDate(t.endsOn, { year: true })}`}</Text>
          ) : (
            <DateField
              testID="setup-ends"
              label={oc.details.ends}
              value={endsOn}
              onChange={(v) => {
                setEndsOn(v);
                clearError('endsOn');
              }}
              error={errors.endsOn}
            />
          )}
        </Cell>
      </Row>
      {scheduleLocked ? (
        <Note testID="setup-schedule-locked" text={oc.edit.lockedSchedule} />
      ) : (
        <Select
          testID="setup-courts"
          label={oc.details.courts}
          value={courts}
          onChange={setCourts}
          options={Array.from({ length: 12 }, (_, i) => ({
            value: String(i + 1),
            label: oc.details.courtsOption(i + 1),
          }))}
        />
      )}
      {drawLocked ? (
        <Note testID="setup-draw-locked" text={oc.edit.lockedDraw} />
      ) : (
        <View className="gap-4">
          <View className="gap-1.5">
            <Text variant="label-strong" className="text-[13px]">
              {f.stage}
            </Text>
            <Seg
              testID="setup-stage"
              accessibilityLabel={f.stage}
              value={format.stage}
              onChange={(stage) => setFormat({ ...format, stage })}
              options={(league
                ? (['rr', 'rr_playoffs'] as const)
                : (['rr', 'ko', 'groups'] as const)
              ).map((s) => ({ value: s, label: f.stages[s] }))}
            />
          </View>
          {format.stage === 'groups' && !league ? (
            <Row>
              <Cell>
                <TypedNumber testID="setup-groups" label={f.groups} value={format.groupCount} picks={[1, 2, 4]} min={1} max={32} onChange={(groupCount) => setFormat({ ...format, groupCount })} />
              </Cell>
              <Cell>
                <TypedNumber testID="setup-top" label={f.qualifiers} value={format.qualifiersPerGroup} picks={[1, 2, 4]} min={1} max={16} onChange={(qualifiersPerGroup) => setFormat({ ...format, qualifiersPerGroup })} />
              </Cell>
            </Row>
          ) : null}
        </View>
      )}
      <Row>
        <Cell>
          <Select
            testID="setup-points"
            label={f.pointsPerWin}
            value={String(format.pointsPerWin)}
            onChange={(v) => setFormat({ ...format, pointsPerWin: Number(v) })}
            options={['1', '2', '3'].map((v) => ({ value: v, label: f.points(Number(v)) }))}
          />
        </Cell>
        <Cell>
          {scheduleLocked ? null : (
            <Select
              testID="setup-length"
              label={f.matchLength}
              value={String(format.matchMinutes)}
              onChange={(v) => setFormat({ ...format, matchMinutes: Number(v) })}
              options={['20', '30', '40'].map((v) => ({ value: v, label: f.minutes(Number(v)) }))}
            />
          )}
        </Cell>
      </Row>
      {scheduleLocked ? <Note text={oc.edit.scoringLocked} /> : null}
      <Note testID="setup-error" text={errors.api ?? null} tone="live" />
      <Button
        testID="setup-save"
        label={oc.edit.save}
        fullWidth
        loading={update.isPending}
        onPress={() => void save()}
      />
    </View>
  );
}

export function SetupSheet({
  t,
  visible,
  onClose,
  onDone,
}: {
  t: TournamentView;
  visible: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={oc.edit.title} testID="setup-sheet">
      {visible ? <SetupForm t={t} onDone={onDone} /> : null}
    </Sheet>
  );
}

export function PhotosSheet({
  t,
  visible,
  onClose,
}: {
  t: TournamentView;
  visible: boolean;
  onClose: () => void;
}) {
  const update = useApiMutation('tournaments', 'update');
  const [error, setError] = useState<string | null>(null);
  const known = [...(t.coverPhoto ? [t.coverPhoto] : []), ...t.gallery];
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={oc.photos.editTitle}
      testID="photos-sheet"
      footer={<Button label={oc.photos.done} fullWidth onPress={onClose} />}
    >
      {visible ? (
        <View>
          <PhotosEditor
            testID="edit-photos"
            ownerId={t.id}
            matchDay={t.status === 'completed'}
            value={{
              coverPhotoId: t.coverPhoto?.id ?? null,
              galleryIds: t.gallery.map((m) => m.id),
            }}
            known={known}
            onChange={async (next) => {
              setError(null);
              try {
                await update.mutateAsync({ tournamentId: t.id, patch: next });
                return true;
              } catch (e) {
                setError(failText(e));
                return false;
              }
            }}
          />
          <PromoVideoEditor
            testID="edit-promo-video"
            value={t.promoVideo}
            poster={t.coverPhoto?.url}
            onChange={async (promoVideo) => {
              setError(null);
              try {
                await update.mutateAsync({ tournamentId: t.id, patch: { promoVideo } });
                return true;
              } catch (e) {
                setError(failText(e));
                return false;
              }
            }}
          />
          <Note text={error} tone="live" />
        </View>
      ) : null}
    </Sheet>
  );
}

function PostponeForm({ t, onDone }: { t: TournamentView; onDone: (message: string) => void }) {
  const update = useApiMutation('tournaments', 'update');
  const [startsOn, setStartsOn] = useState(t.startsOn);
  const [endsOn, setEndsOn] = useState(t.endsOn);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (endsOn < startsOn) return setError(oc.errors.endBeforeStart);
    setError(null);
    try {
      await update.mutateAsync({ tournamentId: t.id, patch: { startsOn, endsOn } });
      onDone(oc.postpone.done);
    } catch (e) {
      setError(failText(e));
    }
  };
  return (
    <View className="gap-4" testID="postpone-form">
      <Text variant="body">{oc.postpone.intro}</Text>
      <Row>
        <Cell>
          <DateField
            testID="postpone-starts"
            label={oc.postpone.starts}
            value={startsOn}
            onChange={(v) => {
              setStartsOn(v);
              setError(null);
            }}
          />
        </Cell>
        <Cell>
          <DateField
            testID="postpone-ends"
            label={oc.postpone.ends}
            value={endsOn}
            onChange={(v) => {
              setEndsOn(v);
              setError(null);
            }}
          />
        </Cell>
      </Row>
      <Text variant="meta" tone="muted" testID="postpone-alerts">
        {oc.postpone.alerts}
      </Text>
      <Note testID="postpone-error" text={error} tone="live" />
      <Button
        testID="postpone-save"
        label={oc.postpone.confirm}
        fullWidth
        loading={update.isPending}
        onPress={() => void save()}
      />
    </View>
  );
}

export function PostponeSheet({
  t,
  visible,
  onClose,
  onDone,
}: {
  t: TournamentView;
  visible: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={oc.postpone.title}
      variant="dialog"
      testID="postpone-sheet"
    >
      {visible ? <PostponeForm t={t} onDone={onDone} /> : null}
    </Sheet>
  );
}

/** Production: removes a tournament for good once the organiser types its name; refused once money or results exist. */
export function RemoveSheet({
  t,
  visible,
  onClose,
  onRemoved,
}: {
  t: TournamentView;
  visible: boolean;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const remove = useApiMutation('tournaments', 'remove');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    if (name.trim() !== t.name.trim()) return setError(oc.remove.nameError);
    try {
      await remove.mutateAsync({ tournamentId: t.id });
      onRemoved();
    } catch (e) {
      setError(failText(e));
    }
  };
  return (
    <ConfirmSheet
      visible={visible}
      testID="remove-sheet"
      title={oc.remove.title}
      body={oc.remove.intro}
      action={oc.remove.confirm}
      danger
      busy={remove.isPending}
      error={null}
      onClose={onClose}
      onConfirm={() => void confirm()}
    >
      <View className="mt-4">
        <Field
          testID="remove-name"
          label={oc.remove.typeName(t.name)}
          value={name}
          onChangeText={(v) => {
            setName(v);
            setError(null);
          }}
          error={error ?? undefined}
          maxLength={80}
        />
      </View>
    </ConfirmSheet>
  );
}

export function CancelSheet({
  t,
  visible,
  onClose,
  onDone,
}: {
  t: TournamentView;
  visible: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const cancel = useApiMutation('tournaments', 'cancel');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    if (reason.trim().length < 3) return setError(oc.cancel.reasonError);
    try {
      await cancel.mutateAsync({ tournamentId: t.id, reason: reason.trim() });
      onDone(oc.cancel.done);
    } catch (e) {
      setError(failText(e));
    }
  };
  return (
    <ConfirmSheet
      visible={visible}
      testID="cancel-sheet"
      title={oc.cancel.title}
      body={oc.cancel.intro}
      action={oc.cancel.confirm}
      danger
      busy={cancel.isPending}
      error={null}
      onClose={onClose}
      onConfirm={() => void confirm()}
    >
      <View className="mt-4">
        <Field
          testID="cancel-reason"
          label={oc.cancel.reason}
          value={reason}
          onChangeText={(v) => {
            setReason(v);
            setError(null);
          }}
          error={error ?? undefined}
          maxLength={200}
        />
      </View>
    </ConfirmSheet>
  );
}

/** ORG-074: an in-site and browser alert to the entered players and followers, with who gets it before sending. */
export function AnnouncementSheet({
  t,
  visible,
  onClose,
  onDone,
}: {
  t: TournamentView;
  visible: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const a = oc.announce;
  const [message, setMessage] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [errors, setErrors, clearError] = useFormErrors<'message' | 'api'>();
  const announce = useApiMutation('tournaments', 'announce');
  const categories = t.categories.filter((c) => c.isOffered);
  const input = {
    tournamentId: t.id,
    categoryIds: picked.length ? picked : ('all' as const),
    message: message.trim(),
  };
  const preview = useApiQuery('tournaments', 'previewAnnouncement', input, {
    enabled: visible && message.trim().length > 0,
    live: false,
  });
  const toggle = (id: string) => {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    clearError('api');
  };
  const send = async () => {
    if (!message.trim()) return setErrors({ message: a.empty });
    try {
      const out = await announce.mutateAsync(input);
      onDone(a.sent(out.recipientCount));
    } catch (e) {
      setErrors({ api: failText(e) });
    }
  };
  const count = preview.data?.recipientCount;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={a.title}
      testID="announce-sheet"
      footer={
        <Button
          testID="announce-send"
          label={count === undefined ? a.send : a.sendTo(count)}
          icon="bell"
          fullWidth
          loading={announce.isPending}
          onPress={() => void send()}
        />
      }
    >
      <View className="gap-4">
        <Text variant="body" tone="muted">
          {a.intro}
        </Text>
        <Field
          testID="announce-message"
          label={a.message}
          value={message}
          onChangeText={(v) => {
            setMessage(v);
            clearError('message', 'api');
          }}
          error={errors.message}
          placeholder={a.placeholder}
          hint={a.limit(message.length)}
          multiline
          maxLength={500}
        />
        {categories.length > 1 ? (
          <View className="gap-1.5">
            <Text variant="label-strong" className="text-[13px]">
              {a.who}
            </Text>
            <View
              role="group"
              accessibilityLabel={a.who}
              className="flex-row flex-wrap gap-2"
              testID="announce-categories"
            >
              <Chip
                label={a.all}
                selected={picked.length === 0}
                onPress={() => setPicked([])}
                testID="announce-all"
              />
              {categories.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  selected={picked.includes(c.id)}
                  onPress={() => toggle(c.id)}
                  testID={`announce-cat-${c.id}`}
                />
              ))}
            </View>
          </View>
        ) : null}
        <View className="gap-1.5" testID="announce-preview" aria-live="polite">
          <Text variant="label-strong" className="text-[13px]">
            {a.preview}
          </Text>
          {message.trim() ? (
            <>
              <View className="flex-row items-start gap-3 border border-line bg-surface p-3">
                <Icon name="bell" size={18} />
                <View className="min-w-0 flex-1">
                  <Text variant="label-strong">{t.name}</Text>
                  <Text variant="body-sm">{message.trim()}</Text>
                </View>
              </View>
              <Text variant="body-strong" testID="announce-count">
                {count === undefined ? a.counting : a.reach(count)}
              </Text>
              <Text variant="meta" tone="muted">
                {a.channels}
              </Text>
            </>
          ) : (
            <Text variant="body-sm" tone="muted">
              {a.previewEmpty}
            </Text>
          )}
        </View>
        <Note testID="announce-error" text={errors.api ?? null} tone="live" />
      </View>
    </Sheet>
  );
}

type CategoryRow = {
  id: string | null;
  key: string;
  name: string;
  limit: string;
  fee: string;
  ceiling: string;
  minAge: string;
  maxAge: string;
  discipline: TournamentView['categories'][number]['discipline'];
  eligibility: TournamentView['categories'][number]['eligibility'];
  feeUnit: TournamentView['categories'][number]['feeUnit'];
  formatId: FormatId | null;
  rounds: string;
  base: TournamentView['categories'][number] | null;
};

const rowOf = (c: TournamentView['categories'][number]): CategoryRow => ({
  id: c.id,
  key: c.id,
  name: c.name,
  discipline: c.discipline,
  eligibility: c.eligibility,
  feeUnit: c.feeUnit,
  formatId: c.formatId ?? null,
  rounds: c.formatRounds ? String(c.formatRounds) : '',
  // A category with no limit shows a blank limit, as in the builder.
  limit: c.maxEntries >= NO_ENTRY_LIMIT ? '' : String(c.maxEntries),
  fee: String(Math.round(c.feePaise / 100)),
  ceiling: c.ratingCeiling ? c.ratingCeiling.toFixed(2) : '',
  minAge: c.ageGroup?.minAge ? String(c.ageGroup.minAge) : '',
  maxAge: c.ageGroup?.maxAge ? String(c.ageGroup.maxAge) : '',
  base: c,
});

/** The settings of a category this sheet does not show. */
function keptFields(c: TournamentView['categories'][number]) {
  const { groupCount, qualifiersPerGroup, wildcards, thirdPlace, stageRules, ratingFloor, ratingSource, ageOn, pairAge, minEntries, prizes, bounties, reEntry, reEntryOf, isInvitational, playsOn, startsAt, endsAt, earlyFee } = c;
  return { groupCount, qualifiersPerGroup, wildcards, thirdPlace, stageRules, ratingFloor, ratingSource, ageOn, pairAge, minEntries, prizes, bounties, reEntry, reEntryOf, isInvitational, playsOn, startsAt, endsAt, earlyFee };
}

function rowErrors(rows: readonly CategoryRow[]): Record<string, string> {
  const e = oc.errors;
  const out: Record<string, string> = {};
  for (const c of rows) {
    const k = `cat.${c.key}`;
    if (!c.name.trim()) out[`${k}.name`] = e.categoryName;
    if (c.limit.trim() && (!/^\d{1,3}$/.test(c.limit.trim()) || Number(c.limit) < 1 || Number(c.limit) > NO_ENTRY_LIMIT)) out[`${k}.limit`] = e.limit;
    if (!/^\d{1,6}$/.test(c.fee.trim())) out[`${k}.fee`] = e.fee;
    if (ceilingOf(c.ceiling) === undefined) out[`${k}.ceiling`] = e.ceiling;
    const [min, max] = [ageOf(c.minAge), ageOf(c.maxAge)];
    if (min === undefined || max === undefined) out[`${k}.age`] = e.age;
    else if (min !== null && max !== null && min > max) out[`${k}.age`] = e.ageOrder;
  }
  return out;
}

function CategoriesForm({ t, onDone }: { t: TournamentView; onDone: (message: string) => void }) {
  const save = useApiMutation('tournaments', 'saveCategories');
  const [rows, setRows] = useState<CategoryRow[]>(() => t.categories.map(rowOf));
  const [tried, setTried] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const errors = tried ? rowErrors(rows) : {};
  const k = oc.editCategories;
  const set = (key: string, patch: Partial<CategoryRow>) => {
    setApiError(null);
    setRows((list) => list.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  };
  const first = t.categories[0];
  const submit = async () => {
    setTried(true);
    if (Object.keys(rowErrors(rows)).length > 0 || !first) return;
    try {
      await save.mutateAsync({
        tournamentId: t.id,
        categories: rows.map((c) => {
          const base = c.base ?? first;
          const [minAge, maxAge] = [ageOf(c.minAge) ?? null, ageOf(c.maxAge) ?? null];
          return {
            // What the builder set for it (rounds, groups, session, prizes, limits) stays: this sheet changes the basics.
            ...(c.base ? keptFields(c.base) : {}),
            ...(c.id ? { id: c.id } : {}),
            name: c.name.trim(),
            discipline: c.discipline,
            eligibility: c.eligibility,
            maxEntries: c.limit.trim() ? Number(c.limit) : NO_ENTRY_LIMIT,
            feePaise: Number(c.fee) * 100,
            feeUnit: c.feeUnit,
            isOffered: c.base?.isOffered ?? true,
            // Singles or doubles, and partner formats, decide the match format; the rest of the scoring stays.
            rules: {
              ...base.rules,
              format: (c.formatId && PARTNER_FORMAT_IDS.includes(c.formatId)) || c.discipline !== 'singles' ? ('doubles' as const) : ('singles' as const),
            },
            ratingCeiling: ceilingOf(c.ceiling) ?? null,
            ageGroup: minAge === null && maxAge === null ? null : { minAge, maxAge },
            formatId: c.discipline === 'team' ? (base.formatId ?? null) : c.formatId,
            formatRounds: /^\d+$/.test(c.rounds.trim()) && Number(c.rounds) >= 1 ? Math.min(30, Number(c.rounds)) : null,
          };
        }),
      });
      onDone(k.saved);
    } catch (e) {
      setApiError(failText(e));
    }
  };
  return (
    <View className="gap-4" testID="categories-form">
      <Text variant="body" tone="muted">
        {k.intro}
      </Text>
      {rows.map((c) => (
        <View key={c.key} className="gap-3 border-b border-line pb-4" testID={`edit-cat-${c.key}`}>
          <Field
            testID={`edit-cat-${c.key}-name`}
            label={oc.categories.name}
            value={c.name}
            onChangeText={(name) => set(c.key, { name })}
            error={errors[`cat.${c.key}.name`]}
            maxLength={80}
          />
          <Row>
            <Cell>
              <Field
                testID={`edit-cat-${c.key}-limit`}
                label={oc.categories.limit[(c.base ?? first)?.feeUnit ?? 'pair']}
                value={c.limit}
                onChangeText={(limit) => set(c.key, { limit })}
                error={errors[`cat.${c.key}.limit`]}
                inputMode="numeric"
                keyboardType="number-pad"
              />
            </Cell>
            <Cell>
              <Field
                testID={`edit-cat-${c.key}-fee`}
                label={oc.categories.fee}
                value={c.fee}
                onChangeText={(fee) => set(c.key, { fee })}
                error={errors[`cat.${c.key}.fee`]}
                inputMode="numeric"
                keyboardType="number-pad"
              />
            </Cell>
          </Row>
          {(c.base ?? first)?.discipline === 'team' ? null : (
            <>
              <CategoryFormatFields c={c} sport={t.sport} onChange={(patch) => set(c.key, patch as Partial<CategoryRow>)} />
              <EligibilityFields c={c} errors={errors} onChange={(patch) => set(c.key, patch)} />
            </>
          )}
        </View>
      ))}
      {first && first.discipline !== 'team' ? (
        <Button
          testID="edit-cat-add"
          label={oc.categories.add}
          icon="plus"
          variant="secondary"
          fullWidth
          onPress={() =>
            setRows((list) => [
              ...list,
              {
                ...rowOf(first),
                id: null,
                key: `new-${list.length + 1}`,
                name: '',
                ceiling: '',
                minAge: '',
                maxAge: '',
                base: null,
              },
            ])
          }
        />
      ) : null}
      <Note testID="edit-cat-error" text={apiError} tone="live" />
      <Button
        testID="edit-cat-save"
        label={k.save}
        fullWidth
        loading={save.isPending}
        onPress={() => void submit()}
      />
    </View>
  );
}

/** Follow-up: the categories stay editable after publishing (limits, fees, who may enter, a new category). */
export function CategoriesSheet({
  t,
  visible,
  onClose,
  onDone,
}: {
  t: TournamentView;
  visible: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={oc.editCategories.title}
      testID="categories-sheet"
    >
      {visible ? <CategoriesForm t={t} onDone={onDone} /> : null}
    </Sheet>
  );
}
