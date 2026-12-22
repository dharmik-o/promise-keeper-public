import React, { useEffect, useState } from 'react';
import Button from '@atlaskit/button/new';
import TextArea from '@atlaskit/textarea';
import { CreatableSelect } from '@atlaskit/select';
import { token } from '@atlaskit/tokens';
import { Label } from '@atlaskit/form';
import { call, type ApiError } from '../api';
import { CommitmentForm, emptyForm } from '../components/CommitmentForm';
import { PromiseDetail } from '../components/PromiseDetail';
import { CheckLozenge, ErrorBox } from '../components/ui';
import { addWorkdays, fmtDate } from '../shared';

const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Example notes for the demo data: SSO in 8 working days (Not safe) and audit log export in 40 (Safe). Results are real checks. */
const example = (today: string) => `Globex weekly sync
Maria (Globex): Our rollout needs single sign-on. Can you get SSO to us by ${long(addWorkdays(today, 8))}?
Asha: We're aiming for that, I'll confirm.
Maria: And the audit log export by ${long(addWorkdays(today, 40))}?
Asha: Yes, audit log export by ${long(addWorkdays(today, 40))} works for us.`;

/** Call catcher: paste call notes or a transcript; every sentence with a feature and a date is checked like the form above. */
export function CallNotes() {
  const [customer, setCustomer] = useState('');
  const [customers, setCustomers] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [r, setR] = useState<any>(null);
  const [log, setLog] = useState<{ customer: string; epicKey: string; label: string; title: string; date: string; key: string } | null>(null);
  const [logged, setLogged] = useState<Record<string, any>>({});
  const [view, setView] = useState<string | null>(null);
  useEffect(() => { call<string[]>('listCustomers').then(setCustomers, () => undefined); }, []);
  const today = new Date().toISOString().slice(0, 10);

  const scan = async () => {
    setBusy(true); setErr(null); setR(null); setLogged({});
    try { setR({ ...(await call<any>('scanCallNotes', { customer, text })), asked: { customer, text } }); } catch (e: any) { setErr(e); } finally { setBusy(false); }
  };

  return (
    <section aria-labelledby="cn-title" style={{ maxWidth: 1200, marginTop: 12 }}>
      <h3 id="cn-title" style={{ marginBottom: 4 }}>Check promises from call notes</h3>
      <p style={{ margin: '0 0 12px', color: token('color.text.subtle') }}>Paste notes or a transcript from Zoom, Teams, Meet or Loom. Promise Keeper finds each sentence that names a feature and a date, and checks it.</p>
      <div style={{ display: 'flex', gap: 12, alignItems: 'end', marginBottom: 8, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 240 }}><Label htmlFor="cn-customer">Customer (found in the notes if left empty)</Label>
          <CreatableSelect inputId="cn-customer" aria-label="Customer on the call" isClearable options={customers.map((c) => ({ label: c, value: c }))} value={customer ? { label: customer, value: customer } : null}
            onChange={(o: any) => setCustomer(o?.value ?? '')} onCreateOption={setCustomer} placeholder="Pick or type" formatCreateLabel={(v: string) => `Use "${v}"`} /></div>
        <Button onClick={() => { setText(example(today)); setR(null); }}>Try an example</Button>
      </div>
      <Label htmlFor="cn-text">Call notes or transcript</Label>
      <TextArea id="cn-text" aria-label="Call notes or transcript" minimumRows={6} maxHeight="40vh" value={text} onChange={(e: any) => setText(e.target.value)}
        placeholder={'Maria (Globex): Can you get SSO to us by 20 January?'} />
      <div style={{ marginTop: 8 }}><Button appearance="primary" onClick={scan} isDisabled={!text.trim() || busy} isLoading={busy}>Find promises</Button></div>
      {err && <ErrorBox error={err} />}
      {r && (
        <div aria-live="polite" style={{ marginTop: 12 }}>
          {(r.asked.customer !== customer || r.asked.text !== text) && <p>You changed the notes. Press Find promises to update these results.</p>}
          {!r.found.length ? <p>No promises found for {r.customer}. Promise Keeper looks for a date (like 20 Jan or 2027-01-20) and a feature that matches an open epic (its key, name or initials like SSO) in the same sentence.</p> : <>
            <p><b>{r.found.length === 1 ? '1 promise' : `${r.found.length} promises`}</b> heard on the call with <b>{r.customer}</b>:</p>
            <ul style={{ listStyle: 'none', padding: 0 }}>{r.found.map((h: any) => {
              const c = h.check;
              const key = `${h.epic.key}${h.date}`;
              const done = logged[key];
              const assessable = c.verdict !== 'CANT_ASSESS' && !c.alreadyDelivered;
              const open = (date: string) => setLog({ customer: r.customer, epicKey: h.epic.key, label: `${h.epic.key} ${h.epic.summary}`, title: h.epic.summary, date, key });
              return (
                <li key={key} style={{ border: `1px solid ${token('color.border')}`, borderRadius: 6, padding: '8px 12px', marginBottom: 8 }}>
                  <blockquote style={{ margin: '0 0 6px', padding: 0, color: token('color.text.subtle') }}>{h.quote}</blockquote>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <CheckLozenge v={c.verdict} /><b>{h.epic.key} {h.epic.summary}</b> by {fmtDate(h.date, true)}
                  </div>
                  <p style={{ margin: '4px 0' }}>{assessable ? <>Projected finish <b>{fmtDate(c.projectedFinish, true)}</b>. Safe date <b>{fmtDate(c.safeDate, true)}</b>.{c.reasons?.length ? ` Why: ${c.reasons.slice(0, 2).join('; ')}.` : ''}</> : c.summary}</p>
                  {done && <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span role="status">Logged for {fmtDate(done.promised_date, true)}.</span><Button spacing="compact" onClick={() => setView(done.id)}>View promise</Button></div>}
                  {!done && c.verdict !== 'CANT_ASSESS' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Button spacing="compact" appearance={c.verdict === 'SAFE' ? 'primary' : 'default'} onClick={() => open(h.date)}>Log for {fmtDate(h.date)}</Button>
                    {assessable && c.verdict !== 'SAFE' && <Button spacing="compact" appearance="primary" onClick={() => open(c.safeDate)}>Log for safe date {fmtDate(c.safeDate)}</Button>}
                  </div>}
                </li>);
            })}</ul>
          </>}
        </div>
      )}
      {log && <CommitmentForm initial={emptyForm({ customer: log.customer, epicKey: log.epicKey, epicLabel: log.label, title: log.title, promisedDate: log.date })}
        onClose={() => setLog(null)} onSaved={(c) => setLogged((l) => ({ ...l, [log.key]: c }))} />}
      {view && <PromiseDetail id={view} onClose={() => setView(null)} onChanged={() => undefined} />}
    </section>
  );
}
