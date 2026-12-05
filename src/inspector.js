function control(tag,attrs,parent,label) {
  const input=document.createElement(tag);
  Object.assign(input,attrs);
  if (label!==undefined) input.textContent=label;
  parent.append(input);
  return input;
}
function caption(parent,label,forId) {control('label',{className:'caption',htmlFor:forId},parent,label);}
function option(parent,caption,checked,fn,opts) {
  const label=control('label',{className:'choice'},parent);
  const checkbox=control('input',{type:'checkbox',checked},label);
  checkbox.addEventListener('change',()=>change(()=>fn(checkbox.checked),opts));
  control('span',{},label,caption);
}
function uiButton(parent,label,fn,classes='btn') {
  const b=control('button',{type:'button',className:classes},parent,label);
  b.addEventListener('click',fn);
  return b;
}
function hint(parent,label) {control('p',{className:'hint'},parent,label);}
function updateText(input,object,key) {
  input.value=object[key];
  input.addEventListener('focus',()=>{editing=null;});
  input.addEventListener('blur',()=>{editing=null;});
  input.addEventListener('input',()=>{
    if (editing!==input) {remember(); editing=input;}
    object[key]=input.value; notice=''; saveLocal(); drawBoard(); updateStatus();
  });
}
function relocateFocus(previous) {
  if (!previous) return;
  const target=Array.from($('board').querySelectorAll('[data-node],[data-edge]'))
    .find(e=>e.dataset.node===previous.id&&previous.kind==='node'||e.dataset.edge===previous.id&&previous.kind==='edge');
  if (target) target.focus({preventScroll:true});
}
function renderProperties() {
  const panel=$('properties');
  panel.replaceChildren();
  $('inspector-title').textContent=route?'Прокладка линии':'Лист';
  if (route) {
    hint(panel,'Щёлкни по блоку или существующей линии, чтобы закончить. Для изгиба щёлкни по свободному месту на листе.');
    if (route.points.length) uiButton(panel,'Убрать последний поворот',()=>{
      route.points.pop(); drawOverlay(); renderProperties(); updateStatus();
    },'btn full');
    uiButton(panel,'Отменить прокладку',()=>{stopRoute();redraw();},'btn full');
    return;
  }
  if (mode==='bend') {
    $('inspector-title').textContent='Добавление изгиба';
    hint(panel,'Щёлкни по участку стрелки или потяни его в нужную сторону.');
    uiButton(panel,'Отменить добавление',()=>{stopRoute();notice='';redraw();},'btn full');
    return;
  }
  if (selection?.kind==='group') {
    $('inspector-title').textContent='Выделено блоков: '+selection.ids.length;
    hint(panel,'Перетащи любой из выделенных блоков, чтобы переместить всю группу.');
    uiButton(panel,'Копировать блоки',copyBlocks,'btn full');
    if (clipboard) uiButton(panel,'Вставить блоки',pasteBlocks,'btn full');
    uiButton(panel,'Удалить блоки',remove,'btn full delete');
    return;
  }
  const n=selection?.kind==='node'&&node(selection.id);
  const e=selection?.kind==='edge'&&edge(selection.id);
  if (n) {
    $('inspector-title').textContent=TYPES[n.type].name;
    const address=gridAddress([n.x,n.y]);
    if (state.snap) {
      caption(panel,'Ячейка на листе','node-cell');
      const picker=control('select',{id:'node-cell'},panel);
      if (!address) control('option',{value:'',disabled:true},picker,'Вне сетки');
      for (const y of ROWS) for (const x of COLS) {
        const name=gridAddress([x,y]);
        control('option',{value:name,disabled:name!==address&&!cellFree([x,y],n.id)},picker,name);
      }
      picker.value=address;
      picker.addEventListener('change',()=>{
        const cell=CELLS.find(p=>gridAddress(p)===picker.value);
        if (cell && cellFree(cell,n.id)) change(()=>{[n.x,n.y]=cell;},{movedBlocks:[n.id]});
      });
    } else if (address) control('div',{className:'address'},panel,address);
    caption(panel,'Текст блока','node-value');
    const input=control('textarea',{id:'node-value',maxLength:160,spellcheck:false},panel);
    updateText(input,n,'text');
    const rows=labelLines(n);
    hint(panel,rows.at(-1).endsWith('…')?'Сократи текст, чтобы он полностью поместился в блоке.':'Для второй строки нажми Enter.');
    caption(panel,'Форма','node-type');
    const type=control('select',{id:'node-type'},panel);
    for (const [key,item] of Object.entries(TYPES)) control('option',{value:key},type,item.name);
    type.value=n.type;
    type.addEventListener('change',()=>change(()=>{n.type=type.value;},{checkRoutes:true}));
    uiButton(panel,'Соединить с…',()=>begin(n.id,'bottom'),'btn full');
    uiButton(panel,'Копировать блок',copyBlocks,'btn full');
    if (clipboard) uiButton(panel,'Вставить блоки',pasteBlocks,'btn full');
    uiButton(panel,'Удалить блок',remove,'btn full delete');
    return;
  }
  if (e) {
    $('inspector-title').textContent='Соединение';
    caption(panel,'Подпись','edge-value');
    const input=control('input',{id:'edge-value',type:'text',maxLength:24,placeholder:'Например, Да'},panel);
    updateText(input,e,'label');
    if (state.side&&node(e.from)?.type==='condition') {
      caption(panel,'Выход из ромба','edge-port');
      const port=control('select',{id:'edge-port'},panel);
      for (const [k,label] of [['bottom','Снизу'],['left','Слева'],['right','Справа']]) control('option',{value:k},port,label);
      port.value=e.port;
      port.addEventListener('change',()=>change(()=>{e.port=port.value;},{checkRoutes:true}));
    }
    const labelChoices=control('div',{className:'arrow-options'},panel);
    for (const label of ['Да','Нет','Без подписи']) uiButton(labelChoices,label,()=>{
      change(()=>{e.label=label==='Без подписи'?'':label;});
    });
    hint(panel,'Перетаскивай квадратные маркеры, чтобы двигать участки линии.');
    uiButton(panel,'Добавить изгиб',()=>{mode='bend';notice='';redraw();},'btn full');
    uiButton(panel,'Переложить линию',()=>begin(e.from,e.port,e),'btn full');
    if (e.points.length) uiButton(panel,'Автоматический маршрут',()=>change(()=>{
      e.points=[]; e.segmentRoute=false;
    },{checkRoutes:true}),'btn full');
    uiButton(panel,'Удалить линию',remove,'btn full delete');
    hint(panel,'Наконечник появляется, если хотя бы один участок идёт влево или вверх.');
    return;
  }
  if (mode==='link') {
    $('inspector-title').textContent='Начало линии';
    hint(panel,'Выбери выход блока. Круглые точки показывают, откуда можно начать линию.');
    return;
  }
  if (clipboard) uiButton(panel,'Вставить блоки',pasteBlocks,'btn full');
  caption(panel,'Название листа','sheet-name');
  const name=control('input',{id:'sheet-name',type:'text',value:activeSheet().name,maxLength:48},panel);
  name.addEventListener('change',()=>{
    renameSheet(name.value);
    if (!name.value.trim()) name.value=activeSheet().name;
  });
  if (project.sheets.length>1) {
    const index=project.sheets.findIndex(sheet=>sheet.id===project.active);
    const order=control('div',{className:'sheet-order'},panel);
    uiButton(order,'← Раньше',()=>reorderSheet(project.active,-1)).disabled=index===0;
    uiButton(order,'Позже →',()=>reorderSheet(project.active,1)).disabled=index===project.sheets.length-1;
    uiButton(panel,'Удалить лист',removeSheet,'btn full delete');
  }
  const form=control('form',{className:'grid-controls'},panel);
  function dimension(label,id,value,max) {
    const field=control('div',{},form);
    caption(field,label,id);
    return control('input',{id,type:'number',min:1,max,step:1,value,required:true},field);
  }
  const columns=dimension('Столбцы','grid-columns',state.columns,MAX_COLS);
  const rows=dimension('Строки','grid-rows',state.rows,MAX_ROWS);
  control('button',{className:'btn',type:'submit'},form,'Применить размер');
  form.addEventListener('submit',event=>{
    event.preventDefault();
    resizeGrid(columns.valueAsNumber,rows.valueAsNumber);
  });
  option(panel,'Буквы и номера на листе',state.grid,checked=>{state.grid=checked;});
  option(panel,'Строгая привязка к сетке',state.snap,checked=>{state.snap=checked;});
  const align=uiButton(panel,'Выровнять все блоки',alignBlocks,'btn full');
  align.disabled=!state.nodes.length;
  hint(panel,'В режиме строгой привязки центр блока встаёт в ячейку. В каждой ячейке помещается один блок.');
  option(panel,'Боковые выходы из ромба',state.side,checked=>{state.side=checked;},{checkRoutes:true});
  hint(panel,'У остальных блоков выход снизу. Линия входит в следующий блок сверху. Наконечник нужен при движении влево или вверх.');
}
