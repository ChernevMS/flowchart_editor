const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = pathToFileURL(path.resolve(process.env.FLOWCHART_HTML || 'editor.html')).href;

test.beforeEach(async ({ page }) => {
  await page.goto(url);
  await expect(page.locator('#nodes .node')).toHaveCount(9);
});
test('edit two sheets, connect, undo, redo, export and reopen', async ({ page }) => {
  await page.locator('#add-sheet').click();
  const buttons = page.locator('#palette button');
  await buttons.nth(0).click();
  await buttons.nth(1).click();
  await page.locator('#connect').click();
  const nodes = page.locator('#nodes .node');
  await nodes.nth(0).click();
  await nodes.nth(1).click();
  await expect(page.locator('#edges .edge')).toHaveCount(1);
  await page.locator('#undo').click();
  await expect(page.locator('#edges .edge')).toHaveCount(0);
  await page.locator('#redo').click();
  await expect(page.locator('#edges .edge')).toHaveCount(1);
  const download = page.waitForEvent('download');
  await page.locator('#save').click();
  const file = await (await download).path();
  await page.locator('#new').click();
  await expect(nodes).toHaveCount(0);
  await page.locator('#file').setInputFiles(file);
  await expect(nodes).toHaveCount(2);
  const svg = page.waitForEvent('download');
  await page.locator('#svg-export').click();
  expect((await svg).suggestedFilename()).toMatch(/\.svg$/);
  await expect(page.locator('.thumbnail')).toHaveCount(2);
});
test('invalid import preserves project and history', async ({ page }) => {
  const before = await page.evaluate(() => JSON.stringify([project, undo]));
  await page.locator('#file').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":2,"sheets":[]}')
  });
  await expect(page.locator('#status')).toContainText('лист');
  expect(await page.evaluate(() => JSON.stringify([project, undo]))).toBe(before);
});
test('orthogonal loop, join and theme', async ({ page }) => {
  expect(
    await page.evaluate(() =>
      [...paths().values()].every((points) =>
        points.every(([x, y], i) => !i || x === points[i - 1][0] || y === points[i - 1][1])
      )
    )
  ).toBe(true);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('#board')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('#board')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});
