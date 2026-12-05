function focusNodeText() {
  $('node-value')?.focus();
  $('node-value')?.select();
}
function eventId(event, kind) {
  return event.target.closest(`[data-${kind}]`)?.dataset[kind];
}
function captureDrag(event) {
  event.preventDefault();
  document.getSelection()?.removeAllRanges();
  document.body.classList.add('dragging');
  $('board').setPointerCapture(event.pointerId);
}
function startLineDrag(event, cache, active, points, index, p, bendAt = null) {
  const [a, b] = points.slice(index, index + 2);
  drag = {
    line: active,
    points,
    index,
    axis: a[0] === b[0] ? 0 : 1,
    mouse: p,
    changed: false,
    pointer: event.pointerId,
    cache,
    bendAt
  };
  captureDrag(event);
}
function startMarquee(event, p, append) {
  const previous = append ? selectedBlockIds().slice() : [];
  selectBlocks(previous);
  drag = { marquee: true, previous, mouse: p, pointer: event.pointerId };
  notice = '';
  captureDrag(event);
  redraw();
}
function updateMarquee(p) {
  const [a, b] = drag.mouse,
    x = Math.min(a, p[0]),
    y = Math.min(b, p[1]);
  const width = Math.abs(p[0] - a),
    height = Math.abs(p[1] - b);
  if (Math.max(width, height) < 5 && !drag.box) return;
  drag.box = [x, y, width, height];
  const found = state.nodes.filter(
    (n) => n.x >= x && n.x <= x + width && n.y >= y && n.y <= y + height
  );
  selectBlocks([...new Set([...drag.previous, ...found.map((n) => n.id)])]);
  drawBoard();
  updateStatus();
}
function startGroupDrag(event, p, n) {
  const members = new Set(selectedBlockIds()),
    nodes = state.nodes.filter((b) => members.has(b.id));
  drag = {
    group: true,
    members,
    nodes: nodes.map((b) => [b, b.x, b.y]),
    edges: internalEdges([...members]).map((e) => [e, copy(e)]),
    anchor: [n.x, n.y],
    mouse: p,
    changed: false,
    pointer: event.pointerId,
    beforeIssues: positionIssues()
  };
  captureDrag(event);
}
function moveGroup(dx, dy) {
  const [ax, ay] = drag.anchor;
  const allGrid = state.snap && drag.nodes.every(([, x, y]) => gridAddress([x, y]));
  if (allGrid) {
    const [x, y] = nearestCell([ax + dx, ay + dy]);
    dx = x - ax;
    dy = y - ay;
  } else {
    dx = limit(
      Math.round(dx),
      ...drag.nodes.reduce(
        ([a, b], [, x]) => [Math.max(a, blockX(0) - x), Math.min(b, blockX(W) - x)],
        [-W, W]
      )
    );
    dy = limit(
      Math.round(dy),
      ...drag.nodes.reduce(
        ([a, b], [, , y]) => [Math.max(a, 47 - y), Math.min(b, H - 34 - y)],
        [-H, H]
      )
    );
  }
  const moved = drag.nodes.map(([n, x, y]) => ({ ...n, x: x + dx, y: y + dy }));
  if (
    allGrid &&
    (moved.some((n) => !gridAddress([n.x, n.y])) || !placementFree(moved, drag.members))
  ) {
    notice = t('groupBlocked');
    updateStatus();
    return;
  }
  if (!drag.changed) {
    if (!dx && !dy) return;
    drag.beforeMove = copy(state);
    drag.changed = true;
  }
  drag.nodes.forEach(([n], i) => {
    n.x = moved[i].x;
    n.y = moved[i].y;
  });
  for (const [e, original] of drag.edges) {
    e.points = original.points;
    e.join = original.join;
    remapWaypoints(e, ([x, y]) => [x + dx, y + dy]);
  }
  notice = '';
  drawBoard();
  updateStatus();
}
function lineDragPath(drag, offset) {
  const { points, index, axis, bendAt } = drag;
  const base = points[index][axis],
    limitAxis = axis === 0 ? W : H;
  const distance = limit(base + offset, 12, limitAxis - 12) - base;
  return bendAt === null
    ? shiftSegment(points, index, axis, distance)
    : addBend(points, index, axis, bendAt, distance);
}
function applyLineDrag(points) {
  const interior = points.slice(1, -1);
  if (interior.length > MAX_ROUTE_POINTS) {
    notice = t('bendLimit');
    return;
  }
  if (!drag.changed) {
    remember();
    drag.changed = true;
    for (const follower of state.edges) {
      if (follower.join?.id === drag.line.id && !follower.join.anchor) {
        const anchor = drag.cache.get(follower.id)?.at(-1);
        if (anchor) follower.join.anchor = anchor;
      }
    }
  }
  drag.line.points = interior;
  drag.line.segmentRoute = interior.length > 0;
  notice = '';
}
function defaultBendPath(drag) {
  const options = [20, -20].map((offset) => lineDragPath(drag, offset));
  const score = (points) =>
    state.nodes.filter(
      (n) => n.id !== drag.line.from && n.id !== drag.line.to && crossing(points, n, 0)
    ).length;
  return score(options[1]) < score(options[0]) ? options[1] : options[0];
}
$('board').addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  const n = eventId(event, 'node'),
    e = eventId(event, 'edge'),
    p = sheetPoint(event);
  if (mode === 'link') {
    event.preventDefault();
    if (!route) {
      const port = event.target.closest('[data-port]');
      if (port) begin(port.dataset.owner, port.dataset.port);
      else if (n) begin(n, 'bottom');
      return;
    }
    const destination = hit(event, p);
    if (destination.node || destination.join) finish(destination);
    else if (
      route.points.length < MAX_ROUTE_POINTS &&
      (!route.points.length || !eq(route.points.at(-1), destination.point))
    ) {
      route.points.push(destination.point);
      hover = destination;
      drawOverlay();
      renderProperties();
      updateStatus();
    }
    return;
  }
  const handle = event.target.closest('[data-segment]');
  if (mode === 'bend' && selection?.kind === 'edge') {
    const cache = paths(),
      active = edge(selection.id),
      points = cache.get(active.id);
    const hit = points && nearestOn(points, p);
    if (!hit || hit.dist > 12) return;
    const [a, b] = points.slice(hit.segment, hit.segment + 2);
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 16) {
      notice = t('longerSegment');
      updateStatus();
      return;
    }
    const along = a[0] === b[0] ? 1 : 0;
    notice = '';
    startLineDrag(event, cache, active, points, hit.segment, p, hit.point[along]);
    return;
  }
  if (handle && selection?.kind === 'edge') {
    const cache = paths(),
      active = edge(selection.id),
      points = cache.get(active.id);
    startLineDrag(event, cache, active, points, Number(handle.dataset.segment), p);
    return;
  }
  if (!n) {
    if (e) choose('edge', e);
    else startMarquee(event, p, event.shiftKey);
    return;
  }
  const active = node(n);
  event.preventDefault();
  if (event.shiftKey) {
    const ids = selectedBlockIds();
    selectBlocks(ids.includes(n) ? ids.filter((key) => key !== n) : [...ids, n]);
    notice = '';
    redraw();
    return;
  }
  if (selection?.kind === 'group' && selectedBlockIds().includes(n)) {
    startGroupDrag(event, p, active);
    return;
  }
  choose('node', n);
  drag = {
    node: active,
    mouse: p,
    x: active.x,
    y: active.y,
    changed: false,
    pointer: event.pointerId,
    beforeIssues: positionIssues()
  };
  captureDrag(event);
});
$('board').addEventListener('pointermove', (event) => {
  const p = sheetPoint(event);
  if (route) {
    hover = hit(event, p);
    drawOverlay();
    return;
  }
  if (!drag || drag.pointer !== event.pointerId) return;
  if (drag.marquee) {
    updateMarquee(p);
    return;
  }
  const dx = p[0] - drag.mouse[0],
    dy = p[1] - drag.mouse[1];
  if (!drag.changed && Math.hypot(dx, dy) < 5) return;
  if (drag.group) {
    moveGroup(dx, dy);
    return;
  }
  if (drag.line) {
    const delta = drag.axis === 0 ? dx : dy;
    const step = state.snap && !event.altKey ? 10 : 1;
    const offset = Math.round(delta / step) * step;
    if (!drag.changed && !offset) return;
    applyLineDrag(lineDragPath(drag, offset));
    drawBoard();
    updateStatus();
    return;
  }
  const destination = [drag.x + dx, drag.y + dy];
  drag.cell = state.snap ? nearestCell(destination) : null;
  drag.blocked = Boolean(drag.cell && !cellFree(drag.cell, drag.node.id));
  const [x, y] = drag.cell ?? [
    blockX(Math.round(destination[0])),
    limit(Math.round(destination[1]), 47, H - 34)
  ];
  if (!drag.blocked && !eq([drag.node.x, drag.node.y], [x, y])) {
    if (!drag.changed) {
      drag.beforeMove = copy(state);
      drag.changed = true;
    }
    drag.node.x = x;
    drag.node.y = y;
    notice = '';
  }
  drawBoard();
  updateStatus();
});
function stopDrag(event) {
  if (!drag || drag.pointer !== event.pointerId) return;
  const blocked = drag.blocked ? gridAddress(drag.cell) : null;
  const bending = drag.bendAt !== null && drag.bendAt !== undefined;
  if (bending && !drag.changed && event.type === 'pointerup' && !notice)
    applyLineDrag(defaultBendPath(drag));
  const changed = drag.changed,
    marquee = drag.marquee;
  let save = changed,
    routeMessage = '';
  if (changed && drag.beforeMove) {
    const moved = drag.group ? drag.members : new Set([drag.node.id]);
    const problem =
      event.type === 'pointercancel' ? null : repairMovedRoutes(moved, drag.beforeIssues);
    if (!problem || problem.issues.length) {
      setModel(drag.beforeMove);
      save = false;
      if (problem) routeMessage = t('moveFailed');
    } else {
      remember(drag.beforeMove);
      if (problem.rerouted) routeMessage = t('rerouted');
    }
  }
  if (bending) stopRoute();
  drag = null;
  document.body.classList.remove('dragging');
  if (save) saveLocal();
  if (changed || bending || marquee) renderProperties();
  if (routeMessage) notice = routeMessage;
  else if (blocked) notice = t('cellLastFree', { cell: blocked });
  drawBoard();
  updateStatus();
}
$('board').addEventListener('pointerup', stopDrag);
$('board').addEventListener('pointercancel', stopDrag);
$('board').addEventListener('lostpointercapture', stopDrag);
$('board').addEventListener('dblclick', (event) => {
  if (
    mode === 'select' &&
    (eventId(event, 'node') || (event.target === $('board') && selection?.kind === 'node'))
  )
    focusNodeText();
});
$('board').addEventListener('keydown', (event) => {
  if (!['Enter', ' '].includes(event.key)) return;
  const n = eventId(event, 'node'),
    e = eventId(event, 'edge');
  if (!n && !e) return;
  event.preventDefault();
  if (mode === 'link' && n) {
    if (route) finish({ node: node(n) });
    else begin(n, 'bottom');
  } else if (!route) choose(n ? 'node' : 'edge', n || e, true);
});
