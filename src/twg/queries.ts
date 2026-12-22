// SPEC 6.5. TWG needs a named operation shaped `company_operation` (NOTES, spike 4).
export const Q = {
  goals: `query promkeep_goals($id: ID!) { jiraWorkItemGoals(id: $id, first: 5) { edges { node { __typename ... on AtlassianGoal { id name url dueDateEndedAt } } } } }`,
  updates: `query promkeep_updates($id: ID!) { atlassianGoalUpdates(goalId: $id, first: 10) { edges { node { ... on AtlassianGoalUpdate { newState createdAt url missedUpdate } } } } }`,
  deploys: `query promkeep_deploys($id: ID!) { jiraWorkItemLinkedExternalDeployments(id: $id, first: 10) { edges { node { ... on ExternalDeployment { displayName state environment { type } lastUpdatedAt url } } } } }`,
  teams: `query promkeep_teams($id: ID!) { atlassianTeamsBySpace(spaceAri: $id, first: 1) { edges { node { ... on AtlassianTeam { id displayName } } } } }`,
  members: `query promkeep_members($id: ID!) { atlassianTeamMembers(teamAri: $id, first: 10) { edges { node { ... on AtlassianUser { accountId name } } } } }`,
};

export const issueAri = (cloudId: string, issueId: string) => `ari:cloud:jira:${cloudId}:issue/${issueId}`;
export const projectAri = (cloudId: string, projectId: string) => `ari:cloud:jira:${cloudId}:project/${projectId}`;

/** Nodes of the single top-level connection in a TWG response (edges/node shape). */
export const nodes = (body: any): any[] => {
  const data = body?.data ? Object.values(body.data)[0] as any : null;
  return (data?.edges ?? []).map((e: any) => e?.node).filter(Boolean);
};

const STATES = ['ON_TRACK', 'AT_RISK', 'OFF_TRACK', 'DONE', 'PAUSED', 'PENDING', 'CANCELLED', 'ARCHIVED'];
/** Goal updates come newest first; newState is set only when the state changed (SPEC 6.5 step 2). */
export function latestGoalState(updates: any[]): { state: string; at: string | null } | null {
  const u = updates.find((x) => x?.newState);
  if (!u) return null;
  const state = String(u.newState).toUpperCase().replace(/[\s-]+/g, '_');
  return STATES.includes(state) ? { state, at: u.createdAt ? String(u.createdAt).slice(0, 10) : null } : null;
}

/** Newest successful production deployment, else null. */
export function latestProdDeploy(deploys: any[]) {
  return deploys
    .filter((d) => String(d?.state).toUpperCase() === 'SUCCESSFUL' && String(d?.environment?.type).toUpperCase() === 'PRODUCTION')
    .sort((a, b) => String(b.lastUpdatedAt).localeCompare(String(a.lastUpdatedAt)))[0] ?? null;
}
