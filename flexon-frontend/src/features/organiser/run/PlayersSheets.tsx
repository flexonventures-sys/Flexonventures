/** The Players tab's sheets: Add an entry at the desk, Edit entry, and the seed order. */
import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useApiInfiniteQuery, useApiMutation, useApiQuery, type OutputOf } from '@/api/hooks';
import { run } from '@/copy/organiser-run';
import { formatInr } from '@/lib/money';
import { Button, Checkbox, Chip, Field, Icon, PhoneInput, Seg, Sheet, Tag, Text, cx } from '@/ui';

import { Note, entryName, mobileOf, phoneText, reasonOf, useAll, useRatings, type CategoryView, type EntryView, type TournamentView } from './shared';

type Person = { name: string; digits: string };
const blank: Person = { name: '', digits: '' };
type Account = OutputOf<'players', 'listAll'>['items'][number];

/** One player of a desk entry: an existing account, found by name, mobile or email; already entered ones are shown but cannot be picked. */
function AccountPicker({ index, picked, taken, onPick, error }: { index: number; picked: Account | null; taken: Set<string>; onPick: (a: Account | null) => void; error?: string }) {
  const a = run.addEntry;
  const [query, setQuery] = useState('');
  const q = query.trim();
  const searchable = q.replace(/\D/g, '').length >= 4 || q.replace(/[^\p{L}]/gu, '').length >= 2;
  const found = useApiQuery('players', 'listAll', { query: q, limit: 8 }, { enabled: searchable && picked === null });
  if (picked) {
    return (
      <View className="mb-4 flex-row items-center gap-3 border border-line px-3 py-2" testID={`add-picked-${index}`}>
        <View className="min-w-0 flex-1">
          <Text variant="meta" tone="muted">
            {a.picked(index + 1)}
          </Text>
          <Text variant="body-strong" numberOfLines={1}>
            {picked.player.name}
          </Text>
          <Text variant="meta" tone="muted" numberOfLines={1} numeric>
            {[phoneText(picked.contact.mobile), picked.contact.email].filter(Boolean).join(', ')}
          </Text>
        </View>
        <Button label={a.change} size="sm" variant="outline" onPress={() => onPick(null)} testID={`add-change-${index}`} />
      </View>
    );
  }
  const items = found.data?.items ?? [];
  return (
    <View className="mb-4 gap-2">
      <Field label={a.find(index + 1)} value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" error={error} testID={`add-find-${index}`} />
      {!q ? null : !searchable ? (
        <Text variant="meta" tone="muted">
          {a.typeMore}
        </Text>
      ) : found.isPending ? null : items.length === 0 ? (
        <Text variant="meta" tone="muted" testID={`add-nomatch-${index}`}>
          {a.noMatch}
        </Text>
      ) : (
        <View role="list" className="border border-line-soft">
          {items.map((it) => {
            const isTaken = taken.has(it.player.id);
            const unverified = it.contact.mobileVerifiedAt === null && it.contact.emailVerifiedAt === null && !it.player.isMobileVerified;
            return (
              <Pressable
                key={it.player.id}
                role="button"
                disabled={isTaken}
                accessibilityState={{ disabled: isTaken }}
                accessibilityLabel={it.player.name}
                onPress={() => onPick(it)}
                className={cx('min-h-touch flex-row items-center gap-3 border-b border-line-soft px-3 py-2', isTaken && 'opacity-50')}
                testID={`add-option-${index}-${it.player.id}`}
              >
                <View className="min-w-0 flex-1">
                  <Text variant="body-strong" numberOfLines={1}>
                    {it.player.name}
                  </Text>
                  <Text variant="meta" tone="muted" numberOfLines={1} numeric>
                    {[phoneText(it.contact.mobile), it.contact.email].filter(Boolean).join(', ')}
                  </Text>
                </View>
                {isTaken ? <Tag label={a.entered} /> : unverified ? <Tag label={a.unverified} tone="line" /> : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

export function AddEntrySheet({ tournament, categoryId, onClose, onDone }: { tournament: TournamentView; categoryId: string | null; onClose: () => void; onDone: (message: string) => void }) {
  const [chosen, setChosen] = useState(categoryId ?? tournament.categories[0]?.id ?? '');
  const category = tournament.categories.find((c) => c.id === chosen);
  const isTeam = category?.discipline === 'team';
  const count = category?.discipline === 'singles' ? 1 : isTeam ? 0 : 2;
  const router = useRouter();
  const [people, setPeople] = useState<(Account | null)[]>([null, null]);
  const [teamName, setTeamName] = useState('');
  const [paid, setPaid] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // ORG-077 step 4: a desk entry the category's eligibility does not admit needs the organiser to confirm an exception.
  const [exception, setException] = useState<string | null>(null);
  const form = useApiQuery('tournaments', 'getForm', { tournamentId: tournament.id });
  const add = useApiMutation('entries', 'addAtDesk');
  const closesWhenFull = form.data?.controls.whenFull === 'close' && category?.places.isFull === true;

  // Players already entered in this category: shown in the search, never picked twice.
  const entered = useAll(useApiInfiniteQuery('entries', 'list', { tournamentId: tournament.id, categoryId: chosen, limit: 100 }, { enabled: !isTeam && chosen !== '' }));
  const set = (i: number, account: Account | null) => {
    setPeople((now) => now.map((p, j) => (j === i ? account : p)));
    setErrors(({ [`player${i}`]: _gone, ...rest }) => rest);
    setFormError(null);
    setException(null);
  };
  const takenFor = (i: number) => new Set([...entered.filter((e) => e.status !== 'withdrawn' && e.status !== 'rejected').flatMap((e) => e.players.map((p) => p.id)), ...people.filter((p, j) => j !== i && p !== null).map((p) => p?.player.id ?? '')]);
  const submit = (allowException = false) => {
    const next: Record<string, string> = {};
    const playerIds = people.slice(0, count).map((p, i) => {
      if (!p) next[`player${i}`] = run.addEntry.pickNeeded;
      return p?.player.id ?? '';
    });
    if (isTeam && teamName.trim().length < 2) next.team = run.addTeam.nameNeeded;
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0 || !category) return;
    if (closesWhenFull) return setFormError(run.addEntry.full);
    add.mutate(
      { tournamentId: tournament.id, categoryId: category.id, players: [], ...(isTeam ? {} : { playerIds }), teamName: isTeam ? teamName.trim() : null, isPaidAtDesk: paid, ...(allowException ? { allowException: true } : {}) },
      {
        onSuccess: (entry) => {
          onDone(run.addEntry.added(entryName(entry), entry.isPaidAtDesk));
          onClose();
        },
        onError: (error) => (error.code === 'not_eligible' ? setException(reasonOf(error)) : setFormError(reasonOf(error))),
      },
    );
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={run.addEntry.title}
      testID="add-entry-sheet"
      footer={
        exception ? (
          <Button label={run.addEntry.exception} variant="danger" fullWidth loading={add.isPending} onPress={() => submit(true)} testID="add-entry-exception" />
        ) : (
          <Button label={run.addEntry.submit} variant="primary" fullWidth loading={add.isPending} onPress={() => submit()} testID="add-entry-submit" />
        )
      }
    >
      <Text variant="body-sm" tone="muted" className="mb-4">
        {run.addEntry.intro}
      </Text>
      <Text variant="label" className="mb-2">
        {run.addEntry.category}
      </Text>
      <View role="radiogroup" accessibilityLabel={run.addEntry.category} className="mb-4 flex-row flex-wrap gap-2">
        {tournament.categories.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            selected={c.id === chosen}
            onPress={() => {
              setChosen(c.id);
              setPeople([null, null]);
              setFormError(null);
              setException(null);
            }}
            testID={`add-cat-${c.id}`}
          />
        ))}
      </View>
      {isTeam ? (
        <Field
          label={run.addEntry.team}
          value={teamName}
          onChangeText={(v) => {
            setTeamName(v);
            setErrors(({ team: _gone, ...rest }) => rest);
          }}
          error={errors.team}
          testID="add-team-name"
        />
      ) : null}
      {people.slice(0, count).map((p, i) => (
        <AccountPicker key={`${chosen}-${i}`} index={i} picked={p} taken={takenFor(i)} onPick={(acc) => set(i, acc)} error={errors[`player${i}`]} />
      ))}
      {isTeam ? null : <Button label={run.addEntry.addAccount} icon="plus" size="sm" variant="ghost" className="self-start" onPress={() => router.push('/organiser/players' as Href)} testID="add-new-account" />}
      <View className="mt-4 border border-line px-3 py-1">
        <Checkbox label={run.addEntry.paidDesk} detail={run.addEntry.paidDeskDetail} checked={paid} onChange={setPaid} testID="add-paid" />
      </View>
      {closesWhenFull ? (
        <Note tone="warn" className="mt-3">
          {run.addEntry.full}
        </Note>
      ) : null}
      {formError ? (
        <Text role="alert" variant="label" tone="live" className="mt-3" testID="add-entry-error">
          {formError}
        </Text>
      ) : null}
      {exception ? (
        <View role="alert" className="mt-3 gap-1 bg-sunken px-3 py-2.5" testID="add-entry-not-eligible">
          <Text variant="label-strong">{exception}</Text>
          <Text variant="body-sm" tone="muted">
            {run.addEntry.exceptionLead}
          </Text>
        </View>
      ) : null}
    </Sheet>
  );
}

type Status = 'confirmed' | 'waitlist' | 'withdrawn';
type InPlayReason = keyof typeof run.editEntry.reasons;

export function EditEntrySheet({ entry, category, drawConfirmed, onClose, onDone }: { entry: EntryView; category: CategoryView | null; drawConfirmed: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const hasPartner = category?.discipline === 'doubles' || category?.discipline === 'mixed';
  const [partner, setPartner] = useState<Person>(blank);
  const current: Status = entry.status === 'waitlist' ? 'waitlist' : 'confirmed';
  const [status, setStatus] = useState<Status | null>(null);
  const [refund, setRefund] = useState(entry.paidAt !== null);
  const [reason, setReason] = useState('');
  const [inPlayReason, setInPlayReason] = useState<InPlayReason | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const edit = useApiMutation('entries', 'edit');
  const name = entryName(entry);

  const send = (input: Parameters<typeof edit.mutate>[0], message: (e: EntryView) => string) =>
    edit.mutate(input, {
      onSuccess: (e) => {
        onDone(message(e));
        onClose();
      },
      onError: (error) => {
        if (error.field?.startsWith('partner')) setErrors({ partner: reasonOf(error) });
        else setFormError(reasonOf(error));
      },
    });

  const save = () => {
    setErrors({});
    setFormError(null);
    const wantsPartner = partner.name.trim() !== '' || partner.digits !== '';
    const next: Record<string, string> = {};
    if (wantsPartner && !partner.name.trim()) next.partnerName = run.addEntry.nameNeeded;
    const mobile = mobileOf(partner.digits);
    if (wantsPartner && !mobile) next.partnerMobile = run.addEntry.mobileNeeded;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (!wantsPartner && (status === null || status === current)) return setFormError(run.editEntry.nothing);
    send(
      {
        entryId: entry.id,
        ...(wantsPartner && mobile ? { partner: { name: partner.name.trim(), mobile } } : {}),
        ...(status && status !== current ? { status } : {}),
        ...(status === 'withdrawn' ? { refund } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      },
      (e) => run.editEntry.saved(entryName(e)),
    );
  };

  const withdrawInPlay = () => {
    if (!inPlayReason) return setFormError(run.editEntry.reasonNeeded);
    send({ entryId: entry.id, status: 'withdrawn', reason: run.editEntry.reasons[inPlayReason] }, (e) => run.editEntry.withdrawnDone(entryName(e)));
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={`${run.editEntry.title}: ${name}`}
      testID="edit-entry-sheet"
      footer={drawConfirmed ? null : <Button label={run.editEntry.save} variant="primary" fullWidth loading={edit.isPending} onPress={save} testID="edit-entry-save" />}
    >
      {drawConfirmed ? (
        <View testID="withdraw-in-play">
          <Note>{run.editEntry.inPlay}</Note>
          <Text variant="label" className="mb-2 mt-4">
            {run.editEntry.reason}
          </Text>
          <View role="radiogroup" accessibilityLabel={run.editEntry.reason} className="mb-4 flex-row flex-wrap gap-2">
            {(Object.keys(run.editEntry.reasons) as InPlayReason[]).map((key) => (
              <Chip
                key={key}
                label={run.editEntry.reasons[key]}
                selected={inPlayReason === key}
                onPress={() => {
                  setInPlayReason(key);
                  setFormError(null);
                }}
                testID={`withdraw-reason-${key}`}
              />
            ))}
          </View>
          <Button label={run.editEntry.withdrawInPlay} variant="danger" fullWidth loading={edit.isPending} onPress={withdrawInPlay} testID="withdraw-in-play-submit" />
        </View>
      ) : (
        <>
          {hasPartner ? (
            <View className="gap-3">
              <Text variant="body-strong" heading={3}>
                {run.editEntry.partner}
              </Text>
              <Field
                label={run.editEntry.partnerName}
                value={partner.name}
                onChangeText={(n) => {
                  setPartner((p) => ({ ...p, name: n }));
                  setErrors(({ partnerName: _a, partner: _b, ...rest }) => rest);
                  setFormError(null);
                }}
                error={errors.partnerName ?? errors.partner}
                testID="edit-partner-name"
              />
              <PhoneInput
                label={run.editEntry.partnerMobile}
                value={partner.digits}
                onChangeDigits={(d) => {
                  setPartner((p) => ({ ...p, digits: d }));
                  setErrors(({ partnerMobile: _a, partner: _b, ...rest }) => rest);
                  setFormError(null);
                }}
                error={errors.partnerMobile}
                testID="edit-partner-mobile"
              />
            </View>
          ) : null}
          <Text variant="body-strong" heading={3} className="mb-2 mt-5">
            {run.editEntry.status}
          </Text>
          <Seg<Status>
            testID="edit-status"
            accessibilityLabel={run.editEntry.status}
            value={status ?? current}
            onChange={(s) => {
              setStatus(s);
              setFormError(null);
            }}
            options={[
              { value: 'confirmed', label: run.editEntry.confirmed },
              { value: 'waitlist', label: run.editEntry.waitlist },
              { value: 'withdrawn', label: run.editEntry.withdrawn },
            ]}
          />
          {status === 'withdrawn' && entry.paidAt ? (
            <View className="mt-3 border border-line px-3 py-1">
              <Checkbox label={run.editEntry.refund} detail={run.editEntry.refundDetail(formatInr(entry.feePaise, { wholeRupees: true }))} checked={refund} onChange={setRefund} testID="edit-refund" />
            </View>
          ) : null}
          <View className="mt-3">
            <Field
              label={run.editEntry.reason}
              value={reason}
              onChangeText={(v) => {
                setReason(v);
                setFormError(null);
              }}
              testID="edit-reason"
            />
          </View>
        </>
      )}
      {formError ? (
        <Text role="alert" variant="label" tone="live" className="mt-3" testID="edit-entry-error">
          {formError}
        </Text>
      ) : null}
    </Sheet>
  );
}

export function SeedingSheet({ category, entries, locked, onClose, onDone }: { category: CategoryView; entries: EntryView[]; locked: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const ratings = useRatings();
  const pairRating = useMemo(
    () => (e: EntryView) => {
      // D-28: a pair with a player not rated yet has no pair rating, so it is unseeded.
      const known = e.players.map((p) => ratings.get(p.id)).filter((r): r is number => r !== undefined);
      return known.length > 0 && known.length === e.players.length ? Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 100) / 100 : null;
    },
    [ratings],
  );
  const initial = useMemo(() => [...entries].sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999) || a.createdAt.localeCompare(b.createdAt)).map((e) => e.id), [entries]);
  const [order, setOrder] = useState<string[] | null>(null);
  const ids = order ?? initial;
  const byId = new Map(entries.map((e) => [e.id as string, e]));
  const save = useApiMutation('draw', 'setSeeds');
  const [error, setError] = useState<string | null>(null);

  const move = (i: number, by: number) => {
    const next = [...ids];
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j] as string, next[i] as string];
    setOrder(next);
  };
  // Rated pairs by rating; unseeded pairs (not rated yet) after them, in the organiser's order as it stands.
  const byRating = () => {
    const rated = ids.filter((id) => byId.has(id) && pairRating(byId.get(id) as EntryView) !== null);
    rated.sort((a, b) => (pairRating(byId.get(b) as EntryView) ?? 0) - (pairRating(byId.get(a) as EntryView) ?? 0));
    setOrder([...rated, ...ids.filter((id) => !rated.includes(id))]);
  };
  const submit = () =>
    save.mutate(
      { categoryId: category.id, entryIds: ids },
      {
        onSuccess: () => {
          onDone(run.seeding.saved);
          onClose();
        },
        onError: (e) => setError(reasonOf(e)),
      },
    );

  return (
    <Sheet
      visible
      onClose={onClose}
      title={`${run.seeding.title}: ${category.name}`}
      testID="seeding-sheet"
      footer={locked ? null : <Button label={run.seeding.save} variant="primary" fullWidth loading={save.isPending} onPress={submit} testID="seeding-save" />}
    >
      {locked ? <Note tone="warn">{run.seeding.locked}</Note> : <Text variant="body-sm" tone="muted">{run.seeding.intro}</Text>}
      {locked ? null : (
        <View className="mt-3 flex-row">
          <Button label={run.seeding.byRating} variant="outline" size="sm" onPress={byRating} testID="seed-by-rating" />
        </View>
      )}
      <View role="list" className="mt-3" testID="seed-list">
        {ids.map((id, i) => {
          const e = byId.get(id);
          if (!e) return null;
          const nm = entryName(e);
          return (
            <View key={id} role="listitem" testID={`seed-row-${i + 1}`} className="min-h-[56px] flex-row items-center gap-3 border-b border-line-soft">
              <Text variant="display-sm" className="w-8 text-center">
                {String(i + 1)}
              </Text>
              <View className="min-w-0 flex-1">
                <Text variant="body-strong" numberOfLines={1} testID={`seed-name-${i + 1}`}>
                  {nm}
                </Text>
                <Text variant="meta" tone="muted" numeric testID={`seed-rating-${i + 1}`}>
                  {run.seeding.pairRating(pairRating(e))}
                </Text>
              </View>
              {locked ? null : (
                <View className="flex-row">
                  <Pressable role="button" accessibilityLabel={run.seeding.up(nm)} disabled={i === 0} onPress={() => move(i, -1)} testID={`seed-up-${i + 1}`} className="h-11 w-11 items-center justify-center rounded-full">
                    <View style={{ transform: [{ rotate: '180deg' }] }}>
                      <Icon name="down" size={20} tone={i === 0 ? 'line' : 'text'} />
                    </View>
                  </Pressable>
                  <Pressable role="button" accessibilityLabel={run.seeding.down(nm)} disabled={i === ids.length - 1} onPress={() => move(i, 1)} testID={`seed-down-${i + 1}`} className="h-11 w-11 items-center justify-center rounded-full">
                    <Icon name="down" size={20} tone={i === ids.length - 1 ? 'line' : 'text'} />
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </View>
      {error ? (
        <Text role="alert" variant="label" tone="live" className="mt-3">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}
