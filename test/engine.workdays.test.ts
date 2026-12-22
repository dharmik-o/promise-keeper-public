import { describe, expect, it } from 'vitest';
import { addWorkdays, nextFriday, workdaysBetween } from '../src/engine/workdays';

describe('workdays', () => {
  it('skips the weekend going forward', () => {
    expect(addWorkdays('2027-01-08', 1)).toBe('2027-01-11'); // Fri + 1 = Mon
    expect(addWorkdays('2027-01-04', 5)).toBe('2027-01-11'); // Mon + 5 = next Mon
  });
  it('skips the weekend going backward', () => {
    expect(addWorkdays('2027-01-04', -1)).toBe('2027-01-01'); // Mon - 1 = Fri
  });
  it('adding 0 returns the same day', () => {
    expect(addWorkdays('2027-01-06', 0)).toBe('2027-01-06');
  });
  it('same day is 0 working days apart', () => {
    expect(workdaysBetween('2027-01-06', '2027-01-06')).toBe(0);
  });
  it('counts are signed', () => {
    expect(workdaysBetween('2027-01-04', '2027-01-11')).toBe(5);
    expect(workdaysBetween('2027-01-11', '2027-01-04')).toBe(-5);
  });
  it('workdaysBetween inverts addWorkdays from a weekday', () => {
    for (let n = -15; n <= 15; n++) expect(workdaysBetween('2027-01-06', addWorkdays('2027-01-06', n))).toBe(n);
  });
  it('rounds to the Friday on or after, from every weekday', () => {
    const days = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'];
    for (const d of days) expect(nextFriday(d)).toBe('2027-01-08');
    expect(nextFriday('2027-01-09')).toBe('2027-01-15'); // Sat
    expect(nextFriday('2027-01-10')).toBe('2027-01-15'); // Sun
  });
  it('rejects an invalid date instead of looping', () => {
    expect(() => addWorkdays('not-a-date', 3)).toThrow();
  });
});
