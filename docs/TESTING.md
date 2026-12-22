# Promise Keeper: testing notes

## Requirements
- Jira Cloud. Rovo enabled for the chat steps (judges' sites have it). JSM is optional.
- A browser window at least about 1280 px wide for the Rovo steps: in a narrow window Jira hides Rovo and the app's "Ask Rovo" buttons do nothing.
- Install as an **org admin**: Teamwork Graph scopes need org-admin consent.

## Quick-start (about 5 minutes)
1. Install with the link in the [README](../README.md), approve the scopes, then open **Apps → Promise Keeper**.
2. **Admin** tab → **Load demo data** → Confirm. Eight steps tick off in about a minute, ending in "7/7 in intended state". It creates project **PKDEMO** "Atlas Platform (demo)" with 5 epics, about 45 issues, 4 blocker links, 4 customers and 7 promises. Running it again creates nothing new; it offers **Reset demo promises** instead.
3. **Register** tab: 7 rows. Tiles show open promises, revenue at risk ($450k on a fresh seed), on pace, and the next promise due. **Fix first** ranks the blockers by revenue at risk. Click any row for the detail view: why, ways to make it safe, a talk track to copy, and the history.
4. Open epic **PKDEMO-1 "Single sign-on (SAML/OIDC)"** → apps button under the title → **Customer promises**. It shows "2 customers / $330k depend on this by …", a runway with a pin per customer, evidence chips, and **What if…**.
5. **Check a promise** tab: customer Globex, epic Single sign-on, a date about 8 working days from today → **Not safe**, the projected finish, a Friday safe date, and the competing promises. Click **Log promise for safe date** → it scores On pace.
6. **Rovo Chat** → choose agent *Promise Keeper* → "Can we promise SSO to Globex by [the same date]?" The numbers match step 5 exactly. Then "Log it for the safe date", confirm, and the row appears in the Register.
7. **Call notes:** **Call notes** tab → **Try an example** → **Find promises**. It finds two promises for Globex: SSO (Not safe, with the safe date) and audit log export (Safe), each with a log button. Paste your own notes the same way; Rovo does the same with "Find the promises in my call notes".
8. **Engineering sign-off:** on the SSO epic panel each open promise shows **Awaiting sign-off** with **Accept** and **Can't commit**. Accept one: the Register's Engineering column turns green. If the forecast is already later than the promise (Umbrella Health), it asks you to confirm first. Click Can't commit on another, type a reason, Send: a comment on the epic @mentions the promise owner with the reason. The number of days waiting shows from day 2 and turns amber from day 5.
9. **Customer stakes:** open the issue **Vendor security review** in PKDEMO → **Customer stakes** in the right-hand details. It says the issue blocks the SSO epic, with the dollars and customers, and its Fix-first rank. Open any SSO child issue to see the customers who depend on its epic.
10. **Live slip:** on an open SSO child issue (for example PKDEMO-12), add the link "is blocked by" another open issue. Within about a minute Acme's promise turns **Will miss**, and one comment on the epic @mentions you with the reasons and the new safe date. Running the scan again does not post a duplicate.

## Conversation starters for the agent
- "Can we promise SSO to Globex by [that date]?"
- "What have we promised Acme?"
- "Which promises are at risk?"
- "Log a promise: Initech, audit log export, 20 Jan 2027, $40k"
- "Prep me for my call with Acme."
- "Find the promises in my call notes." (then paste them)

## Optional extras
- **Goal evidence (about 2 min):** link the SSO epic to any goal with the Jira "Goals" field. Post a goal update with status **On track** (At risk adds risk points and turns Acme Will miss before the live-slip step). Open the epic panel → **Refresh**. The goal chip shows the state and links to the goal.
- **Connector:** Atlassian Administration → Apps → (site) → Connected apps → Promise Keeper → View app details → Connections → Connect. Then Admin → **Run scan now**. The health check shows the connector as connected.
- **Delivered:** mark all children of the "Audit log export" epic Done, then Admin → **Run scan now**. The promise turns **Delivered** and a "Promise kept" comment is posted.

## Things that work with nothing connected
No goals, deployments, teams, connector or Rovo? Every screen still works. The chips show neutral "none" states, health checks say **Not set up** rather than error, and the Check tab gives the same verdict as the agent.

## Health checks
Admin → **Run health checks** tests SQL, Jira read/write, JSM, each Teamwork Graph read, and the connector. Each line is OK, Not set up (no data or scope not granted), Warning or Error, with a one-line reason.

## Reset
- Admin → **Delete demo promises** deletes the demo rows from the app database only. The PKDEMO Jira issues stay; delete the project yourself if you want it gone.
- Admin → **Reset demo promises** puts the 7 demo promises back in their intended states.

## Data and privacy
All data stays in your Atlassian site (Forge SQL and storage). No external calls and no LLM calls by the app. The app never deletes Jira data.
