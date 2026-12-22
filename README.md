# Promise Keeper

**Customer promises, linked to delivery.** A Forge app for Jira (Codegeist 2026).

Sales and success teams promise customers dates ("SSO by 20 January"). Engineering tracks the work in Jira epics. Nobody connects the two until the date is missed. Promise Keeper does three things:

1. **Before you promise:** "Can we promise SSO to Globex by 25 Dec?" gives Safe, Tight or Not safe, with the projected finish, a safe date (always a Friday), the evidence, and the other customers who already depend on that epic. You can ask in Rovo Chat or in the app; both give the same numbers.
2. **After you promise:** every promise is re-scored hourly and whenever a child issue or blocker changes. When a promise gets worse, the owner is @mentioned on the epic with the reasons and a talk track to send the customer.
3. **To fix it:** "Ways to make it safe" names the smallest change that works (resolve PKDEMO-46, add 1 person, defer 2 not-started issues). A what-if panel lets you try these levers, and **Fix first** ranks open blockers by the revenue they put at risk across all epics.

![The Promise Keeper register: every promise with its verdict, safe date and revenue at risk](docs/img/register.jpg)

## Install it
**[Install Promise Keeper on your Jira Cloud site](https://developer.atlassian.com/console/install/53adf62d-b1ca-4181-b211-2b74e8991f57?signature=AYABeD6Btl7ENgrNjNkmKcxK5cUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBGa3qWjWgXvvrRD55hJ1dQQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJ0LPIOzb2ggQGq%2BAAIBEIA7iCCA6XcCz%2BgMlmHKmFRfzq9WcUssqRJqrTNs1HM6CPO4GufHQePSrEuw84ROVQZAu3jG0YdrgE5qg28AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEX30vwjZBni8POkLdcHBhlAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMepbZehh9ZnHRNNywAgEQgDsEVNoO3RN%2ByCIu5C6%2Fmz3PmE%2FCQ9n1w9wSOGV8Td99is9U0Lgr%2Bb5KuqxZgwtRWFaBwr896%2FuUG%2BNgzwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAcp7vN22EbbFaQpj1cqMgRQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxfwF2WMWISNedEm6oCARCAO2CPIfC%2BIvd3ou1PGzV7%2FSqYcIQgqKT4sj2WMWDoLVqUXJYGF7AqmWX6nfWtdwQHznj%2Fs5Fiu%2FnNgHclAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPKPifkRNsDk6zpw6LIh3G7%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJkWGX0lsfaaGTV4HQ4PDcWVHIULVUtb1zh37DlENv%2FczE%2F7tnBN5RWmU8fa0bSlldjUUiYxPinoiBrMtJ6hFrwIng%3D&product=jira)**

You need to be an org admin of a Jira Cloud site. The app runs on Atlassian Forge, so there is nothing to download. Rovo and Jira Service Management are optional.

## How to use it (5 steps, with demo data)
1. [Install the app](https://developer.atlassian.com/console/install/53adf62d-b1ca-4181-b211-2b74e8991f57?signature=AYABeD6Btl7ENgrNjNkmKcxK5cUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBGa3qWjWgXvvrRD55hJ1dQQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJ0LPIOzb2ggQGq%2BAAIBEIA7iCCA6XcCz%2BgMlmHKmFRfzq9WcUssqRJqrTNs1HM6CPO4GufHQePSrEuw84ROVQZAu3jG0YdrgE5qg28AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEX30vwjZBni8POkLdcHBhlAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMepbZehh9ZnHRNNywAgEQgDsEVNoO3RN%2ByCIu5C6%2Fmz3PmE%2FCQ9n1w9wSOGV8Td99is9U0Lgr%2Bb5KuqxZgwtRWFaBwr896%2FuUG%2BNgzwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAcp7vN22EbbFaQpj1cqMgRQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxfwF2WMWISNedEm6oCARCAO2CPIfC%2BIvd3ou1PGzV7%2FSqYcIQgqKT4sj2WMWDoLVqUXJYGF7AqmWX6nfWtdwQHznj%2Fs5Fiu%2FnNgHclAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPKPifkRNsDk6zpw6LIh3G7%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJkWGX0lsfaaGTV4HQ4PDcWVHIULVUtb1zh37DlENv%2FczE%2F7tnBN5RWmU8fa0bSlldjUUiYxPinoiBrMtJ6hFrwIng%3D&product=jira) as an **org admin**, approve the scopes, then open **Apps → Promise Keeper**.
2. Admin tab → **Load demo data** → wait about 1 minute for "7/7".
3. Register: see 7 promises, $450k at risk. Open epic **PKDEMO "Single sign-on"** to see the runway panel.
4. **Check a promise** tab: Globex · Single sign-on · a date about 8 working days from today → **Not safe** + safe date. Or ask Rovo Chat → *Promise Keeper*: "Can we promise SSO to Globex by [that date]?"
5. Live slip: on any open SSO child issue, add "is blocked by" another open issue, wait about 1 minute, then refresh the epic: Acme turns **Will miss** and you are @mentioned in a comment.

Full testing notes: [docs/TESTING.md](docs/TESTING.md).

| Engineering's view on the epic | Asking Rovo before you promise |
|---|---|
| ![The Customer promises panel on a Jira epic](docs/img/epic-panel.jpg) | ![The Rovo agent answering whether a date is safe](docs/img/rovo.jpg) |

## What's inside
| Surface | What it does |
|---|---|
| Global page (Register, Check a promise, Call notes, Activity, Admin) | Every promise with its verdict, revenue at risk, Fix-first blockers, filters and grouping. A pre-commit check with a runway and a what-if, plus a **Call notes** tab: paste notes or a transcript and every sentence that names a feature and a date is checked. An engineering sign-off column. An audit trail. Demo data, scan, health checks and forecast settings. |
| Epic panel "Customer promises" | Who depends on this epic and by when, a runway with one pin per customer, evidence chips, forecast drift since the first snapshot, who to ask, the what-if, and **engineering sign-off** (Accept, or Can't commit with a reason that @mentions the promise owner). |
| Issue panel "Customer stakes" (all other issues) | Which customers and dollars ride on this ticket's epic, and whether the ticket blocks promised work (with its Fix-first rank). |
| Rovo agent "Promise Keeper" | Actions `check_commitment`, `log_commitment`, `list_promises_for_customer`. The agent quotes numbers from the actions and never makes them up. It also checks every promise in pasted call notes and preps you for a customer call. |
| Teamwork Graph | Reads goals, goal updates, deployments and teams as evidence. A connector writes customer, deal and document objects. |
| Background | An hourly scan, a Jira event trigger (issue and link changes) feeding a queue, and one alert comment per worsening. |

## How the forecast works
Open child issues are converted into effort (in-progress counts as half; story points are used when at least 80% of issues have them). The effort is divided across the people assigned, and each open blocker adds a delay. The safe date adds a buffer for risk (blockers, unstarted work, goal state, unassigned work) and rounds up to a Friday. The engine is pure TypeScript and covered by unit tests (`src/engine`).

## Data and privacy
All data stays in your Atlassian site (Forge SQL and Forge storage). The app makes no external calls and no LLM calls. Rovo does the conversation; Promise Keeper only supplies numbers. The app never deletes Jira data.

## Scopes
| Scope | Why |
|---|---|
| `read:jira-work`, `write:jira-work` | Read epics, child issues and links. Post alert comments. Create the demo issues. |
| `read:jira-user` | Show owner names and avatars, and @mention owners. |
| `manage:jira-configuration` | Only to create the PKDEMO demo project. |
| `manage:servicedesk-customer`, `read:servicedesk-request` | Use JSM organisations as customers when JSM is installed (optional). |
| `storage:app` | Forge SQL and storage for promises, history and settings. |
| `report:personal-data` | Weekly report of stored account IDs to Atlassian; IDs of closed accounts are removed. |
| `read:graph:*` (issue, project, goal, goal-update, deployment, team, user) | Teamwork Graph evidence: linked goal state, latest production deploy, owning team. |
| `write:object:jira`, `read:object:jira`, `delete:object:jira` | Required by the Teamwork Graph connector module to sync customer, deal and document objects. |

## Run your own copy
You need Node.js 24 and the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/), logged in with `forge login`. On Windows, use PowerShell rather than Git Bash.
```
npm install
npm --prefix static/ui install
npm test                 # engine, parsing, graph mapping, seed scenario
npm run typecheck
forge register           # gives your copy its own app id in manifest.yml
npm run deploy:dev       # builds the UI and deploys to development
forge install
```
Comments in the code that mention `SPEC` or `NOTES` point to internal planning documents that are not in this repository.

## Credits
Made for the Atlassian Codegeist 2026 hackathon, with heavy help from AI coding assistants (Claude Code). The app itself makes no LLM calls.

## Licence
[MIT](LICENSE)
