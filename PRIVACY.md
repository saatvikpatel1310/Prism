# Privacy

Prism is built so that your grades never leave your computer.

**What Prism reads.** The same StudentVUE pages and data your browser already
loads when you open your Grade Book: your classes, assignments, scores,
categories, and your name and photo from your student summary.

**How it reads them.** From inside your StudentVUE tab, using the session
you're already signed into. Requests go only to your district's StudentVUE
server, the same way StudentVUE's own page makes them.

**What Prism never touches.** Your password. On the login page, Prism moves
your district's own username and password fields into its layout. The form
still posts directly to your district, and Prism never reads what you type.

**What Prism stores, and where.** Only in your browser's extension storage on
this computer:

- your settings (theme, decimals, scale, stealth mode…)
- a copy of your last gradebook, so Prism opens instantly
- a record of which grades you've already seen, for "new" badges
- GPA overrides and past terms you typed in yourself

Grade data is stored separately for each student, so siblings sharing a
computer never see each other's grades. What-if changes are kept in memory
only and disappear when you close the tab. **Settings → Clear cache** removes
the cached gradebook; uninstalling Prism removes everything.

**What Prism sends.** Nothing. There are no servers, accounts, analytics,
trackers, ads, or third-party requests. The fonts and icons ship inside the
extension.

**Diagnostics.** If you choose to copy the diagnostics report, it contains
your browser version, the portal path, counts (classes, assignments,
categories) and a request log of page names and status codes. It contains no
names, grades or scores. Nothing is sent unless you paste it somewhere
yourself.

**Permissions.** `storage`, to keep the data above. `activeTab`, so the
toolbar popup can tell whether the current tab is StudentVUE. The content
script runs only on pages whose address contains `PXP2`, StudentVUE's page
prefix.

Questions: open an issue at https://github.com/saatvikpatel1310/Prism.
