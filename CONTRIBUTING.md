# Contributing

Prism is a personal project and its code is not open source (see
[LICENSE](LICENSE)), but bug reports and ideas are very welcome.

## Reporting a problem

StudentVUE differs from district to district, so the most useful bug report
says what went wrong and includes the diagnostics report: in Prism, open
**Settings → Diagnostics → Copy report**. It contains no names, grades or
scores. Please don't post screenshots that show real grades.

## Working on Prism

Requires Node 22.18 or newer.

```bash
npm install
npm run dev     # rebuilds dist/ on every change
npm run mock    # a fake StudentVUE at http://127.0.0.1:8787 (any username/password)
```

Load `dist/` as an unpacked extension in `chrome://extensions`, then open the
mock portal. Sign in as `jamie` to get the second demo student.

Before a pull request:

```bash
npm run check      # typecheck, unit tests, build
npm run test:e2e   # the extension in real Chromium against the mock portal
```

Ground rules:

- StudentVUE payloads stay inside `src/studentvue`. Everything else works on
  the model in `src/lib/types.ts`.
- Grade math lives in `src/lib` and comes with a unit test.
- No real student data anywhere: code, tests, fixtures or screenshots. The
  mock portal's students are invented. Add to them in `mock/data.ts`.
- Prism makes no requests to anything but the student's own StudentVUE.
