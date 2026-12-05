/**
 * The Razorpay checkout as the mock plays it (L-14, NEW-025): UPI, card and net banking. UPI hands off to a
 * named UPI payment choice on phones and shows a QR to scan on desktop. Failure offers a retry on a new
 * order; a payment the bank has not answered shows "Confirming your payment" and is read again, never paid twice.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { entryCopy } from '@/copy/play-match';
import type { Order, Payment } from '@/contract';
import { formatInr } from '@/lib/money';
import { staticColors } from '@/theme';
import { Button, Field, Seg, Select, Sheet, Text } from '@/ui';

type Method = 'upi' | 'card' | 'netbanking';
type Phase = 'choose' | 'pending' | 'failed';

/** A phone, by its user agent: phones hand UPI off to an installed payment choice; desktops show a QR. */
function isPhone(): boolean {
  if (Platform.OS !== 'web') return true;
  return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/** A QR-style code drawn from the order id: the demo checkout has nothing to scan, the real one draws Razorpay's. */
function UpiQr({ seed, label }: { seed: string; label: string }) {
  const n = 25;
  const cells = useMemo(() => {
    let h = 2166136261;
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const out: [number, number][] = [];
    const finder = (x: number, y: number) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx = 0, fy = 0]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
    for (let y = 0; y < n; y += 1)
      for (let x = 0; x < n; x += 1) {
        h = Math.imul(h ^ (x * 31 + y), 16777619);
        if (!finder(x, y) && (h >>> 28) % 2 === 1) out.push([x, y]);
      }
    return out;
  }, [seed]);
  const finder = (x: number, y: number) => (
    <>
      <Rect x={x} y={y} width={7} height={7} fill={staticColors.ink} />
      <Rect x={x + 1} y={y + 1} width={5} height={5} fill={staticColors.paper} />
      <Rect x={x + 2} y={y + 2} width={3} height={3} fill={staticColors.ink} />
    </>
  );
  return (
    <View accessible role="img" accessibilityLabel={label} testID="upi-qr" className="self-center bg-paper p-3">
      <Svg width={200} height={200} viewBox={`0 0 ${n} ${n}`}>
        <Rect x={0} y={0} width={n} height={n} fill={staticColors.paper} />
        {cells.map(([x, y]) => (
          <Rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={staticColors.ink} />
        ))}
        {finder(0, 0)}
        {finder(n - 7, 0)}
        {finder(0, n - 7)}
      </Svg>
    </View>
  );
}

export type CheckoutProps = {
  order: Order;
  onPaid: (payment: Payment) => void;
  /** Closing the sheet without paying; the order is cancelled and the form behind keeps its data. */
  onDismiss: () => void;
  /** A failed order is closed: the next attempt needs a new one. */
  onNewOrder: (order: Order) => void;
};

export function Checkout({ order, onPaid, onDismiss, onNewOrder }: CheckoutProps) {
  const [method, setMethod] = useState<Method>('upi');
  const [phase, setPhase] = useState<Phase>('choose');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' });
  const [bank, setBank] = useState<string | null>(null);
  const [phone] = useState(isPhone);
  const pay = useApiMutation('payments', 'pay');
  const createOrder = useApiMutation('payments', 'createOrder');
  const cancelOrder = useApiMutation('payments', 'cancelOrder');
  const amount = formatInr(order.amountPaise);
  // While the bank has not answered, read the order again until it is paid; then `pay` answers its payment.
  const watched = useApiQuery('payments', 'getOrder', { orderId: order.id }, { enabled: false });
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const check = async (m: Method): Promise<boolean> => {
    const { data } = await watched.refetch();
    if (data?.status === 'paid') {
      await attempt(m);
      return true;
    }
    if (data && data.status !== 'created') {
      setPhase('failed');
      return true;
    }
    return false;
  };

  const attempt = async (m: Method): Promise<void> => {
    try {
      onPaid(await pay.mutateAsync({ orderId: order.id, method: m }));
    } catch (e) {
      const code = (e as ApiFailure).code;
      if (code !== 'payment_pending') return setPhase('failed');
      setPhase('pending');
      while (alive.current) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (!alive.current || (await check(m))) return;
      }
    }
  };

  const retry = async () => {
    try {
      onNewOrder(await createOrder.mutateAsync({ entryId: order.entryId }));
      setPhase('choose');
    } catch {
      setPhase('failed');
    }
  };

  const dismiss = () => {
    if (phase !== 'pending') void cancelOrder.mutateAsync({ orderId: order.id }).catch(() => undefined);
    onDismiss();
  };

  const cardOk = /^\d{12,19}$/.test(card.number.replace(/\s/g, '')) && /^\d{2}\/\d{2}$/.test(card.expiry) && /^\d{3,4}$/.test(card.cvv);

  return (
    <Sheet visible onClose={dismiss} title={entryCopy.checkoutTitle} variant="dialog" testID="checkout">
      <View className="mb-4 flex-row items-end justify-between border-b border-line pb-3">
        <View>
          <Text variant="meta" tone="muted">
            {entryCopy.amount}
          </Text>
          <Text variant="display-lg" testID="checkout-amount">
            {amount}
          </Text>
        </View>
        <Text variant="meta" tone="muted" className="max-w-[18ch] text-right">
          {entryCopy.checkoutDemo}
        </Text>
      </View>

      {phase === 'pending' ? (
        <View testID="checkout-pending" role="status" className="gap-3 py-4">
          <Text variant="card">{entryCopy.confirming}</Text>
          <Text variant="body" tone="muted">
            {entryCopy.confirmingNote}
          </Text>
          <View className="self-start">
            <Button label={entryCopy.checkAgain} variant="outline" size="sm" loading={watched.isFetching} onPress={() => void check(method)} testID="checkout-check" />
          </View>
        </View>
      ) : phase === 'failed' ? (
        <View testID="checkout-failed" className="gap-3 py-4">
          <Text role="alert" variant="body-strong" tone="live">
            {entryCopy.failed}
          </Text>
          <View className="flex-row gap-2.5">
            <Button label={entryCopy.payAgain} variant="primary" loading={createOrder.isPending} onPress={() => void retry()} testID="checkout-retry" />
            <Button label={entryCopy.close} variant="outline" onPress={dismiss} />
          </View>
        </View>
      ) : (
        <View className="gap-4">
          <Seg<Method>
            options={(['upi', 'card', 'netbanking'] as const).map((m) => ({ value: m, label: entryCopy.methods[m] }))}
            value={method}
            onChange={setMethod}
            accessibilityLabel={entryCopy.method}
            testID="checkout-method"
          />
          {method === 'upi' ? (
            phone ? (
              <View testID="upi-handoff" className="gap-2">
                {entryCopy.upiApps.map((app) => (
                  <Button key={app} label={entryCopy.upiHandOff(app)} variant="outline" fullWidth loading={pay.isPending} onPress={() => void attempt('upi')} testID={`upi-app-${app.replace(/\s/g, '').toLowerCase()}`} />
                ))}
              </View>
            ) : (
              <View testID="upi-desktop" className="gap-3">
                <UpiQr seed={order.id} label={entryCopy.upiQrLabel(amount)} />
                <Text variant="body-sm" tone="muted" className="text-center">
                  {`${entryCopy.upiQr}. ${amount}`}
                </Text>
                <Button label={entryCopy.upiPaid} variant="primary" fullWidth loading={pay.isPending} onPress={() => void attempt('upi')} testID="upi-paid" />
              </View>
            )
          ) : method === 'card' ? (
            <View testID="card-form" className="gap-3">
              <Field label={entryCopy.cardNumber} value={card.number} onChangeText={(v) => setCard({ ...card, number: v })} inputMode="numeric" autoComplete="cc-number" testID="card-number" />
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Field label={entryCopy.cardExpiry} value={card.expiry} onChangeText={(v) => setCard({ ...card, expiry: v })} autoComplete="cc-exp" testID="card-expiry" />
                </View>
                <View className="flex-1">
                  <Field label={entryCopy.cardCvv} value={card.cvv} onChangeText={(v) => setCard({ ...card, cvv: v })} inputMode="numeric" secureTextEntry autoComplete="cc-csc" testID="card-cvv" />
                </View>
              </View>
              <Button label={entryCopy.cardPay(amount)} variant="primary" fullWidth disabled={!cardOk} loading={pay.isPending} onPress={() => void attempt('card')} testID="card-pay" />
            </View>
          ) : (
            <View testID="bank-form" className="gap-3">
              <Select label={entryCopy.bank} options={entryCopy.banks.map((b) => ({ value: b, label: b }))} value={bank} onChange={setBank} testID="bank-select" />
              <Button label={entryCopy.bankPay(amount)} variant="primary" fullWidth disabled={!bank} loading={pay.isPending} onPress={() => void attempt('netbanking')} testID="bank-pay" />
            </View>
          )}
        </View>
      )}
    </Sheet>
  );
}
