import { definePlugin } from '../../core/src/index.ts';
import type { GraphBlock, PluginContext } from '../../core/src/types.ts';
import { activityDays, addDays, completeTask, dateKey, localDate, parseDate } from '../../tasks/src/model.ts';
import { createMetricEntry, habitBlock, habitRecords, habitTrend, initialDefinitions, metricBlock, metricRecords, metricTrend, periodRange, validDefinition } from './model.ts';
import type { Aggregation, DayValue, MetricDefinition, Trend } from './model.ts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
  const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node;
};
function button(text: string, action: () => void) { const node = el('button', text); node.type = 'button'; node.onclick = action; return node; }
function field(text: string, control: HTMLElement) { const node = el('label', text); node.append(control); return node; }
function select(items: [string, string][], value: string) {
  const node = el('select'); for (const [key, text] of items) { const option = el('option', text); option.value = key; node.append(option); }
  node.value = value; return node;
}
function format(value: number | null, definition: MetricDefinition): string {
  if (value === null) return '—';
  return definition.kind === 'habit' ? `${Math.round(value * 1000) / 10}%` : `${Math.round(value * 1000) / 1000}${definition.unit ? ` ${definition.unit}` : ''}`;
}

function chart(days: DayValue[], goal: number | undefined, label: string, open: (day: DayValue) => void): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 900 190'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label);
  svg.style.cssText = 'width:100%;min-width:340px;max-height:240px';
  const values = days.map(day => day.value).filter((value): value is number => value !== null);
  const max = Math.max(1, goal ?? 0, ...values), min = Math.min(0, goal ?? 0, ...values), span = max - min;
  const y = (value: number) => 150 - (value - min) / span * 125;
  const width = 860 / Math.max(1, days.length);
  const line = (height: number, dashed: boolean) => {
    const node = document.createElementNS(ns, 'line');
    for (const [key, value] of Object.entries({ x1: '20', x2: '880', y1: String(height), y2: String(height), stroke: 'currentColor', 'stroke-opacity': '0.4' })) node.setAttribute(key, value);
    if (dashed) node.setAttribute('stroke-dasharray', '4 4'); svg.append(node);
  };
  line(y(0), false); if (goal !== undefined) line(y(goal), true);
  days.forEach((day, i) => {
    const group = document.createElementNS(ns, 'g'); group.setAttribute('role', 'button'); group.setAttribute('tabindex', '0');
    group.setAttribute('aria-label', `${day.date}: ${day.value ?? '—'}`);
    const mark = document.createElementNS(ns, 'rect');
    const height = day.value === null ? 3 : Math.max(3, Math.abs(y(day.value) - y(0)));
    for (const [key, value] of Object.entries({ x: String(20 + i * width + 2), y: String(day.value === null ? 148 : Math.min(y(day.value), y(0))), width: String(Math.max(2, width - 4)), height: String(height), fill: day.value === null ? 'transparent' : '#299b69', stroke: day.value === null ? '#8a9b9b' : '#237952' })) mark.setAttribute(key, value);
    const title = document.createElementNS(ns, 'title'); title.textContent = `${day.date}: ${day.value ?? '—'}`; group.append(title, mark);
    group.onclick = () => open(day); group.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(day); } };
    svg.append(group);
    if (i === 0 || i === days.length - 1 || days.length <= 7) {
      const text = document.createElementNS(ns, 'text'); text.setAttribute('x', String(20 + i * width)); text.setAttribute('y', '180'); text.setAttribute('fill', 'currentColor'); text.setAttribute('font-size', '13'); text.textContent = day.date.slice(5); svg.append(text);
    }
  });
  return svg;
}

export function openMetricsPanel(ctx: PluginContext): void {
  const t = ctx.t;
  ctx.openPanel('指标与习惯回顾', 'Metrics and habit review', (body, close) => {
    let active = true, busy = false, request = 0, blocks: GraphBlock[] = [];
    let definitions: MetricDefinition[];
    try {
      const saved = ctx.storage.get<MetricDefinition[]>('definitions', initialDefinitions);
      definitions = Array.isArray(saved) && saved.length ? saved.map(validDefinition) : [...initialDefinitions];
    } catch { definitions = [...initialDefinitions]; }
    let selected = definitions[0].name, date = dateKey(new Date()), period: 'week' | 'month' = 'week';
    const status = el('p'); status.role = 'status'; status.setAttribute('aria-live', 'polite');
    const content = el('div'); content.dataset.testid = 'metrics-content'; body.append(status, content);
    function fail(error: unknown) {
      const detail = error instanceof Error ? error.message : String(error);
      const known: Record<string, [string, string]> = {
        'Enter a valid name and unit': ['请填写有效的名称和单位。', 'Enter a valid name and unit.'],
        'Invalid metric definition': ['指标定义无效。', 'Invalid metric definition.'],
        'Goal must be a finite number': ['目标必须是有限数值。', 'Goal must be a finite number.'],
        'Habit goals must be between 0 and 1': ['习惯目标必须在 0 到 1 之间。', 'Habit goals must be between 0 and 1.'],
        'Invalid metric entry': ['记录的日期、页面或实际值无效。', 'Invalid record date, page or value.'],
        'Invalid metric record': ['指标记录格式无效。', 'Invalid metric record.'],
        'Invalid habit name or date': ['习惯名称或日期无效。', 'Invalid habit name or date.'],
        'This date already has this habit': ['当天已经有这个习惯任务，请更新已有任务。', 'This date already has this habit. Update the existing task.'],
      };
      status.className = 'error'; status.textContent = `${t('操作失败：', 'Action failed: ')}${known[detail] ? t(...known[detail]) : typeof error === 'string' ? error : t('请检查来源数据、权限与连接后重试。', 'Check source data, permissions and connectivity, then retry.')}`;
    }
    function open(uid: string) { close(); void ctx.roam.open(uid).catch(error => ctx.notice('无法打开来源。', String(error), true)); }
    async function refresh() {
      const mine = ++request; status.className = ''; status.textContent = t('读取指标与任务…', 'Reading metrics and tasks…');
      try {
        const fetched = await ctx.roam.allBlocks(); if (!active || mine !== request) return;
        blocks = fetched; busy = false; status.textContent = t('已更新。缺失值显示为 —，不会当作 0。', 'Updated. Missing values appear as — and are not treated as zero.'); render();
      } catch (error) { if (active && mine === request) { busy = false; fail(error); } }
    }
    async function run(action: () => Promise<void>) {
      if (busy) return; busy = true; content.setAttribute('aria-busy', 'true');
      try { await action(); if (active) { busy = false; await refresh(); } }
      catch (error) { if (active) { busy = false; fail(error); } }
      finally { content.removeAttribute('aria-busy'); }
    }
    function definitionsEditor(current: MetricDefinition): HTMLElement {
      const details = el('details'); details.append(el('summary', t('定义指标、单位和每日目标', 'Define metrics, units and daily goals')));
      const form = el('form'); form.className = 'row';
      const name = el('input'); name.value = current.name; name.required = true; name.maxLength = 150;
      const kind = select([['metric', t('数值指标', 'Numeric metric')], ['habit', t('习惯', 'Habit')]], current.kind);
      const unit = el('input'); unit.value = current.unit; unit.placeholder = t('例如 min、km；不自动换算', 'e.g. min, km; no implicit conversion'); unit.maxLength = 40;
      const goal = el('input'); goal.type = 'number'; goal.step = 'any'; goal.value = current.goal === undefined ? '' : String(current.goal);
      const aggregation = select([['sum', t('求和', 'Sum')], ['average', t('平均值', 'Average')], ['last', t('最新值', 'Latest')]], current.aggregation);
      const submit = el('button', t('保存定义', 'Save definition')); submit.type = 'submit';
      form.append(field(t('名称', 'Name'), name), field(t('类型', 'Kind'), kind), field(t('单位', 'Unit'), unit), field(t('每日目标；习惯使用 0–1', 'Daily goal; habits use 0–1'), goal), field(t('汇总方式', 'Aggregation'), aggregation), submit);
      form.onsubmit = event => {
        event.preventDefault();
        try {
          const definition = validDefinition({ name: name.value, kind: kind.value as MetricDefinition['kind'], unit: unit.value, goal: goal.value === '' ? undefined : Number(goal.value), aggregation: aggregation.value as Aggregation });
          const next = definitions.filter(item => item.name.toLocaleLowerCase() !== definition.name.toLocaleLowerCase()); next.push(definition);
          submit.disabled = true;
          void ctx.storage.set('definitions', next).then(() => { if (active) { definitions = next; selected = definition.name; render(); } }).catch(fail).finally(() => { submit.disabled = false; });
        } catch (error) { fail(error); }
      };
      details.append(form, el('p', t('同名保存更新定义；改名称会新增一个定义。单位不同的记录会列出警告，不会混加。', 'Saving the same name updates its definition; a new name adds one. Records with different units are reported and never added together.'))); return details;
    }
    function entryForm(definition: MetricDefinition): HTMLElement {
      const form = el('form'); form.className = 'row';
      const value = el('input'); value.type = 'number'; value.step = 'any'; value.required = true; value.placeholder = t('实际值', 'Actual value'); value.setAttribute('aria-label', value.placeholder);
      const day = el('input'); day.type = 'date'; day.value = date; day.required = true; day.setAttribute('aria-label', t('记录日期', 'Record date'));
      const page = el('input'); page.value = ctx.roam.todayTitle(localDate(date)); page.required = true; page.setAttribute('aria-label', t('写入页面', 'Destination page'));
      const submit = el('button', definition.kind === 'habit' ? t('添加当天习惯任务', 'Add habit task for date') : t('记录实际值', 'Record actual value')); submit.type = 'submit';
      if (definition.kind === 'metric') form.append(value);
      form.append(field(t('日期', 'Date'), day), field(t('写入页面', 'Destination page'), page), submit);
      form.onsubmit = event => {
        event.preventDefault(); const key = parseDate(day.value), actual = Number(value.value), destination = page.value.trim();
        if (!key || !destination || definition.kind === 'metric' && (!value.value.trim() || !Number.isFinite(actual))) { fail(t('请填写有效日期、页面和实际值。', 'Enter a valid date, destination and value.')); return; }
        submit.disabled = true;
        void run(async () => {
          await createMetricEntry(ctx.roam, definition, actual, key, destination);
        }).finally(() => { submit.disabled = false; });
      };
      return form;
    }
    function render() {
      if (!active) return;
      content.replaceChildren();
      const definition = definitions.find(item => item.name === selected) ?? definitions[0];
      const { start, end } = periodRange(date, period), parsed = metricRecords(blocks), habits = habitRecords(blocks);
      const trendFor = (item: MetricDefinition) => item.kind === 'habit' ? habitTrend(item, habits, start, end) : metricTrend(item, parsed.records, start, end);
      const trend = trendFor(definition);
      const controls = el('div'); controls.className = 'row';
      const metric = select(definitions.map(item => [item.name, `${item.name} · ${item.kind === 'habit' ? t('习惯', 'Habit') : item.unit || t('无单位', 'Unitless')}`]), selected);
      metric.onchange = () => { selected = metric.value; render(); };
      const picker = el('input'); picker.type = 'date'; picker.value = date; picker.setAttribute('aria-label', t('回顾日期', 'Review date'));
      picker.onchange = () => { if (parseDate(picker.value)) { date = picker.value; render(); } };
      const periodInput = select([['week', t('周趋势', 'Weekly trend')], ['month', t('月趋势', 'Monthly trend')]], period);
      periodInput.onchange = () => { period = periodInput.value as typeof period; render(); };
      const move = (direction: number) => {
        if (period === 'week') date = addDays(date, direction * 7);
        else { const value = localDate(date); value.setDate(1); value.setMonth(value.getMonth() + direction); date = dateKey(value); }
        render();
      };
      controls.append(metric, periodInput, button(t('上一段', 'Previous'), () => move(-1)), picker,
        button(t('下一段', 'Next'), () => move(1)), button(t('刷新', 'Refresh'), () => { void refresh(); }));
      content.append(controls, definitionsEditor(definition), entryForm(definition));
      const summary = el('p', `${start} — ${end} · ${t('实际', 'Actual')}: ${format(trend.value, definition)} · ${t('目标', 'Goal')}: ${format(trend.goal ?? null, definition)} · ${t('有记录天数', 'Recorded days')}: ${trend.trackedDays}/${trend.days.length}`);
      summary.dataset.testid = 'metrics-summary'; content.append(summary);
      content.append(el('p', definition.kind === 'habit'
        ? t('习惯实际值 = 已完成任务 / 当天已安排的同名习惯任务；没有安排的日期为缺失。目标显示为完成比例。', 'Habit actual = completed / scheduled tasks of this habit. Dates without a planned task are missing. The target is a completion ratio.')
        : t('目标为每日目标；求和时期间目标乘以日历天数。平均值按原始记录加权，最新值按记录日期和编辑时间选择。', 'Goals are daily. Sum targets multiply by calendar days. Average uses all original records; latest uses date and edit time.')));
      const sourcePanel = el('section'); sourcePanel.dataset.testid = 'metric-sources';
      function showSources(day: DayValue) {
        sourcePanel.replaceChildren(el('h3', `${day.date}: ${format(day.value, definition)}`));
        if (!day.sources.length) sourcePanel.append(el('p', t('缺少记录；不会视为零。', 'No record; this is not zero.')));
        for (const uid of day.sources) {
          const block = blocks.find(item => item.uid === uid);
          const row = el('div'); row.className = 'row'; row.append(button(block?.text.split('\n')[0] ?? uid, () => open(uid)));
          const habit = habits.find(item => item.task.uid === uid);
          if (habit) {
            const check = el('input'); check.type = 'checkbox'; check.checked = habit.task.done;
            check.setAttribute('aria-label', t('更新习惯完成状态', 'Update habit completion'));
            check.onchange = () => { const done = check.checked; check.disabled = true; void run(() => completeTask(ctx.roam, uid, done)).finally(() => { check.disabled = false; check.checked = habit.task.done; }); };
            row.prepend(check);
          }
          sourcePanel.append(row);
        }
      }
      const drawing = chart(trend.days, definition.goal, `${definition.name}: ${start} — ${end}`, showSources);
      const graphic = el('div'); graphic.style.overflowX = 'auto'; graphic.append(drawing); content.append(graphic);
      const table = el('table'), head = el('tr');
      for (const text of [t('日期', 'Date'), t('实际值', 'Actual'), t('目标', 'Goal'), t('来源', 'Sources')]) head.append(el('th', text));
      table.append(head);
      for (const day of trend.days) {
        const row = el('tr'); row.append(el('td', day.date), el('td', format(day.value, definition)), el('td', format(definition.goal ?? null, definition)));
        const source = el('td'); source.append(button(String(day.sources.length), () => showSources(day))); row.append(source); table.append(row);
      }
      content.append(table, sourcePanel); showSources(trend.days.find(day => day.date === date) ?? trend.days[0]);

      const issues = [...parsed.issues, ...trend.issues];
      if (issues.length) {
        const details = el('details'); details.append(el('summary', t(`${issues.length} 条数据提示`, `${issues.length} data notices`)));
        const reasons = { date: t('日期缺失或无效', 'Missing or invalid date'), value: t('数值缺失或无效', 'Missing or invalid value'), name: t('指标名称为空', 'Missing metric name'), duplicate: t('重复来源 ID；仅统计最新编辑记录', 'Duplicate source ID; newest edited record counted'), unit: t('单位不匹配；已排除', 'Unit mismatch; excluded') };
        for (const issue of issues) details.append(button(`${reasons[issue.reason]} · ${issue.uid}`, () => open(issue.uid)));
        content.append(details);
      }
      const activity = activityDays(blocks, 'completed', start, end), activityDetails = el('details');
      activityDetails.append(el('summary', t('任务完成热力图（实际完成日期）', 'Task completion heatmap (actual completion date)')));
      activityDetails.append(el('p', t(`使用任务模块的 completed 时间。${activity.missingTimestamps} 个 DONE 任务缺少完成时间，不计入。`, `Uses the task module’s completed timestamps. ${activity.missingTimestamps} DONE tasks have no completion timestamp and are excluded.`)));
      const heat = el('div'); heat.className = 'row';
      for (const day of activity.days) {
        const cell = button(`${day.date.slice(5)}: ${day.count}`, () => {
          sourcePanel.replaceChildren(el('h3', day.date)); for (const block of day.sources) sourcePanel.append(button(block.text.split('\n')[0], () => open(block.uid)));
        });
        cell.style.background = day.count ? '#299b6933' : 'transparent'; heat.append(cell);
      }
      activityDetails.append(heat); content.append(activityDetails);
      const examples = el('details'); examples.append(el('summary', t('可直接使用的块模板', 'Ready-to-use block templates')));
      examples.append(el('p', t('复制到普通 Roam 块。相同 source-id 的重复导入只统计最近编辑的一条；新的独立测量应使用不同 ID。习惯与任务列表、日程共用原生 TODO/DONE。', 'Copy into ordinary Roam blocks. Repeated imports with the same source-id count once; give independent measurements different IDs. Habits share native TODO/DONE with the task list and agenda.')));
      examples.append(el('pre', metricBlock(initialDefinitions[0], 30, date, ctx.roam.todayTitle(localDate(date)), `reading-example-${date}`)), el('pre', habitBlock('Walk', ctx.roam.todayTitle(localDate(date)))));
      content.append(examples);
      const dashboard = el('details'); dashboard.append(el('summary', t('全部指标期间汇总', 'All metrics for this period')));
      for (const item of definitions) { const data = trendFor(item); dashboard.append(el('p', `${item.name}: ${format(data.value, item)} / ${format(data.goal ?? null, item)} · ${data.trackedDays}/${data.days.length}`)); }
      content.append(dashboard);
    }
    void refresh(); return () => { active = false; request++; };
  });
}

export default definePlugin({
  id: 'metrics', title: ['指标与习惯回顾', 'Metrics and habit review'],
  setup(ctx) { ctx.command('指标与习惯回顾', 'Metrics and habit review', () => openMetricsPanel(ctx)); },
});
