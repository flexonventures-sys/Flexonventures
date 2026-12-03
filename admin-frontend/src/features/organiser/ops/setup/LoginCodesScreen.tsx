/** ORG-052: how players get their login code (C-21): email, WhatsApp and SMS, each with its cost; one stays on. */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatInr } from '@/lib/money';
import { Button, Switch, Text } from '@/ui';

import { Loadable, useNotice } from '../parts';
import { SetupPage } from './SetupPage';

type Channel = 'email' | 'whatsapp' | 'sms';

export function LoginCodesScreen() {
  const settings = useApiQuery('setup', 'getLoginCodes');
  const save = useApiMutation('setup', 'updateLoginCodes');
  const [edits, setEdits] = useState<Partial<Record<Channel, boolean>>>({});
  const [error, setError] = useState<string | null>(null);
  const notice = useNotice();
  const channels = settings.data?.channels ?? [];
  const isOn = (c: Channel, saved: boolean) => edits[c] ?? saved;

  const go = async () => {
    setError(null);
    const next = channels.map((c) => ({ channel: c.channel, isOn: isOn(c.channel, c.isOn) }));
    if (!next.some((c) => c.isOn)) return setError(orgOps.logins.oneOn);
    try {
      await save.mutateAsync({ channels: next });
      notice.show(orgOps.logins.saved);
    } catch (e) {
      setError((e as ApiFailure).code === 'validation' ? orgOps.logins.oneOn : (e as ApiFailure).message);
    }
  };

  return (
    <View className="flex-1">
      <SetupPage title={orgOps.logins.title} lead={orgOps.logins.lead} testID="logins-screen">
        <Loadable isPending={settings.isPending} error={settings.error} onRetry={() => void settings.refetch()} loading={orgOps.setup.loading} failed={orgOps.setup.error}>
          <View className="border-t border-line">
            {channels.map((c) => (
              <View key={c.channel} className="border-b border-line py-2" testID={`login-${c.channel}`}>
                <Switch
                  label={orgOps.logins.names[c.channel]}
                  detail={`${orgOps.logins.cost(formatInr(c.costMinPaise), formatInr(c.costMaxPaise))}. ${orgOps.logins.needs[c.requirement]}`}
                  value={isOn(c.channel, c.isOn)}
                  onChange={(v) => setEdits((e) => ({ ...e, [c.channel]: v }))}
                  testID={`switch-${c.channel}`}
                />
              </View>
            ))}
          </View>
          {error ? (
            <Text variant="label" tone="live" role="alert" className="mt-3" testID="logins-error">
              {error}
            </Text>
          ) : null}
          <View className="mt-4 self-start">
            <Button label={orgOps.logins.save} loading={save.isPending} onPress={() => void go()} testID="logins-save" />
          </View>
        </Loadable>
      </SetupPage>
      {notice.view}
    </View>
  );
}
