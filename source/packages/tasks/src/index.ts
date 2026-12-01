import { definePlugin } from '../../core/src/index.ts';
import type { GraphBlock, PluginContext } from '../../core/src/types.ts';
import { activityDays, addDays, blockLabel, completeTask, dateKey, filterTasks, localDate, parseDate, readTasks, scheduleTask, weekStart } from './model.ts';
import type { ActivityMode, Task, TaskFilter } from './model.ts';

type View = 'tasks' | 'agenda' | 'heatmap';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
  const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node;
};
function button(label: string, action: () => void): HTMLButtonElement {
  const node = el('button', label); node.type = 'button'; node.onclick = action; return node;
}
function field(label: string, control: HTMLElement): HTMLLabelElement {
  const node = el('label', label); node.append(control); return node;
}
function select(items: [string, string][], value: string): HTMLSelectElement {
  const node = el('select');
  for (const [key, label] of items) { const option = el('option', label); option.value = key; node.append(option); }
  node.value = value; return node;
}

export function openTaskPanel(ctx: PluginContext, initial: View = 'tasks'): void {
  const t = ctx.t;
  ctx.openPanel('任务、日程与热力图', 'Tasks, agenda and activity', (body, close) => {
    let active = true, loading = false, generation = 0;
    let blocks: GraphBlock[] = [], tasks: Task[] = [], view = initial;
    let date = dateKey(new Date()), period = 'week', firstDay: 0 | 1 = ctx.storage.get('weekStart', 1);
    let mode: ActivityMode = 'created', range = 90, end = date, selectedDay = date, limit = 100;
    const filter: TaskFilter = { state: 'open' };
    const nav = el('div'); nav.className = 'row';
    const status = el('p'); status.role = 'status'; status.setAttribute('aria-live', 'polite');
    const surface = el('div'); surface.dataset.testid = 'task-surface';
    body.append(nav, status, surface);

    function fail(error: unknown) {
      const detail = error instanceof Error ? error.message : String(error);
      const known: Record<string, [string, string]> = {
        'The source is no longer a task': ['来源块已不再是任务。', 'The source is no longer a task.'],
        'The source task no longer exists': ['来源任务已不存在。', 'The source task no longer exists.'],
        'Invalid schedule date': ['排程日期无效。', 'Invalid schedule date.'],
        'Invalid attribute': ['任务属性格式无效。', 'Invalid task attribute.'],
        'Close the code fence before adding task metadata': ['请先闭合代码块，再修改任务属性。', 'Close the code fence before editing task metadata.'],
      };
      const duplicate = /^Duplicate ([\w-]+) attributes/.exec(detail);
      const message = known[detail] ? t(...known[detail]) : duplicate ? t(`属性 ${duplicate[1]} 重复，请先在来源块中处理。`, `Duplicate ${duplicate[1]} attributes; resolve them in the source block first.`)
        : typeof error === 'string' ? error : t('请检查来源数据、权限与连接后重试。', 'Check source data, permissions and connectivity, then retry.');
      status.className = 'error'; status.textContent = `${t('操作失败：', 'Action failed: ')}${message}`;
    }
    async function reload() {
      const mine = ++generation;
      status.className = ''; status.textContent = t('读取 Roam 任务…', 'Reading Roam tasks…'); loading = true;
      try {
        const fetched = await ctx.roam.allBlocks();
        if (!active || mine !== generation) return;
        blocks = fetched; tasks = readTasks(blocks); loading = false;
        status.textContent = t(`已读取 ${tasks.length} 项任务。`, `Loaded ${tasks.length} tasks.`); render();
      } catch (error) { if (active && mine === generation) { loading = false; fail(error); } }
    }
    async function run(action: () => Promise<void>) {
      if (loading) return;
      loading = true; surface.setAttribute('aria-busy', 'true');
      try { await action(); if (active) { loading = false; await reload(); } }
      catch (error) { if (active) { loading = false; fail(error); } }
      finally { surface.removeAttribute('aria-busy'); }
    }
    function source(uid: string, sidebar = false) {
      close(); void ctx.roam.open(uid, sidebar).catch(error => ctx.notice('无法打开来源块。', String(error), true));
    }
    function renderNav() {
      nav.replaceChildren();
      for (const [key, zh, en] of [['tasks', '任务', 'Tasks'], ['agenda', '日程', 'Agenda'], ['heatmap', '热力图', 'Heatmap']] as const) {
        const tab = button(t(zh, en), () => { view = key; render(); });
        tab.setAttribute('aria-pressed', String(view === key)); nav.append(tab);
      }
      nav.append(button(t('刷新图谱数据', 'Refresh graph data'), () => { void reload(); }));
    }
    function taskRow(task: Task, draggable = false): HTMLElement {
      const row = el('div'); row.className = 'row'; row.dataset.taskUid = task.uid;
      row.style.cssText = 'border-bottom:1px solid #8a9b9b44;padding:8px 0;align-items:start';
      const done = el('input'); done.type = 'checkbox'; done.checked = task.done;
      done.setAttribute('aria-label', task.done ? t(`重新打开 ${task.title}`, `Reopen ${task.title}`) : t(`完成 ${task.title}`, `Complete ${task.title}`));
      done.onchange = () => { const checked = done.checked; done.disabled = true; void run(() => completeTask(ctx.roam, task.uid, checked)).finally(() => { done.disabled = false; done.checked = task.done; }); };
      const main = el('div'); main.style.cssText = 'flex:1;min-width:150px;overflow-wrap:anywhere';
      const title = button(task.title || t('无标题任务', 'Untitled task'), () => source(task.uid));
      title.style.textAlign = 'left'; if (task.done) title.style.textDecoration = 'line-through';
      const meta = el('div', `${task.state} · ${task.pageTitle ?? task.uid}${task.priority ? ` · ${task.priority}` : ''}`); meta.className = 'muted';
      main.append(title, meta);
      const day = el('input'); day.type = 'date'; day.value = task.date ?? ''; day.setAttribute('aria-label', t('安排日期', 'Schedule date'));
      const setDate = button(t('排程', 'Schedule'), () => {
        if (day.value && !parseDate(day.value)) { fail(t('日期无效', 'Invalid date')); return; }
        void run(() => scheduleTask(ctx.roam, task.uid, day.value || undefined));
      });
      const sidebar = button(t('侧栏', 'Sidebar'), () => source(task.uid, true));
      row.append(done, main, day, setDate, sidebar);
      if (draggable) {
        row.draggable = true;
        row.ondragstart = event => { event.dataTransfer?.setData('application/x-roam-suite-task', task.uid); if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'; };
      }
      return row;
    }
    function creationForm(defaultDate?: string): HTMLElement {
      const form = el('form'); form.className = 'row';
      const text = el('input'); text.required = true; text.placeholder = t('新增任务内容', 'New task'); text.setAttribute('aria-label', t('新增任务内容', 'New task'));
      text.style.flex = '2'; text.maxLength = 10000;
      const page = el('input'); page.value = ctx.roam.todayTitle(); page.required = true; page.setAttribute('aria-label', t('目标页面', 'Destination page'));
      const scheduled = el('input'); scheduled.type = 'date'; scheduled.value = defaultDate ?? ''; scheduled.setAttribute('aria-label', t('新任务日期', 'New task date'));
      const submit = el('button', t('新增任务', 'Add task')); submit.type = 'submit';
      form.append(text, field(t('页面', 'Page'), page), scheduled, submit);
      form.onsubmit = event => {
        event.preventDefault(); const content = text.value.trim(), destination = page.value.trim(), value = scheduled.value;
        if (!content || !destination || value && !parseDate(value)) { fail(t('请填写任务、页面和有效日期。', 'Enter a task, page and valid date.')); return; }
        submit.disabled = true;
        void run(async () => {
          const target = await ctx.roam.ensurePage(destination);
          const schedule = value ? `\nscheduled:: [[${ctx.roam.todayTitle(localDate(value))}]]` : '';
          await ctx.roam.createBlock(target.uid, `{{[[TODO]]}} ${content}${schedule}`);
        }).finally(() => { submit.disabled = false; });
      };
      return form;
    }
    function renderTasks() {
      const controls = el('div'); controls.className = 'row';
      const state = select([['open', t('未完成', 'Open')], ['done', t('已完成', 'Done')], ['all', t('全部状态', 'All states')]], filter.state ?? 'open');
      const query = el('input'); query.type = 'search'; query.placeholder = t('搜索任务或页面', 'Search tasks or pages'); query.setAttribute('aria-label', query.placeholder); query.value = filter.query ?? '';
      const pages = [...new Set(tasks.map(task => task.pageTitle).filter((name): name is string => Boolean(name)))].sort();
      const page = select([['', t('全部页面', 'All pages')], ...pages.map(name => [name, name] as [string, string])], filter.page ?? '');
      const tags = [...new Set(tasks.flatMap(task => task.tags))].sort();
      const tag = select([['', t('全部标签', 'All tags')], ...tags.map(name => [name, name] as [string, string])], filter.tag ?? '');
      const priority = select([['', t('全部优先级', 'All priorities')], ['A', 'A'], ['B', 'B'], ['C', 'C']], filter.priority ?? '');
      const unscheduled = el('input'); unscheduled.type = 'checkbox'; unscheduled.checked = Boolean(filter.unscheduled);
      controls.append(state, query, page, tag, priority, field(t('未排程', 'Unscheduled'), unscheduled));
      const list = el('div'); list.dataset.testid = 'task-list';
      function draw() {
        const result = filterTasks(tasks, filter); list.replaceChildren(el('p', t(`${result.length} 项任务`, `${result.length} tasks`)));
        for (const task of result.slice(0, limit)) list.append(taskRow(task));
        if (!result.length) list.append(el('p', t('没有符合筛选条件的任务。', 'No tasks match the filters.')));
        if (result.length > limit) list.append(button(t('再显示 100 项', 'Show 100 more'), () => { limit += 100; draw(); }));
      }
      state.onchange = () => { filter.state = state.value as TaskFilter['state']; limit = 100; draw(); };
      query.oninput = () => { filter.query = query.value; limit = 100; draw(); };
      page.onchange = () => { filter.page = page.value; limit = 100; draw(); };
      tag.onchange = () => { filter.tag = tag.value; limit = 100; draw(); };
      priority.onchange = () => { filter.priority = priority.value; draw(); };
      unscheduled.onchange = () => { filter.unscheduled = unscheduled.checked; draw(); };
      surface.append(creationForm(), controls, list); draw();
    }
    function renderAgenda() {
      const controls = el('div'); controls.className = 'row';
      const picker = el('input'); picker.type = 'date'; picker.value = date; picker.setAttribute('aria-label', t('日程日期', 'Agenda date'));
      picker.onchange = () => { if (parseDate(picker.value)) { date = picker.value; render(); } };
      const periodControl = select([['day', t('日视图', 'Day')], ['week', t('周视图', 'Week')]], period);
      periodControl.onchange = () => { period = periodControl.value; render(); };
      const weekControl = select([['1', t('周一开始', 'Monday first')], ['0', t('周日开始', 'Sunday first')]], String(firstDay));
      weekControl.onchange = () => { firstDay = Number(weekControl.value) as 0 | 1; void ctx.storage.set('weekStart', firstDay).catch(fail); render(); };
      controls.append(button(t('上一段', 'Previous'), () => { date = addDays(date, period === 'week' ? -7 : -1); render(); }), picker,
        button(t('今天', 'Today'), () => { date = dateKey(new Date()); render(); }), button(t('下一段', 'Next'), () => { date = addDays(date, period === 'week' ? 7 : 1); render(); }), periodControl, weekControl);
      const hint = el('p', t('将任务拖到目标日期，或用任务旁的日期与“排程”按钮。清空日期后排程会标为未排程。', 'Drag a task to a date, or choose a date and press Schedule. Scheduling an empty date makes a task unscheduled.'));
      const grid = el('div'); grid.style.cssText = 'display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))';
      const start = period === 'week' ? weekStart(date, firstDay) : date;
      const count = period === 'week' ? 7 : 1;
      for (let i = 0; i < count; i++) {
        const day = addDays(start, i), column = el('section'); column.dataset.date = day;
        column.style.cssText = 'border:1px solid #8a9b9b66;border-radius:8px;padding:8px;min-height:110px';
        column.append(el('h3', localDate(day).toLocaleDateString(t('zh-CN', 'en-US'), { weekday: 'short', month: 'short', day: 'numeric' })));
        column.ondragover = event => { if (event.dataTransfer?.types.includes('application/x-roam-suite-task')) event.preventDefault(); };
        column.ondrop = event => {
          event.preventDefault(); const uid = event.dataTransfer?.getData('application/x-roam-suite-task');
          if (uid && tasks.some(task => task.uid === uid)) void run(() => scheduleTask(ctx.roam, uid, day));
        };
        const scheduled = filterTasks(tasks, { start: day, end: day });
        for (const task of scheduled) column.append(taskRow(task, true));
        if (!scheduled.length) column.append(el('p', t('暂无任务', 'No tasks')));
        grid.append(column);
      }
      const backlog = el('section'); backlog.append(el('h3', t('未排程任务', 'Unscheduled tasks')));
      for (const task of filterTasks(tasks, { state: 'open', unscheduled: true })) backlog.append(taskRow(task, true));
      surface.append(controls, creationForm(date), hint, grid, backlog);
    }
    function renderHeatmap() {
      const controls = el('div'); controls.className = 'row';
      const modeControl = select([['created', t('新增块', 'Created blocks')], ['edited', t('最近编辑', 'Last edited blocks')], ['completed', t('完成任务', 'Completed tasks')]], mode);
      modeControl.onchange = () => { mode = modeControl.value as ActivityMode; render(); };
      const rangeControl = select([['30', t('30 天', '30 days')], ['90', t('90 天', '90 days')], ['365', t('365 天', '365 days')]], String(range));
      rangeControl.onchange = () => { range = Number(rangeControl.value); render(); };
      const endControl = el('input'); endControl.type = 'date'; endControl.value = end; endControl.setAttribute('aria-label', t('范围截止日期', 'Range end date'));
      endControl.onchange = () => { if (parseDate(endControl.value)) { end = endControl.value; selectedDay = end; render(); } };
      controls.append(modeControl, rangeControl, field(t('截止', 'Through'), endControl));
      const start = addDays(end, 1 - range), activity = activityDays(blocks, mode, start, end);
      const note = el('p', t('新增与编辑使用 Roam 时间戳；编辑表示每个块的最近一次编辑，不是编辑次数。完成量仅统计已记录 completed 时间的当前 DONE 任务。', 'Created/edited modes use Roam timestamps. Edited means each block’s last edit, not edit events. Completed counts current DONE tasks with a recorded completed timestamp.'));
      const caption = el('p', `${start} — ${end} · ${t('缺少时间戳', 'Missing timestamps')}: ${activity.missingTimestamps}`);
      const scroll = el('div'); scroll.style.overflowX = 'auto';
      const grid = el('div'); grid.style.cssText = 'display:grid;grid-template-rows:repeat(7,27px);grid-auto-flow:column;grid-auto-columns:27px;gap:5px;width:max-content;padding:5px';
      const max = Math.max(1, ...activity.days.map(day => day.count));
      for (let i = 0; i < localDate(start).getDay(); i++) grid.append(el('span'));
      const detail = el('div'); detail.dataset.testid = 'activity-sources';
      function detailDay(key: string) {
        selectedDay = key; detail.replaceChildren(el('h3', key));
        const day = activity.days.find(item => item.date === key);
        const toPage = button(t('打开每日笔记', 'Open daily note'), () => {
          void ctx.roam.getPage(ctx.roam.todayTitle(localDate(key))).then(page => {
            if (page) source(page.uid); else { status.textContent = t('这一天没有每日笔记页面。', 'No daily note exists for this date.'); }
          }).catch(fail);
        });
        detail.append(toPage);
        if (!day?.sources.length) detail.append(el('p', t('这一天没有可统计的活动。', 'No counted activity on this date.')));
        for (const block of day?.sources ?? []) {
          const link = button(`${block.pageTitle ?? ''} · ${blockLabel(block.text)}`, () => source(block.uid));
          link.style.cssText = 'display:block;text-align:left;max-width:100%;overflow-wrap:anywhere'; detail.append(link);
        }
      }
      for (const day of activity.days) {
        const cell = button('', () => detailDay(day.date));
        cell.dataset.date = day.date; cell.dataset.count = String(day.count);
        cell.title = `${day.date}: ${day.count}`; cell.setAttribute('aria-label', `${day.date}: ${day.count} ${t('项活动', 'activities')}`);
        cell.style.cssText = `padding:0;margin:0;border:1px solid #568d7b66;border-radius:4px;background:${day.count ? `rgba(41,155,105,${0.2 + day.count / max * 0.8})` : '#8a9b9b18'}`;
        grid.append(cell);
      }
      scroll.append(grid); surface.append(controls, note, caption, scroll, detail);
      detailDay(selectedDay >= start && selectedDay <= end ? selectedDay : end);
    }
    function render() {
      if (!active) return;
      renderNav(); surface.replaceChildren();
      if (view === 'tasks') renderTasks(); else if (view === 'agenda') renderAgenda(); else renderHeatmap();
    }
    renderNav(); void reload();
    return () => { active = false; generation++; };
  });
}

export default definePlugin({
  id: 'tasks', title: ['任务与日程', 'Tasks and Agenda'],
  setup(ctx) {
    ctx.command('任务列表', 'Task list', () => openTaskPanel(ctx, 'tasks'));
    ctx.command('日程日历', 'Agenda calendar', () => openTaskPanel(ctx, 'agenda'));
    ctx.command('活动热力图', 'Activity heatmap', () => openTaskPanel(ctx, 'heatmap'));
  },
});
