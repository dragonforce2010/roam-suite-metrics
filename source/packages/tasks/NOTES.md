# Tasks, agenda and activity

Install the built `tasks` Roam extension, then use these command-palette entries:

- `[Roam Suite] Task list`: aggregate, filter, create, complete/reopen and open
  source blocks. Filters include state, page, tag, priority and text.
- `[Roam Suite] Agenda calendar`: day/week navigation and date/drag scheduling.
- `[Roam Suite] Activity heatmap`: created, last-edited or completed activity.

Tasks stay in their original Roam blocks. Native `{{[[TODO]]}}`/`{{[[DONE]]}}`
and imported leading TODO/DONE/DOING/NOW/LATER/WAITING markers are recognized.
Only a marker at the beginning of the first line creates a task. Every source
UID counts once. Tags use the same pure reference parser as the Tags extension,
excluding code, escaped hashtags and Markdown URL fragments.

Scheduling writes `scheduled:: [[Roam date title]]`; clearing it writes
`scheduled:: none`. Explicit scheduled metadata takes precedence over deadline
and daily-page dates, including explicit `none` or malformed values. A native
single-property child block can supply metadata; a nested task or multiline
record keeps its own attributes. Existing text and child blocks are preserved.
Duplicate inline metadata prevents mutation until resolved. Metadata-looking
examples inside fenced code are ignored and never overwritten.

Completing writes native DONE and an ISO `completed::` timestamp; reopening
writes TODO and `completed:: none`. Reapplying the current state or schedule does
not perform an unnecessary update. Completion activity requires a valid zoned
timestamp; legacy DONE blocks without one are reported as unknown. Last-edited
activity counts each block's latest timestamp, not its edit history. Calendar
calculations use local civil dates and support ISO and English Roam date titles.

The extension reads data when a panel opens or refreshes. It writes only on
explicit add, completion or scheduling actions. Controls are bilingual. Unload
removes its commands and panels; it never deletes task data. Normal user pages
are supported, with no test-fixture restriction.

Source reads happen just before mutation. Roam's adapter has no compare-and-swap,
so edits between that read and write remain subject to Roam's concurrency
semantics. The source module for reference parsing is bundled into this artifact;
the separate Tags extension need not be installed.

Implementation and real-test status: `docs/acceptance/tasks.md`. Upstream versions
and licenses: `docs/upstreams/tasks.md`. An implementation or unit-test result is
not evidence of completed browser acceptance.
