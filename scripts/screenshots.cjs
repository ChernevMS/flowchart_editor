const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch();
  try {
    for (const [locale, colorScheme] of [
      ['en', 'light'],
      ['ru', 'dark']
    ]) {
      const page = await browser.newPage({
        locale,
        colorScheme,
        viewport: { width: 1440, height: 925 }
      });
      await page.goto(pathToFileURL(path.resolve('editor.html')).href);
      await page.locator('#nodes .node').first().waitFor();
      await page.screenshot({ path: 'docs/editor-' + locale + '.png' });
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
