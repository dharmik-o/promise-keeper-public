// SPEC 6.5: Teamwork Graph reads, as the user only, each with a 6 s timeout, cached in epic_evidence.
import { asUser, route } from '@forge/api';
import { getEvidence, saveEvidence } from '../db/history';
import type { FullEvidence } from '../engine/types';
import { jira } from '../jira/client';
import { issueAri, latestGoalState, latestProdDeploy, nodes, projectAri, Q } from './queries';

const TIMEOUT_MS = 6000;

/** One TWG call. Resolves to nodes, or throws (timeout, HTTP error, GraphQL errors). */
export async function twg(query: keyof typeof Q, id: string): Promise<any[]> {
  const q = Q[query];
  const call = asUser().requestTeamworkGraph(q, { id }, q.match(/query (\w+)/)![1]).then(async (r: any) => {
    const body = await r.json();
    if (!r.ok || body?.errors?.length) throw new Error(`${query}: ${r.status} ${JSON.stringify(body?.errors ?? body).slice(0, 200)}`);
    return nodes(body);
  });
  return Promise.race([call, new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`${query}: timed out after 6 s`)), TIMEOUT_MS))]);
}

const settle = async <T>(p: Promise<T>, errors: string[], fallback: T): Promise<T> => {
  try { return await p; } catch (e) { errors.push(String((e as Error)?.message ?? e)); return fallback; }
};

/**
 * Fresh evidence for an epic. When every call fails the cache is kept and returned with its age,
 * so a TWG outage never shows a red error (SPEC 9.4).
 */
export async function refreshEvidence(epicKey: string, cloudId: string, actor: string | null) {
  const errors: string[] = [];
  const epic: any = await jira('asUser', route`/rest/api/3/issue/${epicKey}?fields=project`);
  const done: any = await settle(jira('asUser', route`/rest/api/3/search/jql`, {
    method: 'POST', body: { jql: `parent = ${epic.key} AND statusCategory = Done ORDER BY resolutiondate DESC`, fields: ['summary'], maxResults: 10 },
  }), errors, { issues: [] });
  const ari = issueAri(cloudId, epic.id);

  const [goals, teams, ...deployLists] = await Promise.all([
    settle(twg('goals', ari), errors, null),
    settle(twg('teams', projectAri(cloudId, epic.fields.project.id)), errors, null),
    ...[epic.id, ...(done.issues ?? []).map((i: any) => i.id)].map((id: string) => settle(twg('deploys', issueAri(cloudId, id)), errors, null)),
  ]);
  if (goals === null && teams === null && deployLists.every((d) => d === null)) {
    console.warn('TWG unavailable, keeping cached evidence', epicKey, errors.join(' | '));
    return { evidence: await getEvidence(epicKey), errors, fresh: false };
  }

  const goal = goals?.find((g: any) => g?.__typename === 'AtlassianGoal' || g?.id) ?? null;
  const team = teams?.[0] ?? null;
  const [updates, members] = await Promise.all([
    goal ? settle(twg('updates', goal.id), errors, null) : Promise.resolve([]),
    team ? settle(twg('members', team.id), errors, []) : Promise.resolve([]),
  ]);
  // A failed updates query (often a rate limit) keeps the last known goal status instead of blanking it.
  const prev = updates === null ? await getEvidence(epicKey) : null;
  const gs = updates === null
    ? (prev?.goalName === goal?.name && prev?.goalState ? { state: prev.goalState, at: prev.goalStateAt } : null)
    : latestGoalState(updates);
  const deploy = latestProdDeploy(deployLists.flatMap((d) => d ?? []));
  const ev: FullEvidence & { goalId?: string | null } = {
    goalId: goal?.id ?? null, goalName: goal?.name ?? null, goalUrl: goal?.url ?? null,
    goalState: (gs?.state as FullEvidence['goalState']) ?? null, goalStateAt: gs?.at ?? null,
    deployState: deploy?.state ?? null, deployEnv: deploy?.environment?.type ?? null, deployUrl: deploy?.url ?? null,
    deployAt: deploy?.lastUpdatedAt ? String(deploy.lastUpdatedAt).slice(0, 10) : null,
    teamName: team?.displayName ?? null, teamMembers: (members ?? []).map((m: any) => m?.accountId).filter(Boolean), // IDs only; names are fetched live
  };
  await saveEvidence(epicKey, ev, actor, errors);
  if (errors.length) console.warn('TWG partial', epicKey, errors.join(' | '));
  return { evidence: await getEvidence(epicKey), errors, fresh: true };
}

/** True when the cache is missing or older than maxMinutes. */
export const isStale = (e: FullEvidence | null, maxMinutes = 15) =>
  !e?.fetchedAt || Date.now() - Date.parse(e.fetchedAt) > maxMinutes * 60_000;
