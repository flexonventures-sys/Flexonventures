import { inRealm, realmOf } from './realm';

describe('realm', () => {
  it('maps each path to its view', () => {
    expect(realmOf('/play/me')).toBe('play');
    expect(realmOf('/')).toBe('play');
    expect(realmOf('/organiser/new')).toBe('organiser');
    expect(realmOf('/admin')).toBe('organiser');
    expect(realmOf('/owner/squad')).toBe('owner');
    expect(realmOf('/ref/court/2')).toBe('ref');
    expect(realmOf('/organisers')).toBe('play');
  });

  it('never shows the organiser as logged in on Play, nor the player on the organiser view', () => {
    expect(inRealm({ role: 'organiser' as const }, 'play')).toBeNull();
    expect(inRealm({ role: 'player' as const }, 'organiser')).toBeNull();
    expect(inRealm({ role: 'player' as const }, 'play')).toEqual({ role: 'player' });
    expect(inRealm({ role: 'organiser' as const }, 'ref')).toEqual({ role: 'organiser' });
    expect(inRealm({ role: 'owner' as const }, 'ref')).toBeNull();
    expect(inRealm(undefined, 'play')).toBeUndefined();
    expect(inRealm({ role: 'organiser' as const }, null)).toEqual({ role: 'organiser' });
  });
});
