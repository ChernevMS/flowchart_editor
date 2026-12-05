function download(type,contents,name) {
  if (platform.desktop) {platform.reportAction(type.startsWith('image/svg')?'saveSVG':'saveProject',contents); return;}
  const url=URL.createObjectURL(new Blob([contents],{type}));
  const a=control('a',{href:url,download:name,hidden:true},document.body);
  a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function printSheet() {
  if (native) {platform.reportAction('print', svgContent()); return;}
  $('print-frame')?.remove();
  const frame=control('iframe',{id:'print-frame',title:'Лист для печати'},document.body);
  frame.addEventListener('load',()=>{
    frame.contentWindow.focus(); frame.contentWindow.print();
  },{once:true});
  frame.srcdoc='<!doctype html><html lang="ru"><meta charset="utf-8"><title>Блок-схема</title>'
    +'<style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0}svg{display:block;width:210mm;height:296mm}</style>'
    +svgContent()+'</html>';
}
function openProjectText(contents) {
  try {
    replaceProject(parseProject(contents));
    notice=routeConflicts().size?'Проект открыт. Разведи отмеченные линии, чтобы сохранить SVG или PDF.':'Проект открыт.';
  } catch (error) {
    notice=error instanceof SyntaxError?'В файле нет проекта редактора.':error.message;
  }
  updateStatus();
}
function showMacNotice(message) {notice=message; updateStatus();}
function historyFromMenu(revert) {
  if (document.activeElement?.matches('textarea,input[type="text"]')) {
    document.execCommand(revert?'redo':'undo');
  } else if (revert) restore(redo,undo);
  else restore(undo,redo);
}
$('file').onchange=async()=>{
  const file=$('file').files[0]; $('file').value='';
  if (!file) return;
  try {
    if (file.size>MAX_PROJECT_BYTES) throw new Error('Файл проекта слишком большой.');
    openProjectText(await file.text());
  } catch (error) {
    notice=error instanceof SyntaxError?'В файле нет проекта редактора.':error.message; updateStatus();
  }
};
