// Rectilinear visibility grid. State includes incoming axis so turns have a cost.
function obstacleRoute(start, end, boxes, wires, allowedContact, budget = 16000) {
  const xs = new Set([start[0], end[0], 1, W - 1]);
  const ys = new Set([start[1], end[1], 1, H - 1]);
  for (const { left, right, top, bottom } of boxes) {
    xs.add(left);
    xs.add(right);
    ys.add(top);
    ys.add(bottom);
  }
  for (const { points } of wires)
    for (const [x, y] of points) {
      xs.add(x - 4);
      xs.add(x + 4);
      ys.add(y - 4);
      ys.add(y + 4);
    }
  const axis = (values, max) => [...values].filter((v) => v >= 0 && v <= max).sort((a, b) => a - b);
  const x = axis(xs, W),
    y = axis(ys, H);
  if (x.length * y.length > 32000) return null;
  const clear = (a, b) => {
    spendChecks(boxes.length);
    for (const box of boxes) {
      if (
        a[0] === b[0]
          ? a[0] > box.left &&
            a[0] < box.right &&
            Math.max(a[1], b[1]) > box.top &&
            Math.min(a[1], b[1]) < box.bottom
          : a[1] > box.top &&
            a[1] < box.bottom &&
            Math.max(a[0], b[0]) > box.left &&
            Math.min(a[0], b[0]) < box.right
      )
        return false;
    }
    for (const wire of wires)
      for (let i = 1; i < wire.points.length; i++) {
        spendChecks(1);
        const contact = segmentContact(a, b, wire.points[i - 1], wire.points[i]);
        if (contact.length && !allowedContact(wire, contact)) return false;
      }
    return true;
  };
  const heap = [],
    costs = new Map(),
    parent = new Map(),
    startKey = -1;
  function push(item) {
    let i = heap.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].score <= item.score) break;
      heap[i] = heap[p];
      i = p;
    }
    heap[i] = item;
  }
  function pop() {
    const first = heap[0],
      last = heap.pop();
    if (heap.length) {
      let i = 0;
      while (2 * i + 1 < heap.length) {
        let j = 2 * i + 1;
        if (j + 1 < heap.length && heap[j + 1].score < heap[j].score) j++;
        if (heap[j].score >= last.score) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = last;
    }
    return first;
  }
  push({
    i: x.indexOf(start[0]),
    j: y.indexOf(start[1]),
    dir: -1,
    key: startKey,
    cost: 0,
    score: 0
  });
  while (heap.length && budget-- > 0) {
    const at = pop(),
      a = [x[at.i], y[at.j]];
    if (costs.has(at.key) && costs.get(at.key) !== at.cost) continue;
    if (eq(a, end)) {
      const result = [a];
      for (let k = at.key; k !== startKey;) {
        const previous = parent.get(k);
        result.push([x[previous.i], y[previous.j]]);
        k = previous.key;
      }
      return simplify(result.reverse());
    }
    for (const [di, dj, dir] of [
      [0, 1, 1],
      [1, 0, 0],
      [0, -1, 1],
      [-1, 0, 0]
    ]) {
      const i = at.i + di,
        j = at.j + dj;
      if (i < 0 || j < 0 || i >= x.length || j >= y.length) continue;
      const b = [x[i], y[j]],
        key = (j * x.length + i) * 2 + dir;
      const cost =
        at.cost +
        Math.abs(b[0] - a[0]) +
        Math.abs(b[1] - a[1]) +
        (at.dir >= 0 && dir !== at.dir ? 12 : 0);
      if (cost >= (costs.get(key) ?? Infinity) || !clear(a, b)) continue;
      costs.set(key, cost);
      parent.set(key, at);
      push({
        i,
        j,
        dir,
        key,
        cost,
        score: cost + Math.abs(b[0] - end[0]) + Math.abs(b[1] - end[1])
      });
    }
  }
  return null;
}
