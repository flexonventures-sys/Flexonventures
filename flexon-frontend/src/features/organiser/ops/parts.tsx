/** Small pieces the organiser operations views share: the toast holder, the load states, the history list. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import type { ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatTime } from '@/lib/format';
import { Empty, Text, Toast, ToastLayer, type ToastTone } from '@/ui';

import { auditSentence, type AuditEntry } from './model';

type Note = { id: number; message: string; tone: ToastTone };

/** One toast at a time, gone after five seconds. It only reports what an action did. */
export function useNotice() {
  const [note, setNote] = useState<Note | null>(null);
  const seq = useRef(0);
  const show = useCallback((message: string, tone: ToastTone = 'ok') => {
    seq.current += 1;
    setNote({ id: seq.current, message, tone });
  }, []);
  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);
  const view = note ? (
    <ToastLayer>
      <Toast key={note.id} message={note.message} tone={note.tone} onDismiss={() => setNote(null)} testID="org-toast" />
    </ToastLayer>
  ) : null;
  return { show, view };
}

/** Loading, error with retry, or the content. */
export function Loadable({ isPending, error, onRetry, loading, failed, children, testID }: { isPending: boolean; error: ApiFailure | null; onRetry: () => void; loading: string; failed: string; children: ReactNode; testID?: string }) {
  if (error) {
    return (
      <View testID={testID ? `${testID}-error` : undefined} role="alert">
        <Empty icon="warn" message={failed} actionLabel={orgOps.today.retry} onAction={onRetry} />
      </View>
    );
  }
  if (isPending) {
    return (
      <View testID={testID ? `${testID}-loading` : undefined} className="flex-row items-center gap-3 py-8" role="status" accessibilityLabel={loading}>
        <ActivityIndicator />
        <Text variant="body-sm" tone="muted">
          {loading}
        </Text>
      </View>
    );
  }
  return <>{children}</>;
}

/** Rows of the audit log, newest first: what, who and when. Read-only: no edit and no delete. */
export function AuditRows({ items, onOpen, empty, testID }: { items: readonly AuditEntry[]; onOpen?: (entry: AuditEntry) => void; empty: string; testID?: string }) {
  if (items.length === 0) return <Empty icon="list" message={empty} testID={testID ? `${testID}-empty` : undefined} />;
  return (
    <View role="list" testID={testID}>
      {items.map((entry) => {
        const body = (
          <>
            <Text variant="label-strong" numeric className="w-[74px] pt-px text-[13px]">
              {formatTime(entry.at)}
            </Text>
            <View className="min-w-0 flex-1">
              <Text variant="body-sm" className="text-[14px] leading-[20px]">
                {entry.matchId ? `${entry.matchId}. ${auditSentence(entry)}` : auditSentence(entry)}
              </Text>
              <Text variant="meta" tone="muted">
                {entry.actor.name}
              </Text>
            </View>
          </>
        );
        return onOpen && entry.matchId ? (
          <View key={entry.id} role="listitem">
          <Pressable
            role="link"
            accessibilityLabel={`${formatTime(entry.at)}, ${auditSentence(entry)}, ${entry.actor.name}`}
            onPress={() => onOpen(entry)}
            className="min-h-[48px] flex-row gap-2 border-b border-line py-2.5 active:bg-surface"
            testID={`audit-${entry.id}`}
          >
            {body}
          </Pressable>
          </View>
        ) : (
          <View key={entry.id} role="listitem" className="min-h-[48px] flex-row gap-2 border-b border-line py-2.5" testID={`audit-${entry.id}`}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

/** A full-width row of pill buttons that wraps. */
export function Actions({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View testID={testID} className="flex-row flex-wrap gap-2.5">
      {children}
    </View>
  );
}
