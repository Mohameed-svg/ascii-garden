const test = require('node:test');
const assert = require('node:assert/strict');
const insights = require('../insights.js');

const localDate = (year, month, day, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).getTime();

const session = (id, startedAt, durationMs, activity = 'Study', treeId = 'ancient-oak', points = 0) => ({
  id,
  startedAt,
  durationMs,
  activity,
  treeId,
  points
});

test('empty history produces zeroed insights and seven empty daily buckets', () => {
  const result = insights.buildInsights([], {}, [], '7d', localDate(2026, 4, 15));
  assert.equal(result.validHistoryCount, 0);
  assert.equal(result.totalFocusMs, 0);
  assert.equal(result.completedSessions, 0);
  assert.equal(result.focusDays, 0);
  assert.equal(result.focusSeries.length, 7);
  assert.ok(result.focusSeries.every((day) => day.totalMs === 0));
});

test('one completed session contributes actual duration and one focus day', () => {
  const result = insights.buildInsights(
    [session('one', localDate(2026, 4, 15, 9), 25 * 60_000, 'Reading')],
    {}, [], '7d', localDate(2026, 4, 15, 18)
  );
  assert.equal(result.totalFocusMs, 25 * 60_000);
  assert.equal(result.completedSessions, 1);
  assert.equal(result.averageSessionMs, 25 * 60_000);
  assert.equal(result.focusDays, 1);
  assert.equal(result.activityBreakdown[0].label, 'Reading');
  assert.equal(result.patterns.commonStartTimes[0].id, 'morning');
});

test('multiple sessions on one day aggregate duration, activity time, and counts', () => {
  const history = [
    session('a', localDate(2026, 4, 15, 9), 20 * 60_000, 'Study'),
    session('b', localDate(2026, 4, 15, 15), 40 * 60_000, 'Study'),
    session('c', localDate(2026, 4, 15, 18), 30 * 60_000, 'Reading')
  ];
  const result = insights.buildInsights(history, {}, [], '7d', localDate(2026, 4, 15, 23));
  const activeDay = result.focusSeries.find((day) => day.totalMs > 0);
  assert.equal(result.completedSessions, 3);
  assert.equal(activeDay.totalMs, 90 * 60_000);
  assert.equal(activeDay.sessionCount, 3);
  assert.equal(result.activityBreakdown[0].label, 'Study');
  assert.equal(result.activityBreakdown[0].percent, (2 / 3) * 100);
});

test('local day and month aggregation use calendar boundaries', () => {
  const history = [
    session('a', localDate(2026, 3, 31, 23, 59), 10),
    session('b', localDate(2026, 4, 1, 0, 1), 20),
    session('c', localDate(2026, 4, 1, 10), 30)
  ];
  const normalized = insights.normalizeSessions(history);
  assert.equal(insights.aggregateByLocalDay(normalized).length, 2);
  assert.equal(insights.aggregateByLocalMonth(normalized).length, 2);
  assert.equal(insights.aggregateByLocalDay(normalized)[1].sessionCount, 2);
  assert.equal(insights.aggregateByLocalMonth(normalized)[1].totalMs, 50);
});

test('last 7 and 30 day filters exclude sessions outside local calendar windows', () => {
  const now = localDate(2026, 4, 15, 14);
  const history = [
    session('too-old-7', localDate(2026, 4, 8, 0), 1),
    session('start-7', localDate(2026, 4, 9, 0), 2),
    session('today', localDate(2026, 4, 15, 13), 3),
    session('future', localDate(2026, 4, 15, 15), 4),
    session('too-old-30', localDate(2026, 3, 16, 0), 5),
    session('start-30', localDate(2026, 3, 17, 0), 6)
  ];
  const normalized = insights.normalizeSessions(history);
  assert.deepEqual(insights.filterSessionsByPeriod(normalized, '7d', now).map((item) => item.id), ['start-7', 'today']);
  assert.deepEqual(insights.filterSessionsByPeriod(normalized, '30d', now).map((item) => item.id), ['too-old-7', 'start-7', 'today', 'start-30']);
  assert.equal(insights.buildFocusSeries(insights.filterSessionsByPeriod(normalized, '30d', now), '30d', now).length <= 5, true);
});

test('all time includes complete durations and monthly series skips sessions with no date', () => {
  const history = [
    session('jan', localDate(2026, 1, 7), 100),
    session('mar', localDate(2026, 3, 7), 200),
    { id: 'undated', durationMs: 300, activity: 'Work', treeId: 'pine-tree', points: 2 }
  ];
  const result = insights.buildInsights(history, {}, [], 'all', localDate(2026, 4, 1));
  assert.equal(result.totalFocusMs, 600);
  assert.equal(result.completedSessions, 3);
  assert.equal(result.focusDays, 2);
  assert.equal(result.undatedHistoryCount, 1);
  assert.deepEqual(result.focusSeries.map((month) => month.key), ['2026-01', '2026-03']);
});

test('seven-day comparison uses the current seven local days and previous seven days', () => {
  const now = localDate(2026, 4, 15, 20);
  const history = [
    session('previous-a', localDate(2026, 4, 2, 9), 60),
    session('previous-b', localDate(2026, 4, 8, 9), 60),
    session('current', localDate(2026, 4, 10, 9), 180),
    session('older', localDate(2026, 4, 1, 9), 900)
  ];
  const result = insights.compareSevenDayPeriods(insights.normalizeSessions(history), now);
  assert.equal(result.currentFocusMs, 180);
  assert.equal(result.previousFocusMs, 120);
  assert.equal(result.currentSessions, 1);
  assert.equal(result.previousSessions, 2);
  assert.equal(result.trend, 'more');
});

test('running and paused records are excluded from completed session analytics', () => {
  const history = [
    session('done', localDate(2026, 4, 15), 120),
    { ...session('running', localDate(2026, 4, 15), 999), status: 'running' },
    { ...session('paused', localDate(2026, 4, 15), 999), status: 'paused' }
  ];
  const normalized = insights.normalizeSessions(history);
  assert.deepEqual(normalized.map((item) => item.id), ['done']);
});

test('incomplete and invalid records are safely omitted; IDs are counted once', () => {
  const history = [
    session('duplicate', localDate(2026, 4, 15), 120),
    session('duplicate', localDate(2026, 4, 15), 900),
    { id: 'missing-duration', startedAt: localDate(2026, 4, 15) },
    session('negative', localDate(2026, 4, 15), -1),
    null
  ];
  const normalized = insights.normalizeSessions(history);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].durationMs, 120);
});

test('different activities and trees are grouped without mixing their totals', () => {
  const history = [
    session('oak-a', localDate(2026, 4, 14), 60, 'Study', 'ancient-oak', 1),
    session('pine-a', localDate(2026, 4, 15), 180, 'Code', 'pine-tree', 3),
    session('oak-b', localDate(2026, 4, 15), 60, 'Study', 'ancient-oak', 1)
  ];
  const result = insights.buildInsights(history, {
    'ancient-oak': { points: 2, focusedMs: 120_000, stageId: 'seedling' },
    'pine-tree': { points: 3, focusedMs: 180_000, stageId: 'seedling' }
  }, [{ id: 'ancient-oak', name: 'Ancient Oak' }, { id: 'pine-tree', name: 'Pine Tree' }], 'all', localDate(2026, 4, 15, 23));
  assert.equal(result.totalFocusMs, 300);
  assert.deepEqual(result.activityBreakdown.map((row) => [row.label, row.totalMs]), [['Code', 180], ['Study', 120]]);
  assert.deepEqual(insights.aggregateByTree(result.sessions).map((row) => [row.treeId, row.totalMs]), [['pine-tree', 180], ['ancient-oak', 120]]);
  assert.equal(result.trees.reduce((sum, tree) => sum + tree.focusedMs, 0), 300_000);
  assert.equal(result.trees[0].focusSharePercent + result.trees[1].focusSharePercent, 100);
  assert.equal(result.totalFocusMs, 300, 'tree aggregates are not added to history totals');
});

test('weekly report is based on completed current-week records only', () => {
  const now = localDate(2026, 4, 15, 18);
  const result = insights.buildInsights([
    session('monday', localDate(2026, 4, 13, 8), 100, 'Study', 'ancient-oak', 1),
    session('today', localDate(2026, 4, 15, 8), 300, 'Code', 'pine-tree', 4),
    session('last-week', localDate(2026, 4, 12, 23), 900, 'Work', 'bonsai', 9)
  ], {}, [], 'all', now);
  assert.equal(result.weekly.sessions, 2);
  assert.equal(result.weekly.totalFocusMs, 400);
  assert.equal(result.weekly.activities[0].label, 'Code');
  assert.equal(result.weekly.days.length, 2);
});

test('local date windows use calendar arithmetic across daylight-saving changes', () => {
  const now = new Date(2026, 10, 2, 12).getTime();
  const start = insights.getPeriodStart('7d', now);
  assert.equal(start.getHours(), 0);
  assert.equal(start.getDate(), 27);
  assert.equal(start.getMonth(), 9);
  assert.equal(insights.buildFocusSeries([], '7d', now).length, 7);
});

test('task insight totals and history use completion dates and granted rewards only', () => {
  const now = localDate(2026, 4, 15, 20);
  const tasks = [
    { id: 'quick', completedAt: localDate(2026, 4, 15, 9), rewardPoints: 2, rewardGranted: true },
    { id: 'standard', completedAt: localDate(2026, 4, 15, 15), rewardPoints: 5, rewardGranted: true, archivedAt: localDate(2026, 4, 15, 16) },
    { id: 'pending', completedAt: null, rewardPoints: 10, rewardGranted: false },
    { id: 'ungranted', completedAt: localDate(2026, 4, 14, 12), rewardPoints: 10, rewardGranted: false }
  ];
  const result = insights.buildTaskInsights(tasks, '7d', now);
  assert.equal(result.tasksCompleted, 3);
  assert.equal(result.taskPointsEarned, 7);
  assert.equal(result.completionHistory.length, 7);
  const today = result.completionHistory.find((day) => day.completedCount === 2);
  assert.equal(today.pointsEarned, 7);
});

test('task completion history groups recent weeks and all-time months', () => {
  const tasks = insights.normalizeTaskCompletions([
    { id: 'march', completedAt: localDate(2026, 3, 10, 11), rewardPoints: 2, rewardGranted: true },
    { id: 'april', completedAt: localDate(2026, 4, 15, 11), rewardPoints: 10, rewardGranted: true }
  ]);
  const all = insights.buildTaskCompletionSeries(tasks, 'all', localDate(2026, 4, 15, 20));
  const recent = insights.buildTaskCompletionSeries(tasks, '30d', localDate(2026, 4, 15, 20));
  assert.deepEqual(all.map((month) => month.key), ['2026-03', '2026-04']);
  assert.ok(recent.length >= 4 && recent.length <= 5);
  assert.equal(recent.reduce((sum, bucket) => sum + bucket.completedCount, 0), 1);
});

test('task points stay separate from focus time, focus points, and cumulative tree growth', () => {
  const now = localDate(2026, 4, 15, 20);
  const result = insights.buildInsights(
    [session('focus-one', localDate(2026, 4, 15, 9), 25 * 60_000, 'Study', 'ancient-oak', 25)],
    { 'ancient-oak': { points: 32, focusedMs: 25 * 60_000, stageId: 'seedling' } },
    [{ id: 'ancient-oak', name: 'Ancient Oak' }],
    '7d',
    now,
    [
      { id: 'task-one', completedAt: localDate(2026, 4, 15, 10), rewardPoints: 2, rewardGranted: true },
      { id: 'task-two', completedAt: localDate(2026, 4, 15, 11), rewardPoints: 5, rewardGranted: true }
    ]
  );
  assert.equal(result.totalFocusMs, 25 * 60_000);
  assert.equal(result.completedSessions, 1);
  assert.equal(result.taskInsights.tasksCompleted, 2);
  assert.equal(result.taskInsights.taskPointsEarned, 7);
  assert.equal(result.growthSources.focusPoints, 25);
  assert.equal(result.growthSources.taskPoints, 7);
  assert.equal(result.growthSources.totalTreeGrowth, 32);
  assert.equal(result.growthSources.totalTreeGrowth, 32, 'tree aggregate is shown once, not added to history again');
});

test('task-only history is available to Insights without inventing focus sessions', () => {
  const result = insights.buildInsights([], {}, [], 'all', localDate(2026, 4, 15, 20), [
    { id: 'task-one', completedAt: localDate(2026, 4, 15, 10), rewardPoints: 5, rewardGranted: true }
  ]);
  assert.equal(result.validHistoryCount, 0);
  assert.equal(result.completedSessions, 0);
  assert.equal(result.totalFocusMs, 0);
  assert.equal(result.taskInsights.validCompletedCount, 1);
  assert.equal(result.taskInsights.tasksCompleted, 1);
  assert.equal(result.taskInsights.taskPointsEarned, 5);
});
