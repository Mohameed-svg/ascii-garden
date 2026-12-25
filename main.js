const buildAncientOakArtwork = (columns, rows, foliageCount, branchCount, rootCount, density) => {
  const crownRegions = [
    [.50, .31, .18, .22], [.38, .26, .15, .17], [.62, .25, .16, .17],
    [.24, .36, .14, .16], [.77, .34, .14, .18], [.14, .43, .09, .12],
    [.88, .40, .09, .15], [.36, .49, .16, .14], [.55, .47, .17, .16],
    [.71, .45, .12, .13]
  ];
  const branchPaths = [
    [.50, .62, .50, .40], [.50, .48, .35, .32], [.35, .32, .22, .35],
    [.35, .32, .39, .20], [.50, .42, .48, .22], [.50, .48, .66, .34],
    [.66, .34, .81, .30], [.66, .34, .63, .20], [.50, .56, .36, .46],
    [.50, .55, .68, .46], [.22, .35, .16, .27], [.81, .30, .89, .38],
    [.36, .46, .23, .42], [.68, .46, .79, .44], [.50, .40, .55, .29],
    [.50, .43, .43, .29], [.23, .42, .18, .48], [.79, .44, .87, .48]
  ];
  const rootPaths = [
    [.50, .76, .46, .87], [.46, .87, .39, .99], [.46, .87, .30, .94],
    [.50, .76, .55, .87], [.55, .87, .63, .99], [.55, .87, .72, .94],
    [.50, .81, .49, .99], [.48, .84, .40, .97], [.53, .84, .60, .97],
    [.48, .85, .26, .99], [.52, .85, .76, .99], [.32, .94, .20, .99],
    [.70, .94, .83, .99]
  ];
  const hash = (x, y, salt = 0) => {
    let value = Math.imul(x + salt * 97, 374761393) ^ Math.imul(y + salt * 53, 668265263);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  };
  const measurePath = (x, y, path, radius) => {
    const [x1, y1, x2, y2] = path;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared
      ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSquared))
      : 0;
    const distance = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
    return distance <= radius ? t : -1;
  };

  const branchRadius = Math.max(.55, columns * .009);
  const branchGap = branchRadius + Math.max(.35, columns * .006);
  const branchSegments = branchPaths.slice(0, branchCount).map(([x1, y1, x2, y2]) => [
    x1 * (columns - 1), y1 * (rows - 1), x2 * (columns - 1), y2 * (rows - 1)
  ]);
  const rootSegments = rootPaths.slice(0, rootCount).map(([x1, y1, x2, y2]) => [
    x1 * (columns - 1), y1 * (rows - 1), x2 * (columns - 1), y2 * (rows - 1)
  ]);
  const activeRegions = crownRegions.slice(0, foliageCount);
  const center = (columns - 1) / 2;
  const lines = [];

  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < columns; x++) {
      const nx = x / (columns - 1);
      const ny = y / (rows - 1);
      const organicEdge = Math.sin(x * .29 + y * .43) * .045 + Math.sin(x * .13 - y * .27) * .035;
      const inFoliage = activeRegions.some(([cx, cy, rx, ry], index) => {
        const dx = (nx - cx) / rx;
        const dy = (ny - cy) / ry;
        const roughness = organicEdge + (hash(x, y, index + 2) - .5) * .09;
        return dx * dx + dy * dy < 1 + roughness;
      });

      let limbT = -1;
      let limbChannel = false;
      for (const branch of branchSegments) {
        const t = measurePath(x, y, branch, branchRadius);
        if (t >= 0) {
          limbT = t;
          break;
        }
        if (measurePath(x, y, branch, branchGap) >= 0) limbChannel = true;
      }

      let rootT = -1;
      for (const root of rootSegments) {
        rootT = measurePath(x, y, root, Math.max(.55, columns * .006));
        if (rootT >= 0) break;
      }

      const trunkStart = rows * .48;
      const trunkEnd = rows * .83;
      const trunkProgress = Math.max(0, Math.min(1, (y - trunkStart) / Math.max(1, trunkEnd - trunkStart)));
      const trunkCenter = center + Math.sin(y * .22) * columns * .012;
      const trunkHalf = Math.max(.75, columns * (.014 + .034 * trunkProgress));
      const inTrunk = y >= trunkStart && y <= trunkEnd && Math.abs(x - trunkCenter) <= trunkHalf;
      let bit = ' ';

      if (inTrunk) {
        const bark = hash(x, y, 31);
        bit = bark > .46 ? '1' : '0';
      } else if (rootT >= 0) {
        bit = hash(x, y, 47) > .43 ? '1' : '0';
      } else if (inFoliage) {
        if (limbT >= 0) {
          const grain = Math.floor(x * .71 + y * 1.17 + limbT * 9);
          bit = grain % 5 === 0 ? '0' : '1';
        } else if (!limbChannel) {
          const wave = Math.sin(x * .31 + y * .19) * .09 + Math.cos(x * .17 - y * .27) * .07;
          const leafDensity = Math.max(.56, Math.min(.9, density + wave));
          if (hash(x, y, 19) < leafDensity) bit = hash(x, y, 61) > .5 ? '1' : '0';
        }
      }
      line += bit;
    }
    lines.push(line.replace(/ +$/, ''));
  }
  return lines.join('\n');
};

const ANCIENT_OAK_ART = {
  seedling: buildAncientOakArtwork(25, 13, 1, 2, 3, .72),
  sprout: buildAncientOakArtwork(39, 19, 3, 5, 5, .76),
  'young-tree': buildAncientOakArtwork(61, 28, 5, 9, 7, .78),
  'mature-tree': buildAncientOakArtwork(83, 38, 8, 14, 10, .8),
  'ancient-tree': buildAncientOakArtwork(127, 56, 10, 18, 13, .82)
};

const TREE_LIBRARY = [
  {
    id: 'ancient-oak', name: 'Ancient Oak', subtitle: 'carvalho antigo',
    art: ANCIENT_OAK_ART
  },
  {
    id: 'pine-tree', name: 'Pine Tree', subtitle: 'pinheiro',
    art: {
      seedling: [
        '      1      ',
        '     101     ',
        '    11011    ',
        '   1010101   ',
        '      1      ',
        '     111     ',
        '      1      ',
        '     010     '
      ].join('\n'),
      sprout: [
        '           1           ',
        '          101          ',
        '         11011         ',
        '        1010101        ',
        '       110101011       ',
        '      101101110101     ',
        '     11010101101011    ',
        '         111           ',
        '         101           ',
        '        01110          ',
        '         101           '
      ].join('\n'),
      'young-tree': [
        '                 1                 ',
        '                101                ',
        '               11011               ',
        '              1010101              ',
        '             110101011             ',
        '            101101110101           ',
        '           11010101101011          ',
        '          1011011010110101         ',
        '         110101011101101011        ',
        '        101101110101011011101      ',
        '          11010101101011            ',
        '        10101110110101011           ',
        '       1101010111011011011          ',
        '             111                    ',
        '             101                    ',
        '            01110                   ',
        '             101                    '
      ].join('\n'),
      'mature-tree': [
        '                       1                       ',
        '                      101                      ',
        '                     11011                     ',
        '                    1010101                    ',
        '                   110101011                   ',
        '                  101101110101                 ',
        '                 11010101101011                ',
        '                1011011010110101               ',
        '               110101011101101011              ',
        '              101101110101011011101            ',
        '             110101011010110101011011          ',
        '            101101101011101101011010101        ',
        '               1101010110101101011              ',
        '             10101110110101011010101            ',
        '            11010101110110110101101011          ',
        '           10110101101011010110110101101        ',
        '                  111                           ',
        '                  101                           ',
        '                 01110                          ',
        '                  101                           ',
        '                 11011                          '
      ].join('\n'),
      'ancient-tree': [
        '                              1                              ',
        '                             101                             ',
        '                            11011                            ',
        '                           1010101                           ',
        '                          110101011                          ',
        '                         101101110101                        ',
        '                        11010101101011                       ',
        '                       1011011010110101                      ',
        '                      110101011101101011                     ',
        '                     101101110101011011101                   ',
        '                    110101011010110101011011                 ',
        '                   101101101011101101011010101               ',
        '                  11010101101011010110101101011              ',
        '                 1010111011010110101101010110101             ',
        '                110101011101101101011010110101011            ',
        '               101101011010110101101101011010110101          ',
        '              110101101011011010110101011010101101011        ',
        '             1011010110101101011010111011010110101011        ',
        '           11010101110110101101011010110101101011010101      ',
        '          1011011010110101101010110110101101011010110101     ',
        '        11010101101011010110101101011010110110101101011011   ',
        '      10110101110110101101011010101101011010101101010110101 ',
        '                   111                                      ',
        '                   101                                      ',
        '                  01110                                     ',
        '                   101                                      ',
        '                  11011                                     ',
        '                 1010101                                    ',
        '                110101011                                   ',
        '               101101110101                                 '
      ].join('\n')
    }
  },
  {
    id: 'bonsai', name: 'Bonsai', subtitle: 'bonsai',
    art: {
      seedling: [
        '       1       ',
        '    011101     ',
        '  110 1 011    ',
        '    101011     ',
        '       1       ',
        '      101      ',
        '     01110     ',
        '   010 1 011   '
      ].join('\n'),
      sprout: [
        '                 111      ',
        '             101101011     ',
        '       011 1101 1 101       ',
        '    10110 1 011 101          ',
        '  011 1011 110 1             ',
        '      011101 1               ',
        '        101 1                ',
        '         111                 ',
        '        101                  ',
        '      01110                  ',
        '    110 1 011                '
      ].join('\n'),
      'young-tree': [
        '                         1101       ',
        '                    011101101011     ',
        '             10110 1 011 101          ',
        '       011 101101 1 1101              ',
        '    1101 011 110 1                    ',
        '  101 011101 1 011                    ',
        '    110 1 110101                      ',
        '       101 1 011                      ',
        '         011 1                        ',
        '          101                         ',
        '         1101                         ',
        '        101 11                        ',
        '      011 1 011                       ',
        '    1101 1 1011                       ',
        '  101 011 110 1                       '
      ].join('\n'),
      'mature-tree': [
        '                                1101        ',
        '                          011101101011      ',
        '                    10110 1 011 101          ',
        '             011 101101 1 1101              ',
        '        1101 011 110 1                      ',
        '    101 011101 1 011                        ',
        '  011 110 1 110101                           ',
        '     1101 1 011011                           ',
        '        101 1 1101                           ',
        '          011 1 101                          ',
        '           101 1101                          ',
        '          1101 1 011                         ',
        '        101 1 1101                           ',
        '      011 110 101                            ',
        '   1101 1 011 101                            ',
        '  101 011 110 1                              ',
        '    110 1 101                                ',
        '      011101                                 ',
        '   1101 1 011                                ',
        '  101 011 1101                               '
      ].join('\n'),
      'ancient-tree': [
        '                                         1101        ',
        '                                   011101101011      ',
        '                            10110 1 011 101          ',
        '                     011 101101 1 1101              ',
        '              1101 011 110 1                       ',
        '         101 011101 1 011                         ',
        '      011 110 1 110101                            ',
        '        1101 1 011011                             ',
        '           101 1 1101                             ',
        '             011 1 101                            ',
        '              101 1101                            ',
        '             1101 1 011                           ',
        '           101 1 1101                             ',
        '         011 110 101                              ',
        '      1101 1 011 101                              ',
        '   101 011 110 1                                  ',
        '     110 1 101                                    ',
        '       011101                                     ',
        '    1101 1 011                                    ',
        '  101 011 1101                                    ',
        '    110 101                                       ',
        '  011 1101                                        ',
        '  110101                                          ',
        '  101 1                                           ',
        '  111                                             ',
        '  101                                             ',
        '  01110                                           ',
        '   101                                            ',
        '  11011                                           ',
        ' 1010101                                          '
      ].join('\n')
    }
  }
];

(() => {
  const STORAGE_KEY = 'ascii-garden.profile.v1';
  const DATA_VERSION = 2;
  const POINT_INTERVAL_MS = 60_000;
  const MILESTONE_INTERVAL_MS = 30 * 60_000;
  const STAGES = [
    { id: 'seedling', name: 'Seedling', minPoints: 0 },
    { id: 'sprout', name: 'Sprout', minPoints: 60 },
    { id: 'young-tree', name: 'Young Tree', minPoints: 300 },
    { id: 'mature-tree', name: 'Mature Tree', minPoints: 1_200 },
    { id: 'ancient-tree', name: 'Ancient Tree', minPoints: 3_600 }
  ];
  const MILESTONE_MESSAGES = [
    '30 minutes completed. Your tree is growing.',
    'Another milestone reached. Keep going!',
    'Your dedication is taking root.'
  ];

  const byId = (id) => document.getElementById(id);
  const nodes = {
    activity: byId('activity-select'),
    timer: byId('focus-timer'),
    status: byId('session-status'),
    focusControls: byId('focus-controls'),
    start: byId('start-session'),
    pause: byId('pause-session'),
    resume: byId('resume-session'),
    finish: byId('finish-session'),
    milestone: byId('milestone-message'),
    treeArt: document.querySelector('.ascii-tree'),
    treeSpecies: byId('tree-species-name'),
    stageName: byId('tree-stage-name'),
    stageLevel: byId('tree-stage-level'),
    progressStage: byId('progress-stage-name'),
    progressLevel: byId('progress-stage-level'),
    progressPoints: byId('progress-points'),
    progressNext: byId('progress-next-label'),
    progress: byId('growth-progress'),
    progressFill: byId('growth-progress-fill'),
    growthHint: byId('growth-hint'),
    statFocus: byId('stat-focus'),
    statPoints: byId('stat-points'),
    statSessions: byId('stat-sessions'),
    statStage: byId('stat-stage'),
    historyCount: byId('history-count'),
    historyEmpty: byId('history-empty'),
    historyList: byId('history-list'),
    onboardingDialog: byId('onboarding-dialog'),
    welcomeScreen: byId('welcome-screen'),
    welcomeStart: byId('begin-onboarding'),
    tutorialScreen: byId('tutorial-screen'),
    tutorialSteps: Array.from(document.querySelectorAll('[data-tutorial-step]')),
    tutorialCount: byId('tutorial-count'),
    tutorialProgressFill: byId('tutorial-progress-fill'),
    tutorialBack: byId('tutorial-back'),
    tutorialSkip: byId('tutorial-skip'),
    tutorialNext: byId('tutorial-next'),
    summaryDialog: byId('session-summary'),
    summaryActivity: byId('summary-activity'),
    summaryDuration: byId('summary-duration'),
    summaryPoints: byId('summary-points'),
    summaryTree: byId('summary-tree'),
    summaryStage: byId('summary-stage'),
    summaryMessage: byId('summary-message'),
    summaryProgress: byId('summary-progress'),
    summaryProgressFill: byId('summary-progress-fill'),
    summaryProgressLabel: byId('summary-progress-label'),
    summaryClose: byId('summary-close'),
    insights: {
      period: byId('insights-period'),
      empty: byId('insights-empty'),
      emptyTitle: byId('insights-empty-title'),
      emptyCopy: byId('insights-empty-copy'),
      content: byId('insights-content'),
      totalTime: byId('insight-total-time'),
      totalTimeNote: byId('insight-total-time-note'),
      sessions: byId('insight-sessions'),
      average: byId('insight-average'),
      days: byId('insight-days'),
      chartMeta: byId('focus-chart-meta'),
      chartDescription: byId('focus-chart-description'),
      chart: byId('focus-chart'),
      breakdown: byId('activity-breakdown'),
      activityEmpty: byId('activity-empty'),
      patternDay: byId('pattern-day'),
      patternDayDetail: byId('pattern-day-detail'),
      patternAverage: byId('pattern-average'),
      patternStart: byId('pattern-start'),
      patternStartDetail: byId('pattern-start-detail'),
      activityAverages: byId('activity-averages'),
      trees: byId('tree-insights'),
      comparisonTime: byId('comparison-time'),
      comparisonTimeChange: byId('comparison-time-change'),
      comparisonSessions: byId('comparison-sessions'),
      comparisonSessionsChange: byId('comparison-sessions-change'),
      comparisonMessage: byId('comparison-message'),
      weeklyDateRange: byId('weekly-date-range'),
      weeklyTime: byId('weekly-time'),
      weeklySessions: byId('weekly-sessions'),
      weeklyHighlights: byId('weekly-highlights')
    }
  };
  const treeCards = Array.from(document.querySelectorAll('.tree-card'));
  if (Object.entries(nodes).some(([key, node]) => key !== 'insights' && !node)
    || Object.values(nodes.insights).some((node) => !node)
    || treeCards.length !== TREE_LIBRARY.length
    || !window.ASCII_GARDEN_INSIGHTS) return;
  const treeIds = new Set(TREE_LIBRARY.map((tree) => tree.id));
  const treeById = (id) => TREE_LIBRARY.find((tree) => tree.id === id) || TREE_LIBRARY[0];

  function stageForPoints(points) {
    let current = STAGES[0];
    for (const stage of STAGES) {
      if (points >= stage.minPoints) current = stage;
      else break;
    }
    return current;
  }

  const makeTreeProgress = (points = 0, focusedMs = 0) => ({
    points: Math.max(0, Math.floor(Number(points) || 0)),
    focusedMs: Math.max(0, Number(focusedMs) || 0),
    stageId: stageForPoints(Math.max(0, Number(points) || 0)).id
  });

  const emptyState = () => ({
    dataVersion: DATA_VERSION,
    onboardingVersion: 1,
    onboardingComplete: false,
    totalFocusedMs: 0,
    completedSessions: 0,
    history: [],
    milestoneMessages: [],
    selectedTreeId: TREE_LIBRARY[0].id,
    trees: Object.fromEntries(TREE_LIBRARY.map((tree) => [tree.id, makeTreeProgress()])),
    currentSession: null
  });

  let migrationPending = false;
  const readState = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return emptyState();
      const state = emptyState();
      state.onboardingComplete = saved.onboardingVersion === 1
        ? saved.onboardingComplete === true
        : true;
      state.totalFocusedMs = Math.max(0, Number(saved.totalFocusedMs) || 0);
      state.completedSessions = Math.max(0, Number(saved.completedSessions) || 0);
      state.history = Array.isArray(saved.history) ? saved.history.filter((item) => item && typeof item === 'object') : [];
      state.milestoneMessages = Array.isArray(saved.milestoneMessages)
        ? saved.milestoneMessages.filter((message) => typeof message === 'string')
        : [];
      state.selectedTreeId = treeIds.has(saved.selectedTreeId) ? saved.selectedTreeId : TREE_LIBRARY[0].id;

      if (Number(saved.dataVersion) >= DATA_VERSION && saved.trees && typeof saved.trees === 'object') {
        for (const tree of TREE_LIBRARY) {
          const stored = saved.trees[tree.id];
          if (stored && typeof stored === 'object') {
            state.trees[tree.id] = makeTreeProgress(stored.points, stored.focusedMs);
          }
        }
      } else {
        // One-time migration: the legacy profile's balance belongs to the initial oak.
        migrationPending = true;
        const legacyPoints = Math.max(
          Math.floor(state.totalFocusedMs / POINT_INTERVAL_MS),
          Math.max(0, Math.floor(Number(saved.points) || 0))
        );
        state.trees[TREE_LIBRARY[0].id] = makeTreeProgress(legacyPoints, state.totalFocusedMs);
      }

      state.history = state.history.map((entry) => ({
        ...entry,
        treeId: treeIds.has(entry.treeId) ? entry.treeId : TREE_LIBRARY[0].id
      }));
      if (saved.currentSession && typeof saved.currentSession === 'object') {
        const session = saved.currentSession;
        const validStatus = session.status === 'running' || session.status === 'paused';
        if (validStatus && typeof session.activity === 'string') {
          state.currentSession = {
            id: String(session.id || `${Date.now()}`),
            activity: session.activity,
            treeId: treeIds.has(session.treeId) ? session.treeId : TREE_LIBRARY[0].id,
            status: session.status,
            startedAt: Number(session.startedAt) || Date.now(),
            focusedMs: Math.max(0, Number(session.focusedMs) || 0),
            runningSince: session.status === 'running' ? (Number(session.runningSince) || Date.now()) : null,
            pausedAt: session.status === 'paused' ? (Number(session.pausedAt) || Date.now()) : null,
            milestonesShown: Math.max(0, Math.floor(Number(session.milestonesShown) || 0))
          };
        }
      }
      state.dataVersion = DATA_VERSION;
      return state;
    } catch (error) {
      console.warn('Não foi possível ler o perfil local do ASCII Garden.', error);
      return emptyState();
    }
  };

  let state = readState();
  let milestoneIsVisible = false;

  const saveState = () => {
    try {
      state.dataVersion = DATA_VERSION;
      state.onboardingVersion = 1;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      console.warn('Não foi possível salvar o perfil local do ASCII Garden.', error);
      nodes.status.textContent = 'O armazenamento local não está disponível neste navegador.';
      return false;
    }
  };
  if (migrationPending) {
    saveState();
    migrationPending = false;
  }

  const formatClock = (milliseconds) => {
    const totalSeconds = Math.floor(Math.max(0, milliseconds) / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
  };

  const sessionElapsedMs = (session, now = Date.now()) => {
    if (!session) return 0;
    const activeMs = session.status === 'running' && Number.isFinite(session.runningSince)
      ? Math.max(0, now - session.runningSince)
      : 0;
    return session.focusedMs + activeMs;
  };

  const pointGainForTime = (treeProgress, focusedMs) =>
    Math.floor(((treeProgress.focusedMs % POINT_INTERVAL_MS) + focusedMs) / POINT_INTERVAL_MS);

  const totalTreePoints = () => TREE_LIBRARY.reduce((total, tree) => total + state.trees[tree.id].points, 0);

  const getStageProgress = (points) => {
    const index = STAGES.findIndex((stage) => stage.id === stageForPoints(points).id);
    const current = STAGES[index];
    const next = STAGES[index + 1];
    if (!next) return { current, next: null, percent: 100, remaining: 0 };
    const span = next.minPoints - current.minPoints;
    const earnedInStage = Math.max(0, points - current.minPoints);
    return {
      current,
      next,
      percent: Math.min(100, Math.floor((earnedInStage / span) * 100)),
      remaining: Math.max(0, next.minPoints - points)
    };
  };

  const paintGrowth = (tree, points) => {
    const progress = getStageProgress(points);
    const level = String(STAGES.indexOf(progress.current) + 1).padStart(2, '0');
    nodes.treeSpecies.textContent = tree.name;
    nodes.treeArt.textContent = tree.art[progress.current.id];
    nodes.treeArt.setAttribute('aria-label', `${tree.name}, estágio ${progress.current.name}, arte binária`);
    nodes.stageName.textContent = progress.current.name;
    nodes.stageLevel.textContent = level;
    nodes.progressStage.textContent = progress.current.name;
    nodes.progressLevel.textContent = `LEVEL ${level}`;
    nodes.progressPoints.textContent = `${points} ${points === 1 ? 'ponto' : 'pontos'}`;
    nodes.progressNext.textContent = progress.next
      ? `Próximo estágio: ${progress.next.name} · ${progress.remaining} ${progress.remaining === 1 ? 'ponto' : 'pontos'}`
      : 'Estágio máximo alcançado';
    nodes.progress.setAttribute('aria-valuenow', String(progress.percent));
    nodes.progressFill.style.width = `${progress.percent}%`;
    nodes.growthHint.textContent = progress.next
      ? `${progress.percent}% até ${progress.next.name}. Cada minuto completo de foco rende 1 ponto.`
      : 'Ancient Tree alcançada. Continue cultivando seu foco.';
    nodes.statStage.textContent = progress.current.name;
  };

  const renderTreeCards = (selectedId) => {
    const current = state.currentSession;
    const currentElapsed = sessionElapsedMs(current);
    for (const card of treeCards) {
      const tree = treeById(card.dataset.treeId);
      const progress = state.trees[tree.id];
      const sessionGain = current?.treeId === tree.id ? pointGainForTime(progress, currentElapsed) : 0;
      const stage = stageForPoints(progress.points + sessionGain);
      const selected = tree.id === selectedId;
      card.querySelector('.tree-preview').textContent = tree.art[stage.id];
      card.querySelector('.tree-card-stage').textContent = stage.name;
      card.querySelector('.tree-card-action').textContent = selected ? 'SELECTED' : 'SELECT TREE';
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  };

  const renderHistory = () => {
    const entries = state.history;
    nodes.historyList.replaceChildren();
    nodes.historyEmpty.hidden = entries.length > 0;
    nodes.historyCount.textContent = `${entries.length} ${entries.length === 1 ? 'registro' : 'registros'}`;
    for (const entry of entries) {
      const item = document.createElement('li');
      item.className = 'history-item';
      const info = document.createElement('div');
      info.className = 'history-info';
      const activity = document.createElement('p');
      activity.className = 'history-activity';
      activity.textContent = entry.activity || 'Outra atividade';
      const tree = treeById(entry.treeId);
      const date = document.createElement('p');
      date.className = 'history-date';
      date.textContent = `${new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'medium', timeStyle: 'short'
      }).format(new Date(Number(entry.startedAt) || Date.now()))} · ${tree.name}`;
      info.append(activity, date);

      const metrics = document.createElement('div');
      metrics.className = 'history-metrics';
      const duration = document.createElement('span');
      duration.className = 'history-duration';
      duration.textContent = formatClock(Number(entry.durationMs) || 0);
      const points = document.createElement('span');
      points.className = 'history-points';
      const earned = Math.max(0, Number(entry.points) || 0);
      points.textContent = `+${earned} ${earned === 1 ? 'ponto' : 'pontos'}`;
      metrics.append(duration, points);
      item.append(info, metrics);
      nodes.historyList.append(item);
    }
  };

  const insightDuration = (milliseconds) => {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) return '—';
    const totalMinutes = Math.floor(milliseconds / 60_000);
    if (totalMinutes < 1) return `${Math.floor(milliseconds / 1000)}s`;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours && minutes) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
    if (hours) return `${hours}h`;
    return `${minutes}m`;
  };

  const insightSignedValue = (value, suffix = '') => {
    if (!Number.isFinite(value)) return '—';
    const rounded = Math.round(value);
    return `${rounded > 0 ? '+' : ''}${rounded}${suffix}`;
  };

  const insightDate = (date, options) => new Intl.DateTimeFormat('en', options).format(date);

  const renderInsightChart = (insights) => {
    const rows = insights.focusSeries;
    const maxMs = Math.max(...rows.map((row) => row.totalMs), 0);
    const periodId = insights.periodId;
    const labelFor = (row) => {
      if (periodId === '7d') return insightDate(row.startDate, { weekday: 'short' });
      if (periodId === '30d') {
        const sameDate = row.startDate.getMonth() === row.endDate.getMonth()
          && row.startDate.getDate() === row.endDate.getDate();
        return sameDate
          ? insightDate(row.startDate, { month: 'short', day: 'numeric' })
          : `${insightDate(row.startDate, { month: 'short', day: 'numeric' })}–${insightDate(row.endDate, { day: 'numeric' })}`;
      }
      return insightDate(row.startDate, { month: 'short', year: '2-digit' });
    };
    nodes.insights.chart.replaceChildren();
    nodes.insights.chart.setAttribute('aria-label', periodId === 'all'
      ? 'Monthly focus time, all time'
      : periodId === '30d' ? 'Weekly focus time in the last 30 days' : 'Daily focus time in the last 7 days');
    for (const row of rows) {
      const item = document.createElement('li');
      item.className = 'focus-chart-item';
      if (row.totalMs > 0 && row.totalMs === maxMs) item.classList.add('is-peak');
      const label = labelFor(row);
      const value = insightDuration(row.totalMs);
      item.setAttribute('aria-label', `${label}: ${value}, ${row.sessionCount} ${row.sessionCount === 1 ? 'session' : 'sessions'}`);
      const top = document.createElement('span');
      top.className = 'focus-chart-value';
      top.textContent = value;
      const track = document.createElement('span');
      track.className = 'focus-chart-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      fill.className = 'focus-chart-fill';
      fill.style.height = `${maxMs > 0 ? Math.max(3, (row.totalMs / maxMs) * 100) : 0}%`;
      track.append(fill);
      const caption = document.createElement('span');
      caption.className = 'focus-chart-label';
      caption.textContent = label;
      item.append(top, track, caption);
      nodes.insights.chart.append(item);
    }
  };

  const renderInsightBreakdown = (activities) => {
    nodes.insights.breakdown.replaceChildren();
    nodes.insights.activityEmpty.hidden = activities.length > 0;
    for (const activity of activities) {
      const item = document.createElement('li');
      item.className = 'activity-breakdown-item';
      const heading = document.createElement('div');
      heading.className = 'activity-breakdown-heading';
      const name = document.createElement('span');
      name.className = 'activity-breakdown-name';
      name.textContent = activity.label;
      const detail = document.createElement('span');
      detail.className = 'activity-breakdown-detail';
      detail.textContent = `${insightDuration(activity.totalMs)} · ${Math.round(activity.percent)}%`;
      heading.append(name, detail);
      const track = document.createElement('span');
      track.className = 'activity-breakdown-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      fill.className = 'activity-breakdown-fill';
      fill.style.width = `${Math.max(activity.totalMs > 0 ? 1 : 0, activity.percent)}%`;
      track.append(fill);
      item.setAttribute('aria-label', `${activity.label}: ${insightDuration(activity.totalMs)}, ${Math.round(activity.percent)} percent of focus time`);
      item.append(heading, track);
      nodes.insights.breakdown.append(item);
    }
  };

  const renderTreeInsights = (trees) => {
    const stageNames = Object.fromEntries(STAGES.map((stage) => [stage.id, stage.name]));
    const ordered = [...trees].sort((a, b) => (b.focusedMs || 0) - (a.focusedMs || 0));
    nodes.insights.trees.replaceChildren();
    for (const tree of ordered) {
      const card = document.createElement('article');
      card.className = 'tree-insight-item';
      const top = document.createElement('div');
      top.className = 'tree-insight-top';
      const identity = document.createElement('div');
      const name = document.createElement('h4');
      name.textContent = tree.name;
      const stage = document.createElement('p');
      stage.textContent = stageNames[tree.stageId] || 'Stage unavailable';
      identity.append(name, stage);
      const points = document.createElement('span');
      points.className = 'tree-insight-points';
      points.textContent = `${tree.points === null ? '—' : tree.points} pts`;
      top.append(identity, points);
      const metrics = document.createElement('div');
      metrics.className = 'tree-insight-metrics';
      const time = document.createElement('span');
      time.textContent = `${tree.focusedMs === null ? '—' : insightDuration(tree.focusedMs)} focused`;
      const share = document.createElement('span');
      share.textContent = tree.focusSharePercent === null ? 'Share unavailable' : `${Math.round(tree.focusSharePercent)}% of tree focus`;
      metrics.append(time, share);
      card.append(top, metrics);
      nodes.insights.trees.append(card);
    }
  };

  const renderWeeklyReport = (weekly, now) => {
    const today = new Date(now);
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
    nodes.insights.weeklyDateRange.textContent = `WEEK OF ${insightDate(monday, { month: 'short', day: 'numeric' }).toUpperCase()}`;
    nodes.insights.weeklyTime.textContent = insightDuration(weekly.totalFocusMs);
    nodes.insights.weeklySessions.textContent = String(weekly.sessions);
    nodes.insights.weeklyHighlights.replaceChildren();
    const highlightData = [];
    const topActivity = weekly.activities[0];
    if (topActivity) highlightData.push(['Most practiced activity', `${topActivity.label} · ${insightDuration(topActivity.totalMs)}`]);
    const topDay = Math.max(...weekly.days.map((day) => day.totalMs), 0);
    if (topDay > 0) {
      const day = weekly.days.find((entry) => entry.totalMs === topDay);
      highlightData.push(['Most focused day', `${insightDate(day.date, { weekday: 'long' })} · ${insightDuration(day.totalMs)}`]);
    }
    const treesWithPoints = weekly.trees.filter((tree) => tree.sessionsWithPoints > 0).sort((a, b) => b.points - a.points);
    if (treesWithPoints.length) {
      const top = treesWithPoints[0];
      const tree = treeById(top.treeId);
      highlightData.push(['Most points received', `${tree.name} · ${top.points} ${top.points === 1 ? 'point' : 'points'}`]);
    } else if (weekly.sessions) {
      highlightData.push(['Tree points', 'Not recorded in these sessions']);
    }
    if (!highlightData.length) highlightData.push(['This week', 'Your completed sessions will appear here.']);
    for (const [labelText, valueText] of highlightData) {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = labelText;
      const value = document.createElement('strong');
      value.textContent = valueText;
      item.append(label, value);
      nodes.insights.weeklyHighlights.append(item);
    }
  };

  const renderInsights = (now = Date.now()) => {
    const api = window.ASCII_GARDEN_INSIGHTS;
    const result = api.buildInsights(state.history, state.trees, TREE_LIBRARY, nodes.insights.period.value, now);
    const hasValidHistory = result.validHistoryCount > 0;
    nodes.insights.empty.hidden = hasValidHistory;
    nodes.insights.content.hidden = !hasValidHistory;
    if (!hasValidHistory) {
      const hasStoredEntries = Array.isArray(state.history) && state.history.length > 0;
      nodes.insights.emptyTitle.textContent = hasStoredEntries ? 'Your saved history has limited details.' : 'Your garden is just beginning.';
      nodes.insights.emptyCopy.textContent = hasStoredEntries
        ? 'There is not enough complete session data to calculate insights yet.'
        : 'Complete your first focus session to discover your insights.';
      return;
    }

    nodes.insights.totalTime.textContent = insightDuration(result.totalFocusMs);
    nodes.insights.totalTimeNote.textContent = result.periodId === 'all' ? 'across saved sessions' : 'in selected period';
    nodes.insights.sessions.textContent = String(result.completedSessions);
    nodes.insights.average.textContent = insightDuration(result.averageSessionMs);
    nodes.insights.days.textContent = String(result.focusDays);
    if (result.undatedHistoryCount && result.periodId === 'all') {
      nodes.insights.totalTimeNote.textContent = 'includes sessions without saved dates';
    }
    nodes.insights.chartMeta.textContent = result.periodId === 'all' ? 'MONTHLY FOCUS' : result.periodId === '30d' ? 'WEEKLY TOTAL' : 'DAILY FOCUS';
    nodes.insights.chartDescription.textContent = result.periodId === 'all'
      ? 'Recorded focus time grouped by calendar month.'
      : result.periodId === '30d' ? 'Recorded focus time grouped by calendar week.' : 'Recorded focus time for each of the last seven local days.';
    renderInsightChart(result);
    renderInsightBreakdown(result.activityBreakdown);

    const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    nodes.insights.patternDay.textContent = result.patterns.mostFocusedDays.length
      ? result.patterns.mostFocusedDays.map((day) => weekdays[day.weekdayIndex]).join(' · ')
      : '—';
    nodes.insights.patternDayDetail.textContent = result.patterns.highestWeekdayMs > 0
      ? `${insightDuration(result.patterns.highestWeekdayMs)} recorded on each listed day`
      : 'Waiting for dated sessions';
    nodes.insights.patternAverage.textContent = insightDuration(result.averageSessionMs);
    nodes.insights.patternStart.textContent = result.patterns.commonStartTimes.length
      ? result.patterns.commonStartTimes.map((bucket) => bucket.label).join(' · ')
      : '—';
    nodes.insights.patternStartDetail.textContent = result.patterns.sessionsWithStartTimes
      ? `Most common across ${result.patterns.sessionsWithStartTimes} saved start ${result.patterns.sessionsWithStartTimes === 1 ? 'time' : 'times'}`
      : 'No reliable saved start times';
    nodes.insights.activityAverages.replaceChildren();
    for (const activity of result.patterns.averageByActivity) {
      const item = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = activity.label;
      const average = document.createElement('strong');
      average.textContent = insightDuration(activity.averageMs);
      item.append(name, average);
      nodes.insights.activityAverages.append(item);
    }

    renderTreeInsights(result.trees);
    const comparison = result.comparison;
    const hasComparison = comparison.currentSessions > 0 || comparison.previousSessions > 0;
    nodes.insights.comparisonTime.textContent = hasComparison
      ? `${comparison.focusDeltaMs > 0 ? '+' : comparison.focusDeltaMs < 0 ? '−' : ''}${insightDuration(Math.abs(comparison.focusDeltaMs))}`
      : '—';
    nodes.insights.comparisonTimeChange.textContent = comparison.focusChangePercent === null
      ? comparison.previousSessions ? 'No percentage available' : 'No earlier sessions to compare'
      : `${insightSignedValue(comparison.focusChangePercent, '%')} vs previous period`;
    nodes.insights.comparisonSessions.textContent = hasComparison ? insightSignedValue(comparison.sessionDelta) : '—';
    nodes.insights.comparisonSessionsChange.textContent = comparison.sessionChangePercent === null
      ? comparison.previousSessions ? 'No percentage available' : 'No earlier sessions to compare'
      : `${insightSignedValue(comparison.sessionChangePercent, '%')} vs previous period`;
    if (!hasComparison) nodes.insights.comparisonMessage.textContent = 'There is not enough dated history to compare these periods yet.';
    else if (comparison.trend === 'no-focus') nodes.insights.comparisonMessage.textContent = 'No focus sessions were recorded in either seven-day period.';
    else if (comparison.trend === 'more') nodes.insights.comparisonMessage.textContent = 'More focus time than the previous seven-day period.';
    else if (comparison.trend === 'less') nodes.insights.comparisonMessage.textContent = 'Less focus time than the previous seven-day period. Every pace can be part of a growing habit.';
    else nodes.insights.comparisonMessage.textContent = 'Similar focus activity across both seven-day periods.';
    renderWeeklyReport(result.weekly, now);
  };

  const paint = (now = Date.now()) => {
    const current = state.currentSession;
    const currentElapsed = sessionElapsedMs(current, now);
    const visibleTotal = state.totalFocusedMs + currentElapsed;
    const selectedTree = treeById(state.selectedTreeId);
    const selectedProgress = state.trees[selectedTree.id];
    const currentGain = current ? pointGainForTime(state.trees[current.treeId], currentElapsed) : 0;
    const visiblePoints = totalTreePoints() + currentGain;
    const selectedVisiblePoints = selectedProgress.points
      + (current?.treeId === selectedTree.id ? currentGain : 0);

    nodes.timer.textContent = formatClock(currentElapsed);
    nodes.statFocus.textContent = formatClock(visibleTotal);
    nodes.statPoints.textContent = String(visiblePoints);
    nodes.statSessions.textContent = String(state.completedSessions);
    paintGrowth(selectedTree, selectedVisiblePoints);
    renderTreeCards(state.selectedTreeId);

    const running = current?.status === 'running';
    const paused = current?.status === 'paused';
    nodes.start.hidden = Boolean(current);
    nodes.pause.hidden = !running;
    nodes.resume.hidden = !paused;
    nodes.finish.hidden = !current;
    nodes.activity.disabled = Boolean(current);
    nodes.focusControls.dataset.sessionState = running ? 'running' : paused ? 'paused' : nodes.status.dataset.completed === 'true' ? 'complete' : 'ready';
    if (running) {
      nodes.status.dataset.state = 'running';
      const targetName = treeById(current.treeId).name;
      const targetSuffix = current.treeId === state.selectedTreeId ? '' : ` · Árvore: ${targetName}`;
      nodes.status.textContent = `Em foco · ${current.activity}${targetSuffix}`;
    } else if (paused) {
      nodes.status.dataset.state = 'paused';
      const targetName = treeById(current.treeId).name;
      const targetSuffix = current.treeId === state.selectedTreeId ? '' : ` · Árvore: ${targetName}`;
      nodes.status.textContent = `Sessão pausada · ${current.activity}${targetSuffix}`;
    } else if (nodes.status.dataset.completed !== 'true') {
      nodes.status.dataset.state = 'ready';
      nodes.status.textContent = 'Escolha uma atividade para começar.';
    } else {
      nodes.status.dataset.state = 'complete';
    }
  };

  let tutorialIndex = 0;
  const showWelcome = () => {
    nodes.welcomeScreen.hidden = false;
    nodes.tutorialScreen.hidden = true;
    nodes.welcomeStart.focus();
  };

  const showTutorialStep = (index) => {
    tutorialIndex = Math.max(0, Math.min(nodes.tutorialSteps.length - 1, index));
    nodes.welcomeScreen.hidden = true;
    nodes.tutorialScreen.hidden = false;
    nodes.tutorialSteps.forEach((step, stepIndex) => { step.hidden = stepIndex !== tutorialIndex; });
    nodes.tutorialCount.textContent = `${String(tutorialIndex + 1).padStart(2, '0')} / ${String(nodes.tutorialSteps.length).padStart(2, '0')}`;
    nodes.tutorialProgressFill.style.width = `${((tutorialIndex + 1) / nodes.tutorialSteps.length) * 100}%`;
    nodes.tutorialNext.textContent = tutorialIndex === nodes.tutorialSteps.length - 1 ? 'Enter your garden' : 'Next';
    nodes.tutorialNext.focus();
  };

  const completeOnboarding = () => {
    state.onboardingComplete = true;
    state.onboardingVersion = 1;
    saveState();
    nodes.onboardingDialog.close();
    nodes.start.focus();
  };

  const showSessionSummary = (session, durationMs, earnedPoints) => {
    const tree = treeById(session.treeId);
    const treeProgress = state.trees[session.treeId];
    const progress = getStageProgress(treeProgress.points);
    nodes.summaryActivity.textContent = session.activity;
    nodes.summaryDuration.textContent = formatClock(durationMs);
    nodes.summaryPoints.textContent = `+${earnedPoints} ${earnedPoints === 1 ? 'point' : 'points'}`;
    nodes.summaryTree.textContent = tree.name;
    nodes.summaryStage.textContent = progress.current.name;
    nodes.summaryMessage.textContent = earnedPoints > 0
      ? `Your focus earned ${earnedPoints} ${earnedPoints === 1 ? 'growth point' : 'growth points'} for ${tree.name}.`
      : `Your focused time is saved toward the next growth point for ${tree.name}.`;
    nodes.summaryProgress.setAttribute('aria-valuenow', String(progress.percent));
    nodes.summaryProgressFill.style.width = `${progress.percent}%`;
    nodes.summaryProgressLabel.textContent = progress.next
      ? `${progress.percent}% · ${progress.remaining} to ${progress.next.name}`
      : 'Ancient Tree reached';
    nodes.summaryDialog.showModal();
    nodes.summaryClose.focus();
  };

  const displayNextMilestone = () => {
    if (milestoneIsVisible || state.milestoneMessages.length === 0) return;
    milestoneIsVisible = true;
    nodes.milestone.textContent = state.milestoneMessages.shift();
    saveState();
    nodes.milestone.hidden = false;
    window.setTimeout(() => {
      nodes.milestone.hidden = true;
      milestoneIsVisible = false;
      displayNextMilestone();
    }, 4200);
  };

  const syncMilestones = (now = Date.now()) => {
    const session = state.currentSession;
    if (!session) return;
    const reached = Math.floor(sessionElapsedMs(session, now) / MILESTONE_INTERVAL_MS);
    let changed = false;
    while (session.milestonesShown < reached) {
      const milestoneNumber = session.milestonesShown + 1;
      session.milestonesShown = milestoneNumber;
      state.milestoneMessages.push(MILESTONE_MESSAGES[(milestoneNumber - 1) % MILESTONE_MESSAGES.length]);
      changed = true;
    }
    if (changed) {
      saveState();
      displayNextMilestone();
    }
  };

  const selectTree = (treeId) => {
    if (!treeIds.has(treeId)) return;
    state.selectedTreeId = treeId;
    saveState();
    paint();
  };

  const startSession = () => {
    if (state.currentSession) return;
    const now = Date.now();
    state.currentSession = {
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      activity: nodes.activity.value,
      treeId: state.selectedTreeId,
      status: 'running',
      startedAt: now,
      focusedMs: 0,
      runningSince: now,
      pausedAt: null,
      milestonesShown: 0
    };
    nodes.status.dataset.completed = 'false';
    saveState();
    paint(now);
  };

  const pauseSession = () => {
    const session = state.currentSession;
    if (!session || session.status !== 'running') return;
    const now = Date.now();
    session.focusedMs = sessionElapsedMs(session, now);
    session.status = 'paused';
    session.runningSince = null;
    session.pausedAt = now;
    syncMilestones(now);
    saveState();
    paint(now);
  };

  const resumeSession = () => {
    const session = state.currentSession;
    if (!session || session.status !== 'paused') return;
    session.status = 'running';
    session.runningSince = Date.now();
    session.pausedAt = null;
    saveState();
    paint();
  };

  const finishSession = () => {
    const session = state.currentSession;
    if (!session) return;
    const now = Date.now();
    syncMilestones(now);
    const durationMs = sessionElapsedMs(session, now);
    const tree = state.trees[session.treeId];
    const earnedPoints = pointGainForTime(tree, durationMs);
    tree.focusedMs += durationMs;
    tree.points += earnedPoints;
    tree.stageId = stageForPoints(tree.points).id;
    state.totalFocusedMs += durationMs;
    state.completedSessions += 1;
    state.history.unshift({
      id: session.id,
      activity: session.activity,
      treeId: session.treeId,
      startedAt: session.startedAt,
      endedAt: now,
      durationMs,
      points: earnedPoints
    });
    state.currentSession = null;
    nodes.status.dataset.completed = 'true';
    nodes.status.textContent = 'Sessão concluída. Bom trabalho.';
    nodes.status.dataset.state = 'complete';
    saveState();
    renderHistory();
    paint(now);
    renderInsights(now);
    showSessionSummary(session, durationMs, earnedPoints);
  };

  for (const card of treeCards) {
    card.addEventListener('click', () => selectTree(card.dataset.treeId));
  }
  nodes.start.addEventListener('click', startSession);
  nodes.pause.addEventListener('click', pauseSession);
  nodes.resume.addEventListener('click', resumeSession);
  nodes.finish.addEventListener('click', finishSession);
  nodes.welcomeStart.addEventListener('click', () => showTutorialStep(0));
  nodes.tutorialBack.addEventListener('click', () => {
    if (tutorialIndex === 0) showWelcome();
    else showTutorialStep(tutorialIndex - 1);
  });
  nodes.tutorialSkip.addEventListener('click', completeOnboarding);
  nodes.tutorialNext.addEventListener('click', () => {
    if (tutorialIndex === nodes.tutorialSteps.length - 1) completeOnboarding();
    else showTutorialStep(tutorialIndex + 1);
  });
  nodes.onboardingDialog.addEventListener('cancel', (event) => event.preventDefault());
  nodes.summaryClose.addEventListener('click', () => nodes.summaryDialog.close());
  nodes.insights.period.addEventListener('change', () => renderInsights());

  renderHistory();
  if (state.currentSession) {
    nodes.activity.value = state.currentSession.activity;
    nodes.status.dataset.completed = 'false';
    syncMilestones(Date.now());
  }
  displayNextMilestone();
  paint();
  renderInsights();
  if (!state.onboardingComplete) {
    nodes.onboardingDialog.showModal();
    showWelcome();
  }
  window.setInterval(() => {
    const now = Date.now();
    syncMilestones(now);
    paint(now);
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    const now = Date.now();
    syncMilestones(now);
    paint(now);
  });
})();
