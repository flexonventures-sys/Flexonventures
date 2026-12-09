import { typeScale } from '@/theme';

/** The smallest text the kit shrinks to: the caption size. */
const floorSize = typeScale['2xs'][0];

/** How far a box's content must shrink to fit (1 when it fits), never below `floor`. */
export function fitRatio(box: number, content: number, floor = 0.4): number {
  return box <= 0 || content <= box + 1 ? 1 : Math.max(floor, box / content);
}

/** The lowest ratio a font size may shrink by: never below the caption size. */
export function fitFloor(size: number): number {
  return Math.min(1, floorSize / size);
}

/** One ratio for a group of texts that shrink together (a row of tile titles), within each one's floor. */
export function groupRatio(items: readonly { box: number; content: number; size: number }[]): number {
  const measured = items.filter((item) => item.box > 0);
  if (measured.length === 0) return 1;
  const floor = Math.max(...measured.map((item) => fitFloor(item.size)));
  return Math.min(...measured.map((item) => fitRatio(item.box, item.content, floor)));
}
