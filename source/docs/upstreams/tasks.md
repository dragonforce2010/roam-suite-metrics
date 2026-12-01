# Tasks, agenda, activity and metrics provenance

Research date: 2026-12-01. These are pinned source snapshots, not a claim that
historical download counts represent current activity. No upstream code or
dependency is copied into these packages; the implementation independently
adapts the documented behavior to native Roam blocks. Both output packages have
zero additional runtime dependencies.

| Capability | Repository and fixed commit | Branch / version at snapshot | License inspected |
| --- | --- | --- | --- |
| A4 TODO | [ahonn/logseq-plugin-todo](https://github.com/ahonn/logseq-plugin-todo/tree/ee2ca3444cc317723843e356abe74c688c05c7c7) | master; package 1.22.0; HEAD 2025-10-31 | `LICENSE`: MIT, copyright 2022-current |
| A10 Agenda | [haydenull/logseq-plugin-agenda](https://github.com/haydenull/logseq-plugin-agenda/tree/7cffbeeab9e9b074791777a864e3c3ccc49e9e90) | main; 3.13.1; HEAD 2024-06-10 | `LICENSE`: MIT, copyright 2022 Hayden Chen |
| A11 Heatmap | [pengx17/logseq-plugin-heatmap](https://github.com/pengx17/logseq-plugin-heatmap/tree/3d879640283bc92068a35087b89ee6fe6bf6dde7) | master; 2.4.3; HEAD 2023-01-29 | `LICENSE`: MIT, copyright 2021 Peng Xiao |
| B4 Metrics | [dangermccann/logseq-metrics](https://github.com/dangermccann/logseq-metrics/tree/ad9c626aa955eedd9c0c2ab8d1596cfc36050674) | master; 0.22; HEAD 2024-06-30 | `LICENSE`: MIT, copyright 2022 |
| B4 Habits | [benjypng/logseq-trackhabits2-plugin](https://github.com/benjypng/logseq-trackhabits2-plugin/tree/4b80a7a6dd9de505375ade82bdd88268c466e78b) | main; HEAD 2024-04-18 | `LICENSE.md`: MIT, copyright 2021 hkgnp |

## Files and behavior reviewed

- TODO: `src/models/TaskEntity.ts`, `src/state/tasks.ts`, `src/api.ts`,
  `CHANGELOG.md`. Reviewed marker recognition, scheduling priority, page identity,
  filters, source opening, and creation. The 1.22 changelog describes optional
  daily-journal scheduling. The pinned repository has no test files discovered.
  [Issue 59](https://github.com/ahonn/logseq-plugin-todo/issues/59) reports the
  bounded-date filtering problem; our range filter has an explicit inclusive end.
- Agenda: `src/Agenda3/helpers/task.ts`,
  `src/Agenda3/helpers/__tests__/task.test.ts`,
  `src/Agenda3/helpers/__tests__/fullCalendar.test.ts`, `CHANGELOG.md`.
  Reviewed task/day grouping, date boundaries, time handling and source identity.
  The upstream transformation test is commented out, so it is not treated as
  validation of our Roam code. Release 3.13.1 records state-refresh and deadline
  display fixes. [Issue 326](https://github.com/haydenull/logseq-plugin-agenda/issues/326)
  motivates form submission by Enter; [issue 304](https://github.com/haydenull/logseq-plugin-agenda/issues/304)
  requests explicit source navigation. Both are present here.
- Heatmap: `src/Heatmap.tsx`, `src/utils.ts`, `CHANGELOG.md`, package dependencies.
  Upstream counts nonempty blocks in dated journal pages; the requested Roam
  migration deliberately exposes three distinct timestamp-based modes instead.
  Reviewed empty-date filling and date navigation. No pinned tests found.
  [Issue 397](https://github.com/pengx17/logseq-plugin-heatmap/issues/397)
  requests sidebar navigation; individual tasks have an explicit sidebar button.
- Metrics: `data-utils.js` storage, parsing, invalid-value filtering, sorting,
  query and bucket sections; README chart/storage formats and package 0.22.
  No pinned test suite or changelog found. [Issue 25](https://github.com/dangermccann/logseq-metrics/issues/25)
  asks for targets; this implementation has daily targets and period summaries.
  Native Roam attributes replace the upstream JSON storage page and Chart.js
  integration. Numeric zero remains a real value; missing data stays null.
- Habits: `src/helpers/get-all-habits.ts`, `src/components/HabitsTable.tsx`,
  README and package metadata. HEAD fixes duplicate rows. No pinned tests or
  changelog found. [Issue 9](https://github.com/benjypng/logseq-trackhabits2-plugin/issues/9)
  concerns a two-day display; our week/month output always includes the complete
  range, including missing days. Multiple same-day tasks remain visible rather
  than overwriting each other by habit title.

Upstream React, Recoil, Chart.js, date-fns, dayjs, FullCalendar and related package
dependencies were not imported, bundled or vendored. Their licenses therefore
do not flow into these two independently authored packages. The shared runtime
and root build dependency notices remain the main integrator's responsibility.

## Native Roam data contract

`packages/tasks/src/model.ts` is the shared task/date/activity implementation.
`packages/metrics` imports these pure helpers at build time. The B4 artifact
contains the helpers and can run without installing the tasks artifact.

```text
{{[[TODO]]}} Read a chapter #books
scheduled:: [[December 1st, 2026]]

{{[[DONE]]}} Walk #habit-tracker
habit:: Walk
scheduled:: [[December 1st, 2026]]
completed:: 2026-12-01T08:00:00.000Z

metric:: Reading
value:: 30
unit:: min
date:: [[December 1st, 2026]]
source-id:: reading-session-001
```

The displayed multiline examples are single native blocks; attributes can also
be direct child blocks. Inline values take precedence over children. Task dates
fall back from scheduled → deadline → imported Logseq schedule → daily page.
An explicit `scheduled:: none` disables that fallback. No task mirror database
is maintained. A status/schedule change rereads the source and writes one block;
completion state and completion timestamp are updated together. Existing other
text and children survive. Conflicting duplicate inline attributes prevent the
mutation and display a source-resolution error.

Dates use the local calendar day, parsed at noon to avoid midnight/DST rollover.
English Roam daily titles, ISO dates and imported Logseq scheduled dates are
recognized. Activity creation/edit dates use Roam timestamps; edited means
latest edit per block, not a historical event count. Current DONE tasks without
`completed` are reported as unknown, not assigned a fictional completion date.

Metrics match exact units and never convert silently. Explicit `source-id`
deduplicates within the metric name, retaining the most recently edited record
and reporting the excluded duplicate. Independent records without a source ID
use their Roam UID. Goals are daily; sum goals multiply by the full date range.
Average summaries weight original records. Habit actuals are completed/planned
tasks, grouped by scheduled day; missing planned days are null, not failed days.

Imported Logseq recurrence rules, event-duration calendars, Todoist/ICS sync,
arbitrary historical edit events, and Logseq renderer macros are not claimed by
these task/metrics capabilities. Their source code was studied but no unsupported
feature is represented as implemented.
