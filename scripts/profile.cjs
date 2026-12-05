const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale: 'ru' });
    const start = Date.now();
    await page.goto(pathToFileURL(path.resolve(process.argv[2] || 'editor.html')).href);
    const startup = Date.now() - start;
    for (const sheets of [1, 4, 12]) {
      console.log(
        await page.evaluate(
          ({ sheets, startup }) => {
            const models = Array.from({ length: sheets }, (_, i) => ({
              id: 's' + i,
              col: i,
              row: 0,
              name: 'Page ' + i,
              model: example('main')
            }));
            replaceProject({ version: 2, active: 's0', sheets: models });
            const median = (fn) => {
              const times = [];
              for (let i = 0; i < 21; i++) {
                const t = performance.now();
                fn();
                times.push(performance.now() - t);
              }
              return +times.sort((a, b) => a - b)[10].toFixed(2);
            };
            return {
              sheets,
              startup,
              redrawMs: median(redraw),
              routesMs: median(paths),
              panMs: median(() => panWorkspace(1, -1)),
              svgMs: median(svgContent)
            };
          },
          { sheets, startup }
        )
      );
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
