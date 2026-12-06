const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = pathToFileURL(path.resolve('editor.html')).href;
test.beforeEach(async ({ page }) => {
  await page.goto(url);
});
test('shift selection, group drag, copy, paste and delete across undo', async ({ page }) => {
  await page.locator('#new').click();
  const shapes = page.locator('#palette button');
  await shapes.nth(0).click();
  await shapes.nth(1).click();
  const nodes = page.locator('#nodes .node');
  await nodes.first().click();
  await nodes.nth(1).click({ modifiers: ['Shift'] });
  const positions = () => page.evaluate(() => state.nodes.map((n) => [n.x, n.y]));
  const initial = await positions();
  const delta = await page.evaluate(() => grid.pitchX * scale);
  const box = await nodes.first().boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - delta, y, { steps: 5 });
  await page.mouse.up();
  expect(await positions()).not.toEqual(initial);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(nodes).toHaveCount(4);
  await page.keyboard.press('Delete');
  await expect(nodes).toHaveCount(2);
  await page.locator('#undo').click();
  await expect(nodes).toHaveCount(4);
});
test('manually bend a connector and round trip the edited waypoints', async ({ page }) => {
  await page.evaluate(() => choose('edge', 'bc'));
  await page.getByRole('button', { name: 'Добавить изгиб', exact: true }).click();
  const segment = await page.evaluate(() => {
    const p = paths().get('bc'),
      a = p[0],
      b = p[1],
      r = $('board').getBoundingClientRect();
    return {
      x: r.x + (((a[0] + b[0]) / 2) * r.width) / W,
      y: r.y + (((a[1] + b[1]) / 2) * r.height) / H
    };
  });
  await page.mouse.click(segment.x, segment.y);
  const manual = await page.evaluate(() => JSON.stringify(edge('bc').points));
  expect(manual).not.toBe('[]');
  await page.evaluate(() => {
    const stored = JSON.stringify(project);
    openProjectText(stored);
  });
  expect(await page.evaluate(() => JSON.stringify(edge('bc').points))).toBe(manual);
});
test('reorder sheets with inspector controls and undo', async ({ page }) => {
  await page.locator('#add-sheet').click();
  const old = await page.locator('.thumbnail span').allTextContents();
  await page.getByRole('button', { name: '← Раньше' }).click();
  expect(await page.locator('.thumbnail span').allTextContents()).toEqual(old.slice().reverse());
  await page.locator('#undo').click();
  expect(await page.locator('.thumbnail span').allTextContents()).toEqual(old);
});
test('print frame contains only the active A4 sheet', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {};
  });
  await page.reload();
  await page.locator('#print').click();
  const frame = page.frameLocator('#print-frame');
  await expect(frame.locator('svg')).toHaveCount(1);
  expect(await frame.locator('style').first().textContent()).toContain('@page{size:A4 portrait');
});
