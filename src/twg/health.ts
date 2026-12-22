// SPEC 4.1 Admin health checks: one small TWG query per scope. Missing scopes return empty data silently, so "Empty" ≠ "OK".
import type { FullEvidence } from '../engine/types';
import { twg } from './evidence';
import { issueAri, projectAri } from './queries';

const BUSY = 'Teamwork Graph is busy right now (rate limited). Re-run in a minute.';

export type Health = { name: string; status: 'OK' | 'Empty' | 'Warning' | 'Error'; detail: string };

export async function twgHealth(cloudId: string, sample: { issueId: string; projectId: string } | null, ev: FullEvidence | null): Promise<Health[]> {
  if (!sample) return [{ name: 'Teamwork Graph', status: 'Warning', detail: 'No promise yet to test with. Load demo data or add a promise.' }];
  const run = async (name: string, scope: string, p: () => Promise<any[]>): Promise<Health> => {
    try {
      const n = await p();
      return n.length ? { name, status: 'OK', detail: `${n.length} found.` }
        : { name, status: 'Empty', detail: 'Nothing linked on this site yet. Optional: the app works without it.' };
    } catch (e) {
      const msg = String((e as Error).message ?? e);
      // Rate limits are temporary: say so plainly instead of a red error with raw JSON.
      if (/RATE_LIMIT|temporarily unavailable|429/i.test(msg)) return { name, status: 'Warning', detail: BUSY };
      return { name, status: 'Error', detail: `${msg.slice(0, 200)} (needs ${scope})` };
    }
  };
  const goals = run('Goals linked to work items', 'read:graph:issue:jira + read:graph:goal:atlassian', () => twg('goals', issueAri(cloudId, sample.issueId)));
  const deploys = run('Deployments', 'read:graph:deployment:external', () => twg('deploys', issueAri(cloudId, sample.issueId)));
  const teams = run('Teams on the project', 'read:graph:project:jira + read:graph:team:atlassian', () => twg('teams', projectAri(cloudId, sample.projectId)));
  const out = await Promise.all([goals, deploys, teams]);
  const busy = (h: Health) => h.detail === BUSY;
  // When the parent read failed, "no goal" / "no team" would be a guess: report it as busy too.
  out.push(busy(out[0]) ? { name: 'Goal updates', status: 'Warning', detail: BUSY } : ev?.goalName
    ? { name: 'Goal updates', status: ev.goalState ? 'OK' : 'Empty', detail: ev.goalState ? `Latest status: ${ev.goalState.charAt(0) + ev.goalState.slice(1).toLowerCase().replace(/_/g, ' ')}` : 'Goal has no status update yet.' }
    : { name: 'Goal updates', status: 'Empty', detail: 'No linked goal on the sample epic to read updates from.' });
  out.push(busy(out[2]) ? { name: 'Team members', status: 'Warning', detail: BUSY } : ev?.teamName
    ? { name: 'Team members', status: ev.teamMembers?.length ? 'OK' : 'Empty', detail: `${ev.teamMembers?.length ?? 0} found.` }
    : { name: 'Team members', status: 'Empty', detail: 'No team on the sample project to read members from.' });
  return out;
}
