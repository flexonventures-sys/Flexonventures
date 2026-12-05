/**
 * The team fee receipt (OWN-016): as the player's receipt (PLAY-038), but it names the team the fee is for
 * (`Receipt.teamName`) instead of an entry number. Read through the API, so another team's is refused.
 */
import { View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { owner } from '@/copy/owner';
import { meCopy } from '@/copy/play-match';
import { formatDate, formatTime } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { Sheet, Text, cx } from '@/ui';

function Line({ label, value, strong = false, testID }: { label: string; value: string; strong?: boolean; testID?: string }) {
  return (
    <View testID={testID} className={cx('flex-row items-baseline justify-between gap-4 border-b border-line-soft py-2.5', strong && 'border-b-0 border-t-2 border-text')}>
      <Text variant={strong ? 'body-strong' : 'body-sm'} tone={strong ? 'default' : 'muted'} className="flex-shrink">
        {label}
      </Text>
      <Text variant={strong ? 'body-strong' : 'label'} numeric className="text-right">
        {value}
      </Text>
    </View>
  );
}

export function OwnerReceiptSheet({ paymentId, onClose }: { paymentId: string; onClose: () => void }) {
  const q = useApiQuery('payments', 'getReceipt', { paymentId });
  const r = q.data;
  return (
    <Sheet visible onClose={onClose} title={meCopy.receiptTitle} variant="dialog" testID="receipt-sheet">
      {q.isPending ? (
        <Text role="status" tone="muted">
          {meCopy.loading}
        </Text>
      ) : !r ? (
        <Text role="alert" tone="live" testID="receipt-refused">
          {meCopy.refused}
        </Text>
      ) : (
        <View>
          <Text variant="card">{r.tournamentName}</Text>
          <Text variant="body-sm" tone="muted" className="mb-3">
            {r.categoryName}
          </Text>
          <Line label={meCopy.receiptNumber} value={r.receiptNumber} testID="receipt-number" />
          {r.teamName ? <Line label={owner.payments.team} value={r.teamName} testID="receipt-team" /> : <Line label={meCopy.entry} value={`#${r.entryNumber}`} testID="receipt-entry" />}
          <Line label={meCopy.paidBy} value={r.paidByName} testID="receipt-paid-by" />
          <Line label={meCopy.method} value={meCopy.methods[r.method]} testID="receipt-method" />
          <Line label={meCopy.date} value={`${formatDate(r.paidAt, { year: true })}, ${formatTime(r.paidAt)}`} testID="receipt-date" />
          {r.lines.map((l) => (
            <Line key={l.description} label={l.description} value={formatInr(l.amountPaise)} />
          ))}
          <Line label={meCopy.total} value={formatInr(r.totalPaise)} strong testID="receipt-total" />
        </View>
      )}
    </Sheet>
  );
}
