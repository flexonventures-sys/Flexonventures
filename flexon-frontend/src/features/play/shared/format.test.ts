import { heroLines, pickHeroTournament, venueDateOf, venueToday } from './format';

type T = Parameters<typeof pickHeroTournament>[0][number] & { name: string };
const t = (name: string, status: T['status'], startsOn: string, extra: Partial<T> = {}): T => ({
  name,
  status,
  startsOn,
  liveMatchCount: 0,
  entryPhase: 'closed',
  ...extra,
});

describe('pickHeroTournament (PLAY-001 step 4)', () => {
  const kolkata = t('Kolkata Open 2026', 'live', '2026-09-28', { liveMatchCount: 3 });
  const league = t('Flexon Team League 2026', 'live', '2026-09-29');
  const diwali = t('Diwali Doubles Bash 2026', 'upcoming', '2026-10-24', { entryPhase: 'open' });
  const later = t('Winter Cup 2026', 'upcoming', '2026-10-10');
  const summer = t('Summer Slam 2026', 'completed', '2026-06-12');

  it('shows the live tournament with the most matches on court', () => {
    expect(pickHeroTournament([league, diwali, kolkata, summer])).toEqual({ tournament: kolkata, live: true });
  });

  it('with nothing live, shows the next upcoming one, open for entry first, with no live label', () => {
    expect(pickHeroTournament([later, diwali, summer])).toEqual({ tournament: diwali, live: false });
  });

  it('with no live or upcoming tournament, shows nothing', () => {
    expect(pickHeroTournament([summer])).toBeNull();
    expect(pickHeroTournament([])).toBeNull();
  });
});

describe('labels and dates', () => {
  it('splits a name into the two hero lines without its year', () => {
    expect(heroLines('Kolkata Open 2026')).toEqual(['Kolkata', 'Open']);
    expect(heroLines('Diwali Doubles Bash 2026')).toEqual(['Diwali', 'Doubles Bash']);
  });

  it('reads the venue day from the tournament day counter and instants in India time', () => {
    expect(venueToday({ startsOn: '2026-09-28', day: { number: 3, of: 4 } })).toBe('2026-09-30');
    expect(venueToday({ startsOn: '2026-09-28', day: null })).toBeNull();
    expect(venueDateOf('2026-09-30T19:00:00.000Z')).toBe('2026-10-01');
  });
});
