function activeSheet() {
  return project.sheets.find((sheet) => sheet.id === project.active);
}
function setModel(model) {
  state = model;
  activeSheet().model = model;
}
function replace(model) {
  change(() => {
    setModel(model);
    selection = null;
    stopRoute();
  });
}
function replaceProject(model) {
  pushHistory({ project: copy(project) });
  project = model;
  state = activeSheet().model;
  selection = null;
  stopRoute();
  notice = '';
  pageLayoutKey = '';
  fitted = project.sheets.length > 1 ? 'all' : 'active';
  redraw();
  fit();
  saveLocal();
  revealActiveSheet();
}
function activateSheet(key, reveal = true) {
  if (drag || sheetMove) return;
  if (key === project.active) {
    if (reveal) revealActiveSheet();
    return;
  }
  const sheet = project.sheets.find((item) => item.id === key);
  if (!sheet) return;
  project.active = key;
  state = sheet.model;
  selection = null;
  stopRoute();
  notice = '';
  redraw();
  saveLocal();
  if (reveal) revealActiveSheet();
}
function addSheet() {
  if (drag || sheetMove || project.sheets.length >= MAX_SHEETS) return;
  pushHistory({ project: copy(project) });
  let number = 1;
  while (project.sheets.some((s) => s.name === t('sheetNumber', { number }))) number++;
  const { row } = activeSheet();
  const columns = project.sheets.filter((s) => s.row === row).map((s) => s.col);
  let col = Math.max(...columns) + 1;
  if (col > MAX_SHEET_COORD) {
    col = activeSheet().col - 1;
    while (sheetAt(col, row)) col--;
    if (col < -MAX_SHEET_COORD) {
      col = 0;
      while (sheetAt(col, row)) col++;
    }
  }
  const sheet = { id: id(), name: t('sheetNumber', { number }), col, row, model: empty() };
  project.sheets.push(sheet);
  sortSheets(project.sheets);
  fitted = 'all';
  activateSheet(sheet.id, false);
  fit();
  revealActiveSheet();
}
function reorderSheet(key, offset) {
  if (drag || sheetMove) return;
  const from = project.sheets.findIndex((s) => s.id === key);
  const target = limit(from + offset, 0, project.sheets.length - 1);
  if (from < 0 || target === from) return;
  pushHistory({ project: copy(project) });
  const cells = project.sheets.map(({ col, row }) => ({ col, row }));
  project.sheets.splice(target, 0, ...project.sheets.splice(from, 1));
  project.sheets.forEach((sheet, index) => Object.assign(sheet, cells[index]));
  redraw();
  saveLocal();
  revealActiveSheet();
}
function placeSheet(sheet, col, row) {
  if (sheet.col === col && sheet.row === row) {
    activateSheet(sheet.id, false);
    return;
  }
  pushHistory({ project: copy(project) });
  const occupant = sheetAt(col, row);
  if (occupant) Object.assign(occupant, { col: sheet.col, row: sheet.row });
  Object.assign(sheet, { col, row });
  sortSheets(project.sheets);
  fitted = false;
  if (sheet.id === project.active) {
    redraw();
    saveLocal();
  } else activateSheet(sheet.id, false);
}
function renameSheet(value) {
  const sheet = activeSheet(),
    name = value.trim().slice(0, 48);
  if (!name || sheet.name === name) return;
  pushHistory({ project: copy(project) });
  sheet.name = name;
  redraw();
  saveLocal();
}
function removeSheet() {
  if (drag || sheetMove || project.sheets.length === 1) return;
  pushHistory({ project: copy(project) });
  const index = project.sheets.findIndex((s) => s.id === project.active);
  project.sheets.splice(index, 1);
  activateSheet(project.sheets[Math.min(index, project.sheets.length - 1)].id);
}
