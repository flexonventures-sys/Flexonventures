import { qrModules, qrPath } from './QrCode';

/** A finder pattern: the 7 by 7 square at (x, y) with its dark ring and dark centre. */
function hasFinder(dark: (x: number, y: number) => boolean, x0: number, y0: number): boolean {
  for (let y = 0; y < 7; y += 1)
    for (let x = 0; x < 7; x += 1) {
      const ring = x === 0 || y === 0 || x === 6 || y === 6;
      const centre = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      if (dark(x0 + x, y0 + y) !== (ring || centre)) return false;
    }
  return true;
}

describe('QrCode', () => {
  const url = 'https://flexon.example/play/enter/winter-open';

  it('makes a square code with the three finder patterns', () => {
    const { size, dark } = qrModules(url);
    expect(size).toBeGreaterThanOrEqual(21);
    expect((size - 17) % 4).toBe(0);
    expect(hasFinder(dark, 0, 0)).toBe(true);
    expect(hasFinder(dark, size - 7, 0)).toBe(true);
    expect(hasFinder(dark, 0, size - 7)).toBe(true);
  });

  it('draws a different code for a different link, and the same code for the same link', () => {
    expect(qrPath(url).d).toBe(qrPath(url).d);
    expect(qrPath(url).d).not.toBe(qrPath(`${url}-2`).d);
  });
});
