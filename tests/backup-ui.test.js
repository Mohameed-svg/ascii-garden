const test = require('node:test');
const assert = require('node:assert/strict');
const backupUI = require('../backup-ui.js');

class MockElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.className = '';
    this.textContent = '';
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.files = [];
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  append(...children) { children.forEach((child) => this.appendChild(child)); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  async dispatch(name) { if (this.listeners[name]) await this.listeners[name]({ target: this }); }
  click() { return this.dispatch('click'); }
  get fullText() { return this.textContent + this.children.map((child) => child.fullText || child.textContent || '').join(''); }
}

class MockDocument {
  constructor() {
    this.reloadCount = 0;
    this.defaultView = { location: { reload: () => { this.reloadCount += 1; } } };
  }

  createElement(tagName) { return new MockElement(tagName, this); }
  createTextNode(text) { return { textContent: String(text), fullText: String(text) }; }
}

function setup(backupAPI) {
  const document = new MockDocument();
  const container = new MockElement('div', document);
  backupUI.mount(container, backupAPI);
  const find = (className) => {
    const visit = (node) => {
      if (node.className && node.className.split(' ').includes(className)) return node;
      for (const child of node.children || []) {
        const match = visit(child);
        if (match) return match;
      }
      return null;
    };
    return visit(container);
  };
  return { container, find };
}

function makeFile(name, content, type = 'application/json') {
  return { name, type, async text() { return content; } };
}

const validBackup = {
  metadata: { version: 2, createdAt: 1_800_000_000_000 },
  data: { tasks: [{ title: '<img src=x onerror=alert(1)>' }], trees: { oak: {} } }
};

test('mount provides export action and displays the last-backup timestamp', async () => {
  let downloads = 0;
  const { find } = setup({
    lastBackupAt: 1_800_000_000_000,
    async downloadBackup() { downloads += 1; return { ok: true }; }
  });
  assert.match(find('backup-ui__last-backup').textContent, /Último backup:/);
  await find('backup-ui__button--primary').click();
  assert.equal(downloads, 1);
  assert.equal(find('backup-ui__status').textContent, 'Backup exportado com sucesso.');
});

test('JSON selection validates before showing safe metadata and content preview', async () => {
  let received;
  const { find } = setup({
    async validateBackup(data) { received = data; return { ok: true }; }
  });
  const input = find('backup-ui__file');
  input.files = [makeFile('garden.json', JSON.stringify(validBackup))];
  await input.dispatch('change');
  assert.deepEqual(received, validBackup);
  assert.equal(find('backup-ui__preview').hidden, false);
  assert.match(find('backup-ui__metadata').fullText, /Versão: 2/);
  assert.match(find('backup-ui__summary').fullText, /Tarefas: 1/);
  assert.doesNotMatch(find('backup-ui__preview').fullText, /<img/);
  assert.equal(find('backup-ui__button--restore').disabled, true);
});

test('previews the ASCII Garden envelope and records the latest export date', async () => {
  const backup = {
    product: 'ascii-garden',
    formatVersion: 2,
    exportedAt: '2026-12-25T12:00:00.000Z',
    storage: {
      'ascii-garden.profile.v1': JSON.stringify({
        trees: { oak: {} }, history: [{ id: 's1' }], tasks: [{ id: 't1' }],
        currentSession: { id: 's2' }, onboardingComplete: true
      }),
      'ascii-garden.focus-sounds.v1': '{}'
    }
  };
  const { find } = setup({
    async validateBackup() { return { ok: true, data: backup }; },
    async downloadBackup() { return { ok: true, exportedAt: backup.exportedAt }; }
  });
  const input = find('backup-ui__file');
  input.files = [makeFile('garden.json', JSON.stringify(backup))];
  await input.dispatch('change');
  assert.match(find('backup-ui__metadata').fullText, /Produto: ascii-garden/);
  assert.match(find('backup-ui__metadata').fullText, /Formato: 2/);
  assert.match(find('backup-ui__summary').fullText, /Sessões no histórico: 1/);
  assert.match(find('backup-ui__summary').fullText, /Preferências de áudio: incluídas/);
  await find('backup-ui__button--primary').click();
  assert.match(find('backup-ui__last-backup').textContent, /25 de dez\. de 2026/);
});

test('restore is gated by explicit confirmation and reloads after successful validation', async () => {
  let restores = 0;
  const { find, container } = setup({
    async validateBackup() { return true; },
    async restoreBackup(data) { restores += 1; assert.deepEqual(data, validBackup); return { ok: true }; }
  });
  const input = find('backup-ui__file');
  input.files = [makeFile('garden.json', JSON.stringify(validBackup))];
  await input.dispatch('change');
  const restore = find('backup-ui__button--restore');
  await restore.click();
  assert.equal(restores, 0);
  const confirmation = find('backup-ui__confirm');
  confirmation.checked = true;
  await confirmation.dispatch('change');
  assert.equal(restore.disabled, false);
  await restore.click();
  assert.equal(restores, 1);
  assert.equal(container.ownerDocument.reloadCount, 1);
  assert.equal(find('backup-ui__status').textContent, 'Backup restaurado com sucesso.');
});

test('validation, export, and restore failures are announced clearly', async () => {
  const { find } = setup({
    async downloadBackup() { return { ok: false, error: { code: 'EXPORT_FAILED', message: 'Falha na exportação.' } }; },
    async validateBackup() { return { ok: false, error: { code: 'INVALID', message: 'Arquivo inválido.' } }; },
    async restoreBackup() { return { ok: false, error: { code: 'RESTORE_FAILED', message: 'Falha na restauração.' } }; }
  });
  await find('backup-ui__button--primary').click();
  assert.equal(find('backup-ui__status').textContent, 'Falha na exportação.');
  const input = find('backup-ui__file');
  input.files = [makeFile('bad.json', '{}')];
  await input.dispatch('change');
  assert.equal(find('backup-ui__status').textContent, 'Arquivo inválido.');

  const successfulSetup = setup({
    async validateBackup() { return true; },
    async restoreBackup() { return { ok: false, error: { code: 'RESTORE_FAILED', message: 'Falha na restauração.' } }; }
  });
  const validInput = successfulSetup.find('backup-ui__file');
  validInput.files = [makeFile('garden.json', JSON.stringify(validBackup))];
  await validInput.dispatch('change');
  const confirmation = successfulSetup.find('backup-ui__confirm');
  confirmation.checked = true;
  await confirmation.dispatch('change');
  await successfulSetup.find('backup-ui__button--restore').click();
  assert.equal(successfulSetup.find('backup-ui__status').textContent, 'Falha na restauração.');
  assert.equal(successfulSetup.container.ownerDocument.reloadCount, 0);
});

test('does not report success or reload when restore returns an ambiguous result', async () => {
  const { find, container } = setup({
    async validateBackup() { return { ok: true }; },
    async restoreBackup() { return { restored: true }; }
  });
  const input = find('backup-ui__file');
  input.files = [makeFile('garden.json', JSON.stringify(validBackup))];
  await input.dispatch('change');
  const confirmation = find('backup-ui__confirm');
  confirmation.checked = true;
  await confirmation.dispatch('change');
  await find('backup-ui__button--restore').click();
  assert.equal(find('backup-ui__status').textContent, 'Não foi possível confirmar a restauração do backup.');
  assert.equal(container.ownerDocument.reloadCount, 0);
});
