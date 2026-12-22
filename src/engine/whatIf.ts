// Power-ups beyond SPEC: what-if levers and "fit the date" suggestions, so a "Not safe" answer comes with a way to get to "Safe". Pure.
import { assessEpic, checkDate, type Assessment } from './check';
import type { CheckVerdict, EpicFacts, Evidence, ISODate, Settings } from './types';

export interface Levers { addPeople?: number; resolveBlockers?: string[]; dropTodo?: number }

/** The epic as it would look with the levers pulled. Dropped to-do issues are the unassigned ones first, then the last ones. */
export function applyLevers(facts: EpicFacts, l: Levers): EpicFacts {
  let kids = facts.children.map((c) => ({ ...c }));
  const drop = Math.max(0, Math.floor(l.dropTodo ?? 0));
  if (drop) {
    const todo = kids.filter((c) => c.status === 'todo').sort((a, b) => Number(!!a.assignee) - Number(!!b.assignee));
    const gone = new Set(todo.slice(0, drop).map((c) => c.key));
    kids = kids.filter((c) => !gone.has(c.key));
  }
  // Each extra person picks up an unassigned open issue, else one from the busiest person.
  for (let i = 0; i < Math.max(0, Math.floor(l.addPeople ?? 0)); i++) {
    const open = kids.filter((c) => c.status !== 'done');
    let pick = open.find((c) => !c.assignee);
    if (!pick) {
      const load = new Map<string, number>();
      for (const c of open) load.set(c.assignee!, (load.get(c.assignee!) ?? 0) + 1);
      const busiest = [...load].sort((a, b) => b[1] - a[1])[0];
      if (!busiest || busiest[1] < 2) break; // nobody has spare work to hand over
      pick = open.find((c) => c.assignee === busiest[0]);
    }
    pick!.assignee = `extra-${i + 1}`;
  }
  const resolved = new Set(l.resolveBlockers ?? []);
  return { ...facts, children: kids, openBlockerKeys: facts.openBlockerKeys.filter((k) => !resolved.has(k)) };
}

export interface WhatIf { assessment: Assessment; verdict: CheckVerdict | null }

export function simulate(facts: EpicFacts, ev: Evidence | null, s: Settings, today: ISODate, l: Levers, R?: ISODate): WhatIf {
  const f = applyLevers(facts, l);
  const assessment = assessEpic(f, ev, s, today);
  return { assessment, verdict: R ? checkDate(assessment, f, ev, today, R).verdict : null };
}

export interface Fix { lever: string; label: string; levers: Levers; safeDate: ISODate }

/**
 * Smallest single change that makes date R safe: resolve blockers (most first is not needed: each costs the same),
 * add people (up to 5), or drop not-started scope. Returns at most one fix per kind, cheapest first.
 */
export function fixesFor(facts: EpicFacts, ev: Evidence | null, s: Settings, today: ISODate, R: ISODate): Fix[] {
  const out: Fix[] = [];
  const safe = (l: Levers) => simulate(facts, ev, s, today, l, R);
  for (let n = 1; n <= facts.openBlockerKeys.length; n++) {
    const keys = facts.openBlockerKeys.slice(0, n);
    const r = safe({ resolveBlockers: keys });
    if (r.verdict === 'SAFE') { out.push({ lever: 'blockers', label: `Resolve ${keys.join(', ')}`, levers: { resolveBlockers: keys }, safeDate: r.assessment.safeDate }); break; }
  }
  for (let n = 1; n <= 5; n++) {
    const r = safe({ addPeople: n });
    if (r.verdict === 'SAFE') { out.push({ lever: 'people', label: `Add ${n} ${n === 1 ? 'person' : 'people'}`, levers: { addPeople: n }, safeDate: r.assessment.safeDate }); break; }
  }
  const todo = facts.children.filter((c) => c.status === 'todo').length;
  for (let n = 1; n <= todo; n++) {
    const r = safe({ dropTodo: n });
    if (r.verdict === 'SAFE') { out.push({ lever: 'scope', label: `Move ${n} not-started ${n === 1 ? 'issue' : 'issues'} to a later phase`, levers: { dropTodo: n }, safeDate: r.assessment.safeDate }); break; }
  }
  return out;
}
