/**
 * ORG-061 (D-25): the registration link block. The public page and the direct entry link, Copy link, Share on
 * WhatsApp through the system share sheet, the QR code of the entry link with Download QR, and Preview as a player.
 * Shown after Publish and in the Registration tab.
 */
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, type OutputOf } from '@/api/hooks';
import { oc } from '@/copy/organiser-create';
import { formatDate, formatDateRange } from '@/lib/format';
import { staticColors } from '@/theme';
import { Button, QrCode, Text, useHydrated } from '@/ui';

import { Note } from './parts';
import { feeText } from './summary';
import { copyText, download, origin, qrPng, shareText } from './web';

type TournamentView = OutputOf<'tournaments', 'get'>;

function LinkLine({ label, url, testID }: { label: string; url: string; testID: string }) {
  return (
    <View className="gap-0.5 border-b border-line py-2.5">
      <Text variant="meta" tone="muted">
        {label}
      </Text>
      <Text testID={testID} variant="body-strong" selectable className="break-all">
        {url}
      </Text>
    </View>
  );
}

export function RegistrationLinks({
  t,
  testID = 'reg-links',
}: {
  t: TournamentView;
  testID?: string;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [note, setNote] = useState<{ text: string; tone: 'ok' | 'live' } | null>(null);
  const base = hydrated ? origin() : '';
  const page = `${base}${t.links.page}`;
  const entry = `${base}${t.links.entry}`;
  const p = oc.published;
  const newCaptain = useApiMutation('tournaments', 'newCaptainLink');
  // A league: the captain link (the team entry) is private, with its secret key; the player registration is public.
  const offered = t.categories.filter((c) => c.isOffered);
  const captainUrl = t.links.captain ? `${base}${t.links.captain}` : null;
  const perCategory =
    t.type === 'league'
      ? offered.flatMap((c) =>
          c.isInviteOnly
            ? captainUrl
              ? [{ id: c.id, kind: 'captain', label: p.captainLink, url: captainUrl }]
              : []
            : offered.length > 1
              ? [{ id: c.id, kind: 'player', label: c.discipline === 'singles' ? p.playerLink : p.categoryLink(c.name), url: `${entry}?category=${encodeURIComponent(c.id)}` }]
              : [],
        )
      : [];
  const hasCaptain = t.type === 'league' && offered.some((c) => c.isInviteOnly);
  const makeCaptain = async () => {
    try {
      await newCaptain.mutateAsync({ tournamentId: t.id });
      setNote({ text: p.captainMade, tone: 'ok' });
    } catch {
      setNote({ text: p.captainFailed, tone: 'live' });
    }
  };
  const copyOne = async (label: string, url: string) =>
    setNote((await copyText(url)) ? { text: p.copiedThis(label), tone: 'ok' } : { text: p.copyFailed, tone: 'live' });

  const copy = async () =>
    setNote(
      (await copyText(entry))
        ? { text: p.copied, tone: 'ok' }
        : { text: p.copyFailed, tone: 'live' },
    );
  const share = async () => {
    const s = t.share;
    const fee = s.feeFromPaise !== null && s.feeUnit ? feeText(s.feeFromPaise, s.feeUnit) : null;
    const outcome = await shareText(
      s.name,
      p.shareMessage(s.name, formatDateRange(s.startsOn, s.endsOn), s.venueName, fee, entry),
    );
    if (outcome === 'copied') setNote({ text: p.shareCopied, tone: 'ok' });
    if (outcome === 'failed') setNote({ text: p.copyFailed, tone: 'live' });
  };
  const save = async () => {
    const png = await qrPng(entry, staticColors.ink, staticColors.paper);
    if (png && download(png, `${t.id}-entry-qr.png`)) setNote({ text: p.downloaded, tone: 'ok' });
  };

  return (
    <View testID={testID} className="gap-5 md:flex-row md:items-start">
      <View className="min-w-0 md:flex-1">
        <LinkLine label={p.page} url={page} testID={`${testID}-page`} />
        <LinkLine label={p.entry} url={entry} testID={`${testID}-entry`} />
        <View className="mt-4 flex-row flex-wrap gap-2.5">
          <Button
            testID={`${testID}-copy`}
            label={p.copy}
            accessibilityLabel={p.copyLabel}
            icon="list"
            onPress={() => void copy()}
          />
          <Button
            testID={`${testID}-share`}
            label={p.share}
            icon="arrow"
            variant="secondary"
            onPress={() => void share()}
          />
          <Button
            testID={`${testID}-preview`}
            label={p.previewAsPlayer}
            icon="user"
            variant="secondary"
            onPress={() => router.push(t.links.entry as Href)}
          />
        </View>
        {perCategory.length > 0 || hasCaptain ? (
          <View className="mt-5" testID={`${testID}-categories`}>
            <Text variant="label-strong">{p.byCategory}</Text>
            {hasCaptain ? (
              <View className="mt-2 flex-row flex-wrap items-center gap-2" testID={`${testID}-captain-note`}>
                <Text variant="meta" tone="muted" className="min-w-0 flex-1">
                  {captainUrl ? p.captainPrivate : p.captainNone}
                </Text>
                <Button
                  testID={`${testID}-captain-new`}
                  label={captainUrl ? p.newCaptainLink : p.makeCaptainLink}
                  accessibilityLabel={captainUrl ? p.newCaptainLinkLabel : p.makeCaptainLink}
                  variant="outline"
                  size="sm"
                  loading={newCaptain.isPending}
                  onPress={() => void makeCaptain()}
                />
              </View>
            ) : null}
            {perCategory.map((c) => (
              <View key={c.id} className="flex-row flex-wrap items-end justify-between gap-2 border-b border-line">
                <View className="min-w-0 flex-1">
                  <LinkLine label={c.label} url={c.url} testID={`${testID}-cat-${c.kind}`} />
                </View>
                <View className="pb-2">
                  <Button
                    testID={`${testID}-copy-${c.kind}`}
                    label={p.copy}
                    accessibilityLabel={p.copyThis(c.label)}
                    variant="outline"
                    size="sm"
                    onPress={() => void copyOne(c.label, c.url)}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}
        <Note testID={`${testID}-note`} text={note?.text ?? null} tone={note?.tone} />
        {t.entryPhase === 'not_open' ? (
          <Text variant="meta" tone="muted" className="mt-2">
            {p.titleLater(formatDate(t.entriesOpenAt))}
          </Text>
        ) : null}
      </View>
      <View className="items-start gap-2.5">
        {base ? (
          <QrCode testID={`${testID}-qr`} value={entry} accessibilityLabel={p.qr} size={168} />
        ) : (
          <View className="h-[168px] w-[168px] bg-sunken" />
        )}
        <Text variant="meta" tone="muted" className="max-w-[200px]">
          {p.qrNote}
        </Text>
        <Button
          testID={`${testID}-download`}
          label={p.download}
          icon="down"
          variant="outline"
          size="sm"
          onPress={() => void save()}
        />
      </View>
    </View>
  );
}
