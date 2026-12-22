import { route } from '@forge/api';
import { jira, type Mode } from './client';

export interface JsmOrg { id: string; name: string }

/** All JSM organisations, or null when JSM is not on the site (or not reachable). */
export async function listOrgs(mode: Mode): Promise<JsmOrg[] | null> {
  const out: JsmOrg[] = [];
  try {
    for (let start = 0; ; ) {
      const page: any = await jira(mode, route`/rest/servicedeskapi/organization?start=${start}&limit=50`);
      out.push(...(page.values ?? []).map((o: any) => ({ id: String(o.id), name: o.name })));
      if (page.isLastPage !== false || !page.values?.length) return out;
      start += page.values.length;
    }
  } catch {
    return null;
  }
}

export async function createOrg(name: string, mode: Mode): Promise<JsmOrg> {
  const o: any = await jira(mode, route`/rest/servicedeskapi/organization`, { method: 'POST', body: { name } });
  return { id: String(o.id), name: o.name };
}
