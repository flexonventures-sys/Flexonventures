/**
 * The pre-match check (NEW-023, REF-013; 17.B, 17.C.4, 17.C.5): before any tap area, the referee checks the
 * court, the category, both sides, the format, the connection, and records the toss, the choice, the side at
 * their left and each team's starting server. The choices are kept on the device until scoring starts.
 */
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import type { QueueStatus } from '@/api/hooks';
import { choiceText, scorerCopy as copy } from '@/copy/ref';
import type { MatchView } from '@/contract';
import type { PlayerIndex, Side, TossChoice } from '@/contract/rules';
import { Button, Chip, Text } from '@/ui';

import { readDraft, writeDraft } from './device';
import { formatLine, fullLine, fullNames, other, roundText, sideName } from './model';
import type { Send } from './sheets';

type Draft = { tossWinner: Side | null; choice: TossChoice; ends: Side; firstPick: Side; starting: [PlayerIndex | null, PlayerIndex | null] };
const CHOICES: TossChoice[] = ['serve', 'receive', 'end', 'defer'];
const isSide = (v: unknown): v is Side => v === 0 || v === 1;
const isPlayer = (v: unknown): v is PlayerIndex | null => v === 0 || v === 1 || v === null;

function parse(raw: unknown): Draft | null {
  const d = raw as Partial<Draft> | null;
  if (!d || typeof d !== 'object') return null;
  const starting = Array.isArray(d.starting) && d.starting.length === 2 && d.starting.every(isPlayer) ? (d.starting as Draft['starting']) : null;
  if (!(d.tossWinner === null || isSide(d.tossWinner)) || !CHOICES.includes(d.choice as TossChoice) || !isSide(d.ends) || !isSide(d.firstPick) || !starting) return null;
  return { tossWinner: d.tossWinner, choice: d.choice as TossChoice, ends: d.ends, firstPick: d.firstPick, starting };
}

function Row({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View className="gap-0.5 border-b border-line py-2.5 md:flex-row md:gap-4" testID={testID}>
      <Text variant="label" tone="muted" className="text-[13px] md:w-[160px]">
        {label}
      </Text>
      <Text variant="body-strong" className="min-w-0 flex-1">
        {value}
      </Text>
    </View>
  );
}

function Pick({ label, children, testID }: { label: string; children: React.ReactNode; testID: string }) {
  return (
    <View className="gap-2" testID={testID}>
      <Text variant="label-strong" className="text-[13px]">
        {label}
      </Text>
      <View className="flex-row flex-wrap gap-2" role="radiogroup" accessibilityLabel={label}>
        {children}
      </View>
    </View>
  );
}

export function PreMatchCheck({ match, court, status, send }: { match: MatchView; court: number; status: QueueStatus; send: Send }) {
  const key = `flexon-ref-check/${match.id}`;
  const doubles = match.rules.format === 'doubles';
  const fresh: Draft = { tossWinner: null, choice: 'serve', ends: 0, firstPick: match.firstServer, starting: doubles ? [null, null] : [0, 0] };
  const [draft, setDraft] = useState<Draft>(() => readDraft(key, parse) ?? fresh);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => writeDraft(key, draft), [key, draft]);
  const set = (patch: Partial<Draft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const { tossWinner, choice } = draft;
  const firstServer: Side | null = tossWinner === null ? null : choice === 'serve' ? tossWinner : choice === 'receive' ? other(tossWinner) : draft.firstPick;
  const offline = status === 'offline';

  const start = async () => {
    if (tossWinner === null || firstServer === null) return setError(copy.tossNeeded);
    const [a, b] = draft.starting;
    if (a === null || b === null) return setError(copy.startingNeeded);
    setBusy(true);
    const refused = await send({ type: 'setup', tossWinner, choice, firstServer, ends: draft.ends, startingServers: [a, b] });
    setBusy(false);
    if (refused) return setError(refused);
    writeDraft(key, null);
  };

  const sideChips = (value: Side | null, onPick: (s: Side) => void, prefix: string) =>
    ([0, 1] as Side[]).map((s) => <Chip key={s} label={sideName(match, s)} selected={value === s} onPress={() => onPick(s)} testID={`${prefix}-${s}`} />);

  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="px-4 pb-10 pt-5 md:px-6 lg:px-8" testID="ref-check">
      <View className="w-full max-w-[880px] gap-6 self-center lg:flex-row lg:items-start lg:gap-10">
        <View className="gap-1 lg:flex-1">
          <Text variant="section" heading={2}>
            {copy.checkTitle}
          </Text>
          <Text variant="body" tone="muted" className="mb-2">
            {copy.checkLead}
          </Text>
          <Row label={copy.checkCourt} value={copy.courtOnly(court)} testID="check-court" />
          <Row label={copy.checkCategory} value={`${match.categoryName}, ${roundText(match.round)}`} testID="check-category" />
          <Row label={copy.checkSides} value={copy.versus(fullLine(match, 0), fullLine(match, 1))} testID="check-sides" />
          <Row label={copy.checkFormat} value={formatLine(match.rules)} testID="check-format" />
          <Row label={copy.firstServer} value={firstServer === null ? '–' : copy.firstServerLine(sideName(match, firstServer))} testID="check-first" />
          <Row label={copy.checkConnection} value={offline ? copy.checkOffline : copy.checkOnline} testID="check-connection" />
        </View>
        <View className="gap-5 lg:flex-1">
          <Text variant="card" heading={3}>
            {copy.toss}
          </Text>
          <Pick label={copy.tossWinner} testID="check-toss">
            {sideChips(tossWinner, (s) => set({ tossWinner: s }), 'toss')}
          </Pick>
          <Pick label={copy.tossChoice} testID="check-choice">
            {CHOICES.map((c) => (
              <Chip key={c} label={choiceText[c]} selected={choice === c} onPress={() => set({ choice: c })} testID={`choice-${c}`} />
            ))}
          </Pick>
          {choice === 'end' || choice === 'defer' ? (
            <Pick label={copy.firstServer} testID="check-firstpick">
              {sideChips(draft.firstPick, (s) => set({ firstPick: s }), 'first')}
            </Pick>
          ) : null}
          <Pick label={copy.leftSide} testID="check-ends">
            {sideChips(draft.ends, (s) => set({ ends: s }), 'ends')}
          </Pick>
          {doubles
            ? ([0, 1] as Side[]).map((s) => (
                <Pick key={s} label={copy.startingServer(sideName(match, s))} testID={`check-starting-${s}`}>
                  {fullNames(match, s).map((name, i) => (
                    <Chip
                      key={name}
                      label={name}
                      selected={draft.starting[s] === i}
                      onPress={() => set({ starting: s === 0 ? [i === 1 ? 1 : 0, draft.starting[1]] : [draft.starting[0], i === 1 ? 1 : 0] })}
                      testID={`starting-${s}-${i}`}
                    />
                  ))}
                </Pick>
              ))
            : null}
          {error ? (
            <Text role="alert" aria-live="assertive" variant="label" tone="live" className="text-[13.5px]" testID="check-error">
              {error}
            </Text>
          ) : null}
          <Button label={copy.startScoring} variant="primary" size="lg" fullWidth onPress={() => void start()} loading={busy} testID="check-start" />
        </View>
      </View>
    </ScrollView>
  );
}
