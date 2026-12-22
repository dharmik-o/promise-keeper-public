import { asApp, asUser, route, type Route } from '@forge/api';

export type Mode = 'asUser' | 'asApp';

export class JiraError extends Error {
  constructor(public status: number, public body: unknown, path: string) {
    super(`Jira ${status} on ${path}: ${typeof body === 'string' ? body.slice(0, 300) : JSON.stringify(body).slice(0, 300)}`);
  }
}

/** Jira REST call with JSON in/out and 429 backoff (max 3 retries, honours Retry-After; SPEC 9.4). */
export async function jira<T = any>(mode: Mode, path: Route, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const client = mode === 'asUser' ? asUser() : asApp();
  for (let attempt = 0; ; attempt++) {
    const res = await client.requestJira(path, {
      method: init.method ?? 'GET',
      headers: { Accept: 'application/json', ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    if (res.status === 429 && attempt < 3) {
      const wait = Number(res.headers.get('Retry-After')) || 2 ** attempt;
      await new Promise((r) => setTimeout(r, Math.min(wait, 10) * 1000));
      continue;
    }
    const text = await res.text();
    let body: any = text;
    try { body = text ? JSON.parse(text) : null; } catch { /* keep text */ }
    if (res.status >= 300) throw new JiraError(res.status, body, path.value);
    return body as T;
  }
}

/** Jira admin = global ADMINISTER permission (SPEC 7: permissions.ts). */
export async function isJiraAdmin(): Promise<boolean> {
  const r = await jira('asUser', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  return !!r?.permissions?.ADMINISTER?.havePermission;
}
