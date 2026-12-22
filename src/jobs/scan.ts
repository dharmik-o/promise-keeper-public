import { kvs } from '@forge/kvs';
import { listOpenEpicKeys } from '../db/commitments';
import { ensureSchema } from '../db/migrations';
import { scoreEpic } from '../services/score';

/** SPEC 6.7 scan, run hourly (NOTES 16 Dec) (asApp, Jira REST only). One failing epic never stops the rest. */
export async function runScan() {
  await ensureSchema();
  const epics = await listOpenEpicKeys();
  const last = { at: new Date().toISOString(), epics: epics.length, promises: 0, alerts: 0, errors: [] as string[] };
  for (const key of epics) {
    try {
      const r = await scoreEpic(key, 'asApp');
      last.promises += r.scored.length;
      last.alerts += r.alerted;
    } catch (e) {
      console.error('scan: epic failed', key, String(e));
      last.errors.push(`${key}: ${String(e).slice(0, 200)}`);
    }
  }
  await kvs.set('scan:last', last);
  console.log('scan done', JSON.stringify(last));
  return last;
}
