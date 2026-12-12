/**
 * The organiser's players directory (ORG-064): find any player by name, mobile or area; see their entries,
 * payments with receipts and the teams they own; edit their details and change their login mobile with a
 * reason (both logged). Two panes from lg; a sheet on smaller screens.
 */
import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { useApiInfiniteQuery, useApiMutation, useApiQuery, type ApiFailure, type OutputOf } from '@/api/hooks';
import { isRated } from '@/contract';
import { run } from '@/copy/organiser-run';
import { formatDate } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { breakpoints } from '@/theme';
import { Avatar, Button, DateField, Empty, Field, PhoneInput, PressScale, Seg, Sheet, Switch, Tag, Text, cx } from '@/ui';

import { useFormErrors } from '../errors';

import { Failed, Loading, entryName, phoneText, useAll, useNotice, type EntryView } from './shared';

type Profile = OutputOf<'players', 'listAll'>['items'][number];

function Payment({ entry }: { entry: EntryView }) {
  const payment = useApiQuery('payments', 'get', { paymentId: entry.paymentId ?? '' }, { enabled: entry.paymentId !== null });
  if (!payment.data) return null;
  return (
    <View testID={`dir-payment-${payment.data.id}`} className="min-h-touch flex-row items-center gap-3 border-b border-line-soft py-2">
      <View className="min-w-0 flex-1">
        <Text variant="body-strong" numeric>
          {formatInr(payment.data.amountPaise, { wholeRupees: true })}
        </Text>
        <Text variant="meta" tone="muted" numberOfLines={1}>
          {`${entry.tournamentName}, ${formatDate(payment.data.paidAt)}, ${run.directory.receipt(payment.data.receiptNumber)}`}
        </Text>
      </View>
      <Tag label={payment.data.method === 'desk' ? run.players.paidDesk : payment.data.status} tone="line" />
    </View>
  );
}

/** ORG-064 step 3: the player's details; only what changed is sent, and the API logs old and new values. */
function EditSheet({ profile, onClose, onDone }: { profile: Profile; onClose: () => void; onDone: (m: string) => void }) {
  const p = profile.player;
  const c = profile.contact;
  const d = run.directory;
  const update = useApiMutation('players', 'update');
  const [name, setName] = useState(p.name);
  const [area, setArea] = useState(p.area);
  const [gender, setGender] = useState(p.gender);
  const [email, setEmail] = useState(c.email ?? '');
  const [dob, setDob] = useState(c.dateOfBirth ?? '');
  const [listed, setListed] = useState(c.isHidden !== true);
  const [errors, setErrors, clearError] = useFormErrors<'name' | 'email' | 'form'>();
  const save = async () => {
    const next = { name: name.trim() ? undefined : d.nameError, email: email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim()) ? d.emailError : undefined };
    if (next.name || next.email) return setErrors(next);
    const patch = {
      ...(name.trim() !== p.name ? { name: name.trim() } : {}),
      ...(area.trim() !== p.area ? { area: area.trim() } : {}),
      ...(gender !== p.gender ? { gender } : {}),
      ...(email.trim() !== (c.email ?? '') ? { email: email.trim() || null } : {}),
      ...(dob !== (c.dateOfBirth ?? '') ? { dateOfBirth: dob || null } : {}),
      ...(listed !== (c.isHidden !== true) ? { isHidden: !listed } : {}),
    };
    if (Object.keys(patch).length === 0) return onDone(d.unchanged);
    try {
      await update.mutateAsync({ playerId: p.id, patch });
      onDone(d.saved(name.trim()));
    } catch (e) {
      const f = e as ApiFailure;
      setErrors(f.field === 'patch.email' || f.field === 'email' ? { email: f.message } : { form: f.message });
    }
  };
  return (
    <Sheet visible onClose={onClose} title={d.editTitle(p.name)} testID="dir-edit-sheet" footer={<Button label={d.save} fullWidth loading={update.isPending} onPress={() => void save()} testID="dir-edit-save" />}>
      <View className="gap-4">
        <Field
          label={d.name}
          value={name}
          onChangeText={(v) => {
            setName(v);
            clearError('name', 'form');
          }}
          error={errors.name}
          maxLength={80}
          testID="dir-edit-name"
        />
        <Field label={d.areaLabel} value={area} onChangeText={setArea} maxLength={60} testID="dir-edit-area" />
        <View className="gap-1.5">
          <Text variant="label-strong" className="text-[13px]">
            {d.gender}
          </Text>
          <Seg<'M' | 'F'> options={[{ value: 'M', label: d.genders.M }, { value: 'F', label: d.genders.F }]} value={gender} onChange={setGender} accessibilityLabel={d.gender} testID="dir-edit-gender" />
        </View>
        <Field
          label={d.email}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            clearError('email', 'form');
          }}
          error={errors.email}
          inputMode="email"
          keyboardType="email-address"
          autoCapitalize="none"
          maxLength={254}
          testID="dir-edit-email"
        />
        <DateField label={d.dob} value={dob} onChange={setDob} testID="dir-edit-dob" />
        <Switch label={d.listed} detail={d.listedDetail} value={listed} onChange={setListed} testID="dir-edit-listed" />
        {errors.form ? (
          <Text variant="label" tone="live" role="alert" testID="dir-edit-error">
            {errors.form}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

/** ORG-064: a player account made by hand; unverified until the player logs in with its mobile or email. */
function AddSheet({ onClose, onDone }: { onClose: () => void; onDone: (m: string, profile: Profile) => void }) {
  const d = run.directory;
  const create = useApiMutation('players', 'create');
  const [name, setName] = useState('');
  const [digits, setDigits] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<'M' | 'F'>('M');
  const [dob, setDob] = useState('');
  const [club, setClub] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'name' | 'mobile' | 'email' | 'form'>();
  const save = async () => {
    const mail = email.trim();
    const next = {
      name: name.trim() ? undefined : d.nameError,
      mobile: digits && !/^[6-9]\d{9}$/.test(digits) ? d.mobileError : !digits && !mail ? d.needOne : undefined,
      email: mail && !/^\S+@\S+\.\S+$/.test(mail) ? d.emailError : undefined,
    };
    if (next.name || next.mobile || next.email) return setErrors(next);
    try {
      const made = await create.mutateAsync({ name: name.trim(), mobile: digits ? `+91${digits}` : null, email: mail || null, gender, ...(dob ? { dateOfBirth: dob } : {}), ...(club.trim() ? { club: club.trim() } : {}) });
      onDone(d.added(made.player.name), made);
    } catch (e) {
      const f = e as ApiFailure;
      setErrors(f.code === 'conflict' && f.field === 'email' ? { email: d.emailTaken } : f.code === 'conflict' ? { mobile: d.mobileTaken } : { form: f.message });
    }
  };
  return (
    <Sheet visible onClose={onClose} title={d.addTitle} testID="dir-add-sheet" footer={<Button label={d.addSave} fullWidth loading={create.isPending} onPress={() => void save()} testID="dir-add-save" />}>
      <View className="gap-4">
        <Text variant="body-sm" tone="muted">
          {d.addLead}
        </Text>
        <Field
          label={d.name}
          value={name}
          onChangeText={(v) => {
            setName(v);
            clearError('name', 'form');
          }}
          error={errors.name}
          maxLength={80}
          autoComplete="name"
          testID="dir-add-name"
        />
        <PhoneInput
          label={d.mobileOptional}
          value={digits}
          onChangeDigits={(v) => {
            setDigits(v);
            clearError('mobile', 'form');
          }}
          error={errors.mobile}
          testID="dir-add-mobile"
        />
        <Field
          label={d.email}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            clearError('email', 'mobile', 'form');
          }}
          error={errors.email}
          inputMode="email"
          keyboardType="email-address"
          autoCapitalize="none"
          maxLength={254}
          testID="dir-add-email"
        />
        <View className="gap-1.5">
          <Text variant="label-strong" className="text-[13px]">
            {d.gender}
          </Text>
          <Seg<'M' | 'F'> options={[{ value: 'M', label: d.genders.M }, { value: 'F', label: d.genders.F }]} value={gender} onChange={setGender} accessibilityLabel={d.gender} testID="dir-add-gender" />
        </View>
        <DateField label={d.dob} value={dob} onChange={setDob} testID="dir-add-dob" />
        <Field label={d.club} value={club} onChangeText={setClub} maxLength={80} testID="dir-add-club" />
        {errors.form ? (
          <Text variant="label" tone="live" role="alert" testID="dir-add-error">
            {errors.form}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

/** ORG-064 step 4: a new login mobile with a reason; the old number stops logging in. */
function MobileSheet({ profile, onClose, onDone }: { profile: Profile; onClose: () => void; onDone: (m: string) => void }) {
  const d = run.directory;
  const change = useApiMutation('players', 'changeMobile');
  const [digits, setDigits] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'mobile' | 'reason' | 'form'>();
  const save = async () => {
    const next = { mobile: /^[6-9]\d{9}$/.test(digits) ? undefined : d.mobileError, reason: reason.trim().length < 3 ? d.reasonError : undefined };
    if (next.mobile || next.reason) return setErrors(next);
    try {
      await change.mutateAsync({ playerId: profile.player.id, mobile: `+91${digits}`, reason: reason.trim() });
      onDone(d.mobileChanged(profile.player.name));
    } catch (e) {
      const f = e as ApiFailure;
      setErrors(f.code === 'conflict' ? { mobile: d.mobileTaken } : { form: f.message });
    }
  };
  return (
    <Sheet visible onClose={onClose} title={d.mobileTitle} variant="dialog" testID="dir-mobile-sheet" footer={<Button label={d.mobileSave} variant="danger" fullWidth loading={change.isPending} onPress={() => void save()} testID="dir-mobile-save" />}>
      <View className="gap-4">
        <Text variant="body">{d.mobileLead(phoneText(profile.contact.mobile) ?? d.noMobile)}</Text>
        <PhoneInput
          label={d.newMobile}
          value={digits}
          onChangeDigits={(v) => {
            setDigits(v);
            clearError('mobile', 'form');
          }}
          error={errors.mobile}
          testID="dir-mobile-number"
        />
        <Field
          label={d.reason}
          value={reason}
          onChangeText={(v) => {
            setReason(v);
            clearError('reason', 'form');
          }}
          error={errors.reason}
          maxLength={200}
          testID="dir-mobile-reason"
        />
        {errors.form ? (
          <Text variant="label" tone="live" role="alert">
            {errors.form}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

function Detail({ profile, onNotice }: { profile: Profile; onNotice: (m: string) => void }) {
  const router = useRouter();
  const p = profile.player;
  const playerId = p.id;
  const entries = useAll(useApiInfiniteQuery('entries', 'list', { playerId, limit: 100 }));
  const teams = useApiQuery('teams', 'listOwnedBy', { playerId });
  const [sheet, setSheet] = useState<'edit' | 'mobile' | null>(null);
  const done = (m: string) => {
    setSheet(null);
    onNotice(m);
  };
  return (
    <View testID="dir-detail">
      <View className="flex-row items-center gap-3">
        <Avatar name={p.name} size="lg" />
        <View className="min-w-0 flex-1">
          <Text variant="card" heading={2} testID="dir-name">
            {p.name}
          </Text>
          <Text variant="body-sm" tone="muted" numeric testID="dir-area">{`${run.directory.area(p.area)}, ${run.players.rating(p.rating)}`}</Text>
          <Text variant="body-sm" numeric testID="dir-mobile">
            {phoneText(profile.contact.mobile) ?? run.directory.noMobile}
          </Text>
          {profile.contact.email ? (
            <Text variant="body-sm" numberOfLines={1} testID="dir-email">
              {profile.contact.email}
            </Text>
          ) : null}
          <View className="mt-1 flex-row">
            <Tag label={isVerified(profile) ? run.directory.verified : run.directory.unverified} tone={isVerified(profile) ? 'ok' : 'line'} testID="dir-verified" />
          </View>
        </View>
      </View>
      <View className="mt-3 flex-row flex-wrap gap-2">
        <Button label={run.directory.edit} size="sm" onPress={() => setSheet('edit')} testID="dir-edit" />
        <Button label={run.directory.changeMobile} size="sm" variant="outline" onPress={() => setSheet('mobile')} testID="dir-change-mobile" />
        <Button label={run.directory.profile} size="sm" variant="outline" onPress={() => router.push(`/play/p/${p.id}` as Href)} testID="dir-profile" />
      </View>
      {sheet === 'edit' ? <EditSheet profile={profile} onClose={() => setSheet(null)} onDone={done} /> : null}
      {sheet === 'mobile' ? <MobileSheet profile={profile} onClose={() => setSheet(null)} onDone={done} /> : null}

      <Text variant="card" heading={3} className="mb-1 mt-6">
        {run.directory.entries}
      </Text>
      {entries.length === 0 ? (
        <Text variant="body-sm" tone="muted">
          {run.directory.noEntries}
        </Text>
      ) : (
        <View role="list" testID="dir-entries">
          {entries.map((e) => (
            <View key={e.id} role="listitem" className="min-h-touch flex-row items-center gap-3 border-b border-line-soft py-2">
              <View className="min-w-0 flex-1">
                <Text variant="body-strong" numberOfLines={1}>
                  {e.tournamentName}
                </Text>
                <Text variant="meta" tone="muted" numberOfLines={1}>{`${e.categoryName}, ${entryName(e)}`}</Text>
              </View>
              <Tag label={run.players.status[e.status]} tone={e.status === 'confirmed' ? 'ok' : 'line'} />
            </View>
          ))}
        </View>
      )}

      <Text variant="card" heading={3} className="mb-1 mt-6">
        {run.directory.payments}
      </Text>
      {entries.some((e) => e.paymentId) ? (
        <View testID="dir-payments">
          {entries.filter((e) => e.paymentId).map((e) => (
            <Payment key={e.id} entry={e} />
          ))}
        </View>
      ) : (
        <Text variant="body-sm" tone="muted">
          {run.directory.noPayments}
        </Text>
      )}

      <Text variant="card" heading={3} className="mb-1 mt-6">
        {run.directory.teams}
      </Text>
      <View testID="dir-teams">
        {(teams.data ?? []).length === 0 ? (
          <Text variant="body-sm" tone="muted">
            {run.directory.noTeams}
          </Text>
        ) : (
          (teams.data ?? []).map((t) => (
            <View key={t.id} className="min-h-touch justify-center border-b border-line-soft py-2" testID={`dir-team-${t.id}`}>
              <Text variant="body-strong">{t.name}</Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

/** Verified once the player has logged in with the account's mobile or email. */
const isVerified = (profile: Profile) => profile.contact.mobileVerifiedAt !== null || profile.contact.emailVerifiedAt !== null || profile.player.isMobileVerified;

function PlayerRow({ profile, selected, onPress }: { profile: Profile; selected: boolean; onPress: () => void }) {
  const player = profile.player;
  const mobile = phoneText(profile.contact.mobile);
  return (
    <PressScale role="button" aria-pressed={selected} accessibilityLabel={`${player.name}, ${run.directory.area(player.area)}`} onPress={onPress} scaleTo={0.98} testID={`dir-player-${player.id}`} className={cx('min-h-[60px] flex-row items-center gap-3 border-b border-line-soft px-2 py-2', selected && 'bg-surface')}>
      <Avatar name={player.name} size="sm" />
      <View className="min-w-0 flex-1">
        <Text variant="body-strong" numberOfLines={1}>
          {player.name}
        </Text>
        <Text variant="meta" tone="muted" numberOfLines={1} numeric>
          {[mobile, run.directory.area(player.area)].filter(Boolean).join(', ')}
        </Text>
      </View>
      {profile.contact.isHidden === true ? <Tag label={run.directory.hiddenTag} testID={`dir-hidden-${player.id}`} /> : null}
      {isVerified(profile) ? null : <Tag label={run.directory.unverified} tone="line" testID={`dir-unverified-${player.id}`} />}
      {isRated(player) ? (
        <Text variant="display-sm" numeric>
          {run.directory.rating(player.rating)}
        </Text>
      ) : (
        <Text variant="meta" tone="muted" testID={`dir-unrated-${player.id}`}>
          {run.directory.unrated}
        </Text>
      )}
    </PressScale>
  );
}

export function PlayersDirectory() {
  const { width } = useWindowDimensions();
  const wide = width >= breakpoints.lg;
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const list = useApiInfiniteQuery('players', 'listAll', { query: query.trim() || undefined, limit: 50 });
  const players = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const [kept, setKept] = useState<Profile | null>(null);
  // The chosen player from the latest list read (an edit refetches it), else as last seen.
  const profile = players.find((p) => p.player.id === chosen) ?? (kept?.player.id === chosen ? kept : null);
  const notice = useNotice();
  const [adding, setAdding] = useState(false);
  const choose = (p: Profile) => {
    setKept(p);
    setChosen(p.player.id);
  };

  const left = (
    <View className="lg:w-[400px]">
      <Text variant="title" heading={1} className="mt-6">
        {run.directory.title}
      </Text>
      <Text variant="body" tone="muted" className="mb-4 mt-1">
        {run.directory.sub}
      </Text>
      <Button label={run.directory.add} icon="plus" variant="primary" className="mb-4 self-start" onPress={() => setAdding(true)} testID="dir-add" />
      <Field label={run.directory.search} value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" testID="dir-search" />
      <View role="list" className="mt-3" testID="dir-list">
        {list.isPending ? (
          <Loading />
        ) : list.isError ? (
          <Failed error={list.error} onRetry={() => void list.refetch()} />
        ) : players.length === 0 ? (
          <Empty icon="search" message={run.directory.empty} />
        ) : (
          players.map((p) => (
            <View key={p.player.id} role="listitem">
              <PlayerRow profile={p} selected={p.player.id === chosen} onPress={() => choose(p)} />
            </View>
          ))
        )}
      </View>
      {list.hasNextPage ? <Button label={run.directory.more} variant="ghost" onPress={() => void list.fetchNextPage()} loading={list.isFetchingNextPage} /> : null}
    </View>
  );

  return (
    <View testID="players-directory" className="flex-1 bg-bg">
      {wide ? (
        <View className="flex-1 flex-row gap-8 px-8">
          <ScrollView className="flex-none" contentContainerClassName="pb-10">
            {left}
          </ScrollView>
          <ScrollView className="flex-1 border-l border-line" contentContainerClassName="px-8 pb-10 pt-8">
            {profile ? <Detail key={profile.player.id} profile={profile} onNotice={(m) => notice.show(m)} /> : <Empty icon="user" message={run.directory.choose} />}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerClassName="px-4 pb-10 md:px-6">
          {left}
          <Sheet visible={chosen !== null} onClose={() => setChosen(null)} title={run.directory.title} testID="dir-sheet">
            {profile ? <Detail key={profile.player.id} profile={profile} onNotice={(m) => notice.show(m)} /> : null}
          </Sheet>
        </ScrollView>
      )}
      {adding ? (
        <AddSheet
          onClose={() => setAdding(false)}
          onDone={(m, made) => {
            setAdding(false);
            choose(made);
            notice.show(m);
          }}
        />
      ) : null}
      {notice.notice}
    </View>
  );
}
