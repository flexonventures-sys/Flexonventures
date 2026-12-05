/**
 * ORG-050, NEW-003: courts and referees. Each court names its referee and when its PIN was set (never the
 * PIN); New PIN sends one to the referee; the referee can be renamed; a court can be added or removed. Each
 * court has a QR code that opens its referee login, with a printable page.
 */
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, type ApiFailure, type OutputOf } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatDate, formatPhone, formatTime } from '@/lib/format';
import { Button, Field, PhoneInput, QrCode, Screen, Sheet, Text, useHydrated } from '@/ui';

import { Loadable, useNotice } from '../parts';

type Court = OutputOf<'setup', 'listCourts'>[number];

export const refereeUrl = (court: number) => (typeof window === 'undefined' ? `/ref/court/${court}` : `${window.location.origin}/ref/court/${court}`);
const digitsOf = (mobile: string | null) => (mobile ? mobile.replace(/\D/g, '').slice(-10) : '');

function PinSheet({ court, onClose, onDone }: { court: number; onClose: () => void; onDone: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | undefined>();
  const set = useApiMutation('setup', 'setPin');
  const go = async () => {
    if (pin && !/^\d{4}$/.test(pin)) return setError(orgOps.courts.pinError);
    setError(undefined);
    try {
      await set.mutateAsync({ court, ...(pin ? { pin } : {}) });
      onDone();
    } catch (e) {
      // A four-digit PIN the API refuses is one that is easy to guess (SEC-02).
      setError((e as ApiFailure).code === 'validation' ? orgOps.courts.pinWeak : (e as ApiFailure).message);
    }
  };
  return (
    <Sheet visible onClose={onClose} title={orgOps.courts.pinTitle(court)} testID="pin-sheet" footer={<Button label={orgOps.courts.pinSave} fullWidth loading={set.isPending} onPress={() => void go()} testID="pin-save" />}>
      <View className="gap-4">
        <Text variant="body">{orgOps.courts.pinLead}</Text>
        <Field label={orgOps.courts.pin} value={pin} onChangeText={(t) => {
            setPin(t.replace(/\D/g, '').slice(0, 6));
            setError(undefined);
          }}
          error={error} inputMode="numeric" keyboardType="number-pad" secureTextEntry autoComplete="off" testID="pin-field" />
      </View>
    </Sheet>
  );
}

function RefereeSheet({ court, initial, adding, onClose, onDone }: { court: number; initial: Court | null; adding: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(initial?.refereeName ?? '');
  const [mobile, setMobile] = useState(digitsOf(initial?.refereeMobile ?? null));
  const [pin, setPin] = useState('');
  const [errors, setErrors] = useState<{ name?: string; mobile?: string; pin?: string; form?: string }>({});
  const upsert = useApiMutation('setup', 'upsertCourt');
  const setPinCall = useApiMutation('setup', 'setPin');
  const go = async () => {
    const next = {
      name: name.trim() ? undefined : orgOps.courts.nameError,
      mobile: mobile && !/^[6-9]\d{9}$/.test(mobile) ? orgOps.courts.mobileError : undefined,
      pin: adding && pin && !/^\d{4}$/.test(pin) ? orgOps.courts.pinError : undefined,
    };
    setErrors(next);
    if (next.name || next.mobile || next.pin) return;
    try {
      await upsert.mutateAsync({ court, refereeName: name.trim(), refereeMobile: mobile ? `+91${mobile}` : null });
      if (adding && pin) await setPinCall.mutateAsync({ court, pin });
      onDone();
    } catch (e) {
      const f = e as ApiFailure;
      setErrors(f.code === 'validation' && f.field === 'pin' ? { pin: orgOps.courts.pinWeak } : { form: f.message });
    }
  };
  const clear = (key: 'name' | 'mobile' | 'pin') => setErrors((e) => (e[key] || e.form ? { ...e, [key]: undefined, form: undefined } : e));
  return (
    <Sheet
      visible
      onClose={onClose}
      title={adding ? orgOps.courts.addTitle(court) : `${orgOps.courts.edit}, ${orgOps.courts.court(court)}`}
      testID="referee-sheet"
      footer={<Button label={adding ? orgOps.courts.addSave : orgOps.courts.save} fullWidth loading={upsert.isPending || setPinCall.isPending} onPress={() => void go()} testID="referee-save" />}
    >
      <View className="gap-4">
        <Field
          label={orgOps.courts.referee}
          value={name}
          onChangeText={(v) => {
            setName(v);
            clear('name');
          }}
          error={errors.name} maxLength={80} testID="referee-name" />
        <PhoneInput
          label={orgOps.courts.mobile}
          value={mobile}
          onChangeDigits={(v) => {
            setMobile(v);
            clear('mobile');
          }}
          error={errors.mobile} testID="referee-mobile" />
        {adding ? <Field label={orgOps.courts.pin} value={pin} onChangeText={(t) => {
              setPin(t.replace(/\D/g, '').slice(0, 6));
              clear('pin');
            }}
            error={errors.pin} inputMode="numeric" keyboardType="number-pad" secureTextEntry autoComplete="off" testID="referee-pin" /> : null}
        {errors.form ? (
          <Text variant="label" tone="live" role="alert">
            {errors.form}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

function CourtTile({ c, onPin, onEdit, onRemove, removing, error }: { c: Court; onPin: () => void; onEdit: () => void; onRemove: () => void; removing: boolean; error: string | null }) {
  const router = useRouter();
  const hydrated = useHydrated();
  return (
    <View testID={`setup-court-${c.number}`} className="gap-4 border border-line bg-surface p-4 md:flex-row">
      <View className="min-w-0 flex-1 gap-1">
        <Text variant="card" heading={2}>
          {orgOps.courts.court(c.number)}
        </Text>
        <Text variant="body">
          <Text variant="body" tone="muted">{`${orgOps.courts.referee} `}</Text>
          <Text variant="body-strong" testID={`referee-${c.number}`}>
            {c.refereeName}
          </Text>
        </Text>
        {c.refereeMobile ? (
          <Text variant="meta" tone="muted" numeric>
            {formatPhone(c.refereeMobile)}
          </Text>
        ) : null}
        <Text variant="meta" tone={c.hasPin ? 'ok' : 'warn'} testID={`pin-state-${c.number}`}>
          {c.hasPin && c.pinSetAt ? orgOps.courts.pinSet(`${formatDate(c.pinSetAt)}, ${formatTime(c.pinSetAt)}`) : orgOps.courts.noPin}
        </Text>
        <View className="mt-3 flex-row flex-wrap gap-2">
          <Button label={orgOps.courts.newPin} size="sm" icon="lock" onPress={onPin} accessibilityLabel={`${orgOps.courts.newPin}, ${orgOps.courts.court(c.number)}`} testID={`new-pin-${c.number}`} />
          <Button label={orgOps.courts.edit} variant="outline" size="sm" onPress={onEdit} accessibilityLabel={`${orgOps.courts.edit}, ${orgOps.courts.court(c.number)}`} testID={`edit-${c.number}`} />
          <Button label={orgOps.courts.remove} variant="ghost" size="sm" loading={removing} onPress={onRemove} accessibilityLabel={`${orgOps.courts.remove}, ${orgOps.courts.court(c.number)}`} testID={`remove-${c.number}`} />
        </View>
        {error ? (
          <Text variant="label" tone="live" role="alert" testID={`remove-error-${c.number}`}>
            {error}
          </Text>
        ) : null}
      </View>
      <View className="items-start gap-2">
        <Text variant="meta-strong" tone="muted">
          {orgOps.courts.qr}
        </Text>
        {hydrated ? <QrCode value={refereeUrl(c.number)} accessibilityLabel={orgOps.courts.qrLabel(c.number)} size={128} testID={`qr-${c.number}`} /> : <View className="h-32 w-32 bg-paper" />}
        <Button label={orgOps.courts.print} variant="outline" size="sm" onPress={() => router.navigate(`/organiser/setup/qr?court=${c.number}` as Href)} accessibilityLabel={`${orgOps.courts.print}, ${orgOps.courts.court(c.number)}`} testID={`print-${c.number}`} />
      </View>
    </View>
  );
}

export function CourtsScreen() {
  const router = useRouter();
  const courts = useApiQuery('setup', 'listCourts');
  const remove = useApiMutation('setup', 'removeCourt');
  const [pin, setPin] = useState<number | null>(null);
  const [edit, setEdit] = useState<{ court: number; initial: Court | null; adding: boolean } | null>(null);
  const [removeError, setRemoveError] = useState<{ court: number; message: string } | null>(null);
  const notice = useNotice();
  const list = courts.data ?? [];
  const nextNumber = list.reduce((n, c) => Math.max(n, c.number), 0) + 1;

  const doRemove = async (court: number) => {
    setRemoveError(null);
    try {
      await remove.mutateAsync({ court });
    } catch (e) {
      const f = e as ApiFailure;
      setRemoveError({ court, message: f.code === 'invalid_state' ? orgOps.courts.removeRefused : f.message });
    }
  };

  return (
    <View className="flex-1">
      <Screen testID="courts-screen" className="pb-16 pt-4 lg:pt-6">
        <View className="self-start">
          <Button label={orgOps.setup.back} icon="back" variant="ghost" size="sm" onPress={() => router.replace('/organiser/setup')} />
        </View>
        <Text variant="title" heading={1}>
          {orgOps.courts.title}
        </Text>
        <Loadable isPending={courts.isPending} error={courts.error} onRetry={() => void courts.refetch()} loading={orgOps.setup.loading} failed={orgOps.setup.error}>
          <View className="mt-5 gap-3 xl:flex-row xl:flex-wrap">
            {list.map((c) => (
              <View key={c.number} className="xl:w-[calc(50%-6px)]">
                <CourtTile
                  c={c}
                  onPin={() => setPin(c.number)}
                  onEdit={() => setEdit({ court: c.number, initial: c, adding: false })}
                  onRemove={() => void doRemove(c.number)}
                  removing={remove.isPending && remove.variables?.court === c.number}
                  error={removeError?.court === c.number ? removeError.message : null}
                />
              </View>
            ))}
          </View>
          <View className="mt-4 self-start">
            <Button label={orgOps.courts.add} icon="plus" variant="outline" onPress={() => setEdit({ court: nextNumber, initial: null, adding: true })} testID="add-court" />
          </View>
        </Loadable>
      </Screen>
      {pin !== null ? (
        <PinSheet
          court={pin}
          onClose={() => setPin(null)}
          onDone={() => {
            notice.show(orgOps.courts.pinDone(pin));
            setPin(null);
          }}
        />
      ) : null}
      {edit ? (
        <RefereeSheet
          key={edit.court}
          court={edit.court}
          initial={edit.initial}
          adding={edit.adding}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null);
            notice.show(orgOps.setup.saved);
          }}
        />
      ) : null}
      {notice.view}
    </View>
  );
}
