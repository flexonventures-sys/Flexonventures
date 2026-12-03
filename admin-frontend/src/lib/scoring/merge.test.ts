import type { MatchEvent } from '@/contract/rules';

import { DOUBLES, log } from '../testing/events';

import { mergeQueue, replay } from './index';

const at = '2026-09-30T05:30:00.000Z';
const rally = (clientId: string, seq: number, winner: 0 | 1 = 0, when = at): MatchEvent => ({
  type: 'rally',
  winner,
  clientId,
  seq,
  at: when,
});

describe('mergeQueue', () => {
  it('appends queued events the server has not seen', () => {
    const server = log('00');
    const queue = log('0011').slice(2);
    expect(mergeQueue(server, queue)).toEqual(log('0011'));
  });

  it('drops events the server already has (a retry after a lost reply)', () => {
    const all = log('0101');
    expect(mergeQueue(all.slice(0, 3), all.slice(1))).toEqual(all);
  });

  it('drops an event that is in the queue twice', () => {
    const queue = [rally('x', 0), rally('x', 0), rally('y', 1)];
    expect(mergeQueue([], queue)).toEqual([rally('x', 0), rally('y', 1)]);
  });

  it('puts events delivered out of order back in sequence', () => {
    const [e0, e1, e2, e3] = log('0110') as [MatchEvent, MatchEvent, MatchEvent, MatchEvent];
    expect(mergeQueue([e0], [e3, e1, e2])).toEqual([e0, e1, e2, e3]);
  });

  it('slots a late event before later ones the server already has', () => {
    const [e0, e1, e2] = log('011') as [MatchEvent, MatchEvent, MatchEvent];
    expect(mergeQueue([e0, e2], [e1])).toEqual([e0, e1, e2]);
  });

  it('is idempotent: merging the same queue again changes nothing', () => {
    const server = log('01');
    const queue = log('0110').slice(1);
    const once = mergeQueue(server, queue);
    expect(mergeQueue(once, queue)).toEqual(once);
  });

  it('keeps the server copy when the same client id arrives again with other data', () => {
    const merged = mergeQueue([rally('x', 0, 0)], [rally('x', 0, 1)]);
    expect(merged).toEqual([rally('x', 0, 0)]);
  });

  it('orders two events with the same sequence number by time, then by client id', () => {
    const early = rally('b', 5, 0, '2026-09-30T05:30:00.000Z');
    const late = rally('a', 5, 1, '2026-09-30T05:30:01.000Z');
    expect(mergeQueue([late], [early])).toEqual([early, late]);

    const first = rally('a', 5);
    const second = rally('b', 5);
    expect(mergeQueue([second], [first])).toEqual([first, second]);
    expect(mergeQueue([first], [second])).toEqual([first, second]);
  });

  it('does not change the lists it was given', () => {
    const server = [rally('b', 1)];
    const queue = [rally('a', 0)];
    mergeQueue(server, queue);
    expect(server).toEqual([rally('b', 1)]);
    expect(queue).toEqual([rally('a', 0)]);
  });

  it('gives the same match however the queue was delivered', () => {
    const all = log('0010011a1');
    const shuffled = [all[7], all[2], all[8], all[2], all[5], all[3], all[6], all[4]] as MatchEvent[];
    const merged = mergeQueue(all.slice(0, 2), shuffled);
    expect(replay(merged, DOUBLES).final).toEqual(replay(all, DOUBLES).final);
  });
});
