import type { ISODate } from './types';

// Working days are Mon–Fri, no holidays (SPEC 6.3). All math in UTC so the server time zone never shifts a date.
const DAY = 86_400_000;
const toMs = (d: ISODate) => {
  const ms = Date.parse(`${d}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new Error(`Invalid date: ${d}`); // a NaN would loop forever below
  return ms;
};
const toIso = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);
const isWeekend = (ms: number) => {
  const wd = new Date(ms).getUTCDay();
  return wd === 0 || wd === 6;
};

export function addWorkdays(date: ISODate, n: number): ISODate {
  let ms = toMs(date);
  const step = n < 0 ? -1 : 1;
  for (let left = Math.abs(n); left > 0; ) {
    ms += step * DAY;
    if (!isWeekend(ms)) left--;
  }
  return toIso(ms);
}

/** Signed working days from a to b: weekdays in (a, b], negative when b is before a. */
export function workdaysBetween(a: ISODate, b: ISODate): number {
  const from = toMs(a);
  const to = toMs(b);
  const sign = to < from ? -1 : 1;
  let count = 0;
  for (let ms = from; ms !== to; ) {
    ms += sign * DAY;
    if (!isWeekend(ms)) count++;
  }
  return sign * count;
}

export function nextFriday(date: ISODate): ISODate {
  const ms = toMs(date);
  const wd = new Date(ms).getUTCDay();
  return toIso(ms + ((5 - wd + 7) % 7) * DAY);
}

export const maxDate = (a: ISODate, b: ISODate): ISODate => (a > b ? a : b);
