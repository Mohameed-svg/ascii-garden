(function exposeBackupEngine(root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ASCIIgardenBackup = api;
})(typeof window === 'undefined' ? null : window, function createBackupEngine(root) {
  const PRODUCT = 'ascii-garden';
  const FORMAT_VERSION = 2;
  const PROFILE_KEY = 'ascii-garden.profile.v1';
  const SOUNDS_KEY = 'ascii-garden.focus-sounds.v1';
  const STORAGE_KEYS = [PROFILE_KEY, SOUNDS_KEY];
  const ENVIRONMENTS = new Set(['lofi-garden', 'rainy-window', 'forest-ambience']);
  const MAX_DATE_MS = 8.64e15;

  const failure = (code, message, details = {}) => ({ ok: false, code, error: message, ...details });
  const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isValidTimestamp = (value) => typeof value === 'number'
    && Number.isFinite(value)
    && value >= 0
    && value <= MAX_DATE_MS;
  const isValidHistoryEntry = (entry) => isRecord(entry)
    && isValidTimestamp(entry.startedAt)
    && isValidTimestamp(entry.endedAt)
    && typeof entry.durationMs === 'number'
    && Number.isFinite(entry.durationMs)
    && entry.durationMs >= 0;
  const getStorage = () => {
    try {
      return root && root.localStorage;
    } catch {
      return null;
    }
  };

  function validateProfile(value) {
    if (!isRecord(value)) return 'Profile must be a JSON object.';
    if (value.dataVersion !== 3) return 'Profile dataVersion must be 3.';
    if (!Number.isInteger(value.onboardingVersion) || value.onboardingVersion < 0) return 'Profile onboardingVersion must be a non-negative integer.';
    if (typeof value.onboardingComplete !== 'boolean') return 'Profile onboardingComplete must be a boolean.';
    if (!Number.isFinite(value.totalFocusedMs) || value.totalFocusedMs < 0) return 'Profile totalFocusedMs must be a non-negative finite number.';
    if (!Number.isInteger(value.completedSessions) || value.completedSessions < 0) return 'Profile completedSessions must be a non-negative integer.';
    if (!Array.isArray(value.history) || !value.history.every(isValidHistoryEntry)) {
      return 'Profile history entries must contain valid startedAt and endedAt timestamps and a non-negative durationMs.';
    }
    if (!Array.isArray(value.tasks) || !value.tasks.every(isRecord)) return 'Profile tasks must be an array of objects.';
    if (!Array.isArray(value.milestoneMessages) || !value.milestoneMessages.every((item) => typeof item === 'string')) {
      return 'Profile milestoneMessages must be an array of strings.';
    }
    if (typeof value.selectedTreeId !== 'string' || !value.selectedTreeId) return 'Profile selectedTreeId must be a non-empty string.';
    if (!isRecord(value.trees)) return 'Profile trees must be an object.';
    for (const tree of Object.values(value.trees)) {
      if (!isRecord(tree) || !Number.isFinite(tree.points) || tree.points < 0
        || !Number.isFinite(tree.focusedMs) || tree.focusedMs < 0 || typeof tree.stageId !== 'string') {
        return 'Each profile tree must contain valid points, focusedMs, and stageId values.';
      }
    }
    if (value.currentSession !== null && !isRecord(value.currentSession)) return 'Profile currentSession must be an object or null.';
    return null;
  }

  function validateSounds(value) {
    if (!isRecord(value)) return 'Focus-sound preferences must be a JSON object.';
    if (!ENVIRONMENTS.has(value.environmentId)) return 'Focus-sound environmentId is not supported.';
    if (typeof value.volume !== 'number' || !Number.isFinite(value.volume) || value.volume < 0 || value.volume > 1) {
      return 'Focus-sound volume must be a finite number from 0 to 1.';
    }
    if (value.preference !== 'on' && value.preference !== 'off') return 'Focus-sound preference must be on or off.';
    return null;
  }

  function parsePayload(value, key) {
    if (value === null) return { ok: true, value: null };
    if (typeof value !== 'string') return { ok: false, reason: `${key} payload must be a JSON string or null.` };
    let parsed;
    try {
      parsed = JSON.parse(value);
    } catch {
      return { ok: false, reason: `${key} payload contains invalid JSON.` };
    }
    const reason = key === PROFILE_KEY ? validateProfile(parsed) : validateSounds(parsed);
    return reason ? { ok: false, reason } : { ok: true, value };
  }

  function migrateV1(data) {
    // v1 stored parsed values in `profile` and `focusSounds`; v2 stores their exact JSON strings by LocalStorage key.
    const storage = {};
    for (const [key, legacyValue] of [[PROFILE_KEY, data.profile], [SOUNDS_KEY, data.focusSounds]]) {
      if (legacyValue === null) {
        storage[key] = null;
      } else if (typeof legacyValue === 'string') {
        storage[key] = legacyValue;
      } else {
        try {
          storage[key] = JSON.stringify(legacyValue);
        } catch {
          return failure('INVALID_PAYLOAD', `${key} could not be migrated.`);
        }
      }
    }
    return { ok: true, data: { product: PRODUCT, formatVersion: FORMAT_VERSION, exportedAt: data.exportedAt, storage } };
  }

  function normalizeBackup(data) {
    if (!isRecord(data)) return failure('INVALID_BACKUP', 'Backup must be a JSON object.');
    if (data.product !== PRODUCT) return failure('WRONG_PRODUCT', 'Backup product marker is not ASCII Garden.');
    if (!Number.isInteger(data.formatVersion)) return failure('INVALID_VERSION', 'Backup formatVersion must be an integer.');
    if (data.formatVersion > FORMAT_VERSION) return failure('INCOMPATIBLE_VERSION', 'Backup was created by a newer incompatible format.');
    if (data.formatVersion < 1) return failure('INCOMPATIBLE_VERSION', 'Backup format version is not supported.');

    let normalized = data;
    if (data.formatVersion === 1) {
      const migrated = migrateV1(data);
      if (!migrated.ok) return migrated;
      normalized = migrated.data;
    }
    if (typeof normalized.exportedAt !== 'string' || !Number.isFinite(Date.parse(normalized.exportedAt))) {
      return failure('INVALID_METADATA', 'Backup exportedAt must be a valid date string.');
    }
    if (!isRecord(normalized.storage)) return failure('INVALID_PAYLOAD', 'Backup storage payloads must be an object.');
    for (const key of STORAGE_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(normalized.storage, key)) {
        return failure('INVALID_PAYLOAD', `Backup is missing the ${key} payload.`);
      }
      const parsed = parsePayload(normalized.storage[key], key);
      if (!parsed.ok) return failure('INVALID_PAYLOAD', parsed.reason);
    }
    return { ok: true, data: normalized };
  }

  function validateBackup(data) {
    const result = normalizeBackup(data);
    return result.ok ? { ok: true, data: result.data, migrated: data.formatVersion === 1 } : result;
  }

  function createBackup() {
    const storage = getStorage();
    if (!storage) return failure('STORAGE_UNAVAILABLE', 'LocalStorage is unavailable.');
    const payloads = {};
    try {
      for (const key of STORAGE_KEYS) payloads[key] = storage.getItem(key);
    } catch {
      return failure('STORAGE_READ_FAILED', 'Could not read ASCII Garden data from LocalStorage.');
    }
    for (const key of STORAGE_KEYS) {
      const parsed = parsePayload(payloads[key], key);
      if (!parsed.ok) return failure('INVALID_STORED_DATA', parsed.reason);
    }
    return {
      ok: true,
      data: {
        product: PRODUCT,
        formatVersion: FORMAT_VERSION,
        exportedAt: new Date().toISOString(),
        storage: payloads
      }
    };
  }

  function restoreBackup(data) {
    const validation = validateBackup(data);
    if (!validation.ok) return validation;
    const storage = getStorage();
    if (!storage) return failure('STORAGE_UNAVAILABLE', 'LocalStorage is unavailable.');

    const snapshot = {};
    try {
      for (const key of STORAGE_KEYS) snapshot[key] = storage.getItem(key);
    } catch {
      return failure('STORAGE_READ_FAILED', 'Could not create a safety snapshot of LocalStorage.');
    }
    const safetyBackup = {
      product: PRODUCT,
      formatVersion: FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      storage: { ...snapshot }
    };

    try {
      for (const key of STORAGE_KEYS) {
        const value = validation.data.storage[key];
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      }
      return { ok: true, restoredKeys: STORAGE_KEYS.slice(), migrated: validation.migrated, safetyBackup };
    } catch (cause) {
      const rollbackErrors = [];
      for (const key of STORAGE_KEYS) {
        try {
          if (snapshot[key] === null) storage.removeItem(key);
          else storage.setItem(key, snapshot[key]);
        } catch (rollbackError) {
          rollbackErrors.push({ key, error: String(rollbackError && rollbackError.message || rollbackError) });
        }
      }
      return failure('RESTORE_FAILED', 'Restore failed; the previous app data was restored where storage allowed.', {
        cause: String(cause && cause.message || cause),
        rollbackErrors
      });
    }
  }

  function downloadBackup() {
    const result = createBackup();
    if (!result.ok) return result;
    try {
      const BlobConstructor = root && root.Blob;
      const urlApi = root && root.URL;
      const document = root && root.document;
      if (typeof BlobConstructor !== 'function' || !urlApi || typeof urlApi.createObjectURL !== 'function'
        || !document || typeof document.createElement !== 'function') {
        return failure('DOWNLOAD_UNAVAILABLE', 'Browser download APIs are unavailable.');
      }
      const blob = new BlobConstructor([JSON.stringify(result.data, null, 2)], { type: 'application/json' });
      const url = urlApi.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `ascii-garden-backup-${result.data.exportedAt.slice(0, 10)}.json`;
      if (typeof anchor.click !== 'function') throw new Error('Download link cannot be activated.');
      anchor.click();
      if (typeof urlApi.revokeObjectURL === 'function') urlApi.revokeObjectURL(url);
      return { ok: true, filename: anchor.download, exportedAt: result.data.exportedAt };
    } catch (error) {
      return failure('DOWNLOAD_FAILED', 'Could not download the backup locally.', {
        cause: String(error && error.message || error)
      });
    }
  }

  return Object.freeze({ createBackup, validateBackup, restoreBackup, downloadBackup });
});