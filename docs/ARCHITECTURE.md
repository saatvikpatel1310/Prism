# Architecture

Prism is a Manifest V3 Chrome extension with no background worker and no
server. One content script does everything, inside the StudentVUE tab, using
the session the student already has.

```mermaid
flowchart LR
  subgraph tab["StudentVUE tab"]
    entry["content/index.ts<br/>decides at document_start"]
    login["login.ts<br/>restyles the district's form"]
    pill["pill.ts<br/>Open Prism button"]
    app["app/ (Preact + Signals)<br/>replaces Home and Grade Book"]
  end
  entry -->|login page| login
  entry -->|other portal pages| pill
  entry -->|Home / Grade Book| app
  app --> client["studentvue/client.ts"]
  client -->|same-origin fetch,<br/>session cookie| sv[("StudentVUE")]
  client --> parse["scrape.ts + normalize.ts"]
  parse --> model["Gradebook model<br/>lib/types.ts"]
  model --> engine["lib/grades.ts<br/>lib/forecast.ts · lib/gpa.ts"]
  engine --> app
  app <--> store[("chrome.storage.local<br/>per portal, per student")]
  popup["popup/"] <--> store
```

## Layers

| Layer | Folder | Knows about | Tested by |
|---|---|---|---|
| Entry and page mods | `src/content` | the DOM of StudentVUE pages | e2e |
| StudentVUE adapter | `src/studentvue` | StudentVUE's endpoints and formats | unit (`html`, `scrape`, `normalize`, `helpers`), contract, e2e |
| Grade engine | `src/lib` | only Prism's own model | unit (`grades`, `forecast`, `gpa`, `format`) |
| App | `src/app` | signals, routes, storage, UI | e2e |

The rule that keeps this maintainable: **nothing outside `src/studentvue`
ever sees a StudentVUE payload.** Everything is normalised into
`Course`/`Assignment`/`Category` (`src/lib/types.ts`) first. When a district
sends something new, the fix lives in one place and gets a unit test.

## 1. Deciding at `document_start`

`content/index.ts` runs before StudentVUE renders anything, and it has to make
its decision synchronously. `chrome.storage` is async and would cost a flash
of StudentVUE, so the few flags it needs (takeover on/off, theme, "browsing
classic") are mirrored into the portal's own `localStorage`/`sessionStorage`
whenever the real settings change (`sync.ts`, `popup.ts`).

On the Home and Grade Book pages it calls `window.stop()`, empties the
document, and lazily imports the app. esbuild turns that `import()` into a
lazily evaluated module inside the single IIFE bundle, so login pages and
classic pages never pay for the app's code. If anything throws during start,
the tab falls back to classic StudentVUE instead of a blank page.

## 2. Talking to StudentVUE

`StudentVueClient` makes the same requests StudentVUE's own Grade Book page
makes, with `credentials: 'include'`:

| Step | Endpoint | What Prism takes from it |
|---|---|---|
| 1 | `Service/RTCommunication.asmx/XMLDoRequest` (`PXP_Get_StudentSummary`) | name, `studentGU`, photo |
| 2 | `PXP2_Gradebook.aspx` | `PXP.GBFocusData` (schools, grading periods), class headers (period, room, teacher email), nav links |
| 3 | `PXP2Communication.asmx/GradebookFocusClassInfo` | the class list for a period, and a `FOCUS_KEY` |
| 4 × N | `PXP2Communication.asmx/LoadControl` | the class-details HTML: a DevExtreme grid `dataSource`, the header grade, the category chart |
| 5 × N | `api/GB/ClientSideData/Transfer` (`GetClassData`) | categories, weights, category totals, rounding, the district's letter scale |

Classes load **one at a time** on purpose: `GetClassData` answers for
whichever class the session opened last, so parallel requests would mix
classes up. Each response is still checked (`classId` must match) and
dropped if it doesn't. Progress is reported after every class so the UI fills
in as it goes.

An expired session doesn't return 401. StudentVUE quietly redirects to the
login page, so the client also treats "the response *is* the login form" as
`AuthError`.

### Reading HTML without a DOM

`studentvue/html.ts` reads the JSON StudentVUE embeds in scripts and
attributes straight from the strings: `sliceBalanced` walks a `{…}`/`[…]`
literal while respecting quoted strings and escapes. This means district
markup is never parsed into the page or executed, and every parser runs
unchanged in Node, which is why the adapter is unit-testable.

## 3. Normalising

Each class has three overlapping sources (the class list entry, the grid HTML,
and the `GetClassData` JSON). `normalize.ts` merges them by gradebook id:

- **Numbers** come from the JSON when it has them, and from the grid's
  `"18.00 / 20.0000"` and `"18 out of 20"` strings otherwise. A JSON score on
  a different `maxValue` is rescaled to the points possible.
- **Status** (`graded`, `missing`, `excused`, `dropped`, `nfg`, `ungraded`)
  comes from flags when present and from the text the student sees otherwise.
- **Category weights** given as fractions (0.4) are scaled to percents (40).
- Work the teacher hid from the portal (`hideInPortal`) is dropped from the
  list. It can still count through category totals (below).

## 4. The grade engine

`lib/grades.ts` is pure. It takes a `Course` and an optional `WhatIf`, and
returns numbers.

**Buckets.** Each category becomes a bucket of earned/possible points. When
StudentVUE reports a category's own totals, those are trusted over Prism's
sum of the visible assignments, because teachers can hide work that still
counts. What-if edits are applied as deltas on top (subtract the original
score, add the new one), so they work even on server totals.

**Weighting.** Weighted classes average each *graded* category by its weight
and divide by the weight actually in play: an empty category's weight is
redistributed, as StudentVUE does. Total-points classes divide earned by
possible.

**Calibration.** `matchesOfficial` checks whether Prism's number rounds to the
one StudentVUE shows (using the district's stated rounding, or as many places
as it displayed). If it does, Prism shows its exact, unrounded grade. If it
doesn't (a rule Prism can't see), Prism shows the official grade and shifts
what-if results by the same small offset, so the *change* a student sees is
still right.

**Solving.** With everything else fixed, a class grade is linear in any one
assignment's score. So "what do I need on this?" needs exactly two
evaluations (a zero and a perfect score) and one line of algebra, and the
answer respects weights, redistribution, rounding and calibration for free.
The same trick powers the Focus page's "keep your B: 78%+" chips.

**History.** StudentVUE keeps no grade history, so `gradeHistory` replays
graded work in date order and records the grade at the end of each day. If
the replay ends slightly off today's official grade, the gap is spread
across the curve so it lands exactly on it.

**Letters.** Cutoffs come from the district's scale when `GetClassData`
publishes a plausible one, otherwise standard or plus/minus. `cutoffFor`
accounts for rounding: with whole-number rounding, an A starts at 89.5.

## 5. State and storage

App state is a set of Preact Signals (`app/state.ts`). Components read
`.value` and re-render when it changes; actions are plain functions.

| Data | Where | Key |
|---|---|---|
| Settings | `chrome.storage.local` | `prism:settings` (global) |
| Cached gradebook | `chrome.storage.local` | `prism:<portal>:<student>:gradebook` |
| "Seen" snapshot | `chrome.storage.local` | `prism:<portal>:<student>:seen:<period>@<start>` |
| GPA overrides, past terms | `chrome.storage.local` | `prism:<portal>:<student>:gpa` |
| What-if changes | memory only | never stored |

`<student>` is an FNV-1a hash of the StudentVUE id, fetched before anything
cached is shown, so siblings sharing a browser never see each other's grades.
Snapshots include the period's start date, so next year's "Semester 1"
starts fresh.

## 6. Testing

- **Unit** (Vitest, Node): the grade engine, forecasts, GPA, formatting, and
  every StudentVUE parser, fed small hand-written fixtures.
- **Contract**: `mock/server.ts` computes each class's official grade
  independently, the way StudentVUE does (hidden work and rounding included).
  Prism, given only what the mock serves, must reproduce it for every class
  in every period.
- **End-to-end** (Playwright): the built extension in real Chromium against
  the mock portal, signing in through the restyled login and exercising every
  page, what-if, the solver, the palette, stealth mode, classic pages, session
  expiry, the popup, and two siblings on one browser.
- **Screenshots** (`npm run screenshots`): the README images are rendered by
  the same harness, so they always show the real extension.
