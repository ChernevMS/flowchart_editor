const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
test('live language retains existing text, selection, undo, sheet, zoom and pan', async ({
  page
}) => {
  await page.goto(pathToFileURL(path.resolve('editor.html')).href);
  await page.locator('#palette button').nth(1).click();
  await page.locator('#larger').click();
  const snapshot = () =>
    page.evaluate(() => JSON.stringify([project, selection, undo, redo, camera, scale]));
  const previous = await snapshot();
  await page.locator('#language').selectOption('en');
  await expect(page.locator('#fit-all')).toHaveText('Fit all');
  await expect(page.locator('#palette')).toContainText('Predefined Process');
  expect(await snapshot()).toBe(previous);
  await page.locator('#add-sheet').click();
  await expect(page.locator('.thumbnail.active')).toContainText('Sheet 1');
  await page.locator('#palette button').nth(2).click();
  await expect(page.locator('#nodes')).toContainText('Condition?');
  await page.evaluate(() => flushSave());
  await page.reload();
  await expect(page.locator('#language')).toHaveValue('en');
  await expect(page.locator('#nodes')).toContainText('Condition?');
});
