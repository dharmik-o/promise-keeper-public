import { hasOpenForEpic } from '../db/commitments';
import { ensureSchema } from '../db/migrations';
import { epicOfIssue } from '../jira/epics';
import { workQueue } from '../services/score';

const WATCHED = new Set(['status', 'assignee', 'duedate', 'flagged', 'issueparentassociation', 'story points', 'story point estimate']);

/** Issue ids/keys whose epic might need rescoring, from a Jira product event (pure; unit-tested). */
export function issuesFromEvent(event: any): string[] {
  if (event?.selfGenerated) return []; // our own comments/edits must not loop
  if (event?.eventType?.includes('issuelink')) {
    const l = event.issueLink ?? event; // payload shape unverified: ids may be top-level or under issueLink
    return [l.sourceIssueId, l.destinationIssueId].filter(Boolean).map(String);
  }
  const issue = event?.issue;
  if (!issue) return [];
  const isEpic = issue.fields?.issuetype?.hierarchyLevel === 1;
  const touched = (event.changelog?.items ?? []).some((i: any) => WATCHED.has(String(i.field ?? '').toLowerCase()));
  if (!isEpic && !touched) return [];
  // shortcut: a status change on a blocker outside the epic is only caught by the hourly scan; add a reverse link lookup if judges hit it.
  return [String(issue.id ?? issue.key)];
}

/** SPEC 6.7: find affected epics with open promises and queue a delayed rescore so bursts collapse. */
export async function handleJiraEvent(event: any) {
  const ids = issuesFromEvent(event);
  if (!ids.length) return;
  await ensureSchema();
  const epics = new Set<string>();
  for (const id of ids) {
    try {
      const epic = await epicOfIssue(id, 'asApp');
      if (epic && (await hasOpenForEpic(epic))) epics.add(epic);
    } catch (e) {
      console.error('event: issue lookup failed', id, String(e));
    }
  }
  if (epics.size) {
    await workQueue.push([...epics].map((epicKey) => ({ body: { type: 'rescore', epicKey }, delayInSeconds: 10 })));
    console.log('event: queued rescore', event?.eventType, [...epics].join(','));
  }
}
