import { invoke } from '@forge/bridge';
import { useCallback, useEffect, useRef, useState } from 'react';

export class ApiError extends Error {
  constructor(public code: string, message: string, public hint?: string) { super(message); }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** invoke() with the SPEC 9.4 error shape; "storage not ready" retries every 5 s for up to 60 s. */
export async function call<T = any>(name: string, payload: object = {}): Promise<T> {
  for (let i = 0; ; i++) {
    const r: any = await invoke(name, payload as any);
    if (r && typeof r === 'object' && r.error) {
      if (r.error.code === 'SQL_NOT_READY' && i < 12) { await sleep(5000); continue; }
      throw new ApiError(r.error.code, r.error.message, r.error.hint);
    }
    return r as T;
  }
}

export function useCall<T = any>(name: string | null, payload: object = {}, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(!!name);
  const seq = useRef(0);
  const load = useCallback(async (quiet = false) => {
    if (!name) return;
    const n = ++seq.current;
    if (!quiet) setLoading(true);
    try {
      const d = await call<T>(name, payload);
      if (n === seq.current) { setData(d); setError(null); }
    } catch (e: any) {
      if (n === seq.current) setError(e instanceof ApiError ? e : new ApiError('INTERNAL', String(e?.message ?? e)));
    } finally {
      if (n === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, ...deps]);
  useEffect(() => { load(); }, [load]);
  return { data, error, loading, reload: load, setData };
}
