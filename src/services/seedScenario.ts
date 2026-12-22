// SPEC 9.1 demo scenario as data + the promise date rules. Pure: no I/O, so the engine can check it offline.
import type { Assessment } from '../engine/check';
import type { ChildStatus, EpicFacts, ISODate, PromiseVerdict } from '../engine/types';
import { addWorkdays, maxDate } from '../engine/workdays';

export type EpicId = 'E1' | 'E2' | 'E3' | 'E4' | 'E5';

export interface SeedChild { summary: string; status: ChildStatus; assignee: number | null } // index into people, mod count
export interface SeedEpic { id: EpicId; summary: string; done: boolean; children: SeedChild[] }
export interface SeedBlocker { summary: string; status: ChildStatus; blocks: string[] } // child summaries

/** done → person 0; open children round-robin over people; the first `unassigned` to-do children get nobody. */
function kids(done: string[], inprogress: string[], todo: string[], unassigned = 0): SeedChild[] {
  let p = 0;
  return [
    ...done.map((summary) => ({ summary, status: 'done' as const, assignee: 0 })),
    ...inprogress.map((summary) => ({ summary, status: 'inprogress' as const, assignee: p++ })),
    ...todo.map((summary, i) => ({ summary, status: 'todo' as const, assignee: i < unassigned ? null : p++ })),
  ];
}

export const SEED_EPICS: SeedEpic[] = [
  { id: 'E1', summary: 'Single sign-on (SAML/OIDC)', done: false, children: kids(
    ['SAML metadata upload', 'OIDC discovery endpoint', 'IdP-initiated login'],
    ['SP-initiated login', 'Just-in-time user provisioning'],
    ['Group to role mapping', 'SSO enforcement toggle', 'Login audit events', 'Session timeout policy',
      'Okta app catalog listing', 'Azure AD app gallery listing', 'SSO admin docs'], 2) },
  { id: 'E2', summary: 'Audit log export', done: false, children: kids(
    ['Export job scheduler', 'CSV export format', 'JSON export format', 'S3 export destination', 'Export retention filter', 'Export API endpoint'],
    ['SIEM webhook destination', 'Export admin screen'], []) },
  { id: 'E3', summary: 'EU data residency', done: false, children: kids(
    ['Region selector in admin'], [],
    ['EU storage cluster', 'Data migration tool', 'Residency for attachments', 'Residency for search index', 'Backup region pinning',
      'Residency audit report', 'Customer data map', 'DPA template update', 'Region failover runbook'], 5) },
  { id: 'E4', summary: 'Bulk user import', done: true, children: kids(
    ['CSV import parser', 'Import field mapping', 'Import dry-run preview', 'Import error report', 'Import progress screen'], [], []) },
  { id: 'E5', summary: 'Custom roles', done: false, children: kids(
    ['Role model', 'Permission matrix'], ['Role editor screen'], ['Role assignment API', 'Custom roles docs']) },
];

// Two distinct open blockers on E1 (3 links) and one on E5.
export const SEED_BLOCKERS: SeedBlocker[] = [
  { summary: 'Vendor security review', status: 'inprogress', blocks: ['Login audit events', 'Session timeout policy'] },
  { summary: 'IdP test tenant', status: 'todo', blocks: ['Okta app catalog listing'] },
  { summary: 'Role model security sign-off', status: 'todo', blocks: ['Role assignment API'] },
];

export const SEED_CUSTOMERS = [
  { name: 'Acme Corp', segment: 'Enterprise' },
  { name: 'Globex', segment: 'Mid-market' },
  { name: 'Initech', segment: 'SMB' },
  { name: 'Umbrella Health', segment: 'Enterprise' },
];

type Base = 'finish' | 'safe' | 'today';
export interface SeedPromise {
  customer: string; epic: EpicId; title: string; value: number; dealType: 'new' | 'renewal' | 'expansion';
  base: Base; wd: number; target: PromiseVerdict;
}
export const SEED_PROMISES: SeedPromise[] = [
  { customer: 'Acme Corp', epic: 'E1', title: 'SSO for all workspaces', value: 120_000, dealType: 'renewal', base: 'finish', wd: 2, target: 'DRIFTING' },
  { customer: 'Umbrella Health', epic: 'E1', title: 'SAML SSO before go-live', value: 210_000, dealType: 'renewal', base: 'finish', wd: -6, target: 'WILL_MISS' },
  { customer: 'Initech', epic: 'E2', title: 'Audit log export to S3', value: 45_000, dealType: 'expansion', base: 'safe', wd: 10, target: 'ON_PACE' },
  { customer: 'Globex', epic: 'E2', title: 'Audit log export to SIEM', value: 30_000, dealType: 'new', base: 'safe', wd: 15, target: 'ON_PACE' },
  { customer: 'Umbrella Health', epic: 'E3', title: 'EU data residency', value: 80_000, dealType: 'expansion', base: 'finish', wd: -1, target: 'WILL_MISS' },
  { customer: 'Acme Corp', epic: 'E4', title: 'Bulk user import', value: 25_000, dealType: 'new', base: 'today', wd: 10, target: 'DELIVERED' },
  { customer: 'Initech', epic: 'E5', title: 'Custom roles for admins', value: 40_000, dealType: 'renewal', base: 'finish', wd: 3, target: 'DRIFTING' },
];

/** E3's epic due date = its promise + 10 working days (SPEC 9.1 row 5). */
export const E3_DUE_AFTER_PROMISE_WD = 10;

/** Promised date for one scenario row, clamped to at least today + 1 working day. */
export function promiseDate(p: SeedPromise, a: Assessment, today: ISODate): ISODate {
  const base = p.base === 'finish' ? a.forecast.projectedFinish : p.base === 'safe' ? a.safeDate : today;
  return maxDate(addWorkdays(base, p.wd), addWorkdays(today, 1));
}

/** What Jira should report for an epic once seeded: used to wait out search-index lag. */
export const expectedCounts = (e: SeedEpic) => ({
  total: e.children.length,
  done: e.children.filter((c) => c.status === 'done').length,
  inprogress: e.children.filter((c) => c.status === 'inprogress').length,
});

/** The scenario as engine input (offline twin of what the seeder creates in Jira). */
export function scenarioFacts(e: SeedEpic, people: number, today: ISODate): EpicFacts {
  const blockers = SEED_BLOCKERS.filter((b) => b.status !== 'done' && b.blocks.some((s) => e.children.some((c) => c.summary === s)));
  return {
    key: e.id, summary: e.summary, done: e.done, due: null, resolved: e.done ? today : null,
    children: e.children.map((c, i) => ({
      key: `${e.id}-${i + 1}`, status: c.status, assignee: c.assignee === null ? null : `u${c.assignee % people}`,
      points: null, due: null, resolved: c.status === 'done' ? today : null,
    })),
    openBlockerKeys: blockers.map((b) => b.summary),
  };
}
