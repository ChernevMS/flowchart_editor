const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale: 'ru', viewport: { width: 1440, height: 950 } });
    const client = await page.context().newCDPSession(page);
    const heap = async () => {
      await client.send('HeapProfiler.collectGarbage');
      return (await client.send('Runtime.getHeapUsage')).usedSize;
    };
    await page.goto(pathToFileURL(path.resolve(process.argv[2] || 'editor.html')).href);
    const firstHeap = await heap();
    const measurements = await page.evaluate(async () => {
      const timed = (callback) => {
        const values = [];
        for (let n = 0; n < 15; n++) {
          const t = performance.now();
          callback(n);
          values.push(performance.now() - t);
        }
        return +values.sort((a, b) => a - b)[7].toFixed(2);
      };
      const docs = Array.from({ length: 12 }, (_, i) => ({
        id: 's' + i,
        col: i % 4,
        row: Math.floor(i / 4),
        name: 'Sheet ' + i,
        model: example('main')
      }));
      replaceProject({ version: 2, active: 's0', sheets: docs });
      const zoom = typeof zoomAt === 'function' ? zoomAt : fit;
      const zoomMs = timed((i) => zoom(i % 2 ? 0.65 : 0.6));
      const thumbnailMs = timed(refreshThumbnail);
      const activateMs = timed((i) => activateSheet('s' + (i % 2), false));
      selectBlocks([state.nodes[0].id, state.nodes[1].id]);
      const groupDrawMs = timed((i) => {
        for (const n of state.nodes.slice(0, 2)) n.x += i % 2 ? 1 : -1;
        drawBoard();
        updateStatus();
      });
      const historyMs = timed(() => {
        remember();
        restore(undo, redo);
        restore(redo, undo);
      });
      const original = Storage.prototype.setItem;
      let primaryWrites = 0;
      Storage.prototype.setItem = function (key, value) {
        if (key === STORE) primaryWrites++;
        return original.call(this, key, value);
      };
      for (let i = 0; i < 20; i++) {
        state.nodes[0].text = 'synthetic ' + i;
        saveLocal();
      }
      await new Promise((done) => setTimeout(done, 500));
      Storage.prototype.setItem = original;
      return { zoomMs, thumbnailMs, activateMs, groupDrawMs, historyMs, primaryWrites };
    });
    console.log(
      JSON.stringify({
        ...measurements,
        heapOneMiB: +(firstHeap / 1048576).toFixed(2),
        heapTwelveMiB: +((await heap()) / 1048576).toFixed(2)
      })
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
