/**
 * ORG-026, ORG-027, ORG-061: the Registration tab. Open or closed tag, entries against places (live), the dates,
 * Preview form, Copy entry link, the registration link block with its QR, and the form builder with Save changes.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { ApiFailure, useApiMutation, useApiQuery, type OutputOf } from '@/api/hooks';
import { oc } from '@/copy/organiser-create';
import { formatDate } from '@/lib/format';
import { Button, ProgressBar, RollingNumber, Tag, Text } from '@/ui';

import { useFormErrors } from '../errors';

import { formItemOf, toForm, type FormItem } from './draft';
import { FormBuilder } from './FormBuilder';
import { FormPreview } from './FormPreview';
import { Failed, Heading, Loading, Note, Panel, useNotice } from './parts';
import { RegistrationLinks } from './RegistrationLinks';
import { rupees } from './summary';
import { copyText, origin } from './web';

type TournamentView = OutputOf<'tournaments', 'get'>;
type StoredForm = OutputOf<'tournaments', 'getForm'>;

/** The form to save: a date that did not change keeps its stored time. */
function formToSave(item: FormItem, stored: StoredForm) {
  const made = toForm(item);
  const before = formItemOf(stored);
  return {
    ...made,
    controls: {
      ...made.controls,
      opensAt:
        item.controls.opensOn === before.controls.opensOn
          ? stored.controls.opensAt
          : made.controls.opensAt,
      closesAt:
        item.controls.closesOn === before.controls.closesOn
          ? stored.controls.closesAt
          : made.controls.closesAt,
      closedByOrganiserAt: stored.controls.closedByOrganiserAt,
      partnerHoldHours: stored.controls.partnerHoldHours,
    },
  };
}

function Editor({ t, stored }: { t: TournamentView; stored: StoredForm }) {
  const save = useApiMutation('tournaments', 'updateForm');
  const { notice, show } = useNotice();
  const [form, setForm] = useState<FormItem>(() => formItemOf(stored));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors, clearError] = useFormErrors<'closesOn' | 'api'>();
  const fee = t.categories.find((c) => c.isOffered)?.feePaise ?? 0;

  const submit = async () => {
    const { opensOn, closesOn } = form.controls;
    if (!opensOn || !closesOn || closesOn <= opensOn)
      return setErrors({ closesOn: oc.errors.closeAfterOpen });
    setErrors({});
    try {
      await save.mutateAsync({ tournamentId: t.id, form: formToSave(form, stored) });
      setDirty(false);
      show(oc.registration.saved);
    } catch (e) {
      const message =
        e instanceof ApiFailure && e.field === 'form.controls.closesAt'
          ? oc.errors.closeAfterOpen
          : e instanceof ApiFailure
            ? e.message
            : oc.states.error;
      setErrors(
        e instanceof ApiFailure && e.field === 'form.controls.closesAt'
          ? { closesOn: message }
          : { api: message },
      );
    }
  };

  return (
    <View testID="reg-form">
      <FormBuilder
        type={t.type}
        value={form}
        onChange={(next) => {
          // A date error goes once either date changes; a save error once anything changes.
          if (next.controls.opensOn !== form.controls.opensOn || next.controls.closesOn !== form.controls.closesOn) clearError('closesOn', 'api');
          else clearError('api');
          setForm(next);
          setDirty(true);
        }}
        errors={{ closesOn: errors.closesOn }}
        tournamentName={t.name}
        fee={rupees(fee)}
      />
      {dirty ? <Note testID="reg-unsaved" text={oc.registration.unsaved} /> : null}
      <Note testID="reg-save-error" text={errors.api ?? null} tone="live" />
      <View className="mt-4 flex-row">
        <Button
          testID="reg-save"
          label={oc.registration.save}
          loading={save.isPending}
          onPress={() => void submit()}
        />
      </View>
      {notice}
    </View>
  );
}

export function RegistrationTab({ t }: { t: TournamentView }) {
  const r = oc.registration;
  const formQ = useApiQuery('tournaments', 'getForm', { tournamentId: t.id });
  const [previewing, setPreviewing] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const tag =
    t.entryPhase === 'open'
      ? { label: r.open, tone: 'open' as const }
      : t.entryPhase === 'closed'
        ? { label: r.closed, tone: 'line' as const }
        : { label: r.notOpen, tone: 'line' as const };
  const fee = t.categories.find((c) => c.isOffered)?.feePaise ?? 0;

  return (
    <View testID="tab-registration">
      <Panel className="bg-surface" testID="reg-status">
        <View className="flex-row">
          <Tag testID="reg-tag" label={tag.label} tone={tag.tone} />
        </View>
        <View
          className="mt-3 flex-row items-end gap-2"
          accessible
          accessibilityLabel={`${t.places.taken} ${r.places(t.places.max)}`}
          testID="reg-places"
        >
          <RollingNumber value={t.places.taken} variant="display-xl" />
          <Text variant="body" tone="muted" className="pb-1.5" numeric>
            {r.places(t.places.max)}
          </Text>
        </View>
        <View className="mt-2">
          <ProgressBar
            value={t.places.max > 0 ? t.places.taken / t.places.max : 0}
            label={r.dates(formatDate(t.entriesOpenAt), formatDate(t.entriesCloseAt))}
          />
        </View>
        <View className="mt-4 flex-row flex-wrap gap-2.5">
          <Button
            testID="reg-preview"
            label={r.previewForm}
            variant="outline"
            disabled={!formQ.data}
            onPress={() => setPreviewing(true)}
          />
          <Button
            testID="reg-copy"
            label={r.copyEntry}
            variant="outline"
            onPress={() =>
              void copyText(`${origin()}${t.links.entry}`).then((ok) =>
                setCopied(ok ? oc.published.copied : oc.published.copyFailed),
              )
            }
          />
        </View>
        <Note testID="reg-copy-note" text={copied} />
      </Panel>

      <Heading title={r.links} />
      <View className="pt-3">
        <RegistrationLinks t={t} testID="reg-links" />
      </View>

      <Heading title={r.formTitle} />
      {formQ.isPending ? <Loading rows={4} /> : null}
      {formQ.isError ? <Failed error={formQ.error} onRetry={() => void formQ.refetch()} /> : null}
      {formQ.data ? (
        <>
          <Editor key={JSON.stringify(formQ.data)} t={t} stored={formQ.data} />
          <FormPreview
            visible={previewing}
            onClose={() => setPreviewing(false)}
            form={formItemOf(formQ.data)}
            tournamentName={t.name}
            fee={rupees(fee)}
          />
        </>
      ) : null}
    </View>
  );
}
