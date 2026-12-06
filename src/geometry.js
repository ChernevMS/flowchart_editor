function limit(v, a, b) {
  return Math.min(b, Math.max(a, v));
}
function makeGrid({ columns, rows }, oldLayout = false) {
  const wide = columns >= 4 && !oldLayout;
  const pitchX = columns > 1 ? Math.floor(Math.min(210, (wide ? 510 : 540) / (columns - 1))) : 210;
  const pitchY = rows > 1 ? Math.floor(Math.min(84, 924 / (rows - 1))) : 84;
  const x = Array.from(
    { length: columns },
    (_, i) => W / 2 + (wide ? 12 : 0) + (i - (columns - 1) / 2) * pitchX
  );
  const y = Array.from({ length: rows }, (_, i) => 90 + i * pitchY);
  const factor = Math.min(1, (pitchX - 24) / BW, (pitchY - 12) / BH);
  const ordered = [...x].sort((a, b) => Math.abs(a - W / 2) - Math.abs(b - W / 2));
  return {
    x,
    y,
    pitchX,
    pitchY,
    factor,
    cells: ordered.flatMap((col) => y.map((row) => [col, row])),
    left: Math.max(53, x[0] - (BW * factor) / 2 - 35),
    right: Math.min(W - 45, x.at(-1) + (BW * factor) / 2 + 35),
    bottom: y.at(-1) + Math.min(40, pitchY / 2)
  };
}
function useGrid() {
  grid = makeGrid(state);
  COLS = grid.x;
  ROWS = grid.y;
  CELLS = grid.cells;
}
function blockX(x, layout = grid) {
  return limit(x, LETTER_GUTTER + (BW * layout.factor) / 2, W - 25 - (BW * layout.factor) / 2);
}
function blockWidth(n) {
  return (n.type === 'connector' ? BH : BW) * grid.factor;
}
function blockHeight() {
  return BH * grid.factor;
}
function pointAt(n, port, dist = 0) {
  const [dx, dy] = SIDE[port];
  return [n.x + dx * (blockWidth(n) / 2 + dist), n.y + dy * (blockHeight() / 2 + dist)];
}
function eq(a, b) {
  return Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
}
function simplify(points) {
  const out = [];
  for (const b of points) {
    const a = out.at(-1),
      p = out.at(-2);
    if (a && eq(a, b)) continue;
    if (
      p &&
      ((p[0] === a[0] && a[0] === b[0] && (a[1] - p[1]) * (b[1] - a[1]) >= 0) ||
        (p[1] === a[1] && a[1] === b[1] && (a[0] - p[0]) * (b[0] - a[0]) >= 0))
    )
      out.pop();
    out.push(b);
  }
  return out;
}
function joints(a, b, verticalFirst = false) {
  return [verticalFirst ? [a[0], b[1]] : [b[0], a[1]], b];
}
function crossing(points, n, pad = 1) {
  const hw = blockWidth(n) / 2 + pad,
    hh = blockHeight() / 2 + pad;
  return points.slice(1).some(([x, y], i) => {
    const [a, b] = points[i];
    if (Math.abs(a - x) < 0.01)
      return Math.abs(x - n.x) < hw && Math.max(y, b) > n.y - hh && Math.min(y, b) < n.y + hh;
    return Math.abs(y - n.y) < hh && Math.max(x, a) > n.x - hw && Math.min(x, a) < n.x + hw;
  });
}
function segmentContact(a, b, c, d) {
  const ordered = (x, y) => [Math.min(x, y), Math.max(x, y)];
  const inside = (x, low, high) => x >= low - 0.01 && x <= high + 0.01;
  const av = Math.abs(a[0] - b[0]) < 0.01,
    cv = Math.abs(c[0] - d[0]) < 0.01;
  if (av === cv) {
    const fixed = av ? 0 : 1,
      along = 1 - fixed;
    if (Math.abs(a[fixed] - c[fixed]) >= 0.01) return [];
    const [ab0, ab1] = ordered(a[along], b[along]);
    const [cd0, cd1] = ordered(c[along], d[along]);
    const low = Math.max(ab0, cd0),
      high = Math.min(ab1, cd1);
    if (high < low - 0.01) return [];
    const point = (v) => (av ? [a[0], v] : [v, a[1]]);
    return high - low > 0.01 ? [point(low), point(high)] : [point(low)];
  }
  const vertical = av ? [a, b] : [c, d],
    horizontal = av ? [c, d] : [a, b];
  const x = vertical[0][0],
    y = horizontal[0][1];
  return inside(x, ...ordered(horizontal[0][0], horizontal[1][0])) &&
    inside(y, ...ordered(vertical[0][1], vertical[1][1]))
    ? [[x, y]]
    : [];
}
function segmentPath(start, end, points, port, joinAxis) {
  const vertices = points.map((p) => p.slice());
  const first = vertices[0],
    last = vertices.at(-1);
  if (port === 'bottom') {
    first[0] = start[0];
    first[1] = Math.max(start[1] + 1, first[1]);
  } else {
    first[1] = start[1];
    first[0] =
      port === 'left' ? Math.min(start[0] - 1, first[0]) : Math.max(start[0] + 1, first[0]);
  }
  if (joinAxis === 'horizontal') last[1] = end[1];
  else {
    last[0] = end[0];
    if (!joinAxis) last[1] = Math.min(end[1] - 1, last[1]);
  }
  return manual(start, end, vertices, port, joinAxis);
}
function shiftSegment(points, index, axis, offset) {
  const a = points[index],
    b = points[index + 1],
    along = 1 - axis;
  const length = b[along] - a[along];
  const padding = Math.sign(length) * Math.min(14, Math.abs(length) / 4);
  const first = index === 0,
    last = index === points.length - 2;
  const start = a.slice(),
    end = b.slice();
  if (first) start[along] += padding;
  if (last) end[along] -= padding;
  const movedStart = start.slice(),
    movedEnd = end.slice();
  movedStart[axis] += offset;
  movedEnd[axis] += offset;
  return simplify([
    ...points.slice(0, index),
    ...(first ? [a, start] : []),
    movedStart,
    movedEnd,
    ...(last ? [end, b] : []),
    ...points.slice(index + 2)
  ]);
}
function addBend(points, index, axis, alongValue, offset) {
  const a = points[index],
    b = points[index + 1],
    along = 1 - axis;
  const length = Math.abs(b[along] - a[along]);
  const inset = Math.min(12, length / 4),
    span = Math.min(36, length - 2 * inset);
  const low = Math.min(a[along], b[along]) + inset,
    high = Math.max(a[along], b[along]) - inset;
  const center = limit(alongValue, low + span / 2, high - span / 2);
  const direction = Math.sign(b[along] - a[along]);
  const first = a.slice(),
    last = b.slice();
  first[along] = center - (direction * span) / 2;
  last[along] = center + (direction * span) / 2;
  const next = first.slice(),
    prev = last.slice();
  next[axis] += offset;
  prev[axis] += offset;
  return simplify([
    ...points.slice(0, index + 1),
    first,
    next,
    prev,
    last,
    ...points.slice(index + 1)
  ]);
}
function dPath(p) {
  return p.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
}
function needsTip(p) {
  return p.some((a, i) => i > 0 && (a[0] < p[i - 1][0] - 0.01 || a[1] < p[i - 1][1] - 0.01));
}
function nearestOn(p, xy) {
  let best = null;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b] = [p[i], p[i + 1]],
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    const t = limit(((xy[0] - a[0]) * dx + (xy[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const point = [a[0] + dx * t, a[1] + dy * t],
      dist = Math.hypot(point[0] - xy[0], point[1] - xy[1]);
    if (!best || dist < best.dist) best = { point, dist, segment: i, t };
  }
  return best;
}
