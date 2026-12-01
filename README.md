# Roam Suite: Metrics

**Track numbers and habits in ordinary Roam blocks and review them as weekly or monthly charts — for [Roam Research](https://roamresearch.com), ported from two popular Logseq plugins.**

![Metrics: a week of focus time against a daily goal](docs/media/hero.webp)

**▶ Watch the 2:40 walkthrough on YouTube** (this extension starts at 1:42): [https://youtu.be/ux15_PK0hUc?t=102](https://youtu.be/ux15_PK0hUc?t=102)

[![Roam Suite walkthrough video](docs/media/video-thumbnail.webp)](https://youtu.be/ux15_PK0hUc?t=102)

[简体中文说明](README.zh-CN.md)

## Why

- **Your data stays readable.** A measurement is a normal block with `metric::`, `value::`, `unit::` and `date::` attributes; a habit is a normal TODO. No hidden storage.
- **Goals that add up correctly.** Sum, average or latest value per metric; daily goals scale with the number of days in the week or month.
- **Honest charts.** A missing day shows as "—", never as zero. A real zero stays zero. Values in the wrong unit and invalid numbers are flagged with a link to the block, not silently converted.
- **Habits share Tasks.** Habit days are TODO/DONE blocks with `habit::`, so they show up in the task list and agenda too (the Tasks extension is optional).
- **English and 简体中文** interface.

## Install

1. In Roam, open **Roam Depot** from the left sidebar.
2. Search for **Roam Suite: Metrics** and click **Install**.
3. Press `Cmd/Ctrl + P` and run **[Roam Suite] Metrics and habit review**.

## Using it

### Define a metric and review it

![Define a metric and see the week](docs/media/define.gif)

1. Open **[Roam Suite] Metrics and habit review**.
2. Under *Define metrics, units and daily goals*, enter a **Name** (e.g. `Focus`), pick **Numeric metric**, a **Unit** (`min`, `km`, …), a **Daily goal** and an **Aggregation** (*Sum*, *Average* or *Latest*), then **Save definition**.
3. Pick the metric at the top, choose **Weekly trend** or **Monthly trend**, and move with **Previous / Next** or the date field.
4. The chart shows each day against the goal line; the table lists every day with its source blocks (click the count to open them).

Two definitions are included to start: *Reading (min)* and *Walk (habit)*.

### Record values

Type a number in **Actual value**, pick the date and destination page, and click **Record actual value**. Or write the block yourself anywhere:

```text
metric:: Focus
value:: 95
unit:: min
date:: [[December 1st, 2026]]
```

Add `source-id:: <id>` when importing from another tool: re-imports with the same id count once.

### Habits

![Habit completion by month](docs/media/habit.gif)

Choose a habit (e.g. *Walk · Habit*). The chart shows the completion ratio of planned days; a day with no planned habit task stays empty. **Add habit task for date** creates the day's task:

```text
{{[[TODO]]}} Walk #habit-tracker
habit:: Walk
scheduled:: [[December 1st, 2026]]
```

Tick it when done (here, in the Tasks extension, or in the page).

## What it writes

Only **Record actual value** (a new block) and habit completion. Definitions are saved in the extension's own settings.

## Credits

The code is original; the behaviour is modelled on these Logseq plugins:

- [logseq-metrics](https://github.com/dangermccann/logseq-metrics) by dangermccann
- [logseq-trackhabits2-plugin](https://github.com/benjypng/logseq-trackhabits2-plugin) by benjypng

Part of **Roam Suite**: [Navigation](https://github.com/dragonforce2010/roam-suite-navigation) · [Knowledge](https://github.com/dragonforce2010/roam-suite-knowledge) · [Tasks](https://github.com/dragonforce2010/roam-suite-tasks) · [Metrics](https://github.com/dragonforce2010/roam-suite-metrics) · [Graph Health](https://github.com/dragonforce2010/roam-suite-graph-health) · [Audio](https://github.com/dragonforce2010/roam-suite-audio)

## Build from source

Roam Depot runs `build.sh` at the repository root, which builds the unminified
`extension.js` from `source/` (this extension's package, the shared packages it imports,
their unit tests and upstream provenance in `source/docs/upstreams/`). To reproduce:

```bash
./build.sh
shasum -a 256 extension.js   # matches sha256 in build.json
```
