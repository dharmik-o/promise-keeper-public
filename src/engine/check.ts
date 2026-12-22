import type { CheckVerdict, CommitmentStatus, EpicFacts, Evidence, ISODate, PromiseVerdict, Settings } from './types';
import { forecast, type Forecast } from './forecast';
import { riskFor, type Risk } from './risk';
import { safeDate } from './safeDate';
import { epicDelivered, promiseVerdict } from './verdict';

export interface Assessment { forecast: Forecast; buffer: number; safeDate: ISODate }

/** Everything per epic that does not depend on a promise date. One call per scoring run. */
export function assessEpic(facts: EpicFacts, evidence: Evidence | null, settings: Settings, today: ISODate): Assessment {
  const fc = forecast(facts, settings, today);
  const { buffer, safe } = safeDate(fc, facts, evidence);
  return { forecast: fc, buffer, safeDate: safe };
}

export interface PromiseScore extends Risk { verdict: PromiseVerdict | null }

/** Score one logged promise against its epic assessment. */
export function scorePromise(
  a: Assessment, facts: EpicFacts, evidence: Evidence | null, today: ISODate, P: ISODate, status: CommitmentStatus,
): PromiseScore {
  const r = riskFor(a.forecast, facts, evidence, today, P);
  return { ...r, verdict: promiseVerdict(facts, status, r.risk, today, P) };
}

export interface CheckResult extends Risk {
  verdict: CheckVerdict;
  alreadyDelivered: boolean;
  projectedFinish: ISODate;
  safeDate: ISODate;
}

/** SPEC 6.3 step 5: pre-commit check for requested date R. The service adds competing promises and I/O. */
export function checkDate(a: Assessment, facts: EpicFacts, evidence: Evidence | null, today: ISODate, R: ISODate): CheckResult {
  const r = riskFor(a.forecast, facts, evidence, today, R);
  const alreadyDelivered = epicDelivered(facts);
  const verdict: CheckVerdict =
    facts.children.length === 0 ? 'CANT_ASSESS'
    : alreadyDelivered ? 'SAFE'
    : R >= a.safeDate ? 'SAFE'
    : R >= a.forecast.projectedFinish ? 'TIGHT'
    : 'NOT_SAFE';
  return { ...r, verdict, alreadyDelivered, projectedFinish: a.forecast.projectedFinish, safeDate: a.safeDate };
}
