import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import '@atlaskit/css-reset';
import { GlobalApp } from './global/App';
import { EpicPanel } from './panel/EpicPanel';
import { IssueStakes } from './panel/IssueStakes';
import { Loading } from './components/ui';

/** One bundle for the global page, the epic panel and the issue stakes panel; the module key picks the screen. */
function Root() {
  const [ctx, setCtx] = useState<any>(null);
  useEffect(() => { view.theme.enable(); view.getContext().then(setCtx); }, []);
  if (!ctx) return <Loading />;
  if (ctx.moduleKey === 'pk-epic-panel') return <EpicPanel epicKey={ctx.extension.issue.key} />;
  if (ctx.moduleKey === 'pk-issue-stakes') return <IssueStakes issueKey={ctx.extension.issue.key} />;
  return <GlobalApp />;
}

createRoot(document.getElementById('root')!).render(<Root />);
