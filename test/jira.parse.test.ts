import { describe, expect, it } from 'vitest';
import { epicFromJira, openBlockersOf } from '../src/jira/parse';

const st = (key: 'new' | 'indeterminate' | 'done') => ({ statusCategory: { key } });
const link = (side: 'inwardIssue' | 'outwardIssue', key: string, cat: 'new' | 'done' = 'new') =>
  ({ type: { name: 'Blocks' }, [side]: { key, fields: { status: st(cat) } } });
const child = (key: string, cat: 'new' | 'indeterminate' | 'done', extra: Record<string, unknown> = {}) =>
  ({ key, fields: { status: st(cat), assignee: null, issuelinks: [], ...extra } });
const fields = { flagged: 'customfield_flag', points: ['customfield_sp'] };

describe('Jira parsing', () => {
  // Shape copied from the demo-site read-back (NOTES, spike 7).
  it('an inwardIssue on a Blocks link is a blocker; an outwardIssue is not', () => {
    expect(openBlockersOf({ fields: { issuelinks: [link('inwardIssue', 'B-1')] } })).toEqual(['B-1']);
    expect(openBlockersOf({ fields: { issuelinks: [link('outwardIssue', 'B-1')] } })).toEqual([]);
  });
  it('a done blocker does not count', () => {
    expect(openBlockersOf({ fields: { issuelinks: [link('inwardIssue', 'B-1', 'done')] } })).toEqual([]);
  });
  it('counts distinct blockers across open children and the epic, plus flagged children; ignores done children', () => {
    const epic = { key: 'E-1', id: '1', fields: { summary: 'SSO', status: st('new'), issuetype: { hierarchyLevel: 1 }, project: { id: '9', key: 'E' },
      issuelinks: [link('inwardIssue', 'B-2')] } };
    const kids = [
      child('C-1', 'new', { issuelinks: [link('inwardIssue', 'B-1'), link('inwardIssue', 'B-2')] }),
      child('C-2', 'indeterminate', { issuelinks: [link('inwardIssue', 'B-1')] }),
      child('C-3', 'done', { issuelinks: [link('inwardIssue', 'B-9')] }),
      child('C-4', 'new', { customfield_flag: [{ value: 'Impediment' }] }),
    ];
    const { facts, meta } = epicFromJira(epic, kids, fields);
    expect(facts.openBlockerKeys).toEqual(['B-1', 'B-2', 'C-4']);
    expect(facts.children.map((c) => c.status)).toEqual(['todo', 'inprogress', 'done', 'todo']);
    expect(meta.isEpic).toBe(true);
  });
  it('reads points from the first points field that has a number, and trims dates', () => {
    const { facts } = epicFromJira(
      { key: 'E', id: '1', fields: { status: st('done'), resolutiondate: '2027-01-05T10:00:00.000+0000' } },
      [child('C-1', 'done', { customfield_sp: 3, duedate: '2027-02-01', resolutiondate: '2027-01-04T09:00:00.000+0000' })],
      fields,
    );
    expect(facts.children[0]).toMatchObject({ points: 3, due: '2027-02-01', resolved: '2027-01-04' });
    expect([facts.done, facts.resolved]).toEqual([true, '2027-01-05']);
  });
});
