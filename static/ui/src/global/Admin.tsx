import React, { useEffect, useState } from 'react';
import Button from '@atlaskit/button/new';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition } from '@atlaskit/modal-dialog';
import Toggle from '@atlaskit/toggle';
import Textfield from '@atlaskit/textfield';
import Lozenge from '@atlaskit/lozenge';
import SectionMessage from '@atlaskit/section-message';
import { token } from '@atlaskit/tokens';
import { call, useCall } from '../api';
import { ErrorBox, Loading, openRovo, useRovo } from '../components/ui';
import { ago, plural } from '../shared';

const card = { border: `1px solid ${token('color.border')}`, borderRadius: 8, padding: 16 } as const;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function SeedModal({ steps, recreate, onClose, onDone }: { steps: string[]; recreate: boolean; onClose: () => void; onDone: () => void }) {
  const [state, setState] = useState<'confirm' | 'running' | 'done' | 'failed'>('confirm');
  const [log, setLog] = useState<Record<number, { ok: boolean; text: string }>>({});
  const [current, setCurrent] = useState(0);
  const [result, setResult] = useState('');
  const run = async () => {
    setState('running');
    let at = 1; // the step to blame if a call throws (state would still hold the first render's value)
    try {
      if (recreate) await call('removeDemoPromises');
      for (let n: number | null = 1, tries = 0; n; ) {
        const step = n; // the state updater runs after n advances
        at = step;
        setCurrent(step);
        const r: any = await call('seedStep', { n: step });
        setLog((l) => ({ ...l, [step]: { ok: r.done, text: r.log } }));
        if (step === 7) setResult(r.log);
        if (!r.done) { if (++tries > 20) throw new Error('Jira search did not catch up in time. Try again in a minute.'); await sleep(3000); continue; }
        n = r.nextStep;
      }
      setState('done');
    } catch (e: any) {
      setLog((l) => ({ ...l, [at]: { ok: false, text: `${e.message}${e.hint ? ` ${e.hint}` : ''}` } }));
      setState('failed');
    }
  };
  return (
    <ModalTransition>
      <Modal onClose={state === 'running' ? () => undefined : onClose} label="Load demo data">
        <ModalHeader><ModalTitle>{recreate ? 'Reset demo promises' : 'Load demo data'}</ModalTitle></ModalHeader>
        <ModalBody>
          {state === 'confirm' && (recreate
            ? <p>PKDEMO already exists. This deletes the 7 demo promises from the app and logs them again against today's forecast. Jira issues are not changed.</p>
            : <p>Creates project <b>PKDEMO</b> "Atlas Platform (demo)" with 5 epics, about 45 issues, 4 blocker links, 4 customers (as JSM organisations if JSM is present) and 7 promises. It takes about a minute. Nothing outside PKDEMO is changed.</p>)}
          {state !== 'confirm' && <ol aria-label="Progress" style={{ listStyle: 'none', padding: 0 }}>{steps.map((s, i) => {
            const n = i + 1; const l = log[n];
            return <li key={n} style={{ padding: '3px 0' }}>
              <span aria-hidden>{l?.ok ? '✅' : n === current && state === 'running' ? '⏳' : l ? '❌' : '◻️'}</span> <b>{s}</b>{l && <span style={{ color: token('color.text.subtle') }}> · {l.text}</span>}
            </li>;
          })}</ol>}
          {state === 'done' && <SectionMessage appearance={/7\/7/.test(result) ? 'success' : 'warning'} title={result.split('.')[0]}><p>{result.split('. ').slice(1).join('. ')}</p></SectionMessage>}
        </ModalBody>
        <ModalFooter>
          {state === 'confirm' && <><Button appearance="subtle" onClick={onClose}>Cancel</Button><Button appearance="primary" onClick={run}>Confirm</Button></>}
          {(state === 'done' || state === 'failed') && <Button appearance="primary" onClick={state === 'done' ? onDone : onClose}>{state === 'done' ? 'Open register' : 'Close'}</Button>}
        </ModalFooter>
      </Modal>
    </ModalTransition>
  );
}

const STATUS: Record<string, any> = { OK: 'success', Empty: 'default', Warning: 'moved', Error: 'removed' };

export function Admin({ visit, goRegister }: { visit: number; goRegister: () => void }) {
  const { data, error, loading, reload } = useCall<any>('getAdminStatus');
  useEffect(() => { if (visit) reload(true); }, [visit]);
  const [seed, setSeed] = useState<null | 'load' | 'recreate'>(null);
  const [health, setHealth] = useState<any[] | null>(null);
  const [healthBusy, setHealthBusy] = useState(false);
  const [scanMsg, setScanMsg] = useState('');
  const [demoMsg, setDemoMsg] = useState('');
  const [settings, setSettings] = useState<any>(null);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [confirmRemove, setConfirmRemove] = useState(false);
  const hasRovo = useRovo();
  if (loading && !data) return <Loading label="Loading admin" />;
  if (error && !data) return <ErrorBox error={error} onRetry={() => reload()} />;
  if (!data.isAdmin) return <p>Only Jira admins can see this tab.</p>;
  const s = settings ?? data.settings;
  const runHealth = async () => { setHealthBusy(true); try { setHealth(await call('runHealthChecks')); } catch (e: any) { setHealth([{ name: 'Health checks', status: 'Error', detail: e.message }]); } finally { setHealthBusy(false); } };
  const saveSettings = async (next: any, say: (m: string) => void) => {
    setSettings(next); say('');
    try { setSettings(await call('saveSettings', next)); say('Saved. The next scan uses this.'); return true; }
    catch (e: any) { setSettings(s); say(`Not saved: ${e.message}`); return false; }
  };
  return (
    <div style={{ maxWidth: 1200, marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(440px, 1fr))', gap: 16, alignItems: 'start' }}>
      {/* First while there is no demo project, last once it exists. */}
      <section style={{ ...card, order: data.seed.demoProject ? 1 : 0 }} aria-label="Demo data">
        <h3 style={{ marginTop: 0 }}>Demo data</h3>
        <p>{data.seed.demoProject ? `PKDEMO exists · ${data.seed.demoPromises} demo promises in the app.` : 'No demo project yet.'}
          {data.seed.last && ` Last run ${ago(data.seed.last.at)}: ${data.seed.last.ok}/${data.seed.last.total} in their intended state.`}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0' }}>
          <Button appearance={data.seed.demoProject ? 'default' : 'primary'} onClick={() => setSeed(data.seed.demoProject ? 'recreate' : 'load')}>{data.seed.demoProject ? 'Reset demo promises' : 'Load demo data'}</Button>
          {data.seed.demoProject && <Button onClick={() => setSeed('load')}>Rebuild demo project</Button>}
          {!confirmRemove && <Button appearance="subtle" onClick={() => setConfirmRemove(true)}>Delete demo promises</Button>}
        </div>
        {confirmRemove && <div role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
          <span>Delete all {data.seed.demoPromises} demo promises from the app?</span>
          <Button onClick={() => setConfirmRemove(false)}>Keep them</Button>
          <Button appearance="danger" onClick={async () => {
            setConfirmRemove(false);
            try { const r: any = await call('removeDemoPromises'); setDemoMsg(r.message); reload(true); } catch (e: any) { setDemoMsg(`Not deleted: ${e.message}`); }
          }}>Delete</Button>
        </div>}
        {demoMsg && <p role="status">{demoMsg}</p>}
        <p style={{ fontSize: 12, color: token('color.text.subtle') }}>Reset puts the demo promises back to their starting state. Rebuild runs the full setup again and adds anything missing from PKDEMO. Delete removes demo promises from the app only; Jira issues in PKDEMO stay.</p>
      </section>

      <section style={card} aria-label="Hourly scan">
        <h3 style={{ marginTop: 0 }}>Hourly scan</h3>
        <p>{data.lastScan ? `Last scan: ${ago(data.lastScan.at)} (${plural(data.lastScan.promises, 'promise')}, ${plural(data.lastScan.alerts, 'alert')} sent${data.lastScan.errors?.length ? `, ${plural(data.lastScan.errors.length, 'error')}` : ''})` : 'No scan yet. It runs every hour.'}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0' }}>
          <Button onClick={async () => {
            try { await call('runScanNow'); setScanMsg('Scan queued. Open this tab again in about a minute to see the result.'); } catch (e: any) { setScanMsg(`Scan not started: ${e.message}`); }
          }}>Run scan now</Button>
          <Button onClick={async () => {
            try { const r: any = await call('runPrivacyReportNow'); setScanMsg(`Personal data report sent: ${plural(r.reported, 'account ID')}, ${r.closed} closed and removed. It also runs weekly.`); }
            catch (e: any) { setScanMsg(`Personal data report failed: ${e.message}`); }
          }}>Run privacy report now</Button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Toggle id="alerts" isChecked={s.alertsEnabled} onChange={() => saveSettings({ ...s, alertsEnabled: !s.alertsEnabled }, setScanMsg)} label="Post alert comments on epics" /> Post alert comments on epics</label>
        {scanMsg && <p role="status">{scanMsg}</p>}
      </section>

      <section style={card} aria-label="Health checks">
        <h3 style={{ marginTop: 0, marginBottom: 12 }}>Health checks</h3>
        <Button onClick={runHealth} isLoading={healthBusy}>{health ? 'Re-run' : 'Run health checks'}</Button>{' '}
        {hasRovo && <Button appearance="subtle" onClick={() => openRovo('What can you help me with?')}>Open Promise Keeper agent</Button>}
        {health && <ul style={{ listStyle: 'none', padding: 0 }}>{health.map((h, i) => (
          <li key={i} style={{ padding: '4px 0' }}><Lozenge appearance={STATUS[h.status]}>{h.status === 'Empty' ? 'Not set up' : h.status}</Lozenge> <b>{h.name}</b> · <span style={{ color: token('color.text.subtle') }}>{h.detail}</span></li>
        ))}</ul>}
      </section>

      <section style={card} aria-label="Forecast settings">
        <h3 style={{ marginTop: 0 }}>Forecast settings</h3>
        <p style={{ marginBottom: 12, color: token('color.text.subtle') }}>Promise Keeper estimates remaining work from the epic's open child issues, splits it across the people assigned, and adds a delay for each open blocker. The safe date adds a buffer and rounds up to a Friday.</p>
        {([['daysPerIssue', 'Working days per open issue'], ['daysPerPoint', 'Working days per story point'], ['blockerDelay', 'Working days of delay per open blocker']] as const).map(([k, l]) => (
          <label key={k} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
            <span style={{ width: 280 }}>{l}</span>
            <span style={{ width: 90 }}><Textfield aria-label={l} type="number" min={0} max={100} step={0.5} value={draft[k] ?? String(s[k])} onChange={(e: any) => { setDraft({ ...draft, [k]: e.target.value }); setSettingsMsg(''); }} /></span>
          </label>
        ))}
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Toggle id="points" isChecked={draft.usePoints ? draft.usePoints === 'true' : s.usePoints} onChange={() => { setDraft({ ...draft, usePoints: String(!(draft.usePoints ? draft.usePoints === 'true' : s.usePoints)) }); setSettingsMsg(''); }} label="Use story points" /> Use story points when at least 80% of child issues have them</label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
          <Button appearance="primary" isDisabled={!Object.keys(draft).length || Object.values(draft).includes('')} onClick={async () => {
            const ok = await saveSettings({ ...s, ...Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, k === 'usePoints' ? v === 'true' : Number(v)])) }, setSettingsMsg);
            if (ok) setDraft({});
          }}>Save settings</Button>
          {Object.keys(draft).length > 0 && <Button appearance="subtle" onClick={() => setDraft({})}>Discard</Button>}
          {settingsMsg && <span role="status">{settingsMsg}</span>}
        </div>
      </section>

      {seed && <SeedModal steps={data.seed.steps} recreate={seed === 'recreate'} onClose={() => { setSeed(null); reload(true); }} onDone={() => { setSeed(null); goRegister(); }} />}
    </div>
  );
}
