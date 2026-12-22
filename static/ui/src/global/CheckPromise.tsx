import React, { useEffect, useState } from 'react';
import Button from '@atlaskit/button/new';
import Textfield from '@atlaskit/textfield';
import { AsyncSelect, CreatableSelect } from '@atlaskit/select';
import { DatePicker } from '@atlaskit/datetime-picker';
import SectionMessage from '@atlaskit/section-message';
import { token } from '@atlaskit/tokens';
import { Label } from '@atlaskit/form';
import { call, type ApiError } from '../api';
import { CommitmentForm, emptyForm } from '../components/CommitmentForm';
import { PromiseDetail } from '../components/PromiseDetail';
import { Runway } from '../components/Runway';
import { WhatIf } from '../components/WhatIf';
import { CHECK_HELP, Chips, ErrorBox, openRovo, useRovo, VerdictLozenge } from '../components/ui';
import { CHECK_LABEL, fmtDate, fmtMoney, plural, workdaysBetween, type Fix } from '../shared';

const BIG: Record<string, string> = { SAFE: token('color.text.success'), TIGHT: token('color.text.warning'), NOT_SAFE: token('color.text.danger'), CANT_ASSESS: token('color.text.subtle') };

/** SPEC 4.1 "Check a promise": the same checkPromise() Rovo uses, so numbers always match. */
export function CheckPromise({ preset }: { preset?: { customer?: string; epicKey?: string; epicLabel?: string } }) {
  const [customer, setCustomer] = useState(preset?.customer ?? '');
  const [epic, setEpic] = useState<{ label: string; value: string } | null>(preset?.epicKey ? { label: preset.epicLabel ?? preset.epicKey, value: preset.epicKey } : null);
  const [date, setDate] = useState('');
  const [value, setValue] = useState('');
  const [customers, setCustomers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [r, setR] = useState<any>(null);
  const [log, setLog] = useState<string | null>(null);
  const [logged, setLogged] = useState<any>(null);
  const [view, setView] = useState(false);
  const stale = r && (r.asked.customer !== customer || r.asked.epicKey !== epic?.value || r.asked.date !== date || r.asked.value !== value);
  const late = r?.projectedFinish ? workdaysBetween(r.requestedDate, r.projectedFinish) : 0;
  const hasRovo = useRovo();
  useEffect(() => { call<string[]>('listCustomers').then(setCustomers, () => undefined); }, []);
  const today = new Date().toISOString().slice(0, 10);

  const check = async () => {
    setBusy(true); setErr(null); setR(null);
    setLogged(null);
    try { setR({ ...(await call<any>('checkPromise', { customer, epicKey: epic!.value, date, value: value ? Number(value) : null })), asked: { customer, epicKey: epic!.value, date, value } }); }
    catch (e: any) { setErr(e); } finally { setBusy(false); }
  };

  return (
    <div style={{ maxWidth: 1200 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end', margin: '12px 0' }}>
        <div><Label htmlFor="c-customer">Customer</Label>
          <CreatableSelect inputId="c-customer" aria-label="Customer" options={customers.map((c) => ({ label: c, value: c }))} value={customer ? { label: customer, value: customer } : null}
            onChange={(o: any) => setCustomer(o?.value ?? '')} onCreateOption={setCustomer} placeholder="Pick or type" formatCreateLabel={(v: string) => `Use "${v}"`} /></div>
        <div><Label htmlFor="c-epic">Epic</Label>
          <AsyncSelect inputId="c-epic" aria-label="Epic" defaultOptions cacheOptions value={epic} onChange={(o: any) => setEpic(o)}
            loadOptions={(t: string) => call<any[]>('searchEpics', { text: t }).then((x) => x.map((e) => ({ label: `${e.key} ${e.summary}`, value: e.key })))} placeholder="Search epics" /></div>
        <div><Label htmlFor="c-date">Promised date</Label>
          <DatePicker id="c-date" aria-label="Promised date" value={date} onChange={setDate} minDate={today} locale="en-GB" placeholder="dd/mm/yyyy" /></div>
        <div><Label htmlFor="c-value">Value at stake in USD (optional)</Label>
          <Textfield id="c-value" aria-label="Value at stake in US dollars" type="number" min={0} value={value} onChange={(e: any) => setValue(e.target.value)} /></div>
      </div>
      <Button appearance="primary" onClick={check} isDisabled={!customer || !epic || !date || date < today || busy} isLoading={busy}>Check</Button>
      {date && date < today && <p role="alert" style={{ color: token('color.text.danger') }}>The date is in the past.</p>}
      {!r && !busy && !err && <p style={{ color: token('color.text.subtle') }}>Before you promise a date, check it against the work left on the epic. You get a verdict, the reasons and a safe date.</p>}
      {err && <ErrorBox error={err} />}
      {stale && <p role="status" style={{ marginBottom: 0 }}>You changed the inputs. This result is for {r.asked.customer} by {fmtDate(r.asked.date, true)}; press Check to update it.</p>}

      {r && (<div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start', marginTop: 16 }}>
        <section aria-live="polite" style={{ flex: '3 1 520px', minWidth: 0, border: `1px solid ${token('color.border')}`, borderRadius: 8, padding: 16 }}>
          <h3 style={{ margin: 0, fontSize: 20, color: BIG[r.verdict] }}>{r.alreadyDelivered ? 'Already delivered' : `${CHECK_LABEL[r.verdict as keyof typeof CHECK_LABEL]}: ${r.asked.customer} by ${fmtDate(r.requestedDate, true)}`}</h3>
          {!r.alreadyDelivered && <p style={{ margin: '2px 0 8px', fontSize: 13, color: token('color.text.subtle') }}>{CHECK_HELP[r.verdict as keyof typeof CHECK_HELP]}</p>}
          {r.verdict === 'CANT_ASSESS'
            ? <SectionMessage appearance="warning" title="Break this epic into issues first"><p>Promise Keeper forecasts from child issues, and {r.epic.key} has none yet.</p></SectionMessage>
            : r.alreadyDelivered ? <p>{r.epic.key} was delivered{r.deliveredOn ? ` on ${fmtDate(r.deliveredOn, true)}` : ''}. Safe.</p>
            : <p style={{ margin: '0 0 4px' }}>Projected finish <b>{fmtDate(r.projectedFinish, true)}</b>{late > 0 && ` (${plural(late, 'working day')} later)`} · Safe date <b>{fmtDate(r.safeDate, true)}</b></p>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0 16px' }}>
            {logged && <><span role="status" style={{ alignSelf: 'center' }}>Logged for {logged.customer_name} by {fmtDate(logged.promised_date, true)}.</span><Button onClick={() => setView(true)}>View promise</Button></>}
            {!logged && r.verdict !== 'CANT_ASSESS' && <>
              <Button appearance={r.verdict === 'SAFE' ? 'primary' : 'default'} onClick={() => setLog(r.requestedDate)}>Log promise for {fmtDate(r.requestedDate)}</Button>
              {r.verdict !== 'SAFE' && <Button appearance="primary" onClick={() => setLog(r.safeDate)}>Log promise for safe date {fmtDate(r.safeDate)}</Button>}
            </>}
            {hasRovo && <Button onClick={() => openRovo(`Can we promise ${r.epic.summary} (${r.epic.key}) to ${r.asked.customer} by ${r.requestedDate}? Explain the evidence.`)}>Ask Rovo to explain</Button>}
          </div>
          {!logged && r.startsAs && r.startsAs !== 'ON_PACE' && <p>Logged for {fmtDate(r.verdict === 'SAFE' ? r.requestedDate : r.safeDate)}, it would start as <VerdictLozenge v={r.startsAs} />: the date has a buffer, but the open risks below still need watching.</p>}
          {r.verdict !== 'CANT_ASSESS' && !r.alreadyDelivered && (
            <Runway today={today} finish={r.projectedFinish} safe={r.safeDate} requested={r.requestedDate}
              pins={r.competing.map((c: any) => ({ customer: c.customer, date: c.date, valueUsd: c.valueUsd, verdict: c.verdict }))} />
          )}
          <h4 style={{ marginBottom: 4 }}>Evidence</h4>
          <Chips chips={r.chips.filter((ch: any) => !ch.label.startsWith('Projected finish'))} />
          {r.fixes?.length > 0 && <div><h4 style={{ marginBottom: 4 }}>Ways to make {fmtDate(r.requestedDate)} safe</h4>
            <ul>{r.fixes.map((f: Fix, i: number) => <li key={i}>{f.label}</li>)}</ul></div>}
          {r.competing.length > 0 && <div>
            <h4 style={{ marginBottom: 4 }}>Already promised on this epic: {fmtMoney(r.competingTotal)}</h4>
            <ul>{r.competing.map((c: any) => <li key={c.id}>{c.customer}: {fmtDate(c.date)} · {fmtMoney(c.valueUsd)} · <VerdictLozenge v={c.verdict} /></li>)}</ul>
          </div>}
        </section>
        {r.verdict !== 'CANT_ASSESS' && !r.alreadyDelivered && <div style={{ flex: '2 1 300px', minWidth: 0 }}><WhatIf epicKey={r.epic.key} date={r.requestedDate} /></div>}
      </div>)}
      {log && r && <CommitmentForm initial={emptyForm({ customer: r.asked.customer, epicKey: r.epic.key, epicLabel: `${r.epic.key} ${r.epic.summary}`, title: r.epic.summary, promisedDate: log, valueUsd: r.asked.value })}
        onClose={() => setLog(null)} onSaved={setLogged} />}
      {view && logged && <PromiseDetail id={logged.id} onClose={() => setView(false)} onChanged={() => undefined} />}
    </div>
  );
}
