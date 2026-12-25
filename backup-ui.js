(function exposeBackupUI(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ASCIIgardenBackupUI = api;
})(typeof window === 'undefined' ? null : window, function createBackupUIModule() {
  const COLLECTION_LABELS = Object.freeze({
    tasks: 'Tarefas',
    history: 'Histórico',
    sessions: 'Sessões',
    trees: 'Árvores',
    settings: 'Preferências'
  });

  function element(document, tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function resultError(result) {
    if (!result || typeof result !== 'object' || (result.ok !== false && result.success !== false)) return '';
    const error = result.error;
    if (typeof error === 'string') return error;
    if (error && typeof error.message === 'string') return error.message;
    return 'A operação não foi concluída.';
  }

  function unwrapResult(result) {
    if (result && typeof result === 'object' && (result.ok === true || result.success === true)) {
      if (Object.prototype.hasOwnProperty.call(result, 'data')) return result.data;
      if (Object.prototype.hasOwnProperty.call(result, 'backup')) return result.backup;
      if (Object.prototype.hasOwnProperty.call(result, 'value')) return result.value;
    }
    return result;
  }

  function formatTimestamp(value) {
    if (value === null || value === undefined || value === '') return '';
    const date = typeof value === 'number' ? new Date(value) : new Date(value);
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 80);
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(date);
  }

  function getLastBackupTimestamp(backupAPI) {
    const value = backupAPI.lastBackupAt ?? backupAPI.lastBackup ?? backupAPI.lastBackupTimestamp;
    if (value && typeof value === 'object') {
      return value.timestamp ?? value.createdAt ?? value.date ?? '';
    }
    return value;
  }

  function summarizeBackup(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
    if (data.storage && typeof data.storage === 'object' && !Array.isArray(data.storage)) {
      const profileValue = data.storage['ascii-garden.profile.v1'];
      let profile = null;
      try {
        profile = typeof profileValue === 'string' ? JSON.parse(profileValue) : profileValue;
      } catch {}
      if (profile && typeof profile === 'object' && !Array.isArray(profile)) {
        const lines = [
          `Árvores: ${profile.trees && typeof profile.trees === 'object' ? Object.keys(profile.trees).length : 0}`,
          `Sessões no histórico: ${Array.isArray(profile.history) ? profile.history.length : 0}`,
          `Tarefas: ${Array.isArray(profile.tasks) ? profile.tasks.length : 0}`,
          `Sessão em andamento: ${profile.currentSession ? 'sim' : 'não'}`,
          `Onboarding: ${profile.onboardingComplete ? 'concluído' : 'pendente'}`
        ];
        if (Object.prototype.hasOwnProperty.call(data.storage, 'ascii-garden.focus-sounds.v1')) {
          lines.push('Preferências de áudio: incluídas');
        }
        return lines;
      }
    }
    const content = data.data && typeof data.data === 'object' && !Array.isArray(data.data)
      ? data.data
      : data.content && typeof data.content === 'object' && !Array.isArray(data.content)
        ? data.content
        : data;
    const lines = [];

    for (const [key, label] of Object.entries(COLLECTION_LABELS)) {
      const value = content[key];
      if (Array.isArray(value)) lines.push(`${label}: ${value.length}`);
      else if (value && typeof value === 'object') lines.push(`${label}: ${Object.keys(value).length}`);
    }

    if (!lines.length) {
      const count = Object.keys(content).filter((key) => !['metadata', 'meta', 'version', 'createdAt', 'exportedAt'].includes(key)).length;
      lines.push(`Itens de conteúdo: ${count}`);
    }
    return lines;
  }

  function metadataLines(data) {
    if (!data || typeof data !== 'object') return [];
    const metadata = data.metadata && typeof data.metadata === 'object' ? data.metadata : data.meta;
    const source = metadata && typeof metadata === 'object' ? metadata : data;
    const fields = [
      ['product', 'Produto'],
      ['formatVersion', 'Formato'],
      ['version', 'Versão'],
      ['appVersion', 'Versão do app'],
      ['createdAt', 'Criado em'],
      ['exportedAt', 'Exportado em']
    ];
    return fields.flatMap(([key, label]) => {
      const value = source[key];
      if (value === null || value === undefined || value === '') return [];
      const display = key === 'createdAt' || key === 'exportedAt'
        ? formatTimestamp(value)
        : String(value).slice(0, 80);
      return [`${label}: ${display}`];
    });
  }

  function mount(container, backupAPI) {
    if (!container || !container.ownerDocument) throw new TypeError('Um elemento de destino é obrigatório.');
    if (!backupAPI || typeof backupAPI !== 'object') throw new TypeError('A API de backup é obrigatória.');

    const document = container.ownerDocument;
    const section = element(document, 'section', 'backup-ui');
    section.setAttribute('aria-labelledby', 'backup-ui-title');

    const heading = element(document, 'h2', 'backup-ui__title', 'Backup do jardim');
    heading.id = 'backup-ui-title';
    const intro = element(document, 'p', 'backup-ui__intro', 'Exporte seus dados ou restaure um arquivo de backup.');
    const exportButton = element(document, 'button', 'backup-ui__button backup-ui__button--primary', 'Baixar backup');
    exportButton.type = 'button';
    const lastBackup = element(document, 'p', 'backup-ui__last-backup', 'Último backup: ainda não informado');
    const fileLabel = element(document, 'label', 'backup-ui__file-label', 'Selecionar arquivo JSON');
    const fileInput = element(document, 'input', 'backup-ui__file');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.setAttribute('aria-label', 'Selecionar arquivo JSON para restaurar');
    fileLabel.appendChild(fileInput);

    const preview = element(document, 'div', 'backup-ui__preview');
    preview.hidden = true;
    const previewTitle = element(document, 'h3', 'backup-ui__preview-title', 'Prévia do arquivo');
    const metadata = element(document, 'ul', 'backup-ui__metadata');
    const summary = element(document, 'ul', 'backup-ui__summary');
    const confirmLabel = element(document, 'label', 'backup-ui__confirm-label');
    const confirmInput = element(document, 'input', 'backup-ui__confirm');
    confirmInput.type = 'checkbox';
    confirmInput.disabled = true;
    confirmLabel.appendChild(confirmInput);
    confirmLabel.appendChild(document.createTextNode('Entendo que os dados atuais serão substituídos.'));
    const restoreButton = element(document, 'button', 'backup-ui__button backup-ui__button--restore', 'Restaurar e substituir');
    restoreButton.type = 'button';
    restoreButton.disabled = true;
    preview.append(previewTitle, metadata, summary, confirmLabel, restoreButton);

    const status = element(document, 'p', 'backup-ui__status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'assertive');
    status.setAttribute('aria-atomic', 'true');

    section.append(heading, intro, exportButton, lastBackup, fileLabel, preview, status);
    container.replaceChildren(section);

    let validatedBackup = null;
    let selectionId = 0;
    let lastBackupAt = getLastBackupTimestamp(backupAPI);

    function announce(message, kind = '') {
      status.textContent = message;
      status.className = `backup-ui__status${kind ? ` is-${kind}` : ''}`;
    }

    function clearPreview() {
      validatedBackup = null;
      preview.hidden = true;
      confirmInput.checked = false;
      confirmInput.disabled = true;
      restoreButton.disabled = true;
      metadata.replaceChildren();
      summary.replaceChildren();
    }

    function showPreview(data) {
      metadata.replaceChildren(...metadataLines(data).map((line) => {
        const item = element(document, 'li', '', line);
        return item;
      }));
      summary.replaceChildren(...summarizeBackup(data).map((line) => element(document, 'li', '', line)));
      preview.hidden = false;
      confirmInput.disabled = false;
      restoreButton.disabled = !confirmInput.checked;
    }

    async function refreshLastBackup() {
      let timestamp = getLastBackupTimestamp(backupAPI);
      if (typeof backupAPI.getLastBackupTimestamp === 'function') {
        try {
          const result = await backupAPI.getLastBackupTimestamp();
          if (!resultError(result)) timestamp = unwrapResult(result);
        } catch {}
      }
      if (timestamp !== undefined && timestamp !== null && timestamp !== '') {
        lastBackupAt = timestamp;
        lastBackup.textContent = `Último backup: ${formatTimestamp(timestamp)}`;
      }
    }
    refreshLastBackup();

    exportButton.addEventListener('click', async () => {
      announce('');
      try {
        let downloadResult;
        if (typeof backupAPI.downloadBackup === 'function') {
          downloadResult = await backupAPI.downloadBackup();
          const error = resultError(downloadResult);
          if (error) throw new Error(error);
        } else if (typeof backupAPI.createBackup === 'function' && document.defaultView?.Blob && document.defaultView?.URL) {
          const result = await backupAPI.createBackup();
          const error = resultError(result);
          if (error) throw new Error(error);
          const backup = unwrapResult(result);
          const blob = new document.defaultView.Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
          const url = document.defaultView.URL.createObjectURL(blob);
          const link = element(document, 'a');
          link.href = url;
          link.download = 'ascii-garden-backup.json';
          link.click();
          document.defaultView.URL.revokeObjectURL(url);
          downloadResult = result;
        } else {
          throw new Error('A exportação não está disponível neste momento.');
        }
        const exportedAt = downloadResult?.exportedAt
          ?? downloadResult?.data?.exportedAt
          ?? new Date().toISOString();
        lastBackupAt = exportedAt;
        lastBackup.textContent = `Último backup: ${formatTimestamp(lastBackupAt)}`;
        announce('Backup exportado com sucesso.', 'success');
      } catch (error) {
        announce(error && error.message ? error.message : 'Não foi possível exportar o backup.', 'error');
      }
    });

    confirmInput.addEventListener('change', () => {
      restoreButton.disabled = !validatedBackup || !confirmInput.checked;
    });

    fileInput.addEventListener('change', async () => {
      const currentSelection = ++selectionId;
      clearPreview();
      announce('');
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (!/\.json$/i.test(file.name || '') && file.type !== 'application/json') {
        announce('Selecione um arquivo JSON válido.', 'error');
        return;
      }
      if (typeof backupAPI.validateBackup !== 'function') {
        announce('A validação de backups não está disponível.', 'error');
        return;
      }

      try {
        const raw = await file.text();
        const data = JSON.parse(raw);
        const validation = await backupAPI.validateBackup(data);
        if (currentSelection !== selectionId) return;
        const error = resultError(validation);
        if (error) throw new Error(error);
        const isValid = validation === true || (validation && typeof validation === 'object'
          && (validation.ok === true || validation.success === true || validation.valid === true));
        if (!isValid) {
          const validationMessage = validation && typeof validation === 'object'
            ? (validation.message || validation.reason)
            : '';
          throw new Error(typeof validationMessage === 'string' && validationMessage
            ? validationMessage
            : 'O arquivo não passou na validação.');
        }
        validatedBackup = data;
        showPreview(data);
        announce('Arquivo validado. Confira a prévia antes de restaurar.', 'success');
      } catch (error) {
        if (currentSelection !== selectionId) return;
        clearPreview();
        announce(error && error.message ? error.message : 'Não foi possível validar o arquivo.', 'error');
      }
    });

    restoreButton.addEventListener('click', async () => {
      if (!validatedBackup || !confirmInput.checked) {
        announce('Confirme a substituição dos dados antes de continuar.', 'error');
        return;
      }
      if (typeof backupAPI.restoreBackup !== 'function') {
        announce('A restauração não está disponível neste momento.', 'error');
        return;
      }
      restoreButton.disabled = true;
      announce('Restaurando backup…');
      try {
        const result = await backupAPI.restoreBackup(validatedBackup);
        const error = resultError(result);
        if (error) throw new Error(error);
        const restored = result === true || (result && typeof result === 'object'
          && (result.ok === true || result.success === true));
        if (!restored) throw new Error('Não foi possível confirmar a restauração do backup.');
        announce('Backup restaurado com sucesso.', 'success');
        document.defaultView.location.reload();
      } catch (error) {
        restoreButton.disabled = !validatedBackup || !confirmInput.checked;
        announce(error && error.message ? error.message : 'Não foi possível restaurar o backup.', 'error');
      }
    });

    return {
      element: section,
      destroy() {
        container.replaceChildren();
      }
    };
  }

  return Object.freeze({ mount });
});