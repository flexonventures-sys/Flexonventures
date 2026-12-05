/** ORG-051: one YouTube live link for each court; a link that is not YouTube is refused and nothing is saved. */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { Button, Field, Text } from '@/ui';

import { Loadable, useNotice } from '../parts';
import { SetupPage } from './SetupPage';

const YOUTUBE = /^https:\/\/((www|m)\.)?(youtube\.com|youtu\.be)\//;

export function StreamsScreen() {
  const courts = useApiQuery('setup', 'listCourts');
  const save = useApiMutation('setup', 'updateStreams');
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const notice = useNotice();
  const list = courts.data ?? [];
  const valueOf = (n: number, saved: string | null) => edits[n] ?? saved ?? '';

  const go = async () => {
    setFormError(null);
    const streams = list.map((c) => ({ court: c.number, url: valueOf(c.number, c.streamUrl).trim() }));
    const bad: Record<number, string> = {};
    for (const s of streams) if (s.url && !YOUTUBE.test(s.url)) bad[s.court] = orgOps.streams.invalid;
    setErrors(bad);
    if (Object.keys(bad).length) return;
    try {
      await save.mutateAsync({ streams: streams.map((s) => ({ court: s.court, streamUrl: s.url || null })) });
      notice.show(orgOps.streams.saved);
    } catch (e) {
      setFormError((e as ApiFailure).code === 'validation' ? orgOps.streams.invalid : (e as ApiFailure).message);
    }
  };

  return (
    <View className="flex-1">
      <SetupPage title={orgOps.streams.title} lead={orgOps.streams.lead} testID="streams-screen">
        <Loadable isPending={courts.isPending} error={courts.error} onRetry={() => void courts.refetch()} loading={orgOps.setup.loading} failed={orgOps.setup.error}>
          <View className="gap-4">
            {list.map((c) => (
              <Field
                key={c.number}
                label={orgOps.streams.field(c.number)}
                value={valueOf(c.number, c.streamUrl)}
                onChangeText={(t) => setEdits((e) => ({ ...e, [c.number]: t }))}
                placeholder={orgOps.streams.placeholder}
                error={errors[c.number]}
                inputMode="url"
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
                testID={`stream-${c.number}`}
              />
            ))}
            {formError ? (
              <Text variant="label" tone="live" role="alert">
                {formError}
              </Text>
            ) : null}
            <View className="self-start">
              <Button label={orgOps.streams.save} loading={save.isPending} onPress={() => void go()} testID="streams-save" />
            </View>
          </View>
        </Loadable>
      </SetupPage>
      {notice.view}
    </View>
  );
}
