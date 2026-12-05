const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
test('zoom controls, pan, anchored pinch, gesture limits and fit percentage', async ({ page }) => {
  await page.goto(pathToFileURL(path.resolve('editor.html')).href);
  expect(await page.locator('.zoom > *').evaluateAll((els) => els.map((el) => el.id))).toEqual([
    'fit',
    'fit-all',
    'smaller',
    'zoom-percent',
    'larger'
  ]);
  const start = await page.locator('#zoom-percent').innerText();
  await page.locator('#larger').click();
  expect(await page.locator('#zoom-percent').innerText()).not.toBe(start);
  await page.locator('#smaller').click();
  await expect(page.locator('#zoom-percent')).toHaveText(start);
  const result = await page.evaluate(() => {
    const view = $('viewport'),
      rect = $('board').getBoundingClientRect();
    const x = rect.left + rect.width * 0.65,
      y = rect.top + rect.height * 0.35;
    const wheel = (ctrlKey, dy) =>
      view.dispatchEvent(
        new WheelEvent('wheel', {
          clientX: x,
          clientY: y,
          ctrlKey,
          deltaY: dy,
          cancelable: true,
          bubbles: true
        })
      );
    const before = scale,
      projectBefore = JSON.stringify(project);
    const canceled = !wheel(true, -20),
      after = scale;
    const paper = $('board').getBoundingClientRect();
    wheel(false, 12);
    const panScale = scale;
    const gesture = (type, value) => {
      const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
      Object.defineProperty(e, 'scale', { value });
      view.dispatchEvent(e);
    };
    gesture('gesturestart', 1);
    gesture('gesturechange', 0.8);
    gesture('gestureend', 0.8);
    return {
      canceled,
      before,
      after,
      panScale,
      final: scale,
      same: projectBefore === JSON.stringify(project),
      anchor: [(x - paper.left) / paper.width, (y - paper.top) / paper.height]
    };
  });
  expect(result.after).toBeGreaterThan(result.before);
  expect(result.panScale).toBe(result.after);
  expect(result.final).toBeCloseTo(result.after * 0.8);
  expect(result.anchor[0]).toBeCloseTo(0.65, 2);
  expect(result.anchor[1]).toBeCloseTo(0.35, 2);
  expect(result.canceled && result.same).toBe(true);
  await page.locator('#fit-all').click();
  await expect(page.locator('#fit-all')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#zoom-percent')).toHaveText(start);
});
