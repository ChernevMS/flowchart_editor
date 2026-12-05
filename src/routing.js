function autoRoute(a, b, from, to, port, context = null) {
  const mid = (a[1] + b[1]) / 2;
  const outside = (n) => (n ? [n.x - blockWidth(n) / 2 - 12, n.x + blockWidth(n) / 2 + 12] : []);
  const sidePositions = [
    ...new Set([
      74,
      W - 65,
      a[0] - 104,
      a[0] + 104,
      b[0] - 105,
      b[0] + 105,
      ...outside(from),
      ...outside(to),
      48,
      W - 36
    ])
  ].filter((x) => x >= 48 && x <= W - 36);
  const candidates = [
    [a, [b[0], a[1]], b],
    [a, [a[0], b[1]], b],
    [a, [a[0], mid], [b[0], mid], b],
    ...sidePositions.map((x) => [a, [x, a[1]], [x, b[1]], b])
  ];
  const score = (p) => {
    spendChecks(state.nodes.length * p.length);
    const cells = state.nodes.filter((n) => crossing(p, n, 7)).length;
    const full = context ? simplify([context.start, ...p, context.end]) : null;
    const conflicts = context
      ? context.peers.filter(([other, q]) => linesConflict(context.edge, full, other, q)).length
      : 0;
    let distance = 0;
    for (let i = 1; i < p.length; i++)
      distance += Math.abs(p[i][0] - p[i - 1][0]) + Math.abs(p[i][1] - p[i - 1][1]);
    const backwards =
      p.length > 1 && ((port === 'left' && p[1][0] > a[0]) || (port === 'right' && p[1][0] < a[0]));
    const loopOnRight =
      port === 'bottom' && b[1] < a[1] && p.some(([x]) => x > Math.max(a[0], b[0]));
    return (
      (cells + conflicts) * 10000 +
      (backwards ? 150 : 0) +
      (loopOnRight ? 30 : 0) +
      distance +
      p.length * 12
    );
  };
  if (from && from.id === to?.id)
    candidates.unshift([
      a,
      [Math.max(1, from.x - 108), a[1]],
      [Math.max(1, from.x - 108), b[1]],
      b
    ]);
  const best = candidates
    .map((raw) => {
      const route = simplify(raw);
      return { route, cost: score(route) };
    })
    .reduce((best, next) => (next.cost < best.cost ? next : best));
  if (best.cost < 10000) return best.route;
  const boxes = state.nodes.map((n) => ({
    left: n.x - blockWidth(n) / 2 - 7,
    right: n.x + blockWidth(n) / 2 + 7,
    top: n.y - blockHeight() / 2 - 7,
    bottom: n.y + blockHeight() / 2 + 7
  }));
  const wires = (context?.peers ?? []).map(([edge, points]) => ({ edge, points }));
  const allow = (wire, contact) =>
    contact.length === 1 &&
    ((context.edge.join?.id === wire.edge.id && eq(contact[0], b)) ||
      (context.edge.from === wire.edge.from && eq(contact[0], a)) ||
      (context.edge.to && context.edge.to === wire.edge.to && eq(contact[0], b)));
  const alternative = obstacleRoute(a, b, boxes, wires, allow);
  return alternative && score(alternative) < best.cost ? alternative : best.route;
}
function lead(from, port, to) {
  if (!to) return 16;
  const gap = pointAt(to, 'top')[1] - pointAt(from, port)[1];
  return gap >= 0 ? Math.min(16, gap / 2) : 16;
}
const pathCache = new WeakMap(),
  checkedPaths = new WeakMap();
const routingLimit = Symbol('routing work limit');
let remainingChecks = Infinity;
function spendChecks(count) {
  remainingChecks -= count;
  if (remainingChecks < 0) throw routingLimit;
}
function paths() {
  // Geometry is edited in place by pointer drags, undo and trial reroutes.
  const key = JSON.stringify([
    state.columns,
    state.rows,
    state.side,
    state.nodes.map((n) => [n.id, n.type, n.x, n.y]),
    state.edges
  ]);
  const previous = pathCache.get(state);
  if (previous?.key === key) return previous.paths;
  const baseline = new Map(),
    result = new Map();
  remainingChecks = 350000;
  try {
    buildPaths(null, baseline);
    buildPaths(baseline, result);
  } catch (error) {
    if (error !== routingLimit) throw error;
    result.incomplete = true;
    for (const [id, route] of baseline) if (!result.has(id)) result.set(id, route);
  } finally {
    remainingChecks = Infinity;
  }
  pathCache.set(state, { key, paths: result });
  return result;
}
function arrivalY(e, [x, y], startY, baseline) {
  let clear = startY;
  for (const other of state.edges) {
    if (other.id === e.id || other.to === e.to || other.join?.id === e.id) continue;
    const points = baseline.get(other.id) ?? [];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const high = Math.max(a[1], b[1]),
        low = Math.min(a[1], b[1]);
      if (x >= Math.min(a[0], b[0]) && x <= Math.max(a[0], b[0]) && high >= startY && low < y)
        clear = Math.max(clear, high + 5);
    }
  }
  return clear <= y - 5 ? clear : startY;
}
function routeOrder() {
  const edges = new Map(state.edges.map((e) => [e.id, e])),
    ordered = [],
    visited = new Set();
  const length = (e) => {
    const from = node(e.from),
      host = e.join && edges.get(e.join.id);
    const to = node(e.to) ?? (host && (node(host.to) ?? node(host.from)));
    return from && to ? Math.abs(from.x - to.x) + Math.abs(from.y - to.y) : W + H;
  };
  const ranked = [...state.edges].sort(
    (a, b) => Number(!a.points.length) - Number(!b.points.length) || length(a) - length(b)
  );
  function visit(e) {
    if (!e || visited.has(e.id)) return;
    visited.add(e.id);
    if (e.join) visit(edges.get(e.join.id));
    ordered.push(e);
  }
  for (const e of ranked) visit(e);
  return ordered;
}
function buildPaths(baseline = null, cache = new Map()) {
  for (const e of routeOrder()) {
    const from = node(e.from);
    if (!from) continue;
    const port = effectivePort(e);
    const start = pointAt(from, port);
    const to = e.to && node(e.to);
    const distance = lead(from, port, to);
    const a = pointAt(from, port, port === 'bottom' ? distance : 16).map((v, i) =>
      limit(v, 0, i ? H : W)
    );
    const target = e.join ? cache.get(e.join.id) : null;
    let b, end, joinAxis;
    if (to) {
      end = pointAt(to, 'top');
      b = pointAt(to, 'top', distance);
      if (baseline && !e.points.length && baseline.get(e.id)?.length > 2)
        b[1] = arrivalY(e, end, b[1], baseline);
    } else if (target?.length > 1) {
      const match = e.join.anchor ? nearestOn(target, e.join.anchor) : e.join;
      const i = limit(match.segment, 0, target.length - 2);
      const left = target[i],
        right = target[i + 1];
      end = match.point ?? [
        left[0] + (right[0] - left[0]) * match.t,
        left[1] + (right[1] - left[1]) * match.t
      ];
      b = end;
      joinAxis = left[0] === right[0] ? 'horizontal' : 'vertical';
    } else continue;
    if (e.segmentRoute && e.points.length) {
      cache.set(e.id, segmentPath(start, end, e.points, port, joinAxis));
    } else {
      const peers = baseline
        ? state.edges.flatMap((other) => {
            if (other.id === e.id || other.join?.id === e.id) return [];
            const p = cache.get(other.id) ?? (other.points.length ? baseline.get(other.id) : null);
            return p ? [[other, p]] : [];
          })
        : [];
      const p = e.points.length
        ? manual(a, b, e.points, port, joinAxis)
        : autoRoute(a, b, from, to, port, baseline ? { edge: e, start, end, peers } : null);
      cache.set(e.id, simplify([start, ...p, end]));
    }
  }
  return cache;
}
function effectivePort(e) {
  return state.side && node(e.from)?.type === 'condition' ? e.port : 'bottom';
}
function manual(start, end, points, port, joinAxis) {
  const p = [start];
  const via = points.map((pair) => pair.slice());
  const last = via.at(-1);
  if (joinAxis && last) {
    const k = joinAxis === 'horizontal' ? 1 : 0;
    if (Math.abs(last[k] - end[k]) < 7) last[k] = end[k];
  }
  for (const [i, next] of [...via, end].entries()) {
    const a = p.at(-1),
      prior = p.at(-2);
    let vertical;
    if (i === via.length && joinAxis) vertical = joinAxis === 'horizontal';
    else if (i === 0)
      vertical =
        port === 'bottom' ? next[1] >= a[1] : port === 'left' ? next[0] > a[0] : next[0] < a[0];
    else vertical = prior ? prior[0] !== a[0] : false;
    p.push(...joints(a, next, vertical));
    const simple = simplify(p);
    p.splice(0, p.length, ...simple);
  }
  return p;
}
function linesConflict(e, p, f, q) {
  spendChecks((p.length - 1) * (q.length - 1));
  const sameExit = e.from === f.from && effectivePort(e) === effectivePort(f);
  const sameEntry = e.to && e.to === f.to;
  const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) <= 21;
  for (let i = 1; i < p.length; i++)
    for (let j = 1; j < q.length; j++) {
      const contact = segmentContact(p[i - 1], p[i], q[j - 1], q[j]);
      if (!contact.length) continue;
      if (sameExit && i <= 2 && j <= 2 && contact.every((v) => near(v, p[0]))) continue;
      if (
        sameEntry &&
        i >= p.length - 2 &&
        j >= q.length - 2 &&
        contact.every((v) => near(v, p.at(-1)))
      )
        continue;
      if (
        contact.length === 1 &&
        ((e.join?.id === f.id && eq(contact[0], p.at(-1))) ||
          (f.join?.id === e.id && eq(contact[0], q.at(-1))))
      )
        continue;
      return true;
    }
  return false;
}
function routeConflicts(cache = paths()) {
  if (checkedPaths.has(cache)) return checkedPaths.get(cache);
  const conflicts = new Set(),
    edges = state.edges.filter((e) => cache.has(e.id));
  remainingChecks = 350000;
  try {
    for (let i = 0; i < edges.length; i++)
      for (let j = i + 1; j < edges.length; j++) {
        const [e, f] = [edges[i], edges[j]];
        if (linesConflict(e, cache.get(e.id), f, cache.get(f.id))) conflicts.add(e.id + '|' + f.id);
      }
  } catch (error) {
    if (error !== routingLimit) throw error;
    cache.incomplete = true;
  } finally {
    remainingChecks = Infinity;
  }
  checkedPaths.set(cache, conflicts);
  return conflicts;
}
function positionIssues() {
  const cache = paths(),
    issues = [];
  for (const pair of routeConflicts(cache)) {
    issues.push({ key: 'line:' + pair, edges: pair.split('|') });
  }
  for (const e of state.edges) {
    const points = cache.get(e.id);
    if (!points) continue;
    for (const n of state.nodes) {
      const connected = n.id === e.from || n.id === e.to;
      if (crossing(points, n, connected ? -0.5 : 0))
        issues.push({ key: 'block:' + e.id + '|' + n.id, edges: [e.id], block: n.id });
    }
  }
  if (cache.incomplete) issues.push({ key: 'limit', edges: [] });
  return issues;
}
function repairMovedRoutes(moved, previousIssues) {
  const prior = new Set(previousIssues.map((issue) => issue.key));
  const affected = new Set();
  for (const e of state.edges) {
    if (moved.has(e.from) || moved.has(e.to) || affected.has(e.join?.id)) affected.add(e.id);
  }
  const newIssues = () => positionIssues().filter((issue) => !prior.has(issue.key));
  let issues = newIssues(),
    rerouted = 0;
  let trials = 0;
  while (issues.length) {
    const ids = new Set(
      issues.flatMap((issue) =>
        issue.edges.filter((id) => affected.has(id) || moved.has(issue.block))
      )
    );
    const candidates = state.edges.filter((e) => ids.has(e.id) && e.points.length);
    if ((trials += candidates.length + 1) > 16) break;
    let best = null,
      bestIssues = issues;
    for (const e of candidates) {
      const points = e.points;
      e.points = [];
      const trial = newIssues();
      e.points = points;
      if (trial.length < bestIssues.length) {
        best = e;
        bestIssues = trial;
      }
    }
    if (best) {
      best.points = [];
      best.segmentRoute = false;
      rerouted++;
      issues = bestIssues;
      continue;
    }
    if (candidates.length < 2) break;
    const original = candidates.map((e) => [e, e.points]);
    for (const e of candidates) e.points = [];
    let trial = newIssues();
    if (trial.length >= issues.length) {
      for (const [e, points] of original) e.points = points;
      break;
    }
    for (const [e, points] of original) {
      e.points = points;
      const restored = newIssues();
      if (restored.length <= trial.length) trial = restored;
      else {
        e.points = [];
        e.segmentRoute = false;
        rerouted++;
      }
    }
    issues = trial;
  }
  return { rerouted, issues };
}
