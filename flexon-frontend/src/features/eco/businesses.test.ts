import { businessesOf, enquirable, shortOf } from './businesses';

const row = (key: 'play' | 'builds' | 'events' | 'venues', title: string, status: 'active' | 'enquire' | 'coming_soon', line = 'A line of at least ten characters.') => ({ key, title, line, status });

describe('shortOf', () => {
  it('names a FLEXON business by its word, in sentence case', () => {
    expect(shortOf('FLEXON BUILDS')).toBe('Builds');
    expect(shortOf('FLEXON COURTS')).toBe('Courts');
    expect(shortOf('Kolkata Courts')).toBe('Kolkata courts');
  });
});

describe('businessesOf', () => {
  it('uses the seed words until the home is read', () => {
    const all = businessesOf(undefined);
    expect(all.venues).toMatchObject({ title: 'FLEXON VENUES', status: 'enquire', short: 'Venues' });
    expect(all.play.status).toBe('active');
  });

  it('takes the organiser\'s title, line and status', () => {
    const all = businessesOf([row('play', 'FLEXON PLAY', 'active'), row('builds', 'FLEXON BUILDS', 'enquire'), row('events', 'FLEXON EVENTS', 'enquire', 'Leagues and corporate sports days.'), row('venues', 'FLEXON VENUES', 'coming_soon')]);
    expect(all.events.line).toBe('Leagues and corporate sports days.');
    expect(all.venues.status).toBe('coming_soon');
    expect(all.events.picture).toBeNull();
  });

  it('takes the picture of each business (D-35: its view shows it)', () => {
    const photo = { id: 'media-home-builds', url: '/assets/images/home/builds.webp' } as never;
    const all = businessesOf([{ ...row('builds', 'FLEXON BUILDS', 'enquire'), photo }]);
    expect(all.builds.picture).toBe('/assets/images/home/builds.webp');
    expect(all.venues.picture).toBeNull();
  });
});

describe('enquirable', () => {
  it('leaves out a Coming soon business, in the form\'s order', () => {
    const all = businessesOf([row('venues', 'FLEXON VENUES', 'coming_soon'), row('play', 'FLEXON PLAY', 'active'), row('events', 'FLEXON EVENTS', 'active'), row('builds', 'FLEXON BUILDS', 'enquire')]);
    expect(enquirable(all)).toEqual(['builds', 'events']);
  });
});
