import { describe, expect, it } from 'vitest';
import { assessEpic, scorePromise } from '../src/engine/check';
import { DEFAULT_SETTINGS } from '../src/engine/types';
import { expectedCounts, promiseDate, scenarioFacts, SEED_BLOCKERS, SEED_EPICS, SEED_PROMISES } from '../src/services/seedScenario';
import { TODAY } from './fixtures/epics';

const verdicts = (people: number) => SEED_PROMISES.map((p) => {
  const e = SEED_EPICS.find((x) => x.id === p.epic)!;
  const facts = scenarioFacts(e, people, TODAY);
  const a = assessEpic(facts, null, DEFAULT_SETTINGS, TODAY);
  return { who: `${p.customer}/${p.epic}`, got: scorePromise(a, facts, null, TODAY, promiseDate(p, a, TODAY), 'open').verdict, want: p.target };
});

describe('demo scenario (SPEC 9.1)', () => {
  it('has the documented shape: 5 epics, 40 children, 3 blocker tasks, 7 promises', () => {
    expect(SEED_EPICS.map((e) => expectedCounts(e).total)).toEqual([12, 8, 10, 5, 5]);
    expect(SEED_EPICS[0].children.filter((c) => c.assignee === null).length).toBe(2);
    expect(SEED_EPICS[2].children.filter((c) => c.assignee === null).length).toBe(5);
    expect(SEED_BLOCKERS).toHaveLength(3);
    expect(SEED_PROMISES).toHaveLength(7);
  });
  it('every blocked summary is a real, open child', () => {
    const open = SEED_EPICS.flatMap((e) => e.children).filter((c) => c.status !== 'done').map((c) => c.summary);
    for (const b of SEED_BLOCKERS) for (const s of b.blocks) expect(open).toContain(s);
  });
  it('summaries are unique (the seeder finds issues by summary)', () => {
    const all = [...SEED_EPICS.map((e) => e.summary), ...SEED_EPICS.flatMap((e) => e.children.map((c) => c.summary)), ...SEED_BLOCKERS.map((b) => b.summary)];
    expect(new Set(all).size).toBe(all.length);
  });
  it('E1 matches the worked example (3 people → Acme risk 55)', () => {
    const facts = scenarioFacts(SEED_EPICS[0], 3, TODAY);
    const a = assessEpic(facts, null, DEFAULT_SETTINGS, TODAY);
    expect(a.forecast.people).toBe(3);
    expect(scorePromise(a, facts, null, TODAY, promiseDate(SEED_PROMISES[0], a, TODAY), 'open').risk).toBe(55);
  });
  it.each([3, 2, 1])('all 7 promises land in their intended state with %i people', (people) => {
    const v = verdicts(people);
    expect(v.filter((x) => x.got !== x.want)).toEqual([]);
  });
});
