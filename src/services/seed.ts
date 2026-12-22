// SPEC 9.1 "Load demo data": one resolver call per step, each well under the 25 s resolver limit.
// Every step is idempotent: issues are found by summary in PKDEMO before anything is created.
import { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { q, exec, todayIso } from '../db/db';
import { insertCommitment } from '../db/commitments';
import { findOrCreateCustomer } from '../db/customers';
import { insertEvent } from '../db/history';
import { assessEpic } from '../engine/check';
import { addWorkdays } from '../engine/workdays';
import { jira, JiraError } from '../jira/client';
import { loadEpicFacts } from '../jira/epics';
import { createOrg, listOrgs } from '../jira/jsm';
import { getSettings } from '../settings';
import { scoreEpic, workQueue } from './score';
import {
  E3_DUE_AFTER_PROMISE_WD, expectedCounts, promiseDate, scenarioFacts, SEED_BLOCKERS, SEED_CUSTOMERS, SEED_EPICS, SEED_PROMISES,
  type EpicId,
} from './seedScenario';

export const DEMO_PROJECT = 'PKDEMO';
export const SEED_STEPS = ['Project', 'People', 'Customers', 'Epics and issues', 'Statuses and blockers', 'Promises', 'Score and verify', 'Graph sync'];

interface SeedState {
  projectId?: string;
  people?: string[];
  customers?: Record<string, string>; // name → customer id
  keys?: Record<string, string>; // summary → issue key
  epics?: Partial<Record<EpicId, { key: string; id: string }>>;
}
export interface StepResult { done: boolean; nextStep: number | null; log: string }

const STATE = 'seed:state';
const getState = async () => ((await kvs.get(STATE)) as SeedState | undefined) ?? {};
const setState = async (patch: SeedState) => { const s = { ...(await getState()), ...patch }; await kvs.set(STATE, s); return s; };

/** Runs `fn` over items, at most `n` at a time. */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<unknown>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => { while (queue.length) await fn(queue.shift()!); }));
}

export async function demoProjectExists(): Promise<boolean> {
  try { await jira('asUser', route`/rest/api/3/project/${DEMO_PROJECT}`); return true; } catch (e) {
    if (e instanceof JiraError && e.status === 404) return false;
    throw e;
  }
}

async function stepProject(accountId: string): Promise<string> {
  try {
    const p: any = await jira('asUser', route`/rest/api/3/project/${DEMO_PROJECT}`);
    await setState({ projectId: String(p.id) });
    return `Reusing project ${DEMO_PROJECT}.`;
  } catch (e) {
    if (!(e instanceof JiraError && e.status === 404)) throw e;
  }
  const p: any = await jira('asUser', route`/rest/api/3/project`, {
    method: 'POST',
    body: {
      key: DEMO_PROJECT, name: 'Atlas Platform (demo)', projectTypeKey: 'software', leadAccountId: accountId,
      projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
    },
  });
  await setState({ projectId: String(p.id) });
  return `Created project ${DEMO_PROJECT} "Atlas Platform (demo)".`;
}

async function stepPeople(accountId: string): Promise<string> {
  const users: any[] = await jira('asUser', route`/rest/api/3/user/assignable/search?project=${DEMO_PROJECT}&maxResults=50`);
  const others = users.filter((u) => u.accountType === 'atlassian' && u.active !== false && u.accountId !== accountId).map((u) => u.accountId);
  const people = [accountId, ...others].slice(0, 3);
  await setState({ people });
  return `${people.length} assignable ${people.length === 1 ? 'person' : 'people'} (you first).`;
}

async function stepCustomers(): Promise<string> {
  const orgs = await listOrgs('asUser');
  const customers: Record<string, string> = {};
  for (const c of SEED_CUSTOMERS) {
    let orgId: string | null = null;
    if (orgs) orgId = (orgs.find((o) => o.name.toLowerCase() === c.name.toLowerCase()) ?? (await createOrg(c.name, 'asUser'))).id;
    const row = await findOrCreateCustomer(c.name, { source: orgId ? 'jsm' : 'manual', jsmOrgId: orgId, segment: c.segment, isDemo: true });
    customers[c.name] = row.id;
  }
  await setState({ customers });
  return orgs ? '4 customers, linked to JSM organisations.' : 'JSM not found: 4 manual customers.';
}

/** summary → key for every issue already in PKDEMO (plus what earlier steps recorded, in case search lags). */
async function existingKeys(): Promise<Record<string, string>> {
  const found: Record<string, string> = { ...((await getState()).keys ?? {}) };
  let nextPageToken: string | undefined;
  do {
    const page: any = await jira('asUser', route`/rest/api/3/search/jql`, {
      method: 'POST', body: { jql: `project = ${DEMO_PROJECT}`, fields: ['summary'], maxResults: 100, nextPageToken },
    });
    for (const i of page.issues ?? []) found[i.fields.summary] ??= i.key;
    nextPageToken = page.isLast === false ? page.nextPageToken : undefined;
  } while (nextPageToken);
  return found;
}

async function bulkCreate(updates: { fields: Record<string, unknown> }[]): Promise<string[]> {
  if (!updates.length) return [];
  const r: any = await jira('asUser', route`/rest/api/3/issue/bulk`, { method: 'POST', body: { issueUpdates: updates } });
  if (r.errors?.length) throw new Error(`Jira refused ${r.errors.length} issue(s): ${JSON.stringify(r.errors[0]).slice(0, 300)}`);
  return r.issues.map((i: any) => i.key);
}

async function stepIssues(): Promise<string> {
  const s = await getState();
  const people = s.people?.length ? s.people : [];
  const meta: any = await jira('asUser', route`/rest/api/3/issue/createmeta/${DEMO_PROJECT}/issuetypes`);
  const types: any[] = meta.issueTypes ?? meta.values ?? [];
  const epicType = types.find((t) => t.hierarchyLevel === 1) ?? types.find((t) => t.name === 'Epic');
  const taskType = types.find((t) => t.name === 'Task') ?? types.find((t) => t.hierarchyLevel === 0 && !t.subtask);
  if (!epicType || !taskType) throw new Error(`${DEMO_PROJECT} has no Epic or Task issue type.`);
  const keys = await existingKeys();
  const project = { key: DEMO_PROJECT };
  let created = 0;

  const newEpics = SEED_EPICS.filter((e) => !keys[e.summary]);
  (await bulkCreate(newEpics.map((e) => ({ fields: { project, summary: e.summary, issuetype: { id: epicType.id } } }))))
    .forEach((k, i) => { keys[newEpics[i].summary] = k; created++; });
  await setState({ keys });

  const who = (n: number | null) => (n === null || !people.length ? undefined : { accountId: people[n % people.length] });
  const rows = [
    ...SEED_EPICS.flatMap((e) => e.children.map((c) => ({ summary: c.summary, parent: keys[e.summary], assignee: who(c.assignee) }))),
    ...SEED_BLOCKERS.map((b) => ({ summary: b.summary, parent: undefined, assignee: who(0) })),
  ].filter((r) => !keys[r.summary]);
  (await bulkCreate(rows.map((r) => ({ fields: {
    project, summary: r.summary, issuetype: { id: taskType.id },
    ...(r.parent ? { parent: { key: r.parent } } : {}), ...(r.assignee ? { assignee: r.assignee } : {}),
  } }))))
    .forEach((k, i) => { keys[rows[i].summary] = k; created++; });

  const epics: SeedState['epics'] = {};
  const ids: any = await jira('asUser', route`/rest/api/3/issue/bulkfetch`, {
    method: 'POST', body: { issueIdsOrKeys: SEED_EPICS.map((e) => keys[e.summary]), fields: ['summary'] },
  });
  for (const e of SEED_EPICS) epics[e.id] = { key: keys[e.summary], id: String(ids.issues.find((i: any) => i.key === keys[e.summary])?.id) };
  await setState({ keys, epics });
  return created ? `Created ${created} issues (5 epics, 40 children, 3 blocker tasks).` : 'All 48 issues already exist.';
}

async function stepWorkflow(): Promise<string> {
  const { keys = {} } = await getState();
  const want = new Map<string, 'done' | 'indeterminate'>();
  for (const e of SEED_EPICS) {
    if (e.done) want.set(keys[e.summary], 'done');
    for (const c of e.children) if (c.status !== 'todo') want.set(keys[c.summary], c.status === 'done' ? 'done' : 'indeterminate');
  }
  for (const b of SEED_BLOCKERS) if (b.status !== 'todo') want.set(keys[b.summary], b.status === 'done' ? 'done' : 'indeterminate');
  const linked = SEED_BLOCKERS.flatMap((b) => b.blocks.map((child) => keys[child]));

  const fetched: any = await jira('asUser', route`/rest/api/3/issue/bulkfetch`, {
    method: 'POST', body: { issueIdsOrKeys: [...new Set([...want.keys(), ...linked])], fields: ['status', 'issuelinks'] },
  });
  const byKey = new Map<string, any>(fetched.issues.map((i: any) => [i.key, i]));

  // Children are moved before their epic (E4) so Jira never sees a Done epic with open children.
  const epicKeys = new Set(SEED_EPICS.map((e) => keys[e.summary]));
  const moves = [...want].filter(([k, cat]) => byKey.get(k)?.fields.status.statusCategory.key !== cat);
  const run = async ([k, cat]: [string, string]) => {
    const t: any = await jira('asUser', route`/rest/api/3/issue/${k}/transitions`);
    const to = t.transitions.find((x: any) => x.to?.statusCategory?.key === cat);
    if (!to) throw new Error(`No transition to ${cat} for ${k}.`);
    await jira('asUser', route`/rest/api/3/issue/${k}/transitions`, { method: 'POST', body: { transition: { id: to.id } } });
  };
  await pool(moves.filter(([k]) => !epicKeys.has(k)), 6, run);
  await pool(moves.filter(([k]) => epicKeys.has(k)), 6, run);

  let links = 0;
  for (const b of SEED_BLOCKERS) for (const child of b.blocks) {
    const has = (byKey.get(keys[child])?.fields.issuelinks ?? [])
      .some((l: any) => l.type?.name === 'Blocks' && l.inwardIssue?.key === keys[b.summary]);
    if (has) continue;
    // NOTES (spike 7): in POST /issueLink the inwardIssue is the blocker.
    await jira('asUser', route`/rest/api/3/issueLink`, {
      method: 'POST', body: { type: { name: 'Blocks' }, inwardIssue: { key: keys[b.summary] }, outwardIssue: { key: keys[child] } },
    });
    links++;
  }
  return `${moves.length} status changes, ${links} blocker links added.`;
}

async function stepPromises(accountId: string): Promise<StepResult> {
  const { epics = {}, customers = {} } = await getState();
  const settings = await getSettings();
  const today = todayIso();
  const loaded = await Promise.all(SEED_EPICS.map(async (e) => ({ e, ...(await loadEpicFacts(epics[e.id]!.key, 'asUser')) })));

  // Jira search is eventually consistent: wait until it shows every child in the right state.
  for (const { e, facts } of loaded) {
    const want = expectedCounts(e);
    const got = { total: facts.children.length, done: facts.children.filter((c) => c.status === 'done').length,
      inprogress: facts.children.filter((c) => c.status === 'inprogress').length };
    const blockers = scenarioFacts(e, 1, today).openBlockerKeys.length;
    if (got.total !== want.total || got.done !== want.done || got.inprogress !== want.inprogress || facts.openBlockerKeys.length !== blockers) {
      return { done: false, nextStep: 6, log: `Waiting for Jira search to catch up (${e.summary}: ${got.total}/${want.total} issues)…` };
    }
  }

  const existing = await q<{ customer_id: string; epic_key: string }>('SELECT customer_id, epic_key FROM commitments WHERE is_demo = 1');
  let made = 0;
  for (const p of SEED_PROMISES) {
    const { facts, meta } = loaded.find((x) => x.e.id === p.epic)!;
    const a = assessEpic(facts, null, settings, today);
    const date = promiseDate(p, a, today);
    if (p.epic === 'E3') {
      await jira('asUser', route`/rest/api/3/issue/${meta.key}`, { method: 'PUT', body: { fields: { duedate: addWorkdays(date, E3_DUE_AFTER_PROMISE_WD) } } });
    }
    if (existing.some((r) => r.customer_id === customers[p.customer] && r.epic_key === meta.key)) continue;
    const id = await insertCommitment({
      customerId: customers[p.customer], title: p.title, epicKey: meta.key, epicId: meta.id, promisedDate: date, valueUsd: p.value,
      dealType: p.dealType, ownerAccountId: accountId, source: 'demo', createdBy: accountId, isDemo: true,
    });
    await insertEvent({ kind: 'created', commitmentId: id, epicKey: meta.key, actor: accountId, message: `Demo promise to ${p.customer}` });
    made++;
  }
  return { done: true, nextStep: 7, log: made ? `Logged ${made} demo promises.` : 'All 7 demo promises already exist.' };
}

async function stepScore(accountId: string): Promise<string> {
  const { epics = {}, people = [] } = await getState();
  await Promise.all(SEED_EPICS.map((e) => scoreEpic(epics[e.id]!.key, 'asUser', accountId)));
  const rows = await q<{ name: string; epic_key: string; verdict: string | null }>(
    'SELECT cu.name, c.epic_key, c.verdict FROM commitments c JOIN customers cu ON cu.id = c.customer_id WHERE c.is_demo = 1',
  );
  const misses: string[] = [];
  let ok = 0;
  for (const p of SEED_PROMISES) {
    const r = rows.find((x) => x.name === p.customer && x.epic_key === epics[p.epic]!.key);
    if (r?.verdict === p.target) ok++;
    else misses.push(`${p.customer} / ${p.epic}: wanted ${p.target}, got ${r?.verdict ?? 'nothing'} (${people.length} assignable people)`);
  }
  const report = { at: new Date().toISOString(), ok, total: SEED_PROMISES.length, misses };
  await kvs.set('seed:last', report);
  if (misses.length) console.warn('seed misses', misses);
  return `Scenario check: ${ok}/${SEED_PROMISES.length} promises in their intended state.${misses.length ? ' ' + misses.join('; ') : ''}`;
}

async function stepGraph(): Promise<string> {
  if (!(await kvs.getSecret('connector:connectionId'))) return 'Connector not connected: graph sync skipped.';
  const ids = await q<{ id: string }>('SELECT id FROM commitments WHERE is_demo = 1');
  await workQueue.push(ids.map((r) => ({ body: { type: 'graph-sync', commitmentId: r.id } })));
  return `Queued graph sync for ${ids.length} promises.`;
}

/** SPEC 7.1 seedStep(n): runs step n (1-based) and says which step comes next. */
export async function seedStep(n: number, accountId: string): Promise<StepResult> {
  const next = n < SEED_STEPS.length ? n + 1 : null;
  const done = (log: string): StepResult => ({ done: true, nextStep: next, log });
  switch (n) {
    case 1: return done(await stepProject(accountId));
    case 2: return done(await stepPeople(accountId));
    case 3: return done(await stepCustomers());
    case 4: return done(await stepIssues());
    case 5: return done(await stepWorkflow());
    case 6: return stepPromises(accountId);
    case 7: return done(await stepScore(accountId));
    case 8: return done(await stepGraph());
    default: throw new Error(`No seed step ${n}.`);
  }
}

/** Deletes demo rows from the app database only. Jira issues in PKDEMO stay. */
export async function removeDemoPromises(): Promise<{ removed: number; message: string }> {
  const [{ n }] = await q<{ n: number }>('SELECT COUNT(*) AS n FROM commitments WHERE is_demo = 1');
  await exec('DELETE FROM commitment_events WHERE commitment_id IN (SELECT id FROM commitments WHERE is_demo = 1)');
  await exec('DELETE FROM commitments WHERE is_demo = 1');
  await exec('DELETE FROM customers WHERE is_demo = 1 AND id NOT IN (SELECT customer_id FROM commitments)');
  return { removed: Number(n), message: `Removed ${n} demo promises. Jira issues in ${DEMO_PROJECT} were left as they are.` };
}
