function sheetSpacing(zoom) {
  const factor = Math.min(1, zoom / COMPACT_SHEET_SCALE);
  return { gap: SHEET_GAP * factor, heading: SHEET_HEADING * factor, factor };
}
function sheetStep() {
  const { gap, heading } = sheetSpacing(scale);
  return [W * scale + gap, H * scale + heading + gap];
}
function sheetPosition({ col, row }) {
  const [width, height] = sheetStep();
  return [col * width, row * height];
}
function positionElement(item, [x, y]) {
  item.style.left = `${x}px`;
  item.style.top = `${y}px`;
}
function setFit(mode) {
  fitted = mode;
  $('fit').setAttribute('aria-pressed', String(fitted === 'active'));
  $('fit-all').setAttribute('aria-pressed', String(fitted === 'all'));
}
function paintCamera() {
  const view = $('viewport');
  $('sheet-wrap').style.transform = `translate3d(${camera[0]}px,${camera[1]}px,0)`;
  view.style.backgroundPosition = `${camera[0] % 16}px ${camera[1] % 16}px`;
  view.style.setProperty('--grid-x', `${camera[0]}px`);
  view.style.setProperty('--grid-y', `${camera[1]}px`);
}
function layoutSheets() {
  const percent = scale * 100;
  $('zoom-percent').textContent =
    (percent < 1 ? Number(percent.toPrecision(2)) : Math.round(percent)) + '%';
  $('smaller').disabled = scale <= 0.12;
  $('larger').disabled = scale >= 1.9;
  const view = $('viewport'),
    wrap = $('sheet-wrap'),
    [width, height] = sheetStep();
  const { factor } = sheetSpacing(scale);
  view.style.setProperty('--cell-width', `${width}px`);
  view.style.setProperty('--cell-height', `${height}px`);
  wrap.style.setProperty('--paper-width', `${W * scale}px`);
  wrap.style.setProperty('--paper-height', `${H * scale}px`);
  wrap.style.setProperty('--grip-height', `${25 * factor}px`);
  wrap.style.setProperty('--heading-gap', `${8 * factor}px`);
  wrap.style.setProperty('--grip-font', `${12 * factor}px`);
  for (const card of wrap.querySelectorAll('.sheet-card')) {
    const sheet = project.sheets.find((item) => item.id === card.dataset.sheet);
    if (sheet) positionElement(card, sheetPosition(sheet));
  }
}
// Map an anchor through the paper, title and gap independently. Above the
// overview scale, titles and gaps keep their screen size while the paper grows.
function remapSheetAxis(value, before, after) {
  const stride = before.reduce((sum, n) => sum + n, 0);
  const cell = Math.floor(value / stride);
  let offset = value - cell * stride;
  let result = cell * after.reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < before.length; i++) {
    if (offset <= before[i]) return result + (offset * after[i]) / before[i];
    result += after[i];
    offset -= before[i];
  }
  return result;
}
function zoomAt(target, anchor) {
  if (drag || sheetMove || !Number.isFinite(target) || target <= 0) return;
  const next = limit(target, Math.min(0.12, scale), 1.9);
  if (next === scale) return;
  const view = $('viewport');
  const [x, y] = anchor ?? [view.clientWidth / 2, view.clientHeight / 2];
  const old = sheetSpacing(scale),
    spacing = sheetSpacing(next);
  camera = [
    x - remapSheetAxis(x - camera[0], [W * scale, old.gap], [W * next, spacing.gap]),
    y -
      remapSheetAxis(
        y - camera[1],
        [old.heading, H * scale, old.gap],
        [spacing.heading, H * next, spacing.gap]
      )
  ];
  scale = next;
  setFit(false);
  layoutSheets();
  paintCamera();
}
function fit() {
  if (sheetMove) return;
  const view = $('viewport'),
    sheets = fitted === 'all' ? project.sheets : [activeSheet()];
  const cols = sheets.map((s) => s.col),
    rows = sheets.map((s) => s.row);
  const col = Math.min(...cols),
    row = Math.min(...rows);
  const columns = Math.max(...cols) - col + 1,
    lines = Math.max(...rows) - row + 1;
  const width = view.clientWidth,
    height = view.clientHeight;
  if (fitted) {
    const horizontalGap = SHEET_GAP * (columns - 1),
      verticalGap = SHEET_HEADING * lines + SHEET_GAP * (lines - 1);
    const availableWidth = Math.max(1, width - 44),
      availableHeight = Math.max(1, height - 44);
    scale = Math.min(
      0.95,
      (availableWidth - horizontalGap) / (W * columns),
      (availableHeight - verticalGap) / (H * lines)
    );
    if (scale < COMPACT_SHEET_SCALE) {
      scale = Math.min(
        availableWidth / (W * columns + horizontalGap / COMPACT_SHEET_SCALE),
        availableHeight / (H * lines + verticalGap / COMPACT_SHEET_SCALE)
      );
    }
  }
  const { gap } = sheetSpacing(scale);
  const [stepX, stepY] = sheetStep();
  camera = [
    (width - columns * stepX + gap) / 2 - col * stepX,
    (height - lines * stepY + gap) / 2 - row * stepY
  ];
  layoutSheets();
  paintCamera();
  setFit(fitted);
}
function revealActiveSheet() {
  const view = $('viewport'),
    [x, y] = sheetPosition(activeSheet());
  const sizes = [view.clientWidth, view.clientHeight],
    paper = [W * scale, H * scale + sheetSpacing(scale).heading];
  const position = [x, y].map((value, index) => value + camera[index]);
  const visible = position.every(
    (value, index) => value >= 12 && value + paper[index] <= sizes[index] - 12
  );
  if (!visible) {
    setFit(false);
    camera = [(sizes[0] - paper[0]) / 2 - x, (sizes[1] - paper[1]) / 2 - y];
    paintCamera();
  }
  const list = $('sheet-list'),
    thumb = list.querySelector('.thumbnail.active');
  if (thumb) {
    const area = list.getBoundingClientRect(),
      item = thumb.getBoundingClientRect();
    if (item.top < area.top) list.scrollTop += item.top - area.top - 4;
    else if (item.bottom > area.bottom) list.scrollTop += item.bottom - area.bottom + 4;
    if (item.left < area.left) list.scrollLeft += item.left - area.left - 4;
    else if (item.right > area.right) list.scrollLeft += item.right - area.right + 4;
  }
}
function workspacePoint(event) {
  const rect = $('viewport').getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
}
function startSheetMove(event, sheet, card) {
  if (event.button !== 0 || drag || sheetMove) return;
  event.preventDefault();
  const point = workspacePoint(event),
    [x, y] = sheetPosition(sheet);
  sheetMove = {
    sheet,
    card,
    pointer: event.pointerId,
    start: point,
    point,
    offset: [point[0] - camera[0] - x, point[1] - camera[1] - y],
    origin: camera.slice(),
    fit: fitted
  };
  $('viewport').setPointerCapture(event.pointerId);
}
function paintSheetMove() {
  const move = sheetMove;
  const position = move.point.map((value, index) => value - camera[index] - move.offset[index]);
  const step = sheetStep();
  const [col, row] = position.map((value, index) =>
    limit(Math.round(value / step[index]), -MAX_SHEET_COORD, MAX_SHEET_COORD)
  );
  move.cell = [col, row];
  positionElement(move.card, position);
  positionElement(move.slot, sheetPosition({ col, row }));
}
function panWorkspace(x, y) {
  if (!x && !y) return;
  setFit(false);
  camera = [camera[0] + x, camera[1] + y];
  paintCamera();
  if (sheetMove?.slot) paintSheetMove();
}
function panAtSheetEdge() {
  const move = sheetMove,
    view = $('viewport');
  const speeds = [view.clientWidth, view.clientHeight].map((size, index) => {
    const value = move.point[index],
      distance = value - move.start[index];
    if (value < 42 && distance < -6) return Math.min(20, (42 - value) / 3);
    if (value > size - 42 && distance > 6) return -Math.min(20, (value - size + 42) / 3);
    return 0;
  });
  panWorkspace(...speeds);
  move.frame = requestAnimationFrame(panAtSheetEdge);
}
function trackSheetMove(event) {
  if (sheetMove?.pointer !== event.pointerId) return;
  const move = sheetMove;
  move.point = workspacePoint(event);
  if (!move.slot) {
    if (Math.hypot(...move.point.map((value, index) => value - move.start[index])) < 5) return;
    move.slot = control('div', { className: 'sheet-slot' }, $('sheet-wrap'));
    move.slot.setAttribute('aria-hidden', 'true');
    move.slot.style.width = `${W * scale}px`;
    move.slot.style.height = `${H * scale + sheetSpacing(scale).heading}px`;
    move.card.classList.add('moving');
    $('viewport').classList.add('positioning');
    move.frame = requestAnimationFrame(panAtSheetEdge);
  }
  paintSheetMove();
}
function finishSheetMove(cancelled) {
  if (!sheetMove) return;
  const move = sheetMove,
    view = $('viewport');
  sheetMove = null;
  if (view.hasPointerCapture(move.pointer)) view.releasePointerCapture(move.pointer);
  if (move.slot) {
    cancelAnimationFrame(move.frame);
    move.slot.remove();
    move.card.classList.remove('moving');
    view.classList.remove('positioning');
    positionElement(move.card, sheetPosition(move.sheet));
  }
  if (cancelled) {
    camera = move.origin;
    setFit(move.fit);
    paintCamera();
  } else if (move.cell) placeSheet(move.sheet, ...move.cell);
  else activateSheet(move.sheet.id, false);
}
function syncSheetViews() {
  const key = JSON.stringify([
    project.active,
    project.sheets.map((s) => [s.id, s.name, s.col, s.row])
  ]);
  if (key === pageLayoutKey) return;
  pageLayoutKey = key;
  const board = $('board'),
    wrap = $('sheet-wrap'),
    list = $('sheet-list');
  const cards = document.createDocumentFragment(),
    thumbs = document.createDocumentFragment();
  const scroll = [list.scrollLeft, list.scrollTop];
  for (const [index, sheet] of project.sheets.entries()) {
    const active = sheet.id === project.active;
    const thumb = control(
      'button',
      {
        type: 'button',
        className: `thumbnail${active ? ' active' : ''}`,
        draggable: true,
        title: t('thumbDrag', { name: sheet.name })
      },
      thumbs
    );
    thumb.dataset.sheet = sheet.id;
    thumb.setAttribute('aria-current', String(active));
    thumb.append(sheetPreview(sheet, 'thumb'));
    control('span', {}, thumb, sheet.name);
    thumb.addEventListener('click', () => activateSheet(sheet.id));
    thumb.addEventListener('dragstart', (event) => {
      draggedSheet = sheet.id;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', sheet.id);
    });
    thumb.addEventListener('dragover', (event) => {
      if (!draggedSheet || draggedSheet === sheet.id) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      thumb.classList.add('drop-target');
    });
    thumb.addEventListener('dragleave', () => thumb.classList.remove('drop-target'));
    thumb.addEventListener('dragend', () => {
      draggedSheet = null;
      for (const item of list.querySelectorAll('.drop-target'))
        item.classList.remove('drop-target');
    });
    thumb.addEventListener('drop', (event) => {
      event.preventDefault();
      thumb.classList.remove('drop-target');
      if (!draggedSheet) return;
      const from = project.sheets.findIndex((s) => s.id === draggedSheet);
      if (from >= 0) reorderSheet(draggedSheet, index - from);
      draggedSheet = null;
    });
    const card = control(
      'section',
      { className: `sheet-card ${active ? 'active' : 'inactive'}` },
      cards
    );
    card.dataset.sheet = sheet.id;
    const grip = control(
      'button',
      { type: 'button', className: 'sheet-grip', title: t('sheetDrag', { name: sheet.name }) },
      card,
      sheet.name
    );
    grip.addEventListener('pointerdown', (event) => startSheetMove(event, sheet, card));
    grip.addEventListener('click', () => activateSheet(sheet.id, false));
    card.append(active ? board : sheetPreview(sheet, 'paper'));
    if (!active) {
      card.addEventListener('click', () => activateSheet(sheet.id, false));
    }
  }
  wrap.replaceChildren(cards);
  list.replaceChildren(thumbs);
  [list.scrollLeft, list.scrollTop] = scroll;
  $('add-sheet').disabled = project.sheets.length >= MAX_SHEETS;
  layoutSheets();
}
