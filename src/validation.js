function normalized(data) {
  if (
    data?.version !== 1 ||
    !Array.isArray(data.nodes) ||
    !Array.isArray(data.edges) ||
    data.nodes.length > 250 ||
    data.edges.length > 500
  )
    throw new Error(t('invalidProject'));
  const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
  const number = (v, max) => Number.isFinite(v) && v >= 0 && v <= max;
  for (const [key, max] of [
    ['columns', MAX_COLS],
    ['rows', MAX_ROWS]
  ])
    if (
      data[key] !== undefined &&
      (!Number.isInteger(data[key]) || data[key] < 1 || data[key] > max)
    )
      throw new Error(t('badGrid'));
  for (const key of ['grid', 'snap', 'side'])
    if (data[key] !== undefined && typeof data[key] !== 'boolean')
      throw new Error(t('badSettings'));
  const ids = new Set(),
    edgeIds = new Set();
  const nodes = data.nodes.map((n) => {
    if (
      !n ||
      !validId(n.id) ||
      ids.has(n.id) ||
      !Object.prototype.hasOwnProperty.call(TYPES, n.type) ||
      typeof n.type !== 'string' ||
      typeof n.text !== 'string' ||
      n.text.length > 160 ||
      !number(n.x, W) ||
      !number(n.y, H)
    )
      throw new Error(t('badBlock'));
    ids.add(n.id);
    return {
      id: n.id,
      type: n.type,
      text: n.text,
      x: limit(n.x, 90, W - 90),
      y: limit(n.y, 47, H - 34)
    };
  });
  const edges = data.edges.map((e) => {
    if (
      !e ||
      !validId(e.id) ||
      edgeIds.has(e.id) ||
      !ids.has(e.from) ||
      !['bottom', 'left', 'right'].includes(e.port) ||
      (e.segmentRoute !== undefined && typeof e.segmentRoute !== 'boolean') ||
      (e.join && e.to != null) ||
      typeof e.label !== 'string' ||
      e.label.length > 24 ||
      !Array.isArray(e.points) ||
      e.points.length > MAX_ROUTE_POINTS ||
      !e.points.every(
        (p) => Array.isArray(p) && p.length === 2 && number(p[0], W) && number(p[1], H)
      ) ||
      (e.join
        ? !edgeIds.has(e.join.id) ||
          !number(e.join.t, 1) ||
          !Number.isInteger(e.join.segment) ||
          e.join.segment < 0 ||
          (e.join.anchor !== undefined &&
            (!Array.isArray(e.join.anchor) ||
              e.join.anchor.length !== 2 ||
              !number(e.join.anchor[0], W) ||
              !number(e.join.anchor[1], H)))
        : !ids.has(e.to))
    )
      throw new Error(t('badEdge'));
    edgeIds.add(e.id);
    // Previous templates stored the left return at a fixed page-wide distance.
    const oldLoop =
      e.join?.id === 'bc' &&
      !e.segmentRoute &&
      ((e.id === 'hb' &&
        e.from === 'h' &&
        JSON.stringify(e.points) === '[[380,722],[74,722],[74,218]]') ||
        (e.id === 'db' &&
          e.from === 'd' &&
          JSON.stringify(e.points) === '[[380,386],[74,386],[74,218]]'));
    return {
      id: e.id,
      from: e.from,
      to: e.to ?? null,
      port: e.port,
      label: e.label,
      join: e.join
        ? {
            id: e.join.id,
            t: e.join.t,
            segment: e.join.segment,
            ...(e.join.anchor ? { anchor: e.join.anchor } : {})
          }
        : null,
      points: oldLoop ? [] : e.points,
      segmentRoute: e.segmentRoute === true
    };
  });
  const dimensions = (v, max, fallback) =>
    Number.isInteger(v) && v >= 1 && v <= max ? v : fallback;
  const model = {
    version: 1,
    layoutVersion: 2,
    nodes,
    edges,
    grid: data.grid !== false,
    snap: data.snap !== false,
    side: data.side !== false,
    columns: dimensions(data.columns, MAX_COLS, DEFAULT_COLS),
    rows: dimensions(data.rows, MAX_ROWS, DEFAULT_ROWS)
  };
  const layout = makeGrid(model);
  if (data.layoutVersion !== 2 && model.columns >= 4) {
    const former = makeGrid(model, true);
    const moveX = (x) =>
      limit(layout.x[0] + ((x - former.x[0]) * layout.pitchX) / former.pitchX, 0, W);
    for (const n of nodes) n.x = moveX(n.x);
    for (const e of edges) {
      e.points = e.points.map(([x, y]) => [moveX(x), y]);
      if (e.join?.anchor)
        e.join = { ...e.join, anchor: [moveX(e.join.anchor[0]), e.join.anchor[1]] };
    }
  }
  for (const n of nodes) n.x = blockX(n.x, layout);
  return model;
}
function normalizedProject(data) {
  if (data?.version !== 2) return newProject(normalized(data));
  if (!Array.isArray(data.sheets) || !data.sheets.length || data.sheets.length > MAX_SHEETS)
    throw new Error(t('badSheets'));
  const ids = new Set(),
    occupied = new Set();
  const sheets = data.sheets.map((sheet, i) => {
    if (
      typeof sheet?.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(sheet.id) ||
      ids.has(sheet.id)
    )
      throw new Error(t('badSheet'));
    ids.add(sheet.id);
    if (
      (sheet.col !== undefined || sheet.row !== undefined) &&
      (!validSheetCoord(sheet.col) || !validSheetCoord(sheet.row))
    )
      throw new Error(t('badSheet'));
    if (sheet.name !== undefined && typeof sheet.name !== 'string') throw new Error(t('badSheet'));
    const name = typeof sheet.name === 'string' ? sheet.name.trim().slice(0, 48) : '';
    return {
      id: sheet.id,
      name: name || t('sheetNumber', { number: i + 1 }),
      col: sheet.col,
      row: sheet.row,
      model: normalized(sheet.model)
    };
  });
  const active = ids.has(data.active) ? data.active : sheets[0].id;
  for (const sheet of sheets) {
    const cell = `${sheet.col}:${sheet.row}`;
    if (validSheetCoord(sheet.col) && validSheetCoord(sheet.row) && !occupied.has(cell))
      occupied.add(cell);
    else {
      sheet.col = null;
      sheet.row = 0;
    }
  }
  for (const [index, sheet] of sheets.entries()) {
    if (sheet.col !== null) continue;
    sheet.col = index;
    while (occupied.has(`${sheet.col}:0`)) sheet.col++;
    occupied.add(`${sheet.col}:0`);
  }
  sortSheets(sheets);
  return { version: 2, sheets, active };
}
