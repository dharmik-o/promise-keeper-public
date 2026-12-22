import { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { jira, type Mode } from './client';
import { acronymMatch, epicFromJira, type FieldIds } from './parse';

/** Find the Flagged and story-point field ids once, then cache them in KVS (SPEC 6.2 step 5). */
export async function fieldIds(mode: Mode): Promise<FieldIds> {
  const cached = (await kvs.get('fields')) as FieldIds | undefined;
  if (cached) return cached;
  const all: any[] = await jira(mode, route`/rest/api/3/field`);
  const byName = (n: string) => all.filter((f) => f.name?.toLowerCase() === n).map((f) => f.id as string);
  const ids: FieldIds = {
    flagged: byName('flagged')[0] ?? null,
    points: [...byName('story point estimate'), ...byName('story points')],
  };
  await kvs.set('fields', ids);
  return ids;
}

const EPIC_FIELDS = 'summary,status,duedate,issuetype,project,assignee,resolutiondate,issuelinks';

/** SPEC 6.2: the epic plus all its children (paged), mapped to engine facts. */
export async function loadEpicFacts(epicKey: string, mode: Mode) {
  const fields = await fieldIds(mode);
  const epic = await jira(mode, route`/rest/api/3/issue/${epicKey}?fields=${EPIC_FIELDS}`);
  const children: any[] = [];
  let nextPageToken: string | undefined;
  do {
    const page: any = await jira(mode, route`/rest/api/3/search/jql`, {
      method: 'POST',
      body: {
        jql: `parent = ${epic.key}`,
        fields: ['status', 'assignee', 'duedate', 'issuelinks', 'summary', 'resolutiondate',
          ...(fields.flagged ? [fields.flagged] : []), ...fields.points],
        maxResults: 100,
        nextPageToken,
      },
    });
    children.push(...(page.issues ?? []));
    nextPageToken = page.isLast === false ? page.nextPageToken : undefined;
  } while (nextPageToken);
  return epicFromJira(epic, children, fields);
}

export interface EpicHit { key: string; summary: string }

/** Open epics matching a key or words from the summary (UI select and Rovo). */
export async function searchEpics(text: string, mode: Mode, max = 10): Promise<EpicHit[]> {
  const t = text.trim();
  const isKey = /^[A-Z][A-Z0-9_]+-\d+$/i.test(t);
  const words = t.replace(/["\\]/g, ' ').trim();
  const jql = isKey
    ? `key = "${t.toUpperCase()}" AND issuetype = Epic`
    : `issuetype = Epic AND statusCategory != Done${words ? ` AND summary ~ "${words}*"` : ''} ORDER BY updated DESC`;
  try {
    const r: any = await jira(mode, route`/rest/api/3/search/jql`, { method: 'POST', body: { jql, fields: ['summary'], maxResults: max } });
    return (r.issues ?? []).map((i: any) => ({ key: i.key, summary: i.fields.summary }));
  } catch {
    return []; // e.g. a key that does not exist makes JQL fail; treat as no match
  }
}

/** The epic an issue belongs to: itself if it is an epic, else its parent if that parent is an epic. */
export async function epicOfIssue(issueIdOrKey: string, mode: Mode): Promise<string | null> {
  const i: any = await jira(mode, route`/rest/api/3/issue/${issueIdOrKey}?fields=issuetype,parent`);
  if (i.fields?.issuetype?.hierarchyLevel === 1) return i.key;
  const p = i.fields?.parent;
  return p && p.fields?.issuetype?.hierarchyLevel === 1 ? p.key : null;
}

/**
 * Feature words → epic candidates for Rovo (SPEC 6.9): a key, a summary search, then acronyms ("SSO") and the titles
 * of promises already logged. One clear hit → [hit]; several → candidates for needsChoice.
 */
export async function resolveEpic(feature: string, mode: Mode, promiseTitles: { epic_key: string; title: string }[] = []): Promise<EpicHit[]> {
  const t = feature.trim();
  if (!t) return [];
  const direct = await searchEpics(t, mode, 5);
  if (direct.length) {
    const exact = direct.find((e) => e.key.toUpperCase() === t.toUpperCase() || e.summary.toLowerCase() === t.toLowerCase());
    return exact ? [exact] : direct;
  }
  const open = await searchEpics('', mode, 50);
  const words = t.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const byAcronym = open.filter((e) => acronymMatch(e.summary, t));
  if (byAcronym.length) return byAcronym.slice(0, 5);
  const fromPromises = new Set(promiseTitles
    .filter((p) => acronymMatch(p.title, t) || p.title.toUpperCase().split(/\W+/).includes(t.toUpperCase()) || (words.length && words.every((w) => p.title.toLowerCase().includes(w))))
    .map((p) => p.epic_key));
  return open.filter((e) => fromPromises.has(e.key)).slice(0, 5);
}
