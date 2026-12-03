/**
 * Pure geometry for the drawn graphics, from the approved demo's script.
 * No React here, so it is easy to test.
 */

export type Hole = { x: number; y: number; rx: number; ry: number; rotate: number };

/** The pickleball's 34 holes on a sunflower spiral, in a 100 x 100 box, foreshortened at the rim. */
export function ballHoles(count = 34, radius = 44): Hole[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const holes: Hole[] = [];
  for (let i = 0; i < count; i++) {
    const r = radius * Math.sqrt((i + 0.6) / count);
    const theta = i * golden;
    const x = 50 + r * Math.cos(theta);
    const y = 50 + r * Math.sin(theta);
    const k = Math.max(0.28, Math.sqrt(1 - (r / 48) * (r / 48)));
    holes.push({
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      rx: Math.round(3.4 * k * 100) / 100,
      ry: 3.4,
      rotate: Math.round((theta * 180) / Math.PI),
    });
  }
  return holes;
}

/** The perspective court in the hero, seen from the sideline (viewBox 0 0 1160 214). */
export const heroCourt = { width: 1160, height: 214, cx: 580, yNear: 200, yFar: 54, wNear: 540, wFar: 378 } as const;

/**
 * Court units to drawing: x 0..44 along the court, d 0..20 away from the viewer,
 * z up. Returns `[x, y, scale]`.
 */
export function courtPoint(x: number, d: number, z = 0): [number, number, number] {
  const s1 = heroCourt.wFar / heroCourt.wNear;
  const c = 1 / s1 - 1;
  const s = 1 / (1 + (c * d) / 20);
  const y = heroCourt.yNear - (heroCourt.yNear - heroCourt.yFar) * ((1 - s) / (1 - s1));
  const u = (heroCourt.wNear / 22) * s;
  return [heroCourt.cx + (x - 22) * u, y - z * u, s];
}

/** SVG points of a polygon or polyline given in court units. */
export function courtPoints(points: readonly (readonly [number, number])[]): string {
  return points
    .map(([x, d]) => {
      const [px, py] = courtPoint(x, d);
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');
}
