(async () => {
  let result = 'ok';
  try {
    setLanguage('en');
    if (document.querySelector('#fit-all').textContent !== 'Fit all') throw Error('English UI');
    addSheet();
    add('action');
    flushSave();
    if (!localStorage.getItem(STORE).includes('Process')) throw Error('Disk storage');
    setLanguage('ru');
    if (!document.querySelector('#fit-all').textContent.includes('Все листы'))
      throw Error('Russian UI');
    if (!svgContent().includes('Process')) throw Error('SVG project text');
  } catch (error) {
    result = String(error);
  }
  await platform.command('smoke-result', result);
})();
