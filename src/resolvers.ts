import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { route } from '@forge/api';
import { listCustomers } from './db/customers';
import { q } from './db/db';
import { ensureSchema } from './db/migrations';
import { isJiraAdmin, jira, JiraError } from './jira/client';
import { runPrivacyReport } from './jobs/privacy';
import { searchEpics } from './jira/epics';
import { listOrgs } from './jira/jsm';
import { scanCallNotes } from './services/callNotes';
import { checkPromise, InputError } from './services/checkService';
import { createCommitment, editCommitment, signOff, withdrawCommitment } from './services/commitmentService';
import { workQueue } from './services/score';
import { demoProjectExists, removeDemoPromises, seedStep, SEED_STEPS } from './services/seed';
import { activityFeed, commitmentDetail, epicPanel, healthChecks, issueStakes, register, whatIf } from './services/views';
import { getSettings, saveSettings } from './settings';
import { refreshEvidence } from './twg/evidence';

const resolver = new Resolver();

class Forbidden extends Error {}
type Ctx = { accountId: string | null; cloudId: string };

/** Every resolver returns data, or {error: {code, message, hint}} (SPEC 9.4). */
function define(name: string, fn: (payload: any, ctx: Ctx) => Promise<unknown>) {
  resolver.define(name, async ({ payload, context }) => {
    try {
      return await fn(payload ?? {}, { accountId: context.accountId ?? null, cloudId: (context as any).cloudId });
    } catch (e: any) {
      console.error(`resolver ${name} failed`, String(e));
      if (e instanceof InputError) return { error: { code: 'INPUT', message: e.message, hint: 'Check the form and try again.' } };
      if (e instanceof Forbidden) return { error: { code: 'FORBIDDEN', message: 'Only Jira admins can do this.', hint: 'Ask a Jira admin.' } };
      if (e instanceof JiraError && e.status === 404) {
        return { error: { code: 'NOT_FOUND', message: 'That Jira issue was not found or you cannot see it.', hint: 'Check the epic key and your access.' } };
      }
      if (/schema|table|migration|doesn't exist/i.test(String(e))) {
        return { error: { code: 'SQL_NOT_READY', message: 'Setting up storage… this takes under a minute on first use.', hint: 'Retrying automatically.' } };
      }
      return { error: { code: 'INTERNAL', message: 'Something went wrong.', hint: String(e?.message ?? e).slice(0, 200) } };
    }
  });
}

const requireAdmin = async () => { if (!(await isJiraAdmin())) throw new Forbidden(); };

// Register and promises
define('getRegister', () => register());
define('getCommitment', (p) => commitmentDetail(String(p.id)));
define('saveCommitment', (p, c) => p.id
  ? editCommitment(String(p.id), p, { actor: c.accountId, mode: 'asUser' })
  : createCommitment(p, { actor: c.accountId, source: 'ui', mode: 'asUser' }));
define('withdrawCommitment', (p, c) => withdrawCommitment(String(p.id), { actor: c.accountId }));
define('signOffCommitment', (p, c) => signOff(String(p.id), String(p.status), p.note, { actor: c.accountId }));
define('listCustomers', async () => {
  await ensureSchema();
  const [rows, orgs] = await Promise.all([listCustomers(), listOrgs('asUser')]);
  const names = new Set(rows.map((r) => r.name.toLowerCase()));
  return [...rows.map((r) => r.name), ...(orgs ?? []).map((o) => o.name).filter((n) => !names.has(n.toLowerCase()))].sort((a, b) => a.localeCompare(b));
});
define('searchEpics', (p) => searchEpics(String(p.text ?? ''), 'asUser', 20));
define('searchUsers', async (p) => {
  const r: any[] = await jira('asUser', route`/rest/api/3/user/search?query=${String(p.text ?? '')}&maxResults=20`);
  return r.filter((u) => u.accountType === 'atlassian' && u.active !== false).map((u) => ({ accountId: u.accountId, name: u.displayName, avatar: u.avatarUrls?.['24x24'] ?? null }));
});

// Check, panel, what-if
define('checkPromise', (p, c) => checkPromise({
  customer: p.customer, epicKey: p.epicKey, date: p.date, value: p.value ?? null, source: 'ui', actor: c.accountId, mode: 'asUser',
}));
define('scanCallNotes', (p, c) => scanCallNotes({ customer: p.customer, text: p.text, actor: c.accountId, mode: 'asUser' }));
define('getEpicPanel', (p, c) => epicPanel(String(p.epicKey), c.cloudId, c.accountId, !!p.forceEvidence));
define('getIssueStakes', (p) => issueStakes(String(p.issueKey ?? '')));
define('refreshEvidence', (p, c) => refreshEvidence(String(p.epicKey), c.cloudId, c.accountId));
define('whatIf', (p) => whatIf(String(p.epicKey), {
  addPeople: Number(p.addPeople) || 0, dropTodo: Number(p.dropTodo) || 0, resolveBlockers: Array.isArray(p.resolveBlockers) ? p.resolveBlockers.map(String) : [],
}, p.date || undefined));
define('getActivity', () => activityFeed());

// Admin
define('getAdminStatus', async () => {
  await ensureSchema();
  const [isAdmin, lastScan, lastSeed, settings] = await Promise.all([isJiraAdmin(), kvs.get('scan:last'), kvs.get('seed:last'), getSettings()]);
  if (!isAdmin) return { isAdmin };
  const [demoProject, [{ n }]] = await Promise.all([demoProjectExists(), q<{ n: number }>('SELECT COUNT(*) AS n FROM commitments WHERE is_demo = 1')]);
  return { isAdmin, lastScan: lastScan ?? null, settings, seed: { steps: SEED_STEPS, demoProject, demoPromises: Number(n), last: lastSeed ?? null } };
});
define('runHealthChecks', async (_p, c) => { await requireAdmin(); return healthChecks(c.cloudId); });
define('runScanNow', async () => {
  await requireAdmin();
  await workQueue.push([{ body: { type: 'scan-all' } }]);
  return { queued: true };
});
define('runPrivacyReportNow', async () => { await requireAdmin(); return runPrivacyReport(); });
define('seedStep', async (p, c) => { await requireAdmin(); await ensureSchema(); return seedStep(Number(p.n), c.accountId!); });
define('removeDemoPromises', async () => { await requireAdmin(); await ensureSchema(); return removeDemoPromises(); });
define('getSettings', () => getSettings());
define('saveSettings', async (p) => { await requireAdmin(); return saveSettings(p); });

export const resolverHandler = resolver.getDefinitions();
