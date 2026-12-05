import { Link, type Href } from 'expo-router';
import Head from 'expo-router/head';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useApiInfiniteQuery, useChannel, type OutputOf } from '@/api/hooks';
import { eco, type ServicePillar } from '@/copy/eco';
import { formatDate, formatPhone, formatTime } from '@/lib/format';
import { Button, Empty, Icon, Seg, Text, cx } from '@/ui';

import { Column, pillarClass } from './EcoShell';

type Enquiry = OutputOf<'enquiries', 'list'>['items'][number];
type Filter = 'all' | ServicePillar;

const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: eco.enquiries.all },
  { value: 'builds', label: eco.pillars.builds.short },
  { value: 'events', label: eco.pillars.events.short },
  { value: 'venues', label: eco.pillars.venues.short },
];

function EnquiryCard({ e }: { e: Enquiry }) {
  const c = pillarClass[e.pillar];
  return (
    <View
      testID={`enquiry-${e.id}`}
      className={cx('h-full gap-2 border-t-4 bg-surface p-4', c.border)}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className={cx('rounded-pill px-2.5 py-1', c.tint)}>
          <Text
            variant="label-strong"
            className={cx('text-[12.5px]', c.text)}
            testID="enquiry-pillar"
          >
            {eco.pillars[e.pillar].short}
          </Text>
        </View>
        <Text variant="meta" tone="muted" numeric testID="enquiry-time">
          {`${formatDate(e.createdAt)}, ${formatTime(e.createdAt)}`}
        </Text>
      </View>
      <Text variant="card" heading={3}>
        {e.name}
      </Text>
      <View className="flex-row flex-wrap gap-x-4">
        <Link href={`tel:${e.mobile}` as Href} asChild>
          <Pressable
            role="link"
            accessibilityLabel={eco.enquiries.call(e.name)}
            className="min-h-touch flex-row items-center gap-1.5"
          >
            <Icon name="user" size={16} tone="muted" />
            <Text variant="label" numeric className="underline">
              {formatPhone(e.mobile)}
            </Text>
          </Pressable>
        </Link>
        <Link href={`mailto:${e.email}` as Href} asChild>
          <Pressable
            role="link"
            accessibilityLabel={eco.enquiries.mail(e.name)}
            className="min-h-touch min-w-0 flex-shrink flex-row items-center gap-1.5"
          >
            <Icon name="arrow" size={16} tone="muted" />
            <Text variant="label" numberOfLines={1} className="underline">
              {e.email}
            </Text>
          </Pressable>
        </Link>
      </View>
      <Text variant="body" className="mt-1">
        {e.message}
      </Text>
    </View>
  );
}

function EnquiryList({ filter }: { filter: Filter }) {
  const q = useApiInfiniteQuery(
    'enquiries',
    'list',
    filter === 'all' ? { limit: 30 } : { pillar: filter, limit: 30 },
  );
  const refetch = q.refetch;
  const onEvent = useCallback(
    (event: { type: string }) => {
      if (event.type === 'enquiry') void refetch();
    },
    [refetch],
  );
  useChannel('organiser:entries', onEvent);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];

  if (q.isPending)
    return (
      <View
        role="progressbar"
        accessibilityLabel={eco.enquiries.loading}
        aria-busy
        className="h-40 bg-sunken"
      />
    );
  if (q.isError) {
    return (
      <View role="alert" testID="enquiries-error">
        <Empty
          icon="warn"
          message={q.error.code === 'forbidden' ? eco.enquiries.forbidden : eco.enquiries.error}
          actionLabel={eco.enquiries.retry}
          onAction={() => void refetch()}
        />
      </View>
    );
  }
  if (items.length === 0) {
    return (
      <Empty
        testID="enquiries-empty"
        icon="list"
        message={
          filter === 'all'
            ? eco.enquiries.empty
            : eco.enquiries.emptyFiltered(eco.pillars[filter].short)
        }
      />
    );
  }
  return (
    <View>
      <Text variant="label" tone="muted" className="mb-2" testID="enquiries-count">
        {eco.enquiries.count(items.length)}
      </Text>
      <View
        role="list"
        accessibilityLabel={eco.enquiries.title}
        testID="enquiries-list"
        className="-mx-1.5 flex-row flex-wrap"
      >
        {items.map((e) => (
          <View key={e.id} role="listitem" className="w-full p-1.5 md:w-1/2 xl:w-1/3">
            <EnquiryCard e={e} />
          </View>
        ))}
      </View>
      {q.hasNextPage ? (
        <View className="items-start pt-3">
          <Button
            label={eco.enquiries.loadMore}
            variant="outline"
            loading={q.isFetchingNextPage}
            onPress={() => void q.fetchNextPage()}
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Organiser, Setup, Enquiries (ORG-056): what arrived from Builds, Events and Venues, newest first. Drawn
 * inside the organiser frame (`app/organiser/_layout.tsx`), which supplies the top bar, the navigation and
 * the organiser-only guard; a refusal from the API still shows as forbidden.
 */
export function EnquiriesScreen() {
  const [filter, setFilter] = useState<Filter>('all');

  return (
    <ScrollView testID="setup-enquiries" className="flex-1 bg-bg" contentContainerClassName="pb-12">
      <Head>
        <title>{eco.pageTitle.enquiries}</title>
      </Head>
      <Column>
        <Link href="/organiser/setup" asChild>
          <Pressable
            role="link"
            accessibilityLabel={eco.enquiries.crumb}
            className="mt-3 min-h-touch flex-row items-center gap-1.5 self-start"
          >
            <Icon name="back" size={18} tone="muted" />
            <Text variant="label" tone="muted">
              {eco.enquiries.crumb}
            </Text>
          </Pressable>
        </Link>
        <View className="mb-5 mt-2 gap-1">
          <Text variant="title" heading={1}>
            {eco.enquiries.title}
          </Text>
          <Text variant="body" tone="muted">
            {eco.enquiries.sub}
          </Text>
        </View>
        <View className="gap-4">
          <View className="max-w-[520px]">
            <Seg
              options={filters}
              value={filter}
              onChange={setFilter}
              accessibilityLabel={eco.enquiries.filter}
              testID="enquiries-filter"
            />
          </View>
          <EnquiryList filter={filter} />
        </View>
      </Column>
    </ScrollView>
  );
}
