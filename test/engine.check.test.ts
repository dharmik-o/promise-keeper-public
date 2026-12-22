import { describe, expect, it } from 'vitest';
import { assessEpic, checkDate, scorePromise } from '../src/engine/check';
import { DEFAULT_SETTINGS as S, type EpicFacts, type Evidence } from '../src/engine/types';
import { addWorkdays } from '../src/engine/workdays';
import { makeEpic, ssoEpic, TODAY } from './fixtures/epics';

const check = (e: EpicFacts, R: string, ev: Evidence | null = null) => checkDate(assessEpic(e, ev, S, TODAY), e, ev, TODAY, R);

describe('pre-commit check', () => {
  const e = makeEpic({ todo: 4, people: 2 });
  const a = assessEpic(e, null, S, TODAY);
  it('on the safe date → SAFE', () => expect(check(e, a.safeDate).verdict).toBe('SAFE'));
  it('between projected finish and safe date → TIGHT', () => {
    expect(check(e, a.forecast.projectedFinish).verdict).toBe('TIGHT');
    expect(check(e, addWorkdays(a.safeDate, -1)).verdict).toBe('TIGHT');
  });
  it('before projected finish → NOT_SAFE', () => {
    expect(check(e, addWorkdays(a.forecast.projectedFinish, -1)).verdict).toBe('NOT_SAFE');
  });
  it('no children → CANT_ASSESS', () => expect(check(makeEpic(), addWorkdays(TODAY, 5)).verdict).toBe('CANT_ASSESS'));
  it('epic already done → SAFE and flagged as delivered', () => {
    const r = check(makeEpic({ done: 2, epicDone: true }), addWorkdays(TODAY, 1));
    expect([r.verdict, r.alreadyDelivered]).toEqual(['SAFE', true]);
  });
});

describe('demo scenario (SPEC 6.3 and 9.1)', () => {
  it('Globex asks for TODAY + 8 wd on the SSO epic → NOT_SAFE with a Friday safe date', () => {
    const r = check(ssoEpic(), addWorkdays(TODAY, 8), { goalState: 'AT_RISK' });
    expect(r.verdict).toBe('NOT_SAFE');
    expect(new Date(`${r.safeDate}T00:00:00Z`).getUTCDay()).toBe(5);
  });
  it('Acme at projected finish + 2 wd, goal On track: risk 55 → DRIFTING', () => {
    const ev: Evidence = { goalState: 'ON_TRACK' };
    const e = ssoEpic();
    const a = assessEpic(e, ev, S, TODAY);
    const P = addWorkdays(a.forecast.projectedFinish, 2);
    const s = scorePromise(a, e, ev, TODAY, P, 'open');
    expect([s.risk, s.verdict]).toEqual([55, 'DRIFTING']);

    // Beat 2: one more blocker, same promise date → risk 90 → WILL_MISS
    const e2 = ssoEpic(3);
    const s2 = scorePromise(assessEpic(e2, ev, S, TODAY), e2, ev, TODAY, P, 'open');
    expect([s2.risk, s2.verdict]).toEqual([90, 'WILL_MISS']);
  });
  it('a goal At risk would flip Acme to WILL_MISS before Beat 2 (why the demo goal is On track)', () => {
    const ev: Evidence = { goalState: 'AT_RISK' };
    const e = ssoEpic();
    const a = assessEpic(e, ev, S, TODAY);
    const s = scorePromise(a, e, ev, TODAY, addWorkdays(a.forecast.projectedFinish, 2), 'open');
    expect([s.risk, s.verdict]).toEqual([65, 'WILL_MISS']);
  });
});
