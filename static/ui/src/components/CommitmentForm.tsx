import React, { useEffect, useState } from 'react';
import { token } from '@atlaskit/tokens';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition } from '@atlaskit/modal-dialog';
import Button from '@atlaskit/button/new';
import Textfield from '@atlaskit/textfield';
import TextArea from '@atlaskit/textarea';
import Select, { AsyncSelect, CreatableSelect } from '@atlaskit/select';
import { DatePicker } from '@atlaskit/datetime-picker';
import SectionMessage from '@atlaskit/section-message';
import { Label } from '@atlaskit/form';
import { call } from '../api';
import { fmtDate, VERDICT_LABEL } from '../shared';
import { VerdictLozenge } from './ui';
import { PromiseDetail } from './PromiseDetail';

export interface FormValues {
  id?: string; customer: string; title: string; epicKey: string; epicLabel?: string; promisedDate: string; valueUsd: string;
  dealType: 'new' | 'renewal' | 'expansion' | null; dealDate: string; ownerAccountId: string | null; ownerName?: string; notes: string;
}
export const emptyForm = (over: Partial<FormValues> = {}): FormValues => ({
  customer: '', title: '', epicKey: '', promisedDate: '', valueUsd: '', dealType: null, dealDate: '', ownerAccountId: null, notes: '', ...over,
});
const DEALS = [{ label: 'New', value: 'new' }, { label: 'Renewal', value: 'renewal' }, { label: 'Expansion', value: 'expansion' }];

/** SPEC 4.4 commitment form. Saving scores the promise at once and shows the verdict. */
export function CommitmentForm({ initial, onClose, onSaved }: { initial: FormValues; onClose: () => void; onSaved: (c: any) => void }) {
  const [f, setF] = useState(initial);
  const [customers, setCustomers] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<any>(null);
  const [detail, setDetail] = useState(false);
  const [start] = useState(initial);
  const [confirmClose, setConfirmClose] = useState(false);
  const close = () => {
    if (saving) return;
    if (!saved && (Object.keys(f) as (keyof FormValues)[]).some((k) => f[k] !== start[k])) setConfirmClose(true); else onClose();
  };
  useEffect(() => { call<string[]>('listCustomers').then(setCustomers, () => undefined); }, []);
  const set = (k: keyof FormValues) => (v: any) => setF((x) => ({ ...x, [k]: v }));
  const todo = ([[!f.customer.trim(), 'customer'], [!f.title.trim(), 'promise'], [!f.epicKey, 'epic'], [!f.promisedDate, 'promised date'], [f.valueUsd === '', 'value']] as const)
    .filter(([m]) => m).map(([, l]) => l);
  const missing = todo.length > 0;
  const save = async () => {
    setSaving(true); setErr('');
    try {
      const c = await call('saveCommitment', {
        id: f.id, customer: f.customer, title: f.title, epicKey: f.epicKey, promisedDate: f.promisedDate, valueUsd: Number(f.valueUsd),
        dealType: f.dealType, dealDate: f.dealDate || null, ownerAccountId: f.ownerAccountId, notes: f.notes || null,
      });
      setSaved(c);
      onSaved(c);
    } catch (e: any) { setErr(`${e.message}${e.hint ? ` ${e.hint}` : ''}`); } finally { setSaving(false); }
  };
  const field = (label: string, el: React.ReactNode, required = false, id = '') => (
    <div style={{ marginBottom: 10 }}><Label htmlFor={id}>{label}{required && ' *'}</Label>{el}</div>
  );
  if (detail && saved) return <PromiseDetail id={saved.id} onClose={onClose} onChanged={() => onSaved(saved)} />;
  return (
    <ModalTransition>
      <Modal onClose={close} width="medium" label={f.id ? 'Edit promise' : 'New promise'}>
        <ModalHeader><ModalTitle>{f.id ? 'Edit promise' : 'New promise'}</ModalTitle></ModalHeader>
        <ModalBody>
          {saved ? (
            <SectionMessage appearance={saved.verdict === 'ON_PACE' || saved.verdict === 'DELIVERED' ? 'success' : 'warning'} title="Saved and scored">
              <p>{saved.customer_name}: {saved.title} by {fmtDate(saved.promised_date, true)} is <VerdictLozenge v={saved.verdict} />.</p>
              {saved.projected_finish && saved.verdict !== 'NO_PLAN' && <p>Projected finish {fmtDate(saved.projected_finish, true)} · safe date {fmtDate(saved.safe_date, true)}.</p>}
              {saved.verdict && saved.verdict !== 'ON_PACE' && saved.verdict !== 'DELIVERED' && <p>See why it's {VERDICT_LABEL[saved.verdict as keyof typeof VERDICT_LABEL].toLowerCase()} and get a talk track for the customer.</p>}
            </SectionMessage>
          ) : <>
            {err && <SectionMessage appearance="error" title="Not saved"><p>{err}</p></SectionMessage>}
            {field('Customer', <CreatableSelect inputId="pk-customer" aria-label="Customer" isClearable options={customers.map((c) => ({ label: c, value: c }))}
              value={f.customer ? { label: f.customer, value: f.customer } : null} onChange={(o: any) => set('customer')(o?.value ?? '')}
              onCreateOption={(v: string) => set('customer')(v)} placeholder="Pick or type a new name" formatCreateLabel={(v: string) => `New customer "${v}"`} />, true, 'pk-customer')}
            {field('What was promised', <Textfield id="pk-title" aria-label="What was promised" value={f.title} maxLength={300} placeholder="SSO (SAML) for all Acme workspaces" onChange={(e: any) => set('title')(e.target.value)} />, true, 'pk-title')}
            {field('Epic', <AsyncSelect inputId="pk-epic" aria-label="Epic" defaultOptions cacheOptions
              loadOptions={(t: string) => call<any[]>('searchEpics', { text: t }).then((r) => r.map((e) => ({ label: `${e.key} ${e.summary}`, value: e.key })))}
              value={f.epicKey ? { label: f.epicLabel ?? f.epicKey, value: f.epicKey } : null}
              onChange={(o: any) => setF((x) => ({ ...x, epicKey: o?.value ?? '', epicLabel: o?.label }))} placeholder="Search by key or name" />, true, 'pk-epic')}
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1 }}>{field('Promised date', <DatePicker id="pk-date" aria-label="Promised date" value={f.promisedDate} minDate={new Date().toISOString().slice(0, 10)} onChange={set('promisedDate')} locale="en-GB" placeholder="dd/mm/yyyy" />, true, 'pk-date')}</div>
              <div style={{ flex: 1 }}>{field('Value at stake (USD)', <Textfield id="pk-value" aria-label="Value at stake in US dollars" type="number" min={0} value={f.valueUsd} onChange={(e: any) => set('valueUsd')(e.target.value)} />, true, 'pk-value')}</div>
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1 }}>{field('Deal type', <Select inputId="pk-deal" aria-label="Deal type" options={DEALS} isClearable placeholder="Optional" value={DEALS.find((d) => d.value === f.dealType) ?? null} onChange={(o: any) => set('dealType')(o?.value ?? null)} />, false, 'pk-deal')}</div>
              <div style={{ flex: 1 }}>{field('Deal close or renewal date', <DatePicker id="pk-dealdate" aria-label="Deal close or renewal date" value={f.dealDate} onChange={set('dealDate')} locale="en-GB" placeholder="Optional" />, false, 'pk-dealdate')}</div>
            </div>
            {field('Owner', <AsyncSelect inputId="pk-owner" aria-label="Owner" isClearable cacheOptions
              loadOptions={(t: string) => call<any[]>('searchUsers', { text: t }).then((r) => r.map((u) => ({ label: u.name, value: u.accountId })))}
              value={f.ownerAccountId ? { label: f.ownerName ?? 'Owner', value: f.ownerAccountId } : null}
              onChange={(o: any) => setF((x) => ({ ...x, ownerAccountId: o?.value ?? null, ownerName: o?.label }))} placeholder="Me (default)" />, false, 'pk-owner')}
            {field('Notes', <TextArea id="pk-notes" aria-label="Notes" value={f.notes} onChange={(e: any) => set('notes')(e.target.value)} minimumRows={2} />, false, 'pk-notes')}
          </>}
        </ModalBody>
        <ModalFooter>
          {saved ? <>
            {saved.id && <Button onClick={() => setDetail(true)}>{saved.verdict === 'ON_PACE' || saved.verdict === 'DELIVERED' ? 'View promise' : 'See why and talk track'}</Button>}
            <Button appearance="primary" onClick={onClose}>Done</Button>
          </> : confirmClose ? <>
            <span role="alert" style={{ marginRight: 'auto' }}>Discard what you entered?</span>
            <Button onClick={() => setConfirmClose(false)}>Keep editing</Button>
            <Button appearance="danger" onClick={onClose}>Discard</Button>
          </> : <>
            {f.id && !missing && (f.promisedDate !== start.promisedDate || f.epicKey !== start.epicKey) && <span role="status" style={{ marginRight: 'auto', fontSize: 13, color: token('color.text.subtle') }}>A new date or epic needs a new engineering sign-off.</span>}
            {missing && <span style={{ marginRight: 'auto', fontSize: 13, color: token('color.text.subtle') }}>Still needed: {todo.join(', ')}</span>}
            <Button appearance="subtle" onClick={close}>Cancel</Button>
            <Button appearance="primary" onClick={save} isDisabled={missing || saving} isLoading={saving}>Save and score</Button>
          </>}
        </ModalFooter>
      </Modal>
    </ModalTransition>
  );
}
