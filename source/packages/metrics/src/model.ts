import type { GraphBlock, RoamClient } from '../../core/src/types.ts';
import { extractReferences } from '../../knowledge/src/references.ts';
import { addDays, blockAttributes, datesBetween, indexChildren, localDate, parseDate, readTasks, weekStart } from '../../tasks/src/model.ts';
import type { Task } from '../../tasks/src/model.ts';

export type Aggregation = 'sum' | 'average' | 'last';
export interface MetricDefinition { name: string; kind: 'metric' | 'habit'; unit: string; goal?: number; aggregation: Aggregation }
export interface MetricRecord { uid: string; name: string; date: string; value: number; unit: string; sourceId?: string; edited: number; pageTitle?: string }
export interface DataIssue { uid: string; reason: 'date' | 'value' | 'name' | 'duplicate' | 'unit' }
export interface HabitRecord { task: Task; name: string; date: string }
export interface DayValue { date: string; value: number | null; sources: string[]; completed?: number; planned?: number }
export interface Trend { days: DayValue[]; value: number | null; trackedDays: number; goal?: number; issues: DataIssue[] }

export const initialDefinitions: MetricDefinition[] = [
  { name: 'Reading', kind: 'metric', unit: 'min', goal: 30, aggregation: 'sum' },
  { name: 'Walk', kind: 'habit', unit: '', goal: 1, aggregation: 'average' },
];
const normalize = (name: string) => name.trim().toLocaleLowerCase();

export function validDefinition(input: MetricDefinition): MetricDefinition {
  const name = input.name.trim(), unit = input.kind === 'habit' ? '' : input.unit.trim();
  if (!name || /[\r\n]/.test(name + unit) || name.length > 150 || unit.length > 40) throw new Error('Enter a valid name and unit');
  if (!['metric', 'habit'].includes(input.kind) || !['sum', 'average', 'last'].includes(input.aggregation)) throw new Error('Invalid metric definition');
  if (input.goal !== undefined && !Number.isFinite(input.goal)) throw new Error('Goal must be a finite number');
  if (input.kind === 'habit' && input.goal !== undefined && (input.goal < 0 || input.goal > 1)) throw new Error('Habit goals must be between 0 and 1');
  return { ...input, name, unit };
}
export function metricRecords(blocks: readonly GraphBlock[]): { records: MetricRecord[]; issues: DataIssue[] } {
  const candidates: MetricRecord[] = [], issues: DataIssue[] = [];
  const indexed = indexChildren(blocks), attributes = new Map(indexed.map(block => [block.uid, blockAttributes(block)]));
  for (const block of indexed) {
    const attrs = attributes.get(block.uid)!;
    if (!attrs.has('metric')) continue;
    // A `metric::` child is an attribute of its parent record, not another record.
    if (block.parentUid && attributes.get(block.parentUid)?.has('metric') && /^\s*metric::[^\n]*$/.test(block.text)) continue;
    const name = attrs.get('metric')?.trim() ?? '';
    const date = attrs.has('date') ? parseDate(attrs.get('date')) : parseDate(block.pageTitle);
    const rawValue = attrs.get('value')?.trim(), value = rawValue ? Number(rawValue) : NaN;
    if (!name) { issues.push({ uid: block.uid, reason: 'name' }); continue; }
    if (!date) { issues.push({ uid: block.uid, reason: 'date' }); continue; }
    if (!Number.isFinite(value)) { issues.push({ uid: block.uid, reason: 'value' }); continue; }
    candidates.push({ uid: block.uid, name, date, value, unit: attrs.get('unit')?.trim() ?? '',
      sourceId: attrs.get('source-id')?.trim() || undefined, edited: block.edited ?? 0, pageTitle: block.pageTitle });
  }
  const unique = new Map<string, MetricRecord>();
  // Most recently edited explicit source ID wins; equal timestamps use UID for repeatability.
  for (const record of candidates.sort((a, b) => b.edited - a.edited || a.uid.localeCompare(b.uid))) {
    const key = record.sourceId ? `${normalize(record.name)}\0${record.sourceId}` : `uid\0${record.uid}`;
    if (unique.has(key)) issues.push({ uid: record.uid, reason: 'duplicate' }); else unique.set(key, record);
  }
  return { records: [...unique.values()], issues };
}
export function habitRecords(blocks: readonly GraphBlock[]): HabitRecord[] {
  const byUid = new Map(indexChildren(blocks).map(block => [block.uid, block]));
  const result: HabitRecord[] = [];
  for (const task of readTasks(blocks)) {
    const attrs = blockAttributes(byUid.get(task.uid)!);
    const explicit = attrs.get('habit')?.trim();
    const tag = task.tags.find(item => item.startsWith('habit/'))?.slice(6);
    const generic = task.tags.includes('habit-tracker') || task.tags.includes('habit');
    let title = task.title;
    // Remove only actual tags; preserve hashes in code, URLs and literal escaped text.
    for (const ref of extractReferences(task.title).filter(ref => ref.kind === 'tag').reverse()) title = title.slice(0, ref.start) + title.slice(ref.end);
    const name = explicit || tag || (generic ? title.trim() : undefined);
    if (name && task.date) result.push({ task, name, date: task.date });
  }
  return result;
}
export function periodRange(date: string, period: 'week' | 'month'): { start: string; end: string } {
  if (period === 'week') { const start = weekStart(date); return { start, end: addDays(start, 6) }; }
  const parsed = localDate(date);
  const start = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-01`;
  const next = new Date(parsed.getFullYear(), parsed.getMonth() + 1, 1, 12);
  const end = addDays(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`, -1);
  return { start, end };
}
export function aggregate(values: readonly number[], mode: Aggregation): number | null {
  if (!values.length) return null;
  if (mode === 'last') return values[values.length - 1];
  const sum = values.reduce((value, item) => value + item, 0);
  return mode === 'average' ? sum / values.length : sum;
}
export function metricTrend(definition: MetricDefinition, records: readonly MetricRecord[], start: string, end: string): Trend {
  const issues: DataIssue[] = [];
  const selected = records.filter(record => normalize(record.name) === normalize(definition.name) && record.date >= start && record.date <= end);
  const compatible = selected.filter(record => {
    if (record.unit !== definition.unit.trim()) { issues.push({ uid: record.uid, reason: 'unit' }); return false; } return true;
  });
  const days = datesBetween(start, end).map(date => {
    const points = compatible.filter(record => record.date === date).sort((a, b) => a.edited - b.edited || a.uid.localeCompare(b.uid));
    return { date, value: aggregate(points.map(point => point.value), definition.aggregation), sources: points.map(point => point.uid) };
  });
  const values = days.map(day => day.value).filter((value): value is number => value !== null);
  // Mean uses actual records, avoiding averaging daily means with unequal sample counts.
  const value = definition.aggregation === 'average' ? aggregate(compatible.map(point => point.value), 'average') : aggregate(values, definition.aggregation);
  const goal = definition.goal === undefined ? undefined : definition.goal * (definition.aggregation === 'sum' ? days.length : 1);
  return { days, value, trackedDays: values.length, goal, issues };
}
export function habitTrend(definition: MetricDefinition, records: readonly HabitRecord[], start: string, end: string): Trend {
  const selected = records.filter(record => normalize(record.name) === normalize(definition.name) && record.date >= start && record.date <= end);
  const days = datesBetween(start, end).map(date => {
    const tasks = selected.filter(record => record.date === date).map(record => record.task);
    const completed = tasks.filter(task => task.done).length;
    return { date, value: tasks.length ? completed / tasks.length : null, completed, planned: tasks.length, sources: tasks.map(task => task.uid) };
  });
  const completed = selected.filter(record => record.task.done).length;
  return { days, value: selected.length ? completed / selected.length : null,
    trackedDays: days.filter(day => day.value !== null).length, goal: definition.goal, issues: [] };
}
export function metricBlock(definition: MetricDefinition, value: number, date: string, dateTitle: string, sourceId: string): string {
  validDefinition(definition);
  if (!Number.isFinite(value) || !parseDate(date) || /[\r\n]/.test(dateTitle + sourceId)) throw new Error('Invalid metric record');
  return `metric:: ${definition.name}\nvalue:: ${value}\nunit:: ${definition.unit}\ndate:: [[${dateTitle}]]\nsource-id:: ${sourceId}`;
}
export function habitBlock(name: string, dateTitle: string): string {
  if (!name.trim() || /[\r\n\[\]]/.test(name + dateTitle)) throw new Error('Invalid habit name or date');
  return `{{[[TODO]]}} ${name} #habit-tracker\nhabit:: ${name}\nscheduled:: [[${dateTitle}]]`;
}

export class DuplicateHabitError extends Error {
  constructor() { super('This date already has this habit'); this.name = 'DuplicateHabitError'; }
}

/** Recheck current graph state at submission, not the panel's earlier read. */
export async function createMetricEntry(roam: RoamClient, input: MetricDefinition, value: number, date: string, destination: string): Promise<string> {
  const definition = validDefinition(input);
  if (parseDate(date) !== date || !destination.trim() || definition.kind === 'metric' && !Number.isFinite(value)) throw new Error('Invalid metric entry');
  if (definition.kind === 'habit') {
    const current = habitRecords(await roam.allBlocks());
    if (current.some(record => record.date === date && normalize(record.name) === normalize(definition.name))) throw new DuplicateHabitError();
  }
  const title = roam.todayTitle(localDate(date));
  const page = await roam.ensurePage(destination.trim());
  return roam.createBlock(page.uid, definition.kind === 'habit' ? habitBlock(definition.name, title) : metricBlock(definition, value, date, title, roam.uid()));
}
