// Platform-specific calls terminate here. The browser adapter requires no bridge.
const native = window.flowchartHost;
const tauri = window.__TAURI__;
const platform = {
  desktop: Boolean(native || tauri),
  command(action, data = '') {
    if (native) return native.send(action, data);
    if (tauri)
      return tauri.core.invoke('file_action', { action, data }).then((result) => {
        if (action === 'openProject' && result != null) openProjectText(result);
      });
  },
  reportAction(action, data) {
    Promise.resolve(this.command(action, data)).catch((error) => showMacNotice(String(error)));
  }
};
// Array.at first shipped after the earliest supported system WebKit.
if (!Array.prototype.at)
  Object.defineProperty(Array.prototype, 'at', {
    configurable: true,
    writable: true,
    value(index) {
      return this[index < 0 ? this.length + index : index];
    }
  });

function desktopMenu(action) {
  if (['ru', 'en', 'system'].includes(action)) setLanguage(action);
  else if (['copy', 'paste', 'selectAll'].includes(action)) {
    if (!selectionCommand(action)) document.execCommand(action);
  } else if (action === 'undo' || action === 'redo') historyFromMenu(action === 'redo');
  else if (['open', 'save', 'svg-export', 'print', 'add-sheet'].includes(action)) $(action).click();
}
async function closeDesktopWindow() {
  await flushSave();
  if (dirty && (storageLocked || storageNotice) && !confirm(t('quitUnsaved') + '?')) return;
  await platform.command('close');
}
