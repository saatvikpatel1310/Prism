<img src="public/icons/icon128.png" alt="Prism logo: a beam of light entering a prism and leaving as a spectrum" width="88">

# Prism for StudentVUE

**StudentVUE in full color.**

A Chrome extension that turns StudentVUE's Grade Book into a real grade app: your exact grade instead of a rounded one, what-if mode, the score you need on the next test or the final, a ranked list of what to do next, GPA, and trends.
It runs entirely in your browser, from the StudentVUE account you're already signed into. No servers, no accounts, and it never sees your password.

<a href="docs/images/overview.png"><img src="docs/images/overview.png" alt="Prism's overview: a greeting, a 'since your last visit' card showing two new grades, a weighted GPA of 3.67 with a bar for every class, and tiles for new grades, missing work, upcoming work and the best next move"></a>

<sub>Every screenshot here is the real extension running against the [mock portal](#try-it-without-studentvue), with an invented student.</sub>

## Why

StudentVUE shows a student a rounded percentage, a letter, and a long list of assignments. The questions students actually have aren't answered anywhere:
*What's my exact grade? What do I need on Friday's test to keep my B? Which missing assignment should I turn in first? What happens to my GPA if I pull Chemistry up to an A?*

Prism answers all of them, on top of the data StudentVUE already sends to your browser.

## What it does

**See exactly where you stand**
Exact grades to the decimal, with StudentVUE's rounded number alongside · how far you are from the next letter and how much cushion you have above the last · a grade-over-time chart rebuilt from your graded work · every category's weight, score and share of the grade · how much each assignment moved your grade · a "since your last visit" summary and **New** badges on fresh grades

**Try anything**
What-if mode on any class (`W`): change a score, add a hypothetical assignment, drop one, or reweight a category, and watch the grade, the letter and the GPA update live · nothing you try is saved or sent to StudentVUE

**Know what to do next**
"What do I need?" for the next assignment in any category, for the final exam, or for an average on everything that's left · a **Focus** page ranking missing work by how much it's worth, upcoming work by the score each one needs, and classes sitting on a cutoff · the possible range for every class, from a zero to a perfect score on what's still ungraded

**Plan your GPA**
Weighted and unweighted GPA with course levels detected from class names (Honors, AP, IB, dual enrollment, and non-academic periods left out) · per-class letter, level and credit overrides · past terms for a cumulative estimate · every rule (plus/minus, A+ = 4.3, level bonuses) is a setting

**Make it yours**
Light and dark themes · stealth mode that blurs every grade until you hover (`.`) · a command palette (`Ctrl K`) · your district's own letter scale when StudentVUE publishes it · a restyled login page that keeps your district's real form · one click back to classic StudentVUE for attendance, schedules and documents

### What-if, live

<a href="docs/images/whatif.png"><img src="docs/images/whatif.png" alt="What-if mode on AP Biology: a banner reads 87.00% → 88.04% (+1.04). The ungraded Unit 4 Test has 96 typed in and is marked Edited, with +1.04 in its impact column. A freshly posted homework carries a New badge."></a>

**Type a score and the whole page answers.** The banner, the ring, the category bars and each row's impact column all recompute on every keystroke. Accepts `45`, `45/50` or `90%`.

### Focus

<a href="docs/images/focus.png"><img src="docs/images/focus.png" alt="The Focus page. 'Turn these in' lists three missing assignments with what each is worth: +8.33% for an LEQ draft that would take AP World History from C- to B-. 'Coming up' shows chips like 'Keep A: 39%+' and 'Keep B: 73%+' on posted assignments."></a>

**The moves that change your grades the most, ranked.** Missing work is sorted by how much it's worth (at full and half credit), and every posted assignment shows the score that keeps your letter and the score that reaches the next one. **Try it** opens the class in what-if mode with that score filled in.

### A class, up close

<a href="docs/images/course-light.png"><img src="docs/images/course-light.png" alt="Honors English 10 in the light theme: a ring showing 94.46% A, cushion above B of 4.51%, StudentVUE shows A · 94.5%, a possible range from 71.5 to 96.0, and a grade-over-time chart."></a>

**Exact, then explained.** "That's your exact grade. StudentVUE rounds it to 94.5%." The possible range marks the letter cutoffs between your worst and best case.

### GPA, phones, and the login page

<a href="docs/images/gpa.png"><img src="docs/images/gpa.png" alt="The GPA page: weighted 3.67, unweighted 3.17, and a table of classes with letter, level, credits and grade points, each editable." width="49%"></a> <a href="docs/images/login.png"><img src="docs/images/login.png" alt="The restyled login page: a prism splitting a beam into a spectrum beside a 'Sign in to StudentVUE' card with the district's name." width="49%"></a>

<a href="docs/images/mobile.png"><img src="docs/images/mobile.png" alt="Prism on two phone screens: the overview with the 'since your last visit' card and GPA, and Precalculus at 81.94% B with its possible range." width="60%"></a>

## Install

### From a release

1. Download `prism-<version>.zip` from [Releases](https://github.com/saatvikpatel1310/Prism/releases) and unzip it into a folder you'll keep.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose the unzipped folder.
3. Sign in to your district's StudentVUE. Prism opens by itself.

To update, unzip the new version over the old folder and click the reload icon on Prism's card in `chrome://extensions`.

### From source

```bash
git clone https://github.com/saatvikpatel1310/Prism.git
cd Prism
npm install
npm run build        # outputs dist/
```

Then load `dist/` as an unpacked extension. Requires Node 22.18+.

### Try it without StudentVUE

```bash
npm run mock         # a fake StudentVUE at http://127.0.0.1:8787
```

Open `http://127.0.0.1:8787` with the extension loaded and sign in with any username and password (use `jamie` for the second demo student). The mock speaks the same endpoints and formats as a real portal, so everything works.

### Shortcuts

| Key | Action |
|---|---|
| `Ctrl` `K` or `/` | Jump to any class or action |
| `1`–`9` | Open a class |
| `W` | What-if mode (on a class) |
| `F` / `G` | Focus page / GPA page |
| `R` | Refresh grades |
| `.` | Stealth mode |
| `Esc` | Leave a field, close a dialog, or go back to the overview |
| `?` | All shortcuts |

## Under the hood

StudentVUE has no public API, so Prism works from the same requests StudentVUE's own Grade Book page makes, with the session already in the tab.

```mermaid
flowchart LR
  entry["Content script<br/>document_start"] -->|Home / Grade Book| app["App<br/>Preact + Signals"]
  entry -->|login page| login["Login reskin"]
  entry -->|other pages| pill["Open Prism pill"]
  app --> client["StudentVUE client"]
  client -->|same-origin fetch| sv[("StudentVUE")]
  client --> norm["Scrape + normalise"]
  norm --> engine["Grade engine<br/>pure TypeScript"]
  engine --> app
  app <--> store[("chrome.storage<br/>per student")]
```

A few problems worth solving along the way:

- **Reading a portal that has no API.** Grades arrive as JSON embedded in ASP.NET pages, DevExtreme grid scripts and HTML attributes. Prism reads those strings directly with a small balanced-literal scanner instead of parsing district markup into a DOM, so nothing from the district ever executes and every parser runs in Node under test.
- **Exact grades without guessing.** Prism recomputes each grade from categories and assignments, then checks that its number rounds to the one StudentVUE shows. If it does, you see the exact value. If it doesn't (a district rule Prism can't see), you see the official grade, and what-if results are shifted by the same offset so the change is still right.
- **"What do I need?" in two evaluations.** With everything else fixed, a grade is linear in any one score. Evaluating a zero and a perfect score pins down the exact answer, including category weights, empty-category redistribution, rounding and any what-if edits already made.
- **Work you can't see still counts.** Teachers can hide assignments from the portal that still count. Prism trusts StudentVUE's category totals over its own sum of the visible work, and applies what-if edits as deltas on top.
- **A grade history that doesn't exist.** StudentVUE keeps none, so Prism replays graded work day by day and bends the curve onto today's official grade.
- **No flash of StudentVUE.** The decision to take over a page is made synchronously at `document_start`, from flags mirrored into the portal's own storage, because `chrome.storage` is async. The app itself loads lazily, so other pages never pay for it.
- **One answer per class.** `GetClassData` answers for whichever class the session opened last, so classes load in sequence, each response is checked against its class id, and the overview fills in as they arrive.
- **Siblings on one computer.** Cached grades are keyed by a hash of the signed-in student's id, which is fetched before anything cached is shown.

The full tour is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quality

| | |
|---|---|
| **100 unit tests** (Vitest) | the grade engine, forecasts, GPA, formatting, and every StudentVUE parser |
| **14 contract tests** | a mock portal computes each class's official grade independently; Prism must reproduce it for every class in every period |
| **14 end-to-end tests** (Playwright) | the built extension in real Chromium against the mock portal: login, every page, what-if, the solver, the palette, stealth mode, session expiry, the popup, and two siblings sharing a browser |
| **Strict TypeScript** | `strict`, `noUnusedLocals`, `noUnusedParameters`, no `any` in the app |
| **CI** | every push runs the typecheck, unit tests, build and e2e suite; tags publish a release zip |

```bash
npm run check        # typecheck + unit tests + build
npm run test:e2e     # end-to-end in Chromium
npm run screenshots  # regenerate the images in this README
```

## Project structure

```
src/
  content/        entry at document_start, login reskin, Open Prism pill
  studentvue/     client, HTML/JSON readers, scrapers, normalisation (the only code that knows StudentVUE)
  lib/            grade engine, forecasts, GPA, formatting: pure and unit-tested
  app/
    state.ts      signals, settings, per-student storage keys
    sync.ts       loading, caching, "seen" snapshots, session watch
    whatif.ts     what-if actions (memory only)
    components/   ring, charts, range bar, icons
    pages/        overview, class page, Focus, GPA, settings
    shell/        sidebar, top bar, command palette, shortcuts
  popup/          toolbar popup
  styles/         the design system, in cascade order
mock/             a fake StudentVUE portal with invented students
tests/
  unit/           Vitest, including the contract test against the mock
  e2e/            Playwright harness, feature suite, screenshot generator
docs/             architecture guide and README images
```

## Privacy

Prism has no servers, accounts, analytics or third-party requests. It reads your grades from your own StudentVUE session, stores a cache only in your browser (separately for each student), keeps what-if changes in memory only, and never reads your password: on the login page it moves your district's own fields, so the form still posts straight to your district. Details are in [PRIVACY.md](PRIVACY.md).

## Roadmap

- [ ] Chrome Web Store listing
- [ ] Edge and Firefox builds
- [ ] Switching between children for ParentVUE accounts
- [ ] Optional on-device alerts when a new grade is posted
- [ ] Export a class or the whole term as CSV or PDF

## Contributing

Bug reports are the most useful contribution, since every district's StudentVUE is a little different. See [CONTRIBUTING.md](CONTRIBUTING.md), and include the diagnostics report from **Settings → Diagnostics** (it holds no names or grades).

## License

Copyright © 2026 Saatvik Patel. All rights reserved. The source is published for viewing; see [LICENSE](LICENSE) for what is and isn't permitted. Bundled third-party components (Preact, Preact Signals, the Geist and Instrument Serif typefaces) keep their own licenses, listed in [NOTICE](NOTICE).

Prism is an independent project and is not affiliated with or endorsed by Edupoint. StudentVUE and ParentVUE are trademarks of Edupoint Educational Systems.
