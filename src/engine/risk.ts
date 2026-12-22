import type { EpicFacts, Evidence, ISODate } from './types';
import type { Forecast } from './forecast';
import { workdaysBetween } from './workdays';

export type RiskCode = 'schedule' | 'blockers' | 'unstarted' | 'unassigned' | 'epicDue' | 'childDue' | 'goal';
export interface RiskSignal { code: RiskCode; points: number }
export interface Risk { risk: number; slack: number; workdaysLeft: number; signals: RiskSignal[] }

/** SPEC 6.3 step 2: risk points (0–100) for promise date P. Signals with 0 points are left out. */
export function riskFor(fc: Forecast, facts: EpicFacts, evidence: Evidence | null, today: ISODate, P: ISODate): Risk {
  const slack = workdaysBetween(fc.projectedFinish, P);
  const L = workdaysBetween(today, P);
  const S = fc.unstartedShare;
  const goal = evidence?.goalState ?? null;

  const parts: [RiskCode, number][] = [
    ['schedule', slack >= 5 ? 0 : slack >= 0 ? 20 : slack > -5 ? 50 : 70],
    ['blockers', Math.min(25, 10 * fc.blockers)],
    ['unstarted', S >= 0.5 && L <= 15 ? 15 : S >= 0.5 && L <= 30 ? 8 : 0],
    ['unassigned', fc.unassignedShare >= 0.3 ? 10 : 0],
    ['epicDue', facts.due && facts.due > P ? 25 : 0],
    ['childDue', fc.maxChildDue && fc.maxChildDue > P ? 15 : 0],
    ['goal', goal === 'OFF_TRACK' ? 20 : goal === 'AT_RISK' ? 10 : 0],
  ];
  const signals = parts.filter(([, p]) => p > 0).map(([code, points]) => ({ code, points }));
  const risk = Math.min(100, signals.reduce((s, x) => s + x.points, 0));
  return { risk, slack, workdaysLeft: L, signals };
}
