import { createRandom, shuffle } from './index';

describe('createRandom', () => {
  it('gives the same sequence for the same seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect([a(), a(), a(), a()]).toEqual([b(), b(), b(), b()]);
  });

  it('gives a different sequence for a different seed', () => {
    const a = createRandom(1);
    const b = createRandom(2);
    expect([a(), a(), a()]).not.toEqual([b(), b(), b()]);
  });

  it('stays inside 0 (inclusive) to 1 (exclusive) and is not constant', () => {
    const next = createRandom(7);
    const values = Array.from({ length: 500 }, () => next());
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(400);
  });
});

describe('shuffle', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  it('returns every item exactly once', () => {
    expect([...shuffle(items, 3)].sort()).toEqual(items);
  });

  it('is the same for the same seed', () => {
    expect(shuffle(items, 99)).toEqual(shuffle(items, 99));
  });

  it('changes the order for at least one of a few seeds', () => {
    const orders = [1, 2, 3].map((seed) => shuffle(items, seed).join(''));
    expect(orders.some((o) => o !== items.join(''))).toBe(true);
    expect(new Set(orders).size).toBeGreaterThan(1);
  });

  it('does not change the list it was given', () => {
    const input = ['x', 'y', 'z'];
    shuffle(input, 5);
    expect(input).toEqual(['x', 'y', 'z']);
  });

  it('returns an empty list for an empty list', () => {
    expect(shuffle([], 1)).toEqual([]);
  });
});
