// SPEC 6.4 evidence chips, shown everywhere a verdict is shown. Pure.
import { fmtDate, plural } from '../format';
import type { Forecast } from './forecast';
import type { EpicFacts, FullEvidence, GoalState, ISODate } from './types';
import { workdaysBetween } from './workdays';

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';
export interface Chip { label: string; tone: Tone; source: 'Jira' | 'Teamwork Graph'; link?: string }

const GOAL_LABEL: Record<GoalState, [string, Tone]> = {
  ON_TRACK: ['On track', 'good'], AT_RISK: ['At risk', 'warn'], OFF_TRACK: ['Off track', 'bad'], DONE: ['Done', 'good'],
  PAUSED: ['Paused', 'warn'], PENDING: ['Pending', 'neutral'], CANCELLED: ['Cancelled', 'bad'], ARCHIVED: ['Archived', 'neutral'],
};

/** P is the promise (or requested) date; leave it out on screens about the epic alone. */
export function evidenceChips(fc: Forecast, facts: EpicFacts, ev: FullEvidence | null, opts: { P?: ISODate; site?: string; now?: number } = {}): Chip[] {
  const { P, site = '' } = opts;
  const chips: Chip[] = [];
  if (!fc.total) return [{ label: 'No child issues yet', tone: 'bad', source: 'Jira' }];
  chips.push({ label: `${fc.notDone} of ${fc.total} issues open`, tone: fc.notDone ? 'neutral' : 'good', source: 'Jira' });
  if (P && !facts.done) {
    const late = workdaysBetween(P, fc.projectedFinish);
    chips.push({
      label: `Projected finish ${fmtDate(fc.projectedFinish)}${late > 0 ? ` (${plural(late, 'working day')} late)` : late === 0 ? ' (on the day)' : ` (${plural(-late, 'working day')} early)`}`,
      tone: late > 0 ? 'bad' : late > -5 ? 'warn' : 'good', source: 'Jira',
    });
  } else if (!facts.done) chips.push({ label: `Projected finish ${fmtDate(fc.projectedFinish)}`, tone: 'neutral', source: 'Jira' });
  if (fc.blockers) {
    chips.push({ label: `${plural(fc.blockers, 'open blocker')}: ${fc.blockerKeys.join(', ')}`, tone: 'bad', source: 'Jira',
      link: site && fc.blockerKeys.length ? `${site}/issues/?jql=${encodeURIComponent(`key in (${fc.blockerKeys.join(',')})`)}` : undefined });
  }
  if (fc.unstartedShare >= 0.5) chips.push({ label: `${fc.todo} of ${fc.total} not started`, tone: 'warn', source: 'Jira' });
  if (fc.unassignedShare >= 0.3) chips.push({ label: `${plural(fc.unassignedCount, 'open issue')} unassigned`, tone: 'warn', source: 'Jira' });
  if (P && facts.due && facts.due > P) chips.push({ label: `Epic due ${fmtDate(facts.due)} is after the promise`, tone: 'bad', source: 'Jira' });

  if (ev?.goalState && ev.goalName) {
    const [word, tone] = GOAL_LABEL[ev.goalState];
    chips.push({ label: `Goal "${ev.goalName}": ${word}${ev.goalStateAt ? ` (updated ${fmtDate(ev.goalStateAt)})` : ''}`, tone, source: 'Teamwork Graph', link: ev.goalUrl ?? undefined });
  } else if (ev?.goalName) chips.push({ label: `Goal "${ev.goalName}": no status yet`, tone: 'neutral', source: 'Teamwork Graph', link: ev.goalUrl ?? undefined });
  else chips.push({ label: 'No linked goal', tone: 'neutral', source: 'Teamwork Graph' });
  chips.push(ev?.deployAt
    ? { label: `Shipped to ${(ev.deployEnv ?? 'production').toLowerCase()} ${fmtDate(ev.deployAt)}`, tone: 'good', source: 'Teamwork Graph', link: ev.deployUrl ?? undefined }
    : { label: 'No deployments linked', tone: 'neutral', source: 'Teamwork Graph' });
  if (ev?.teamName) chips.push({ label: `${ev.teamName}: ${plural(ev.teamMembers?.length ?? 0, 'person', 'people')}`, tone: 'neutral', source: 'Teamwork Graph' });
  return chips;
}
