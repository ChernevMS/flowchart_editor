let startupNotice = '',
  storageNotice = '',
  storageLocked = false;
let previousRaw = null,
  corruptPrimary = false,
  saveTimer = null,
  dirty = false;
let saveRevision = 0,
  pendingSave = null;

function parseProject(raw) {
  if (typeof raw !== 'string' || new Blob([raw]).size > MAX_PROJECT_BYTES)
    throw new Error(t('sizeError'));
  return normalizedProject(JSON.parse(raw));
}
function load() {
  try {
    const draft = native?.draft;
    if (draft?.error) throw new Error(draft.error);
    corruptPrimary = Boolean(draft?.invalidPrimary);
    previousRaw = native ? draft.primary : localStorage.getItem(STORE);
    if (previousRaw !== null) {
      try {
        return parseProject(previousRaw);
      } catch {
        corruptPrimary = true;
      }
    }
    let foundBackup = false;
    for (const key of ['previous', 'older']) {
      const backup = native ? draft[key] : localStorage.getItem(STORE + '.' + key);
      if (backup === null) continue;
      foundBackup = true;
      try {
        const recovered = parseProject(backup);
        startupNotice = t('recovered');
        return recovered;
      } catch {
        /* Try the next generation. */
      }
    }
    if (draft?.backupError) throw new Error(draft.backupError);
    if (!corruptPrimary && !foundBackup) return newProject(example('main'));
    throw new Error(t('damaged'));
  } catch (error) {
    storageLocked = true;
    storageNotice = t('paused');
    startupNotice = error.message;
    return newProject(empty());
  }
}
function writeBrowserDraft(raw) {
  if (localStorage.getItem(STORE) !== previousRaw) throw new Error(t('conflict'));
  if (raw === previousRaw) return;
  if (corruptPrimary) {
    localStorage.setItem(STORE + '.damaged.' + id(), previousRaw);
  } else if (previousRaw !== null) {
    const backup = localStorage.getItem(STORE + '.previous');
    if (backup !== null && backup !== previousRaw) localStorage.setItem(STORE + '.older', backup);
    localStorage.setItem(STORE + '.previous', previousRaw);
  }
  localStorage.setItem(STORE, raw);
  previousRaw = raw;
  corruptPrimary = false;
}
function draftForExit() {
  if (!dirty) return null;
  if (storageLocked) throw new Error(t('paused'));
  const data = JSON.stringify(project);
  if (new Blob([data]).size > MAX_PROJECT_BYTES) throw new Error(t('sizeError'));
  return { data, damaged: corruptPrimary };
}
function saveError(error) {
  storageNotice = t('saveError') + ' ' + (error.message || String(error));
  updateStatus();
}
function flushSave() {
  clearTimeout(saveTimer);
  if (pendingSave) return pendingSave;
  if (storageLocked) return;
  try {
    const draft = draftForExit();
    if (!draft) return;
    if (native) {
      const revision = saveRevision;
      pendingSave = native
        .send(draft.damaged ? 'recoverDraft' : 'autosave', draft.data)
        .then(() => {
          corruptPrimary = false;
          dirty = revision !== saveRevision;
          storageNotice = '';
        })
        .catch(saveError)
        .finally(() => {
          pendingSave = null;
          if (saveRevision !== revision) flushSave();
          updateStatus();
        });
      return pendingSave;
    }
    writeBrowserDraft(draft.data);
    dirty = false;
    storageNotice = '';
  } catch (error) {
    saveError(error);
  }
}
function saveLocal() {
  dirty = true;
  saveRevision++;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 300);
  refreshThumbnail();
}
window.addEventListener('pagehide', flushSave);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushSave();
});

if (!platform.desktop)
  window.addEventListener('beforeunload', (event) => {
    flushSave();
    if (dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
