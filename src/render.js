function el(name, attrs = {}, parent = null) {
  const item = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) item.setAttribute(k, v);
  if (parent) parent.append(item);
  return item;
}
function text(parent, value, attrs) {
  const result = el('text', attrs, parent);
  result.textContent = value;
  return result;
}
function figure(g, type) {
  const a = BW / 2,
    b = BH / 2;
  if (type === 'condition') {
    el('polygon', { points: `0,${-b} ${a},0 0,${b} ${-a},0`, class: 'node-shape' }, g);
    return;
  }
  if (type === 'io') {
    el(
      'polygon',
      { points: `${-a + 12},${-b} ${a},${-b} ${a - 12},${b} ${-a},${b}`, class: 'node-shape' },
      g
    );
    return;
  }
  if (type === 'connector') {
    el('circle', { r: BH / 2, class: 'node-shape' }, g);
    return;
  }
  el(
    'rect',
    { x: -a, y: -b, width: BW, height: BH, rx: type === 'terminal' ? b : 0, class: 'node-shape' },
    g
  );
  if (type === 'call')
    for (const x of [-a + 10, a - 10])
      el('path', { d: `M${x} ${-b}V${b}`, class: 'node-shape' }, g);
}
function plotAddress(parent) {
  for (const [i, x] of COLS.entries())
    text(parent, i + 1, { x, y: 35, 'text-anchor': 'middle', class: 'address-label' });
  const left = Math.min(grid.left, ...state.nodes.map((n) => n.x - blockWidth(n) / 2));
  for (const [i, y] of ROWS.entries())
    text(parent, ROW_LABELS[i], {
      x: left - 24,
      y: y + 6,
      'text-anchor': 'middle',
      class: 'address-label'
    });
}
function labelLines(n) {
  const max = n.type === 'connector' ? 4 : n.type === 'condition' ? 17 : 21;
  const rows = [];
  for (const line of n.text.split('\n')) {
    let s = line;
    while (s.length > max) {
      const i = s.lastIndexOf(' ', max);
      const k = i > max * 0.55 ? i : max;
      rows.push(s.slice(0, k));
      s = s.slice(k).trimStart();
    }
    rows.push(s);
  }
  if (rows.length > 3) return [...rows.slice(0, 2), rows[2].slice(0, -1) + '…'];
  return rows;
}
function drawNode(parent, n, interactive = true) {
  const selected = interactive && selectedBlockIds().includes(n.id);
  const g = el(
    'g',
    {
      transform: `translate(${n.x} ${n.y}) scale(${grid.factor})`,
      class: `node${selected ? ' selected' : ''}`
    },
    parent
  );
  if (interactive) {
    g.dataset.node = n.id;
    g.setAttribute('role', 'button');
    g.setAttribute('tabindex', '0');
    g.setAttribute('aria-label', n.text || TYPES[n.type].name);
  }
  figure(g, n.type);
  const rows = labelLines(n),
    small = rows.length > 2 || n.type === 'condition' || n.type === 'connector';
  const font = small ? 14 : 17,
    dy = small ? 14 : 18;
  for (const [i, row] of rows.entries()) {
    const attrs = {
      x: 0,
      y: (i - (rows.length - 1) / 2) * dy + font * 0.34,
      'text-anchor': 'middle',
      class: `node-text${small ? ' small' : ''}`
    };
    const maxWidth =
      n.type === 'connector'
        ? 43
        : n.type === 'condition'
          ? rows.length === 1
            ? 134
            : 103
          : n.type === 'io'
            ? 131
            : 142;
    if (row && row.length * font * 0.58 > maxWidth) {
      attrs.textLength = maxWidth;
      attrs.lengthAdjust = 'spacingAndGlyphs';
    }
    text(g, row, attrs);
  }
}
function drawEdge(parent, e, points, interactive = true, conflicting = false, marker = 'arrow') {
  if (!points || points.length < 2) return;
  const d = dPath(points),
    selected = interactive && selection?.kind === 'edge' && selection.id === e.id;
  el(
    'path',
    {
      d,
      class: `edge${selected ? ' selection' : ''}${conflicting ? ' conflicting' : ''}`,
      ...(needsTip(points) ? { 'marker-end': `url(#${marker})` } : {})
    },
    parent
  );
  if (interactive) {
    el(
      'path',
      {
        d,
        class: 'edge-hit',
        'data-edge': e.id,
        tabindex: 0,
        role: 'button',
        'aria-label': e.label ? t('lineLabel', { label: e.label }) : t('line')
      },
      parent
    );
  }
  if (!e.label) return;
  const bend =
    points.length > 2 &&
    points[0][0] === points[1][0] &&
    Math.abs(points[1][1] - points[0][1]) < 24 &&
    Math.abs(points[2][0] - points[1][0]) >= 22;
  const [a, b] = bend ? points.slice(1, 3) : points;
  const horizontal = Math.abs(a[1] - b[1]) < 0.01;
  const onLeft = !horizontal && node(e.from)?.type === 'condition';
  const x = horizontal ? (a[0] + b[0]) / 2 : a[0] + (onLeft ? -9 : 9);
  const y = horizontal
    ? a[1] - 8
    : a[1] + limit(Math.abs(a[1] - b[1]) * 0.61, 13, 27) * (b[1] >= a[1] ? 1 : -1);
  text(parent, e.label, {
    x,
    y,
    'text-anchor': horizontal ? 'middle' : onLeft ? 'end' : 'start',
    class: 'edge-label'
  });
}
function drawBoard() {
  $('guides').replaceChildren();
  $('edges').replaceChildren();
  $('nodes').replaceChildren();
  if (state.snap) {
    const guides = $('guides');
    el(
      'rect',
      {
        x: grid.left,
        y: 49,
        width: grid.right - grid.left,
        height: grid.bottom - 49,
        fill: 'url(#dots)',
        opacity: '.48',
        'pointer-events': 'none'
      },
      guides
    );
    const lines = COLS.map((x) => `M${x} 49V${grid.bottom}`).concat(
      ROWS.map((y) => `M${grid.left} ${y}H${grid.right}`)
    );
    el(
      'path',
      {
        d: lines.join(' '),
        fill: 'none',
        stroke: '#cdd6e2',
        'stroke-width': '.9',
        'stroke-dasharray': '4 5',
        'pointer-events': 'none'
      },
      guides
    );
    if (drag?.cell) {
      const [x, y] = drag.cell;
      const width = BW * grid.factor,
        height = BH * grid.factor;
      el(
        'rect',
        {
          x: x - width / 2 - 6,
          y: y - height / 2 - 5,
          width: width + 12,
          height: height + 10,
          rx: 6,
          fill: drag.blocked ? '#fceae6' : '#e8f1ff',
          stroke: drag.blocked ? '#a84437' : '#5484c8',
          'stroke-dasharray': '5 3',
          'pointer-events': 'none'
        },
        guides
      );
    }
  }
  if (state.grid) plotAddress($('guides'));
  const p = paths();
  const conflicting = new Set([...routeConflicts(p)].flatMap((pair) => pair.split('|')));
  for (const e of state.edges) drawEdge($('edges'), e, p.get(e.id), true, conflicting.has(e.id));
  for (const n of state.nodes) drawNode($('nodes'), n);
  drawOverlay(p);
}
function drawOverlay(cache = paths()) {
  $('overlay').replaceChildren();
  if (drag?.marquee && drag.box) {
    const [x, y, width, height] = drag.box;
    el(
      'rect',
      {
        x,
        y,
        width,
        height,
        fill: '#1664bd',
        'fill-opacity': '.10',
        stroke: '#1664bd',
        'stroke-dasharray': '5 3',
        'pointer-events': 'none'
      },
      $('overlay')
    );
    return;
  }
  if (mode === 'select' && selection?.kind === 'edge') {
    const points = cache.get(selection.id) ?? [];
    const size = 12;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 8) continue;
      const vertical = a[0] === b[0];
      const handle = el(
        'rect',
        {
          x: (a[0] + b[0] - size) / 2,
          y: (a[1] + b[1] - size) / 2,
          width: size,
          height: size,
          rx: 3,
          class: `line-handle${vertical ? ' vertical' : ''}`,
          'data-segment': i - 1
        },
        $('overlay')
      );
      el('title', {}, handle).textContent = vertical ? t('dragX') : t('dragY');
    }
    return;
  }
  if (mode !== 'link') return;
  if (!route) {
    for (const n of state.nodes) {
      const ports = n.type === 'condition' && state.side ? ['bottom', 'left', 'right'] : ['bottom'];
      for (const port of ports) {
        const [x, y] = pointAt(n, port);
        el(
          'circle',
          { cx: x, cy: y, r: 6, class: 'port', 'data-port': port, 'data-owner': n.id },
          $('overlay')
        );
      }
    }
    return;
  }
  if (!hover) return;
  const n = node(route.from);
  if (!n) return;
  const port = effectivePort(route),
    distance = lead(n, port, hover.node);
  const start = pointAt(n, port),
    a = pointAt(n, port, port === 'bottom' ? distance : 16);
  let end = hover.point,
    approach = end;
  if (hover.node) {
    end = pointAt(hover.node, 'top');
    approach = pointAt(hover.node, 'top', distance);
  }
  const p = route.points.length
    ? manual(a, approach, route.points, port, hover.joinAxis)
    : autoRoute(a, approach, n, hover.node, port);
  const d = dPath(simplify([start, ...p, end]));
  el('path', { d, class: 'edge preview' }, $('overlay'));
  for (const [x, y] of [...route.points, end])
    el('circle', { cx: x, cy: y, r: 4, class: 'point' }, $('overlay'));
}
const EXPORT_STYLE = `
.node-shape{fill:#fff;stroke:#16567d;stroke-width:2}
.node-text{font:17px Arial,sans-serif;fill:#17272f}
.node-text.small{font-size:14px}
.edge{fill:none;stroke:#263940;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.edge-label{font:15px Arial,sans-serif;fill:#21343d;stroke:#fff;stroke-width:4;paint-order:stroke}
.address-label{font:600 17px Arial,sans-serif;fill:#405565}`;
function drawSheetSvg(marker = 'arrow') {
  const sheet = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H });
  if (marker === 'arrow') el('style', {}, sheet).textContent = EXPORT_STYLE;
  const defs = el('defs', {}, sheet);
  const arrow = arrowDefinition.cloneNode(true);
  arrow.setAttribute('id', marker);
  defs.append(arrow);
  el('rect', { width: W, height: H, fill: '#fff' }, sheet);
  if (state.grid) plotAddress(sheet);
  const p = paths();
  for (const e of state.edges) drawEdge(sheet, e, p.get(e.id), false, false, marker);
  for (const n of state.nodes) drawNode(sheet, n, false);
  return sheet;
}
function svgContent() {
  return new XMLSerializer().serializeToString(drawSheetSvg());
}
function sheetPreview(sheet, role) {
  const previous = state;
  state = sheet.model;
  useGrid();
  try {
    const paper = drawSheetSvg(`${role}-arrow-${sheet.id}`);
    paper.setAttribute('aria-hidden', 'true');
    if (role === 'paper') paper.setAttribute('class', 'sheet');
    return paper;
  } finally {
    state = previous;
    useGrid();
  }
}
function refreshThumbnail() {
  const current = $('sheet-list').querySelector('.thumbnail.active > svg');
  if (current) current.replaceWith(sheetPreview(activeSheet(), 'thumb'));
}
