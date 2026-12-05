// Platform-specific calls terminate here. The browser adapter requires no bridge.
const native = window.flowchartHost;
const tauri = window.__TAURI__;
const platform = {
  desktop: Boolean(native || tauri),
  command(action, data = '') {
    if (native) return native.send(action, data);
    if (tauri) return tauri.core.invoke('file_action', { action, data }).then(result => {
      if (action === 'openProject' && result != null) openProjectText(result);
    });
  },
  reportAction(action, data) {
    Promise.resolve(this.command(action, data)).catch(error => showMacNotice(String(error)));
  }
};
// Array.at first shipped after the earliest supported system WebKit.
if (!Array.prototype.at) Object.defineProperty(Array.prototype,'at',{
  configurable:true, writable:true, value(index) {
    return this[index < 0 ? this.length + index : index];
  }
});
