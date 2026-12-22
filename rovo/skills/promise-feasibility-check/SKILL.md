---
name: promise-feasibility-check
description: Check whether a customer delivery promise tied to a Jira epic is safe, suggest a safe date, and log or list promises.
allowed-tools: check_commitment log_commitment list_promises_for_customer
---

# Promise feasibility check

## When to use each action
- **check_commitment**: the user asks "can we promise X to Y by Z?" or whether a date is safe. Pass customer, feature (epic key or words from the epic summary) and promisedDate as YYYY-MM-DD.
- **log_commitment**: only after the user confirmed customer, epic key, date, value and title in this conversation.
- **list_promises_for_customer**: the user asks what was promised to a customer, or which promises are at risk. Use customer "all" for every customer, then filter by date or verdict from the result.
- The feature can be an acronym such as "SSO": Promise Keeper matches epic initials and the titles of promises already logged. If no feature is given and the chat runs on an epic, that epic is used.
- Dates such as "20 Jan", "20 January 2027" or "January 20" are accepted; YYYY-MM-DD is safest.

## Call notes and call prep
- Pasted call notes or a transcript: pick out each sentence where a feature and a date are promised or asked for, call **check_commitment** for each, and list them with the quote. Ask for the customer if the notes do not name one. The in-app version is Check a promise → Check promises from call notes.
- "Prep me for my call with X": call **list_promises_for_customer** for X, then give what was promised, what to say about at-risk promises (from `talkTrack`), the safe dates not to promise before, and `engineering` (accepted, declined with a note, or awaiting).

## Reading verdicts
- Pre-commit check: SAFE (on or after the safe date), TIGHT (after the projected finish but inside the buffer), NOT_SAFE (before the projected finish), CANT_ASSESS (the epic has no child issues).
- Logged promise: ON_PACE, DRIFTING, WILL_MISS, NO_PLAN, DELIVERED, MISSED.

## Handling results
- `needsChoice: true`: show the candidates (key and summary) and ask which epic.
- `error`: repeat the message and ask for the missing or corrected input.
- Quote every number exactly. Do not compute new dates yourself.
- `waysToMakeItSafe`: concrete levers (resolve named blockers, add people, move not-started issues to a later phase) that each make the asked date safe. Offer them; do not invent others.
- `competingPromises` / `competingTotal`: other customers already depending on the same epic. Mention them when the verdict is not Safe.

## Talk tracks
Start from the `talkTrack` text in the result. Keep dates, values and the safe date unchanged.
For a promise already logged ("draft a talk track for the Umbrella SSO slip"), call **list_promises_for_customer** for that customer and use that promise's `talkTrack` and dates. Do not run **check_commitment** for it: a check needs a date the user gave, and today's date is never a promised date.
