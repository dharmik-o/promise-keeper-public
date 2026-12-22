import { describe, expect, it } from 'vitest';
import { forecast } from '../src/engine/forecast';
import { safeDate } from '../src/engine/safeDate';
import { DEFAULT_SETTINGS as S, type EpicFacts } from '../src/engine/types';
import { addWorkdays } from '../src/engine/workdays';
import { makeEpic, ssoEpic, TODAY } from './fixtures/epics';

const safe = (e: EpicFacts, goal: 'AT_RISK' | 'ON_TRACK' | null = null) =>
  safeDate(forecast(e, S, TODAY), e, { goalState: goal });
const isFriday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 5;

describe('safe date', () => {
  it('uses a minimum buffer of 3', () => {
    expect(safe(makeEpic({ todo: 1 })).buffer).toBe(3);
  });
  it('worked example: buffer 10 with goal At risk, 7 with On track', () => {
    expect(safe(ssoEpic(), 'AT_RISK').buffer).toBe(10);
    expect(safe(ssoEpic(), 'ON_TRACK').buffer).toBe(7);
    expect(safe(ssoEpic(), 'AT_RISK').safe).toBe('2027-02-05'); // TODAY + 22 wd = Wed 3 Feb → Fri 5 Feb
  });
  it('is floored by the epic due date + 2 wd', () => {
    const due = addWorkdays(TODAY, 40);
    expect(safe(makeEpic({ todo: 1, due })).safe >= addWorkdays(due, 2)).toBe(true);
  });
  it('is floored by the latest open child due date + 2 wd', () => {
    const e = makeEpic({ todo: 2 });
    e.children[1].due = addWorkdays(TODAY, 40);
    expect(safe(e).safe >= addWorkdays(TODAY, 42)).toBe(true);
  });
  it('is always a Friday', () => {
    for (let t = 0; t < 12; t++) expect(isFriday(safe(makeEpic({ todo: t + 1, blockers: t % 3 })).safe)).toBe(true);
  });
});
