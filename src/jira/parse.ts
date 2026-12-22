// Pure mapping from Jira REST JSON to engine facts (no Forge imports, so it is unit-tested).
import type { ChildFacts, ChildStatus, EpicFacts } from '../engine/types';

export interface FieldIds { flagged: string | null; points: string[] }

const category = (issue: any): ChildStatus => {
  const k = issue?.fields?.status?.statusCategory?.key;
  return k === 'done' ? 'done' : k === 'indeterminate' ? 'inprogress' : 'todo';
};
const day = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 10) : null);

/**
 * Open blockers of one issue. Verified on the demo site (NOTES, spike 7): in GET `fields.issuelinks`,
 * an entry with `inwardIssue` on a "Blocks" link means "this issue is blocked by inwardIssue".
 */
export function openBlockersOf(issue: any): string[] {
  return (issue?.fields?.issuelinks ?? [])
    .filter((l: any) => l?.type?.name === 'Blocks' && l.inwardIssue && category(l.inwardIssue) !== 'done')
    .map((l: any) => l.inwardIssue.key as string);
}

export interface EpicMeta {
  key: string;
  id: string;
  summary: string;
  projectId: string;
  projectKey: string;
  assigneeAccountId: string | null;
  isEpic: boolean;
}

export function epicFromJira(epic: any, children: any[], fields: FieldIds): { facts: EpicFacts; meta: EpicMeta } {
  const kids: ChildFacts[] = children.map((c) => {
    const points = fields.points.map((f) => c.fields?.[f]).find((v) => typeof v === 'number') ?? null;
    return {
      key: c.key,
      status: category(c),
      assignee: c.fields?.assignee?.accountId ?? null,
      points,
      due: day(c.fields?.duedate),
      resolved: day(c.fields?.resolutiondate),
    };
  });

  const blockers = new Set<string>(openBlockersOf(epic));
  for (const c of children) {
    if (category(c) === 'done') continue;
    openBlockersOf(c).forEach((k) => blockers.add(k));
    const flag = fields.flagged ? c.fields?.[fields.flagged] : null;
    if (Array.isArray(flag) ? flag.length > 0 : !!flag) blockers.add(c.key); // a flagged child counts as one blocker
  }

  return {
    facts: {
      key: epic.key,
      summary: epic.fields?.summary ?? '',
      done: category(epic) === 'done',
      due: day(epic.fields?.duedate),
      resolved: day(epic.fields?.resolutiondate),
      children: kids,
      openBlockerKeys: [...blockers].sort(),
    },
    meta: {
      key: epic.key,
      id: String(epic.id),
      summary: epic.fields?.summary ?? '',
      projectId: String(epic.fields?.project?.id ?? ''),
      projectKey: epic.fields?.project?.key ?? '',
      assigneeAccountId: epic.fields?.assignee?.accountId ?? null,
      isEpic: epic.fields?.issuetype?.hierarchyLevel === 1,
    },
  };
}

/** "SSO" matches "Single sign-on (SAML/OIDC)": initials of the words before any bracket (2+ letters). Pure. */
export function acronymMatch(summary: string, text: string): boolean {
  const t = text.trim().toUpperCase();
  if (t.length < 2 || !/^[A-Z0-9]+$/.test(t)) return false;
  const words = summary.split('(')[0].split(/[\s\-_/]+/).filter(Boolean);
  const initials = words.map((w) => w[0]).join('').toUpperCase();
  return initials.startsWith(t) || words.some((w) => w.toUpperCase() === t);
}
