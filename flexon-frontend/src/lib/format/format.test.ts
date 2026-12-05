import {
  formatCountdown,
  formatDate,
  formatDateRange,
  formatDay,
  formatPhone,
  formatTime,
  formatTimeRange,
  formatWhen,
  groupLabel,
  lastName,
  pairName,
  roundLabel,
  roundTitle,
} from './index';

/** 11:00 AM on 30 Sep 2026 in Kolkata: the prototype's "today". */
const NOW = '2026-09-30T05:30:00.000Z';

describe('formatTime: 12-hour, in the venue time zone', () => {
  it.each([
    ['2026-10-24T09:30:00.000Z', '3:00 PM'],
    ['2026-10-24T03:35:00.000Z', '9:05 AM'],
    ['2026-10-24T06:30:00.000Z', '12:00 PM'],
    ['2026-10-23T18:30:00.000Z', '12:00 AM'],
    ['2026-10-24T07:15:00.000Z', '12:45 PM'],
    ['2026-10-24T15:00:00+05:30', '3:00 PM'],
  ])('writes %s as %s in Kolkata', (instant, text) => {
    expect(formatTime(instant)).toBe(text);
  });

  it('uses the zone it is given, not Kolkata and not the device', () => {
    expect(formatTime('2026-10-24T09:30:00.000Z', 'Asia/Dubai')).toBe('1:30 PM');
    expect(formatTime('2026-10-24T09:30:00.000Z', 'UTC')).toBe('9:30 AM');
  });
});

describe('formatDate', () => {
  it('writes a calendar date as day and short month', () => {
    expect(formatDate('2026-10-24')).toBe('24 Oct');
    expect(formatDate('2026-06-05')).toBe('5 Jun');
  });

  it('reads an instant in the venue zone: 7:00 PM UTC on the 23rd is the 24th in Kolkata', () => {
    expect(formatDate('2026-10-23T19:00:00.000Z')).toBe('24 Oct');
    expect(formatDate('2026-10-23T19:00:00.000Z', { timeZone: 'UTC' })).toBe('23 Oct');
  });

  it('takes a calendar date as written, in any zone', () => {
    expect(formatDate('2026-10-24', { timeZone: 'America/New_York' })).toBe('24 Oct');
    expect(formatDate('2026-10-24', { timeZone: 'Pacific/Auckland' })).toBe('24 Oct');
  });

  it('adds the year when asked', () => {
    expect(formatDate('2026-10-24', { year: true })).toBe('24 Oct 2026');
  });

  it('with "now", adds the year only when it is another year', () => {
    expect(formatDate('2026-10-24', { now: NOW })).toBe('24 Oct');
    expect(formatDate('2025-12-07', { now: NOW })).toBe('7 Dec 2025');
    expect(formatDate('2025-12-07', { now: NOW, year: false })).toBe('7 Dec');
  });

  it('names every month', () => {
    const months = Array.from({ length: 12 }, (_, m) => formatDate(`2026-${String(m + 1).padStart(2, '0')}-01`));
    expect(months).toEqual([
      '1 Jan', '1 Feb', '1 Mar', '1 Apr', '1 May', '1 Jun', '1 Jul', '1 Aug', '1 Sep', '1 Oct', '1 Nov', '1 Dec',
    ]);
  });
});

describe('formatDateRange', () => {
  it('writes the month once inside one month: "24 to 25 Oct"', () => {
    expect(formatDateRange('2026-10-24', '2026-10-25')).toBe('24 to 25 Oct');
  });

  it('writes both months across a month end: "28 Sep to 1 Oct"', () => {
    expect(formatDateRange('2026-09-28', '2026-10-01')).toBe('28 Sep to 1 Oct');
  });

  it('is one date for a one-day event', () => {
    expect(formatDateRange('2026-10-24', '2026-10-24')).toBe('24 Oct');
  });

  it('adds the year for an event in another year: "5 to 7 Dec 2025"', () => {
    expect(formatDateRange('2025-12-05', '2025-12-07', { now: NOW })).toBe('5 to 7 Dec 2025');
    expect(formatDateRange('2026-10-24', '2026-10-25', { now: NOW })).toBe('24 to 25 Oct');
  });

  it('adds the year when asked', () => {
    expect(formatDateRange('2026-10-24', '2026-10-25', { year: true })).toBe('24 to 25 Oct 2026');
    expect(formatDateRange('2026-09-28', '2026-10-01', { year: true })).toBe('28 Sep to 1 Oct 2026');
    expect(formatDateRange('2026-10-24', '2026-10-24', { year: true })).toBe('24 Oct 2026');
  });

  it('writes both years across a new year, always', () => {
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('30 Dec 2026 to 2 Jan 2027');
    expect(formatDateRange('2026-12-30', '2027-01-02', { year: false })).toBe('30 Dec 2026 to 2 Jan 2027');
  });

  it('reads instants in the venue zone', () => {
    // 7:00 PM UTC on the 23rd is 12:30 AM on the 24th in Kolkata.
    expect(formatDateRange('2026-10-23T19:00:00.000Z', '2026-10-25T10:00:00.000Z')).toBe('24 to 25 Oct');
    expect(formatDateRange('2026-10-23T19:00:00.000Z', '2026-10-25T10:00:00.000Z', { timeZone: 'UTC' })).toBe(
      '23 to 25 Oct',
    );
  });
});

describe('formatTimeRange: the lineup window line', () => {
  it('writes AM or PM once when both ends share it: "2:30 to 3:00 PM"', () => {
    expect(formatTimeRange('2026-11-08T09:00:00.000Z', '2026-11-08T09:30:00.000Z')).toBe('2:30 to 3:00 PM');
  });

  it('writes both across noon, which the prototype got wrong', () => {
    expect(formatTimeRange('2026-11-08T06:15:00.000Z', '2026-11-08T06:45:00.000Z')).toBe('11:45 AM to 12:15 PM');
  });

  it('uses the zone it is given', () => {
    expect(formatTimeRange('2026-11-08T09:00:00.000Z', '2026-11-08T09:30:00.000Z', 'UTC')).toBe('9:00 to 9:30 AM');
  });
});

describe('formatWhen: "Today, 3:00 PM, Court 2"', () => {
  it('says Today with the time and the court', () => {
    expect(formatWhen('2026-09-30T09:30:00.000Z', NOW, { court: 2 })).toBe('Today, 3:00 PM, Court 2');
  });

  it('leaves the court out when there is none', () => {
    expect(formatWhen('2026-09-30T09:30:00.000Z', NOW)).toBe('Today, 3:00 PM');
  });

  it('says Tomorrow and Yesterday', () => {
    expect(formatWhen('2026-10-01T04:30:00.000Z', NOW)).toBe('Tomorrow, 10:00 AM');
    expect(formatWhen('2026-09-29T09:30:00.000Z', NOW)).toBe('Yesterday, 3:00 PM');
  });

  it('writes the date for any other day, with the year when it is another year', () => {
    expect(formatWhen('2026-10-24T09:30:00.000Z', NOW, { court: 1 })).toBe('24 Oct, 3:00 PM, Court 1');
    expect(formatWhen('2026-09-28T09:30:00.000Z', NOW)).toBe('28 Sep, 3:00 PM');
    expect(formatWhen('2027-01-03T09:30:00.000Z', NOW)).toBe('3 Jan 2027, 3:00 PM');
  });

  it('counts days in the venue zone: 12:10 AM in Kolkata is tomorrow although UTC still says today', () => {
    expect(formatWhen('2026-09-30T18:40:00.000Z', NOW)).toBe('Tomorrow, 12:10 AM');
    expect(formatWhen('2026-09-30T18:40:00.000Z', NOW, { timeZone: 'UTC' })).toBe('Today, 6:40 PM');
  });

  it('counts days across a month end', () => {
    expect(formatWhen('2026-10-01T09:30:00.000Z', '2026-09-30T05:30:00.000Z')).toBe('Tomorrow, 3:00 PM');
  });
});

describe('formatDay: the heading of a day in a schedule', () => {
  it('says "Today, 30 Sep" and "Tomorrow, 1 Oct"', () => {
    expect(formatDay('2026-09-30', NOW)).toBe('Today, 30 Sep');
    expect(formatDay('2026-10-01', NOW)).toBe('Tomorrow, 1 Oct');
    expect(formatDay('2026-09-29', NOW)).toBe('Yesterday, 29 Sep');
  });

  it('is the date alone for other days', () => {
    expect(formatDay('2026-10-24', NOW)).toBe('24 Oct');
    expect(formatDay('2027-01-03', NOW)).toBe('3 Jan 2027');
  });

  it('needs no year next to Today or Tomorrow, on New Year\'s Eve too', () => {
    const newYearsEve = '2026-12-31T05:30:00.000Z';
    expect(formatDay('2027-01-01', newYearsEve)).toBe('Tomorrow, 1 Jan');
    expect(formatWhen('2027-01-01T04:30:00.000Z', newYearsEve)).toBe('Tomorrow, 10:00 AM');
  });

  it('reads an instant in the venue zone', () => {
    expect(formatDay('2026-09-30T18:40:00.000Z', NOW)).toBe('Tomorrow, 1 Oct');
    expect(formatDay('2026-09-30T18:40:00.000Z', NOW, 'UTC')).toBe('Today, 30 Sep');
  });
});

describe('formatCountdown: the ring of the lineup window', () => {
  it.each([
    [18 * 60_000 + 42_000, '18:42'],
    [30 * 60_000, '30:00'],
    [5 * 60_000 + 3_000, '05:03'],
    [1_000, '00:01'],
    [0, '00:00'],
    [-5_000, '00:00'],
    [3_600_000, '1:00:00'],
    [2 * 3_600_000 + 5 * 60_000 + 9_000, '2:05:09'],
  ])('writes %i ms as %s', (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });

  it('shows a started second as a whole one, so it reads 00:00 only at the end', () => {
    expect(formatCountdown(1)).toBe('00:01');
    expect(formatCountdown(18 * 60_000 + 41_001)).toBe('18:42');
  });
});

describe('names', () => {
  it('lastName is the last word of a name', () => {
    expect(lastName('Arjun Sen')).toBe('Sen');
    expect(lastName('  Ananya  Das Gupta ')).toBe('Gupta');
    expect(lastName('Zoya')).toBe('Zoya');
    expect(lastName('')).toBe('');
  });

  it('pairName joins last names: "Sen / Mehta"', () => {
    expect(pairName(['Arjun Sen', 'Rohan Mehta'])).toBe('Sen / Mehta');
  });

  it('pairName of one player is that last name', () => {
    expect(pairName(['Kabir Malhotra'])).toBe('Malhotra');
  });

  it('pairName of nobody is empty', () => {
    expect(pairName([])).toBe('');
  });
});

describe('roundLabel and roundTitle', () => {
  it('names a match by how far its round is from the final', () => {
    expect(roundLabel(1, 3, 3)).toBe('Quarter-final 3');
    expect(roundLabel(2, 3, 1)).toBe('Semi-final 1');
    expect(roundLabel(3, 3, 1)).toBe('Final');
  });

  it('names earlier rounds by their size', () => {
    expect(roundLabel(1, 4, 5)).toBe('Round of 16, match 5');
    expect(roundLabel(1, 5, 12)).toBe('Round of 32, match 12');
  });

  it('leaves the number out when no match is named', () => {
    expect(roundLabel(1, 3)).toBe('Quarter-final');
    expect(roundLabel(1, 2)).toBe('Semi-final');
    expect(roundLabel(1, 1)).toBe('Final');
    expect(roundLabel(1, 4)).toBe('Round of 16');
  });

  it('titles a whole round', () => {
    expect(roundTitle(1, 3)).toBe('Quarter-finals');
    expect(roundTitle(2, 3)).toBe('Semi-finals');
    expect(roundTitle(3, 3)).toBe('Final');
    expect(roundTitle(1, 4)).toBe('Round of 16');
  });
});

describe('groupLabel', () => {
  it('letters the groups from A', () => {
    expect(groupLabel(0)).toBe('Group A');
    expect(groupLabel(3)).toBe('Group D');
  });

  it('numbers them past Z', () => {
    expect(groupLabel(26)).toBe('Group 27');
  });
});

describe('formatPhone', () => {
  it('writes an Indian mobile as "+91 98300 12345"', () => {
    expect(formatPhone('+919830012345')).toBe('+91 98300 12345');
  });

  it('leaves anything else as it is', () => {
    expect(formatPhone('+14155550123')).toBe('+14155550123');
    expect(formatPhone('98300 12345')).toBe('98300 12345');
  });
});
