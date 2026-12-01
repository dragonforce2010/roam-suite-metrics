import test from 'node:test';
import assert from 'node:assert/strict';
import type { GraphBlock, RoamClient } from '../packages/core/src/types.ts';
import { createMetricEntry, DuplicateHabitError, habitBlock, habitRecords, habitTrend, metricBlock, metricRecords, metricTrend, periodRange, validDefinition } from '../packages/metrics/src/model.ts';
import type { MetricDefinition, MetricRecord } from '../packages/metrics/src/model.ts';

const definition: MetricDefinition = { name: 'Reading', kind: 'metric', unit: 'min', goal: 30, aggregation: 'sum' };
const block = (uid: string, text: string, extra: Partial<GraphBlock> = {}): GraphBlock => ({ uid, text, ...extra });
const record = (uid: string, date: string, value: number, unit = 'min'): MetricRecord => ({ uid, name: 'Reading', date, value, unit, edited: 0 });

test('metric parser accepts inline and native child attributes once', () => {
  const { records, issues } = metricRecords([
    block('a', 'Reading log', { pageTitle: 'December 1st, 2026' }),
    block('name', 'metric:: Reading', { parentUid: 'a' }),
    block('value', 'value:: 0', { parentUid: 'a' }),
    block('unit', 'unit:: min', { parentUid: 'a' }),
    block('b', 'metric:: Reading\nvalue:: 30\nunit:: min\ndate:: [[December 2nd, 2026]]'),
  ]);
  assert.equal(issues.length, 0);
  assert.deepEqual(records.map(item => [item.uid, item.date, item.value]), [['a', '2026-12-01', 0], ['b', '2026-12-02', 30]]);
});

test('missing and invalid values/dates are reported rather than converted to zero or DNP fallback', () => {
  const result = metricRecords([
    block('missing', 'metric:: Reading\nvalue:: ', { pageTitle: 'December 1st, 2026' }),
    block('bad', 'metric:: Reading\nvalue:: 2\ndate:: 2026-02-30', { pageTitle: 'December 1st, 2026' }),
    block('nan', 'metric:: Reading\nvalue:: Infinity\ndate:: 2026-12-01'),
  ]);
  assert.equal(result.records.length, 0);
  assert.deepEqual(result.issues.map(item => item.reason), ['value', 'date', 'value']);
});

test('duplicate source IDs count the most recently edited record; names scope the identity', () => {
  const result = metricRecords([
    block('old', 'metric:: Reading\nvalue:: 10\nunit:: min\ndate:: 2026-12-01\nsource-id:: same', { edited: 1 }),
    block('new', 'metric:: Reading\nvalue:: 20\nunit:: min\ndate:: 2026-12-01\nsource-id:: same', { edited: 2 }),
    block('other', 'metric:: Walking\nvalue:: 5\nunit:: km\ndate:: 2026-12-01\nsource-id:: same'),
  ]);
  assert.deepEqual(result.records.map(item => item.uid), ['new', 'other']);
  assert.deepEqual(result.issues, [{ uid: 'old', reason: 'duplicate' }]);
});

test('missing days stay null, a real zero remains zero, and incompatible units are excluded with source warning', () => {
  const trend = metricTrend(definition, [record('zero', '2026-12-01', 0), record('half', '2026-12-02', 0.5, 'hours')], '2026-12-01', '2026-12-03');
  assert.deepEqual(trend.days.map(day => day.value), [0, null, null]);
  assert.equal(trend.trackedDays, 1); assert.equal(trend.value, 0); assert.equal(trend.goal, 90);
  assert.deepEqual(trend.issues, [{ uid: 'half', reason: 'unit' }]);
});

test('average weights original records, and latest respects day and edit order', () => {
  const points = [record('a', '2026-12-01', 10), record('b', '2026-12-01', 20), record('c', '2026-12-02', 60)];
  assert.equal(metricTrend({ ...definition, aggregation: 'average' }, points, '2026-12-01', '2026-12-03').value, 30);
  assert.equal(metricTrend({ ...definition, aggregation: 'last' }, points.reverse(), '2026-12-01', '2026-12-03').value, 60);
  assert.equal(metricTrend(definition, [], '2026-12-01', '2026-12-03').value, null);
});

test('weekly/monthly periods handle leap years and cross-year weeks', () => {
  assert.deepEqual(periodRange('2027-01-01', 'week'), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(periodRange('2024-02-12', 'month'), { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(periodRange('2026-12-31', 'month'), { start: '2026-12-01', end: '2026-12-31' });
});

test('habit review shares native task states and dates; multiple scheduled tasks are not overwritten', () => {
  const habits = habitRecords([
    block('a', '{{[[DONE]]}} Walk #habit-tracker\nscheduled:: 2026-12-01'),
    block('b', '{{[[TODO]]}} Walk #habit-tracker\nscheduled:: 2026-12-01'),
    block('c', '{{[[TODO]]}} Read #[[habit/Reading]]', { pageTitle: 'December 2nd, 2026' }),
  ]);
  const trend = habitTrend({ name: 'Walk', kind: 'habit', unit: '', goal: 1, aggregation: 'average' }, habits, '2026-12-01', '2026-12-03');
  assert.deepEqual(trend.days.map(day => day.value), [0.5, null, null]);
  assert.deepEqual(trend.days[0].sources, ['a', 'b']);
  assert.equal(trend.value, 0.5); assert.equal(habits[2].name, 'Reading');
});

test('templates roundtrip through parsers and validation rejects malformed goals', () => {
  const text = metricBlock(definition, 30, '2026-12-01', 'December 1st, 2026', 'fixture-1');
  assert.equal(metricRecords([block('template', text)]).records[0].value, 30);
  assert.equal(habitRecords([block('habit', habitBlock('Walk', 'December 1st, 2026'))])[0].date, '2026-12-01');
  assert.throws(() => validDefinition({ ...definition, goal: NaN }), /finite/);
  assert.throws(() => validDefinition({ ...definition, kind: 'habit', goal: 30 }), /between/);
});

test('code examples and nested records cannot create phantom metric records', () => {
  const result = metricRecords([
    block('container', 'My measurements'),
    block('record', 'metric:: Reading\nvalue:: 30\nunit:: min\ndate:: 2026-12-01', { parentUid: 'container' }),
    block('example', '```\nmetric:: Reading\nvalue:: 99\nunit:: min\ndate:: 2026-12-01\n```'),
  ]);
  assert.deepEqual(result.records.map(item => item.uid), ['record']);
  assert.equal(result.issues.length, 0);
});

test('generic habit names retain literal hashes and code; code-only tags do not make habits', () => {
  const result = habitRecords([
    block('literal', '{{[[TODO]]}} Read `#chapter` #habit-tracker\nscheduled:: 2026-12-01'),
    block('notHabit', '{{[[TODO]]}} Read `#habit-tracker`\nscheduled:: 2026-12-01'),
  ]);
  assert.equal(result.length, 1); assert.equal(result[0].name, 'Read `#chapter`');
});

test('habit creation re-reads current graph and refuses a concurrent duplicate before writes', async () => {
  let writes = 0, reads = 0;
  const roam = {
    allBlocks: async () => { reads++; return [block('existing', '{{[[TODO]]}} Walk #habit-tracker\nscheduled:: 2026-12-01')]; },
    ensurePage: async () => { writes++; return { uid: 'page', title: 'Page' }; },
    createBlock: async () => { writes++; return 'new'; }, todayTitle: () => 'December 1st, 2026', uid: () => 'newsource',
  } as unknown as RoamClient;
  await assert.rejects(createMetricEntry(roam, { name: 'walk', kind: 'habit', unit: '', aggregation: 'average' }, 0, '2026-12-01', 'Normal user page'), DuplicateHabitError);
  assert.equal(reads, 1); assert.equal(writes, 0);
});

test('entry creation permits ordinary user destinations and keeps actual zero', async () => {
  const created: string[] = [];
  const roam = { ensurePage: async (title: string) => { assert.equal(title, 'My regular journal'); return { uid: 'page', title }; }, createBlock: async (_uid: string, text: string) => { created.push(text); return 'new'; }, todayTitle: () => 'December 1st, 2026', uid: () => 'source000' } as unknown as RoamClient;
  await createMetricEntry(roam, definition, 0, '2026-12-01', 'My regular journal');
  assert.ok(created[0].includes('value:: 0')); assert.ok(created[0].includes('unit:: min'));
});
