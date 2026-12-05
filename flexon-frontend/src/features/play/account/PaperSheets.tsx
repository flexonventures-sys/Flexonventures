/** Receipt and GST invoice (PLAY-038): read through the API, so someone else's payment is refused. */
import { View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { meCopy } from '@/copy/play-match';
import { formatDate, formatTime } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { Sheet, Text, cx } from '@/ui';

const inr = (paise: number) => formatInr(paise);
const when = (at: string) => `${formatDate(at, { year: true })}, ${formatTime(at)}`;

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

export function ReceiptSheet({ paymentId, onClose }: { paymentId: string; onClose: () => void }) {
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
          <Line label={meCopy.entry} value={`#${r.entryNumber}`} testID="receipt-entry" />
          <Line label={meCopy.paidBy} value={r.paidByName} />
          <Line label={meCopy.method} value={meCopy.methods[r.method]} testID="receipt-method" />
          <Line label={meCopy.date} value={when(r.paidAt)} testID="receipt-date" />
          {r.lines.map((l) => (
            <Line key={l.description} label={l.description} value={inr(l.amountPaise)} />
          ))}
          <Line label={meCopy.total} value={inr(r.totalPaise)} strong testID="receipt-total" />
        </View>
      )}
    </Sheet>
  );
}

export function InvoiceSheet({ paymentId, onClose }: { paymentId: string; onClose: () => void }) {
  const q = useApiQuery('payments', 'getInvoice', { paymentId });
  const v = q.data;
  return (
    <Sheet visible onClose={onClose} title={meCopy.invoiceTitle} variant="dialog" testID="invoice-sheet">
      {q.isPending ? (
        <Text role="status" tone="muted">
          {meCopy.loading}
        </Text>
      ) : !v ? (
        <Text role="alert" tone="live" testID="invoice-refused">
          {meCopy.refused}
        </Text>
      ) : (
        <View>
          <Line label={meCopy.invoiceNumber} value={v.invoiceNumber} testID="invoice-number" />
          <Line label={meCopy.date} value={when(v.issuedAt)} />
          <Line label={meCopy.supplier} value={v.supplier.name} testID="invoice-supplier" />
          <Line label={meCopy.gstin} value={v.supplier.gstin ?? meCopy.gstinPending} />
          <Line label={meCopy.recipient} value={v.recipientName} />
          {v.lines.map((l) => (
            <View key={l.description} className="mt-3">
              <Text variant="label-strong">{l.description}</Text>
              <Line label={meCopy.taxable} value={inr(l.taxablePaise)} testID="invoice-taxable" />
              {l.igstPaise > 0 ? (
                <Line label={meCopy.igst} value={inr(l.igstPaise)} />
              ) : (
                <>
                  <Line label={meCopy.cgst} value={inr(l.cgstPaise)} testID="invoice-cgst" />
                  <Line label={meCopy.sgst} value={inr(l.sgstPaise)} testID="invoice-sgst" />
                </>
              )}
            </View>
          ))}
          <Line label={meCopy.total} value={inr(v.totalPaise)} strong testID="invoice-total" />
        </View>
      )}
    </Sheet>
  );
}
