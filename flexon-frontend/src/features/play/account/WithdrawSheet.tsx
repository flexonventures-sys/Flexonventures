/** Withdraw an entry (PLAY-040): the confirmation states the refund the tournament's policy gives now. */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { meCopy } from '@/copy/play-match';
import type { EntryView } from '@/contract';
import { formatInr } from '@/lib/money';
import { Button, Sheet, Text } from '@/ui';

export function WithdrawSheet({ entry, onClose }: { entry: EntryView; onClose: () => void }) {
  const quote = useApiQuery('payments', 'getRefundQuote', { entryId: entry.id });
  const withdraw = useApiMutation('entries', 'withdraw');
  const [askedTwice, setAskedTwice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = quote.data;
  const nothingBack = !q || q.paymentId === null || q.mode === 'none';
  const needsSecondAsk = q?.mode === 'none' && q.paymentId !== null && !askedTwice;

  const line = !q ? null : q.paymentId === null ? meCopy.refundUnpaid : q.mode === 'full' ? meCopy.refundFull(formatInr(q.duePaise)) : q.mode === 'organiser_decides' ? meCopy.refundDecides : meCopy.refundNone;

  const confirm = async () => {
    if (needsSecondAsk) return setAskedTwice(true);
    setError(null);
    try {
      await withdraw.mutateAsync({ entryId: entry.id });
      onClose();
    } catch (e) {
      setError((e as ApiFailure).message);
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={meCopy.withdrawTitle}
      variant="dialog"
      testID="withdraw-sheet"
      footer={
        <View className="flex-row flex-wrap gap-2.5">
          <Button label={askedTwice ? meCopy.yesWithdraw : meCopy.confirmWithdraw} variant="danger" loading={withdraw.isPending} disabled={!q} onPress={() => void confirm()} testID="withdraw-confirm" />
          <Button label={meCopy.keep} variant="outline" onPress={onClose} testID="withdraw-keep" />
        </View>
      }
    >
      <Text variant="body-strong">{`${entry.tournamentName}, ${entry.categoryName}`}</Text>
      <Text variant="meta" tone="muted" className="mb-4">
        {meCopy.entryNumber(entry.number)}
      </Text>
      {quote.isPending ? (
        <Text role="status" tone="muted">
          {meCopy.loading}
        </Text>
      ) : (
        <Text variant="body" testID="withdraw-refund">
          {line ?? meCopy.error}
        </Text>
      )}
      {entry.players.length > 1 ? (
        <Text variant="body-sm" tone="muted" className="mt-2">
          {meCopy.partnerTold}
        </Text>
      ) : null}
      {askedTwice && nothingBack ? (
        <Text role="alert" variant="body-strong" tone="live" className="mt-3" testID="withdraw-sure">
          {meCopy.sure}
        </Text>
      ) : null}
      {error ? (
        <Text role="alert" tone="live" className="mt-3">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}
