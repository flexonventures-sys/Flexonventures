/**
 * The entry flow (PLAY-026 to PLAY-034): Category, Your details, Verify mobile, Partner (or Team for a
 * league), Pay; then the ticket. A full category offers the waitlist. `?partner=<token>` is the partner's
 * confirmation link. Everything is written through the API: the entry is made at Pay, the code logs in.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, useSession, type ApiFailure } from '@/api/hooks';
import { categoryCopy, eligibilityLine, sessionLine } from '@/copy/category';
import { formatCopy } from '@/copy/formats';
import { entryCopy } from '@/copy/play-match';
import { play } from '@/copy/play';
import type { CategoryView, CodeRequest, EntryView, Order, Payment, RegistrationForm, TournamentView } from '@/contract';
import { formatDate, formatDateRange, formatPhone } from '@/lib/format';
import { PrivacyNotice } from '@/features/privacy/PrivacyNotice';
import { formatInr } from '@/lib/money';
import { Button, Checkbox, Empty, Field, Icon, PhoneInput, PressScale, ProgressBar, Screen, Select, Steps, Tag, Text, cx, useHydrated } from '@/ui';

import { CodeStep } from '../account/CodeStep';

import { Checkout } from './Checkout';
import { MOBILE, detailErrors, emergencyOf, emergencyText, prefill, shownFields, type Details } from './fields';
import { PhotoField, type PickedPhoto } from './PhotoField';
import { PartnerConfirm } from './PartnerConfirm';
import { Ticket } from './Ticket';

export function EnterScreen() {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ id?: string; partner?: string; category?: string; key?: string }>();
  // Static export: read the id only after hydration (CLAUDE.md rule 11).
  const id = hydrated && typeof params.id === 'string' ? params.id : null;
  const partner = hydrated && typeof params.partner === 'string' ? params.partner : null;
  // `?category=<id>`: a registration's own link (a league's captain or player registration) opens on that category.
  const only = hydrated && typeof params.category === 'string' ? params.category : null;
  // `&key=<key>`: the captain link the organiser shared, the only way into a league's team registration.
  const inviteKey = hydrated && typeof params.key === 'string' ? params.key : undefined;
  if (!id) return <Loading />;
  if (partner) return <PartnerConfirm tournamentId={id} token={partner} />;
  return <EntryFlow key={`${id}:${only ?? ''}:${inviteKey ?? ''}`} tournamentId={id} only={only} inviteKey={inviteKey} />;
}

function Loading() {
  return (
    <Screen className="pt-8">
      <Text role="status" tone="muted">
        {entryCopy.loading}
      </Text>
    </Screen>
  );
}

function EntryFlow({ tournamentId, only, inviteKey }: { tournamentId: string; only: string | null; inviteKey?: string }) {
  const router = useRouter();
  const tournament = useApiQuery('tournaments', 'get', inviteKey ? { tournamentId, inviteKey } : { tournamentId });
  const form = useApiQuery('tournaments', 'getForm', { tournamentId });
  // Verifying the mobile starts a session, which reads everything again: keep the flow (and its draft) on
  // screen with what was read before, rather than unmounting it while the reads are pending.
  const [kept, setKept] = useState<{ t: TournamentView; f: RegistrationForm } | null>(null);
  if (tournament.data && form.data && (kept?.t !== tournament.data || kept.f !== form.data)) setKept({ t: tournament.data, f: form.data });
  const t = tournament.data ?? kept?.t;
  const f = form.data ?? kept?.f;

  if (!t || !f) {
    if (tournament.isPending || form.isPending) return <Loading />;
    const notFound = tournament.error?.code === 'not_found';
    return (
      <Screen className="pt-8" testID={notFound ? 'enter-not-found' : 'enter-error'}>
        <Empty icon={notFound ? 'search' : 'warn'} message={notFound ? entryCopy.notFound : entryCopy.error} actionLabel={notFound ? undefined : entryCopy.retry} onAction={notFound ? undefined : () => void tournament.refetch()} />
      </Screen>
    );
  }
  if (t.entryPhase !== 'open') {
    return (
      <Screen className="pb-16 pt-8" testID="enter-closed">
        <Text variant="title" heading={1}>
          {t.name}
        </Text>
        <View className="mt-6">
          <Empty icon="lock" message={t.entryPhase === 'not_open' ? entryCopy.notOpen(formatDate(t.entriesOpenAt)) : entryCopy.closed} actionLabel={entryCopy.toTournament} onAction={() => router.push(`/play/t/${t.id}`)} />
        </View>
      </Screen>
    );
  }
  // A league's team registration without its current captain link, or nothing left to enter without it.
  const asked = t.categories.find((c) => c.id === only);
  const noWayIn = t.categories.every((c) => !c.isOffered);
  if ((asked?.isInviteOnly && !asked.isOffered) || noWayIn) {
    return (
      <Screen className="pb-16 pt-8" testID="enter-invite-only">
        <Text variant="title" heading={1}>
          {t.name}
        </Text>
        <View className="mt-6">
          <Empty icon="lock" message={asked?.isInviteOnly ? entryCopy.inviteOnly : t.categories.some((c) => c.isInviteOnly) ? entryCopy.byInvitation : entryCopy.closed} actionLabel={entryCopy.toTournament} onAction={() => router.push(`/play/t/${t.id}`)} />
        </View>
      </Screen>
    );
  }
  return <Flow tournament={t} form={f} only={only} inviteKey={inviteKey} />;
}

type Draft = Details & { categoryId: string | null; partnerName: string; partnerMobile: string; wantsPartner: boolean; teamName: string; accepted: boolean };
type Done = { entry: EntryView; payment: Payment | null };

function Flow({ tournament: t, form, only, inviteKey }: { tournament: TournamentView; form: RegistrationForm; only: string | null; inviteKey?: string }) {
  const router = useRouter();
  const { session } = useSession();
  const isPlayer = session?.role === 'player';
  const me = useApiQuery('players', 'getMe', undefined, { enabled: isPlayer });
  const mine = useApiQuery('entries', 'list', { tournamentId: t.id, limit: 100 }, { enabled: isPlayer });
  const create = useApiMutation('entries', 'create');
  const createOrder = useApiMutation('payments', 'createOrder');
  const upload = useApiMutation('media', 'upload');
  // PLAY-043: the photo is resized on the device in step 2 and uploaded once the mobile is verified (an
  // entry photo belongs to the logged-in player), just before the entry is made.
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);

  const offered = t.categories.filter((c) => c.isOffered && !c.isInvitational && !c.reEntryOf);
  const linked = offered.find((c) => c.id === only) ?? null;
  const categories = linked ? [linked] : offered;
  // A league with its own player registration: the captain's team entry does not cover them as a player.
  const playerCategory = t.type === 'league' ? (offered.find((c) => c.discipline !== 'team') ?? null) : null;
  const fields = shownFields(form);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>({ categoryId: linked?.id ?? null, name: '', mobile: '', answers: {}, partnerName: '', partnerMobile: '', wantsPartner: false, teamName: '', accepted: false });
  const [prefilled, setPrefilled] = useState(false);
  if (me.data && !prefilled) {
    setPrefilled(true);
    const p = prefill(me.data);
    setDraft((d) => ({ ...d, name: d.name || p.name, mobile: d.mobile || p.mobile, answers: { ...p.answers, ...d.answers } }));
  }
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [entry, setEntry] = useState<EntryView | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const category = categories.find((c) => c.id === draft.categoryId) ?? null;
  const isTeam = category?.discipline === 'team';
  // Before a category is chosen, a tournament with only singles categories already shows its four steps (PLAY-044).
  const isPair = category ? category.discipline !== 'singles' && !isTeam : categories.some((c) => c.discipline !== 'singles' && c.discipline !== 'team');
  const stepTitles = [entryCopy.steps[0], entryCopy.steps[1], entryCopy.steps[2], ...(isTeam ? [entryCopy.teamStep] : isPair ? [entryCopy.steps[3]] : []), entryCopy.steps[4]];
  const payIndex = stepTitles.length - 1;
  const active = new Set((mine.data?.items ?? []).filter((e) => !['withdrawn', 'rejected'].includes(e.status)).map((e) => e.categoryId as string));
  const verifiedMobile = isPlayer && me.data?.contact.mobile ? me.data.contact.mobile : null;
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const go = (n: number) => {
    setErrors({});
    setStep(n);
  };

  if (done) return <Ticket tournament={t} entry={done.entry} payment={done.payment} playerCategory={playerCategory} />;

  const next = () => {
    if (step === 0) {
      if (!category) return setErrors({ category: entryCopy.chooseCategory });
      if (category.discipline !== 'team' && active.has(category.id)) return setErrors({ category: entryCopy.duplicate });
      if (category.offer === 'full' || category.offer === 'closed') return setErrors({ category: entryCopy.categoryFull });
      if (category.ineligibleReason) return setErrors({ category: entryCopy.ineligible(category.ineligibleReason, { ratingCeiling: category.ratingCeiling, ...category.ageGroup }) });
      return go(1);
    }
    if (step === 1) {
      const found = detailErrors(draft, fields);
      if (Object.keys(found).length > 0) return setErrors(found);
      return go(2);
    }
    if (step === 3 && payIndex === 4) {
      if (isTeam) {
        if (draft.teamName.trim().length < 2) return setErrors({ teamName: entryCopy.teamNameNeeded });
        return go(4);
      }
      if (!draft.wantsPartner) {
        const found: Record<string, string> = {};
        if (!draft.partnerName.trim()) found.partnerName = entryCopy.partnerNameNeeded;
        if (!MOBILE.test(draft.partnerMobile)) found.partnerMobile = entryCopy.partnerMobileNeeded;
        else if (draft.partnerMobile === draft.mobile) found.partnerMobile = entryCopy.partnerOwnMobile;
        if (Object.keys(found).length > 0) return setErrors(found);
      }
      return go(4);
    }
    return go(step + 1);
  };

  /** Makes the entry (once), then opens the checkout, or finishes when nothing is paid now. */
  const submit = async () => {
    if (!draft.accepted) return setErrors({ accept: entryCopy.acceptNeeded });
    setErrors({});
    try {
      if (entry) {
        setOrder(await createOrder.mutateAsync({ entryId: entry.id }));
        return;
      }
      const answers = Object.fromEntries(Object.entries(draft.answers).filter(([k, v]) => v.trim() !== '' && k !== 'photo'));
      if (photo) {
        const playerId = session?.playerId;
        if (!playerId) return setErrors({ submit: entryCopy.photoFailed });
        const media = photo.mediaId ? { id: photo.mediaId } : await upload.mutateAsync({ purpose: 'entry_photo', ownerId: playerId, ...photo.image });
        setPhoto({ ...photo, mediaId: media.id });
        answers.photo = media.id;
      }
      const made = await create.mutateAsync({
        tournamentId: t.id,
        categoryId: draft.categoryId ?? '',
        answers,
        partner: isPair && !draft.wantsPartner ? { name: draft.partnerName.trim(), mobile: `+91${draft.partnerMobile}` } : null,
        wantsPartner: isPair && draft.wantsPartner,
        team: isTeam ? { name: draft.teamName.trim() } : null,
        acceptsRules: true,
        ...(isTeam && inviteKey ? { inviteKey } : {}),
      });
      if (made.order) {
        setEntry(made.entry);
        setOrder(made.order);
      } else setDone({ entry: made.entry, payment: null });
    } catch (e) {
      const f = e as ApiFailure;
      if (f.code === 'duplicate_entry' && f.field === 'team.name') {
        setStep(3);
        return setErrors({ teamName: entryCopy.teamTaken });
      }
      if (f.code === 'duplicate_entry') {
        setStep(0);
        return setErrors({ category: entryCopy.duplicate });
      }
      if (f.code === 'category_full') {
        setStep(0);
        return setErrors({ category: entryCopy.categoryFull });
      }
      if (f.field?.startsWith('answers.')) {
        setStep(1);
        return setErrors({ [f.field.slice(8)]: entryCopy.required });
      }
      if (f.field?.startsWith('partner')) {
        setStep(3);
        return setErrors({ partnerMobile: f.message });
      }
      if (f.field === 'inviteKey') return setErrors({ submit: entryCopy.inviteOnly });
      setErrors({ submit: f.message });
    }
  };

  const fee = category ? formatInr(category.feeNowPaise ?? category.feePaise) : '';
  const waitlist = category?.offer === 'waitlist';
  const payLabel = waitlist ? entryCopy.joinWaitlistSubmit : form.controls.collectsFee ? entryCopy.pay(fee) : entryCopy.submit;

  return (
    <Screen testID="enter-screen" className="pb-16 pt-6">
      <View className="lg:flex-row lg:gap-12">
        <View className="min-w-0 lg:w-[340px]">
          <Text variant="meta-strong" tone="muted">
            {formatDateRange(t.startsOn, t.endsOn)}
          </Text>
          <Text variant="title" heading={1} className="mt-1">
            {t.name}
          </Text>
          <Text variant="meta" tone="muted" className="mt-1">
            {entryCopy.closesOn(formatDate(t.entriesCloseAt))}
          </Text>
          {category ? (
            <View className="mt-5 hidden border border-line p-4 lg:flex" testID="enter-aside">
              <Text variant="label-strong">{category.name}</Text>
              <Text variant="display-lg" className="mt-2">
                {fee}
              </Text>
              <Text variant="meta" tone="muted">
                {entryCopy.placesLabel(category.places.taken, category.places.max)}
              </Text>
            </View>
          ) : null}
        </View>

        <View className="mt-6 min-w-0 max-w-[640px] flex-1 lg:mt-0">
          <Steps steps={stepTitles.map((title) => ({ title }))} current={step} testID="enter-steps" />
          <Text variant="meta-strong" tone="muted" className="mt-3" testID="enter-step-of">
            {entryCopy.stepOf(step + 1, stepTitles.length)}
          </Text>
          <Text variant="section" heading={2} className="mt-1" testID="enter-step-title">
            {stepTitles[step]}
          </Text>

          <View className="mt-4">
            {step === 0 ? (
              <CategoryStep categories={categories} chosen={draft.categoryId} entered={active} onChoose={(id) => { set({ categoryId: id }); setErrors({}); }} error={errors.category} captainNote={playerCategory !== null} />
            ) : step === 1 ? (
              <DetailsStep draft={draft} set={set} fields={fields} errors={errors} mobileLocked={verifiedMobile !== null} photo={photo} onPhoto={setPhoto} />
            ) : step === 2 ? (
              <VerifyStep draft={draft} verifiedMobile={verifiedMobile} onVerified={() => go(3)} />
            ) : step === payIndex ? (
              <PayStep tournament={t} form={form} category={category} draft={draft} set={set} errors={errors} isTeam={isTeam} isPair={isPair} />
            ) : isTeam ? (
              <TeamStep tournament={t} value={draft.teamName} onChange={(teamName) => set({ teamName })} error={errors.teamName} />
            ) : (
              <PartnerStep form={form} draft={draft} set={set} errors={errors} />
            )}
          </View>

          {errors.submit ? (
            <Text role="alert" tone="live" className="mt-4">
              {errors.submit}
            </Text>
          ) : null}

          <View className="mt-8 flex-row flex-wrap items-center gap-3 border-t border-line pt-5">
            {step === payIndex ? (
              <Button label={payLabel} variant="primary" size="lg" loading={create.isPending || createOrder.isPending} onPress={() => void submit()} testID="enter-pay" />
            ) : step === 2 ? null : (
              <Button label={entryCopy.continue} variant="primary" size="lg" onPress={next} testID="enter-continue" />
            )}
            {step > 0 ? <Button label={entryCopy.back} variant="outline" onPress={() => go(step - 1)} testID="enter-back" /> : null}
            <Button label={entryCopy.cancel} variant="ghost" onPress={() => router.push(`/play/t/${t.id}`)} testID="enter-cancel" />
          </View>
        </View>
      </View>

      {order ? (
        <Checkout
          key={order.id}
          order={order}
          onNewOrder={setOrder}
          onDismiss={() => setOrder(null)}
          onPaid={(payment) => {
            setOrder(null);
            if (entry) setDone({ entry, payment });
          }}
        />
      ) : null}
    </Screen>
  );
}

function CategoryStep({ categories, chosen, entered, onChoose, error, captainNote }: { categories: CategoryView[]; chosen: string | null; entered: ReadonlySet<string>; onChoose: (id: string) => void; error?: string; captainNote: boolean }) {
  return (
    <View role="radiogroup" accessibilityLabel={entryCopy.categoryTitle} testID="category-step">
      <Text variant="body" tone="muted" className="mb-3">
        {entryCopy.categoryHint}
      </Text>
      <View className="md:-mx-1.5 md:flex-row md:flex-wrap">
        {categories.map((c) => {
          const selected = c.id === chosen;
          const full = c.offer === 'full' || c.offer === 'closed';
          // ORG-077: a category the player may not enter is greyed, with the reason.
          const why = c.ineligibleReason ? entryCopy.ineligible(c.ineligibleReason, { ratingCeiling: c.ratingCeiling, ...c.ageGroup }) : null;
          const off = full || why !== null;
          return (
            <View key={c.id} className="mb-3 md:w-1/2 md:px-1.5">
              <PressScale
                role="radio"
                aria-checked={selected}
                aria-disabled={off}
                disabled={off}
                accessibilityLabel={`${c.name}, ${formatInr(c.feeNowPaise ?? c.feePaise)}, ${entryCopy.placesLabel(c.places.taken, c.places.max)}${full ? `, ${entryCopy.full}` : ''}${why ? `, ${entryCopy.notEligible}: ${why}` : ''}`}
                onPress={() => onChoose(c.id)}
                scaleTo={0.98}
                testID={`category-${c.id}`}
                className={cx('min-h-[132px] border-2 p-4', selected ? 'border-text bg-surface' : 'border-line', off && 'opacity-60')}
              >
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1">
                    <Text variant="body-strong">{c.name}</Text>
                    {/* What kind of play and who may enter, before choosing (format, rating ceiling, age group). */}
                    {[c.formatId ? formatCopy[c.formatId].name : '', eligibilityLine(c), sessionLine(c)].some(Boolean) ? (
                      <Text variant="meta" tone="muted" testID={`category-about-${c.id}`}>
                        {[c.formatId ? formatCopy[c.formatId].name : null, eligibilityLine(c) || null, sessionLine(c) || null].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                    {c.earlyFee && (c.feeNowPaise ?? c.feePaise) < c.feePaise ? (
                      <Text variant="meta" tone="ok" testID={`category-early-${c.id}`}>
                        {categoryCopy.early(c.earlyFee.until, c.feePaise)}
                      </Text>
                    ) : null}
                  </View>
                  <View className={cx('h-6 w-6 items-center justify-center rounded-full border-control', selected ? 'border-text bg-text' : 'border-outline')}>
                    {selected ? <Icon name="tick" size={14} tone="bg" strokeWidth={3} /> : null}
                  </View>
                </View>
                <View className="mt-2 flex-row items-end gap-2">
                  <Text variant="display-md">{(c.feeNowPaise ?? c.feePaise) > 0 ? formatInr(c.feeNowPaise ?? c.feePaise) : play.money.free}</Text>
                  {(c.feeNowPaise ?? c.feePaise) > 0 ? (
                    <Text variant="meta" tone="muted" className="pb-1">
                      {entryCopy.feeUnit[c.feeUnit]}
                    </Text>
                  ) : null}
                </View>
                <View className="mt-3">
                  <ProgressBar value={c.places.max > 0 ? c.places.taken / c.places.max : 0} accessibilityLabel={entryCopy.placesLabel(c.places.taken, c.places.max)} />
                </View>
                <View className="mt-1.5 flex-row flex-wrap items-center gap-2">
                  <Text variant="meta" numeric testID={`category-places-${c.id}`}>
                    {entryCopy.places(c.places.taken, c.places.max)}
                  </Text>
                  {full ? <Tag label={entryCopy.full} tone="line" testID={`category-full-${c.id}`} /> : null}
                  {c.offer === 'waitlist' ? <Tag label={entryCopy.joinWaitlist} tone="open" testID={`category-waitlist-${c.id}`} /> : null}
                  {entered.has(c.id) ? <Tag label={entryCopy.alreadyIn} tone="ok" /> : null}
                  {why ? <Tag label={entryCopy.notEligible} tone="line" testID={`category-ineligible-${c.id}`} /> : null}
                </View>
                {why ? (
                  <Text variant="meta-strong" className="mt-1.5" testID={`category-reason-${c.id}`}>
                    {why}
                  </Text>
                ) : null}
                {captainNote && c.discipline === 'team' ? (
                  <Text variant="meta" tone="muted" className="mt-1.5" testID={`category-captain-note-${c.id}`}>
                    {entryCopy.captainAlsoPlays}
                  </Text>
                ) : null}
              </PressScale>
            </View>
          );
        })}
      </View>
      {categories.find((c) => c.id === chosen)?.offer === 'waitlist' ? (
        <Text variant="body-sm" tone="muted" className="mt-1">
          {entryCopy.waitlistNote}
        </Text>
      ) : null}
      {error ? (
        <Text role="alert" variant="label" tone="live" className="mt-2" testID="category-error">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function DetailsStep({ draft, set, fields, errors, mobileLocked, photo, onPhoto }: { draft: Draft; set: (p: Partial<Draft>) => void; fields: ReturnType<typeof shownFields>; errors: Record<string, string>; mobileLocked: boolean; photo: PickedPhoto | null; onPhoto: (p: PickedPhoto | null) => void }) {
  const answer = (key: string, value: string) => set({ answers: { ...draft.answers, [key]: value } });
  return (
    <View className="gap-4" testID="details-step">
      <Text variant="body" tone="muted">
        {entryCopy.detailsHint}
      </Text>
      <PrivacyNotice what="entry" />
      <Field label={entryCopy.fields.name} value={draft.name} onChangeText={(name) => set({ name })} autoComplete="name" error={errors.name} testID="field-name" />
      <PhoneInput label={entryCopy.fields.mobile} value={draft.mobile} onChangeDigits={(mobile) => set({ mobile })} editable={!mobileLocked} hint={mobileLocked ? entryCopy.mobileLocked : undefined} error={errors.mobile} testID="field-mobile" />
      {fields.map((f) => {
        const label = f.required ? f.label : `${f.label} (${entryCopy.optional.toLowerCase()})`;
        const value = draft.answers[f.key] ?? '';
        if (f.kind === 'gender') return <Select key={f.key} label={label} options={entryCopy.genders} value={value === 'M' || value === 'F' ? value : null} onChange={(v) => answer(f.key, v)} error={errors[f.key]} testID={`field-${f.key}`} />;
        if (f.kind === 'tshirt') return <Select key={f.key} label={label} options={entryCopy.sizes.map((s) => ({ value: s, label: s }))} value={entryCopy.sizes.find((s) => s === value) ?? null} onChange={(v) => answer(f.key, v)} error={errors[f.key]} testID={`field-${f.key}`} />;
        if (f.kind === 'photo') return <PhotoField key={f.key} label={label} photo={photo} onPhoto={(p) => { onPhoto(p); answer('photo', p ? 'chosen' : ''); }} error={errors[f.key]} />;
        if (f.kind === 'emergency') {
          const parts = emergencyOf(value);
          return (
            <View key={f.key} className="gap-3" testID="field-emergency">
              <Field label={f.required ? entryCopy.emergencyName : `${entryCopy.emergencyName} (${entryCopy.optional.toLowerCase()})`} value={parts.name} onChangeText={(v) => answer(f.key, emergencyText(v, parts.mobile))} autoComplete="off" testID="field-emergency-name" />
              <PhoneInput label={entryCopy.emergencyMobile} value={parts.mobile} onChangeDigits={(v) => answer(f.key, emergencyText(parts.name, v))} error={errors[f.key]} testID="field-emergency-mobile" />
            </View>
          );
        }
        if (f.options.length > 0) return <Select key={f.key} label={label} options={f.options.map((o) => ({ value: o, label: o }))} value={f.options.find((o) => o === value) ?? null} onChange={(v) => answer(f.key, v)} error={errors[f.key]} testID={`field-${f.key}`} />;
        return (
          <Field
            key={f.key}
            label={label}
            value={value}
            onChangeText={(v) => answer(f.key, v)}
            hint={f.kind === 'dob' ? entryCopy.dobHint : undefined}
            keyboardType={f.kind === 'email' ? 'email-address' : 'default'}
            autoCapitalize={f.kind === 'email' ? 'none' : undefined}
            error={errors[f.key]}
            testID={`field-${f.key}`}
          />
        );
      })}
    </View>
  );
}

function VerifyStep({ draft, verifiedMobile, onVerified }: { draft: Draft; verifiedMobile: string | null; onVerified: () => void }) {
  const { requestCode } = useSession();
  const channels = useApiQuery('auth', 'getLoginChannels');
  const [request, setRequest] = useState<{ request: CodeRequest; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);
  const mobile = `+91${draft.mobile}`;
  const channel = channels.data?.channels.includes('whatsapp') ? 'whatsapp' : channels.data?.channels.includes('sms') ? 'sms' : null;
  const needsCode = verifiedMobile !== mobile;

  const send = useCallback(() => {
    if (!channel) return;
    requestCode
      .mutateAsync({ channel, role: 'player', mobile })
      .then((r) => {
        setError(null);
        setRequest({ request: r, at: Date.now() });
      })
      .catch((e: ApiFailure) => setError(e.message));
  }, [channel, mobile, requestCode]);
  // The code goes as soon as the step opens, once (PLAY-028).
  useEffect(() => {
    if (!needsCode || !channel || asked.current) return;
    asked.current = true;
    send();
  }, [needsCode, channel, send]);

  if (channels.data && !channel && needsCode) {
    return (
      <View className="gap-4" testID="verify-off">
        <Text variant="body" tone="muted">
          {entryCopy.verifyOff(formatPhone(mobile))}
        </Text>
        <View className="self-start">
          <Button label={entryCopy.continue} variant="primary" size="lg" onPress={onVerified} testID="enter-continue" />
        </View>
      </View>
    );
  }
  if (verifiedMobile === mobile) {
    return (
      <View className="gap-4" testID="verify-done">
        <View className="flex-row items-center gap-2">
          <Tag label={entryCopy.verifiedAs(formatPhone(mobile))} tone="ok" icon="tick" />
        </View>
        <View className="self-start">
          <Button label={entryCopy.continue} variant="primary" size="lg" onPress={onVerified} testID="enter-continue" />
        </View>
      </View>
    );
  }
  return (
    <View testID="verify-step">
      {request ? (
        <CodeStep
          key={request.request.id}
          request={request.request}
          receivedAt={request.at}
          channelName={request.request.channel}
          name={draft.name.trim()}
          sentLine={entryCopy.codeSent(formatPhone(mobile))}
          onRequest={(r) => setRequest({ request: r, at: Date.now() })}
          onVerified={onVerified}
          onRenew={send}
          submitLabel={entryCopy.verify}
        />
      ) : (
        <View className="gap-3">
          <Text variant="body" tone="muted" role="status">
            {entryCopy.sendingTo(formatPhone(mobile))}
          </Text>
          <View className="self-start">
            <Button label={entryCopy.sendCode} variant="primary" loading={requestCode.isPending} onPress={send} testID="verify-send" />
          </View>
        </View>
      )}
      {error ? (
        <Text role="alert" tone="live" className="mt-3">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function PartnerStep({ form, draft, set, errors }: { form: RegistrationForm; draft: Draft; set: (p: Partial<Draft>) => void; errors: Record<string, string> }) {
  const allowed = form.controls.allowsPartnerRequests;
  const asking = allowed && draft.wantsPartner;
  return (
    <View className="gap-4" testID="partner-step">
      <Text variant="body" tone="muted" testID="partner-hold">
        {entryCopy.partnerHold(form.controls.partnerHoldHours)}
      </Text>
      <View className={cx('gap-4', asking && 'opacity-50')}>
        <Field label={entryCopy.partnerName} value={draft.partnerName} onChangeText={(partnerName) => set({ partnerName })} editable={!asking} error={asking ? undefined : errors.partnerName} testID="partner-name" />
        <PhoneInput label={entryCopy.partnerMobile} value={draft.partnerMobile} onChangeDigits={(partnerMobile) => set({ partnerMobile })} editable={!asking} error={asking ? undefined : errors.partnerMobile} testID="partner-mobile" />
      </View>
      {allowed ? <Checkbox label={entryCopy.findPartner} detail={entryCopy.findPartnerDetail} checked={draft.wantsPartner} onChange={(wantsPartner) => set({ wantsPartner })} testID="partner-find" /> : null}
    </View>
  );
}

function TeamStep({ tournament, value, onChange, error }: { tournament: TournamentView; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <View className="gap-4" testID="team-step">
      <Text variant="body" tone="muted">
        {entryCopy.teamHint}
      </Text>
      <Field label={entryCopy.teamName} value={value} onChangeText={onChange} error={error} testID="team-name" />
      {tournament.league ? (
        <Text variant="body-strong" testID="team-squad">
          {entryCopy.squadLine(tournament.league.squadMin, tournament.league.squadMax)}
        </Text>
      ) : null}
    </View>
  );
}

function PayStep({ tournament: t, form, category, draft, set, errors, isTeam, isPair }: { tournament: TournamentView; form: RegistrationForm; category: CategoryView | null; draft: Draft; set: (p: Partial<Draft>) => void; errors: Record<string, string>; isTeam: boolean; isPair: boolean }) {
  const fee = category ? formatInr(category.feeNowPaise ?? category.feePaise) : '';
  const policy = form.controls.refundPolicy;
  const rows: [string, string, string?][] = [
    [entryCopy.tournament, t.name],
    [entryCopy.category, category?.name ?? ''],
    [entryCopy.dates, formatDateRange(t.startsOn, t.endsOn)],
    [entryCopy.player, draft.name.trim()],
    ...(isTeam ? [[entryCopy.team, draft.teamName.trim()] as [string, string]] : []),
    ...(isPair ? [[entryCopy.partner, draft.wantsPartner ? entryCopy.organiserPairs : draft.partnerName.trim(), 'pay-partner'] as [string, string, string]] : []),
    [entryCopy.entryFee, fee],
  ];
  const waitlist = category?.offer === 'waitlist';
  return (
    <View testID="pay-step">
      <View className="border border-line">
        {rows.map(([label, value, id]) => (
          <View key={label} testID={id} className="flex-row justify-between gap-4 border-b border-line-soft px-4 py-2.5">
            <Text variant="body-sm" tone="muted">
              {label}
            </Text>
            <Text variant="label" numeric className="flex-shrink text-right">
              {value}
            </Text>
          </View>
        ))}
        <View className="flex-row items-end justify-between bg-surface px-4 py-3">
          <Text variant="body-strong">{entryCopy.total}</Text>
          <Text variant="display-md" testID="pay-total">
            {fee}
          </Text>
        </View>
      </View>
      <Text variant="body-sm" className="mt-3" testID="pay-refund">
        {policy === 'until_close' ? entryCopy.refund.until_close(formatDate(form.controls.closesAt)) : entryCopy.refund[policy]()}
      </Text>
      {form.controls.approval === 'manual' ? (
        <Text variant="body-sm" tone="muted" className="mt-1">
          {entryCopy.approvalNote}
        </Text>
      ) : null}
      {waitlist ? (
        <Text variant="body-sm" tone="muted" className="mt-1">
          {entryCopy.waitlistNoPay}
        </Text>
      ) : null}
      <View className="mt-4">
        <Checkbox label={entryCopy.accept} checked={draft.accepted} onChange={(accepted) => set({ accepted })} error={errors.accept} testID="pay-accept" />
      </View>
    </View>
  );
}
