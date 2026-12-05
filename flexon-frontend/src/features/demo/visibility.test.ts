import { dockPlacement } from './visibility';

describe('Demo dock placement (D-27)', () => {
  it('is never shown on the real backend', () => {
    expect(dockPlacement({ adapter: 'supabase', hasDemoHelper: false, pathname: '/' })).toBe(
      'none',
    );
    expect(dockPlacement({ adapter: 'supabase', hasDemoHelper: true, pathname: '/play' })).toBe(
      'none',
    );
  });

  it('needs the mock and its demo helper', () => {
    expect(dockPlacement({ adapter: 'mock', hasDemoHelper: false, pathname: '/' })).toBe('none');
    expect(dockPlacement({ adapter: 'mock', hasDemoHelper: true, pathname: '/' })).toBe('float');
  });

  it('floats everywhere but the scorer, where it sits in the header', () => {
    for (const path of ['/play', '/organiser/today', '/owner/lineup', '/ref', '/play/court/1']) {
      expect(dockPlacement({ adapter: 'mock', hasDemoHelper: true, pathname: path })).toBe('float');
    }
    expect(dockPlacement({ adapter: 'mock', hasDemoHelper: true, pathname: '/ref/court/1' })).toBe(
      'header',
    );
    expect(dockPlacement({ adapter: 'mock', hasDemoHelper: true, pathname: '/ref/court/3/' })).toBe(
      'header',
    );
  });
});

test('the venue board never shows the dock', () => {
  expect(dockPlacement({ adapter: 'mock', hasDemoHelper: true, pathname: '/organiser/board' })).toBe('none');
});
