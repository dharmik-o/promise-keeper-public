import { describe, expect, it } from 'vitest';
import { forecast } from '../src/engine/forecast';
import { DEFAULT_SETTINGS as S } from '../src/engine/types';
import { makeEpic, ssoEpic, TODAY } from './fixtures/epics';

const withPoints = (total: number, pointed: number) => {
  const e = makeEpic({ todo: total });
  e.children.forEach((c, i) => (c.points = i < pointed ? 4 : null));
  return e;
};

describe('forecast', () => {
  it('uses points at 80% coverage, counts at 79%', () => {
    expect(forecast(withPoints(100, 80), S, TODAY).usePoints).toBe(true);
    expect(forecast(withPoints(100, 79), S, TODAY).usePoints).toBe(false);
  });
  it('ignores points when the setting is off', () => {
    expect(forecast(withPoints(5, 5), { ...S, usePoints: false }, TODAY).usePoints).toBe(false);
  });
  it('points effort = points × days per point', () => {
    expect(forecast(withPoints(5, 5), S, TODAY).effortDays).toBe(5 * 4 * 0.5);
  });
  it('an in-progress issue counts half', () => {
    expect(forecast(makeEpic({ inprogress: 1 }), S, TODAY).effortDays).toBe(1);
    expect(forecast(makeEpic({ todo: 1 }), S, TODAY).effortDays).toBe(2);
  });
  it('people are capped by the open child count', () => {
    expect(forecast(makeEpic({ todo: 2, people: 3 }), S, TODAY).people).toBe(2);
  });
  it('zero assignees counts as one person', () => {
    expect(forecast(makeEpic({ todo: 3, unassigned: 3 }), S, TODAY).people).toBe(1);
  });
  it('worked example (SPEC 6.3): effort 16, 3 people, 12 model work days', () => {
    const fc = forecast(ssoEpic(), S, TODAY);
    expect([fc.effortDays, fc.people, fc.blockers, fc.modelWorkDays]).toEqual([16, 3, 2, 12]);
    expect(fc.projectedFinish).toBe('2027-01-20'); // Mon 4 Jan + 12 wd
  });
});
