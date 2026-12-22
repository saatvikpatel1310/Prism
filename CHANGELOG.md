# Changelog

## 1.2.0 · 2026-12-22

Prism's source is now public: rebuilt as strict TypeScript modules with a
test suite, a mock StudentVUE portal, and CI.

### Fixed

- **Privacy:** cached grades, "seen" snapshots and GPA data are now kept per
  student. Before, a sibling signing in to the same district on the same
  browser briefly saw the other student's cached grades.
- "New since your last visit" no longer flags every grade when a new school
  year reuses last year's period names.
- Escape now leaves a text field. After typing a what-if score, every
  single-key shortcut used to be swallowed until you clicked elsewhere.
- The command palette no longer drops the first key typed right after
  Ctrl+K, and short searches no longer match almost every command.
- Class headers match by numeric id, so period, room and teacher email no
  longer go missing when a district sends ids as strings.
- The GPA table shows grade points with two decimals throughout.
- On phones, the top bar no longer truncates the page title and the period
  picker.
- Range-bar cutoff labels no longer collide on narrow bars.
- The release zip uses forward-slash paths, so it unpacks correctly on every
  OS, and now includes the licence notices for Preact and the fonts.

## 1.1.0 · 2026-12-09

### Added

- **Focus** page: missing work ranked by how much each is worth, the score
  needed on every posted assignment to keep or raise your letter, classes
  sitting on a cutoff, and where each class could land.
- "Possible range" on every class: the grade after a zero and after a
  perfect score on everything still ungraded.
- "What's left" in the calculator: your grade if you average a given score on
  the rest of the posted work.
- "Since your last visit" digest and a "best next move" tile on the overview.
- What-if grades can count toward the GPA.
- Expandable assignment details, a welcome card, and a keyboard shortcuts
  sheet (`?`), plus `F` for Focus and `G` for GPA.

## 1.0.0 · 2026-12-08

First release: exact decimal grades, what-if mode, the score you need on the
next test or the final, GPA (weighted and unweighted), grade trends, new grade
badges, a command palette, stealth mode, light and dark themes, and a restyled
login page.
