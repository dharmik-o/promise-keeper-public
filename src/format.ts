// Display formats from SPEC 4 (pure; shared by alerts, Rovo summaries and the UI).
import type { CheckVerdict, PromiseVerdict } from './engine/types';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2027-01-23' → 'Sat 23 Jan' (add the year with withYear). */
export function fmtDate(iso: string, withYear = false): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ''}`;
}

/** $950 · $45k · $120k · $1.5M · $12M (one decimal below $10M). */
export function fmtMoney(n: number): string {
  const v = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (v < 1000) return `${sign}$${Math.round(v)}`;
  if (v < 999_500) return `${sign}$${Math.round(v / 1000)}k`;
  const m = v / 1e6;
  return `${sign}$${m < 10 ? m.toFixed(1).replace(/\.0$/, '') : Math.round(m)}M`;
}

export const VERDICT_LABEL: Record<PromiseVerdict, string> = {
  ON_PACE: 'On pace', DRIFTING: 'Drifting', WILL_MISS: 'Will miss', NO_PLAN: 'No plan', DELIVERED: 'Delivered', MISSED: 'Missed',
};

export const CHECK_LABEL: Record<CheckVerdict, string> = {
  SAFE: 'Safe to promise', TIGHT: 'Tight', NOT_SAFE: 'Not safe', CANT_ASSESS: "Can't assess",
};

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
