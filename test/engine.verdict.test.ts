import { describe, expect, it } from 'vitest';
import { isWorse, promiseVerdict, statusFor } from '../src/engine/verdict';
import { addWorkdays } from '../src/engine/workdays';
import { makeEpic, TODAY } from './fixtures/epics';

const P = addWorkdays(TODAY, 10);
const open = makeEpic({ todo: 3 });

describe('promise verdict', () => {
  it('withdrawn is not scored', () => expect(promiseVerdict(open, 'withdrawn', 90, TODAY, P)).toBeNull());
  it('no children → NO_PLAN', () => expect(promiseVerdict(makeEpic(), 'open', 0, TODAY, P)).toBe('NO_PLAN'));
  it('all children done on time → DELIVERED', () => {
    expect(promiseVerdict(makeEpic({ done: 3 }), 'open', 0, TODAY, P)).toBe('DELIVERED');
  });
  it('epic done but delivered late → MISSED', () => {
    const late = makeEpic({ done: 3, epicDone: true, resolved: addWorkdays(P, 1) });
    expect(promiseVerdict(late, 'open', 0, addWorkdays(P, 2), P)).toBe('MISSED');
  });
  it('past the promise date and not done → MISSED', () => {
    expect(promiseVerdict(open, 'open', 0, addWorkdays(P, 1), P)).toBe('MISSED');
  });
  it.each([[60, 'WILL_MISS'], [59, 'DRIFTING'], [30, 'DRIFTING'], [29, 'ON_PACE']])('risk %i → %s', (risk, want) => {
    expect(promiseVerdict(open, 'open', risk, TODAY, P)).toBe(want);
  });
  it('delivered and missed set final status', () => {
    expect(statusFor('DELIVERED', 'open')).toBe('delivered');
    expect(statusFor('MISSED', 'open')).toBe('missed');
    expect(statusFor('DRIFTING', 'open')).toBe('open');
  });
  it('worse ordering: ON_PACE < DRIFTING < NO_PLAN < WILL_MISS < MISSED', () => {
    const order = ['ON_PACE', 'DRIFTING', 'NO_PLAN', 'WILL_MISS', 'MISSED'] as const;
    for (let i = 1; i < order.length; i++) {
      expect(isWorse(order[i - 1], order[i])).toBe(true);
      expect(isWorse(order[i], order[i - 1])).toBe(false);
    }
    expect(isWorse('DRIFTING', 'DRIFTING')).toBe(false);
    expect(isWorse('WILL_MISS', 'DELIVERED')).toBe(false);
    expect(isWorse(null, 'WILL_MISS')).toBe(false);
  });
});
