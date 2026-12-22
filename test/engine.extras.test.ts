import { describe, expect, it } from 'vitest';
import { assessEpic } from '../src/engine/check';
import { evidenceChips } from '../src/engine/chips';
import { runwayEnd, runwayScale } from '../src/engine/runway';
import { DEFAULT_SETTINGS } from '../src/engine/types';
import { applyLevers, fixesFor, simulate } from '../src/engine/whatIf';
import { addWorkdays } from '../src/engine/workdays';
import { makeEpic, ssoEpic, TODAY } from './fixtures/epics';

describe('runway scale (SPEC 10)', () => {
  it('maps dates to x monotonically and clamps', () => {
    const x = runwayScale(TODAY, '2027-02-04', 400);
    const xs = ['2026-12-01', TODAY, '2027-01-10', '2027-01-20', '2027-02-04', '2027-03-01'].map(x);
    expect(xs[0]).toBe(12);
    expect(xs[1]).toBe(12);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThanOrEqual(xs[i - 1]);
    expect(xs[4]).toBe(388);
    expect(xs[5]).toBe(388);
  });
  it('ends 5 working days after the latest of safe date and promises', () => {
    expect(runwayEnd('2027-01-29', ['2027-01-20', '2027-02-05'])).toBe(addWorkdays('2027-02-05', 5));
  });
});

describe('evidence chips (SPEC 6.4)', () => {
  const e = ssoEpic(2);
  const a = assessEpic(e, null, DEFAULT_SETTINGS, TODAY);
  it('shows Jira facts and neutral TWG chips when nothing is linked', () => {
    const labels = evidenceChips(a.forecast, e, null, { P: addWorkdays(TODAY, 14) }).map((c) => c.label);
    expect(labels).toContain('9 of 12 issues open');
    expect(labels).toContain('2 open blockers: B-1, B-2');
    expect(labels).toContain('7 of 12 not started');
    expect(labels).toContain('No linked goal');
    expect(labels).toContain('No deployments linked');
  });
  it('a linked goal shows its state and link', () => {
    const c = evidenceChips(a.forecast, e, { goalState: 'AT_RISK', goalName: 'Enterprise readiness', goalUrl: 'u', goalStateAt: '2027-01-02' })
      .find((x) => x.source === 'Teamwork Graph')!;
    expect(c).toMatchObject({ label: 'Goal "Enterprise readiness": At risk (updated Sat 2 Jan)', tone: 'warn', link: 'u' });
  });
  it('an epic with no children says so', () => {
    const empty = makeEpic();
    expect(evidenceChips(assessEpic(empty, null, DEFAULT_SETTINGS, TODAY).forecast, empty, null)[0].label).toBe('No child issues yet');
  });
});

describe('what-if levers (power-up)', () => {
  const e = ssoEpic(2);
  it('resolving blockers removes their delay', () => {
    const base = assessEpic(e, null, DEFAULT_SETTINGS, TODAY).forecast.modelWorkDays;
    expect(simulate(e, null, DEFAULT_SETTINGS, TODAY, { resolveBlockers: ['B-1', 'B-2'] }).assessment.forecast.modelWorkDays).toBe(base - 6);
  });
  it('extra people take unassigned work first', () => {
    const f = applyLevers(e, { addPeople: 2 });
    expect(f.children.filter((c) => c.status !== 'done' && !c.assignee)).toHaveLength(0);
    expect(assessEpic(f, null, DEFAULT_SETTINGS, TODAY).forecast.people).toBe(5);
  });
  it('dropping scope removes not-started issues only', () => {
    const f = applyLevers(e, { dropTodo: 3 });
    expect(f.children.filter((c) => c.status === 'todo')).toHaveLength(4);
    expect(f.children).toHaveLength(9);
  });
  it('the input facts are never changed', () => {
    applyLevers(e, { addPeople: 3, dropTodo: 2, resolveBlockers: ['B-1'] });
    expect(e.children.filter((c) => !c.assignee)).toHaveLength(2);
    expect(e.openBlockerKeys).toEqual(['B-1', 'B-2']);
  });
  it('fixesFor turns a Not safe date into concrete options that are each Safe', () => {
    const R = addWorkdays(TODAY, 12);
    const fixes = fixesFor(e, null, DEFAULT_SETTINGS, TODAY, R);
    expect(fixes.length).toBeGreaterThan(0);
    for (const f of fixes) expect(simulate(e, null, DEFAULT_SETTINGS, TODAY, f.levers, R).verdict).toBe('SAFE');
  });
  it('no fix when nothing can make it safe', () => {
    expect(fixesFor(e, null, DEFAULT_SETTINGS, TODAY, addWorkdays(TODAY, 1))).toEqual([]);
  });
});
