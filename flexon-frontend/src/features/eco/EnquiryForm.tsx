import { Link, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { ApiFailure, useApiMutation, type OutputOf } from '@/api/hooks';
import { eco, type ServicePillar } from '@/copy/eco';
import { PrivacyNotice } from '@/features/privacy/PrivacyNotice';
import { formatPhone } from '@/lib/format';
import { Button, Field, Icon, PhoneInput, PressScale, Text, cx } from '@/ui';

import { enquirable, useBusinesses, type BusinessInfo, type BusinessKey } from './businesses';
import {
  emptyEnquiry,
  enquiryFields,
  newClientId,
  toEnquiryInput,
  validateEnquiry,
  type EnquiryDraft,
  type EnquiryErrors,
  type EnquiryField,
} from './enquiry';

type Sent = OutputOf<'enquiries', 'create'>;

/** Builds, Events or Venues as radio pills on the dark band: the ones taking enquiries, named as on the home. */
function PillarChoice({
  value,
  onChange,
  error,
  services,
  all,
}: {
  value: ServicePillar | null;
  onChange: (p: ServicePillar) => void;
  error?: string;
  services: readonly ServicePillar[];
  all: Record<BusinessKey, BusinessInfo>;
}) {
  return (
    <View className="gap-1.5" testID="enquiry-pillar">
      <Text
        nativeID="enquiry-pillar-label"
        variant="label-strong"
        tone="on-slab"
        className="text-[13px]"
      >
        {eco.form.pillar}
      </Text>
      <View
        role="radiogroup"
        aria-labelledby="enquiry-pillar-label"
        accessibilityLabel={eco.form.pillar}
        aria-invalid={Boolean(error)}
        className="flex-row flex-wrap gap-2"
      >
        {services.map((p) => {
          const on = value === p;
          return (
            <PressScale
              key={p}
              role="radio"
              aria-checked={on}
              accessibilityLabel={all[p].title}
              testID={`enquiry-pillar-${p}`}
              onPress={() => onChange(p)}
              className={cx(
                'min-h-[48px] flex-row items-center gap-1.5 rounded-pill border-control px-4',
                on ? 'border-ball bg-ball' : error ? 'border-live-slab' : 'border-slab-line',
              )}
            >
              {on ? <Icon name="tick" size={16} tone="on-ball" strokeWidth={3} /> : null}
              <Text variant="label" tone={on ? 'on-ball' : 'on-slab'} className="text-[14px]">
                {all[p].short}
              </Text>
            </PressScale>
          );
        })}
      </View>
      {error ? (
        <Text
          role="alert"
          aria-live="assertive"
          variant="label"
          tone="live-slab"
          className="text-[13.5px]"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function Confirmation({ sent, title, onAnother }: { sent: Sent; title: string; onAnother: () => void }) {
  return (
    <View
      testID="enquiry-sent"
      role="status"
      aria-live="polite"
      className="items-start gap-3 rounded-tile bg-slab-2 p-5 md:p-7"
    >
      <View className="flex-row items-center gap-1.5 rounded-pill bg-ball px-3 py-1">
        <Icon name="tick" size={16} tone="on-ball" strokeWidth={3} />
        <Text variant="label-strong" tone="on-ball">
          {eco.form.sent}
        </Text>
      </View>
      <Text variant="display-lg" tone="on-slab" heading={3}>
        {eco.form.thanks(sent.name)}
      </Text>
      <Text variant="body-lg" tone="on-slab-muted" className="max-w-[48ch]">
        {eco.form.sentBody(formatPhone(sent.mobile), sent.email, title)}
      </Text>
      <Button
        label={eco.form.another}
        variant="outline-light"
        onPress={onAnother}
        testID="enquiry-another"
      />
    </View>
  );
}

/** WhatsApp and call links to Flexon, shown once Flexon's number is set in `src/copy/eco.ts` (ECO-008). */
function ContactLinks() {
  const mobile = eco.contactMobile;
  if (!mobile) return null;
  return (
    <View className="flex-row flex-wrap gap-2.5" testID="enquiry-contact">
      <Link
        href={`https://wa.me/91${mobile}` as Href}
        accessibilityLabel={eco.form.whatsapp}
        className="min-h-touch justify-center rounded-pill border-control border-paper px-5"
      >
        <Text variant="label" tone="paper">
          {eco.form.whatsapp}
        </Text>
      </Link>
      <Link
        href={`tel:+91${mobile}` as Href}
        accessibilityLabel={eco.form.call}
        className="min-h-touch justify-center rounded-pill border-control border-paper px-5"
      >
        <Text variant="label" tone="paper">
          {eco.form.call}
        </Text>
      </Link>
    </View>
  );
}

/** A business chosen from outside the form (an Enquire tile on the home): `n` counts the choices, so the same one again counts. */
export type EnquiryChoice = { pillar: ServicePillar; n: number };

export type EnquiryFormProps = {
  /** The pillar the form starts on (an information view); null on the home, where it must be chosen. */
  pillar: ServicePillar | null;
  /** Sets the pillar, shows the form again if it was sent, and puts the cursor in Name (D-33). */
  choose?: EnquiryChoice | null;
  testID?: string;
};

/**
 * The enquiry form (ECO-007) on the dark band: name, mobile (+91), email, message and what it is about.
 * Checks every field before sending, sends once through `enquiries.create` (a repeat with the same
 * `clientId` is saved once), keeps what was typed when sending fails, and confirms what was sent.
 */
export function EnquiryForm({ pillar, choose = null, testID = 'enquiry-form' }: EnquiryFormProps) {
  const [draft, setDraft] = useState<EnquiryDraft>(() => emptyEnquiry(pillar));
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [tried, setTried] = useState(false);
  const [clientId, setClientId] = useState(newClientId);
  const [sent, setSent] = useState<Sent | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const sending = useRef(false);
  const create = useApiMutation('enquiries', 'create');
  const nameInput = useRef<TextInputInstance>(null);
  const resetSent = create.reset;
  const { all } = useBusinesses();
  const services = enquirable(all);
  // A business the organiser set to Coming soon since it was chosen is no longer a choice.
  const chosen = draft.pillar && services.includes(draft.pillar) ? draft.pillar : null;
  // A business chosen from outside: take it, and show the form again if it was sent.
  const [taken, setTaken] = useState(0);
  if (choose && choose.n !== taken) {
    setTaken(choose.n);
    setSent(null);
    setDraft((d) => ({ ...d, pillar: choose.pillar }));
    setErrors((e) => ({ ...e, pillar: undefined }));
  }
  useEffect(() => {
    if (!choose) return;
    resetSent();
    const focus = setTimeout(() => nameInput.current?.focus(), 0);
    return () => clearTimeout(focus);
  }, [choose, resetSent]);

  const set = <K extends EnquiryField>(field: K, value: EnquiryDraft[K]) => {
    setDraft((d) => ({ ...d, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async () => {
    if (sending.current) return;
    const found = validateEnquiry({ ...draft, pillar: chosen });
    setErrors(found);
    setTried(true);
    if (Object.keys(found).length > 0 || !chosen) return;
    sending.current = true;
    setFailure(null);
    try {
      const saved = await create.mutateAsync(toEnquiryInput(draft, chosen, clientId));
      setSent(saved);
      setDraft(emptyEnquiry(pillar));
      setErrors({});
      setTried(false);
      setClientId(newClientId());
    } catch (err) {
      const failed =
        err instanceof ApiFailure
          ? err
          : new ApiFailure({ code: 'internal', message: String(err) });
      const field = enquiryFields.find((f) => f === failed.field);
      if (failed.code === 'validation' && field) setErrors({ [field]: failed.message });
      else setFailure(failed);
    } finally {
      sending.current = false;
    }
  };

  if (sent) {
    return (
      <View testID={testID} className="gap-5">
        <Confirmation
          sent={sent}
          title={all[sent.pillar].title}
          onAnother={() => {
            setSent(null);
            create.reset();
          }}
        />
        <ContactLinks />
      </View>
    );
  }

  const errorCount = Object.values(errors).filter(Boolean).length;

  return (
    <View testID={testID} role="form" accessibilityLabel={eco.form.title} className="gap-4">
      {tried && errorCount > 0 ? (
        <Text role="alert" variant="label-strong" tone="live-slab" testID="enquiry-error-summary">
          {eco.form.errors.summary(errorCount)}
        </Text>
      ) : null}
      <View className="gap-4 md:flex-row">
        <View className="md:flex-1">
          <Field
            onSlab
            label={eco.form.name}
            value={draft.name}
            onChangeText={(v) => set('name', v)}
            error={errors.name}
            autoComplete="name"
            textContentType="name"
            testID="enquiry-name"
            inputRef={nameInput}
          />
        </View>
        <View className="md:flex-1">
          <PhoneInput
            onSlab
            label={eco.form.mobile}
            value={draft.mobile}
            onChangeDigits={(v) => set('mobile', v)}
            error={errors.mobile}
            testID="enquiry-mobile"
          />
        </View>
      </View>
      <View className="gap-4 md:flex-row">
        <View className="md:flex-1">
          <Field
            onSlab
            label={eco.form.email}
            value={draft.email}
            onChangeText={(v) => set('email', v)}
            error={errors.email}
            placeholder={eco.form.emailPlaceholder}
            inputMode="email"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            testID="enquiry-email"
          />
        </View>
        <View className="md:flex-1">
          <PillarChoice
            value={chosen}
            services={services}
            all={all}
            onChange={(p) => set('pillar', p)}
            error={errors.pillar}
          />
        </View>
      </View>
      <Field
        onSlab
        multiline
        label={eco.form.message}
        value={draft.message}
        onChangeText={(v) => set('message', v)}
        error={errors.message}
        placeholder={eco.form.messagePlaceholder}
        testID="enquiry-message"
      />
      <PrivacyNotice what="enquiry" onSlab />
      {failure ? (
        <View
          role="alert"
          testID="enquiry-failed"
          className="flex-row flex-wrap items-center gap-3 bg-slab-2 px-3 py-3"
        >
          <View aria-hidden className="h-9 w-9 items-center justify-center bg-live-fill">
            <Icon name="warn" size={20} tone="on-live" />
          </View>
          <Text variant="body" tone="on-slab" className="min-w-0 flex-1">
            {failure.code === 'network' ? eco.form.offline : eco.form.failed}
          </Text>
          <Button
            label={eco.form.retry}
            variant="outline-light"
            size="sm"
            onPress={() => void submit()}
            testID="enquiry-retry"
          />
        </View>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-2.5 pt-1">
        <Button
          label={eco.form.send}
          variant="yellow"
          loading={create.isPending}
          disabled={create.isPending}
          onPress={() => void submit()}
          testID="enquiry-send"
        />
        <ContactLinks />
      </View>
    </View>
  );
}
