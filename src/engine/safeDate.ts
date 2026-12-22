import type { EpicFacts, Evidence, ISODate } from './types';
import type { Forecast } from './forecast';
import { addWorkdays, maxDate, nextFriday } from './workdays';

/** SPEC 6.3 step 4: buffer after the projected finish, floored by due dates, rounded up to a Friday. */
export function safeDate(fc: Forecast, facts: EpicFacts, evidence: Evidence | null): { buffer: number; safe: ISODate } {
  const goal = evidence?.goalState ?? null;
  const buffer = Math.max(
    3,
    Math.ceil(0.2 * fc.modelWorkDays) +
      2 * fc.blockers +
      (goal === 'OFF_TRACK' ? 5 : goal === 'AT_RISK' ? 3 : 0) +
      (fc.unassignedShare >= 0.3 ? 2 : 0),
  );
  let safe = addWorkdays(fc.projectedFinish, buffer);
  if (facts.due) safe = maxDate(safe, addWorkdays(facts.due, 2));
  if (fc.maxChildDue) safe = maxDate(safe, addWorkdays(fc.maxChildDue, 2));
  return { buffer, safe: nextFriday(safe) };
}
