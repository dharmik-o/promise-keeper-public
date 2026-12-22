import { sql } from '@forge/sql';

/** Run a parameterised query and return its rows. */
export async function q<T = Record<string, unknown>>(query: string, ...params: unknown[]): Promise<T[]> {
  const res = await sql.prepare<T>(query).bindParams(...params).execute();
  return res.rows as T[];
}

export const exec = (query: string, ...params: unknown[]) => sql.prepare(query).bindParams(...params).execute();

/** SQL DATE / TIMESTAMP values come back as strings or Dates; the app uses 'YYYY-MM-DD'. */
export const isoDay = (v: unknown): string | null =>
  v == null ? null : (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);

export const newId = () => crypto.randomUUID();
export const todayIso = () => new Date().toISOString().slice(0, 10); // shortcut: UTC day, not the site time zone
