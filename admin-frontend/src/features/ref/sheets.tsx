/**
 * The scorer's sheets: time-out by kind (REF-006, REF-015), penalty behind a confirm step (REF-016),
 * retirement confirmed twice (REF-017), "Undo to" with every rally it removes named (REF-018), the menu
 * and the keyboard path of the slide to confirm (NEW-022). Every action goes through the rally queue.
 */
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import type { Tap } from '@/api/hooks';
import { penaltyAppliedText, penaltyLevelText, scorerCopy as copy, timeoutKindText } from '@/copy/ref';
import type { MatchView } from '@/contract';
import type { MatchEvent, MatchState, PenaltyLevel, PlayerIndex, ScoringRules, Side, TimeoutKind } from '@/contract/rules';
import { formatTime } from '@/lib/format';
import { Button, Chip, Field, Sheet, Switch, Text, cx } from '@/ui';

import { fullNames, penaltyEffect, playerName, sideName, standardUsed } from './model';

export type Send = (tap: Tap) => Promise<string | null>;
const SIDES: Side[] = [0, 1];

/**
 * The footer of a review step: Back and the red action side by side, or stacked below 480 px (the action full
 * width on top), so the action always says in full what it does.
 */
function ReviewFooter({ children }: { children: (fit: { fullWidth: boolean; back?: string; action?: string }) => [React.ReactNode, React.ReactNode] }) {
  const { width } = useWindowDimensions();
  const narrow = width < 480;
  return <View className={narrow ? 'flex-col-reverse gap-2' : 'flex-row gap-3'}>{children(narrow ? { fullWidth: true } : { fullWidth: false, back: 'flex-1', action: 'flex-[2]' })}</View>;
}

function Group({ label, children, testID }: { label: string; children: React.ReactNode; testID?: string }) {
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

function ErrorLine({ text, testID }: { text: string | null; testID: string }) {
  return text ? (
    <Text role="alert" aria-live="assertive" variant="label" tone="live" className="text-[13.5px]" testID={testID}>
      {text}
    </Text>
  ) : null;
}

// ---------- time-out ----------

const KINDS = ['standard', 'medical', 'referee', 'equipment'] as const satisfies readonly TimeoutKind[];

export function TimeoutSheet({ visible, onClose, match, score, rules, send }: { visible: boolean; onClose: () => void; match: MatchView; score: MatchState; rules: ScoringRules; send: Send }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]>('standard');
  const [side, setSide] = useState<Side | null>(null);
  const [player, setPlayer] = useState<PlayerIndex>(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const doubles = match.players[0].length > 1 || match.players[1].length > 1;

  const start = async () => {
    if (side === null) return setError(copy.penaltySideNeeded);
    if (kind === 'medical' && (score.medicalTimeoutsLeft[side][player] ?? 0) === 0) return setError(copy.medicalNone);
    setBusy(true);
    const refused = await send({ type: 'timeout', side, kind, ...(kind === 'medical' ? { player } : {}) });
    setBusy(false);
    if (refused) return setError(refused === 'That side has no timeout left in this game' ? copy.timeoutNone : refused);
    setError(null);
    setSide(null);
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={copy.timeoutTitle}
      testID="timeout-sheet"
      footer={<Button label={copy.timeoutStart} variant="primary" fullWidth onPress={() => void start()} loading={busy} testID="timeout-start" />}
    >
      <View className="gap-5 pt-1">
        <Group label={copy.timeoutKind} testID="timeout-kinds">
          {KINDS.map((k) => (
            <Chip
              key={k}
              label={timeoutKindText[k]}
              selected={kind === k}
              onPress={() => {
                setKind(k);
                setError(null);
              }}
              testID={`timeout-kind-${k}`}
            />
          ))}
        </Group>
        <Text variant="body-sm" tone="muted" testID="timeout-note">
          {kind === 'standard' ? copy.timeoutNote.standard(rules.timeoutsPerGame) : copy.timeoutNote[kind]}
        </Text>
        <Group label={copy.timeoutSide}>
          {SIDES.map((s) => {
            const used = standardUsed(score, rules, s);
            return (
              <Chip
                key={s}
                label={sideName(match, s)}
                note={kind === 'standard' ? copy.timeoutUsedShort(used.used, used.of) : undefined}
                accessibilityLabel={kind === 'standard' ? `${sideName(match, s)}, ${copy.timeoutUsed(used.used, used.of)}` : sideName(match, s)}
                selected={side === s}
                onPress={() => {
                  setSide(s);
                  setError(null);
                }}
                testID={`timeout-side-${s}`}
              />
            );
          })}
        </Group>
        {kind === 'medical' && side !== null && doubles ? (
          <Group label={copy.timeoutPlayer}>
            {fullNames(match, side).map((name, i) => {
              const used = (score.medicalTimeoutsLeft[side][i] ?? 0) === 0;
              return (
                <Chip
                  key={name}
                  label={name}
                  note={used ? copy.medicalUsed : undefined}
                  selected={player === i}
                  onPress={() => {
                    setPlayer(i === 1 ? 1 : 0);
                    setError(null);
                  }}
                  testID={`timeout-player-${i}`}
                />
              );
            })}
          </Group>
        ) : null}
        <ErrorLine text={error} testID="timeout-error" />
      </View>
    </Sheet>
  );
}

// ---------- penalty ----------

const LEVELS: PenaltyLevel[] = ['verbal', 'technical_warning', 'technical_foul'];

export function PenaltySheet({ visible, onClose, match, score, preview: previewTap, send, onDone }: { visible: boolean; onClose: () => void; match: MatchView; score: MatchState; preview: (tap: Tap) => MatchState | null; send: Send; onDone: (text: string) => void }) {
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [level, setLevel] = useState<PenaltyLevel>('verbal');
  const [side, setSide] = useState<Side | null>(null);
  const [player, setPlayer] = useState<PlayerIndex | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const doubles = match.players[0].length > 1 || match.players[1].length > 1;
  const close = () => {
    setStep('form');
    setError(null);
    onClose();
  };
  const penalty = side === null ? null : { side, level, reason: reason.trim(), ...(player === null ? {} : { player }) };
  // The queue's own preview of the tap (escalation and point change), offline too: no rules maths here.
  const after = penalty && penalty.reason ? previewTap({ type: 'penalty', ...penalty }) : null;
  const preview = penalty && after ? penaltyEffect(score, after, penalty.level) : null;

  const review = () => {
    if (side === null) return setError(copy.penaltySideNeeded);
    if (!reason.trim()) return setError(copy.penaltyReasonNeeded);
    setError(null);
    setStep('confirm');
  };
  const give = async () => {
    if (!penalty || !preview) return;
    setBusy(true);
    const refused = await send({ type: 'penalty', ...penalty });
    setBusy(false);
    if (refused) return setError(refused);
    onDone(copy.penaltyDone(penaltyAppliedText[preview.applied], sideName(match, penalty.side)));
    setSide(null);
    setPlayer(null);
    setReason('');
    close();
  };

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={step === 'form' ? copy.penaltyTitle : copy.penaltyConfirmTitle}
      testID="penalty-sheet"
      footer={
        step === 'form' ? (
          <Button label={copy.penaltyReview} variant="primary" fullWidth onPress={review} testID="penalty-review" />
        ) : (
          <ReviewFooter>
            {(fit) => [
              <Button key="back" label={copy.back} variant="outline" onPress={() => setStep('form')} fullWidth={fit.fullWidth} className={fit.back} testID="penalty-back" />,
              <Button key="give" label={copy.penaltyGive(penaltyLevelText[level])} accessibilityLabel={`${copy.penaltyGive(penaltyLevelText[level])}, ${side === null ? '' : sideName(match, side)}`} variant="danger" onPress={() => void give()} loading={busy} fullWidth={fit.fullWidth} className={fit.action} testID="penalty-give" />,
            ]}
          </ReviewFooter>
        )
      }
    >
      {step === 'form' ? (
        <View className="gap-5 pt-1">
          <Group label={copy.penaltyLevel}>
            {LEVELS.map((l) => (
              <Chip key={l} label={penaltyLevelText[l]} selected={level === l} onPress={() => setLevel(l)} testID={`penalty-level-${l}`} />
            ))}
          </Group>
          <Group label={copy.penaltySide}>
            {SIDES.map((s) => (
              <Chip
                key={s}
                label={sideName(match, s)}
                selected={side === s}
                onPress={() => {
                  setSide(s);
                  setPlayer(null);
                  setError(null);
                }}
                testID={`penalty-side-${s}`}
              />
            ))}
          </Group>
          {doubles && side !== null ? (
            <Group label={copy.penaltyPlayer}>
              <Chip label={copy.penaltyTeam} selected={player === null} onPress={() => setPlayer(null)} testID="penalty-player-team" />
              {fullNames(match, side).map((name, i) => (
                <Chip key={name} label={name} selected={player === i} onPress={() => setPlayer(i === 1 ? 1 : 0)} testID={`penalty-player-${i}`} />
              ))}
            </Group>
          ) : null}
          <Group label={copy.penaltyReason}>
            {copy.reasons.map((r) => (
              <Chip
                key={r}
                label={r}
                selected={reason === r}
                onPress={() => {
                  setReason(r);
                  setError(null);
                }}
                testID={`penalty-reason-${r.split(' ')[0]?.toLowerCase() ?? 'r'}`}
              />
            ))}
          </Group>
          <Field label={copy.penaltyReasonField} hint={copy.penaltyReasonHint} value={reason} onChangeText={setReason} maxLength={200} testID="penalty-reason" />
          <ErrorLine text={error} testID="penalty-error" />
        </View>
      ) : penalty && preview ? (
        <View className="gap-3 pt-1" testID="penalty-confirm">
          <Text variant="body-strong">{`${penaltyLevelText[level]}: ${sideName(match, penalty.side)}${player === null ? '' : `, ${playerName(match, penalty.side, player)}`}`}</Text>
          <Text variant="body">{penalty.reason}</Text>
          {preview.applied !== level ? (
            <Text variant="body-strong" tone="live" testID="penalty-escalates">
              {copy.penaltyBecomes(penaltyLevelText[level], penaltyAppliedText[preview.applied])}
            </Text>
          ) : null}
          <Text variant="body" testID="penalty-effect">
            {preview.changesScore ? copy.penaltyScore(preview.call) : copy.penaltyNoScore}
          </Text>
          <ErrorLine text={error} testID="penalty-error" />
        </View>
      ) : null}
    </Sheet>
  );
}

// ---------- retirement ----------

export function RetireSheet({ visible, onClose, match, send, onDone }: { visible: boolean; onClose: () => void; match: MatchView; send: Send; onDone: (text: string) => void }) {
  const [step, setStep] = useState<'form' | 'sure' | 'final'>('form');
  const [side, setSide] = useState<Side | null>(null);
  const [player, setPlayer] = useState<PlayerIndex | null>(null);
  const [partner, setPartner] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const doubles = match.players[0].length > 1 || match.players[1].length > 1;
  const why = reason === 'Other' ? other.trim() : (reason ?? '');
  const continues = doubles && player !== null && partner;
  const close = () => {
    setStep('form');
    setError(null);
    onClose();
  };
  const review = () => {
    if (side === null || !why) return setError(copy.retireNeeded);
    setError(null);
    setStep('sure');
  };
  const retire = async () => {
    if (side === null || !why) return;
    setBusy(true);
    const refused = await send({ type: 'retirement', side, reason: why, ...(player === null ? {} : { player }), ...(continues ? { partnerContinues: true } : {}) });
    setBusy(false);
    if (refused) return setError(refused);
    onDone(continues ? copy.playerRetired(playerName(match, side, player)) : copy.retired(sideName(match, side)));
    setSide(null);
    setPlayer(null);
    setPartner(false);
    setReason(null);
    setOther('');
    close();
  };

  const who = side === null ? '' : continues ? playerName(match, side, player) : sideName(match, side);
  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={copy.retireTitle}
      testID="retire-sheet"
      footer={
        step === 'form' ? (
          <Button label={copy.retireReview} variant="primary" fullWidth onPress={review} testID="retire-review" />
        ) : (
          <ReviewFooter>
            {(fit) => [
              <Button key="back" label={copy.back} variant="outline" onPress={() => setStep('form')} fullWidth={fit.fullWidth} className={fit.back} testID="retire-back" />,
              step === 'sure' ? (
                <Button key="yes" label={copy.retireYes} variant="danger" onPress={() => (continues ? void retire() : setStep('final'))} loading={busy} fullWidth={fit.fullWidth} className={fit.action} testID="retire-yes" />
              ) : (
                <Button key="final" label={copy.retireFinal} variant="danger" onPress={() => void retire()} loading={busy} fullWidth={fit.fullWidth} className={fit.action} testID="retire-final" />
              ),
            ]}
          </ReviewFooter>
        )
      }
    >
      {step === 'form' ? (
        <View className="gap-5 pt-1">
          <Group label={copy.retireSide}>
            {SIDES.map((s) => (
              <Chip
                key={s}
                label={sideName(match, s)}
                selected={side === s}
                onPress={() => {
                  setSide(s);
                  setPlayer(null);
                  setPartner(false);
                  setError(null);
                }}
                testID={`retire-side-${s}`}
              />
            ))}
          </Group>
          {doubles && side !== null ? (
            <Group label={copy.retireWho}>
              <Chip
                label={copy.retireWhole}
                selected={player === null}
                onPress={() => {
                  setPlayer(null);
                  setPartner(false);
                }}
                testID="retire-who-side"
              />
              {fullNames(match, side).map((name, i) => (
                <Chip key={name} label={name} selected={player === i} onPress={() => setPlayer(i === 1 ? 1 : 0)} testID={`retire-who-${i}`} />
              ))}
            </Group>
          ) : null}
          {doubles && player !== null ? <Switch label={copy.retirePartner} detail={copy.retirePartnerNote} value={partner} onChange={setPartner} testID="retire-partner" /> : null}
          <Group label={copy.retireReason}>
            {copy.retireReasons.map((r) => (
              <Chip
                key={r}
                label={r}
                selected={reason === r}
                onPress={() => {
                  setReason(r);
                  setError(null);
                }}
                testID={`retire-reason-${r.toLowerCase()}`}
              />
            ))}
          </Group>
          {reason === 'Other' ? <Field label={copy.retireOther} value={other} onChangeText={setOther} maxLength={200} testID="retire-other" /> : null}
          <ErrorLine text={error} testID="retire-error" />
        </View>
      ) : (
        <View className="gap-3 pt-1" testID={`retire-step-${step}`}>
          <Text variant="body-strong">{continues ? copy.retireConfirm1Partner(who, why) : copy.retireConfirm1(who, why)}</Text>
          {step === 'final' ? (
            <Text variant="body-strong" tone="live">
              {copy.retireConfirm2}
            </Text>
          ) : null}
          <ErrorLine text={error} testID="retire-error" />
        </View>
      )}
    </Sheet>
  );
}

// ---------- undo to ----------

export function UndoToSheet({
  visible,
  onClose,
  match,
  log,
  savedCount,
  describe,
  undoTo,
}: {
  visible: boolean;
  onClose: () => void;
  match: MatchView;
  /** The queue's log, accepted and saved: rallies saved on this phone are listed too (after an offline reload). */
  log: readonly MatchEvent[];
  savedCount: number;
  describe: (from: string) => { removedCount: number; calls: string[]; text: string } | null;
  undoTo: (from: string) => Promise<string | null>;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Newest first; each rally is named by the call after it, which the queue's description gives.
  const rows = visible
    ? log
        .filter((e): e is Extract<MatchEvent, { type: 'rally' }> => e.type === 'rally')
        .slice(-20)
        .reverse()
        .map((e) => ({ clientId: e.clientId, winner: e.winner, at: e.at, after: describe(e.clientId)?.calls[0] ?? '' }))
    : [];
  const description = picked ? describe(picked) : null;
  const close = () => {
    setPicked(null);
    setError(null);
    onClose();
  };
  const go = async () => {
    if (!picked) return;
    setBusy(true);
    const refused = await undoTo(picked);
    setBusy(false);
    if (refused) return setError(refused);
    close();
  };
  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={picked ? copy.undoToConfirm : copy.undoToTitle}
      testID="undoto-sheet"
      footer={
        picked ? (
          <View className="flex-row gap-3">
            <Button label={copy.back} variant="outline" onPress={() => setPicked(null)} className="flex-1" testID="undoto-back" />
            <Button label={copy.undoToAction} variant="danger" onPress={() => void go()} loading={busy} disabled={!description} className="flex-[2]" testID="undoto-confirm" />
          </View>
        ) : undefined
      }
    >
      {picked ? (
        <View className="gap-2 pt-1" testID="undoto-describe">
          <Text variant="body-strong">{description?.text ?? copy.undoToEmpty}</Text>
          <Text variant="body-sm" tone="muted">
            {copy.undoToLead}
          </Text>
          <ErrorLine text={error} testID="undoto-error" />
        </View>
      ) : (
        <View className="gap-1 pt-1">
          <Text variant="body-sm" tone="muted" className="mb-2">
            {copy.undoToLead}
          </Text>
          {savedCount > 0 ? (
            <Text variant="body-sm" tone="warn" className="mb-2" testID="undoto-queued">
              {copy.undoToQueued(savedCount)}
            </Text>
          ) : null}
          {rows.length === 0 ? (
            <Text variant="body" testID="undoto-empty">
              {copy.undoToEmpty}
            </Text>
          ) : (
            rows.map((row, i) => (
              <Pressable
                key={row.clientId}
                role="button"
                accessibilityLabel={copy.undoToRowLabel(row.after, sideName(match, row.winner))}
                onPress={() => setPicked(row.clientId)}
                className={cx('min-h-[52px] flex-row items-center gap-3 border-b border-line py-2', i === 0 && 'border-t')}
                testID={`undoto-row-${i}`}
              >
                <Text variant="display-sm" className="w-[104px]">
                  {row.after}
                </Text>
                <Text variant="body" className="min-w-0 flex-1" numberOfLines={1}>
                  {copy.undoToRow(sideName(match, row.winner))}
                </Text>
                <Text variant="meta" tone="muted" numeric>
                  {formatTime(row.at)}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      )}
    </Sheet>
  );
}

// ---------- menu and the keyboard confirm ----------

/** Phones: the controls that do not fit beside Undo and Time-out. */
export function MoreSheet({ visible, onClose, items }: { visible: boolean; onClose: () => void; items: { label: string; note?: string; onPress: () => void; disabled?: boolean; testID: string }[] }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={copy.more} testID="ref-more-sheet">
      <View className="gap-2 pt-1">
        {items.map((item) => (
          <View key={item.testID} className="gap-1">
            <Button label={item.label} variant="secondary" fullWidth onPress={item.onPress} disabled={item.disabled} testID={item.testID} />
            {item.note ? (
              <Text variant="meta" tone="muted" className="px-2">
                {item.note}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </Sheet>
  );
}

export function MenuSheet({ visible, onClose, savedCount, isOrganiser, onLogOut, onCloseScorer, busy }: { visible: boolean; onClose: () => void; savedCount: number; isOrganiser: boolean; onLogOut: () => void; onCloseScorer: () => void; busy: boolean }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={copy.menuTitle} variant="dialog" testID="ref-menu-sheet">
      <View className="gap-3 pt-1">
        {isOrganiser ? (
          <Button label={copy.closeScorer} variant="primary" fullWidth onPress={onCloseScorer} testID="ref-close-scorer" />
        ) : (
          <>
            <Text variant="body">{copy.logOutBody}</Text>
            {savedCount > 0 ? (
              <Text variant="body-strong" tone="warn" testID="ref-logout-warn">
                {copy.logOutWarn(savedCount)}
              </Text>
            ) : null}
            <Button label={copy.logOut} variant="primary" fullWidth onPress={onLogOut} loading={busy} testID="ref-logout" />
          </>
        )}
      </View>
    </Sheet>
  );
}

export function ConfirmDialog({ visible, onClose, line, onConfirm, busy }: { visible: boolean; onClose: () => void; line: string; onConfirm: () => void; busy: boolean }) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={copy.confirmTitle}
      variant="dialog"
      testID="confirm-dialog"
      footer={
        <View className="flex-row gap-3">
          <Button label={copy.cancel} variant="outline" onPress={onClose} className="flex-1" testID="confirm-cancel" />
          <Button label={copy.confirmAction} variant="primary" onPress={onConfirm} loading={busy} className="flex-[2]" testID="confirm-yes" />
        </View>
      }
    >
      <Text variant="body" className="pt-1">
        {copy.confirmBody(line)}
      </Text>
    </Sheet>
  );
}
