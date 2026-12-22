import React, { useEffect, useState } from 'react';
import Tabs, { Tab, TabList, TabPanel } from '@atlaskit/tabs';
import { call } from '../api';
import { Activity } from './Activity';
import { Admin } from './Admin';
import { CallNotes } from './CallNotes';
import { CheckPromise } from './CheckPromise';
import { Register } from './Register';

/** SPEC 4.1 global page: Register, Check a promise, Activity, Admin (Jira admins only). */
export function GlobalApp() {
  const [isAdmin, setAdmin] = useState(false);
  const [tab, setTab] = useState(0);
  const [visits, setVisits] = useState(0); // Register, Activity and Admin refetch on each tab change and keep their filters
  useEffect(() => { call('getAdminStatus').then((r: any) => setAdmin(!!r.isAdmin), () => setAdmin(false)); }, []);
  return (
    <div style={{ padding: '8px 4px' }}>
      <Tabs id="pk-tabs" selected={tab} onChange={(i) => { setTab(i); setVisits((k) => k + 1); }}>
        <TabList>
          <Tab>Register</Tab><Tab>Check a promise</Tab><Tab>Call notes</Tab><Tab>Activity</Tab>{isAdmin ? <Tab>Admin</Tab> : <></>}
        </TabList>
        <TabPanel><div style={{ width: '100%' }}><Register visit={visits} isAdmin={isAdmin} goAdmin={() => setTab(4)} /></div></TabPanel>
        <TabPanel><div style={{ width: '100%' }}><CheckPromise /></div></TabPanel>
        <TabPanel><div style={{ width: '100%' }}><CallNotes /></div></TabPanel>
        <TabPanel><div style={{ width: '100%' }}><Activity visit={visits} /></div></TabPanel>
        {isAdmin ? <TabPanel><div style={{ width: '100%' }}><Admin visit={visits} goRegister={() => { setTab(0); setVisits((k) => k + 1); }} /></div></TabPanel> : <></>}
      </Tabs>
    </div>
  );
}
