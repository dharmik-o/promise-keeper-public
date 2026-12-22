// SPEC 6.6 sync job. Any failure is recorded and never blocks the user flow.
import { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { graph } from '@forge/teamwork-graph';
import { customerOpenTotal, getCommitment, setGraphSync } from '../db/commitments';
import { q } from '../db/db';
import { insertEvent } from '../db/history';
import { jira } from '../jira/client';
import { toGraphObjects } from './mapping';

export async function siteUrl(): Promise<string> {
  const cached = (await kvs.get('site:url')) as string | undefined;
  if (cached) return cached;
  const info: any = await jira('asApp', route`/rest/api/3/serverInfo`);
  await kvs.set('site:url', info.baseUrl);
  return info.baseUrl;
}

export const connectionId = async () => (await kvs.getSecret('connector:connectionId')) as string | undefined;

export async function syncCommitment(id: string) {
  const c = await getCommitment(id);
  if (!c) return;
  const conn = await connectionId();
  if (!conn) { await setGraphSync(id, 'off'); return; }
  try {
    const [cust] = await q<any>('SELECT id, name, segment, jsm_org_id FROM customers WHERE id = ?', c.customer_id);
    let ownerName: string | null = null;
    if (c.owner_account_id) {
      try { ownerName = ((await jira('asApp', route`/rest/api/3/user?accountId=${c.owner_account_id}`)) as any).displayName ?? null; } catch { /* optional */ }
    }
    const objects = toGraphObjects({
      c, customer: { id: cust.id, name: cust.name, segment: cust.segment, jsmOrgId: cust.jsm_org_id },
      customerOpenTotal: await customerOpenTotal(c.customer_id), siteUrl: await siteUrl(), ownerName, now: new Date(),
    });
    const res: any = await graph.setObjects({ connectionId: conn, objects } as any);
    const failed = res?.results?.rejected?.length ?? res?.rejected?.length ?? 0;
    if (res?.success === false || failed) throw new Error(JSON.stringify(res).slice(0, 400));
    await setGraphSync(id, 'ok');
    await kvs.set('graph:last', { at: new Date().toISOString(), ok: true, objects: objects.length, commitmentId: id });
  } catch (e) {
    console.error('graph sync failed', id, String(e));
    await setGraphSync(id, 'failed');
    await insertEvent({ kind: 'edited', commitmentId: id, epicKey: c.epic_key, message: `Teamwork Graph sync failed: ${String(e).slice(0, 300)}` });
    await kvs.set('graph:last', { at: new Date().toISOString(), ok: false, error: String(e).slice(0, 300), commitmentId: id });
  }
}
