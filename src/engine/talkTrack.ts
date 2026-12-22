// SPEC 6.8: template talk tracks per verdict (no LLM). Rovo may rephrase them later.
import { fmtDate, plural, VERDICT_LABEL } from '../format';
import type { Forecast } from './forecast';
import type { RiskSignal } from './risk';
import type { EpicFacts, Evidence, ISODate, PromiseVerdict } from './types';
import { addWorkdays, maxDate, workdaysBetween } from './workdays';

/** Plain-language reasons, strongest first (risk points), for alerts and internal screens. */
export function reasons(signals: RiskSignal[], fc: Forecast, facts: EpicFacts, evidence: Evidence | null, P: ISODate): string[] {
  const text: Record<RiskSignal['code'], () => string> = {
    schedule: () => {
      const late = workdaysBetween(P, fc.projectedFinish);
      return late > 0
        ? `the projected finish is ${fmtDate(fc.projectedFinish)}, ${plural(late, 'working day')} after the promise`
        : `the projected finish (${fmtDate(fc.projectedFinish)}) leaves little buffer`;
    },
    blockers: () => `${plural(fc.blockers, 'open blocker')} (${fc.blockerKeys.join(', ')})`,
    unstarted: () => `${fc.todo} of ${fc.total} issues are not started`,
    unassigned: () => `${plural(fc.unassignedCount, 'open issue')} ${fc.unassignedCount === 1 ? 'has' : 'have'} no owner`,
    epicDue: () => `the epic is due ${fmtDate(facts.due!)}, after the promise`,
    childDue: () => `some work is scheduled to finish after ${fmtDate(P)}`,
    goal: () => `the linked goal is ${evidence?.goalState === 'OFF_TRACK' ? 'off track' : 'at risk'}`,
  };
  return [...signals].sort((a, b) => b.points - a.points).map((s) => text[s.code]());
}

/** The same reasons for the customer: no issue keys, counts or internal goals. The late finish is left out, the talk track already states it. */
const CUSTOMER_REASON: Record<RiskSignal['code'], string | null> = {
  schedule: null,
  blockers: 'some of the work is waiting on other work to finish first',
  unstarted: 'a good part of the work has not started yet',
  unassigned: 'we are still assigning people to part of the work',
  epicDue: 'the wider release is planned for after that date',
  childDue: 'some pieces are scheduled to finish after that date',
  goal: 'the wider program is running behind',
};
export const customerReasons = (signals: RiskSignal[]): string[] =>
  [...signals].sort((a, b) => b.points - a.points).map((s) => CUSTOMER_REASON[s.code]).filter((r): r is string => !!r);

export interface TalkTrackInput {
  today: ISODate;
  customer: string;
  title: string;
  verdict: PromiseVerdict;
  promised: ISODate;
  projectedFinish: ISODate;
  safe: ISODate;
  reasons: string[]; // from customerReasons(), never reasons(): this text goes to the customer
  dealType?: string | null;
  dealDate?: ISODate | null;
  deliveredLate?: boolean; // MISSED also covers work that is finished, but after the promise
  whoToAsk?: string | null; // team or epic assignee, for NO_PLAN
}

export function talkTrack(t: TalkTrackInput): string {
  const [r1 = 'the work is taking longer than planned', r2] = t.reasons;
  const P = fmtDate(t.promised, true);
  // Verdicts come from risk points, so a Will miss can still have a finish before the promise, and a Drifting one after it.
  // The text goes to a customer: it must follow the real dates, never the verdict alone.
  const late = t.projectedFinish > t.promised;
  const finish = fmtDate(t.projectedFinish, true);
  switch (t.verdict) {
    case 'DRIFTING': {
      // Never offer to confirm on a day that has passed, or after the promise itself.
      const by = maxDate(addWorkdays(t.promised, -5), addWorkdays(t.today, 1));
      const confirm = fmtDate(by < t.promised ? by : t.promised, true);
      return `Hi ${t.customer} team, a quick update on ${t.title}. `
        + (late ? `Our engineering forecast now shows ${finish}, slightly after the ${P} date we discussed: ${r1}. We're working to bring it back. `
          : `We're still targeting ${P}, but we've hit a snag: ${r1}. `)
        + `We're tracking it closely and I'll confirm by ${confirm}. If anything changes, you'll hear it from me first.`;
    }
    case 'WILL_MISS':
      return `Hi ${t.customer} team, I want to give you early notice on ${t.title}. `
        + (late ? `Our engineering forecast now shows ${finish}, which is after the ${P} date we discussed, mainly because ` : `The ${P} date we discussed is now at serious risk, mainly because `)
        + `${r1}${r2 ? ` and ${r2}` : ''}. `
        + (t.safe > t.promised ? `The date we can commit to with confidence is ${fmtDate(t.safe, true)}. ` : '') + `Can we walk through what this means for your `
        + `${t.dealType === 'new' ? 'new deal' : t.dealType ?? 'plans'} ${t.dealDate ? `on ${fmtDate(t.dealDate, true)}` : 'and your timeline'}, and whether an interim option helps?`;
    case 'MISSED':
      if (t.deliveredLate) return `Hi ${t.customer} team, ${t.title} is now live. It came after the ${P} date we promised, and I'm sorry for the delay. I'd like to set up a short call to make sure it works for you.`;
      return `Hi ${t.customer} team, I'm sorry: we did not deliver ${t.title} by ${P} as promised. The date we can now commit to is `
        + `${fmtDate(t.safe, true)}. I'd like to set up a short call to explain what happened and what we're doing about it.`;
    case 'DELIVERED':
      return `Good news: ${t.title} is live as promised.`;
    case 'NO_PLAN':
      return `Internal note: this epic has no issues yet. Ask ${t.whoToAsk ?? 'the epic owner'} for a plan before confirming dates to ${t.customer}.`;
    case 'ON_PACE':
      return `${t.title} is ${VERDICT_LABEL.ON_PACE.toLowerCase()} for ${P}. No customer update needed.`;
  }
}
