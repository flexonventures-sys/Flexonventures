/**
 * Production: many categories at once. "Add many" makes every combination of who, singles or doubles, level and age
 * group; "Change all" sets the same limit, fee or format on every category; the format gallery (step 4) puts one
 * format of the library on every category.
 */
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { CATEGORY_FORMATS, type FormatId } from '@/contract';
import { builder as b } from '@/copy/builder';
import { formatCopy, formatsUi } from '@/copy/formats';
import { oc } from '@/copy/organiser-create';
import { sportNames } from '@/copy/sports';
import { sportOf } from '@/lib/sports';
import { Button, Chip, Field, Icon, Select, Sheet, Tag, Text, cx } from '@/ui';

import { combineCategories, newCategoryItem, withFormat, WHO, type Who } from './combine';
import type { CategoryItem, WizardDraft } from './draft';

const numeric = { inputMode: 'numeric', keyboardType: 'number-pad' } as const;
const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : null);

const Label = ({ text }: { text: string }) => (
  <Text variant="label-strong" className="text-[13px]">
    {text}
  </Text>
);

function toggled<T>(items: readonly T[], item: T): T[] {
  return items.includes(item) ? items.filter((x) => x !== item) : [...items, item];
}

export function ManyCategoriesSheet({ draft, onClose, onAdd }: { draft: WizardDraft; onClose: () => void; onAdd: (items: CategoryItem[]) => void }) {
  const pairsOnly = !sportOf(draft.sport).hasSingles;
  const [who, setWho] = useState<Who[]>([]);
  const [plays, setPlays] = useState<('singles' | 'doubles')[]>(pairsOnly ? ['doubles'] : []);
  const [levels, setLevels] = useState('');
  const [ages, setAges] = useState('');
  const [limit, setLimit] = useState('');
  const [fee, setFee] = useState('');
  const [out, setOut] = useState<string[]>([]);
  const made = useMemo(() => {
    const names = new Set(draft.categories.map((c) => c.name.trim().toLowerCase()));
    return combineCategories(who, plays, levels, ages).filter((c) => !names.has(c.name.toLowerCase()));
  }, [who, plays, levels, ages, draft.categories]);
  const kept = made.filter((c) => !out.includes(c.name));
  const bad = [limit, fee].some((x) => x.trim() && whole(x) === null) || (whole(limit) !== null && (Number(limit) < 1 || Number(limit) > 512));
  return (
    <Sheet
      visible
      onClose={onClose}
      title={b.many.title}
      testID="many-sheet"
      footer={
        <Button
          testID="many-add"
          label={b.many.add(kept.length)}
          fullWidth
          disabled={kept.length === 0 || bad}
          onPress={() => onAdd(kept.map((c, i) => newCategoryItem({ ...c, limit: limit.trim(), fee: fee.trim() }, draft.sport, i)))}
        />
      }
    >
      <View className="gap-4">
        <Text variant="body-sm" tone="muted">
          {b.many.intro}
        </Text>
        <View className="gap-1.5">
          <Label text={b.many.who} />
          <View className="flex-row flex-wrap gap-2">
            {WHO.map((w) => (
              <Chip key={w} testID={`many-who-${w}`} label={oc.categories.eligibility[w]} selected={who.includes(w)} tick onPress={() => setWho(toggled(who, w))} />
            ))}
          </View>
        </View>
        {pairsOnly ? null : (
          <View className="gap-1.5">
            <Label text={b.many.plays} />
            <View className="flex-row flex-wrap gap-2">
              {(['singles', 'doubles'] as const).map((p) => (
                <Chip key={p} testID={`many-plays-${p}`} label={formatsUi[p]} selected={plays.includes(p)} tick onPress={() => setPlays(toggled(plays, p))} />
              ))}
            </View>
          </View>
        )}
        <Field testID="many-levels" label={b.many.levels} hint={b.many.levelsHint} value={levels} onChangeText={setLevels} maxLength={300} />
        <Field testID="many-ages" label={b.many.ages} hint={b.many.agesHint} value={ages} onChangeText={setAges} maxLength={200} />
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Field testID="many-limit" label={b.many.limit} hint={oc.categories.limitHint} value={limit} onChangeText={setLimit} maxLength={3} {...numeric} />
          </View>
          <View className="flex-1">
            <Field testID="many-fee" label={b.many.fee} value={fee} onChangeText={setFee} maxLength={7} {...numeric} />
          </View>
        </View>
        {bad ? (
          <Text role="alert" variant="label" tone="live">
            {b.all.bad}
          </Text>
        ) : null}
        <View className="gap-2">
          <Text variant="label-strong" testID="many-count" role="status">
            {b.many.made(kept.length)}
          </Text>
          <View className="flex-row flex-wrap gap-2" testID="many-list">
            {made.map((c) => (
              <Chip key={c.name} label={c.name} selected={!out.includes(c.name)} tick onPress={() => setOut(toggled(out, c.name))} />
            ))}
          </View>
        </View>
      </View>
    </Sheet>
  );
}

export function ChangeAllSheet({ draft, onClose, onApply }: { draft: WizardDraft; onClose: () => void; onApply: (change: (c: CategoryItem) => CategoryItem) => void }) {
  const [limit, setLimit] = useState('');
  const [min, setMin] = useState('');
  const [fee, setFee] = useState('');
  const [format, setFormat] = useState<string>('keep');
  const bad = [limit, min, fee].some((x) => x.trim() && whole(x) === null);
  const nothing = !limit.trim() && !min.trim() && !fee.trim() && format === 'keep';
  const picked = CATEGORY_FORMATS.find((f) => f.id === format)?.id ?? null;
  return (
    <Sheet
      visible
      onClose={onClose}
      title={b.all.title}
      variant="dialog"
      testID="all-sheet"
      footer={
        <Button
          testID="all-apply"
          label={b.all.apply(draft.categories.filter((c) => c.isOffered).length)}
          fullWidth
          disabled={bad || nothing}
          onPress={() =>
            onApply((c) => ({
              ...(format === 'keep' ? c : withFormat(c, picked)),
              ...(limit.trim() ? { limit: limit.trim() } : {}),
              ...(min.trim() ? { minEntries: min.trim() } : {}),
              ...(fee.trim() ? { fee: fee.trim() } : {}),
            }))
          }
        />
      }
    >
      <View className="gap-4">
        <Text variant="body-sm" tone="muted">
          {b.all.intro}
        </Text>
        <View className="flex-row flex-wrap items-end gap-2.5">
          <View className="min-w-[96px] flex-1">
            <Field testID="all-limit" label={b.all.limit} value={limit} onChangeText={setLimit} maxLength={3} {...numeric} />
          </View>
          <View className="min-w-[96px] flex-1">
            <Field testID="all-min" label={b.all.min} value={min} onChangeText={setMin} maxLength={3} {...numeric} />
          </View>
          <View className="min-w-[96px] flex-1">
            <Field testID="all-fee" label={b.all.fee} value={fee} onChangeText={setFee} maxLength={7} {...numeric} />
          </View>
        </View>
        <Select<string>
          testID="all-format"
          label={b.all.format}
          value={format}
          onChange={setFormat}
          options={[{ value: 'keep', label: b.all.keep }, { value: 'tournament', label: formatsUi.tournament }, ...CATEGORY_FORMATS.map((f) => ({ value: f.id as string, label: formatCopy[f.id].name }))]}
        />
        {bad ? (
          <Text role="alert" variant="label" tone="live">
            {b.all.bad}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

/** The formats the stage control already offers. */
const STAGE_FORMATS: readonly FormatId[] = ['round_robin', 'single_elim', 'pools_single_elim'];
const SHOWN = 6;

/** The Format Library for every category at once: the sport's popular formats first, all of them one tap away. */
export function FormatGallery({ draft, update }: { draft: WizardDraft; update: (change: (d: WizardDraft) => WizardDraft) => void }) {
  const [all, setAll] = useState(false);
  const popular = sportOf(draft.sport).formats;
  const place = (id: FormatId) => (popular.includes(id) ? popular.indexOf(id) : 99);
  const formats = CATEGORY_FORMATS.filter((f) => !STAGE_FORMATS.includes(f.id)).sort((x, y) => place(x.id) - place(y.id));
  const on = draft.categories.filter((c) => c.isOffered);
  const used = on.length > 0 && on.every((c) => c.formatId === on[0]?.formatId) ? (on[0]?.formatId ?? null) : null;
  if (on.length === 0) return null;
  const shown = all ? formats : formats.filter((f, i) => i < SHOWN || f.id === used);
  const pick = (formatId: FormatId | null) => update((d) => ({ ...d, categories: d.categories.map((c) => (c.isOffered ? withFormat(c, formatId) : c)) }));
  return (
    <View testID="format-gallery" className="gap-2.5">
      <View>
        <Label text={b.formats.title(sportNames[draft.sport].toLowerCase())} />
        <Text variant="body-sm" tone="muted">
          {b.formats.intro}
        </Text>
      </View>
      <View role="radiogroup" accessibilityLabel={b.formats.title(sportNames[draft.sport].toLowerCase())} className="flex-row flex-wrap gap-2.5">
        {shown.map((f) => {
          const selected = used === f.id;
          return (
            <Pressable
              key={f.id}
              role="radio"
              aria-checked={selected}
              accessibilityLabel={`${formatCopy[f.id].name}. ${formatCopy[f.id].detail}`}
              testID={`format-card-${f.id}`}
              onPress={() => pick(selected ? null : f.id)}
              className={cx('min-w-[240px] flex-1 basis-[46%] rounded-tile border-control p-3.5', selected ? 'border-text bg-surface' : 'border-line bg-bg')}
            >
              <View className="mb-1 flex-row items-center justify-between gap-2">
                <Text variant="body-strong" className="min-w-0 flex-1">
                  {formatCopy[f.id].name}
                </Text>
                {selected ? <Icon name="tick" size={18} tone="ok" /> : popular.includes(f.id) ? <Tag label={b.formats.popular} tone="line" /> : null}
              </View>
              <Text variant="body-sm" tone="muted">
                {formatCopy[f.id].detail}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View className="flex-row flex-wrap items-center gap-2">
        <Button testID="format-gallery-all" label={all ? b.formats.showLess : b.formats.showAll(formats.length)} size="sm" variant="ghost" onPress={() => setAll(!all)} />
        {used ? <Button testID="format-gallery-back" label={b.formats.back} size="sm" variant="ghost" onPress={() => pick(null)} /> : null}
      </View>
    </View>
  );
}
