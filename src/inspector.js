function control(tag, attrs, parent, label) {
  const input = document.createElement(tag);
  Object.assign(input, attrs);
  if (label !== undefined) input.textContent = label;
  parent.append(input);
  return input;
}
function caption(parent, label, forId) {
  control('label', { className: 'caption', htmlFor: forId }, parent, label);
}
function option(parent, caption, checked, fn, opts) {
  const label = control('label', { className: 'choice' }, parent);
  const checkbox = control('input', { type: 'checkbox', checked }, label);
  checkbox.addEventListener('change', () => change(() => fn(checkbox.checked), opts));
  control('span', {}, label, caption);
}
function uiButton(parent, label, fn, classes = 'btn') {
  const b = control('button', { type: 'button', className: classes }, parent, label);
  b.addEventListener('click', fn);
  return b;
}
function hint(parent, label) {
  control('p', { className: 'hint' }, parent, label);
}
function updateText(input, object, key) {
  input.value = object[key];
  input.addEventListener('focus', () => {
    editing = null;
  });
  input.addEventListener('blur', () => {
    editing = null;
  });
  input.addEventListener('input', () => {
    if (editing !== input) {
      remember();
      editing = input;
    }
    object[key] = input.value;
    notice = '';
    saveLocal();
    drawBoard();
    updateStatus();
  });
}
function relocateFocus(previous) {
  if (!previous) return;
  const target = Array.from($('board').querySelectorAll('[data-node],[data-edge]')).find(
    (e) =>
      (e.dataset.node === previous.id && previous.kind === 'node') ||
      (e.dataset.edge === previous.id && previous.kind === 'edge')
  );
  if (target) target.focus({ preventScroll: true });
}
function renderProperties() {
  const panel = $('properties');
  panel.replaceChildren();
  $('inspector-title').textContent = route ? t('routing') : t('sheet');
  if (route) {
    hint(panel, t('finishHint'));
    if (route.points.length)
      uiButton(
        panel,
        t('removeTurn'),
        () => {
          route.points.pop();
          drawOverlay();
          renderProperties();
          updateStatus();
        },
        'btn full'
      );
    uiButton(
      panel,
      t('cancelRoute'),
      () => {
        stopRoute();
        redraw();
      },
      'btn full'
    );
    return;
  }
  if (mode === 'bend') {
    $('inspector-title').textContent = t('addingBend');
    hint(panel, t('bendHint'));
    uiButton(
      panel,
      t('cancelBend'),
      () => {
        stopRoute();
        notice = '';
        redraw();
      },
      'btn full'
    );
    return;
  }
  if (selection?.kind === 'group') {
    $('inspector-title').textContent = t('selectedCount', { count: selection.ids.length });
    hint(panel, t('groupMove'));
    uiButton(panel, t('copyBlocks'), copyBlocks, 'btn full');
    if (clipboard) uiButton(panel, t('pasteBlocks'), pasteBlocks, 'btn full');
    uiButton(panel, t('removeBlocks'), remove, 'btn full delete');
    return;
  }
  const n = selection?.kind === 'node' && node(selection.id);
  const e = selection?.kind === 'edge' && edge(selection.id);
  if (n) {
    $('inspector-title').textContent = TYPES[n.type].name;
    const address = gridAddress([n.x, n.y]);
    if (state.snap) {
      caption(panel, t('cell'), 'node-cell');
      const picker = control('select', { id: 'node-cell' }, panel);
      if (!address) control('option', { value: '', disabled: true }, picker, t('offGrid'));
      for (const y of ROWS)
        for (const x of COLS) {
          const name = gridAddress([x, y]);
          control(
            'option',
            { value: name, disabled: name !== address && !cellFree([x, y], n.id) },
            picker,
            name
          );
        }
      picker.value = address;
      picker.addEventListener('change', () => {
        const cell = CELLS.find((p) => gridAddress(p) === picker.value);
        if (cell && cellFree(cell, n.id))
          change(
            () => {
              [n.x, n.y] = cell;
            },
            { movedBlocks: [n.id] }
          );
      });
    } else if (address) control('div', { className: 'address' }, panel, address);
    caption(panel, t('blockText'), 'node-value');
    const input = control(
      'textarea',
      { id: 'node-value', maxLength: 160, spellcheck: false },
      panel
    );
    updateText(input, n, 'text');
    const rows = labelLines(n);
    hint(panel, rows.at(-1).endsWith('…') ? t('textLong') : t('newLine'));
    caption(panel, t('shape'), 'node-type');
    const type = control('select', { id: 'node-type' }, panel);
    for (const [key, item] of Object.entries(TYPES))
      control('option', { value: key }, type, item.name);
    type.value = n.type;
    type.addEventListener('change', () =>
      change(
        () => {
          n.type = type.value;
        },
        { checkRoutes: true }
      )
    );
    uiButton(panel, t('connectTo'), () => begin(n.id, 'bottom'), 'btn full');
    uiButton(panel, t('copyBlock'), copyBlocks, 'btn full');
    if (clipboard) uiButton(panel, t('pasteBlocks'), pasteBlocks, 'btn full');
    uiButton(panel, t('removeBlock'), remove, 'btn full delete');
    return;
  }
  if (e) {
    $('inspector-title').textContent = t('edge');
    caption(panel, t('label'), 'edge-value');
    const input = control(
      'input',
      { id: 'edge-value', type: 'text', maxLength: 24, placeholder: t('labelExample') },
      panel
    );
    updateText(input, e, 'label');
    if (state.side && node(e.from)?.type === 'condition') {
      caption(panel, t('decisionPort'), 'edge-port');
      const port = control('select', { id: 'edge-port' }, panel);
      for (const [k, label] of [
        ['bottom', t('bottom')],
        ['left', t('left')],
        ['right', t('right')]
      ])
        control('option', { value: k }, port, label);
      port.value = e.port;
      port.addEventListener('change', () =>
        change(
          () => {
            e.port = port.value;
          },
          { checkRoutes: true }
        )
      );
    }
    const labelChoices = control('div', { className: 'arrow-options' }, panel);
    for (const label of [t('yes'), t('no'), t('noLabel')])
      uiButton(labelChoices, label, () => {
        change(() => {
          e.label = label === t('noLabel') ? '' : label;
        });
      });
    hint(panel, t('dragHandles'));
    uiButton(
      panel,
      t('addBend'),
      () => {
        mode = 'bend';
        notice = '';
        redraw();
      },
      'btn full'
    );
    uiButton(panel, t('reroute'), () => begin(e.from, e.port, e), 'btn full');
    if (e.points.length)
      uiButton(
        panel,
        t('automatic'),
        () =>
          change(
            () => {
              e.points = [];
              e.segmentRoute = false;
            },
            { checkRoutes: true }
          ),
        'btn full'
      );
    uiButton(panel, t('deleteLine'), remove, 'btn full delete');
    hint(panel, t('tipHint'));
    return;
  }
  if (mode === 'link') {
    $('inspector-title').textContent = t('startLine');
    hint(panel, t('portHint'));
    return;
  }
  if (clipboard) uiButton(panel, t('pasteBlocks'), pasteBlocks, 'btn full');
  caption(panel, t('sheetName'), 'sheet-name');
  const name = control(
    'input',
    { id: 'sheet-name', type: 'text', value: activeSheet().name, maxLength: 48 },
    panel
  );
  name.addEventListener('change', () => {
    renameSheet(name.value);
    if (!name.value.trim()) name.value = activeSheet().name;
  });
  if (project.sheets.length > 1) {
    const index = project.sheets.findIndex((sheet) => sheet.id === project.active);
    const order = control('div', { className: 'sheet-order' }, panel);
    uiButton(order, t('earlier'), () => reorderSheet(project.active, -1)).disabled = index === 0;
    uiButton(order, t('later'), () => reorderSheet(project.active, 1)).disabled =
      index === project.sheets.length - 1;
    uiButton(panel, t('deleteSheet'), removeSheet, 'btn full delete');
  }
  const form = control('form', { className: 'grid-controls' }, panel);
  function dimension(label, id, value, max) {
    const field = control('div', {}, form);
    caption(field, label, id);
    return control(
      'input',
      { id, type: 'number', min: 1, max, step: 1, value, required: true },
      field
    );
  }
  const columns = dimension(t('columns'), 'grid-columns', state.columns, MAX_COLS);
  const rows = dimension(t('rows'), 'grid-rows', state.rows, MAX_ROWS);
  control('button', { className: 'btn', type: 'submit' }, form, t('applySize'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    resizeGrid(columns.valueAsNumber, rows.valueAsNumber);
  });
  option(panel, t('addressGrid'), state.grid, (checked) => {
    state.grid = checked;
  });
  option(panel, t('snap'), state.snap, (checked) => {
    state.snap = checked;
  });
  const align = uiButton(panel, t('align'), alignBlocks, 'btn full');
  align.disabled = !state.nodes.length;
  hint(panel, t('snapHint'));
  option(
    panel,
    t('sidePorts'),
    state.side,
    (checked) => {
      state.side = checked;
    },
    { checkRoutes: true }
  );
  hint(panel, t('portRules'));
}
