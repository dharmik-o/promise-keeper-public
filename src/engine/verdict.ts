import type { CommitmentStatus, EpicFacts, ISODate, PromiseVerdict } from './types';
import { maxDate } from './workdays';

/** True when the epic is delivered: epic status done, or every child done (and there is at least one). */
export const epicDelivered = (facts: EpicFacts) =>
  facts.done || (facts.children.length > 0 && facts.children.every((c) => c.status === 'done'));

/** Epic resolution date, else the latest child resolution date. */
export function deliveredOn(facts: EpicFacts): ISODate | null {
  if (facts.resolved) return facts.resolved;
  return facts.children.reduce<ISODate | null>((m, c) => (c.resolved ? (m ? maxDate(m, c.resolved) : c.resolved) : m), null);
}

/** SPEC 6.3 step 3. Returns null for withdrawn promises (not scored). */
export function promiseVerdict(
  facts: EpicFacts,
  status: CommitmentStatus,
  risk: number,
  today: ISODate,
  P: ISODate,
): PromiseVerdict | null {
  if (status === 'withdrawn') return null;
  if (facts.children.length === 0) return 'NO_PLAN';
  if (epicDelivered(facts)) {
    const doneDate = deliveredOn(facts) ?? today; // shortcut: no resolution date on site → assume done today
    return doneDate <= P ? 'DELIVERED' : 'MISSED';
  }
  if (today > P) return 'MISSED';
  if (risk >= 60) return 'WILL_MISS';
  if (risk >= 30) return 'DRIFTING';
  return 'ON_PACE';
}

/** Status a verdict moves the commitment to (DELIVERED and MISSED are final). */
export const statusFor = (v: PromiseVerdict | null, current: CommitmentStatus): CommitmentStatus =>
  v === 'DELIVERED' ? 'delivered' : v === 'MISSED' ? 'missed' : current;

const WORSE_RANK: Partial<Record<PromiseVerdict, number>> = { ON_PACE: 0, DRIFTING: 1, NO_PLAN: 2, WILL_MISS: 3, MISSED: 4 };

/** Alert ordering: is `to` strictly worse than `from`? DELIVERED and unknown verdicts are never "worse". */
export function isWorse(from: PromiseVerdict | null, to: PromiseVerdict | null): boolean {
  const a = from ? WORSE_RANK[from] : undefined;
  const b = to ? WORSE_RANK[to] : undefined;
  return a !== undefined && b !== undefined && b > a;
}
