import type { EpicFacts, ISODate, Settings } from './types';
import { addWorkdays, maxDate } from './workdays';

export interface Forecast {
  total: number;
  done: number;
  inProgress: number;
  todo: number;
  notDone: number;
  usePoints: boolean;
  effortDays: number;
  people: number;
  blockers: number;
  blockerKeys: string[];
  modelWorkDays: number;
  projectedFinish: ISODate;
  unstartedShare: number; // S = todo / total
  unassignedShare: number; // U = unassigned not-done / not-done
  unassignedCount: number;
  maxChildDue: ISODate | null; // latest due date among not-done children
}

/** SPEC 6.3 step 1: remaining effort, people, blockers → projected finish. */
export function forecast(facts: EpicFacts, settings: Settings, today: ISODate): Forecast {
  const kids = facts.children;
  const total = kids.length;
  const open = kids.filter((c) => c.status !== 'done');
  const withPoints = kids.filter((c) => c.points != null).length;
  const usePoints = settings.usePoints && total > 0 && withPoints / total >= 0.8;

  let effortDays = 0;
  for (const c of open) {
    // A child without points while points are in use falls back to the per-issue estimate.
    effortDays += usePoints && c.points != null
      ? c.points * settings.daysPerPoint
      : settings.daysPerIssue * (c.status === 'inprogress' ? 0.5 : 1);
  }

  const assignees = new Set(open.map((c) => c.assignee).filter(Boolean));
  const people = Math.max(1, Math.min(assignees.size, open.length));
  const blockers = facts.openBlockerKeys.length;
  const modelWorkDays = Math.ceil(effortDays / people) + blockers * settings.blockerDelay;
  const unassignedCount = open.filter((c) => !c.assignee).length;
  const todo = kids.filter((c) => c.status === 'todo').length;
  const maxChildDue = open.reduce<ISODate | null>((m, c) => (c.due ? (m ? maxDate(m, c.due) : c.due) : m), null);

  return {
    total,
    done: total - open.length,
    inProgress: open.length - todo,
    todo,
    notDone: open.length,
    usePoints,
    effortDays,
    people,
    blockers,
    blockerKeys: facts.openBlockerKeys,
    modelWorkDays,
    projectedFinish: addWorkdays(today, modelWorkDays),
    unstartedShare: total ? todo / total : 0,
    unassignedShare: open.length ? unassignedCount / open.length : 0,
    unassignedCount,
    maxChildDue,
  };
}
