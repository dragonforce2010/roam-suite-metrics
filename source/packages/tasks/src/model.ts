import type { GraphBlock, RoamClient } from '../../core/src/types.ts';
import { extractReferences, maskNonReferences } from '../../knowledge/src/references.ts';

export type TaskState = 'TODO' | 'DONE' | 'DOING' | 'NOW' | 'LATER' | 'WAITING';
export interface Task {
  uid: string; title: string; raw: string; state: TaskState; done: boolean;
  pageUid?: string; pageTitle?: string; date?: string; dateSource?: 'scheduled' | 'deadline' | 'page';
  completedAt?: number; created?: number; edited?: number; priority: string; tags: string[];
}
export interface TaskFilter {
  state?: 'all' | 'open' | 'done'; query?: string; page?: string; tag?: string;
  start?: string; end?: string; unscheduled?: boolean; priority?: string;
}
export type ActivityMode = 'created' | 'edited' | 'completed';
export interface ActivityDay { date: string; count: number; sources: GraphBlock[] }
export interface Activity { days: ActivityDay[]; missingTimestamps: number }

const marker = /^(\s*)(?:\{\{\s*\[\[(TODO|DONE)\]\]\s*\}\}|\{\{\s*(TODO|DONE)\s*\}\}|(TODO|DONE|DOING|NOW|LATER|WAITING)\b)\s*/;
const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];

export function dateKey(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
const civilDate = (year: number, month: number, day: number) => {
  const date = new Date(2000, 0, 1, 12); date.setFullYear(year, month, day); return date;
};
export function parseDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const raw = value.trim().replace(/^\[\[|\]\]$/g, '');
  let match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(raw);
  let year: number, month: number, day: number;
  if (match) [, year, month, day] = match.map(Number);
  else {
    match = /^([A-Za-z]+) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/.exec(raw);
    if (!match) return undefined;
    month = months.indexOf(match[1].toLowerCase()) + 1;
    if (!month) month = months.findIndex(item => item.slice(0, 3) === match![1].toLowerCase()) + 1;
    day = Number(match[2]); year = Number(match[3]);
  }
  const date = civilDate(year!, month! - 1, day!);
  return date.getFullYear() === year! && date.getMonth() === month! - 1 && date.getDate() === day! ? dateKey(date) : undefined;
}
export function localDate(key: string): Date {
  const parsed = parseDate(key);
  if (!parsed) throw new Error(`Invalid date: ${key}`);
  const [y, m, d] = parsed.split('-').map(Number);
  return civilDate(y, m - 1, d);
}
export function addDays(key: string, count: number): string {
  const date = localDate(key); date.setDate(date.getDate() + count); return dateKey(date);
}
export function weekStart(key: string, firstDay: 0 | 1 = 1): string {
  return addDays(key, -((localDate(key).getDay() - firstDay + 7) % 7));
}
export function datesBetween(start: string, end: string): string[] {
  if (!parseDate(start) || !parseDate(end) || start > end) return [];
  const result: string[] = [];
  for (let key = start; key <= end; key = addDays(key, 1)) {
    if (result.length >= 3660) throw new Error('Date range exceeds ten years');
    result.push(key);
  }
  return result;
}

function attributeEntries(text: string): Array<{ key: string; value: string; line: number }> {
  const original = text.split('\n');
  return maskNonReferences(text).split('\n').flatMap((line, index) => {
    const match = /^\s*([\w-]+)::/.exec(line);
    return match ? [{ key: match[1].toLowerCase(), value: original[index].slice(match[0].length).trim(), line: index }] : [];
  });
}
export function attributeLines(text: string): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const entry of attributeEntries(text)) if (!attrs.has(entry.key)) attrs.set(entry.key, entry.value);
  return attrs;
}
/** Only single-property child blocks belong to the parent; nested records remain independent. */
export function blockAttributes(block: GraphBlock, blocks: readonly GraphBlock[] = []): Map<string, string> {
  const children = new Map<string, GraphBlock>();
  for (const child of block.children ?? []) children.set(child.uid, child);
  for (const child of blocks) if (child.parentUid === block.uid) children.set(child.uid, child);
  const attrs = attributeLines(block.text);
  for (const child of [...children.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
    if (!/^\s*[\w-]+::[^\n]*\s*$/.test(maskNonReferences(child.text))) continue;
    for (const [key, value] of attributeLines(child.text)) if (!attrs.has(key)) attrs.set(key, value);
  }
  return attrs;
}
/** Build direct-child lists once rather than rescanning a whole graph for every record. */
export function indexChildren(blocks: readonly GraphBlock[]): GraphBlock[] {
  const map = new Map(blocks.map(block => [block.uid, { ...block, children: [...(block.children ?? [])] }]));
  for (const block of map.values()) block.children = block.children.map(child => map.get(child.uid) ?? child);
  for (const block of map.values()) {
    const parent = block.parentUid ? map.get(block.parentUid) : undefined;
    if (parent && !parent.children.some(child => child.uid === block.uid)) parent.children.push(block);
  }
  return [...map.values()];
}
export function extractTags(text: string): string[] {
  return [...new Set(extractReferences(text).filter(ref => ref.kind === 'tag').map(ref => ref.value))];
}
export function taskState(text: string): TaskState | undefined {
  const match = marker.exec(maskNonReferences(text).split('\n')[0]);
  return (match?.[2] ?? match?.[3] ?? match?.[4]) as TaskState | undefined;
}
export function readTask(block: GraphBlock, blocks: readonly GraphBlock[] = []): Task | undefined {
  const state = taskState(block.text);
  if (!state) return undefined;
  const attrs = blockAttributes(block, blocks);
  let date: string | undefined, dateSource: Task['dateSource'];
  const schedule = attrs.get('scheduled');
  const deadline = attrs.get('deadline');
  const visible = maskNonReferences(block.text);
  const imported = /(?:SCHEDULED|DEADLINE):\s*<(\d{4}-\d{2}-\d{2})/.exec(visible);
  // An explicit schedule (even `none` or malformed) overrides fallback dates.
  if (schedule !== undefined) { date = parseDate(schedule); dateSource = date ? 'scheduled' : undefined; }
  else if (deadline !== undefined) { date = parseDate(deadline); dateSource = date ? 'deadline' : undefined; }
  else if (imported) { date = parseDate(imported[1]); dateSource = date ? (imported[0].startsWith('SCHEDULED') ? 'scheduled' : 'deadline') : undefined; }
  else { date = parseDate(block.pageTitle); dateSource = date ? 'page' : undefined; }
  const completed = attrs.get('completed');
  const completedAt = completionTimestamp(completed);
  return {
    uid: block.uid, title: block.text.split('\n')[0].replace(marker, '').trim(), raw: block.text,
    state, done: state === 'DONE', pageUid: block.pageUid, pageTitle: block.pageTitle,
    date, dateSource, completedAt,
    created: block.created, edited: block.edited,
    priority: /\[#([ABC])\]/.exec(visible)?.[1] ?? attrs.get('priority') ?? '', tags: extractTags(block.text),
  };
}
/** Completion history needs an actual zoned timestamp, never a guessed date or last-edit time. */
export function completionTimestamp(value: string | undefined): number | undefined {
  if (!value) return;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match || parseDate(match[1]) !== match[1] || Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59) return;
  const parsed = Date.parse(value); return Number.isFinite(parsed) ? parsed : undefined;
}
export function readTasks(blocks: readonly GraphBlock[]): Task[] {
  // The API can return duplicate query rows; a source block counts once.
  return indexChildren(blocks).map(block => readTask(block)).filter((task): task is Task => Boolean(task));
}
export function filterTasks(tasks: readonly Task[], filter: TaskFilter): Task[] {
  const query = filter.query?.trim().toLocaleLowerCase();
  return tasks.filter(task => {
    if (filter.state === 'open' && task.done || filter.state === 'done' && !task.done) return false;
    if (query && !`${task.title}\n${task.pageTitle ?? ''}`.toLocaleLowerCase().includes(query)) return false;
    if (filter.page && task.pageTitle !== filter.page) return false;
    if (filter.tag && !task.tags.includes(filter.tag)) return false;
    if (filter.priority && task.priority !== filter.priority) return false;
    if (filter.unscheduled && task.date) return false;
    if (filter.start && (!task.date || task.date < filter.start)) return false;
    if (filter.end && (!task.date || task.date > filter.end)) return false;
    return true;
  }).sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.priority || 'Z').localeCompare(b.priority || 'Z') || a.title.localeCompare(b.title));
}
export function upsertAttribute(text: string, key: string, value: string): string {
  if (!/^[\w-]+$/.test(key) || /[\r\n]/.test(value)) throw new Error('Invalid attribute');
  const lines = text.split('\n');
  const matches = attributeEntries(text).filter(entry => entry.key === key.toLowerCase()).map(entry => entry.line);
  if (matches.length > 1) throw new Error(`Duplicate ${key} attributes; resolve them in the source block first`);
  if (matches.length) lines[matches[0]] = `${key}:: ${value}`;
  else {
    if (!maskNonReferences(`${text}\n${key}:: ${value}`).split('\n').at(-1)?.trim()) throw new Error('Close the code fence before adding task metadata');
    lines.push(`${key}:: ${value}`);
  }
  return lines.join('\n');
}
export function completeTaskText(text: string, done: boolean, now: Date): string {
  const state = taskState(text);
  if (!state) throw new Error('The source is no longer a task');
  if ((state === 'DONE') === done) return text;
  const marked = text.replace(marker, `$1{{[[${done ? 'DONE' : 'TODO'}]]}} `);
  if (done) return upsertAttribute(marked, 'completed', now.toISOString());
  // Reopening removes the completion timestamp instead of leaving a meaningless `completed:: none`.
  const lines = attributeEntries(marked).filter(entry => entry.key === 'completed').map(entry => entry.line);
  if (lines.length > 1) throw new Error('Duplicate completed attributes; resolve them in the source block first');
  return lines.length ? marked.split('\n').filter((_, index) => index !== lines[0]).join('\n') : marked;
}
export async function completeTask(roam: RoamClient, uid: string, done: boolean): Promise<void> {
  const block = await roam.getBlock(uid);
  if (!block) throw new Error('The source task no longer exists');
  const next = completeTaskText(block.text, done, new Date());
  if (next !== block.text) await roam.updateBlock(uid, next);
}
export async function scheduleTask(roam: RoamClient, uid: string, date?: string): Promise<void> {
  if (date && parseDate(date) !== date) throw new Error('Invalid schedule date');
  const block = await roam.getBlock(uid);
  if (!block || !taskState(block.text)) throw new Error('The source task no longer exists');
  const next = upsertAttribute(block.text, 'scheduled', date ? `[[${roam.todayTitle(localDate(date))}]]` : 'none');
  if (next !== block.text) await roam.updateBlock(uid, next);
}
export function activityDays(blocks: readonly GraphBlock[], mode: ActivityMode, start: string, end: string): Activity {
  const days = datesBetween(start, end).map(date => ({ date, count: 0, sources: [] as GraphBlock[] }));
  const byDate = new Map(days.map(day => [day.date, day]));
  let missingTimestamps = 0;
  for (const block of indexChildren(blocks)) {
    if (!block.text.trim()) continue;
    const task = mode === 'completed' ? readTask(block) : undefined;
    if (mode === 'completed' && !task?.done) continue;
    const timestamp = mode === 'completed' ? task?.completedAt : block[mode];
    if (timestamp === undefined || !Number.isFinite(timestamp)) { missingTimestamps++; continue; }
    const day = byDate.get(dateKey(new Date(timestamp)));
    if (day) { day.sources.push(block); day.count++; }
  }
  return { days, missingTimestamps };
}

/** First line of a block for lists: a leading task marker becomes ☐ / ☑. */
export function blockLabel(text: string): string {
  const line = text.split('\n')[0];
  const match = marker.exec(line);
  if (!match || !(match[2] ?? match[3] ?? match[4])) return line;
  return `${(match[2] ?? match[3] ?? match[4]) === 'DONE' ? '☑' : '☐'} ${line.slice(match[0].length).trim()}`;
}
