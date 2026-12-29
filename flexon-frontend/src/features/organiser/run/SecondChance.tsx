/**
 * Production: the second chance on the Draw tab. When every group match is over, the organiser ticks who comes back
 * and paid; one button makes the bracket and puts its matches on free courts.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery } from '@/api/hooks';
import { secondChance as copy } from '@/copy/second-chance';
import { formatInr } from '@/lib/category-format';
import { Button, Checkbox, Text } from '@/ui';

import { Failed, Loading, Note, groupName, reasonOf, type CategoryView } from './shared';

export function SecondChance({ category, onMade }: { category: CategoryView; onMade: (categoryId: string, name: string) => void }) {
  const state = useApiQuery('draw', 'getSecondChance', { categoryId: category.id });
  const make = useApiMutation('draw', 'makeSecondChance');
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const rules = category.reEntry;
  if (!rules) return null;
  const least = Math.max(2, rules.groupCount * 2);
  return (
    <View className="mt-8 border-t border-line pt-5" testID="second-chance">
      <Text variant="section" heading={3}>
        {copy.title}
      </Text>
      <Text variant="body-sm" tone="muted" className="mb-3 mt-1">
        {copy.line(rules.places, formatInr(rules.feePaise), rules.feePaise > 0)}
      </Text>
      {state.isPending ? <Loading rows={2} /> : null}
      {state.isError ? <Failed error={state.error} onRetry={() => void state.refetch()} /> : null}
      {state.data?.madeCategoryId ? <Note>{copy.made}</Note> : null}
      {state.data && !state.data.madeCategoryId && !state.data.isReady ? <Note>{copy.waiting}</Note> : null}
      {state.data && !state.data.madeCategoryId && state.data.isReady ? (
        <View className="gap-1">
          <Text variant="label-strong">{copy.pick}</Text>
          {state.data.candidates.map((c) => {
            const on = picked.includes(c.entryId);
            return (
              <Checkbox
                key={c.entryId}
                testID={`second-chance-${c.entryId}`}
                label={c.name}
                detail={copy.place(groupName(c.group), c.rank)}
                checked={on}
                onChange={() => setPicked(on ? picked.filter((id) => id !== c.entryId) : [...picked, c.entryId])}
              />
            );
          })}
          <Text variant="body-sm" tone="muted" role="status" className="mt-2" testID="second-chance-count">
            {copy.count(picked.length, rules.places, least)}
          </Text>
          <View className="mt-2 flex-row">
            <Button
              testID="second-chance-make"
              label={copy.make}
              variant="primary"
              loading={make.isPending}
              disabled={picked.length < least || picked.length > rules.places}
              onPress={() => {
                setError(null);
                make.mutate({ categoryId: category.id, entryIds: picked }, { onSuccess: (r) => onMade(r.categoryId, copy.done(r.matchCount)), onError: (e) => setError(reasonOf(e)) });
              }}
            />
          </View>
          {error ? (
            <Text role="alert" variant="label" tone="live" testID="second-chance-error">
              {error}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
