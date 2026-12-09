/**
 * Fits display type to its box on the web. A wide, capitalised display face can make one word wider than a narrow
 * column (a tile title on a phone): rather than break the word mid-letter, the text shrinks until its longest word
 * fits, never below the caption size. Texts with the same key that sit together (the titles of one row of tiles)
 * shrink by the same ratio, so a row stays even. Re-fits when a box changes width and when the fonts arrive.
 */
import { useCallback, useLayoutEffect, useRef } from 'react';

import { fitFloor, fitRatio, groupRatio } from './fit';

const SIZE_KEYS = ['fontSize', 'lineHeight'] as const;
/** How many parents up to look for a shared row. */
const ROW_DEPTH = 5;

type Size = { fontSize: string; lineHeight: string };

const lastWidth = new WeakMap<HTMLElement, number>();
const authored = new WeakMap<HTMLElement, Size>();
const written = new WeakMap<HTMLElement, Size>();
const groupKey = new WeakMap<HTMLElement, string>();
const watched = new Set<HTMLElement>();
let observer: ResizeObserver | null = null;
let fontsHooked = false;

/** Puts an element back to its own size (what its classes or a later style set), before measuring again. */
export function reset(el: HTMLElement): void {
  const style = el.style;
  const mine = written.get(el);
  const own: Size = { ...(authored.get(el) ?? { fontSize: style.fontSize, lineHeight: style.lineHeight }) };
  // A size someone else wrote since the last fit is the new own size.
  for (const key of SIZE_KEYS) if (!mine || style[key] !== mine[key]) own[key] = style[key];
  authored.set(el, own);
  written.delete(el);
  style.fontSize = own.fontSize;
  style.lineHeight = own.lineHeight;
  style.overflowWrap = 'normal';
  style.setProperty('word-wrap', 'normal');
}

/** Writes a fitted size and remembers it, so a later reset can tell it from an authored one. */
export function writeSize(el: HTMLElement, fontSize: string, lineHeight?: string): void {
  el.style.fontSize = fontSize;
  if (lineHeight !== undefined) el.style.lineHeight = lineHeight;
  written.set(el, { fontSize: el.style.fontSize, lineHeight: el.style.lineHeight });
}

function sharedRow(el: HTMLElement, others: HTMLElement[]): HTMLElement | null {
  let parent = el.parentElement;
  for (let depth = 0; parent && depth < ROW_DEPTH; depth += 1, parent = parent.parentElement) {
    const row = parent;
    if (others.some((other) => other !== el && row.contains(other))) return row;
  }
  return null;
}

/** The element and every same-key text that shares a row with it, transitively. */
function groupOf(el: HTMLElement): HTMLElement[] {
  const key = groupKey.get(el);
  const peers = [...watched].filter((other) => groupKey.get(other) === key && other.isConnected);
  const group = new Set([el]);
  const queue = [el];
  while (queue.length > 0) {
    const row = sharedRow(queue.pop() as HTMLElement, peers);
    if (!row) continue;
    for (const peer of peers) {
      if (!group.has(peer) && row.contains(peer)) {
        group.add(peer);
        queue.push(peer);
      }
    }
  }
  return [...group];
}

function fitGroup(group: HTMLElement[]): void {
  group.forEach(reset);
  const items = group.map((el) => {
    const computed = getComputedStyle(el);
    lastWidth.set(el, el.clientWidth);
    return { el, size: parseFloat(computed.fontSize), leading: parseFloat(computed.lineHeight) };
  });
  const measure = () => items.map(({ el, size }) => ({ box: el.clientWidth, content: el.scrollWidth, size }));
  const first = groupRatio(measure());
  if (first < 1) {
    const floor = Math.max(...items.map(({ size }) => fitFloor(size)));
    let ratio = first;
    // Shrinking can re-wrap the text, so check and step down a few times.
    for (let pass = 0; pass < 4; pass += 1) {
      for (const { el, size, leading } of items) {
        writeSize(
          el,
          `${Math.floor(size * ratio * 10) / 10}px`,
          Number.isFinite(leading) ? `${Math.round(leading * ratio * 10) / 10}px` : undefined,
        );
      }
      if (groupRatio(measure()) === 1 || ratio === floor) break;
      ratio = Math.max(floor, ratio * 0.96);
    }
  }
  // At the floor and still too wide: let the word break rather than overflow.
  for (const { el } of items) {
    if (fitRatio(el.clientWidth, el.scrollWidth) < 1) {
      el.style.overflowWrap = '';
      el.style.removeProperty('word-wrap');
    }
  }
}

function fitAll(elements: Iterable<HTMLElement>): void {
  const done = new Set<HTMLElement>();
  for (const el of elements) {
    if (done.has(el) || !watched.has(el)) continue;
    const group = groupOf(el);
    group.forEach((member) => done.add(member));
    fitGroup(group);
  }
}

function refitEverything(): void {
  fitAll(watched);
}

function watch(el: HTMLElement): void {
  if (typeof ResizeObserver === 'undefined') return;
  observer ??= new ResizeObserver((entries) => {
    fitAll(
      entries
        .map((entry) => entry.target as HTMLElement)
        .filter((el) => watched.has(el) && lastWidth.get(el) !== el.clientWidth),
    );
  });
  watched.add(el);
  observer.observe(el);
  if (!fontsHooked && typeof document !== 'undefined' && 'fonts' in document) {
    fontsHooked = true;
    void document.fonts.ready.then(refitEverything);
    document.fonts.addEventListener('loadingdone', refitEverything);
  }
}

function unwatch(el: HTMLElement): void {
  watched.delete(el);
  observer?.unobserve(el);
}

/**
 * A ref for a display Text that shrinks it to fit its box. `content` and `key` re-fit it when the text or its
 * classes change; texts with the same key in one row shrink together. Returns undefined when not enabled.
 */
export function useFitWords(enabled: boolean, content: unknown, key = ''): ((node: unknown) => void) | undefined {
  const current = useRef<HTMLElement | null>(null);
  const ref = useCallback((node: unknown) => {
    const previous = current.current;
    if (previous && previous !== node) unwatch(previous);
    current.current = node instanceof HTMLElement ? node : null;
    if (current.current) watch(current.current);
  }, []);
  useLayoutEffect(() => {
    if (!enabled || !current.current) return;
    groupKey.set(current.current, key);
    fitAll([current.current]);
  }, [enabled, content, key]);
  return enabled ? ref : undefined;
}
