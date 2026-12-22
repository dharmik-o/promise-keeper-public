import { describe, expect, it } from 'vitest';
import { forecast } from '../src/engine/forecast';
import { riskFor, type RiskCode } from '../src/engine/risk';
import { DEFAULT_SETTINGS as S, type EpicFacts, type Evidence } from '../src/engine/types';
import { addWorkdays } from '../src/engine/workdays';
import { makeEpic, TODAY } from './fixtures/epics';

const pts = (e: EpicFacts, P: string, code: RiskCode, ev: Evidence | null = null) =>
  riskFor(forecast(e, S, TODAY), e, ev, TODAY, P).signals.find((s) => s.code === code)?.points ?? 0;

// 2 open to-do children, 2 people: projected finish = TODAY + 2 wd.
const base = () => makeEpic({ done: 2, todo: 2, people: 2 });
const pf = addWorkdays(TODAY, 2);

describe('risk', () => {
  it.each([
    [5, 0], [4, 20], [0, 20], [-1, 50], [-4, 50], [-5, 70],
  ])('schedule: slack %i → %i', (slack, want) => {
    expect(pts(base(), addWorkdays(pf, slack), 'schedule')).toBe(want);
  });
  it.each([[0, 0], [1, 10], [3, 25]])('blockers: %i → %i (capped at 25)', (b, want) => {
    expect(pts(makeEpic({ todo: 2, people: 2, blockers: b }), addWorkdays(TODAY, 60), 'blockers')).toBe(want);
  });
  it.each([[15, 15], [16, 8], [30, 8], [31, 0]])('unstarted S = 0.5 at L = %i → %i', (L, want) => {
    expect(pts(makeEpic({ done: 2, todo: 2, people: 2 }), addWorkdays(TODAY, L), 'unstarted')).toBe(want);
  });
  it('unstarted below 0.5 scores 0', () => {
    expect(pts(makeEpic({ done: 3, todo: 2, people: 2 }), addWorkdays(TODAY, 10), 'unstarted')).toBe(0);
  });
  it('unassigned U = 0.3 → 10, below → 0', () => {
    expect(pts(makeEpic({ inprogress: 7, todo: 3, unassigned: 3 }), addWorkdays(TODAY, 60), 'unassigned')).toBe(10);
    expect(pts(makeEpic({ inprogress: 8, todo: 2, unassigned: 2 }), addWorkdays(TODAY, 60), 'unassigned')).toBe(0);
  });
  it('epic due after the promise → 25, on or before → 0', () => {
    const P = addWorkdays(TODAY, 20);
    expect(pts(makeEpic({ todo: 1, due: addWorkdays(P, 1) }), P, 'epicDue')).toBe(25);
    expect(pts(makeEpic({ todo: 1, due: P }), P, 'epicDue')).toBe(0);
  });
  it('an open child due after the promise → 15', () => {
    const P = addWorkdays(TODAY, 20);
    const e = makeEpic({ todo: 1 });
    e.children[0].due = addWorkdays(P, 1);
    expect(pts(e, P, 'childDue')).toBe(15);
  });
  it.each([
    ['OFF_TRACK', 20], ['AT_RISK', 10], ['ON_TRACK', 0], [null, 0],
  ] as const)('goal %s → %i', (goal, want) => {
    expect(pts(base(), addWorkdays(TODAY, 60), 'goal', { goalState: goal })).toBe(want);
  });
  it('is capped at 100', () => {
    const e = makeEpic({ todo: 10, unassigned: 5, blockers: 5, due: '2030-01-01' });
    expect(riskFor(forecast(e, S, TODAY), e, { goalState: 'OFF_TRACK' }, TODAY, addWorkdays(TODAY, 1)).risk).toBe(100);
  });
});
