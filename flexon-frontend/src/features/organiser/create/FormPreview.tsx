/**
 * ORG-020: the entry form exactly as a player sees it: every field that is asked (the optional ones marked),
 * then the own questions, then a Pay control that does nothing. Nothing typed here is kept.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { oc } from '@/copy/organiser-create';
import { Button, Checkbox, Chip, Field, PhoneInput, Seg, Sheet, Text } from '@/ui';

import type { FormItem } from './draft';

const p = oc.preview;

function Typed({ label, testID }: { label: string; testID: string }) {
  const [text, setText] = useState('');
  return <Field testID={testID} label={label} value={text} onChangeText={setText} />;
}

function Picked({
  label,
  options,
  testID,
}: {
  label: string;
  options: readonly string[];
  testID: string;
}) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <View testID={testID} className="gap-1.5">
      <Text variant="label-strong" className="text-[13px]">
        {label}
      </Text>
      <View role="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-2">
        {options.map((o) => (
          <Chip key={o} label={o} selected={value === o} onPress={() => setValue(o)} />
        ))}
      </View>
    </View>
  );
}

function Body({ form, tournamentName }: { form: FormItem; tournamentName: string }) {
  const [mobile, setMobile] = useState('');
  const [partnerMobile, setPartnerMobile] = useState('');
  const [gender, setGender] = useState<string>(p.genders[0]);
  const [rules, setRules] = useState(false);
  const label = (name: string, state: string) =>
    state === 'optional' ? `${name} ${p.optional}` : name;
  return (
    <View className="gap-4">
      <Text variant="body" tone="muted">
        {p.intro(tournamentName || p.noTournamentName)}
      </Text>
      {form.fields
        .filter((f) => f.state !== 'off')
        .map((f) => {
          const name = label(oc.form.fieldNames[f.key], f.state);
          const id = `preview-field-${f.key}`;
          switch (f.key) {
            case 'mobile':
              return (
                <PhoneInput
                  key={f.key}
                  testID={id}
                  label={name}
                  value={mobile}
                  onChangeDigits={setMobile}
                  hint={p.mobileHint}
                />
              );
            case 'gender':
              return (
                <View key={f.key} testID={id} className="gap-1.5">
                  <Text variant="label-strong" className="text-[13px]">
                    {name}
                  </Text>
                  <Seg
                    accessibilityLabel={name}
                    value={gender}
                    onChange={setGender}
                    options={p.genders.map((g) => ({ value: g, label: g }))}
                  />
                </View>
              );
            case 'partner':
              return (
                <View key={f.key} testID={id} className="gap-3">
                  <Typed testID={`${id}-name`} label={p.partner} />
                  <PhoneInput
                    label={p.partnerMobile}
                    value={partnerMobile}
                    onChangeDigits={setPartnerMobile}
                  />
                </View>
              );
            case 'photo':
              return (
                <View key={f.key} testID={id} className="gap-1.5">
                  <Text variant="label-strong" className="text-[13px]">
                    {name}
                  </Text>
                  <View className="flex-row">
                    <Button label={p.photo} icon="plus" variant="secondary" size="sm" disabled />
                  </View>
                </View>
              );
            case 'rules':
              return (
                <Checkbox
                  key={f.key}
                  testID={id}
                  label={p.rules}
                  checked={rules}
                  onChange={setRules}
                />
              );
            default:
              return <Typed key={f.key} testID={id} label={name} />;
          }
        })}
      {form.questions.map((q) => {
        const name = q.isRequired ? q.label : `${q.label} ${p.optional}`;
        return q.answerType === 'list' ? (
          <Picked key={q.id} testID={`preview-q-${q.id}`} label={name} options={q.options} />
        ) : (
          <Typed key={q.id} testID={`preview-q-${q.id}`} label={name} />
        );
      })}
      <Text variant="meta" tone="muted">
        {p.payNote}
      </Text>
    </View>
  );
}

export function FormPreview({
  visible,
  onClose,
  form,
  tournamentName,
  fee,
}: {
  visible: boolean;
  onClose: () => void;
  form: FormItem;
  tournamentName: string;
  fee: string;
}) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={p.title}
      testID="form-preview"
      footer={<Button testID="preview-pay" label={p.pay(fee)} fullWidth disabled />}
    >
      {visible ? <Body form={form} tournamentName={tournamentName} /> : null}
    </Sheet>
  );
}
