let project = load();
let state = activeSheet().model;
useGrid();
let selection = null, clipboard = null, mode = 'select', route = null, drag = null, hover = null;
let undo = [], redo = [], scale = 1, fitted = project.sheets.length>1?'all':'active', notice = startupNotice, editing = null;
let pageLayoutKey = '', draggedSheet = null;
let camera = [0,0], sheetMove = null;

