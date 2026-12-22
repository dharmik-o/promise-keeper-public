// SPEC 4.2 runway strip geometry. Pure, shared by the panel and the Check result (imported by the UI bundle).
import type { ISODate } from './types';
import { addWorkdays } from './workdays';

const ms = (d: ISODate) => Date.parse(`${d}T00:00:00Z`);

/** x-axis end: max(safe, latest promise) + 5 working days. */
export const runwayEnd = (safe: ISODate, dates: ISODate[]): ISODate =>
  addWorkdays([safe, ...dates].reduce((m, d) => (d > m ? d : m)), 5);

/** Maps a date to an x position in [pad, width - pad]; dates outside the range are clamped. */
export function runwayScale(start: ISODate, end: ISODate, width: number, pad = 12) {
  const a = ms(start);
  const span = Math.max(1, ms(end) - a);
  return (d: ISODate) => pad + Math.min(1, Math.max(0, (ms(d) - a) / span)) * (width - 2 * pad);
}
