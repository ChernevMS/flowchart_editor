for (const [key,value] of Object.entries(TYPES)) {
  const button=uiButton($('palette'),'',()=>add(key),'shape-button');
  const icon=el('svg',{viewBox:'-89 -37 178 74','aria-hidden':'true'},button);
  const g=el('g',{},icon);
  figure(g,key);
  for (const item of g.children) {item.setAttribute('fill','white');item.setAttribute('stroke','#16567d');item.setAttribute('stroke-width','6');}
  button.append(value.name);
}
$('connect').onclick=toggleMode;
$('new').onclick=()=>replace(empty());
$('undo').onclick=()=>restore(undo,redo);
$('redo').onclick=()=>restore(redo,undo);
$('fit').onclick=()=>{setFit('active');fit();};
$('fit-all').onclick=()=>{setFit('all');fit();};
$('add-sheet').onclick=addSheet;
$('toggle-pages').onclick=()=>{
  const hidden=document.querySelector('.workspace').classList.toggle('hide-pages');
  $('toggle-pages').setAttribute('aria-pressed',String(!hidden));
  if (fitted) fit();
};
$('larger').onclick=()=>fit(scale*1.2);
$('smaller').onclick=()=>fit(scale/1.2);
$('save').onclick=()=>download('application/json',JSON.stringify(project,null,2),'Блок-схемы.json');
$('svg-export').onclick=()=>download('image/svg+xml;charset=utf-8',svgContent(),'Блок-схема.svg');
$('print').onclick=printSheet;
$('open').onclick=()=>{if (platform.desktop) platform.reportAction('openProject'); else $('file').click();};
document.addEventListener('keydown',event=>{
  if (event.key==='Escape') {
    if (sheetMove) {finishSheetMove(true);return;}
    const bending=mode==='bend'; stopRoute(); if (!bending) selection=null; notice=''; redraw();return;
  }
  if (event.target.closest('textarea,input,select')) return;
  if (event.metaKey||event.ctrlKey) {
    if (event.key.toLowerCase()==='n') {event.preventDefault();addSheet();return;}
    const action={a:'selectAll',c:'copy',v:'paste'}[event.key.toLowerCase()];
    if (action&&selectionCommand(action)) {event.preventDefault();return;}
  }
  if ((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='z') {
    event.preventDefault(); if(event.shiftKey) restore(redo,undo);else restore(undo,redo);return;
  }
  if (event.key==='Backspace'||event.key==='Delete') {
    if (selection) {event.preventDefault();remove();}
  } else if ((event.code==='KeyD')&&!event.metaKey&&!event.ctrlKey&&!event.altKey) toggleMode();
});
const viewport=$('viewport');
viewport.addEventListener('pointermove',trackSheetMove);
viewport.addEventListener('pointerup',event=>{if(sheetMove?.pointer===event.pointerId) finishSheetMove(false);});
for (const type of ['pointercancel','lostpointercapture']) {
  viewport.addEventListener(type,event=>{if(sheetMove?.pointer===event.pointerId) finishSheetMove(true);});
}
viewport.addEventListener('wheel',event=>{
  event.preventDefault();
  if (event.ctrlKey||drag) return;
  const [x,y]=event.deltaMode===2?[viewport.clientWidth,viewport.clientHeight]:
    event.deltaMode===1?[16,16]:[1,1];
  panWorkspace(-x*event.deltaX,-y*event.deltaY);
},{passive:false});
new ResizeObserver(()=>{if(fitted) fit();}).observe(viewport);
fit(); redraw();
