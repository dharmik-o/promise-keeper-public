// Dates are ISO 'YYYY-MM-DD' strings throughout the engine (SPEC 4: stored as YYYY-MM-DD).
export type ISODate = string;

export type ChildStatus = 'todo' | 'inprogress' | 'done';

export interface ChildFacts {
  key: string;
  status: ChildStatus;
  assignee: string | null;
  points: number | null;
  due: ISODate | null;
  resolved: ISODate | null;
}

export interface EpicFacts {
  key: string;
  summary: string;
  done: boolean; // epic status category is done
  due: ISODate | null;
  resolved: ISODate | null;
  children: ChildFacts[];
  openBlockerKeys: string[]; // distinct open blockers incl. flagged children (SPEC 6.2 step 4), computed by the Jira layer
}

export type GoalState =
  | 'ON_TRACK' | 'AT_RISK' | 'OFF_TRACK' | 'DONE' | 'PAUSED' | 'PENDING' | 'CANCELLED' | 'ARCHIVED';

export interface Evidence {
  goalState: GoalState | null;
}

/** Cached Teamwork Graph evidence for one epic (SPEC 6.4/6.5). Every field is optional data, never an error. */
export interface FullEvidence extends Evidence {
  goalName?: string | null;
  goalUrl?: string | null;
  goalStateAt?: ISODate | null;
  deployState?: string | null;
  deployEnv?: string | null;
  deployAt?: ISODate | null;
  deployUrl?: string | null;
  teamName?: string | null;
  teamMembers?: string[];
  fetchedAt?: string | null; // ISO timestamp
}

export interface Settings {
  daysPerIssue: number;
  daysPerPoint: number;
  blockerDelay: number;
  usePoints: boolean;
}

export const DEFAULT_SETTINGS: Settings = { daysPerIssue: 2, daysPerPoint: 0.5, blockerDelay: 3, usePoints: true };

export type PromiseVerdict = 'ON_PACE' | 'DRIFTING' | 'WILL_MISS' | 'NO_PLAN' | 'DELIVERED' | 'MISSED';
export type CheckVerdict = 'SAFE' | 'TIGHT' | 'NOT_SAFE' | 'CANT_ASSESS';
export type CommitmentStatus = 'open' | 'delivered' | 'missed' | 'withdrawn';
