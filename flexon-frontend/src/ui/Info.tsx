/**
 * Help on a control: a small (i) beside it opens a short description box next to it. The kit's controls draw
 * the (i) by themselves when an `InfoProvider` above them has words for their `testID`; elsewhere nothing
 * changes. The box closes on a tap outside it, its close button or Escape.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, View, useWindowDimensions } from 'react-native';

import { kit } from '@/copy/en';

import { Icon } from './art/Icon';
import { Text } from './Text';
import { cx } from './cx';

/** The words for a control's `testID`, or undefined for none. */
export type InfoLookup = (id: string) => string | undefined;

type Open = { id: string; title: string; text: string; x: number; y: number; w: number; h: number };
type InfoContextValue = { lookup: InfoLookup; open: Open | null; show: (tip: Open) => void };

const InfoContext = createContext<InfoContextValue | null>(null);

const BOX_WIDTH = 300;
const GAP = 6;
const EDGE = 8;

export function InfoProvider({ lookup, children }: { lookup: InfoLookup; children: ReactNode }) {
  const [open, setOpen] = useState<Open | null>(null);
  const value = useMemo(() => ({ lookup, open, show: setOpen }), [lookup, open]);
  return (
    <InfoContext.Provider value={value}>
      {children}
      <InfoBox tip={open} onClose={() => setOpen(null)} />
    </InfoContext.Provider>
  );
}

/** The words for this control, when there is a provider with some. */
export function useInfo(id: string | undefined): string | undefined {
  const context = useContext(InfoContext);
  return id && context ? context.lookup(id) : undefined;
}

/** The (i) for a control; nothing when there are no words for `id`. `title` names the control in the box. */
export function InfoTip({ id, title, onSlab = false }: { id: string | undefined; title: string; onSlab?: boolean }) {
  const context = useContext(InfoContext);
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const text = id && context ? context.lookup(id) : undefined;
  const show = context?.show;
  const press = useCallback(() => {
    if (!id || !text || !show) return;
    const node = ref.current;
    if (!node) return show({ id, title, text, x: EDGE, y: 80, w: 0, h: 0 });
    node.measureInWindow((x: number, y: number, w: number, h: number) => show({ id, title, text, x, y, w, h }));
  }, [id, text, title, show]);
  if (!text || !id) return null;
  const active = context?.open?.id === id;
  return (
    <Pressable
      ref={ref}
      role="button"
      accessibilityLabel={kit.info.about(title)}
      aria-expanded={active}
      onPress={press}
      hitSlop={12}
      testID={`${id}-info`}
      className="h-6 w-6 items-center justify-center rounded-full"
    >
      <Icon name="info" size={18} tone={active ? 'primary' : onSlab ? 'on-slab' : 'muted'} />
    </Pressable>
  );
}

/** A label with its (i) after it, for controls that draw their own label. */
export function LabelWithInfo({ id, label, children }: { id: string | undefined; label: string; children: ReactNode }) {
  const text = useInfo(id);
  if (!text) return <>{children}</>;
  return (
    <View className="flex-row items-center gap-1.5">
      <View className="min-w-0 shrink">{children}</View>
      <InfoTip id={id} title={label} />
    </View>
  );
}

/** A control with its (i) beside it (buttons, chips, segmented choices). */
export function WithInfo({ id, title, grow = false, children }: { id: string | undefined; title: string; grow?: boolean; children: ReactNode }) {
  const text = useInfo(id);
  if (!text) return <>{children}</>;
  return (
    <View className={cx('flex-row items-center gap-1.5', grow && 'w-full')}>
      <View className={cx('min-w-0', grow ? 'flex-1' : 'shrink')}>{children}</View>
      <InfoTip id={id} title={title} />
    </View>
  );
}

function InfoBox({ tip, onClose }: { tip: Open | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  if (!tip) return null;
  const boxWidth = Math.min(BOX_WIDTH, width - EDGE * 2);
  const left = Math.max(EDGE, Math.min(tip.x + tip.w / 2 - boxWidth / 2, width - boxWidth - EDGE));
  // Below the (i) when there is room, else above it.
  const below = tip.y + tip.h + GAP;
  const placeAbove = below > height * 0.6;
  const position = placeAbove ? { left, bottom: Math.max(EDGE, height - tip.y + GAP) } : { left, top: below };
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable accessibilityLabel={kit.info.close} onPress={onClose} className="absolute inset-0" testID="info-backdrop" />
      <View
        role="dialog"
        aria-label={tip.title}
        testID="info-box"
        style={[{ position: 'absolute', width: boxWidth }, position]}
        className="gap-1.5 rounded-tile border border-line bg-surface p-3.5 shadow-card"
      >
        <View className="flex-row items-start gap-2">
          <Icon name="info" size={18} tone="primary" />
          <Text variant="label-strong" className="min-w-0 flex-1">
            {tip.title}
          </Text>
          <Pressable role="button" accessibilityLabel={kit.info.close} onPress={onClose} hitSlop={12} testID="info-close" className="h-6 w-6 items-center justify-center">
            <Icon name="x" size={16} tone="muted" />
          </Pressable>
        </View>
        <Text variant="body-sm" tone="muted" testID="info-text">
          {tip.text}
        </Text>
      </View>
    </Modal>
  );
}
