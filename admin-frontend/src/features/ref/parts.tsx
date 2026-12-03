/**
 * The scorer's pieces, always on the dark slab (approved design, `#ref`): the header with the connection
 * pill, the big score call, the two tap zones and the status strips. Motion only explains: the call and the
 * points roll, the serving ball moves on a side out, the zones swap on an end change (D-19).
 */
import { useState, type ReactNode } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { scorerCopy as copy } from '@/copy/ref';
import { motion, useReducedMotion } from '@/theme';
import { AnimatedView, Button, ConnectionPill, Icon, PressScale, RollingNumber, ServeDot, Text, cssEasing, cx, type IconName, type RollDirection } from '@/ui';

import type { QueueStatus } from '@/api/hooks';
import { DemoDock } from '@/features/demo';

// ---------- header ----------

export type HeaderProps = { title: string; sub: string; status: QueueStatus | null; onMenu: () => void; menuLabel: string; extra?: ReactNode };

// A conflict is only known from the backend's answer, so the device is online then (REF-008).
const statusText: Record<QueueStatus, string> = { online: copy.online, offline: copy.offline, syncing: copy.syncing, synced: copy.synced, conflict: copy.online };

export function Header({ title, sub, status, onMenu, menuLabel, extra }: HeaderProps) {
  return (
    <View className="min-h-[56px] flex-row items-center gap-1.5 border-b border-slab-line py-1 pl-1.5 pr-3 md:pl-4 md:pr-6" testID="ref-header">
      <Pressable role="button" accessibilityLabel={menuLabel} onPress={onMenu} className="h-11 w-11 items-center justify-center rounded-full" testID="ref-menu">
        <Icon name="x" size={22} tone="on-slab" />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text variant="body-strong" tone="on-slab" numberOfLines={2} className="text-[14.5px]" heading={1} testID="ref-title">
          {title}
        </Text>
        <Text variant="meta" tone="on-slab-muted" numberOfLines={2} className="text-[12.5px]" testID="ref-sub">
          {sub}
        </Text>
      </View>
      {extra}
      <DemoDock where="header" />
      {status ? (
        <ConnectionPill
          online={status === 'online' || status === 'synced' || status === 'conflict'}
          label={statusText[status]}
          accessibilityLabel={copy.connection(statusText[status])}
          testID="ref-connection"
        />
      ) : null}
    </View>
  );
}

// ---------- the call ----------

export function Call({ call, sub, direction, compact, label }: { call: string; sub: string; direction: RollDirection; compact: boolean; label: string }) {
  return (
    <View className={cx('items-center', compact ? 'py-1' : 'pb-2 pt-2 md:pt-3')} testID="ref-call-block">
      <View role="status" aria-live="polite" accessibilityLabel={label}>
        <RollingNumber
          value={call}
          direction={direction}
          variant="display-xl"
          tone="on-slab"
          textClassName={compact ? 'text-[44px] leading-[44px]' : 'text-[64px] leading-[60px] md:text-[84px] md:leading-[78px]'}
          clipPad={4}
          accessibilityLabel={label}
          testID="ref-call"
        />
      </View>
      <Text variant="meta" tone="on-slab-muted" className="mt-0.5 text-[12.5px]" numberOfLines={1} testID="ref-call-sub">
        {sub}
      </Text>
    </View>
  );
}

// ---------- strips ----------

type StripTone = 'ball' | 'ok' | 'live' | 'slab';
const stripBox: Record<StripTone, string> = { ball: 'bg-ball', ok: 'bg-ok-fill', live: 'bg-live-fill', slab: 'bg-slab-2 border-y border-slab-line' };
const stripInk: Record<StripTone, { text: 'on-ball' | 'on-ok' | 'on-live' | 'on-slab'; icon: 'on-ball' | 'on-ok' | 'on-live' | 'on-slab' }> = {
  ball: { text: 'on-ball', icon: 'on-ball' },
  ok: { text: 'on-ok', icon: 'on-ok' },
  live: { text: 'on-live', icon: 'on-live' },
  slab: { text: 'on-slab', icon: 'on-slab' },
};

/** A full-width line under the header: a state the referee must know about, with at most one action. */
export function Strip({ tone, icon, text, action, onAction, onDismiss, testID, children }: { tone: StripTone; icon: IconName; text: string; action?: string; onAction?: () => void; onDismiss?: () => void; testID?: string; children?: ReactNode }) {
  const ink = stripInk[tone];
  return (
    <View testID={testID} role="status" aria-live="polite" className={cx('min-h-[44px] flex-row items-center gap-2.5 px-4 py-1.5 md:px-6', stripBox[tone])}>
      <Icon name={icon} size={18} tone={ink.icon} />
      <View className="min-w-0 flex-1">
        <Text variant="label" tone={ink.text} className="text-[13.5px] leading-[18px]">
          {text}
        </Text>
        {children}
      </View>
      {action && onAction ? (
        <Pressable role="button" accessibilityLabel={action} onPress={onAction} className="min-h-[44px] justify-center rounded-pill px-2" testID={testID ? `${testID}-action` : undefined}>
          <Text variant="label-strong" tone={tone === 'slab' ? 'ball' : ink.text} className="text-[13.5px] underline">
            {action}
          </Text>
        </Pressable>
      ) : null}
      {onDismiss ? (
        <Pressable role="button" accessibilityLabel={copy.dismiss} onPress={onDismiss} className="h-11 w-11 items-center justify-center rounded-full" testID={testID ? `${testID}-dismiss` : undefined}>
          <Icon name="x" size={16} tone={ink.icon} />
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------- tap zones ----------

export type ZoneLayout = 'stack' | 'row';

/** The points size for the room the digit has: big enough to read at arm's length in sunlight. */
function pointsClass(room: number): string {
  if (room >= 200) return 'text-[200px] leading-[184px]';
  if (room >= 148) return 'text-[148px] leading-[136px]';
  if (room >= 112) return 'text-[112px] leading-[104px]';
  if (room >= 84) return 'text-[84px] leading-[78px]';
  return 'text-[60px] leading-[56px]';
}

const ballIn: CSSAnimationKeyframes = {
  from: { transform: [{ translateX: -14 }, { scale: 0.6 }], opacity: 0 },
  to: { transform: [{ translateX: 0 }, { scale: 1 }], opacity: 1 },
};

export type ZoneProps = {
  /** 0: first (top on a phone, left on wide screens); 1: second. */
  position: 0 | 1;
  layout: ZoneLayout;
  names: string[];
  label: string;
  detail: string;
  points: number;
  status: string;
  gamesWon: number;
  gamesNeeded: number;
  serving: boolean;
  /** The player who serves next, highlighted with the ball. Null when the side receives. */
  servingPlayer: number | null;
  offCourt: number[];
  /** Match over: the winner stays lit, the loser dims. */
  result: 'won' | 'lost' | null;
  disabled: boolean;
  /** Another device or tab holds the scorer: the zone dims and says so (REF-012). */
  readOnly?: boolean;
  direction: RollDirection;
  onPress: () => void;
  testID: string;
};

export function Zone(p: ZoneProps) {
  const reduced = useReducedMotion();
  const [height, setHeight] = useState(0);
  const lit = p.result === 'won' || (p.result === null && p.serving);
  const first = p.position === 0;
  const stack = p.layout === 'stack';
  // Short zones (a phone on its side) keep names beside the points, as on a phone held upright.
  const inline = stack || (height > 0 && height < 320);
  // Court lines only where they cannot cross a name or the digit: none on a short zone, and the
  // content keeps to the back court, away from the kitchen line (critique items 5).
  const lines = !(height > 0 && height < 220);
  const room = stack ? (lines ? Math.min(height * 0.62, height * 0.73 - 24) : height * 0.62) : inline ? height * 0.62 : Math.min(height * 0.42, height / 2 - 24);
  const area = !lines ? 'inset-0' : stack ? (first ? 'left-0 right-0 top-0 bottom-[27%]' : 'left-0 right-0 bottom-0 top-[27%]') : first ? 'bottom-0 top-0 left-0 right-[27%]' : 'bottom-0 top-0 left-[27%] right-0';
  const transition = { transitionProperty: 'backgroundColor', transitionDuration: reduced ? 0 : motion.duration.medium, transitionTimingFunction: cssEasing.out } as const;
  const names = (
    <View className={cx('min-w-0', inline ? 'flex-1 pr-2' : 'items-center')}>
      {p.names.map((name, i) => {
        const serves = p.servingPlayer === i;
        const off = p.offCourt.includes(i);
        return (
          <View key={name + i} className={cx('flex-row items-center gap-2', !inline && 'justify-center')}>
            <Text variant="body-strong" tone="on-court" numberOfLines={1} className={cx('min-w-0 flex-shrink text-[17px] leading-[22px] md:text-[20px] md:leading-[26px]', off && 'line-through opacity-60')}>
              {name}
            </Text>
            {serves ? (
              <AnimatedView
                key={`${p.testID}-${i}`}
                testID={`${p.testID}-ball`}
                style={reduced ? undefined : { animationName: ballIn, animationDuration: motion.duration.medium, animationTimingFunction: cssEasing.spring }}
              >
                <ServeDot size={14} />
              </AnimatedView>
            ) : null}
          </View>
        );
      })}
      <Text variant="label" tone="on-court-muted" className="mt-1 min-h-[18px] text-[13px]" numberOfLines={1} testID={`${p.testID}-status`}>
        {p.status}
      </Text>
      <View className={cx('mt-1.5 flex-row items-center gap-1.5', !inline && 'justify-center')} testID={`${p.testID}-games`}>
        <Text variant="meta" tone="on-court-muted" className="mr-0.5 text-[12px] leading-[14px]">
          {copy.games}
        </Text>
        {Array.from({ length: p.gamesNeeded }, (_, i) => (
          <View key={i} className={cx('h-3 w-3 rounded-full', i < p.gamesWon ? 'bg-ball' : 'border-2 border-on-court-muted')} />
        ))}
      </View>
    </View>
  );
  const digit = <RollingNumber value={p.points} direction={p.direction} variant="score" tone="on-court" textClassName={pointsClass(room)} clipPad={6} testID={`${p.testID}-points`} />;
  return (
    <PressScale
      testID={p.testID}
      role="button"
      accessibilityLabel={`${p.label}. ${p.detail}`}
      aria-disabled={p.disabled}
      disabled={p.disabled}
      onPress={p.onPress}
      scaleTo={0.985}
      onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}
      className={cx('relative min-h-[88px] flex-1 overflow-hidden', (p.result === 'lost' || p.readOnly) && 'opacity-60')}
      style={{ touchAction: 'manipulation', userSelect: 'none' } as object}
    >
      <AnimatedView aria-hidden className={cx('absolute inset-0', lit ? 'bg-court' : 'bg-zone-b')} style={transition} />
      {/* court lines: the kitchen line near the net and the centre line to the baseline */}
      {!lines ? null : stack ? (
        <>
          <View aria-hidden className={cx('absolute left-0 right-0 h-0.5 bg-court-line opacity-40', first ? 'bottom-[27%]' : 'top-[27%]')} />
          <View aria-hidden className={cx('absolute left-1/2 w-0.5 bg-court-line opacity-40', first ? 'bottom-[27%] top-0' : 'bottom-0 top-[27%]')} />
        </>
      ) : (
        <>
          <View aria-hidden className={cx('absolute bottom-0 top-0 w-0.5 bg-court-line opacity-40', first ? 'right-[27%]' : 'left-[27%]')} />
          {inline ? null : <View aria-hidden className={cx('absolute top-1/2 h-0.5 bg-court-line opacity-40', first ? 'left-0 right-[27%]' : 'left-[27%] right-0')} />}
        </>
      )}
      <View aria-hidden pointerEvents="none" className={cx('absolute inset-0 border-[3px]', lit ? 'border-ball' : 'border-zone-edge')} />
      {p.disabled ? null : (
        <Text
          aria-hidden
          variant="meta-strong"
          tone="on-court-muted"
          className={cx('absolute text-[12px]', inline ? (first || !stack ? 'right-3 top-2.5' : 'bottom-2.5 right-3') : first ? 'left-3.5 top-3' : 'right-3.5 top-3')}
        >
          {copy.zoneHint}
        </Text>
      )}
      {inline ? (
        <View aria-hidden pointerEvents="none" className={cx('absolute flex-row items-center pl-[18px] pr-3', area)}>
          {names}
          {digit}
        </View>
      ) : (
        // Tall zones on wide screens: names above the centre line, the digit below it.
        <View aria-hidden pointerEvents="none" className={cx('absolute px-4', area)}>
          <View className="flex-1 items-center justify-end pb-4">{names}</View>
          <View className="flex-1 items-center justify-start pt-3">{digit}</View>
        </View>
      )}
      {p.readOnly ? (
        <View pointerEvents="none" className="absolute left-0 right-0 top-2.5 items-center px-3" testID={`${p.testID}-readonly`}>
          <View className="flex-row items-center gap-1.5 rounded-pill bg-slab px-3 py-1.5">
            <Icon name="lock" size={14} tone="on-slab" />
            <Text variant="meta-strong" tone="on-slab" className="text-[12.5px]">
              {copy.zoneReadOnly}
            </Text>
          </View>
        </View>
      ) : null}
    </PressScale>
  );
}

const swapFrom = (layout: ZoneLayout, position: 0 | 1): CSSAnimationKeyframes => {
  const d = position === 0 ? '60%' : '-60%';
  const t = layout === 'stack' ? { translateY: d } : { translateX: d };
  return { from: { transform: [t], opacity: 0.4 }, to: { transform: [layout === 'stack' ? { translateY: '0%' } : { translateX: '0%' }], opacity: 1 } };
};

/** The two zones, the side at the referee's left first. A change of ends swaps them with a short slide. */
export function Zones({ layout, swapKey, children }: { layout: ZoneLayout; swapKey: string; children: [ReactNode, ReactNode] }) {
  const reduced = useReducedMotion();
  const anim = (position: 0 | 1) =>
    reduced ? undefined : { animationName: swapFrom(layout, position), animationDuration: motion.duration.medium, animationTimingFunction: cssEasing.out };
  return (
    <View className={cx('min-h-0 flex-1 gap-1.5 px-4 md:px-6', layout === 'row' ? 'flex-row' : 'flex-col')} testID="ref-zones">
      <AnimatedView key={`a-${swapKey}`} className="min-h-0 flex-1" style={swapKey === 'start' ? undefined : anim(0)}>
        {children[0]}
      </AnimatedView>
      <AnimatedView key={`b-${swapKey}`} className="min-h-0 flex-1" style={swapKey === 'start' ? undefined : anim(1)}>
        {children[1]}
      </AnimatedView>
    </View>
  );
}

// ---------- panels that replace the zones ----------

export function Panel({ title, body, clock, testID, children }: { title: string; body?: string; clock?: string | null; testID: string; children?: ReactNode }) {
  return (
    <View className="mx-4 min-h-0 flex-1 justify-center gap-3 border-2 border-ball bg-slab-2 p-4 md:mx-6 md:w-full md:max-w-[640px] md:self-center md:p-6" testID={testID} role="region" accessibilityLabel={title}>
      <Text variant="display-lg" tone="on-slab" heading={2} className="md:text-display-xl">
        {title}
      </Text>
      {body ? (
        <Text variant="body" tone="on-slab-muted">
          {body}
        </Text>
      ) : null}
      {clock ? (
        <Text variant="display-md" tone="ball" role="timer" aria-live="off" testID={`${testID}-clock`}>
          {clock}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** A pill on the slab for the scorer's controls. */
export function SlabButton(props: { label: string; icon?: IconName; onPress: () => void; disabled?: boolean; flex?: 'wide' | 'one' | 'none'; tall?: boolean; accessibilityLabel?: string; testID: string; selected?: boolean }) {
  return (
    <Button
      label={props.label}
      icon={props.icon}
      variant="slab"
      size={props.tall ? 'md' : 'sm'}
      onPress={props.onPress}
      disabled={props.disabled}
      selected={props.selected}
      accessibilityLabel={props.accessibilityLabel}
      className={cx('min-w-0 px-3', slabEdge(props.selected), props.flex === 'wide' ? 'flex-[2.2]' : props.flex === 'none' ? undefined : 'flex-1', props.tall && 'min-h-[52px]')}
      testID={props.testID}
    />
  );
}

/** The 3:1 outline every control on the slab gets, so it shows in sunlight (critique items 3 and 6). */
export const slabEdge = (selected?: boolean) => cx('border-[1.5px]', selected ? 'border-paper' : 'border-slab-control-edge');

/**
 * The scorer's Undo: a slab pill whose label wraps to two lines instead of being cut, because it names what it
 * removes ("Undo: technical warning to Rao / Nair, counted as a technical foul"). Local to the scorer: the
 * kit's Button keeps one line.
 */
export function UndoButton({ label, onPress, disabled, accessibilityLabel, iconOnly, className, testID }: { label: string; onPress: () => void; disabled: boolean; accessibilityLabel: string; iconOnly?: boolean; className?: string; testID: string }) {
  return (
    <PressScale
      testID={testID}
      role="button"
      accessibilityLabel={accessibilityLabel}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      scaleTo={motion.pressScale}
      className={cx('min-h-[52px] min-w-0 flex-row items-center justify-center gap-2 rounded-pill bg-slab-2 py-1.5', iconOnly ? 'px-4' : 'px-5', slabEdge(false), disabled && 'opacity-[0.38]', className)}
    >
      <Icon name="undo" size={18} tone="on-slab" />
      <View className="min-w-0 flex-shrink">
        <Text variant="label" tone="on-slab" numberOfLines={2} className="text-center font-sans-semibold text-md leading-[19px]">
          {label}
        </Text>
      </View>
    </PressScale>
  );
}
