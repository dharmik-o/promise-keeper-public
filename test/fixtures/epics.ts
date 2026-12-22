import type { ChildFacts, EpicFacts } from '../../src/engine/types';

export const TODAY = '2027-01-04'; // a Monday

interface Shape {
  done?: number;
  inprogress?: number;
  todo?: number;
  unassigned?: number; // how many of the to-do children have no assignee
  people?: number; // assignees spread round-robin over the other open children
  blockers?: number;
  due?: string | null;
  epicDone?: boolean;
  resolved?: string | null;
}

/** Builds an epic with the given child counts. Done children are resolved on TODAY unless `resolved` is given. */
export function makeEpic(s: Shape = {}): EpicFacts {
  const { done = 0, inprogress = 0, todo = 0, unassigned = 0, people = 1, blockers = 0 } = s;
  const kids: ChildFacts[] = [];
  let n = 0;
  const add = (status: ChildFacts['status'], assignee: string | null) =>
    kids.push({ key: `T-${++n}`, status, assignee, points: null, due: null, resolved: status === 'done' ? s.resolved ?? TODAY : null });
  for (let i = 0; i < done; i++) add('done', 'u1');
  let p = 0;
  const next = () => `u${(p++ % people) + 1}`;
  for (let i = 0; i < inprogress; i++) add('inprogress', next());
  for (let i = 0; i < todo; i++) add('todo', i < unassigned ? null : next());
  return {
    key: 'E-1',
    summary: 'Epic',
    done: s.epicDone ?? false,
    due: s.due ?? null,
    resolved: s.epicDone ? s.resolved ?? null : null,
    children: kids,
    openBlockerKeys: Array.from({ length: blockers }, (_, i) => `B-${i + 1}`),
  };
}

/** SPEC 6.3 worked example: 12 children (3 done, 2 in progress, 7 to do), 2 unassigned, 2 blockers, 3 people. */
export const ssoEpic = (blockers = 2) => makeEpic({ done: 3, inprogress: 2, todo: 7, unassigned: 2, people: 3, blockers });
