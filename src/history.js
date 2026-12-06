function pushHistory(item) {
  undo.push(item);
  if (undo.length > 70) undo.shift();
  redo.length = 0;
}
function remember(previous = copy(state)) {
  pushHistory({ sheet: project.active, model: previous });
}

function change(fn, { checkRoutes = false, movedBlocks, done } = {}) {
  const previous = copy(state),
    before = checkRoutes ? new Set(positionIssues().map((issue) => issue.key)) : null;
  const beforeMove = movedBlocks ? positionIssues() : null;
  fn();
  useGrid();
  const placement = beforeMove && repairMovedRoutes(new Set(movedBlocks), beforeMove);
  if (
    (before && positionIssues().some((issue) => issue.key === 'limit' || !before.has(issue.key))) ||
    placement?.issues.length
  ) {
    setModel(previous);
    notice = t('invalidRoute');
    redraw();
    return false;
  }
  remember(previous);
  done?.();
  notice = placement?.rerouted ? t('rerouted') : '';
  saveLocal();
  redraw();
  return true;
}
function restore(from, to) {
  if (!from.length || sheetMove) return;
  const entry = from.pop();
  if (entry.project) {
    to.push({ project: copy(project) });
    project = entry.project;
    state = activeSheet().model;
  } else {
    const sheet = project.sheets.find((item) => item.id === entry.sheet);
    if (!sheet) return;
    to.push({ sheet: sheet.id, model: copy(sheet.model) });
    project.active = sheet.id;
    setModel(entry.model);
  }
  selection = null;
  stopRoute();
  notice = '';
  pageLayoutKey = '';
  redraw();
  saveLocal();
  revealActiveSheet();
}
