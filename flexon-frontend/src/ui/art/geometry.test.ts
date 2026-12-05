import { ballHoles, courtPoint, courtPoints, heroCourt } from './geometry';

describe('drawn graphics geometry', () => {
  it('puts 34 holes inside the ball', () => {
    const holes = ballHoles();
    expect(holes).toHaveLength(34);
    for (const h of holes) expect(Math.hypot(h.x - 50, h.y - 50)).toBeLessThan(48);
  });

  it('maps the near and far court corners onto the hero drawing', () => {
    expect(courtPoint(0, 0)[1]).toBeCloseTo(heroCourt.yNear);
    expect(courtPoint(0, 20)[1]).toBeCloseTo(heroCourt.yFar);
    const [nearL] = courtPoint(0, 0);
    const [nearR] = courtPoint(44, 0);
    expect(nearR - nearL).toBeCloseTo(heroCourt.wNear * 2);
    expect(courtPoints([[22, 0]])).toBe('580.0,200.0');
  });
});
