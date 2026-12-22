// Every handler named in manifest.yml.
export { resolverHandler } from './resolvers';
export { handleConnectionChange as onConnectionChange } from './graph/connection';
import { handleJiraEvent } from './jobs/events';
import { runPrivacyReport } from './jobs/privacy';
import { runScan } from './jobs/scan';
import { handleWork } from './jobs/work';

export const dailyScan = async () => { await runScan(); };
export const weeklyPrivacyReport = async () => { await runPrivacyReport(); };
export const onJiraEvent = (event: unknown) => handleJiraEvent(event);
export const onWork = (event: unknown) => handleWork(event);

export { actionCheck, actionLog, actionList } from './rovo/actions';
