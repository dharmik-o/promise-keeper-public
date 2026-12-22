import { kvs } from '@forge/kvs';
import { DEFAULT_SETTINGS, type Settings } from './engine/types';
import { InputError } from './errors';

export type AppSettings = Settings & { alertsEnabled: boolean };

export async function getSettings(): Promise<AppSettings> {
  const saved = (await kvs.get('settings')) as Partial<AppSettings> | undefined;
  return { ...DEFAULT_SETTINGS, alertsEnabled: true, ...saved };
}

export async function saveSettings(s: Partial<AppSettings>): Promise<AppSettings> {
  const next = await getSettings();
  // Trust boundary: copy known keys only.
  for (const k of ['daysPerIssue', 'daysPerPoint', 'blockerDelay'] as const) {
    if (s[k] === undefined) continue;
    const v = Number(s[k]);
    if (!(Number.isFinite(v) && v >= 0 && v <= 100)) throw new InputError(`${k} must be a number from 0 to 100.`);
    next[k] = v;
  }
  for (const k of ['usePoints', 'alertsEnabled'] as const) if (s[k] !== undefined) next[k] = !!s[k];
  await kvs.set('settings', next);
  return next;
}
