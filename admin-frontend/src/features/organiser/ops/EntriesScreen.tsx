/**
 * Entries (ORG-045, ORG-046, ORG-048, ORG-065, NEW-018): money tiles and places per category for one
 * tournament or all open ones; To review (entries, league teams, lineups) with approve, reject and send back;
 * Confirmed; Refunds through Razorpay in full or in part. Rows can be selected for batch actions.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useApiInfiniteQuery, useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatDate, formatTime } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { breakpoints } from '@/theme';
import { Button, Checkbox, Empty, Field, KV, ProgressBar, Screen, SectionHead, Select, Sheet, Tabs, Tag, Text, TextLink, useHydrated } from '@/ui';

import { useFormErrors } from '../errors';

import type { EntryView, RefundView, ReviewItem } from './model';
import { Loadable, useNotice } from './parts';

type Tab = 'review' | 'confirmed' | 'refunds';
const ALL = 'all';
/** Phones: the work (To review) comes first; Places taken follows, its first rows only. */
const PHONE_PLACES = 3;
const inr = (paise: number) => formatInr(paise);
const namesOf = (names: readonly string[]) => names.join(' and ');
const reviewKey = (r: ReviewItem) => r.entryId ?? `${r.tieId ?? ''}:${r.teamId ?? ''}`;

function useSelection() {
  const [ids, setIds] = useState<string[]>([]);
  const toggle = (id: string) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return { ids, toggle, clear: () => setIds([]), has: (id: string) => ids.includes(id) };
}

function BatchBar({ count, children, onClear }: { count: number; children: React.ReactNode; onClear: () => void }) {
  if (count === 0) return null;
  return (
    <View testID="batch-bar" role="toolbar" accessibilityLabel={orgOps.entries.selected(count)} className="mb-3 flex-row flex-wrap items-center gap-2 bg-slab px-4 py-2.5">
      <Text variant="label-strong" tone="on-slab" className="mr-auto" testID="batch-count">
        {orgOps.entries.selected(count)}
      </Text>
      {children}
      <Button label={orgOps.entries.clear} variant="outline-light" size="sm" onPress={onClear} testID="batch-clear" />
    </View>
  );
}

function ReasonSheet({ title, lead, confirm, visible, busy, onClose, onConfirm }: { title: string; lead: string; confirm: string; visible: boolean; busy: boolean; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'reason'>();
  const go = () => {
    if (reason.trim().length < 3) return setErrors({ reason: orgOps.entries.reasonError });
    onConfirm(reason.trim());
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={title} testID="reason-sheet" footer={<Button label={confirm} variant="danger" fullWidth loading={busy} onPress={go} testID="reason-confirm" />}>
      <View className="gap-4">
        <Text variant="body">{lead}</Text>
        <Field
          label={orgOps.entries.reason}
          value={reason}
          onChangeText={(v) => {
            setReason(v);
            clearError('reason');
          }}
          error={errors.reason}
          maxLength={200}
          testID="reason-field"
        />
      </View>
    </Sheet>
  );
}

/** ORG-047: the three tie matches of a submitted lineup with the players picked for each. */
function LineupDetail({ tieId, teamId }: { tieId: string; teamId: string }) {
  const lineup = useApiQuery('teams', 'getLineup', { tieId, teamId });
  const team = useApiQuery('teams', 'get', { teamId }, { live: false });
  const names = new Map((team.data?.squad ?? []).map((p) => [p.playerId as string, p.name]));
  const picks = Object.entries(lineup.data?.picks ?? {});
  return (
    <Loadable isPending={lineup.isPending || team.isPending} error={lineup.error ?? team.error} onRetry={() => void lineup.refetch()} loading={orgOps.entries.loading} failed={orgOps.entries.error}>
      <View className="gap-1 bg-surface px-4 py-3" testID={`lineup-${tieId}-${teamId}`}>
        {picks.map(([matchId, ids]) => (
          <LineupMatch key={matchId} matchId={matchId} players={ids.map((id) => names.get(id) ?? id)} />
        ))}
      </View>
    </Loadable>
  );
}

function LineupMatch({ matchId, players }: { matchId: string; players: string[] }) {
  const m = useApiQuery('matches', 'get', { matchId }, { live: false });
  return (
    <Text variant="body-sm">
      <Text variant="label-strong">{`${m.data?.categoryName ?? orgOps.entries.tieMatch}: `}</Text>
      {players.join(' and ')}
    </Text>
  );
}

function ReviewTab({ scope, onNotice }: { scope: string | undefined; onNotice: (m: string, tone?: 'ok' | 'live') => void }) {
  const list = useApiQuery('entries', 'listReviews', { tournamentId: scope, limit: 100 });
  const decide = useApiMutation('entries', 'decide');
  const reject = useApiMutation('teams', 'rejectLineup');
  const approveLineup = useApiMutation('teams', 'approveLineup');
  const [shown, setShown] = useState<string | null>(null);
  const edit = useApiMutation('entries', 'edit');
  const sel = useSelection();
  const [rejecting, setRejecting] = useState<ReviewItem[] | null>(null);
  const [full, setFull] = useState<{ id: string; names: string }[]>([]);
  const items = list.data?.items ?? [];
  const nameOf = (id: string) => namesOf(items.find((i) => i.entryId === id)?.names ?? [id]);

  const run = async (entryIds: string[], decision: 'approve' | 'reject', reason?: string) => {
    try {
      const out = await decide.mutateAsync({ entryIds, decision, ...(reason ? { reason, refund: true } : {}) });
      sel.clear();
      if (out.decided.length) onNotice(decision === 'approve' ? orgOps.entries.approved(out.decided.length) : orgOps.entries.rejected(out.decided.length));
      if (out.failed.length) {
        const fullOnes = out.failed.filter((f) => f.error.code === 'category_full');
        setFull(fullOnes.map((f) => ({ id: f.entryId, names: nameOf(f.entryId) })));
        onNotice(orgOps.entries.failed(out.failed.map((f) => nameOf(f.entryId)).join(', '), fullOnes.length ? orgOps.entries.full : out.failed[0]?.error.message ?? ''), 'live');
      }
    } catch (e) {
      onNotice((e as ApiFailure).message, 'live');
    }
  };
  const confirmReject = async (reason: string) => {
    const rows = rejecting ?? [];
    setRejecting(null);
    const lineups = rows.filter((r) => r.kind === 'lineup');
    for (const l of lineups) {
      if (!l.tieId || !l.teamId) continue;
      await reject.mutateAsync({ tieId: l.tieId, teamId: l.teamId, reason }).catch((e: ApiFailure) => onNotice(e.message, 'live'));
    }
    const ids = rows.flatMap((r) => (r.kind !== 'lineup' && r.entryId ? [r.entryId] : []));
    if (ids.length) await run(ids, 'reject', reason);
  };
  const waitlist = async (id: string) => {
    try {
      await edit.mutateAsync({ entryId: id, status: 'waitlist' });
      setFull((f) => f.filter((x) => x.id !== id));
      onNotice(orgOps.entries.waitlisted);
    } catch (e) {
      onNotice((e as ApiFailure).message, 'live');
    }
  };
  const approveOne = async (r: ReviewItem) => {
    if (!r.tieId || !r.teamId) return;
    try {
      await approveLineup.mutateAsync({ tieId: r.tieId, teamId: r.teamId });
      onNotice(orgOps.entries.lineupApproved(namesOf(r.names)));
    } catch (e) {
      onNotice((e as ApiFailure).message, 'live');
    }
  };
  const selectable = items.filter((i) => i.kind !== 'lineup' && i.entryId);
  const selected = selectable.filter((i) => i.entryId && sel.has(i.entryId));

  return (
    <Loadable isPending={list.isPending} error={list.error} onRetry={() => void list.refetch()} loading={orgOps.entries.loading} failed={orgOps.entries.error} testID="review">
      <BatchBar count={selected.length} onClear={sel.clear}>
        <Button label={orgOps.entries.approve} variant="yellow" size="sm" loading={decide.isPending} onPress={() => void run(selected.flatMap((i) => (i.entryId ? [i.entryId] : [])), 'approve')} testID="batch-approve" />
        <Button label={orgOps.entries.reject} variant="outline-light" size="sm" onPress={() => setRejecting(selected)} testID="batch-reject" />
      </BatchBar>
      {full.map((f) => (
        <View key={f.id} role="alert" className="mb-2 flex-row flex-wrap items-center gap-2 bg-ball px-4 py-2.5" testID={`full-${f.id}`}>
          <Text variant="body-strong" tone="on-ball" className="mr-auto">
            {orgOps.entries.failed(f.names, orgOps.entries.full)}
          </Text>
          <Button label={orgOps.entries.waitlist} variant="primary" size="sm" onPress={() => void waitlist(f.id)} testID={`waitlist-${f.id}`} />
        </View>
      ))}
      {items.length === 0 ? (
        <Empty icon="tick" message={orgOps.entries.caughtUp} testID="review-empty" />
      ) : (
        <View role="list" className="border-t border-line">
          {items.map((r) => {
            const key = reviewKey(r);
            const canSelect = r.kind !== 'lineup' && r.entryId;
            return (
              <View key={key} role="listitem" testID={`review-${key}`} className="gap-2 border-b border-line py-3 md:flex-row md:items-center md:gap-4">
                <View className="min-w-0 flex-row items-start gap-2 md:flex-1">
                  {canSelect && r.entryId ? (
                    <View className="-ml-1">
                      <Checkbox label={orgOps.entries.select(namesOf(r.names))} hideLabel checked={sel.has(r.entryId)} onChange={() => r.entryId && sel.toggle(r.entryId)} testID={`select-${key}`} />
                    </View>
                  ) : null}
                  <View className="min-w-0 flex-1">
                    <Text variant="body-strong">{r.kind === 'lineup' ? `${namesOf(r.names)}: ${orgOps.entries.lineup(r.opponentName ?? '')}` : namesOf(r.names)}</Text>
                    <Text variant="meta" tone="muted">
                      {[r.tournamentName, r.categoryName, r.kind === 'team' ? orgOps.entries.team : null].filter(Boolean).join(', ')}
                    </Text>
                  </View>
                  {r.amountPaise > 0 ? (
                    <Text variant="label-strong" numeric className="pt-0.5">
                      {orgOps.entries.paid(inr(r.amountPaise))}
                    </Text>
                  ) : null}
                </View>
                <View className="flex-row flex-wrap items-center gap-2 pl-10 md:pl-0">
                  {r.kind === 'lineup' ? (
                    <>
                      <TextLink label={shown === key ? orgOps.entries.hideLineup : orgOps.entries.showLineup} onPress={() => setShown(shown === key ? null : key)} testID={`show-${key}`} />
                      <Button label={orgOps.entries.approve} size="sm" accessibilityLabel={`${orgOps.entries.approve}, ${namesOf(r.names)}`} loading={approveLineup.isPending && approveLineup.variables?.teamId === r.teamId} onPress={() => void approveOne(r)} testID={`approve-${key}`} />
                      <Button label={orgOps.entries.sendBack} variant="outline" size="sm" onPress={() => setRejecting([r])} testID={`sendback-${key}`} />
                    </>
                  ) : (
                    <>
                      <Button label={orgOps.entries.approve} size="sm" accessibilityLabel={`${orgOps.entries.approve}, ${namesOf(r.names)}`} disabled={decide.isPending} onPress={() => r.entryId && void run([r.entryId], 'approve')} testID={`approve-${key}`} />
                      <Button label={orgOps.entries.reject} variant="outline" size="sm" accessibilityLabel={`${orgOps.entries.reject}, ${namesOf(r.names)}`} onPress={() => setRejecting([r])} testID={`reject-${key}`} />
                    </>
                  )}
                </View>
                {r.kind === 'lineup' && shown === key && r.tieId && r.teamId ? (
                  <View className="pl-10 md:w-full md:pl-0">
                    <LineupDetail tieId={r.tieId} teamId={r.teamId} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
      {rejecting ? (
        <ReasonSheet
          visible
          title={rejecting.every((r) => r.kind === 'lineup') ? orgOps.entries.sendBackTitle : orgOps.entries.rejectTitle}
          lead={rejecting.every((r) => r.kind === 'lineup') ? orgOps.entries.sendBackLead : orgOps.entries.rejectLead}
          confirm={rejecting.every((r) => r.kind === 'lineup') ? orgOps.entries.confirmSendBack : orgOps.entries.confirmReject}
          busy={decide.isPending || reject.isPending}
          onClose={() => setRejecting(null)}
          onConfirm={(reason) => void confirmReject(reason)}
        />
      ) : null}
    </Loadable>
  );
}

function ConfirmedTab({ scope, onNotice }: { scope: string | undefined; onNotice: (m: string, tone?: 'ok' | 'live') => void }) {
  const list = useApiInfiniteQuery('entries', 'list', { tournamentId: scope, status: 'confirmed', limit: 25 });
  const notify = useApiMutation('alerts', 'notify');
  const sel = useSelection();
  const [limited, setLimited] = useState<{ count: number; retryAt: string | null } | null>(null);
  const items: EntryView[] = list.data?.pages.flatMap((p) => p.items) ?? [];
  const resend = async () => {
    let sent = 0;
    let held = 0;
    let retryAt: string | null = null;
    for (const id of sel.ids) {
      // SEC-14: the API limits resends; a refused one is reported with the time it may be sent again.
      const out = await notify.mutateAsync({ kind: 'entry_confirmation', entryId: id, channel: 'whatsapp' }).then(
        () => 'sent' as const,
        (e: ApiFailure) => {
          if (e.code !== 'rate_limited') return 'failed' as const;
          const at = e.params?.retryAt;
          if (typeof at === 'string' && (!retryAt || at > retryAt)) retryAt = at;
          return 'limited' as const;
        },
      );
      if (out === 'sent') sent += 1;
      if (out === 'limited') held += 1;
    }
    sel.clear();
    setLimited(held ? { count: held, retryAt } : null);
    onNotice(orgOps.entries.messaged(sent), held ? 'live' : 'ok');
  };
  return (
    <Loadable isPending={list.isPending} error={list.error} onRetry={() => void list.refetch()} loading={orgOps.entries.loading} failed={orgOps.entries.error} testID="confirmed">
      <BatchBar count={sel.ids.length} onClear={sel.clear}>
        <Button label={orgOps.entries.message} variant="yellow" size="sm" loading={notify.isPending} onPress={() => void resend()} testID="batch-message" />
      </BatchBar>
      {limited ? (
        <Text variant="label" tone="live" role="alert" className="mb-3" testID="resend-limited">
          {orgOps.entries.coolDown(limited.count, limited.retryAt ? formatTime(limited.retryAt) : null)}
        </Text>
      ) : null}
      {items.length === 0 ? (
        <Empty icon="list" message={orgOps.entries.noConfirmed} />
      ) : (
        <View role="list" className="border-t border-line md:flex-row md:flex-wrap">
          {items.map((e) => {
            const name = e.teamName ?? e.players.map((p) => p.name).join(' and ');
            return (
              <View key={e.id} role="listitem" testID={`confirmed-${e.id}`} className="flex-row items-center gap-2 border-b border-line py-2.5 md:w-1/2 md:pr-4">
                <Checkbox label={orgOps.entries.select(name)} hideLabel checked={sel.has(e.id)} onChange={() => sel.toggle(e.id)} testID={`select-${e.id}`} />
                <View className="min-w-0 flex-1">
                  <Text variant="body-strong" numberOfLines={1}>
                    {name}
                  </Text>
                  <Text variant="meta" tone="muted" numberOfLines={1}>
                    {`${orgOps.entries.entryNumber(e.number)}, ${e.tournamentName}, ${e.categoryName}`}
                  </Text>
                </View>
                {e.isPaidAtDesk ? <Tag label="Desk" tone="line" /> : null}
              </View>
            );
          })}
        </View>
      )}
      {list.hasNextPage ? (
        <View className="mt-3">
          <Button label={orgOps.entries.loadMore} variant="outline" size="sm" loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} testID="confirmed-more" />
        </View>
      ) : null}
    </Loadable>
  );
}

function RefundRow({ r, selected, onToggle, onRefund, onDecline, failed }: { r: RefundView; selected: boolean; onToggle: () => void; onRefund: () => void; onDecline: () => void; failed: boolean }) {
  const payment = useApiQuery('payments', 'get', { paymentId: r.paymentId }, { live: false });
  const paid = payment.data?.amountPaise ?? r.amountPaise;
  const open = r.status === 'requested';
  return (
    <View role="listitem" testID={`refund-${r.id}`} className="gap-2 border-b border-line py-3 md:flex-row md:items-center md:gap-4">
      <View className="min-w-0 flex-row items-start gap-2 md:flex-1">
        {open ? <Checkbox label={orgOps.entries.select(namesOf(r.names))} hideLabel checked={selected} onChange={onToggle} testID={`select-${r.id}`} /> : null}
        <View className="min-w-0 flex-1">
          <Text variant="body-strong">{namesOf(r.names)}</Text>
          <Text variant="meta" tone="muted">
            {`${r.tournamentName}, ${r.reason}, ${formatDate(r.requestedAt)}`}
          </Text>
        </View>
        <Text variant="label-strong" numeric className="pt-0.5" testID={`refund-state-${r.id}`}>
          {r.status === 'processed' ? orgOps.entries.refundedRow(inr(r.amountPaise), inr(paid)) : r.status === 'declined' ? orgOps.entries.declinedRow : orgOps.entries.requested(inr(r.amountPaise))}
        </Text>
      </View>
      {open ? (
        <View className="flex-row flex-wrap items-center gap-2 pl-10 md:pl-0">
          {failed ? (
            <Text variant="label" tone="live" role="alert" testID={`refund-failed-${r.id}`}>
              {orgOps.entries.refundFailed}
            </Text>
          ) : null}
          <Button label={failed ? orgOps.entries.retry : orgOps.entries.refund} size="sm" onPress={onRefund} testID={`refund-open-${r.id}`} />
          <Button label={orgOps.entries.decline} variant="outline" size="sm" onPress={onDecline} testID={`decline-${r.id}`} />
        </View>
      ) : null}
    </View>
  );
}

function RefundSheet({ r, onClose, onDone }: { r: RefundView; onClose: () => void; onDone: (ok: boolean, message?: string) => void }) {
  const payment = useApiQuery('payments', 'get', { paymentId: r.paymentId }, { live: false });
  const left = payment.data ? payment.data.amountPaise - payment.data.refundedPaise : r.amountPaise;
  const [text, setText] = useState(String((r.amountPaise || left) / 100));
  const [error, setError] = useState<string | undefined>();
  const process = useApiMutation('payments', 'processRefund');
  const go = async () => {
    const rupees = Number(text.replace(/[,₹\s]/g, ''));
    if (!Number.isFinite(rupees) || rupees <= 0) return setError(orgOps.entries.refundInvalid);
    const paise = Math.round(rupees * 100);
    if (paise > left) return setError(orgOps.entries.refundTooMuch);
    setError(undefined);
    try {
      await process.mutateAsync({ refundId: r.id, amountPaise: paise });
      onDone(true);
    } catch (e) {
      const f = e as ApiFailure;
      if (f.code === 'refund_not_allowed') return setError(orgOps.entries.refundTooMuch);
      onDone(false, f.message);
    }
  };
  return (
    <Sheet
      visible
      onClose={onClose}
      title={orgOps.entries.refundTitle}
      testID="refund-sheet"
      footer={<Button label={orgOps.entries.confirmRefund(inr(Math.round(Number(text.replace(/[,₹\s]/g, '')) * 100) || 0))} variant="yellow" fullWidth loading={process.isPending} onPress={() => void go()} testID="refund-confirm" />}
    >
      <View className="gap-4">
        <Text variant="body">{orgOps.entries.refundLead(namesOf(r.names), inr(payment.data?.amountPaise ?? r.amountPaise))}</Text>
        <Field label={orgOps.entries.refundAmount} value={text} onChangeText={setText} hint={orgOps.entries.refundAmountHint(inr(left))} error={error} inputMode="decimal" keyboardType="decimal-pad" testID="refund-amount" />
      </View>
    </Sheet>
  );
}

function RefundsTab({ scope, onNotice }: { scope: string | undefined; onNotice: (m: string, tone?: 'ok' | 'live') => void }) {
  const list = useApiQuery('payments', 'listRefunds', { tournamentId: scope, limit: 100 });
  const process = useApiMutation('payments', 'processRefund');
  const decline = useApiMutation('payments', 'declineRefund');
  const sel = useSelection();
  const [open, setOpen] = useState<RefundView | null>(null);
  const [declining, setDeclining] = useState<RefundView | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const items = list.data?.items ?? [];
  const batch = async () => {
    let done = 0;
    const bad: string[] = [];
    for (const id of sel.ids) {
      const ok = await process.mutateAsync({ refundId: id }).then(() => true, () => false);
      if (ok) done += 1;
      else bad.push(id);
    }
    sel.clear();
    setFailed(bad);
    onNotice(orgOps.entries.refundedBatch(done), bad.length ? 'live' : 'ok');
  };
  return (
    <Loadable isPending={list.isPending} error={list.error} onRetry={() => void list.refetch()} loading={orgOps.entries.loading} failed={orgOps.entries.error} testID="refunds">
      <BatchBar count={sel.ids.length} onClear={sel.clear}>
        <Button label={orgOps.entries.refund} variant="yellow" size="sm" loading={process.isPending} onPress={() => void batch()} testID="batch-refund" />
      </BatchBar>
      {items.length === 0 ? (
        <Empty icon="money" message={orgOps.entries.noRefunds} />
      ) : (
        <View role="list" className="border-t border-line">
          {items.map((r) => (
            <RefundRow
              key={r.id}
              r={r}
              selected={sel.has(r.id)}
              onToggle={() => sel.toggle(r.id)}
              failed={failed.includes(r.id)}
              onRefund={() => setOpen(r)}
              onDecline={() => setDeclining(r)}
            />
          ))}
        </View>
      )}
      {open ? (
        <RefundSheet
          key={open.id}
          r={open}
          onClose={() => setOpen(null)}
          onDone={(ok, message) => {
            setFailed((f) => (ok ? f.filter((x) => x !== open.id) : [...f.filter((x) => x !== open.id), open.id]));
            setOpen(null);
            onNotice(ok ? orgOps.entries.refundedBatch(1) : (message ?? orgOps.entries.refundFailed), ok ? 'ok' : 'live');
          }}
        />
      ) : null}
      {declining ? (
        <ReasonSheet
          visible
          title={orgOps.entries.declineTitle}
          lead={namesOf(declining.names)}
          confirm={orgOps.entries.decline}
          busy={decline.isPending}
          onClose={() => setDeclining(null)}
          onConfirm={(reason) => {
            const id = declining.id;
            setDeclining(null);
            void decline.mutateAsync({ refundId: id, reason }).catch((e: ApiFailure) => onNotice(e.message, 'live'));
          }}
        />
      ) : null}
    </Loadable>
  );
}

export function EntriesScreen() {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [picked, setTab] = useState<Tab | null>(null);
  const fromUrl: Tab = hydrated && (params.tab === 'refunds' || params.tab === 'confirmed') ? params.tab : 'review';
  const tab = picked ?? fromUrl;
  const [scope, setScope] = useState<string>(ALL);
  const tournamentId = scope === ALL ? undefined : scope;
  const summary = useApiQuery('entries', 'getSummary', tournamentId ? { tournamentId } : {});
  const tournaments = useApiQuery('tournaments', 'list', {}, { live: false });
  const notice = useNotice();
  const s = summary.data;
  // The To review count is every item waiting: entries, league teams and lineups (the summary counts entries only).
  const reviews = useApiQuery('entries', 'listReviews', { tournamentId, limit: 100 });
  const reviewCount = reviews.data?.items.length ?? s?.reviewCount;
  const open = (tournaments.data?.items ?? []).filter((t) => t.status === 'live' || t.status === 'upcoming');
  const { width } = useWindowDimensions();
  const wide = hydrated && width >= breakpoints.lg;
  const [allPlaces, setAllPlaces] = useState(false);
  const placeRows = s ? (wide || allPlaces ? s.places : s.places.slice(0, PHONE_PLACES)) : [];
  const places = s ? (
    <View className={wide ? 'mt-6' : 'mt-8'} testID="places">
      <SectionHead title={orgOps.entries.places} level={3} />
      <View className="gap-x-6 gap-y-3 md:flex-row md:flex-wrap">
        {placeRows.map((p) => (
          <View key={p.categoryId} className="md:w-[calc(50%-12px)] xl:w-[calc(33%-16px)]" testID={`places-${p.categoryId}`}>
            <Text variant="label-strong" numberOfLines={1}>
              {tournamentId ? p.categoryName : `${p.categoryName}, ${p.tournamentName}`}
            </Text>
            <ProgressBar value={p.places.max ? p.places.taken / p.places.max : 0} label={orgOps.entries.placesLine(p.places.taken, p.places.max)} tone={p.places.isFull ? 'ok' : 'court'} />
          </View>
        ))}
      </View>
      {!wide && s.places.length > PHONE_PLACES ? (
        <View className="mt-3 self-start">
          <Button label={allPlaces ? orgOps.entries.fewerPlaces : orgOps.entries.allPlaces(s.places.length)} variant="outline" size="sm" onPress={() => setAllPlaces((v) => !v)} testID="places-all" />
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <View className="flex-1">
      <Screen testID="entries-screen" className="pb-16 pt-6 lg:pt-8">
        <View className="gap-3 md:flex-row md:items-end md:justify-between">
          <Text variant="title" heading={1}>
            {orgOps.entries.title}
          </Text>
          <View className="md:w-[340px]">
            <Select
              label={orgOps.entries.scope}
              value={scope}
              options={[{ value: ALL, label: orgOps.entries.allOpen }, ...open.map((t) => ({ value: t.id as string, label: t.name }))]}
              onChange={setScope}
              testID="entries-scope"
            />
          </View>
        </View>

        <Loadable isPending={summary.isPending} error={summary.error} onRetry={() => void summary.refetch()} loading={orgOps.entries.loading} failed={orgOps.entries.error} testID="summary">
          {s ? (
            <>
              <View className="mt-5">
                <KV
                  testID="money-tiles"
                  items={[
                    { label: orgOps.entries.collected, value: inr(s.money.collectedPaise) },
                    { label: orgOps.entries.fees, value: inr(s.money.gatewayFeesPaise) },
                    { label: orgOps.entries.refunded, value: inr(s.money.refundedPaise) },
                  ]}
                />
              </View>
              {wide ? places : null}
            </>
          ) : null}
        </Loadable>

        <View className="mt-8">
          <Tabs<Tab>
            items={[
              { value: 'review', label: `${orgOps.entries.tabs.review}${reviewCount !== undefined ? ` (${reviewCount})` : ''}`, accessibilityLabel: orgOps.entries.reviewTab(reviewCount ?? 0) },
              { value: 'confirmed', label: orgOps.entries.tabs.confirmed },
              { value: 'refunds', label: orgOps.entries.tabs.refunds },
            ]}
            value={tab}
            onChange={setTab}
            accessibilityLabel={orgOps.entries.title}
            testID="entries-tabs"
          />
          <View className="pt-4">
            {tab === 'review' ? <ReviewTab key={scope} scope={tournamentId} onNotice={notice.show} /> : null}
            {tab === 'confirmed' ? <ConfirmedTab key={scope} scope={tournamentId} onNotice={notice.show} /> : null}
            {tab === 'refunds' ? <RefundsTab key={scope} scope={tournamentId} onNotice={notice.show} /> : null}
          </View>
        </View>
        {wide ? null : places}
      </Screen>
      {notice.view}
    </View>
  );
}
