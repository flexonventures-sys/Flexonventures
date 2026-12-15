import { DOUBLES, SINGLES, log, rules } from '../testing/events';

import { momentum, stats } from './index';

describe('stats', () => {
  it('is all zeros for an empty log', () => {
    expect(stats([], DOUBLES)).toEqual({
      ralliesWon: [0, 0],
      points: [0, 0],
      pointsOnServe: [0, 0],
      longestRun: [0, 0],
      sideOuts: [0, 0],
    });
  });

  it('counts rallies, points, serve points, runs and side-outs in side-out doubles', () => {
    expect(stats(log('111000'), DOUBLES)).toEqual({
      ralliesWon: [3, 3],
      points: [1, 2],
      pointsOnServe: [1, 2],
      longestRun: [3, 3],
      sideOuts: [1, 1],
    });
  });

  it('under rally scoring counts only points won while serving as serve points', () => {
    expect(stats(log('011000'), SINGLES)).toEqual({
      ralliesWon: [4, 2],
      points: [4, 2],
      pointsOnServe: [3, 1],
      longestRun: [3, 2],
      sideOuts: [1, 1],
    });
  });

  it('with a serve that passes on a count (tennis, padel, table tennis) counts holds and breaks of serve', () => {
    const tennis = rules({ scoring: 'rally', target: 6, bestOf: 3, format: 'singles', serveEvery: 1, goldenPointAt: 6 });
    // Each tap is a game and the serve passes every game: the server wins every game here.
    expect(stats(log('0101'), tennis)).toMatchObject({ pointsOnServe: [2, 2], sideOuts: [0, 0] });
    // The receiver wins every game: four breaks.
    expect(stats(log('1010'), tennis)).toMatchObject({ pointsOnServe: [0, 0], sideOuts: [2, 2] });
    // Table tennis: two serves each; side 0 wins the four points, two on its serve and two on the other's.
    const tt = rules({ scoring: 'rally', target: 11, bestOf: 5, format: 'singles', serveEvery: 2 });
    expect(stats(log('0000'), tt)).toMatchObject({ pointsOnServe: [2, 0], sideOuts: [2, 0] });
  });

  it('counts the game-winning point as a point won on serve (the prototype drops it)', () => {
    const s = stats(log('0'.repeat(11)), DOUBLES);
    expect(s.pointsOnServe).toEqual([11, 0]);
    expect(s.points).toEqual([11, 0]);
  });

  it('does not count the last game twice once the match is over', () => {
    expect(stats(log('0'.repeat(15)), SINGLES).points).toEqual([15, 0]);
  });

  it('adds finished games and the game in progress', () => {
    const rally11 = rules({ scoring: 'rally', bestOf: 3, format: 'singles' });
    expect(stats(log('0'.repeat(11) + '011'), rally11).points).toEqual([12, 2]);
  });

  it('carries a run across a game boundary', () => {
    const rally11 = rules({ scoring: 'rally', bestOf: 3, format: 'singles' });
    expect(stats(log('0'.repeat(13)), rally11).longestRun).toEqual([13, 0]);
  });

  it('leaves out rallies played after the match was over', () => {
    const s = stats(log('0'.repeat(15) + '111'), SINGLES);
    expect(s.ralliesWon).toEqual([15, 0]);
    expect(s.longestRun).toEqual([15, 0]);
  });

  it('does not let a timeout break a run', () => {
    expect(stats(log('00a0'), DOUBLES).longestRun).toEqual([3, 0]);
  });
});

describe('momentum', () => {
  it('lists who won each of the last 24 rallies by default, oldest first', () => {
    const winners = momentum(log('1' + '0'.repeat(20) + '1111'));
    expect(winners).toHaveLength(24);
    expect(winners.slice(0, 3)).toEqual([0, 0, 0]);
    expect(winners.slice(-4)).toEqual([1, 1, 1, 1]);
  });

  it('returns every rally when there are fewer than asked for', () => {
    expect(momentum(log('010'))).toEqual([0, 1, 0]);
  });

  it('takes the number of rallies as an argument', () => {
    expect(momentum(log('00011'), 2)).toEqual([1, 1]);
  });

  it('skips timeouts', () => {
    expect(momentum(log('0a1b'), 3)).toEqual([0, 1]);
  });

  it('is empty when no rallies are asked for', () => {
    expect(momentum(log('01'), 0)).toEqual([]);
  });
});
