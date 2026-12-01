# Metrics and habit review

Install the built standalone `metrics` Roam extension and run
`[Roam Suite] Metrics and habit review`. The Tasks and Tags extensions do not need
to be installed; their shared pure parsing code is bundled into this artifact.

Define a numeric metric or habit, its unit, daily goal and aggregation. Record
actual values, inspect weekly/monthly charts and tables, and open each source.
Numeric records use ordinary Roam blocks:

```text
metric:: Reading
value:: 30
unit:: min
date:: [[December 1st, 2026]]
source-id:: measurement-123
```

Single-property child blocks are supported. Complete multiline records remain
independent of their parent containers. Code examples are ignored. A source UID
counts once; repeated imports with the same metric name and `source-id` count
the most recently edited record. Separate measurements need separate source IDs.
Missing/invalid values are reported, not converted to zero. Incompatible units
are excluded and identified at the source; no implicit conversion occurs.

Habits use native task blocks with `habit:: Walk`, `#habit/Walk`, or the generic
`#habit-tracker` tag. They share scheduling, completion state and timestamps with
Tasks. Same-name/date habit creation rechecks the current graph to prevent a
stale panel from adding a duplicate. Multiple existing planned tasks are retained
and contribute to the completion ratio; unplanned dates stay missing.

Dates use local civil-day semantics. Sum goals multiply by calendar-day count;
average uses original records rather than averaging daily averages. Latest-value
aggregation follows record date and edit time. A true zero remains zero. Readable
templates are available in the panel.

All graph writes require an explicit record or completion action. Settings and
labels are bilingual. Normal user pages are supported. Unload removes commands
and panels and leaves all graph data intact. Graph-level multi-write transactions
and compare-and-swap are unavailable; concurrent writes remain subject to Roam's
API semantics. Failed completion controls become usable again for retry.

Implementation and real-test status: `docs/acceptance/tasks.md`. Upstream versions
and licenses: `docs/upstreams/tasks.md`.

## Source and build

`extension.js` at the repository root is the artifact Roam Depot loads. It is
built, unminified, from `source/`, which contains this extension's package, the
shared packages it imports, their unit tests and upstream provenance notes
(`source/docs/upstreams/`). To rebuild and compare with `build.json`:

```bash
cd source
npm ci
npx tsc --noEmit
node scripts/build.mjs metrics
shasum -a 256 dist/metrics/extension.js
```
