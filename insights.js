(function exposeInsights(root, factory) {
  const insights = factory();
  if (typeof module === 'object' && module.exports) module.exports = insights;
  if (root) root.ASCII_GARDEN_INSIGHTS = insights;
})(typeof window === 'undefined' ? null : window, function createInsights() {
  const PERIOD_DAYS = { '7d': 7, '30d': 30 };
  const TIME_OF_DAY = [
    { id: 'night', label: 'Night / early', startHour: 0, endHour: 6 },
    { id: 'morning', label: 'Morning', startHour: 6, endHour: 12 },
    { id: 'afternoon', label: 'Afternoon', startHour: 12, endHour: 18 },
    { id: 'evening', label: 'Evening', startHour: 18, endHour: 24 }
  ];

  const finiteNonnegative = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
  };

  const timestampValue = (value) => {
    if (value === null || value === undefined || value === '') return null;
    if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
    if (typeof value === 'number' || (typeof value === 'string' && Number.isFinite(Number(value)))) {
      const number = Number(value);
      return Number.isFinite(new Date(number).getTime()) ? number : null;
    }
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  };

  const localDayStart = (value) => {
    const date = value instanceof Date ? value : new Date(value);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  };

  const addLocalDays = (date, amount) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);

  const localDayKey = (date) => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');

  const localMonthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

  function normalizeSessions(history) {
    if (!Array.isArray(history)) return [];
    const seenIds = new Set();
    const sessions = [];

    for (const entry of history) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      if (entry.status === 'running' || entry.status === 'paused') continue;
      const durationMs = finiteNonnegative(entry.durationMs);
      if (durationMs === null) continue;

      const idValue = entry.id === null || entry.id === undefined ? '' : String(entry.id).trim();
      if (idValue && seenIds.has(idValue)) continue;
      if (idValue) seenIds.add(idValue);

      const activity = typeof entry.activity === 'string' && entry.activity.trim()
        ? entry.activity.trim()
        : null;
      const treeId = typeof entry.treeId === 'string' && entry.treeId.trim()
        ? entry.treeId.trim()
        : null;
      const pointsValue = finiteNonnegative(entry.points);

      sessions.push({
        id: idValue || null,
        activity,
        treeId,
        startedAt: timestampValue(entry.startedAt),
        durationMs,
        points: pointsValue === null ? null : Math.floor(pointsValue)
      });
    }
    return sessions;
  }

  function getPeriodStart(periodId, now = Date.now()) {
    const days = PERIOD_DAYS[periodId];
    if (!days) return null;
    return addLocalDays(localDayStart(now), -(days - 1));
  }

  function filterSessionsByPeriod(sessions, periodId, now = Date.now()) {
    if (!Array.isArray(sessions)) return [];
    const nowValue = timestampValue(now);
    if (nowValue === null) return [];
    if (periodId === 'all') {
      return sessions.filter((session) => session && (session.startedAt === null || session.startedAt <= nowValue));
    }

    const start = getPeriodStart(periodId, nowValue);
    if (!start) return [];
    const startAt = start.getTime();
    return sessions.filter((session) =>
      session && Number.isFinite(session.startedAt) && session.startedAt >= startAt && session.startedAt <= nowValue
    );
  }

  function aggregateByLocalDay(sessions) {
    const grouped = new Map();
    for (const session of sessions || []) {
      if (!Number.isFinite(session?.startedAt)) continue;
      const date = new Date(session.startedAt);
      const key = localDayKey(date);
      if (!grouped.has(key)) grouped.set(key, { key, date: localDayStart(date), totalMs: 0, sessionCount: 0 });
      const bucket = grouped.get(key);
      bucket.totalMs += session.durationMs;
      bucket.sessionCount += 1;
    }
    return [...grouped.values()].sort((a, b) => a.key.localeCompare(b.key));
  }

  function aggregateByLocalMonth(sessions) {
    const grouped = new Map();
    for (const session of sessions || []) {
      if (!Number.isFinite(session?.startedAt)) continue;
      const date = new Date(session.startedAt);
      const key = localMonthKey(date);
      if (!grouped.has(key)) {
        grouped.set(key, {
          key,
          date: new Date(date.getFullYear(), date.getMonth(), 1),
          totalMs: 0,
          sessionCount: 0
        });
      }
      const bucket = grouped.get(key);
      bucket.totalMs += session.durationMs;
      bucket.sessionCount += 1;
    }
    return [...grouped.values()].sort((a, b) => a.key.localeCompare(b.key));
  }

  function normalizeTaskCompletions(tasks) {
    if (!Array.isArray(tasks)) return [];
    const seenIds = new Set();
    const completed = [];
    for (const task of tasks) {
      if (!task || typeof task !== 'object' || Array.isArray(task)) continue;
      const id = typeof task.id === 'string' ? task.id.trim() : '';
      const completedAt = timestampValue(task.completedAt);
      if (!id || seenIds.has(id) || completedAt === null) continue;
      seenIds.add(id);
      const points = finiteNonnegative(task.rewardPoints);
      completed.push({
        id,
        completedAt,
        rewardPoints: task.rewardGranted === true && points !== null ? Math.floor(points) : 0
      });
    }
    return completed;
  }

  function aggregateTaskCompletions(tasks) {
    const grouped = new Map();
    for (const task of tasks || []) {
      if (!Number.isFinite(task?.completedAt)) continue;
      const date = new Date(task.completedAt);
      const key = localDayKey(date);
      if (!grouped.has(key)) grouped.set(key, {
        key,
        date: localDayStart(date),
        completedCount: 0,
        pointsEarned: 0
      });
      const bucket = grouped.get(key);
      bucket.completedCount += 1;
      bucket.pointsEarned += task.rewardPoints;
    }
    return [...grouped.values()].sort((a, b) => a.key.localeCompare(b.key));
  }

  function aggregateTaskCompletionsByMonth(tasks) {
    const grouped = new Map();
    for (const task of tasks || []) {
      if (!Number.isFinite(task?.completedAt)) continue;
      const date = new Date(task.completedAt);
      const key = localMonthKey(date);
      if (!grouped.has(key)) grouped.set(key, {
        key,
        date: new Date(date.getFullYear(), date.getMonth(), 1),
        completedCount: 0,
        pointsEarned: 0
      });
      const bucket = grouped.get(key);
      bucket.completedCount += 1;
      bucket.pointsEarned += task.rewardPoints;
    }
    return [...grouped.values()].sort((a, b) => a.key.localeCompare(b.key));
  }

  function buildTaskCompletionSeries(tasks, periodId, now = Date.now()) {
    const nowValue = timestampValue(now);
    if (nowValue === null) return [];
    const source = (Array.isArray(tasks) ? tasks : []).filter((task) =>
      Number.isFinite(task?.completedAt) && task.completedAt <= nowValue
    );
    if (periodId === '7d') {
      const start = getPeriodStart('7d', nowValue);
      const lookup = new Map(aggregateTaskCompletions(source).map((day) => [day.key, day]));
      return Array.from({ length: 7 }, (_, offset) => {
        const date = addLocalDays(start, offset);
        const key = localDayKey(date);
        const found = lookup.get(key);
        return {
          key,
          startDate: date,
          endDate: date,
          completedCount: found?.completedCount || 0,
          pointsEarned: found?.pointsEarned || 0
        };
      });
    }
    if (periodId === '30d') {
      const start = getPeriodStart('30d', nowValue);
      const buckets = new Map();
      for (let offset = 0; offset < 30; offset += 1) {
        const date = addLocalDays(start, offset);
        const monday = addLocalDays(date, -((date.getDay() + 6) % 7));
        const key = localDayKey(monday);
        if (!buckets.has(key)) buckets.set(key, {
          key,
          startDate: date,
          endDate: date,
          completedCount: 0,
          pointsEarned: 0
        });
        buckets.get(key).endDate = date;
      }
      const lookup = new Map([...buckets.values()].map((bucket) => [bucket.key, bucket]));
      for (const task of source) {
        const date = new Date(task.completedAt);
        if (date < start || task.completedAt > nowValue) continue;
        const monday = addLocalDays(localDayStart(date), -((date.getDay() + 6) % 7));
        const bucket = lookup.get(localDayKey(monday));
        if (!bucket) continue;
        bucket.completedCount += 1;
        bucket.pointsEarned += task.rewardPoints;
      }
      return [...buckets.values()];
    }
    if (periodId === 'all') {
      return aggregateTaskCompletionsByMonth(source).map((bucket) => ({
        ...bucket,
        startDate: bucket.date,
        endDate: bucket.date
      }));
    }
    return [];
  }

  function filterTasksByPeriod(tasks, periodId, now = Date.now()) {
    if (!Array.isArray(tasks)) return [];
    const nowValue = timestampValue(now);
    if (nowValue === null) return [];
    const dated = tasks.filter((task) => Number.isFinite(task?.completedAt) && task.completedAt <= nowValue);
    if (periodId === 'all') return dated;
    const start = getPeriodStart(periodId, nowValue);
    if (!start) return [];
    return dated.filter((task) => task.completedAt >= start.getTime());
  }

  function buildTaskInsights(taskRecords, periodId = '7d', now = Date.now()) {
    const selectedPeriod = (Object.prototype.hasOwnProperty.call(PERIOD_DAYS, periodId) || periodId === 'all')
      ? periodId
      : '7d';
    const nowValue = timestampValue(now);
    const completed = normalizeTaskCompletions(taskRecords)
      .filter((task) => task.completedAt <= nowValue);
    const inPeriod = filterTasksByPeriod(completed, selectedPeriod, nowValue);
    const taskPointsEarned = inPeriod.reduce((total, task) => total + task.rewardPoints, 0);
    return {
      periodId: selectedPeriod,
      validCompletedCount: completed.length,
      tasksCompleted: inPeriod.length,
      taskPointsEarned,
      completionHistory: buildTaskCompletionSeries(inPeriod, selectedPeriod, nowValue)
    };
  }

  function aggregateByActivity(sessions) {
    const grouped = new Map();
    for (const session of sessions || []) {
      const activity = session.activity || null;
      const key = activity || '__unrecorded_activity__';
      if (!grouped.has(key)) grouped.set(key, {
        activity,
        label: activity || 'Activity not recorded',
        totalMs: 0,
        sessionCount: 0
      });
      const row = grouped.get(key);
      row.totalMs += session.durationMs;
      row.sessionCount += 1;
    }
    const rows = [...grouped.values()];
    const totalMs = rows.reduce((total, row) => total + row.totalMs, 0);
    return rows
      .map((row) => ({
        ...row,
        percent: totalMs > 0 ? (row.totalMs / totalMs) * 100 : 0,
        averageMs: row.sessionCount > 0 ? row.totalMs / row.sessionCount : null
      }))
      .sort((a, b) => b.totalMs - a.totalMs || b.sessionCount - a.sessionCount || a.label.localeCompare(b.label));
  }

  function aggregateByTree(sessions) {
    const grouped = new Map();
    for (const session of sessions || []) {
      const treeId = session.treeId || null;
      const key = treeId || '__unrecorded_tree__';
      if (!grouped.has(key)) grouped.set(key, {
        treeId,
        totalMs: 0,
        sessionCount: 0,
        points: 0,
        sessionsWithPoints: 0
      });
      const row = grouped.get(key);
      row.totalMs += session.durationMs;
      row.sessionCount += 1;
      if (session.points !== null) {
        row.points += session.points;
        row.sessionsWithPoints += 1;
      }
    }
    return [...grouped.values()].sort((a, b) => b.totalMs - a.totalMs || b.points - a.points);
  }

  function aggregateByWeekday(sessions) {
    const values = Array.from({ length: 7 }, (_, index) => ({ weekdayIndex: index, totalMs: 0, sessionCount: 0 }));
    for (const session of sessions || []) {
      if (!Number.isFinite(session?.startedAt)) continue;
      const localIndex = (new Date(session.startedAt).getDay() + 6) % 7;
      values[localIndex].totalMs += session.durationMs;
      values[localIndex].sessionCount += 1;
    }
    return values;
  }

  function buildFocusSeries(sessions, periodId, now = Date.now()) {
    const source = Array.isArray(sessions) ? sessions : [];
    const nowValue = timestampValue(now);
    if (nowValue === null) return [];
    const dated = source.filter((session) => Number.isFinite(session?.startedAt) && session.startedAt <= nowValue);

    if (periodId === '7d') {
      const start = getPeriodStart('7d', nowValue);
      const days = aggregateByLocalDay(dated);
      const lookup = new Map(days.map((day) => [day.key, day]));
      return Array.from({ length: 7 }, (_, offset) => {
        const date = addLocalDays(start, offset);
        const key = localDayKey(date);
        const found = lookup.get(key);
        return {
          key,
          startDate: date,
          endDate: date,
          totalMs: found?.totalMs || 0,
          sessionCount: found?.sessionCount || 0
        };
      });
    }

    if (periodId === '30d') {
      const start = getPeriodStart('30d', nowValue);
      const buckets = new Map();
      for (let offset = 0; offset < 30; offset += 1) {
        const date = addLocalDays(start, offset);
        const monday = addLocalDays(date, -((date.getDay() + 6) % 7));
        const key = localDayKey(monday);
        if (!buckets.has(key)) buckets.set(key, {
          key,
          startDate: date,
          endDate: date,
          totalMs: 0,
          sessionCount: 0
        });
        buckets.get(key).endDate = date;
      }
      const lookup = new Map([...buckets.values()].map((bucket) => [bucket.key, bucket]));
      for (const session of dated) {
        const date = new Date(session.startedAt);
        if (date < start || date > nowValue) continue;
        const monday = addLocalDays(localDayStart(date), -((date.getDay() + 6) % 7));
        const bucket = lookup.get(localDayKey(monday));
        if (bucket) {
          bucket.totalMs += session.durationMs;
          bucket.sessionCount += 1;
        }
      }
      return [...buckets.values()];
    }

    if (periodId === 'all') return aggregateByLocalMonth(dated);
    return [];
  }

  function filterByRange(sessions, startAt, endAt, endExclusive = false) {
    return sessions.filter((session) => Number.isFinite(session.startedAt)
      && session.startedAt >= startAt
      && (endExclusive ? session.startedAt < endAt : session.startedAt <= endAt));
  }

  function compareSevenDayPeriods(sessions, now = Date.now()) {
    const nowValue = timestampValue(now);
    const currentStart = getPeriodStart('7d', nowValue);
    const previousStart = addLocalDays(currentStart, -7);
    const current = filterByRange(sessions || [], currentStart.getTime(), nowValue);
    const previous = filterByRange(sessions || [], previousStart.getTime(), currentStart.getTime(), true);
    const currentFocusMs = current.reduce((total, session) => total + session.durationMs, 0);
    const previousFocusMs = previous.reduce((total, session) => total + session.durationMs, 0);
    const focusDeltaMs = currentFocusMs - previousFocusMs;
    const sessionDelta = current.length - previous.length;
    const focusChangePercent = previousFocusMs > 0 ? (focusDeltaMs / previousFocusMs) * 100 : null;
    const sessionChangePercent = previous.length > 0 ? (sessionDelta / previous.length) * 100 : null;

    let trend = 'similar';
    if (previousFocusMs === 0 && currentFocusMs === 0) trend = 'no-focus';
    else if (previousFocusMs === 0) trend = 'more';
    else if (focusChangePercent > 5) trend = 'more';
    else if (focusChangePercent < -5) trend = 'less';

    return {
      currentFocusMs,
      previousFocusMs,
      currentSessions: current.length,
      previousSessions: previous.length,
      focusDeltaMs,
      sessionDelta,
      focusChangePercent,
      sessionChangePercent,
      trend
    };
  }

  function currentWeekSessions(sessions, now = Date.now()) {
    const nowValue = timestampValue(now);
    if (nowValue === null) return [];
    const today = localDayStart(nowValue);
    const monday = addLocalDays(today, -((today.getDay() + 6) % 7));
    return filterByRange(sessions || [], monday.getTime(), nowValue);
  }

  function buildInsights(history, treeProgress, treeLibrary, periodId = '7d', now = Date.now(), taskRecords = []) {
    const selectedPeriod = (Object.prototype.hasOwnProperty.call(PERIOD_DAYS, periodId) || periodId === 'all')
      ? periodId
      : '7d';
    const allSessions = normalizeSessions(history);
    const sessions = filterSessionsByPeriod(allSessions, selectedPeriod, now);
    const totalFocusMs = sessions.reduce((total, session) => total + session.durationMs, 0);
    const dateKeys = new Set(sessions
      .filter((session) => Number.isFinite(session.startedAt))
      .map((session) => localDayKey(new Date(session.startedAt))));
    const activityBreakdown = aggregateByActivity(sessions);
    const weekdays = aggregateByWeekday(sessions);
    const highestWeekdayMs = Math.max(...weekdays.map((day) => day.totalMs), 0);
    const mostFocusedDays = highestWeekdayMs > 0
      ? weekdays.filter((day) => day.totalMs === highestWeekdayMs)
      : [];
    const hourGroups = TIME_OF_DAY.map((bucket) => ({ ...bucket, sessionCount: 0 }));
    let sessionsWithStartTimes = 0;
    for (const session of sessions) {
      if (!Number.isFinite(session.startedAt)) continue;
      const hour = new Date(session.startedAt).getHours();
      const bucket = hourGroups.find((item) => hour >= item.startHour && hour < item.endHour);
      if (bucket) {
        bucket.sessionCount += 1;
        sessionsWithStartTimes += 1;
      }
    }
    const highestStartCount = Math.max(...hourGroups.map((item) => item.sessionCount), 0);
    const commonStartTimes = highestStartCount > 0
      ? hourGroups.filter((item) => item.sessionCount === highestStartCount)
      : [];

    const trees = (Array.isArray(treeLibrary) ? treeLibrary : []).map((tree) => {
      const progress = treeProgress && treeProgress[tree.id] && typeof treeProgress[tree.id] === 'object'
        ? treeProgress[tree.id]
        : null;
      return {
        id: tree.id,
        name: tree.name,
        stageId: progress && typeof progress.stageId === 'string' ? progress.stageId : null,
        points: progress ? finiteNonnegative(progress.points) : null,
        focusedMs: progress ? finiteNonnegative(progress.focusedMs) : null
      };
    });
    const knownTreeFocusMs = trees.reduce((total, tree) => total + (tree.focusedMs === null ? 0 : tree.focusedMs), 0);
    for (const tree of trees) {
      tree.focusSharePercent = tree.focusedMs !== null && knownTreeFocusMs > 0
        ? (tree.focusedMs / knownTreeFocusMs) * 100
        : null;
    }

    const taskInsights = buildTaskInsights(taskRecords, selectedPeriod, now);
    const knownFocusPointSessions = sessions.filter((session) => session.points !== null);
    const growthSources = {
      focusPoints: knownFocusPointSessions.reduce((total, session) => total + session.points, 0),
      focusPointRecords: knownFocusPointSessions.length,
      focusPointSessionsMissing: sessions.length - knownFocusPointSessions.length,
      taskPoints: taskInsights.taskPointsEarned,
      totalTreeGrowth: trees.reduce((total, tree) => total + (tree.points === null ? 0 : tree.points), 0)
    };

    const weekSessions = currentWeekSessions(allSessions, now);
    const weeklyActivity = aggregateByActivity(weekSessions);
    const weeklyWeekdays = aggregateByWeekday(weekSessions);
    const weeklyPeak = Math.max(...weeklyWeekdays.map((day) => day.totalMs), 0);
    const weeklyMostFocusedDays = weeklyPeak > 0
      ? weeklyWeekdays.filter((day) => day.totalMs === weeklyPeak)
      : [];
    const weeklyTrees = aggregateByTree(weekSessions).filter((tree) => tree.treeId);
    const weeklyPointsRecords = weekSessions.filter((session) => session.points !== null).length;

    return {
      periodId: selectedPeriod,
      sessions,
      validHistoryCount: allSessions.length,
      undatedHistoryCount: allSessions.filter((session) => session.startedAt === null).length,
      totalFocusMs,
      completedSessions: sessions.length,
      averageSessionMs: sessions.length > 0 ? totalFocusMs / sessions.length : null,
      focusDays: dateKeys.size,
      focusSeries: buildFocusSeries(sessions, selectedPeriod, now),
      activityBreakdown,
      patterns: {
        weekdays,
        mostFocusedDays,
        highestWeekdayMs,
        averageByActivity: activityBreakdown,
        startTimes: hourGroups,
        commonStartTimes,
        sessionsWithStartTimes
      },
      comparison: compareSevenDayPeriods(allSessions, now),
      taskInsights,
      growthSources,
      weekly: {
        sessions: weekSessions.length,
        totalFocusMs: weekSessions.reduce((total, session) => total + session.durationMs, 0),
        activities: weeklyActivity,
        days: aggregateByLocalDay(weekSessions),
        mostFocusedDays: weeklyMostFocusedDays,
        highestWeekdayMs: weeklyPeak,
        trees: weeklyTrees,
        sessionsWithRecordedPoints: weeklyPointsRecords
      },
      trees
    };
  }

  return {
    normalizeSessions,
    getPeriodStart,
    filterSessionsByPeriod,
    aggregateByLocalDay,
    aggregateByLocalMonth,
    aggregateByActivity,
    aggregateByTree,
    aggregateByWeekday,
    buildFocusSeries,
    compareSevenDayPeriods,
    currentWeekSessions,
    normalizeTaskCompletions,
    filterTasksByPeriod,
    buildTaskCompletionSeries,
    buildTaskInsights,
    buildInsights
  };
});
