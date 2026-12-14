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

/** A category the preview offers: its name, its fee ("₹1,400") and whether it is played in pairs. */
export type PreviewCategory = { key: string; name: string; fee: string; pair: boolean };

function Body({
  form,
  tournamentName,
  categories,
  chosen,
  onChoose,
}: {
  form: FormItem;
  tournamentName: string;
  categories: readonly PreviewCategory[];
  chosen: PreviewCategory | null;
  onChoose: (key: string) => void;
}) {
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
      {categories.length > 0 ? (
        <View testID="preview-categories" className="gap-1.5">
          <Text variant="label-strong" className="text-[13px]">
            {p.category}
          </Text>
          <View role="radiogroup" accessibilityLabel={p.category} className="flex-row flex-wrap gap-2">
            {categories.map((c) => (
              <Chip
                key={c.key}
                testID={`preview-category-${c.key}`}
                label={p.categoryOption(c.name, c.fee)}
                selected={chosen?.key === c.key}
                onPress={() => onChoose(c.key)}
              />
            ))}
          </View>
        </View>
      ) : null}
      {form.fields
        .filter((f) => f.state !== 'off')
        // The partner is asked only for a category played in pairs.
        .filter((f) => f.key !== 'partner' || !chosen || chosen.pair)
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
  categories = [],
}: {
  visible: boolean;
  onClose: () => void;
  form: FormItem;
  tournamentName: string;
  fee: string;
  categories?: readonly PreviewCategory[] | undefined;
}) {
  const [key, setKey] = useState<string | null>(null);
  const chosen = categories.find((c) => c.key === key) ?? categories[0] ?? null;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={p.title}
      testID="form-preview"
      footer={<Button testID="preview-pay" label={p.pay(chosen?.fee ?? fee)} fullWidth disabled />}
    >
      {visible ? <Body form={form} tournamentName={tournamentName} categories={categories} chosen={chosen} onChoose={setKey} /> : null}
    </Sheet>
  );
}
