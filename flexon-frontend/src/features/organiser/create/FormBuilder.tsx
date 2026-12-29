/**
 * ORG-017 to ORG-020, ORG-027: the registration form builder. Each field Required, Optional or Not asked (the
 * locked ones always required), the organiser's own questions, the entry controls and the preview sheet.
 * Wizard step 5 and the Registration tab use it alike.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { onlinePayments } from '@/api/capabilities';
import type { TournamentType } from '@/contract';
import { easy } from '@/copy/builder-easy';
import { oc } from '@/copy/organiser-create';
import { Button, Checkbox, DateField, Field, Seg, Select, Sheet, Tag, Text } from '@/ui';

import { useFormErrors } from '../errors';

import type { FormItem, QuestionItem } from './draft';
import { FormPreview, type PreviewCategory } from './FormPreview';
import { Fold, MoreOptions, Note } from './parts';

type FieldState = FormItem['fields'][number]['state'];

function QuestionSheet({
  visible,
  onClose,
  onAdd,
}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (q: QuestionItem) => void;
}) {
  const [label, setLabel] = useState('');
  const [answerType, setAnswerType] = useState<'short' | 'list'>('short');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [isRequired, setRequired] = useState(false);
  const [errors, setErrors, clearError] = useFormErrors<'label' | 'options'>();

  const reset = () => {
    setLabel('');
    setAnswerType('short');
    setOptions(['', '']);
    setRequired(false);
    setErrors({});
  };
  const add = () => {
    const filled = options.map((o) => o.trim()).filter(Boolean);
    const next = {
      label: label.trim() ? undefined : oc.form.questionErrors.empty,
      options:
        answerType === 'list' && filled.length < 2 ? oc.form.questionErrors.options : undefined,
    };
    setErrors(next);
    if (next.label || next.options) return;
    onAdd({
      id: `q-${Date.now().toString(36)}`,
      label: label.trim(),
      answerType,
      options: answerType === 'list' ? filled : [],
      isRequired,
    });
    reset();
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        reset();
        onClose();
      }}
      title={oc.form.questionSheet}
      testID="question-sheet"
      footer={
        <Button testID="question-add" label={oc.form.addQuestionAction} fullWidth onPress={add} />
      }
    >
      <View className="gap-4">
        <Field
          testID="question-label"
          label={oc.form.question}
          value={label}
          onChangeText={(text) => {
            setLabel(text);
            clearError('label');
          }}
          error={errors.label}
          placeholder={oc.form.questionPlaceholder}
        />
        <View className="gap-1.5">
          <Text variant="label-strong" className="text-[13px]">
            {oc.form.answerType}
          </Text>
          <Seg
            testID="question-type"
            accessibilityLabel={oc.form.answerType}
            value={answerType}
            onChange={(type) => {
              setAnswerType(type);
              clearError('options');
            }}
            options={[
              { value: 'short', label: oc.form.answerTypes.short },
              { value: 'list', label: oc.form.answerTypes.list },
            ]}
          />
        </View>
        {answerType === 'list' ? (
          <View className="gap-3">
            {options.map((option, i) => (
              <Field
                key={i}
                testID={`question-option-${i}`}
                label={oc.form.option(i + 1)}
                value={option}
                onChangeText={(text) => {
                  setOptions((list) => list.map((o, j) => (j === i ? text : o)));
                  clearError('options');
                }}
              />
            ))}
            {errors.options ? (
              <Note text={errors.options} tone="live" testID="question-options-error" />
            ) : null}
            <View className="flex-row">
              <Button
                label={oc.form.addOption}
                icon="plus"
                variant="ghost"
                size="sm"
                disabled={options.length >= 20}
                onPress={() => setOptions((list) => [...list, ''])}
              />
            </View>
          </View>
        ) : null}
        <Checkbox label={oc.form.mustAnswer} checked={isRequired} onChange={setRequired} />
      </View>
    </Sheet>
  );
}

export type FormBuilderProps = {
  type: TournamentType;
  value: FormItem;
  onChange: (next: FormItem) => void;
  errors?: { opensOn?: string; closesOn?: string };
  /** For the preview: the tournament's name and the first category's fee ("₹1,400"). */
  tournamentName: string;
  fee: string;
  /** A doubles category is offered: partner requests can be switched on. Absent: as the type says. */
  hasPairs?: boolean;
  /** For the preview: the categories a player picks from, each with its own fee. */
  categories?: readonly PreviewCategory[];
  /** The first playing day: entries close by it. */
  lastDay?: string;
};

export function FormBuilder({
  type,
  value,
  onChange,
  errors = {},
  tournamentName,
  fee,
  hasPairs,
  categories,
  lastDay,
}: FormBuilderProps) {
  const [asking, setAsking] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const f = oc.form;
  const controls = value.controls;
  const setControls = (patch: Partial<FormItem['controls']>) =>
    onChange({ ...value, controls: { ...controls, ...patch } });
  const setState = (key: string, state: FieldState) =>
    onChange({
      ...value,
      fields: value.fields.map((x) => (x.key === key && !x.isLocked ? { ...x, state } : x)),
    });

  const count = (state: FieldState) => value.fields.filter((x) => x.state === state).length;

  return (
    <View testID="form-builder">
      <View className="gap-4 pt-2">
        <View className="gap-4 md:flex-row">
          <View className="md:flex-1">
            <DateField
              testID="controls-opens"
              label={f.opens}
              value={controls.opensOn}
              onChange={(opensOn) => setControls({ opensOn })}
              error={errors.opensOn}
            />
          </View>
          <View className="md:flex-1">
            <DateField
              testID="controls-closes"
              label={f.closes}
              value={controls.closesOn}
              max={lastDay || undefined}
              onChange={(closesOn) => setControls({ closesOn })}
              error={errors.closesOn}
            />
          </View>
        </View>
        <View className="gap-1.5">
          <Text variant="label-strong" className="text-[13px]">
            {f.approval}
          </Text>
          <Seg
            testID="controls-approval"
            accessibilityLabel={f.approval}
            value={controls.approval}
            onChange={(approval) => setControls({ approval })}
            options={[
              { value: 'auto', label: f.approvals.auto },
              { value: 'manual', label: f.approvals.manual },
            ]}
          />
        </View>
      </View>
      <MoreOptions testID="form-more">
        <Fold testID="form-fields-fold" title={easy.form.fields} summary={easy.form.fieldsLine(count('required'), count('optional'), count('off'))}>
      <Text variant="body-sm" tone="muted" className="mb-1">
        {f.fieldsNote}
      </Text>
      <View role="list">
        {value.fields.map((field) => {
          const name = f.fieldNames[field.key];
          return (
            <View
              key={field.key}
              role="listitem"
              testID={`field-${field.key}`}
              className="gap-2 border-b border-line py-3 md:flex-row md:items-center md:justify-between"
            >
              <Text variant="body" className="md:flex-1">
                {name}
              </Text>
              {field.isLocked ? (
                <View className="flex-row">
                  <Tag label={f.always} tone="line" testID={`field-${field.key}-locked`} />
                </View>
              ) : (
                <View className="md:w-[360px]">
                  <Seg
                    testID={`field-${field.key}-state`}
                    accessibilityLabel={f.stateOf(name)}
                    value={field.state}
                    onChange={(state) => setState(field.key, state)}
                    options={[
                      { value: 'required', label: f.states.required },
                      { value: 'optional', label: f.states.optional },
                      { value: 'off', label: f.states.off },
                    ]}
                  />
                </View>
              )}
            </View>
          );
        })}
      </View>
        </Fold>
        <Fold testID="form-questions-fold" title={easy.form.questions} summary={value.questions.length > 0 ? easy.form.questionsLine(value.questions.length) : easy.form.questionsNone}>
      <Text variant="body-sm" tone="muted" className="mb-1">
        {value.questions.length === 0 ? f.noQuestions : f.questionsNote}
      </Text>
      <View role="list" testID="questions">
        {value.questions.map((q) => (
          <View
            key={q.id}
            role="listitem"
            testID={`question-${q.id}`}
            className="flex-row items-center gap-3 border-b border-line py-3"
          >
            <View className="min-w-0 flex-1">
              <Text variant="body">{q.label}</Text>
              <Text variant="meta" tone="muted">
                {`${f.yourQuestion}. ${q.answerType === 'list' ? f.listOf(q.options.join(', ')) : f.shortAnswer}`}
              </Text>
            </View>
            <Button
              label={f.remove}
              accessibilityLabel={f.removeQuestion(q.label)}
              variant="secondary"
              size="sm"
              onPress={() =>
                onChange({ ...value, questions: value.questions.filter((x) => x.id !== q.id) })
              }
            />
          </View>
        ))}
      </View>
      <View className="mt-3 flex-row">
        <Button
          testID="question-open"
          label={f.addQuestion}
          icon="plus"
          variant="secondary"
          onPress={() => setAsking(true)}
        />
      </View>
        </Fold>
        <Fold testID="form-rest-fold" title={easy.form.rest} summary={[f.fullOptions[controls.whenFull], f.refundOptions[controls.refundPolicy]].join('. ')}>
        <View className="gap-1.5">
          <Text variant="label-strong" className="text-[13px]">
            {f.whenFull}
          </Text>
          <Seg
            testID="controls-full"
            accessibilityLabel={f.whenFull}
            value={controls.whenFull}
            onChange={(whenFull) => setControls({ whenFull })}
            options={[
              { value: 'waitlist', label: f.fullOptions.waitlist },
              { value: 'close', label: f.fullOptions.close },
            ]}
          />
        </View>
        <Checkbox
          testID="controls-fee"
          label={f.collectsFee}
          detail={onlinePayments ? f.collectsFeeDetail : f.collectsFeeLater}
          checked={onlinePayments && controls.collectsFee}
          disabled={!onlinePayments}
          onChange={(collectsFee) => setControls({ collectsFee })}
        />
        {(hasPairs ?? type === 'doubles') ? (
          <Checkbox
            testID="controls-partner"
            label={f.partnerRequests}
            detail={f.partnerRequestsDetail}
            checked={controls.allowsPartnerRequests}
            onChange={(allowsPartnerRequests) => setControls({ allowsPartnerRequests })}
          />
        ) : null}
        <Select
          testID="controls-refunds"
          label={f.refunds}
          value={controls.refundPolicy}
          onChange={(refundPolicy) => setControls({ refundPolicy })}
          options={(['until_close', 'organiser_decides', 'none'] as const).map((v) => ({
            value: v,
            label: f.refundOptions[v],
          }))}
        />
        </Fold>
      </MoreOptions>
      <View className="mt-4">
        <Button
          testID="preview-open"
          label={f.preview}
          variant="secondary"
          fullWidth
          onPress={() => setPreviewing(true)}
        />
      </View>

      <QuestionSheet
        visible={asking}
        onClose={() => setAsking(false)}
        onAdd={(q) => onChange({ ...value, questions: [...value.questions, q] })}
      />
      <FormPreview
        visible={previewing}
        onClose={() => setPreviewing(false)}
        form={value}
        tournamentName={tournamentName}
        fee={fee}
        categories={categories}
      />
    </View>
  );
}
