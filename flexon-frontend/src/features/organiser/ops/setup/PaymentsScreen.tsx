/** ORG-053: the payment gateway: Razorpay, the account, the fee, GST invoices and where refunds are made. No key. */
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { Button, Icon, Tag, Text } from '@/ui';

import { Loadable } from '../parts';
import { SetupPage } from './SetupPage';

const pct = (bps: number) => String(bps / 100);

export function PaymentsScreen() {
  const router = useRouter();
  const setup = useApiQuery('setup', 'getPayments');
  const p = setup.data;
  const rows = p
    ? [
        { key: 'gateway', label: orgOps.payments.gateway, value: 'Razorpay', tag: p.isConnected ? orgOps.payments.connected : orgOps.payments.notConnected },
        { key: 'account', label: orgOps.payments.account, value: p.accountName },
        { key: 'fee', label: orgOps.payments.fee, value: orgOps.payments.feeLine(pct(p.feeBasisPoints)) },
        { key: 'invoices', label: orgOps.payments.invoices, value: orgOps.payments.invoicesLine(p.invoiceChannels.map((c) => orgOps.payments.channels[c]).join(' and ')) },
        { key: 'refunds', label: orgOps.payments.refunds, value: orgOps.payments.refundsLine },
      ]
    : [];
  return (
    <SetupPage title={orgOps.payments.title} testID="payments-screen">
      <Loadable isPending={setup.isPending} error={setup.error} onRetry={() => void setup.refetch()} loading={orgOps.setup.loading} failed={orgOps.setup.error}>
        {p ? (
          <View className="gap-5">
            <View role="status" className="flex-row items-start gap-3 bg-surface px-4 py-3" testID="payments-mode">
              <Icon name="info" size={20} tone="muted" />
              <Text variant="body" className="min-w-0 flex-1">
                {p.mode === 'demo' ? orgOps.payments.demo : p.mode === 'test' ? orgOps.payments.test : orgOps.payments.live}
              </Text>
            </View>
            <View className="border-t border-line">
              {rows.map((r) => (
                <View key={r.key} className="min-h-[56px] flex-row items-center gap-3 border-b border-line py-3" testID={`payments-${r.key}`}>
                  <Text variant="label" tone="muted" className="w-[120px]">
                    {r.label}
                  </Text>
                  <Text variant="body-strong" className="min-w-0 flex-1">
                    {r.value}
                  </Text>
                  {r.tag ? <Tag label={r.tag} tone={p.isConnected ? 'ok' : 'line'} /> : null}
                </View>
              ))}
            </View>
            <View className="self-start">
              <Button label={orgOps.payments.openRefunds} variant="outline" icon="arrow" onPress={() => router.navigate('/organiser/entries?tab=refunds')} testID="payments-open-refunds" />
            </View>
          </View>
        ) : null}
      </Loadable>
    </SetupPage>
  );
}
