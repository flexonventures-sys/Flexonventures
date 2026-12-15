/**
 * Players tab (ORG-028 to ORG-032, ORG-067, ORG-071): entries by category with seed and status, desk sign-ups,
 * Edit entry, pairing players who asked for a partner, the waitlist with promotion (D-18) and the seed order.
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useApiInfiniteQuery, useApiMutation, useApiQuery } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { run } from '@/copy/organiser-run';
import { formatPhone, formatTime } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { Button, Checkbox, Empty, Tag, Text, cx, type TagTone } from '@/ui';

import { useServerNow } from '../../play/shared/clock';
import { CheckInSheet } from '../ops/CheckInSheet';

import { AddEntrySheet, EditEntrySheet, SeedingSheet } from './PlayersSheets';
import { CategoryPicker, Failed, Loading, TabHead, entryName, reasonOf, useAll, useCategory, useNotice, useTournament, type CategoryView, type EntryView } from './shared';


const HOLDING = new Set<EntryView['status']>(['confirmed', 'pending_partner', 'pending_review', 'pending_payment']);
const tone: Record<EntryView['status'], TagTone> = {
  confirmed: 'ok',
  pending_partner: 'open',
  pending_review: 'open',
  pending_payment: 'line',
  waitlist: 'line',
  withdrawn: 'default',
  rejected: 'default',
};

/** True while a pair waits for the partner to confirm (D-18: skipped for promotion, never moved). */
export const waitsForPartner = (e: EntryView) => e.partnerInvite !== null && e.partnerInvite.confirmedAt === null;

export function statusLine(e: EntryView): string {
  if (e.status === 'waitlist') return run.players.waitlistPos(e.waitlistPosition);
  const base = run.players.status[e.status];
  if (e.status !== 'confirmed') return base;
  return `${base}, ${e.isPaidAtDesk ? run.players.paidDesk : e.paidAt ? run.players.paid : run.players.unpaid}`;
}

function EntryRow({ entry, index, onEdit, trailing, below }: { entry: EntryView; index: number | null; onEdit?: () => void; trailing?: React.ReactNode; below?: React.ReactNode }) {
  const name = entryName(entry);
  return (
    <View testID={`entry-${entry.id}`} role="listitem" className="min-h-[64px] flex-row items-center gap-3 border-b border-line-soft py-2.5">
      <View className="h-11 w-11 items-center justify-center bg-surface" aria-hidden={index === null}>
        <Text variant="display-sm" tone={index === null ? 'muted' : 'default'} accessibilityLabel={run.players.seedLabel(index)}>
          {index === null ? run.players.noSeed : String(index)}
        </Text>
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="body-strong" numberOfLines={1} testID={`entry-name-${entry.id}`}>
          {name}
        </Text>
        <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
          <Text variant="body-sm" tone="muted" className="text-[13px]" testID={`entry-status-${entry.id}`}>
            {statusLine(entry)}
            {entry.status === 'waitlist' && waitsForPartner(entry) ? `, ${run.players.waitingPartner}` : ''}
          </Text>
        </View>
        {below ? <View className="mt-2 self-start">{below}</View> : null}
      </View>
      {trailing}
      {onEdit ? <Button label={run.players.edit} size="sm" variant="secondary" accessibilityLabel={run.players.editLabel(name)} onPress={onEdit} testID={`entry-edit-${entry.id}`} /> : null}
    </View>
  );
}

/** Production: the fee taken at the venue, for an entry in whose fee is unpaid (fees are not taken online yet). */
function DeskPayment({ entry, feePaise, show, onDone }: { entry: EntryView; feePaise: number; show: (message: string, tone?: 'ok' | 'live') => void; onDone: () => void }) {
  const record = useApiMutation('payments', 'recordDeskPayment');
  return (
    <Button
      label={run.players.markPaid}
      size="sm"
      variant="outline"
      loading={record.isPending}
      accessibilityLabel={run.players.markPaidLabel(entryName(entry), formatInr(feePaise))}
      onPress={() =>
        record.mutate(
          { entryId: entry.id },
          {
            onSuccess: (p) => {
              show(run.players.markedPaid(entryName(entry), formatInr(p.amountPaise)));
              onDone();
            },
            onError: (error) => show(reasonOf(error), 'live'),
          },
        )
      }
      testID={`entry-desk-${entry.id}`}
    />
  );
}

/** PLAY-046 step 3: the organiser sends a paid entry's partner link again; then it waits 10 minutes (`resendAvailableAt`). */
function ResendLink({ entry, show }: { entry: EntryView; show: (message: string, tone?: 'ok' | 'live') => void }) {
  const resend = useApiMutation('entries', 'resendPartnerLink');
  const now = useServerNow(15_000);
  const invite = entry.partnerInvite;
  if (!invite) return null;
  const at = invite.resendAvailableAt ?? null;
  const waiting = at !== null && (now === null || Date.parse(at) > now);
  return (
    <Button
      label={waiting && at ? run.players.resendAfter(formatTime(at)) : run.players.resendLink}
      size="sm"
      variant="outline"
      disabled={waiting}
      loading={resend.isPending}
      accessibilityLabel={run.players.resendLinkLabel(invite.name)}
      onPress={() => resend.mutate({ entryId: entry.id }, { onSuccess: () => show(run.players.resent(invite.name, formatPhone(invite.mobile))), onError: (error) => show(reasonOf(error), 'live') })}
      testID={`entry-resend-${entry.id}`}
    />
  );
}

function Section({ title, children, testID, note }: { title: string; children: React.ReactNode; testID?: string; note?: string }) {
  return (
    <View testID={testID} className="mt-7">
      <Text variant="card" heading={3} className="mb-1">
        {title}
      </Text>
      {note ? (
        <Text variant="body-sm" tone="muted" className="mb-2 text-[13px]">
          {note}
        </Text>
      ) : null}
      <View role="list">{children}</View>
    </View>
  );
}

function PartnerRequests({ tournamentId, category, drawConfirmed, show }: { tournamentId: string; category: CategoryView; drawConfirmed: boolean; show: (m: string, t?: 'ok' | 'live') => void }) {
  const requests = useAll(useApiInfiniteQuery('entries', 'listPartnerRequests', { tournamentId, categoryId: category.id, limit: 100 }));
  const [picked, setPicked] = useState<string[]>([]);
  const pair = useApiMutation('entries', 'pair');
  if (requests.length === 0) return null;
  const toggle = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now.slice(-1), id]));
  const submit = () => {
    const [a, b] = picked;
    if (!a || !b) return show(run.players.pairChoose, 'live');
    pair.mutate(
      { entryId: a, partnerEntryId: b },
      {
        onSuccess: (entry) => {
          setPicked([]);
          show(run.players.paired(entryName(entry)));
        },
        onError: (error) => show(reasonOf(error), 'live'),
      },
    );
  };
  return (
    <Section title={run.players.requests} note={drawConfirmed ? run.players.pairClosed : run.players.requestsNote} testID="partner-requests">
      {requests.map((r) => (
        <View key={r.entryId} className="border-b border-line-soft py-1">
          {drawConfirmed ? (
            <View className="min-h-touch justify-center">
              <Text variant="body-strong">{r.player.name}</Text>
              <Text variant="meta" tone="muted" numeric>
                {run.players.rating(r.rating)}
              </Text>
            </View>
          ) : (
            <Checkbox testID={`request-${r.entryId}`} label={r.player.name} detail={`${run.players.rating(r.rating)}${r.area ? `, ${r.area}` : ''}`} checked={picked.includes(r.entryId)} onChange={() => toggle(r.entryId)} />
          )}
        </View>
      ))}
      {drawConfirmed ? null : (
        <View className="mt-3 flex-row">
          <Button label={run.players.pair} variant="primary" size="sm" disabled={picked.length !== 2} loading={pair.isPending} onPress={submit} testID="pair-submit" />
        </View>
      )}
    </Section>
  );
}

export default function PlayersTab({ tournamentId }: { tournamentId: string }) {
  const t = useTournament(tournamentId);
  const [categoryId, setCategoryId] = useCategory(t.data?.categories);
  const category = t.data?.categories.find((c) => c.id === categoryId) ?? null;
  const entriesQ = useApiInfiniteQuery('entries', 'list', { tournamentId, categoryId: categoryId ?? undefined, limit: 100 }, { enabled: categoryId !== null });
  const entries = useAll(entriesQ);
  const drawQ = useApiQuery('draw', 'get', { categoryId: categoryId ?? '' }, { enabled: categoryId !== null });
  const promote = useApiMutation('entries', 'promote');
  const { notice, show } = useNotice();
  const [sheet, setSheet] = useState<{ kind: 'add' } | { kind: 'edit'; entry: EntryView } | { kind: 'seeding' } | { kind: 'checkin' } | null>(null);

  const lists = useMemo(() => {
    const bySeed = (a: EntryView, b: EntryView) => (a.seed ?? 999) - (b.seed ?? 999) || a.createdAt.localeCompare(b.createdAt);
    const seeking = (e: EntryView) => e.wantsPartner && e.status === 'pending_partner' && e.players.length === 1;
    return {
      held: entries.filter((e) => HOLDING.has(e.status) && !seeking(e)).sort(bySeed),
      waitlist: entries.filter((e) => e.status === 'waitlist').sort((a, b) => (a.waitlistPosition ?? 999) - (b.waitlistPosition ?? 999)),
      out: entries.filter((e) => e.status === 'withdrawn' || e.status === 'rejected'),
    };
  }, [entries]);

  if (t.isPending) return <Loading testID="players-loading" />;
  if (t.isError) return <Failed error={t.error} onRetry={() => void t.refetch()} />;
  const tournament = t.data;
  const drawConfirmed = drawQ.data?.status === 'confirmed';
  const offered = category && category.places.left > 0 ? lists.waitlist.find((e) => !waitsForPartner(e)) : undefined;
  const firstComplete = lists.waitlist.find((e) => !waitsForPartner(e));

  const doPromote = (entry: EntryView) =>
    promote.mutate(
      { entryId: entry.id },
      { onSuccess: (e) => show(e.status === 'pending_payment' ? `${entryName(e)}: ${statusLine(e)}` : run.players.promoted(entryName(e))), onError: (error) => show(reasonOf(error), 'live') },
    );

  return (
    <View testID="players-tab">
      <TabHead
        title={run.players.title}
        trailing={
          <>
            {tournament.status === 'live' ? <Button label={orgOps.checkIn.open} size="sm" variant="outline" icon="tick" onPress={() => setSheet({ kind: 'checkin' })} testID="players-checkin" /> : null}
            {tournament.type !== 'league' ? <Button label={run.players.seeding} size="sm" variant="outline" onPress={() => setSheet({ kind: 'seeding' })} disabled={!category} testID="seeding-open" /> : null}
            <Button label={run.players.add} size="sm" variant="primary" icon="plus" onPress={() => setSheet({ kind: 'add' })} testID="entry-add" />
          </>
        }
      />
      <CategoryPicker categories={tournament.categories} value={categoryId} onChange={setCategoryId} />
      {category ? (
        <View className="mt-4 flex-row items-baseline justify-between">
          <Text variant="label" tone="muted" numeric testID="entries-count">
            {run.categoryCount(lists.held.length)}
          </Text>
          <Text variant="label" numeric testID="places-count" accessibilityLabel={`${run.players.held} ${run.players.placesOf(category.places.taken, category.places.max)}`}>
            {run.players.placesOf(category.places.taken, category.places.max)}
          </Text>
        </View>
      ) : null}

      {entriesQ.isPending && categoryId ? (
        <Loading />
      ) : entriesQ.isError ? (
        <Failed error={entriesQ.error} onRetry={() => void entriesQ.refetch()} />
      ) : (
        <>
          {lists.held.length === 0 ? (
            <View className="mt-3">
              <Empty testID="entries-empty" icon="users" message={run.players.empty} actionLabel={run.players.add} onAction={() => setSheet({ kind: 'add' })} />
            </View>
          ) : (
            <View role="list" testID="entries-list" className="mt-2 md:grid md:grid-cols-2 md:gap-x-8 xl:grid-cols-3">
              {lists.held.map((e) => (
                <EntryRow
                  key={e.id}
                  entry={e}
                  index={e.seed}
                  onEdit={() => setSheet({ kind: 'edit', entry: e })}
                  below={
                    e.status === 'pending_partner' && waitsForPartner(e) && e.paymentId ? (
                      <ResendLink entry={e} show={show} />
                    ) : category && category.feePaise > 0 && e.paidAt === null && (e.status === 'confirmed' || e.status === 'pending_payment') ? (
                      <DeskPayment entry={e} feePaise={category.feePaise} show={show} onDone={() => void entriesQ.refetch()} />
                    ) : null
                  }
                />
              ))}
            </View>
          )}

          {category ? <PartnerRequests tournamentId={tournamentId} category={category} drawConfirmed={drawConfirmed} show={show} /> : null}

          {lists.waitlist.length > 0 ? (
            <Section title={run.players.waitlist} note={run.players.waitlistNote} testID="waitlist">
              {lists.waitlist.map((e) => (
                <View key={e.id}>
                  <EntryRow
                    entry={e}
                    index={e.waitlistPosition}
                    onEdit={() => setSheet({ kind: 'edit', entry: e })}
                    trailing={
                      firstComplete?.id === e.id ? (
                        <Button label={run.players.promote} size="sm" variant={offered ? 'yellow' : 'outline'} accessibilityLabel={run.players.promoteLabel(entryName(e))} loading={promote.isPending} onPress={() => doPromote(e)} testID={`promote-${e.id}`} />
                      ) : null
                    }
                  />
                  {offered?.id === e.id ? (
                    <Text variant="meta-strong" tone="court" className="pb-2" testID="promotion-offer">
                      {run.players.offered}
                    </Text>
                  ) : null}
                </View>
              ))}
            </Section>
          ) : null}

          {lists.out.length > 0 ? (
            <Section title={run.players.withdrawnList} testID="withdrawn-list">
              {lists.out.map((e) => (
                <View key={e.id} className={cx('flex-row items-center justify-between border-b border-line-soft py-2')}>
                  <Text variant="body" tone="muted" numberOfLines={1} className="flex-1">
                    {entryName(e)}
                  </Text>
                  <Tag label={run.players.status[e.status]} tone={tone[e.status]} />
                </View>
              ))}
            </Section>
          ) : null}
        </>
      )}

      {sheet?.kind === 'checkin' ? <CheckInSheet tournamentId={tournament.id} visible onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === 'add' ? <AddEntrySheet tournament={tournament} categoryId={categoryId} onClose={() => setSheet(null)} onDone={(m) => show(m)} /> : null}
      {sheet?.kind === 'edit' ? <EditEntrySheet entry={sheet.entry} category={category} drawConfirmed={drawConfirmed} onClose={() => setSheet(null)} onDone={(m) => show(m)} /> : null}
      {sheet?.kind === 'seeding' && category ? <SeedingSheet category={category} entries={entries.filter((e) => e.status === 'confirmed')} locked={drawConfirmed} onClose={() => setSheet(null)} onDone={(m) => (show(m), void entriesQ.refetch())} /> : null}
      {notice}
    </View>
  );
}

