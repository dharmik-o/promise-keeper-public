// Read models for the screens: Register (with the "fix first" list), epic panel, drawer, activity, health.
import { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { getCommitment, listAll, listOpenByEpic, registerTiles } from '../db/commitments';
import { q, todayIso } from '../db/db';
import { activity, eventsFor, finishTrend, getEvidence, latestBlockers } from '../db/history';
import { ensureSchema } from '../db/migrations';
import { evidenceChips } from '../engine/chips';
import { simulate, type Levers } from '../engine/whatIf';
import { listOrgs } from '../jira/jsm';
import { jira } from '../jira/client';
import { epicOfIssue, loadEpicFacts } from '../jira/epics';
import { connectionId } from '../graph/sync';
import { getSettings } from '../settings';
import { isStale, refreshEvidence } from '../twg/evidence';
import { twgHealth, type Health } from '../twg/health';
import { explainPromise, userNames } from './explain';
import { scoreEpic } from './score';

const RISKY = new Set(['DRIFTING', 'WILL_MISS', 'NO_PLAN', 'MISSED']);

/** Power-up: which open blockers hold up the most promised revenue, across all epics. */
async function fixFirst() {
  const [blockers, open] = await Promise.all([latestBlockers(), q<any>(
    `SELECT c.epic_key, c.value_usd, c.verdict, cu.name FROM commitments c JOIN customers cu ON cu.id = c.customer_id WHERE c.status = 'open'`)]);
  const byKey = new Map<string, { key: string; epics: Set<string>; value: number; customers: Set<string>; riskyCustomers: Set<string>; atRisk: number }>();
  for (const b of blockers) {
    for (const key of (b.blocker_keys ?? '').split(',').filter(Boolean)) {
      const row = byKey.get(key) ?? { key, epics: new Set(), value: 0, customers: new Set(), riskyCustomers: new Set(), atRisk: 0 };
      if (!row.epics.has(b.epic_key)) {
        row.epics.add(b.epic_key);
        for (const c of open.filter((x) => x.epic_key === b.epic_key)) {
          row.value += Number(c.value_usd);
          row.customers.add(c.name);
          if (RISKY.has(c.verdict)) { row.atRisk += Number(c.value_usd); row.riskyCustomers.add(c.name); }
        }
      }
      byKey.set(key, row);
    }
  }
  const top = [...byKey.values()].sort((a, b) => b.atRisk - a.atRisk || b.value - a.value).slice(0, 5);
  let summaries: Record<string, { summary: string; status: string }> = {};
  if (top.length) {
    try {
      const r: any = await jira('asUser', route`/rest/api/3/issue/bulkfetch`, { method: 'POST', body: { issueIdsOrKeys: top.map((t) => t.key), fields: ['summary', 'status'] } });
      summaries = Object.fromEntries((r.issues ?? []).map((i: any) => [i.key, { summary: i.fields.summary, status: i.fields.status?.name }]));
    } catch (e) { console.warn('fixFirst bulkfetch failed', String(e)); }
  }
  return top.map((t) => ({ key: t.key, ...summaries[t.key], epics: [...t.epics], customers: [...(t.atRisk ? t.riskyCustomers : t.customers)], valueUsd: t.value, atRiskUsd: t.atRisk }));
}

export async function register() {
  await ensureSchema();
  const [rows, tiles, fix] = await Promise.all([listAll(), registerTiles(), fixFirst()]);
  const users = await userNames(rows.flatMap((r) => [r.owner_account_id, r.eng_by]));
  return { rows, tiles, users, fixFirst: fix, today: todayIso() };
}

export async function commitmentDetail(id: string) {
  const c = await getCommitment(id);
  if (!c) return null;
  const [explain, history] = await Promise.all([explainPromise(c, 'asUser'), eventsFor(id)]);
  const users = await userNames([c.owner_account_id, c.eng_by, ...history.map((h: any) => h.actor)]);
  return { commitment: c, explain, history, users };
}

/** SPEC 4.2 panel: refresh TWG evidence if older than 15 min, score as the user, then everything the panel draws. */
export async function epicPanel(epicKey: string, cloudId: string, actor: string | null, forceEvidence = false) {
  await ensureSchema();
  let evidenceErrors: string[] = [];
  const cached = await getEvidence(epicKey);
  if (forceEvidence || isStale(cached)) {
    try { evidenceErrors = (await refreshEvidence(epicKey, cloudId, actor)).errors; } catch (e) { evidenceErrors = [String(e)]; }
  }
  const r = await scoreEpic(epicKey, 'asUser', actor);
  const all = (await q<any>(`SELECT c.id FROM commitments c WHERE c.epic_key = ? AND c.status <> 'withdrawn'`, epicKey)).map((x) => x.id);
  const promises = (await Promise.all(all.map((id: string) => getCommitment(id)))).filter(Boolean).sort((a, b) => a!.promised_date.localeCompare(b!.promised_date));
  const explains = await Promise.all(promises.map((c) => explainPromise(c!, 'asUser', { facts: r.facts, evidence: r.evidence })));
  const open = promises.filter((c) => c!.status === 'open');
  const ev = r.evidence;
  const users = await userNames([...promises.flatMap((c) => [c!.owner_account_id, c!.eng_by]), r.epic.assigneeAccountId, ...(ev?.teamMembers ?? [])]);
  return {
    epic: r.epic, facts: { done: r.facts.done, due: r.facts.due, children: r.facts.children.length },
    forecast: r.assessment.forecast, safeDate: r.assessment.safeDate,
    header: { customers: new Set(open.map((c) => c!.customer_id)).size, valueUsd: open.reduce((s, c) => s + c!.value_usd, 0), earliest: open[0]?.promised_date ?? null },
    promises: promises.map((c, i) => ({ ...c!, explain: explains[i] })),
    chips: evidenceChips(r.assessment.forecast, r.facts, ev, { P: open[0]?.promised_date }),
    whoToAsk: ev?.teamName ? { team: ev.teamName, people: (ev.teamMembers ?? []).map((id) => users[id]?.name ?? id) }
      : { team: null, people: r.epic.assigneeAccountId ? [users[r.epic.assigneeAccountId]?.name ?? 'Epic assignee'] : [] },
    trend: await finishTrend(epicKey),
    users, evidenceAsOf: ev?.fetchedAt ?? null, evidenceErrors, today: todayIso(),
  };
}

/** Stakes on a normal issue: promises riding on its parent epic, and promised revenue it blocks (blockers from the latest scores). */
export async function issueStakes(issueKey: string) {
  await ensureSchema();
  const key = issueKey.trim().toUpperCase();
  const [epicKey, blockers, fix] = await Promise.all([epicOfIssue(key, 'asUser'), latestBlockers(), fixFirst()]);
  const blocked = blockers.filter((b) => (b.blocker_keys ?? '').split(',').includes(key)).map((b) => b.epic_key);
  const epics = [...new Set([epicKey, ...blocked].filter(Boolean))] as string[];
  const lists: Record<string, any[]> = Object.fromEntries(await Promise.all(epics.map(async (k) => [k, (await listOpenByEpic(k)).map((c) => ({
    id: c.id, customer: c.customer_name, title: c.title, date: c.promised_date, valueUsd: c.value_usd, verdict: c.verdict,
  }))])));
  const rank = fix.findIndex((f) => f.key === key);
  return {
    issueKey: key,
    parent: epicKey && epicKey !== key ? { epicKey, promises: lists[epicKey] } : null,
    blocks: blocked.map((k) => ({ epicKey: k, promises: lists[k] })).filter((b) => b.promises.length),
    fixFirstRank: rank >= 0 ? rank + 1 : null,
  };
}

/** Power-up: the what-if levers on an epic, as the user (no writes). */
export async function whatIf(epicKey: string, levers: Levers, date?: string) {
  const [settings, { facts }, ev] = await Promise.all([getSettings(), loadEpicFacts(epicKey, 'asUser'), getEvidence(epicKey)]);
  const today = todayIso();
  const base = simulate(facts, ev, settings, today, {}, date);
  const sim = simulate(facts, ev, settings, today, levers, date);
  return {
    base: { projectedFinish: base.assessment.forecast.projectedFinish, safeDate: base.assessment.safeDate, verdict: base.verdict, people: base.assessment.forecast.people },
    sim: { projectedFinish: sim.assessment.forecast.projectedFinish, safeDate: sim.assessment.safeDate, verdict: sim.verdict, people: sim.assessment.forecast.people },
    blockers: facts.openBlockerKeys, todo: facts.children.filter((c) => c.status === 'todo').length,
  };
}

export async function activityFeed() {
  await ensureSchema();
  const rows = await activity(200);
  return { rows, users: await userNames(rows.map((r: any) => r.actor)) };
}

export async function healthChecks(cloudId: string): Promise<Health[]> {
  const out: Health[] = [];
  try { await ensureSchema(); await q('SELECT 1 AS ok'); out.push({ name: 'App database (SQL)', status: 'OK', detail: 'Tables ready.' }); }
  catch (e) { out.push({ name: 'App database (SQL)', status: 'Error', detail: `${String(e).slice(0, 150)} Retry in a minute.` }); }
  try {
    const p: any = await jira('asUser', route`/rest/api/3/mypermissions?permissions=BROWSE_PROJECTS,CREATE_ISSUES,ADD_COMMENTS`);
    const ok = (k: string) => p.permissions?.[k]?.havePermission;
    out.push({ name: 'Jira REST read and write', status: ok('BROWSE_PROJECTS') && ok('ADD_COMMENTS') ? 'OK' : 'Warning',
      detail: ok('BROWSE_PROJECTS') && ok('ADD_COMMENTS') ? 'Can read issues and post comments.' : 'Missing browse or comment permission in some projects.' });
  } catch (e) { out.push({ name: 'Jira REST read and write', status: 'Error', detail: String(e).slice(0, 150) }); }
  const orgs = await listOrgs('asUser');
  out.push(orgs ? { name: 'Jira Service Management', status: 'OK', detail: `${orgs.length} organisations available as customers.` }
    : { name: 'Jira Service Management', status: 'Warning', detail: 'Not found: manual customers only.' });
  // Test on the epic with the most revenue at stake: the one most likely to have a goal and team linked.
  const [sample] = await q<any>(`SELECT epic_key FROM commitments WHERE status = 'open' GROUP BY epic_key ORDER BY MAX(is_demo) DESC, SUM(value_usd) DESC LIMIT 1`);
  let ids: { issueId: string; projectId: string } | null = null;
  if (sample) {
    try { const i: any = await jira('asUser', route`/rest/api/3/issue/${sample.epic_key}?fields=project`); ids = { issueId: i.id, projectId: i.fields.project.id }; } catch { /* stays null */ }
  }
  out.push(...await twgHealth(cloudId, ids, sample ? await getEvidence(sample.epic_key) : null));
  const conn = await connectionId();
  const last: any = await kvs.get('graph:last');
  out.push(conn
    ? { name: 'Teamwork Graph connector', status: last?.ok === false ? 'Warning' : 'OK',
      detail: last ? `Connected. Last sync ${last.ok ? `OK (${last.objects} objects)` : `failed: ${last.error}`} at ${last.at}.` : 'Connected. Nothing synced yet: run a scan.' }
    : { name: 'Teamwork Graph connector', status: 'Warning', detail: 'Not connected (Admin → Apps → Connected apps → Promise Keeper → Connections → Connect). The app works without it.' });
  return out;
}
