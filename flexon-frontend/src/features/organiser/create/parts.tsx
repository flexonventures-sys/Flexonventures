/** Small pieces the tournament views share: page column, card, states, the notice toast. */
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import type { ApiFailure } from '@/api/hooks';
import { easy } from '@/copy/builder-easy';
import { oc } from '@/copy/organiser-create';
import { Empty, Icon, Text, Toast, ToastLayer, cx, type ToastTone } from '@/ui';

/** The page column: centred, the content width, the page gutters. */
export function Page({
  children,
  className,
  testID,
}: {
  children: ReactNode;
  className?: string;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      className={cx('w-full max-w-content self-center px-4 md:px-6 lg:px-8', className)}
    >
      {children}
    </View>
  );
}

/** A square bordered panel: a category, a set of controls. */
export function Panel({
  children,
  className,
  testID,
}: {
  children: ReactNode;
  className?: string;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      className={cx('rounded-tile border border-line bg-bg p-3.5 md:p-4', className)}
    >
      {children}
    </View>
  );
}

/** A display-type sub-heading with a hairline under it. */
export function Heading({
  title,
  trailing,
  testID,
}: {
  title: string;
  trailing?: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      className="mb-1 mt-7 flex-row items-end justify-between gap-3 border-b border-line pb-2"
    >
      <Text variant="display-sm" heading={2}>
        {title}
      </Text>
      {trailing}
    </View>
  );
}

/** A small "back to the list" link above a page title. */
export function Crumb({ label, href }: { label: string; href: Href }) {
  const router = useRouter();
  return (
    <Pressable
      role="link"
      accessibilityLabel={label}
      onPress={() => router.navigate(href)}
      className="min-h-touch flex-row items-center gap-1.5 self-start"
    >
      <Icon name="back" size={18} tone="muted" />
      <Text variant="label" tone="muted">
        {label}
      </Text>
    </Pressable>
  );
}

/** Grey blocks in the shape of what is loading; announced once. */
export function Loading({ rows = 3, testID }: { rows?: number; testID?: string }) {
  return (
    <View
      testID={testID}
      role="progressbar"
      accessibilityLabel={oc.states.loading}
      aria-busy
      className="gap-2.5 py-2"
    >
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className="h-14 w-full bg-sunken" />
      ))}
    </View>
  );
}

/** A read that failed: signed out goes to the login, anything else retries. */
export function Failed({
  error,
  onRetry,
  testID,
}: {
  error: ApiFailure | null;
  onRetry: () => void;
  testID?: string;
}) {
  const router = useRouter();
  if (error?.code === 'unauthenticated' || error?.code === 'forbidden') {
    return (
      <View testID={testID} role="alert">
        <Empty
          icon="lock"
          message={oc.states.signIn}
          actionLabel={oc.states.signInAction}
          onAction={() => router.replace('/organiser')}
        />
      </View>
    );
  }
  return (
    <View testID={testID} role="alert">
      <Empty
        icon="warn"
        message={oc.states.error}
        actionLabel={oc.states.retry}
        onAction={onRetry}
      />
    </View>
  );
}

/** An inline message under a control: the outcome of a copy, a refusal. Announced. */
export function Note({
  text,
  tone = 'muted',
  testID,
}: {
  text: string | null;
  tone?: 'muted' | 'live' | 'ok';
  testID?: string;
}) {
  if (!text) return null;
  return (
    <Text
      testID={testID}
      role={tone === 'live' ? 'alert' : 'status'}
      aria-live="polite"
      variant="label"
      tone={tone}
      className="mt-2 text-[13.5px]"
    >
      {text}
    </Text>
  );
}

/** One confirmation toast at a time, fixed at the bottom; gone after six seconds. */
export function useNotice(): {
  notice: ReactNode;
  show: (message: string, tone?: ToastTone) => void;
} {
  const [current, setCurrent] = useState<{ message: string; tone: ToastTone; key: number } | null>(
    null,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((message: string, tone: ToastTone = 'ok') => {
    if (timer.current) clearTimeout(timer.current);
    setCurrent({ message, tone, key: Date.now() });
    timer.current = setTimeout(() => setCurrent(null), 6000);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const notice = current ? (
    <ToastLayer>
      <Toast
        key={current.key}
        testID="oc-notice"
        message={current.message}
        tone={current.tone}
        onDismiss={() => setCurrent(null)}
      />
    </ToastLayer>
  ) : null;
  return { notice, show };
}

/** Back and the main action, side by side, under a hairline. */
export function Actions({ children }: { children: ReactNode }) {
  return <View className="mt-6 flex-row gap-2.5 border-t border-line pt-4">{children}</View>;
}

/** A closed row that opens to its controls, with what is set in one line: the card stays short until it is needed. */
export function Fold({ title, summary, hasError = false, children, testID }: { title: string; summary: string; hasError?: boolean; children: ReactNode; testID: string }) {
  const [open, setOpen] = useState(false);
  const shown = open || hasError;
  return (
    <View testID={testID} className="border-t border-line-soft">
      <Pressable
        role="button"
        aria-expanded={shown}
        accessibilityLabel={`${title}: ${summary}`}
        onPress={() => setOpen(!shown)}
        testID={`${testID}-toggle`}
        className="min-h-touch flex-row items-center gap-3 py-2"
      >
        <View className="min-w-0 flex-1">
          <Text variant="label-strong">{title}</Text>
          <Text variant="body-sm" tone={hasError ? 'live' : 'muted'} numberOfLines={shown ? 1 : 3}>
            {summary}
          </Text>
        </View>
        <Icon name={shown ? 'down' : 'chev'} size={18} tone="muted" />
      </Pressable>
      {shown ? <View className="gap-3 pb-4 pt-1">{children}</View> : null}
    </View>
  );
}

/** The optional part of a step: one heading, one line that says it may be left alone, and its closed rows. */
export function MoreOptions({ children, testID }: { children: ReactNode; testID: string }) {
  return (
    <View testID={testID} className="mt-3">
      <Text variant="display-sm" heading={2}>
        {easy.more}
      </Text>
      <Text variant="body-sm" tone="muted" className="mb-2 mt-1">
        {easy.moreNote}
      </Text>
      <View className="border-b border-line-soft">{children}</View>
    </View>
  );
}
