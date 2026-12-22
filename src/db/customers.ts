import { exec, newId, q } from './db';

export interface Customer { id: string; name: string; source: string; jsm_org_id: string | null; segment: string | null; is_demo: number }

export const findCustomerByName = async (name: string) =>
  (await q<Customer>('SELECT * FROM customers WHERE LOWER(name) = LOWER(?) LIMIT 1', name.trim()))[0] ?? null;

/** Names are unique case-insensitively (SPEC 6.1). */
export async function findOrCreateCustomer(
  name: string, opts: { source?: 'jsm' | 'manual'; jsmOrgId?: string | null; segment?: string | null; isDemo?: boolean } = {},
): Promise<Customer> {
  const existing = await findCustomerByName(name);
  if (existing) return existing;
  const id = newId();
  await exec(
    'INSERT INTO customers (id, name, source, jsm_org_id, segment, is_demo) VALUES (?, ?, ?, ?, ?, ?)',
    id, name.trim(), opts.source ?? 'manual', opts.jsmOrgId ?? null, opts.segment ?? null, opts.isDemo ? 1 : 0,
  );
  return (await q<Customer>('SELECT * FROM customers WHERE id = ?', id))[0];
}

export const listCustomers = () => q<Customer>('SELECT * FROM customers ORDER BY name');
