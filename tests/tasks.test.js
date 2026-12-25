const test = require('node:test');
const assert = require('node:assert/strict');
const tasks = require('../tasks.js');

const taskInput = (overrides = {}) => ({
  title: 'Write the outline',
  description: 'Set up the first draft',
  size: 'quick',
  ...overrides
});

const create = (overrides = {}, options = {}) => tasks.createTaskRecord(taskInput(overrides), {
  treeId: 'ancient-oak',
  now: 1_800_000_000_000,
  id: 'task-one',
  ...options
});

test('reward values are fixed constants for each task size', () => {
  assert.deepEqual(tasks.TASK_REWARDS, { quick: 2, standard: 5, complex: 10 });
});

test('creating a task stores its tree and reward without changing any tree balance', () => {
  const tree = { points: 12, focusedMs: 45_000, stageId: 'seedling' };
  const before = structuredClone(tree);
  const task = create();
  assert.equal(task.rewardPoints, 2);
  assert.equal(task.treeId, 'ancient-oak');
  assert.equal(task.createdAt, 1_800_000_000_000);
  assert.equal(task.completedAt, null);
  assert.equal(task.rewardGranted, false);
  assert.deepEqual(tree, before);
});

test('task creation trims and limits text and rejects an empty title', () => {
  const task = create({ title: `  ${'x'.repeat(100)}  `, description: ` ${'d'.repeat(400)} ` });
  assert.equal(task.title.length, tasks.MAX_TITLE_LENGTH);
  assert.equal(task.description.length, tasks.MAX_DESCRIPTION_LENGTH);
  assert.equal(create({ title: '  ' }), null);
});

test('editing a pending task updates text and reward size but never changes its tree', () => {
  const task = create();
  const updated = tasks.updatePendingTask(task, {
    title: 'Revised task', description: 'Updated note', size: 'complex', treeId: 'bonsai'
  });
  assert.equal(updated.title, 'Revised task');
  assert.equal(updated.description, 'Updated note');
  assert.equal(updated.size, 'complex');
  assert.equal(updated.rewardPoints, 10);
  assert.equal(updated.treeId, 'ancient-oak');
  assert.equal(updated.completedAt, null);
  assert.equal(updated.rewardGranted, false);
});

test('pending tasks can be deleted and completed tasks cannot', () => {
  const pending = create();
  const completed = tasks.completeTaskRecord(pending, 1_800_000_000_100).task;
  assert.equal(tasks.deletePendingTask(pending), true);
  assert.equal(tasks.deletePendingTask(completed), false);
});

test('Quick Task completion grants exactly 2 points once', () => {
  const result = tasks.completeTaskRecord(create(), 1_800_000_000_100);
  assert.equal(result.awarded, true);
  assert.equal(result.awardedPoints, 2);
  assert.equal(result.task.rewardGranted, true);
  assert.equal(result.task.rewardGrantedAt, 1_800_000_000_100);
  assert.equal(tasks.completeTaskRecord(result.task, 1_800_000_000_200).awarded, false);
});

test('Standard Task completion grants exactly 5 points', () => {
  const result = tasks.completeTaskRecord(create({ size: 'standard' }), 1_800_000_000_100);
  assert.equal(result.awardedPoints, 5);
});

test('Complex Task completion grants exactly 10 points', () => {
  const result = tasks.completeTaskRecord(create({ size: 'complex' }), 1_800_000_000_100);
  assert.equal(result.awardedPoints, 10);
});

test('repeated completion attempts cannot grant another reward', () => {
  const completed = tasks.completeTaskRecord(create(), 1_800_000_000_100).task;
  const second = tasks.completeTaskRecord(completed, 1_800_000_000_500);
  assert.equal(second.awarded, false);
  assert.equal(second.awardedPoints, 0);
  assert.equal(second.task.rewardGrantedAt, 1_800_000_000_100);
});

test('a completed reward remains granted after serializing and reloading LocalStorage data', () => {
  const completed = tasks.completeTaskRecord(create(), 1_800_000_000_100).task;
  const persisted = JSON.parse(JSON.stringify([completed]));
  const loaded = tasks.normalizeStoredTasks(persisted, new Set(['ancient-oak', 'bonsai']), 'ancient-oak');
  assert.equal(loaded[0].rewardGranted, true);
  assert.equal(tasks.completeTaskRecord(loaded[0], 1_800_000_001_000).awarded, false);
  assert.equal(loaded[0].rewardPoints, 2);
});

test('tree rewards update points and growth stage without adding focus time', () => {
  const initial = { points: 58, focusedMs: 47_000, stageId: 'seedling' };
  const updated = tasks.applyTreeReward(initial, 2, [
    { id: 'seedling', minPoints: 0 },
    { id: 'sprout', minPoints: 60 },
    { id: 'young-tree', minPoints: 300 }
  ]);
  assert.equal(updated.points, 60);
  assert.equal(updated.stageId, 'sprout');
  assert.equal(updated.focusedMs, 47_000);
  assert.equal(initial.points, 58);
});

test('tree association remains on the task if the selected garden tree changes', () => {
  const task = create({}, { treeId: 'pine-tree' });
  const completed = tasks.completeTaskRecord(task, 1_800_000_000_100).task;
  assert.equal(completed.treeId, 'pine-tree');
});

test('archiving hides a completed task but keeps its reward record', () => {
  const completed = tasks.completeTaskRecord(create(), 1_800_000_000_100).task;
  const archived = tasks.archiveCompletedTask(completed, 1_800_000_000_200);
  assert.equal(tasks.getVisibleTasks([archived], 'all').length, 0);
  assert.equal(archived.completedAt, 1_800_000_000_100);
  assert.equal(archived.rewardGranted, true);
  assert.equal(archived.rewardPoints, 2);
});

test('filters show all, pending, and completed tasks with pending first in All', () => {
  const first = create({}, { id: 'first' });
  const second = create({ size: 'standard' }, { id: 'second' });
  const completed = tasks.completeTaskRecord(second, 1_800_000_000_100).task;
  assert.deepEqual(tasks.getVisibleTasks([completed, first], 'all').map((task) => task.id), ['first', 'second']);
  assert.deepEqual(tasks.getVisibleTasks([completed, first], 'pending').map((task) => task.id), ['first']);
  assert.deepEqual(tasks.getVisibleTasks([completed, first], 'completed').map((task) => task.id), ['second']);
});

test('task profile upgrade from version 2 preserves existing focus, tree, and onboarding data', () => {
  const profile = {
    dataVersion: 2,
    totalFocusedMs: 900_000,
    completedSessions: 3,
    history: [{ id: 'focus-1', durationMs: 300_000 }],
    trees: { 'ancient-oak': { points: 25, focusedMs: 900_000, stageId: 'seedling' } },
    selectedTreeId: 'ancient-oak',
    onboardingComplete: true,
    currentSession: { id: 'active', status: 'paused' }
  };
  const upgraded = tasks.upgradeProfileTaskData(profile, 3, new Set(['ancient-oak']), 'ancient-oak');
  assert.equal(upgraded.dataVersion, 3);
  assert.deepEqual(upgraded.tasks, []);
  for (const key of ['totalFocusedMs', 'completedSessions', 'history', 'trees', 'selectedTreeId', 'onboardingComplete', 'currentSession']) {
    assert.deepEqual(upgraded[key], profile[key]);
  }
  assert.equal(profile.dataVersion, 2);
});

test('task storage normalization keeps granted rewards, deduplicates IDs, and ignores malformed records', () => {
  const task = tasks.completeTaskRecord(create(), 1_800_000_000_100).task;
  const records = [task, { ...task, title: 'duplicate' }, null, { id: 'invalid' }];
  const normalized = tasks.normalizeStoredTasks(records, new Set(['ancient-oak']), 'ancient-oak');
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].rewardGranted, true);
  assert.equal(normalized[0].rewardPoints, 2);
});
