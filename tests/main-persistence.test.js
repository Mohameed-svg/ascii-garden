const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const tasks = require('../tasks.js');
const insights = require('../insights.js');

const mainSource = fs.readFileSync(require.resolve('../main.js'), 'utf8');
const PROFILE_KEY = 'ascii-garden.profile.v1';
const TREE_IDS = ['ancient-oak', 'pine-tree', 'bonsai'];

class FakeElement {
  constructor(document, id = '') {
    this.ownerDocument = document;
    this.id = id;
    this.dataset = {};
    this.style = {};
    this.attributes = {};
    this.listeners = {};
    this.children = [];
    this.hidden = false;
    this.disabled = false;
    this.value = '';
    this.textContent = '';
    this.className = '';
    this.classList = {
      add: (name) => { this.className = [...new Set(`${this.className} ${name}`.trim().split(/\s+/))].join(' '); },
      toggle: (name, force) => {
        const classes = new Set(this.className.split(/\s+/).filter(Boolean));
        if (force) classes.add(name);
        else classes.delete(name);
        this.className = [...classes].join(' ');
      }
    };
  }

  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); return child; }
  replaceChildren(...children) { this.children = children; }
  querySelector(selector) {
    if (selector === 'strong' && this.id === 'task-reward-preview') return this.ownerDocument.rewardAmount;
    return null;
  }
  focus() {}
  scrollIntoView() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  reset() {}
}

class FakeDocument {
  constructor() {
    this.elements = new Map();
    this.treeCards = TREE_IDS.map((treeId) => {
      const card = new FakeElement(this);
      card.dataset.treeId = treeId;
      card.setAttribute = (name, value) => { card.attributes[name] = String(value); };
      const children = new Map([
        ['.tree-preview', new FakeElement(this)],
        ['.tree-card-stage', new FakeElement(this)],
        ['.tree-card-points', new FakeElement(this)],
        ['.tree-card-action', new FakeElement(this)]
      ]);
      card.querySelector = (selector) => children.get(selector);
      return card;
    });
    this.tutorialSteps = Array.from({ length: 4 }, () => new FakeElement(this));
    this.taskFilters = ['all', 'pending', 'completed'].map((filter) => {
      const button = new FakeElement(this);
      button.dataset.taskFilter = filter;
      return button;
    });
    this.asciiTree = new FakeElement(this);
    this.asciiTree.parentElement = { clientHeight: 300, clientWidth: 500 };
    this.rewardAmount = new FakeElement(this);
  }

  getElementById(id) {
    if (!this.elements.has(id)) this.elements.set(id, new FakeElement(this, id));
    return this.elements.get(id);
  }

  querySelector(selector) {
    if (selector === '.ascii-tree') return this.asciiTree;
    return null;
  }

  querySelectorAll(selector) {
    if (selector === '.tree-card') return this.treeCards;
    if (selector === '[data-tutorial-step]') return this.tutorialSteps;
    if (selector === '[data-task-filter]') return this.taskFilters;
    if (selector === '.primary-nav a[href^="#"]') return [];
    return [];
  }

  createElement() { return new FakeElement(this); }
  addEventListener() {}
}

function makeProfile() {
  const task = tasks.createTaskRecord({ title: 'Persist this reward', size: 'quick' }, {
    treeId: 'ancient-oak', now: 1000, id: 'task-persist-failure'
  });
  return {
    dataVersion: 3,
    onboardingVersion: 1,
    onboardingComplete: true,
    totalFocusedMs: 0,
    completedSessions: 0,
    history: [],
    tasks: [task],
    milestoneMessages: [],
    selectedTreeId: 'ancient-oak',
    trees: Object.fromEntries(TREE_IDS.map((id) => [id, { points: 0, focusedMs: 0, stageId: 'seedling' }])),
    currentSession: null
  };
}

function bootApp() {
  let writeCount = 0;
  const failedWrites = new Set();
  let intervalCallback = null;
  const storedProfile = makeProfile();
  const storedProfileText = JSON.stringify(storedProfile);
  const storage = {
    value: storedProfileText,
    getItem(key) { return key === PROFILE_KEY ? this.value : null; },
    setItem(key, value) {
      writeCount += 1;
      if (failedWrites.delete(writeCount)) {
        throw new Error('simulated storage quota failure');
      }
      if (key === PROFILE_KEY) this.value = String(value);
    },
    failWriteOn(offset = 1) { failedWrites.add(writeCount + offset); },
    get writeCount() { return writeCount; }
  };
  const document = new FakeDocument();
  document.getElementById('task-reward-toast').hidden = true;
  document.getElementById('milestone-message').hidden = true;
  const window = {
    ASCII_GARDEN_TASKS: tasks,
    ASCII_GARDEN_INSIGHTS: insights,
    location: { hash: '' },
    getComputedStyle: () => ({ getPropertyValue: () => '.72' }),
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval(callback) { intervalCallback = callback; return 1; },
    addEventListener() {}
  };
  const context = {
    window,
    document,
    localStorage: storage,
    Date,
    Intl,
    Math,
    Number,
    Object,
    Array,
    Set,
    Map,
    String,
    JSON,
    console: { warn() {} }
  };
  vm.runInNewContext(mainSource, context, { filename: 'main.js' });
  return { document, storage, tick: () => intervalCallback() };
}

test('failed task completion does not show reward or mutate in-memory task/tree state', () => {
  const { document, storage } = bootApp();
  const taskList = document.getElementById('task-list');
  const taskCard = { dataset: { taskId: 'task-persist-failure' } };
  const completeButton = { dataset: { taskAction: 'complete' } };
  const target = {
    closest(selector) {
      return selector === '[data-task-action]' ? completeButton : taskCard;
    }
  };

  storage.failWriteOn();
  taskList.listeners.click({ target });

  const persisted = JSON.parse(storage.value);
  const status = document.getElementById('task-form-status').textContent;
  assert.equal(persisted.tasks[0].completedAt, null);
  assert.equal(persisted.trees['ancient-oak'].points, 0);
  assert.equal(document.getElementById('task-reward-toast').hidden, true);
  assert.match(status, /Não foi possível salvar/);

  taskList.listeners.click({ target });
  const retried = JSON.parse(storage.value);
  assert.equal(retried.tasks[0].rewardGranted, true);
  assert.equal(retried.trees['ancient-oak'].points, 2);
  assert.equal(document.getElementById('task-reward-toast').hidden, false);
});

test('failed focus completion keeps the session active and does not show a summary', () => {
  const { document, storage } = bootApp();
  const start = document.getElementById('start-session');
  const finish = document.getElementById('finish-session');
  const summary = document.getElementById('session-summary');
  const clock = { now: 100_000 };
  const realNow = Date.now;
  Date.now = () => clock.now;
  try {
    start.listeners.click();
    clock.now += 60_000;
    storage.failWriteOn();
    finish.listeners.click();
    assert.equal(document.getElementById('session-summary').open, undefined);
    assert.match(document.getElementById('session-status').textContent, /Não foi possível salvar a sessão/);
    finish.listeners.click();
  } finally {
    Date.now = realNow;
  }

  const persisted = JSON.parse(storage.value);
  const status = document.getElementById('session-status');
  assert.equal(persisted.currentSession, null);
  assert.equal(persisted.completedSessions, 1);
  assert.equal(persisted.history.length, 1);
  assert.equal(persisted.trees['ancient-oak'].points, 1);
  assert.equal(summary.open, true);
  assert.equal(status.dataset.completed, 'true');
});

test('successful task completion persists the reward and shows the reward toast', () => {
  const { document, storage } = bootApp();
  const taskList = document.getElementById('task-list');
  const target = {
    closest(selector) {
      return selector === '[data-task-action]'
        ? { dataset: { taskAction: 'complete' } }
        : { dataset: { taskId: 'task-persist-failure' } };
    }
  };

  taskList.listeners.click({ target });

  const persisted = JSON.parse(storage.value);
  assert.equal(persisted.tasks[0].rewardGranted, true);
  assert.equal(persisted.trees['ancient-oak'].points, 2);
  assert.equal(document.getElementById('task-reward-toast').hidden, false);
});

test('successful focus completion persists the session and opens its summary', () => {
  const { document, storage } = bootApp();
  const realNow = Date.now;
  let now = 100_000;
  Date.now = () => now;
  try {
    document.getElementById('start-session').listeners.click();
    now += 60_000;
    document.getElementById('finish-session').listeners.click();
  } finally {
    Date.now = realNow;
  }

  const persisted = JSON.parse(storage.value);
  assert.equal(persisted.currentSession, null);
  assert.equal(persisted.completedSessions, 1);
  assert.equal(persisted.history.length, 1);
  assert.equal(document.getElementById('session-summary').open, true);
});

test('failed milestone synchronization rolls back its counter and retries the milestone', () => {
  const { document, storage, tick } = bootApp();
  const realNow = Date.now;
  let now = 100_000;
  Date.now = () => now;
  try {
    document.getElementById('start-session').listeners.click();
    now += 30 * 60_000;
    storage.failWriteOn();
    tick();

    let persisted = JSON.parse(storage.value);
    assert.equal(persisted.currentSession.milestonesShown, 0);
    assert.deepEqual(persisted.milestoneMessages, []);
    assert.equal(document.getElementById('milestone-message').hidden, true);

    tick();
    persisted = JSON.parse(storage.value);
    assert.equal(persisted.currentSession.milestonesShown, 1);
    assert.deepEqual(persisted.milestoneMessages, []);
    assert.equal(document.getElementById('milestone-message').hidden, false);
  } finally {
    Date.now = realNow;
  }
});

test('failed milestone display keeps the persisted message queued and retries it', () => {
  const { document, storage, tick } = bootApp();
  const realNow = Date.now;
  let now = 100_000;
  Date.now = () => now;
  try {
    document.getElementById('start-session').listeners.click();
    now += 30 * 60_000;
    storage.failWriteOn(2);
    tick();

    let persisted = JSON.parse(storage.value);
    assert.equal(persisted.currentSession.milestonesShown, 1);
    assert.equal(persisted.milestoneMessages.length, 1);
    assert.equal(document.getElementById('milestone-message').hidden, true);

    tick();
    persisted = JSON.parse(storage.value);
    assert.equal(persisted.currentSession.milestonesShown, 1);
    assert.deepEqual(persisted.milestoneMessages, []);
    assert.equal(document.getElementById('milestone-message').hidden, false);
  } finally {
    Date.now = realNow;
  }
});
