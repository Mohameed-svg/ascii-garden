const test = require('node:test');
const assert = require('node:assert/strict');

const PROFILE_KEY = 'ascii-garden.profile.v1';
const SOUNDS_KEY = 'ascii-garden.focus-sounds.v1';

function makeProfile() {
  return {
    dataVersion: 3,
    onboardingVersion: 1,
    onboardingComplete: true,
    totalFocusedMs: 900000,
    completedSessions: 3,
    history: [{
      id: 'session-1', activity: 'Study', treeId: 'ancient-oak',
      startedAt: 1700000000000, endedAt: 1700000300000, durationMs: 300000, points: 5
    }],
    tasks: [{ id: 'task-1', title: 'Water the sapling' }],
    milestoneMessages: ['A milestone'],
    selectedTreeId: 'ancient-oak',
    trees: { 'ancient-oak': { points: 15, focusedMs: 900000, stageId: 'seedling' } },
    currentSession: null
  };
}

function makeSounds() {
  return { environmentId: 'rainy-window', volume: 0.42, preference: 'off' };
}

function installBrowser(initial = {}) {
  const values = new Map(Object.entries(initial));
  let setFailure = null;
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (setFailure && setFailure(key, value)) throw new Error('injected setItem failure');
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); },
    injectSetFailure(predicate) { setFailure = predicate; },
    values
  };
  const downloads = [];
  const revoked = [];
  global.window = {
    localStorage: storage,
    Blob: class FakeBlob {
      constructor(parts, options) { this.parts = parts; this.type = options.type; }
    },
    URL: {
      createObjectURL(blob) { downloads.push(blob); return 'blob:local-backup'; },
      revokeObjectURL(url) { revoked.push(url); }
    },
    document: {
      createElement(tag) {
        assert.equal(tag, 'a');
        return { click() { this.clicked = true; } };
      }
    }
  };
  delete require.cache[require.resolve('../backup-engine.js')];
  const engine = require('../backup-engine.js');
  return { engine, storage, downloads, revoked };
}

function encoded(value) { return JSON.stringify(value); }

test('exports only the two app-owned LocalStorage payloads with metadata', () => {
  const profile = makeProfile();
  const sounds = makeSounds();
  const { engine } = installBrowser({
    [PROFILE_KEY]: encoded(profile),
    [SOUNDS_KEY]: encoded(sounds),
    'unrelated.preference': 'keep'
  });

  const result = engine.createBackup();
  assert.equal(result.ok, true);
  assert.equal(result.data.product, 'ascii-garden');
  assert.equal(result.data.formatVersion, 2);
  assert.ok(Number.isFinite(Date.parse(result.data.exportedAt)));
  assert.deepEqual(Object.keys(result.data.storage), [PROFILE_KEY, SOUNDS_KEY]);
  assert.equal(result.data.storage[PROFILE_KEY], encoded(profile));
  assert.equal(result.data.storage[SOUNDS_KEY], encoded(sounds));
});

test('restores valid payload strings and preserves unrelated LocalStorage entries', () => {
  const { engine, storage } = installBrowser({
    [PROFILE_KEY]: encoded(makeProfile()),
    [SOUNDS_KEY]: encoded(makeSounds()),
    'unrelated.preference': 'untouched'
  });
  const backup = {
    product: 'ascii-garden', formatVersion: 2, exportedAt: new Date().toISOString(),
    storage: { [PROFILE_KEY]: encoded({ ...makeProfile(), totalFocusedMs: 1200 }), [SOUNDS_KEY]: encoded(makeSounds()) }
  };

  const result = engine.restoreBackup(backup);
  assert.equal(result.ok, true);
  assert.equal(result.safetyBackup.storage[PROFILE_KEY], encoded(makeProfile()));
  assert.equal(result.safetyBackup.storage[SOUNDS_KEY], encoded(makeSounds()));
  assert.equal(JSON.parse(storage.getItem(PROFILE_KEY)).totalFocusedMs, 1200);
  assert.equal(storage.getItem('unrelated.preference'), 'untouched');
});

test('reports unavailable storage when accessing LocalStorage throws', () => {
  global.window = {};
  Object.defineProperty(global.window, 'localStorage', {
    get() { throw new Error('storage access blocked'); }
  });
  delete require.cache[require.resolve('../backup-engine.js')];
  const engine = require('../backup-engine.js');
  assert.equal(engine.createBackup().code, 'STORAGE_UNAVAILABLE');
  assert.equal(engine.restoreBackup({}).code, 'WRONG_PRODUCT');
});

test('rejects invalid JSON-shape payloads and future format versions without changing storage', () => {
  const { engine, storage } = installBrowser({ [PROFILE_KEY]: 'before-profile', [SOUNDS_KEY]: 'before-sounds' });
  const original = [...storage.values.entries()];
  const envelope = { product: 'ascii-garden', formatVersion: 2, exportedAt: new Date().toISOString(), storage: {
    [PROFILE_KEY]: encoded([]), [SOUNDS_KEY]: encoded(makeSounds())
  } };
  assert.equal(engine.validateBackup(envelope).code, 'INVALID_PAYLOAD');
  assert.equal(engine.restoreBackup(envelope).code, 'INVALID_PAYLOAD');
  assert.deepEqual([...storage.values.entries()], original);

  const malformedJson = {
    ...envelope,
    storage: { [PROFILE_KEY]: '{bad json', [SOUNDS_KEY]: encoded(makeSounds()) }
  };
  assert.equal(engine.restoreBackup(malformedJson).code, 'INVALID_PAYLOAD');
  assert.deepEqual([...storage.values.entries()], original);

  const malformedPreferences = {
    ...envelope,
    storage: { [PROFILE_KEY]: encoded(makeProfile()), [SOUNDS_KEY]: encoded([]) }
  };
  assert.equal(engine.restoreBackup(malformedPreferences).code, 'INVALID_PAYLOAD');
  assert.deepEqual([...storage.values.entries()], original);

  assert.equal(engine.restoreBackup({ ...envelope, product: 'other-app' }).code, 'WRONG_PRODUCT');
  assert.deepEqual([...storage.values.entries()], original);

  assert.equal(engine.validateBackup({ ...envelope, formatVersion: 99 }).code, 'INCOMPATIBLE_VERSION');
  assert.deepEqual([...storage.values.entries()], original);
});

test('accepts the numeric millisecond timestamps written by completed focus sessions', () => {
  const { engine } = installBrowser();
  const backup = {
    product: 'ascii-garden', formatVersion: 2, exportedAt: new Date().toISOString(),
    storage: {
      [PROFILE_KEY]: encoded(makeProfile()),
      [SOUNDS_KEY]: encoded(makeSounds())
    }
  };

  assert.equal(engine.validateBackup(backup).ok, true);
});

test('rejects invalid history timestamps and durations before changing storage', () => {
  const originalProfile = encoded(makeProfile());
  const originalSounds = encoded(makeSounds());
  const { engine, storage } = installBrowser({
    [PROFILE_KEY]: originalProfile,
    [SOUNDS_KEY]: originalSounds
  });
  const invalidEntries = [
    { ...makeProfile().history[0], startedAt: 'Infinity' },
    { ...makeProfile().history[0], startedAt: 'not-a-date' },
    { ...makeProfile().history[0], startedAt: 1e100 },
    { ...makeProfile().history[0], endedAt: 1e100 },
    { ...makeProfile().history[0], durationMs: Infinity },
    { ...makeProfile().history[0], durationMs: -1 }
  ];

  for (const entry of invalidEntries) {
    const profile = { ...makeProfile(), history: [entry] };
    const backup = {
      product: 'ascii-garden', formatVersion: 2, exportedAt: new Date().toISOString(),
      storage: { [PROFILE_KEY]: encoded(profile), [SOUNDS_KEY]: encoded(makeSounds()) }
    };

    assert.equal(engine.validateBackup(backup).code, 'INVALID_PAYLOAD');
    assert.equal(engine.restoreBackup(backup).code, 'INVALID_PAYLOAD');
    assert.equal(storage.getItem(PROFILE_KEY), originalProfile);
    assert.equal(storage.getItem(SOUNDS_KEY), originalSounds);
  }
});

test('migrates v1 parsed profile and focusSounds fields into v2 key payloads', () => {
  const { engine } = installBrowser();
  const legacy = {
    product: 'ascii-garden', formatVersion: 1, exportedAt: new Date().toISOString(),
    profile: makeProfile(), focusSounds: makeSounds()
  };
  const result = engine.validateBackup(legacy);
  assert.equal(result.ok, true);
  assert.equal(result.migrated, true);
  assert.equal(result.data.formatVersion, 2);
  assert.equal(result.data.storage[PROFILE_KEY], encoded(makeProfile()));
  assert.equal(result.data.storage[SOUNDS_KEY], encoded(makeSounds()));
});

test('rolls back all app-owned keys after an injected restore write failure', () => {
  const beforeProfile = encoded(makeProfile());
  const beforeSounds = encoded(makeSounds());
  const { engine, storage } = installBrowser({
    [PROFILE_KEY]: beforeProfile, [SOUNDS_KEY]: beforeSounds, 'other.key': 'stay'
  });
  storage.injectSetFailure((key, value) => key === SOUNDS_KEY && value !== beforeSounds);
  const backup = {
    product: 'ascii-garden', formatVersion: 2, exportedAt: new Date().toISOString(),
    storage: {
      [PROFILE_KEY]: encoded({ ...makeProfile(), totalFocusedMs: 22 }),
      [SOUNDS_KEY]: encoded({ ...makeSounds(), volume: 0.8 })
    }
  };

  const result = engine.restoreBackup(backup);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'RESTORE_FAILED');
  assert.equal(storage.getItem(PROFILE_KEY), beforeProfile);
  assert.equal(storage.getItem(SOUNDS_KEY), beforeSounds);
  assert.equal(storage.getItem('other.key'), 'stay');
});

test('download creates and revokes a local Blob URL', () => {
  const { engine, downloads, revoked } = installBrowser({
    [PROFILE_KEY]: encoded(makeProfile()), [SOUNDS_KEY]: encoded(makeSounds())
  });
  const result = engine.downloadBackup();
  assert.equal(result.ok, true);
  assert.ok(Number.isFinite(Date.parse(result.exportedAt)));
  assert.match(result.filename, /^ascii-garden-backup-\d{4}-\d{2}-\d{2}\.json$/);
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].type, 'application/json');
  assert.deepEqual(revoked, ['blob:local-backup']);
});