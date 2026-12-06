function saveProjectFile() {
  let contents = JSON.stringify(project, null, 2);
  if (new Blob([contents]).size > MAX_PROJECT_BYTES) {
    contents = JSON.stringify(project);
    if (new Blob([contents]).size > MAX_PROJECT_BYTES) {
      showMacNotice(t('sizeError'));
      return;
    }
  }
  download('application/json', contents, t('jsonName'));
}
function download(type, contents, name) {
  if (platform.desktop) {
    platform.reportAction(type.startsWith('image/svg') ? 'saveSVG' : 'saveProject', contents);
    return;
  }
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const a = control('a', { href: url, download: name, hidden: true }, document.body);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function printSheet() {
  if (native) {
    platform.reportAction('print', svgContent());
    return;
  }
  if (tauri) {
    $('print-page')?.remove();
    const print = control('section', { id: 'print-page' }, document.body);
    print.append(drawSheetSvg('print-arrow'));
    const style = el('style', {}, print.firstElementChild);
    style.textContent = EXPORT_STYLE;
    window.print();
    return;
  }
  $('print-frame')?.remove();
  const frame = control('iframe', { id: 'print-frame', title: t('printSheet') }, document.body);
  frame.addEventListener(
    'load',
    () => {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    },
    { once: true }
  );
  frame.srcdoc =
    `<!doctype html><html lang="${language()}"><meta charset="utf-8"><title>${t('flowchart')}</title>` +
    '<style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0}svg{display:block;width:210mm;height:296mm}</style>' +
    svgContent() +
    '</html>';
}
function openProjectText(contents) {
  try {
    replaceProject(parseProject(contents));
    notice = routeConflicts().size ? t('openedConflicts') : t('opened');
  } catch (error) {
    notice = error instanceof SyntaxError ? t('invalidFile') : error.message;
  }
  updateStatus();
}
function showMacNotice(message) {
  notice = message;
  updateStatus();
}
function historyFromMenu(revert) {
  if (document.activeElement?.matches('textarea,input[type="text"]')) {
    document.execCommand(revert ? 'redo' : 'undo');
  } else if (revert) restore(redo, undo);
  else restore(undo, redo);
}
$('file').onchange = async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  try {
    if (file.size > MAX_PROJECT_BYTES) throw new Error(t('sizeError'));
    openProjectText(await file.text());
  } catch (error) {
    notice = error instanceof SyntaxError ? t('invalidFile') : error.message;
    updateStatus();
  }
};
