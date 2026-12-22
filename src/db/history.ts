// Snapshots, events, checks and cached evidence: append-only tables plus one cache read.
import type { Assessment } from '../engine/check';
import type { FullEvidence, GoalState } from '../engine/types';
import { isoDay } from './db';
import { exec, newId, q } from './db';

export async function insertSnapshot(epicKey: string, a: Assessment, epicDue: string | null, signals: unknown) {
  const f = a.forecast;
  await exec(
    `INSERT INTO epic_snapshots (id, epic_key, total, done, in_progress, todo, effort_days, people, open_blockers, blocker_keys,
      unassigned_share, unstarted_share, epic_due, max_child_due, projected_finish, model_work_days, signals_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    newId(), epicKey, f.total, f.done, f.inProgress, f.todo, f.effortDays, f.people, f.blockers, f.blockerKeys.join(','),
    f.unassignedShare.toFixed(3), f.unstartedShare.toFixed(3), epicDue, f.maxChildDue, f.projectedFinish, f.modelWorkDays,
    JSON.stringify(signals),
  );
}

/** Seconds since the epic was last scored, or null if never. Used to collapse event bursts (SPEC 6.7). */
export async function secondsSinceScored(epicKey: string): Promise<number | null> {
  const r = await q<{ s: number | null }>(
    'SELECT TIMESTAMPDIFF(SECOND, MAX(scored_at), CURRENT_TIMESTAMP) AS s FROM epic_snapshots WHERE epic_key = ?', epicKey);
  return r[0]?.s == null ? null : Number(r[0].s);
}

export type EventKind = 'created' | 'edited' | 'verdict_changed' | 'alert_sent' | 'delivered' | 'missed' | 'withdrawn' | 'check' | 'accepted' | 'declined';

export const insertEvent = (e: {
  kind: EventKind; commitmentId?: string | null; epicKey?: string | null; from?: string | null; to?: string | null;
  message?: string | null; jiraCommentId?: string | null; actor?: string | null;
}) => exec(
  `INSERT INTO commitment_events (id, commitment_id, epic_key, kind, from_verdict, to_verdict, message, jira_comment_id, actor)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  newId(), e.commitmentId ?? null, e.epicKey ?? null, e.kind, e.from ?? null, e.to ?? null, e.message ?? null,
  e.jiraCommentId ?? null, e.actor ?? null,
);

export const insertCheck = (c: {
  customerName: string; epicKey: string; requestedDate: string; verdict: string; projectedFinish: string | null;
  safeDate: string | null; valueUsd: number | null; source: 'ui' | 'rovo'; actor: string | null;
}) => exec(
  `INSERT INTO checks (id, customer_name, epic_key, requested_date, verdict, projected_finish, safe_date, value_usd, source, actor)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  newId(), c.customerName, c.epicKey, c.requestedDate, c.verdict, c.projectedFinish, c.safeDate, c.valueUsd, c.source, c.actor,
);

/** Cached Teamwork Graph evidence (written by the user-context reads). Null when never fetched. */
export async function getEvidence(epicKey: string): Promise<FullEvidence | null> {
  const r = (await q<any>('SELECT * FROM epic_evidence WHERE epic_key = ?', epicKey))[0];
  if (!r) return null;
  let teamMembers: string[] = [];
  try { teamMembers = r.team_members_json ? JSON.parse(r.team_members_json) : []; } catch { /* keep empty */ }
  const ts = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
  return {
    goalState: (r.goal_state as GoalState) ?? null, goalName: r.goal_name, goalUrl: r.goal_url, goalStateAt: isoDay(r.goal_state_at),
    deployState: r.deploy_state, deployEnv: r.deploy_env, deployAt: isoDay(r.deploy_at), deployUrl: r.deploy_url,
    teamName: r.team_name, teamMembers, fetchedAt: ts(r.fetched_at),
  };
}

export async function saveEvidence(epicKey: string, e: FullEvidence & { goalId?: string | null }, actor: string | null, errors: string[]) {
  const vals = [e.goalId ?? null, e.goalName ?? null, e.goalUrl ?? null, e.goalState ?? null, e.goalStateAt ?? null,
    e.deployState ?? null, e.deployEnv ?? null, e.deployUrl ?? null, e.deployAt ?? null, e.teamName ?? null,
    JSON.stringify(e.teamMembers ?? []), actor, JSON.stringify(errors)];
  await exec(
    `INSERT INTO epic_evidence (epic_key, goal_id, goal_name, goal_url, goal_state, goal_state_at, deploy_state, deploy_env, deploy_url,
      deploy_at, team_name, team_members_json, fetched_at, fetched_by, errors_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?)
     ON DUPLICATE KEY UPDATE goal_id = VALUES(goal_id), goal_name = VALUES(goal_name), goal_url = VALUES(goal_url), goal_state = VALUES(goal_state),
      goal_state_at = VALUES(goal_state_at), deploy_state = VALUES(deploy_state), deploy_env = VALUES(deploy_env), deploy_url = VALUES(deploy_url),
      deploy_at = VALUES(deploy_at), team_name = VALUES(team_name), team_members_json = VALUES(team_members_json),
      fetched_at = CURRENT_TIMESTAMP, fetched_by = VALUES(fetched_by), errors_json = VALUES(errors_json)`,
    epicKey, ...vals,
  );
}

/** History for one promise, newest first (drawer). */
export const eventsFor = (commitmentId: string) => q<any>(
  'SELECT id, at, kind, from_verdict, to_verdict, message, jira_comment_id, actor FROM commitment_events WHERE commitment_id = ? ORDER BY at DESC LIMIT 50', commitmentId);

/** SPEC 4.1 Activity: newest first, with the customer when the event belongs to a promise. */
export const activity = (limit = 200) => q<any>(
  `SELECT e.id, e.at, e.kind, e.from_verdict, e.to_verdict, e.message, e.jira_comment_id, e.epic_key, e.actor, cu.name AS customer
   FROM commitment_events e LEFT JOIN commitments c ON c.id = e.commitment_id LEFT JOIN customers cu ON cu.id = c.customer_id
   ORDER BY e.at DESC LIMIT ${Math.min(500, Math.max(1, Math.floor(limit)))}`);

/** Projected finish over time for one epic: the last score of each day, oldest first (forecast drift). */
export async function finishTrend(epicKey: string) {
  const rows = await q<{ d: unknown; f: unknown }>(
    `SELECT DATE(scored_at) AS d, projected_finish AS f FROM epic_snapshots s
     WHERE epic_key = ? AND scored_at = (SELECT MAX(scored_at) FROM epic_snapshots x WHERE x.epic_key = s.epic_key AND DATE(x.scored_at) = DATE(s.scored_at))
     ORDER BY scored_at DESC LIMIT 30`, epicKey);
  return rows.map((r) => ({ day: isoDay(r.d)!, finish: isoDay(r.f)! })).reverse();
}

/** Latest open blockers of every epic that has open promises: the raw input for the "fix first" list. */
export const latestBlockers = () => q<{ epic_key: string; blocker_keys: string | null }>(
  `SELECT s.epic_key, s.blocker_keys FROM epic_snapshots s
   JOIN (SELECT epic_key, MAX(scored_at) AS m FROM epic_snapshots GROUP BY epic_key) l ON l.epic_key = s.epic_key AND l.m = s.scored_at
   WHERE s.epic_key IN (SELECT DISTINCT epic_key FROM commitments WHERE status = 'open')`);
