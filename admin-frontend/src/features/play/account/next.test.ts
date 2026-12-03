import { safeNext } from './next';

describe('safeNext (SEC-16)', () => {
  it('keeps a path of a known view, with its query', () => {
    expect(safeNext('/play/me')).toBe('/play/me');
    expect(safeNext('/play/enter/diwali?step=2')).toBe('/play/enter/diwali?step=2');
    expect(safeNext('/owner')).toBe('/owner');
    expect(safeNext('/organiser/t/kol26')).toBe('/organiser/t/kol26');
  });
  it('refuses another origin in any spelling', () => {
    for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'evil.example/play', '/\\/evil.example', '/ /evil.example', '/play\\..\\//evil', '/\tplay', 'javascript:alert(1)', '/javascript:alert(1)']) {
      expect(safeNext(bad)).toBeNull();
    }
  });
  it('refuses unknown routes, empty and non-strings', () => {
    expect(safeNext('/')).toBeNull();
    expect(safeNext('/playground')).toBeNull();
    expect(safeNext('/admin')).toBeNull();
    expect(safeNext('')).toBeNull();
    expect(safeNext(undefined)).toBeNull();
    expect(safeNext(['/play'])).toBeNull();
  });
});
