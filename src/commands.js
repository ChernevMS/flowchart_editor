function stopRoute() {
  route = null;
  hover = null;
  mode = 'select';
}
function begin(from, port, existing = null) {
  selection = null;
  mode = 'link';
  route = { from, port, points: [], existing };
  hover = null;
  redraw();
}
function toggleMode() {
  if (mode === 'link') stopRoute();
  else {
    mode = 'link';
    selection = null;
  }
  redraw();
}
function updateStatus() {
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  $('save').disabled = false;
  $('connect').classList.toggle('active', mode === 'link');
  $('connect').setAttribute('aria-pressed', String(mode === 'link'));
  document.body.classList.toggle('linking', mode === 'link');
  document.body.classList.toggle('bending', mode === 'bend');
  const cache = paths(),
    conflicts = routeConflicts(cache);

  const current = selection?.kind === 'edge' && cache.get(selection.id);
  const crossed = state.edges.some((e) => {
    const points = cache.get(e.id);
    return (
      points && state.nodes.some((n) => n.id !== e.from && n.id !== e.to && crossing(points, n, 0))
    );
  });
  for (const key of ['print', 'svg-export'])
    $(key).disabled = !state.nodes.length || cache.incomplete || conflicts.size > 0 || crossed;
  const crowded = state.nodes.some((a, i) =>
    state.nodes
      .slice(i + 1)
      .some(
        (b) =>
          Math.abs(a.x - b.x) < (blockWidth(a) + blockWidth(b)) / 2 &&
          Math.abs(a.y - b.y) < blockHeight()
      )
  );
  const message = storageNotice
    ? [notice, storageNotice].filter(Boolean).join(' ')
    : cache.incomplete
      ? t('routeLimit')
      : notice ||
        (route
          ? t('pathHint')
          : mode === 'link'
            ? t('exitHint')
            : mode === 'bend'
              ? t('segmentHint')
              : drag?.blocked
                ? t('busyCell', { cell: gridAddress(drag.cell) })
                : drag?.cell
                  ? t('cellAt', { cell: gridAddress(drag.cell) })
                  : crowded
                    ? t('overlap')
                    : conflicts.size
                      ? t('crossings')
                      : crossed
                        ? t('blockCrossing')
                        : current
                          ? needsTip(current)
                            ? t('arrowTip')
                            : t('noTip')
                          : t('blockCount', { n: state.nodes.length }) +
                            ' · ' +
                            t('lineCount', { n: state.edges.length }) +
                            ' · A4');
  $('status').textContent = message;
  $('status').classList.toggle(
    'warn',
    !notice && mode === 'select' && (drag?.blocked || crowded || crossed || conflicts.size > 0)
  );
}
function redraw() {
  useGrid();
  syncSheetViews();
  drawBoard();
  renderProperties();
  updateStatus();
}
function choose(kind, id, keyboard = false) {
  selection = id ? { kind, id } : null;
  notice = '';
  redraw();
  if (keyboard) relocateFocus(selection);
}
function selectedBlockIds() {
  if (selection?.kind === 'group') return selection.ids;
  return selection?.kind === 'node' ? [selection.id] : [];
}
function selectBlocks(ids) {
  selection =
    ids.length > 1 ? { kind: 'group', ids } : ids.length ? { kind: 'node', id: ids[0] } : null;
}
function internalEdges(ids) {
  const members = new Set(ids),
    included = new Set();
  return state.edges.filter((e) => {
    const yes = members.has(e.from) && (e.join ? included.has(e.join.id) : members.has(e.to));
    if (yes) included.add(e.id);
    return yes;
  });
}
function copyBlocks() {
  if (mode !== 'select') return false;
  const ids = selectedBlockIds();
  if (!ids.length) return false;
  clipboard = {
    nodes: ids.map((key) => copy(node(key))),
    edges: copy(internalEdges(ids)),
    pitchX: grid.pitchX,
    pitchY: grid.pitchY
  };
  notice = t('copied', { count: ids.length });
  redraw();
  return true;
}
function placementFree(moved, ignored = new Set()) {
  return moved.every((n) =>
    state.nodes.every(
      (other) =>
        ignored.has(other.id) ||
        Math.abs(other.x - n.x) >= (blockWidth(other) + blockWidth(n)) / 2 ||
        Math.abs(other.y - n.y) >= blockHeight()
    )
  );
}
function remapWaypoints(e, transform) {
  const map = (p) => {
    const [x, y] = transform(p);
    return [limit(x, 0, W), limit(y, 0, H)];
  };
  e.points = e.points.map(map);
  if (e.join?.anchor) e.join = { ...e.join, anchor: map(e.join.anchor) };
}
function pasteBlocks() {
  if (mode !== 'select' || !clipboard) return false;
  const { nodes, edges, pitchX, pitchY } = clipboard;
  if (nodes.length + state.nodes.length > 250 || edges.length + state.edges.length > 500) {
    showMacNotice(t('objectLimit'));
    return true;
  }
  const anchor = nodes[0],
    kx = state.snap ? grid.pitchX / pitchX : 1,
    ky = state.snap ? grid.pitchY / pitchY : 1;
  const translate = ([x, y], p) => [p[0] + (x - anchor.x) * kx, p[1] + (y - anchor.y) * ky];
  const wanted = [
    anchor.x + (state.snap ? grid.pitchX : 28),
    anchor.y + (state.snap ? grid.pitchY : 28)
  ];
  const candidates = [
    ...(state.snap ? [] : [wanted]),
    ...[...CELLS].sort((a, b) => distanceTo(wanted, a) - distanceTo(wanted, b))
  ];
  for (const p of candidates) {
    const placed = nodes.map((n) => {
      const q = translate([n.x, n.y], p);
      return { ...n, x: Math.round(q[0]), y: Math.round(q[1]) };
    });
    if (
      placed.some(
        (n) =>
          blockX(n.x) !== n.x ||
          n.y < 47 ||
          n.y > H - 34 ||
          (state.snap && !gridAddress([n.x, n.y]))
      ) ||
      !placementFree(placed)
    )
      continue;
    const nodeIds = new Map(placed.map((n) => [n.id, id()])),
      edgeIds = new Map(edges.map((e) => [e.id, id()]));
    for (const n of placed) n.id = nodeIds.get(n.id);
    const copied = edges.map((source) => {
      const e = copy(source);
      e.id = edgeIds.get(source.id);
      e.from = nodeIds.get(e.from);
      if (e.join) e.join.id = edgeIds.get(e.join.id);
      else e.to = nodeIds.get(e.to);
      remapWaypoints(e, (q) => translate(q, p));
      return e;
    });
    change(() => {
      state.nodes.push(...placed);
      state.edges.push(...copied);
      selectBlocks(placed.map((n) => n.id));
    });
    return true;
  }
  notice = t('pasteSpace');
  updateStatus();
  return true;
}
function selectionCommand(action) {
  if (document.activeElement?.matches('textarea,input,select') || mode !== 'select') return false;
  if (action === 'copy') return copyBlocks();
  if (action === 'paste') return pasteBlocks();
  if (action === 'selectAll' && state.nodes.length) {
    selectBlocks(state.nodes.map((n) => n.id));
    notice = '';
    redraw();
    return true;
  }
  return false;
}
function gridAddress([x, y]) {
  const c = COLS.indexOf(x),
    r = ROWS.indexOf(y);
  return c >= 0 && r >= 0 ? `${ROW_LABELS[r]}${c + 1}` : '';
}
function distanceTo(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}
function nearestCell(point, cells = CELLS) {
  return cells.reduce(
    (best, c) => (!best || distanceTo(point, c) < distanceTo(point, best) ? c : best),
    null
  );
}
function cellFree([x, y], ignored) {
  return state.nodes.every(
    (n) =>
      n.id === ignored ||
      Math.abs(n.x - x) >= (blockWidth(n) + BW * grid.factor) / 2 ||
      Math.abs(n.y - y) >= blockHeight()
  );
}
function distributeBlocks(cells, preferred) {
  const available = new Set(cells);
  const moves = new Map();
  for (const n of state.nodes) {
    const target = preferred.get(n.id);
    const exact = cells.find((c) => eq(c, target));
    if (exact && available.delete(exact)) moves.set(n.id, exact);
  }
  for (const n of state.nodes) {
    if (moves.has(n.id)) continue;
    const slot = nearestCell(preferred.get(n.id), [...available]);
    moves.set(n.id, slot);
    available.delete(slot);
  }
  return moves;
}
function applyPositions(moves) {
  for (const n of state.nodes) [n.x, n.y] = moves.get(n.id);
}
function alignBlocks() {
  if (state.nodes.length > CELLS.length) {
    notice = t('alignLimit', { cells: CELLS.length });
    updateStatus();
    return;
  }
  const moves = distributeBlocks(CELLS, new Map(state.nodes.map((n) => [n.id, [n.x, n.y]])));
  const changed = !state.nodes.every((n) => eq([n.x, n.y], moves.get(n.id)));
  if (
    changed &&
    !change(() => applyPositions(moves), { movedBlocks: state.nodes.map((n) => n.id) })
  )
    return;
  notice = t('aligned');
  updateStatus();
}
function gridShift(axis, newCount, coordinate) {
  if (axis.length <= newCount || !state.nodes.length) return 0;
  const occupied = state.nodes.map((n) =>
    axis.indexOf(
      axis.reduce((best, value) =>
        Math.abs(coordinate(n) - value) < Math.abs(coordinate(n) - best) ? value : best
      )
    )
  );
  return Math.min(Math.min(...occupied), Math.max(0, Math.max(...occupied) - newCount + 1));
}
function resizeGrid(columns, rows) {
  if (
    !Number.isInteger(columns) ||
    columns < 1 ||
    columns > MAX_COLS ||
    !Number.isInteger(rows) ||
    rows < 1 ||
    rows > MAX_ROWS
  )
    return;
  if (columns === state.columns && rows === state.rows) return;
  if (columns * rows < state.nodes.length) {
    notice = t('gridCapacity', { cells: columns * rows, nodes: state.nodes.length });
    updateStatus();
    return;
  }
  const next = makeGrid({ columns, rows });
  const oldX = COLS[gridShift(COLS, columns, (n) => n.x)],
    oldY = ROWS[gridShift(ROWS, rows, (n) => n.y)];
  const point = ([x, y]) => [
    next.x[0] + ((x - oldX) * next.pitchX) / grid.pitchX,
    next.y[0] + ((y - oldY) * next.pitchY) / grid.pitchY
  ];
  const positions = distributeBlocks(
    next.cells,
    new Map(state.nodes.map((n) => [n.id, point([n.x, n.y])]))
  );
  const routePointOnSheet = (p) => {
    const [x, y] = point(p);
    return [limit(x, 0, W), limit(y, 0, H)];
  };
  change(
    () => {
      applyPositions(positions);
      for (const e of state.edges) {
        e.points = e.points.map(routePointOnSheet);
        if (e.join?.anchor) e.join.anchor = routePointOnSheet(e.join.anchor);
      }
      state.columns = columns;
      state.rows = rows;
    },
    { movedBlocks: state.nodes.map((n) => n.id) }
  );
}
function add(type) {
  if (state.nodes.length >= 250) {
    showMacNotice(t('objectLimit'));
    return;
  }
  const before = selection?.kind === 'node' && node(selection.id);
  const preferred = before ? [before.x, before.y + grid.pitchY] : CELLS[0];
  const positions = state.snap ? [nearestCell(preferred), ...CELLS] : [preferred, ...CELLS];
  const free = positions.find((p) => p[1] <= H - 34 && cellFree(p));
  if (!free && state.snap) {
    notice = t('noCell');
    updateStatus();
    return;
  }
  const [x, y] = free || preferred;
  const n = { id: id(), type, text: TYPES[type].text, x: blockX(x), y: limit(y, 47, H - 34) };
  change(() => {
    state.nodes.push(n);
    stopRoute();
    selection = { kind: 'node', id: n.id };
  });
  const view = $('viewport').getBoundingClientRect(),
    board = $('board').getBoundingClientRect();
  const py = board.top + n.y * scale;
  if (py < view.top + 30 || py > view.bottom - 30)
    $('viewport').scrollTop += py - (view.top + view.height / 2);
}
function remove() {
  if (!selection || mode !== 'select') return;
  change(() => {
    const gone = new Set();
    const removed = new Set(selectedBlockIds());
    state.nodes = state.nodes.filter((n) => !removed.has(n.id));
    state.edges = state.edges.filter((e) => {
      const discard =
        selection.kind === 'edge'
          ? e.id === selection.id
          : removed.has(e.from) || removed.has(e.to);
      if (discard || gone.has(e.join?.id)) {
        gone.add(e.id);
        return false;
      }
      return true;
    });
    selection = null;
  });
}
function sheetPoint(event) {
  const rect = $('board').getBoundingClientRect();
  return [
    ((event.clientX - rect.left) / rect.width) * W,
    ((event.clientY - rect.top) / rect.height) * H
  ];
}
function routePoint([x, y]) {
  const round = (value) => (state.snap ? Math.round(value / 10) * 10 : Math.round(value));
  return [limit(round(x), 40, W - 20), limit(round(y), 42, H - 20)];
}
function hit(event, p) {
  const target = event.target,
    n = target.closest('[data-node]');
  if (n) return { node: node(n.dataset.node), point: p };
  const path = target.closest('[data-edge]');
  if (path) {
    const edgeId = path.dataset.edge;
    const geometry = paths().get(edgeId);
    if (
      geometry?.length > 1 &&
      (!route?.existing || state.edges.indexOf(edge(edgeId)) < state.edges.indexOf(route.existing))
    ) {
      const location = nearestOn(geometry, p);
      const [a, b] = geometry.slice(location.segment, location.segment + 2);
      return {
        join: { id: edgeId, ...location },
        point: location.point,
        joinAxis: a[0] === b[0] ? 'horizontal' : 'vertical'
      };
    }
  }
  return { point: routePoint(p) };
}
function finish(target) {
  const old = route.existing;
  if (!old && state.edges.length >= 500) {
    showMacNotice(t('objectLimit'));
    return;
  }
  const joined = target.join;
  const n = node(route.from);
  if (!target.node && !joined) return;
  const label =
    old?.label ??
    (n.type === 'condition'
      ? state.edges.some((e) => e.from === n.id && e.label === t('yes'))
        ? t('no')
        : t('yes')
      : '');
  const join = joined
    ? { id: joined.id, segment: joined.segment, t: joined.t, anchor: joined.point }
    : null;
  const data = {
    id: old?.id || id(),
    from: route.from,
    port: route.port,
    to: target.node?.id ?? null,
    points: route.points.slice(),
    label,
    join,
    segmentRoute: false
  };
  change(
    () => {
      if (old) state.edges[state.edges.indexOf(old)] = data;
      else state.edges.push(data);
    },
    {
      checkRoutes: !data.points.length,
      done: () => {
        stopRoute();
        selection = { kind: 'edge', id: data.id };
      }
    }
  );
  if (route && old) route.existing = edge(old.id);
}
