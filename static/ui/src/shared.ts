// Pure helpers shared with the backend, so the UI formats exactly like alerts and Rovo.
import { fmtDate as fmtD } from '../../../src/format';
export { fmtDate, fmtMoney, VERDICT_LABEL, CHECK_LABEL, plural } from '../../../src/format';
export { runwayEnd, runwayScale } from '../../../src/engine/runway';
export { workdaysBetween, addWorkdays } from '../../../src/engine/workdays';

export type Verdict = 'ON_PACE' | 'DRIFTING' | 'WILL_MISS' | 'NO_PLAN' | 'DELIVERED' | 'MISSED';
export type CheckVerdict = 'SAFE' | 'TIGHT' | 'NOT_SAFE' | 'CANT_ASSESS';
export interface Chip { label: string; tone: 'good' | 'warn' | 'bad' | 'neutral'; source: string; link?: string }
export interface Fix { lever: string; label: string; safeDate: string }

/** SQL timestamps come without a zone; they are UTC. */
export const ts = (iso: string) => Date.parse(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso.replace(' ', 'T')}Z`);
export const ago = (iso: string | null | undefined) => {
  if (!iso) return 'never';
  const t = ts(iso);
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
export const short = (name: string) => name.split(/\s+/)[0];
/** Older stored messages hold ISO dates; show them the way people read dates. */
export const isoToText = (s: string) => s.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => fmtD(d));
