(function exposeTaskManager(root, factory) {
  const manager = factory();
  if (typeof module === 'object' && module.exports) module.exports = manager;
  if (root) root.ASCII_GARDEN_TASKS = manager;
})(typeof window === 'undefined' ? null : window, function createTaskManager() {
  const MAX_TITLE_LENGTH = 80;
  const MAX_DESCRIPTION_LENGTH = 320;
  const TASK_REWARDS = Object.freeze({ quick: 2, standard: 5, complex: 10 });
  const TASK_SIZE_LABELS = Object.freeze({
    quick: 'Quick Task',
    standard: 'Standard Task',
    complex: 'Complex Task'
  });

  const cleanText = (value, maxLength) => typeof value === 'string'
    ? value.trim().slice(0, maxLength)
    : '';

  const timestampValue = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const date = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(date) && date >= 0 ? date : null;
  };

  const validSize = (size) => Object.prototype.hasOwnProperty.call(TASK_REWARDS, size);

  function normalizeStoredTasks(records, treeIds, defaultTreeId) {
    if (!Array.isArray(records)) return [];
    const allowedTrees = treeIds instanceof Set ? treeIds : new Set(treeIds || []);
    const seenIds = new Set();
    const normalized = [];

    for (const record of records) {
      if (!record || typeof record !== 'object' || Array.isArray(record)) continue;
      const id = typeof record.id === 'string' ? record.id.trim() : '';
      const title = cleanText(record.title, MAX_TITLE_LENGTH);
      const size = validSize(record.size) ? record.size : 'standard';
      const createdAt = timestampValue(record.createdAt);
      if (!id || !title || createdAt === null || seenIds.has(id)) continue;
      seenIds.add(id);

      const storedReward = record.rewardPoints === null || record.rewardPoints === undefined || record.rewardPoints === ''
        ? null
        : Number(record.rewardPoints);
      const rewardPoints = storedReward !== null && Number.isFinite(storedReward) && storedReward >= 0
        ? Math.floor(storedReward)
        : TASK_REWARDS[size];
      const completedAt = timestampValue(record.completedAt);
      const rewardGranted = record.rewardGranted === true;
      normalized.push({
        ...record,
        id,
        title,
        description: cleanText(record.description, MAX_DESCRIPTION_LENGTH),
        size,
        rewardPoints,
        createdAt,
        treeId: allowedTrees.has(record.treeId) ? record.treeId : defaultTreeId,
        completedAt,
        rewardGranted,
        rewardGrantedAt: timestampValue(record.rewardGrantedAt),
        archivedAt: timestampValue(record.archivedAt)
      });
    }
    return normalized;
  }

  function upgradeProfileTaskData(profile, dataVersion, treeIds, defaultTreeId) {
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return null;
    return {
      ...profile,
      dataVersion,
      tasks: normalizeStoredTasks(profile.tasks, treeIds, defaultTreeId)
    };
  }

  function createTaskRecord(input, options = {}) {
    const source = input && typeof input === 'object' ? input : {};
    const title = cleanText(source.title, MAX_TITLE_LENGTH);
    const description = cleanText(source.description, MAX_DESCRIPTION_LENGTH);
    const size = validSize(source.size) ? source.size : 'standard';
    const treeId = typeof options.treeId === 'string' ? options.treeId : '';
    const createdAt = timestampValue(options.now === undefined ? Date.now() : options.now);
    const id = typeof options.id === 'string' && options.id.trim() ? options.id.trim() : null;
    if (!title || !treeId || createdAt === null || !id) return null;

    return {
      id,
      title,
      description,
      size,
      rewardPoints: TASK_REWARDS[size],
      createdAt,
      completedAt: null,
      treeId,
      rewardGranted: false,
      rewardGrantedAt: null,
      archivedAt: null
    };
  }

  function updatePendingTask(task, changes) {
    if (!task || task.completedAt !== null || task.rewardGranted === true) return null;
    const source = changes && typeof changes === 'object' ? changes : {};
    const title = cleanText(source.title, MAX_TITLE_LENGTH);
    const description = cleanText(source.description, MAX_DESCRIPTION_LENGTH);
    const size = validSize(source.size) ? source.size : task.size;
    if (!title) return null;
    return {
      ...task,
      title,
      description,
      size,
      rewardPoints: TASK_REWARDS[size]
    };
  }

  function completeTaskRecord(task, now = Date.now()) {
    if (!task || typeof task !== 'object' || task.completedAt !== null || task.rewardGranted === true) {
      return { task, awarded: false, awardedPoints: 0 };
    }
    const completedAt = timestampValue(now);
    if (completedAt === null) return { task, awarded: false, awardedPoints: 0 };
    const size = validSize(task.size) ? task.size : 'standard';
    const storedReward = task.rewardPoints === null || task.rewardPoints === undefined || task.rewardPoints === ''
      ? null
      : Number(task.rewardPoints);
    const rewardPoints = storedReward !== null && Number.isFinite(storedReward) && storedReward >= 0
      ? Math.floor(storedReward)
      : TASK_REWARDS[size];
    const completedTask = {
      ...task,
      size,
      rewardPoints,
      completedAt,
      rewardGranted: true,
      rewardGrantedAt: completedAt
    };
    return { task: completedTask, awarded: true, awardedPoints: rewardPoints };
  }

  function deletePendingTask(task) {
    return Boolean(task && task.completedAt === null && task.rewardGranted !== true);
  }

  function archiveCompletedTask(task, now = Date.now()) {
    if (!task || task.completedAt === null) return null;
    const archivedAt = timestampValue(now);
    if (archivedAt === null) return null;
    return { ...task, archivedAt };
  }

  function getVisibleTasks(tasks, filter = 'all') {
    const visible = (Array.isArray(tasks) ? tasks : []).filter((task) => task && task.archivedAt === null);
    const filtered = filter === 'pending'
      ? visible.filter((task) => task.completedAt === null && task.rewardGranted !== true)
      : filter === 'completed'
        ? visible.filter((task) => task.completedAt !== null)
        : visible;
    return [...filtered].sort((a, b) => {
      const aCompleted = a.completedAt !== null;
      const bCompleted = b.completedAt !== null;
      if (filter === 'all' && aCompleted !== bCompleted) return aCompleted ? 1 : -1;
      const aDate = aCompleted ? a.completedAt : a.createdAt;
      const bDate = bCompleted ? b.completedAt : b.createdAt;
      return (bDate || 0) - (aDate || 0);
    });
  }

  function applyTreeReward(treeProgress, earnedPoints, stages) {
    const current = treeProgress && typeof treeProgress === 'object' ? treeProgress : {};
    const addition = Math.max(0, Math.floor(Number(earnedPoints) || 0));
    const points = Math.max(0, Math.floor(Number(current.points) || 0)) + addition;
    const focusedMs = Math.max(0, Number(current.focusedMs) || 0);
    const levels = Array.isArray(stages) ? stages : [];
    let stageId = levels.length ? levels[0].id : current.stageId || null;
    for (const stage of levels) {
      if (points >= stage.minPoints) stageId = stage.id;
      else break;
    }
    return { ...current, points, focusedMs, stageId };
  }

  return {
    MAX_TITLE_LENGTH,
    MAX_DESCRIPTION_LENGTH,
    TASK_REWARDS,
    TASK_SIZE_LABELS,
    normalizeStoredTasks,
    upgradeProfileTaskData,
    createTaskRecord,
    updatePendingTask,
    completeTaskRecord,
    deletePendingTask,
    archiveCompletedTask,
    getVisibleTasks,
    applyTreeReward
  };
});
