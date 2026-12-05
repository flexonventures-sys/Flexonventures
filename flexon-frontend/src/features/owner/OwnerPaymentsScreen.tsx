/**
 * Payments (OWN-015, OWN-016): the team fee with the Razorpay checkout the entry flow uses (UPI, card, net
 * banking; failure offers a retry; closing it charges nothing), and the receipts with the GST invoice. A receipt
 * or invoice opens from the URL (`?receipt=`, `?invoice=`), read through the API, so another team's is refused.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery } from '@/api/hooks';
import { owner } from '@/copy/owner';
import type { Order } from '@/contract';
import { InvoiceSheet } from '@/features/play/account/PaperSheets';
import { Checkout } from '@/features/play/entry/Checkout';
import { formatDate } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { Button, Empty, Screen, SectionHead, Tag, Text, Toast, ToastLayer, useHydrated } from '@/ui';

import { OwnerReceiptSheet } from './OwnerReceiptSheet';
import { OwnerGate } from './OwnerShell';
import { Failed, Loading, PageTitle } from './parts';
import { useOwnerTeam } from './useOwner';

export function OwnerPaymentsScreen() {
  return (
    <OwnerGate>
      <PaymentsView />
    </OwnerGate>
  );
}

function PaymentsView() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ receipt?: string; invoice?: string }>();
  const receipt = hydrated && typeof params.receipt === 'string' ? params.receipt : null;
  const invoice = hydrated && typeof params.invoice === 'string' ? params.invoice : null;
  const { teamId, team, tournament } = useOwnerTeam();
  const payments = useApiQuery('payments', 'list', { limit: 50 }, { enabled: teamId !== null });
  const createOrder = useApiMutation('payments', 'createOrder');
  const [order, setOrder] = useState<Order | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'live' } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const close = () => router.setParams({ receipt: undefined, invoice: undefined });

  if (!teamId || team.isPending || payments.isPending) {
    return (
      <Screen testID="owner-payments" className="pb-16">
        <PageTitle title={owner.payments.title} />
        <Loading rows={3} />
      </Screen>
    );
  }
  if (team.isError || payments.isError) {
    return (
      <Screen testID="owner-payments" className="pb-16">
        <PageTitle title={owner.payments.title} />
        <Failed
          error={team.error ?? payments.error}
          onRetry={() => void Promise.all([team.refetch(), payments.refetch()])}
        />
      </Screen>
    );
  }

  const t = team.data;
  const fee = tournament.data?.categories[0]?.feePaise ?? 0;
  const amount = formatInr(fee, { wholeRupees: true });
  const state = t.feeState;
  const list = payments.data.items.filter((p) => p.entryId === t.entryId);

  const pay = async () => {
    try {
      setOrder(await createOrder.mutateAsync({ entryId: t.entryId }));
    } catch {
      setToast({ message: owner.payments.failed, tone: 'live' });
    }
  };

  return (
    <View className="flex-1">
      <Screen testID="owner-payments" className="pb-16">
        <PageTitle title={owner.payments.title} sub={owner.payments.sub} />
        <View className="lg:flex-row lg:items-start lg:gap-12">
          <View testID="fee-card" className="w-full rounded-tile bg-slab p-5 lg:w-[440px]">
            <View className="flex-row items-center justify-between gap-3">
              <Text variant="overline" tone="on-slab-muted">
                {owner.payments.fee}
              </Text>
              {state ? (
                <Tag
                  label={owner.payments.state[state]}
                  tone={state === 'paid' ? 'ok' : state === 'overdue' ? 'live' : 'open'}
                  testID="fee-state"
                />
              ) : null}
            </View>
            <Text variant="display-xl" tone="on-slab" className="mt-2" testID="fee-amount">
              {state ? amount : '–'}
            </Text>
            <Text variant="body-sm" tone="on-slab-muted" className="mt-1">
              {[tournament.data?.name, t.name].filter(Boolean).join(', ')}
            </Text>
            <Text variant="body-sm" tone="on-slab-muted" className="mt-3" testID="fee-note">
              {state === null
                ? owner.payments.none
                : state === 'paid'
                  ? owner.payments.paidNote
                  : owner.payments.dueNote}
            </Text>
            {state === 'due' || state === 'overdue' ? (
              <View className="mt-4">
                <Button
                  label={owner.payments.pay(amount)}
                  variant="yellow"
                  fullWidth
                  loading={createOrder.isPending}
                  onPress={() => void pay()}
                  testID="fee-pay"
                />
              </View>
            ) : null}
          </View>

          <View className="mt-8 min-w-0 flex-1 lg:mt-0">
            <SectionHead title={owner.payments.receipts} />
            {list.length === 0 ? (
              <Empty icon="money" message={owner.payments.noReceipts} testID="receipts-none" />
            ) : (
              <View className="border-t border-line" testID="receipts">
                {list.map((p) => (
                  <View
                    key={p.id}
                    testID={`receipt-row-${p.id}`}
                    className="gap-2.5 border-b border-line-soft py-3.5 md:flex-row md:items-center"
                  >
                    <View className="min-w-0 flex-1">
                      <View className="flex-row items-baseline justify-between gap-3">
                        <Text variant="body-strong">{p.receiptNumber}</Text>
                        <Text variant="display-sm" testID={`receipt-amount-${p.id}`}>
                          {formatInr(p.amountPaise, { wholeRupees: true })}
                        </Text>
                      </View>
                      <Text variant="meta" tone="muted" testID={`receipt-line-${p.id}`}>
                        {owner.payments.line(
                          formatDate(p.paidAt, { year: true }),
                          owner.payments.methods[p.method],
                        )}
                      </Text>
                    </View>
                    <View className="flex-row gap-2">
                      <Button
                        label={owner.payments.receipt}
                        variant="secondary"
                        size="sm"
                        accessibilityLabel={owner.payments.open(
                          owner.payments.receipt,
                          p.receiptNumber,
                        )}
                        onPress={() => router.setParams({ receipt: p.id })}
                        testID={`receipt-open-${p.id}`}
                      />
                      <Button
                        label={owner.payments.invoice}
                        variant="secondary"
                        size="sm"
                        accessibilityLabel={owner.payments.open(
                          owner.payments.invoice,
                          p.invoiceNumber,
                        )}
                        onPress={() => router.setParams({ invoice: p.id })}
                        testID={`invoice-open-${p.id}`}
                      />
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
        {receipt ? <OwnerReceiptSheet paymentId={receipt} onClose={close} /> : null}
        {invoice ? <InvoiceSheet paymentId={invoice} onClose={close} /> : null}
        {order ? (
          <Checkout
            order={order}
            onPaid={() => {
              setOrder(null);
              setToast({ message: owner.payments.paid, tone: 'ok' });
              void team.refetch();
              void payments.refetch();
            }}
            onDismiss={() => setOrder(null)}
            onNewOrder={setOrder}
          />
        ) : null}
      </Screen>
      {toast ? (
        <ToastLayer>
          <Toast
            message={toast.message}
            tone={toast.tone}
            onDismiss={() => setToast(null)}
            testID="payments-toast"
          />
        </ToastLayer>
      ) : null}
    </View>
  );
}
