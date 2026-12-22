import { secondsSinceScored } from '../db/history';
import { ensureSchema } from '../db/migrations';
import { scoreEpic } from '../services/score';
import { runScan } from './scan';
import { syncCommitment } from '../graph/sync';

/** Queue consumer: rescore | scan-all | graph-sync (SPEC 6.7). */
export async function handleWork(event: any) {
  const body = event?.body ?? {};
  await ensureSchema();
  switch (body.type) {
    case 'rescore': {
      const since = await secondsSinceScored(body.epicKey);
      if (since != null && since < 20) return console.log('rescore skipped, scored', since, 's ago', body.epicKey);
      const r = await scoreEpic(body.epicKey, 'asApp');
      return console.log('rescored', body.epicKey, JSON.stringify(r.scored.map((s) => [s.customer, s.from, s.to])), 'alerts', r.alerted);
    }
    case 'scan-all':
      await runScan();
      return;
    case 'graph-sync':
      return syncCommitment(String(body.commitmentId));
    default:
      console.warn('unknown work item', JSON.stringify(body));
  }
}
