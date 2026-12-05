import { onNowOf } from './onNow';

type T = Parameters<typeof onNowOf>[0][number];
const t = (id: string, over: Partial<T> = {}): T & { id: string } => ({ id, status: 'upcoming', entryPhase: 'not_open', liveMatchCount: 0, startsOn: '2026-10-24', ...over }) as T & { id: string };

describe('onNowOf', () => {
  it('is null when nothing is live and no entries are open, so the pillars come first', () => {
    expect(onNowOf([t('a'), t('b', { status: 'completed', entryPhase: 'closed' })])).toBeNull();
    expect(onNowOf([])).toBeNull();
  });

  it('picks the live tournament with most matches on court', () => {
    const pick = onNowOf([t('quiet', { status: 'live', liveMatchCount: 1 }), t('busy', { status: 'live', liveMatchCount: 3 })]);
    expect(pick?.live?.id).toBe('busy');
    expect(pick?.open).toEqual([]);
  });

  it('lists tournaments open for entry, soonest first, without the live one', () => {
    const pick = onNowOf([
      t('later', { entryPhase: 'open', startsOn: '2026-12-05' }),
      t('live', { status: 'live', liveMatchCount: 2, entryPhase: 'closed' }),
      t('sooner', { entryPhase: 'open', startsOn: '2026-10-24' }),
      t('cancelled', { status: 'cancelled', entryPhase: 'open' }),
    ]);
    expect(pick?.live?.id).toBe('live');
    expect(pick?.open.map((x) => x.id)).toEqual(['sooner', 'later']);
  });

  it('shows entries open alone when nothing is live', () => {
    const pick = onNowOf([t('diwali', { entryPhase: 'open' })]);
    expect(pick?.live).toBeNull();
    expect(pick?.open.map((x) => x.id)).toEqual(['diwali']);
  });
});
