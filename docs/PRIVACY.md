# Promise Keeper privacy policy

_Last updated: 16 December 2026_

Promise Keeper is a Forge app for Jira Cloud. It runs entirely on Atlassian's Forge platform, inside the Atlassian site where it is installed.

## What the app stores
- **Customer promises** entered by users: customer (organisation) name, what was promised, the linked Jira epic, the promised date, the deal value and type, and optional notes.
- **Atlassian account IDs** of each promise's owner and creator, of the engineer who signed off a promise, of the user behind each history event or check (for example "edited" or "logged"), and of the members of the team linked to a project (cached from Atlassian Teamwork Graph).
- **Forecast history**: scores, verdicts and evidence snapshots computed from Jira issues and Atlassian Teamwork Graph data.
- **App settings**, such as forecast parameters and whether alert comments are on.

Display names and avatars are read from Jira when a screen is shown and are not stored. The app does not store email addresses.

## Where it is stored
All data is stored in Forge-hosted storage (Forge SQL and Forge key-value storage), operated by Atlassian for the site where the app is installed. Nothing is sent outside Atlassian.

## What the app does not do
- It makes no calls to external servers and uses no third-party services.
- It does not use AI or LLM services. The optional Rovo agent is provided by Atlassian; Promise Keeper only supplies numbers to it.
- It does not sell, share or transfer data to anyone.
- It never deletes Jira data.

## What the app writes to Jira
It posts alert comments on epics when a promise's outlook gets worse (admins can turn this off). An admin can also choose to create a demo project. If an admin connects the Teamwork Graph connector, the app writes customer, deal and document objects to the site's Teamwork Graph.

## Removing data
Once a week the app reports the account IDs it stores to Atlassian's personal data reporting API. When Atlassian says an account was closed, the app removes that account ID everywhere it is stored; the promises themselves stay. Uninstalling the app removes its Forge-hosted data according to Atlassian's data retention rules. Admins can delete the demo promises at any time from the app's Admin tab.

## Contact
Questions: see the customer support contact on the app's installation page.
