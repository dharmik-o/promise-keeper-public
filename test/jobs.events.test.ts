import { describe, expect, it, vi } from 'vitest';
import { issuesFromEvent } from '../src/jobs/events';

// The module also imports Forge clients; only the pure filter is under test.
vi.mock('../src/db/commitments', () => ({}));
vi.mock('../src/db/migrations', () => ({}));
vi.mock('../src/jira/epics', () => ({}));
vi.mock('../src/services/score', () => ({}));

describe('Jira event filter (SPEC 6.7)', () => {
  it('ignores events the app caused', () => {
    expect(issuesFromEvent({ selfGenerated: true, eventType: 'avi:jira:created:issuelink', sourceIssueId: 1 })).toEqual([]);
  });
  it('takes both ends of a link, nested or top-level', () => {
    expect(issuesFromEvent({ eventType: 'avi:jira:created:issuelink', issueLink: { sourceIssueId: 1, destinationIssueId: 2 } })).toEqual(['1', '2']);
    expect(issuesFromEvent({ eventType: 'avi:jira:deleted:issuelink', sourceIssueId: 3, destinationIssueId: 4 })).toEqual(['3', '4']);
  });
  it('acts on watched field changes only', () => {
    const upd = (field: string) => ({ eventType: 'avi:jira:updated:issue', issue: { id: '7', fields: { issuetype: { hierarchyLevel: 0 } } },
      changelog: { items: [{ field }] } });
    expect(issuesFromEvent(upd('status'))).toEqual(['7']);
    expect(issuesFromEvent(upd('Flagged'))).toEqual(['7']);
    expect(issuesFromEvent(upd('description'))).toEqual([]);
  });
  it('any update on an epic counts', () => {
    expect(issuesFromEvent({ eventType: 'avi:jira:updated:issue', issue: { id: '9', fields: { issuetype: { hierarchyLevel: 1 } } },
      changelog: { items: [{ field: 'summary' }] } })).toEqual(['9']);
  });
});
