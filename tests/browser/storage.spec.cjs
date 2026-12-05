const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = pathToFileURL(path.resolve('editor.html')).href;
const key = 'seminar-flowchart-v1';
const old = {
  version: 1,
  nodes: [{ id: 'a', type: 'action', text: 'Original', x: 380, y: 90 }],
  edges: []
};

test('recovers previous generation and archives damaged bytes before writing', async ({ page }) => {
  await page.goto(url);
  await page.evaluate(
    ({ key, old }) => {
      localStorage.setItem(key, 'broken');
      localStorage.setItem(key + '.previous', JSON.stringify(old));
    },
    { key, old }
  );
  await page.reload();
  await expect(page.locator('#nodes')).toContainText('Original');
  await page.locator('#palette button').nth(0).click();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), key))
    .toContain('Original');
  expect(
    await page.evaluate(
      (key) =>
        Object.keys(localStorage).some(
          (k) => k.startsWith(key + '.damaged.') && localStorage[k] === 'broken'
        ),
      key
    )
  ).toBe(true);
});
test('unrecoverable draft stays intact after editing', async ({ page }) => {
  await page.goto(url);
  await page.evaluate((key) => localStorage.setItem(key, 'broken'), key);
  await page.reload();
  await expect(page.locator('#nodes .node')).toHaveCount(0);
  await page.locator('#palette button').first().click();
  await page.evaluate(() => flushSave());
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe('broken');
});
test('quota failure leaves the previous save intact and is visible', async ({ page }) => {
  await page.goto(url);
  await page.locator('#palette button').first().click();
  const before = await page.evaluate(() => {
    flushSave();
    return localStorage.getItem(STORE);
  });
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Disk full', 'QuotaExceededError');
    };
  });
  await page.locator('#palette button').first().click();
  await expect(page.locator('#status')).toContainText('Disk full');
  expect(await page.evaluate(() => localStorage.getItem(STORE))).toBe(before);
});
