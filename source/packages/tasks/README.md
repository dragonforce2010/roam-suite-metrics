# Roam Suite: Tasks

**One task list for your whole graph, a week agenda you can drag tasks onto, and an activity heatmap — for [Roam Research](https://roamresearch.com), ported from three popular Logseq plugins.**

![Tasks: the week agenda](docs/media/hero.webp)

**▶ Watch the 2:40 walkthrough on YouTube** (this extension starts at 1:12): [https://youtu.be/ux15_PK0hUc?t=72](https://youtu.be/ux15_PK0hUc?t=72)

[![Roam Suite walkthrough video](docs/media/video-thumbnail.webp)](https://youtu.be/ux15_PK0hUc?t=72)

[简体中文说明](README.zh-CN.md)

## Why

- **Every TODO in one place.** Native `{{[[TODO]]}}` / `{{[[DONE]]}}` blocks from all pages, filterable by state, page, tag, priority (`[#A]`, `[#B]`, `[#C]`) and text. Tasks stay in their own blocks — nothing is copied or moved.
- **Agenda with drag-to-schedule.** Day or week view, Monday or Sunday first. Drag a task onto a day, or pick a date and press *Schedule*.
- **Activity heatmap.** Blocks created, blocks last edited, or tasks completed per day over 30, 90 or 365 days. Click a day to see what happened.
- **Plain Roam data.** Scheduling writes `scheduled:: [[December 3rd, 2026]]`; completing writes `DONE` plus a `completed::` timestamp. Uninstall and everything still reads as normal Roam.
- **English and 简体中文** interface.

## Install

1. In Roam, open **Roam Depot** from the left sidebar.
2. Search for **Roam Suite: Tasks** and click **Install**.
3. Press `Cmd/Ctrl + P` and type **Roam Suite** to see its commands.

## Using it

### Task list

![Task list](docs/media/list.gif)

1. Run **[Roam Suite] Task list**.
2. Narrow it with the state (*Open / Done / All*), page, tag and priority menus, the *Unscheduled* switch, or the search box.
3. Tick a checkbox to complete a task; untick it to reopen. Click a task's title to open its block, or **Sidebar** to open it on the right.
4. Add a task at the top: text, destination page and an optional date, then **Add task**.

### Agenda

![Agenda with drag-to-schedule](docs/media/agenda.gif)

1. Run **[Roam Suite] Agenda calendar** (or switch to the **Agenda** tab).
2. Pick **Day** or **Week**, move with **Previous / Today / Next**, or jump with the date field.
3. Drag a task from *Unscheduled tasks* (or another day) onto a day. Grab it by its title.
4. Or set the date next to a task and press **Schedule**. Clear the date and press *Schedule* to unschedule it.

A task's date comes from `scheduled::`, then `deadline::`, then the journal page it lives on.

### Activity heatmap

![Activity heatmap](docs/media/heatmap.gif)

Run **[Roam Suite] Activity heatmap**, choose *Created blocks*, *Last edited blocks* or *Completed tasks*, a range, and an end date. Darker squares mean more activity; click one to list its blocks and jump to them.

*Last edited* counts each block's latest edit, not every edit. *Completed* counts DONE tasks that have a `completed::` time; older DONE blocks without one are reported as unknown.

## What it writes

Only when you click: adding a task, ticking/unticking, and scheduling. Each change edits that one block and keeps its text and children. Nothing else is written.

## Credits

The code is original; the behaviour is modelled on these Logseq plugins:

- [logseq-plugin-todo](https://github.com/ahonn/logseq-plugin-todo) by ahonn
- [logseq-plugin-agenda](https://github.com/haydenull/logseq-plugin-agenda) by Hayden Chen
- [logseq-plugin-heatmap](https://github.com/pengx17/logseq-plugin-heatmap) by Peng Xiao

Part of **Roam Suite**: [Navigation](https://github.com/dragonforce2010/roam-suite-navigation) · [Knowledge](https://github.com/dragonforce2010/roam-suite-knowledge) · [Tasks](https://github.com/dragonforce2010/roam-suite-tasks) · [Metrics](https://github.com/dragonforce2010/roam-suite-metrics) · [Graph Health](https://github.com/dragonforce2010/roam-suite-graph-health) · [Audio](https://github.com/dragonforce2010/roam-suite-audio)
