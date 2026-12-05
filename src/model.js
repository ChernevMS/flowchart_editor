const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const arrowDefinition = $('arrow');
const W = 760,
  H = 1075,
  BW = 164,
  BH = 56,
  LETTER_GUTTER = 57,
  MAX_ROUTE_POINTS = 50;
const DEFAULT_COLS = 3,
  DEFAULT_ROWS = 12,
  MAX_COLS = 5,
  MAX_ROWS = 20;
const ROW_LABELS = 'ABCDEFGHIKLMNPQRSTUVWXYZ';
let COLS, ROWS, CELLS, grid;
const MAX_SHEETS = 20,
  MAX_PROJECT_BYTES = 8 * 1024 * 1024;
const MAX_SHEET_COORD = 1000,
  SHEET_GAP = 24,
  SHEET_HEADING = 33;
const COMPACT_SHEET_SCALE = 0.25;
const STORE = 'seminar-flowchart-v1';
const SIDE = { bottom: [0, 1], left: [-1, 0], right: [1, 0], top: [0, -1] };
const TYPES = {
  terminal: {
    get name() {
      return t('terminator');
    },
    get text() {
      return t('start');
    }
  },
  action: {
    get name() {
      return t('process');
    },
    get text() {
      return t('process');
    }
  },
  condition: {
    get name() {
      return t('decision');
    },
    get text() {
      return t('conditionText');
    }
  },
  io: {
    get name() {
      return t('io');
    },
    get text() {
      return t('inputData');
    }
  },
  call: {
    get name() {
      return t('predefined');
    },
    text: 'process(input)'
  },
  connector: {
    get name() {
      return t('connector');
    },
    text: 'A'
  }
};
const copy = (value) => JSON.parse(JSON.stringify(value));
function empty() {
  return {
    version: 1,
    layoutVersion: 2,
    nodes: [],
    edges: [],
    grid: true,
    snap: true,
    side: true,
    columns: DEFAULT_COLS,
    rows: DEFAULT_ROWS
  };
}
function example(which) {
  const model = empty();
  const layout = makeGrid(model);
  function block(id, type, text, c, r) {
    model.nodes.push({ id, type, text, x: layout.x[c - 1], y: layout.y[r - 1] });
  }
  function edge(id, from, to, label = '', port = 'bottom', points = [], join = null) {
    model.edges.push({ id, from, to, port, label, points, join, segmentRoute: false });
  }
  if (which === 'main') {
    block('a', 'terminal', t('start'), 2, 1);
    block('b', 'io', t('input'), 2, 2);
    block('c', 'condition', 'input != NULL?', 2, 3);
    block('d', 'io', t('outputInput'), 2, 4);
    block('e', 'call', 'output =\nprocess(input)', 2, 5);
    block('f', 'io', t('output'), 2, 6);
    block('g', 'action', t('freeMemory'), 2, 7);
    block('h', 'io', t('input'), 2, 8);
    block('i', 'terminal', 'return 0', 3, 4);
    edge('ab', 'a', 'b');
    edge('bc', 'b', 'c');
    edge('cd', 'c', 'd', t('yes'));
    edge('ci', 'c', 'i', t('no'), 'right');
    edge('de', 'd', 'e');
    edge('ef', 'e', 'f');
    edge('fg', 'f', 'g');
    edge('gh', 'g', 'h');
    edge('hb', 'h', null, '', 'bottom', [], { id: 'bc', segment: 0, t: 4 / 7 });
  } else {
    block('a', 'terminal', 'process(str, out)', 2, 1);
    block('b', 'action', 'i = 0\nj = 0', 2, 2);
    block('c', 'condition', "str[i] != '\\0'?", 2, 3);
    block('d', 'action', 'out[j] = str[i]\ni++, j++', 2, 4);
    block('e', 'action', "out[j] = '\\0'", 3, 4);
    block('f', 'terminal', 'return', 3, 5);
    edge('ab', 'a', 'b');
    edge('bc', 'b', 'c');
    edge('cd', 'c', 'd', t('yes'));
    edge('ce', 'c', 'e', t('no'), 'right');
    edge('ef', 'e', 'f');
    edge('db', 'd', null, '', 'bottom', [], { id: 'bc', segment: 0, t: 4 / 7 });
  }
  return model;
}
function newProject(model) {
  const key = id();
  return {
    version: 2,
    active: key,
    sheets: [{ id: key, name: t('sheetNumber', { number: 1 }), col: 0, row: 0, model }]
  };
}
function validSheetCoord(value) {
  return Number.isInteger(value) && Math.abs(value) <= MAX_SHEET_COORD;
}
function sortSheets(sheets) {
  sheets.sort((a, b) => a.row - b.row || a.col - b.col);
}
function sheetAt(col, row) {
  return project.sheets.find((sheet) => sheet.col === col && sheet.row === row);
}
function id() {
  return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}
function node(id) {
  return state.nodes.find((n) => n.id === id);
}
function edge(id) {
  return state.edges.find((e) => e.id === id);
}
