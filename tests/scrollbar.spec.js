import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const fakeGpu = readFileSync(new URL('./support/fake-gpu.js', import.meta.url), 'utf8');

// Desktop browsers on Windows and Linux show a scrollbar that takes up width. With the 3D loader running,
// anything measured while it locked scrolling used to end up one scrollbar too wide and scroll sideways.
test('no sideways scroll with a visible scrollbar and the 3D loader', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'scrollbars', 'Needs the project that shows scrollbars');
  await page.addInitScript(fakeGpu);
  await page.goto('/');
  await expect(page.locator('main')).toHaveClass(/is-ready/, { timeout: 30_000 });
  await expect(page.locator('.scene-layer canvas')).toBeAttached();
  // Wait until the loader has gone and scrolling is unlocked, which is when the scrollbar comes back.
  await expect(page.locator('.loader')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('html')).not.toHaveClass(/is-loading/);

  const scrollbar = await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
  expect(scrollbar).toBeGreaterThan(0);

  // A horizontal scrollbar takes up height. Chrome can keep one it drew for a single too-wide frame even after
  // scrollWidth is back to normal, so check the height as well as the width.
  const horizontalScrollbar = () => page.evaluate(() => window.innerHeight - document.documentElement.clientHeight);
  expect(await horizontalScrollbar(), 'horizontal scrollbar after the loader').toBe(0);

  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 600) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `sideways overflow at scroll position ${y}`).toBeLessThanOrEqual(0);
    expect(await horizontalScrollbar(), `horizontal scrollbar at scroll position ${y}`).toBe(0);
  }
});

// The loader hides the scrollbar but keeps its space, so the page and the pinned work strip are the same width
// during and after it, with no frame where the strip is still one scrollbar too wide.
test('the page keeps its width when the loader goes', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'scrollbars', 'Needs the project that shows scrollbars');
  await page.addInitScript(fakeGpu);
  // Record the widths of the page and the work section on every frame from the start.
  await page.addInitScript(() => {
    window.__widths = [];
    const sample = () => {
      const work = document.getElementById('work');
      if (document.body && work) {
        window.__widths.push({
          loading: document.documentElement.classList.contains('is-loading'),
          body: document.body.getBoundingClientRect().width,
          work: work.getBoundingClientRect().width,
        });
      }
      if (window.__widths.length < 5000) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.goto('/');
  await expect(page.locator('main')).toHaveClass(/is-ready/, { timeout: 30_000 });
  await expect(page.locator('.loader')).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(500);

  const widths = await page.evaluate(() => window.__widths);
  expect(
    widths.some((w) => w.loading),
    'saw frames with the loader up',
  ).toBe(true);
  expect(
    widths.some((w) => !w.loading),
    'saw frames after the loader',
  ).toBe(true);
  const bodyWidths = [...new Set(widths.map((w) => w.body))];
  expect(bodyWidths, 'page width during and after the loader').toHaveLength(1);
  const tooWide = widths.filter((w) => w.work > w.body + 0.5);
  expect(tooWide, 'frames where the work section was wider than the page').toEqual([]);
});

// The page clips sideways overflow at the root, so even something too wide can never add a horizontal scrollbar.
test('something too wide does not add a horizontal scrollbar', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'scrollbars', 'Needs the project that shows scrollbars');
  await page.goto('/');
  await expect(page.locator('main')).toHaveClass(/is-ready/, { timeout: 30_000 });
  await expect(page.locator('html')).not.toHaveClass(/is-loading/);

  const result = await page.evaluate(async () => {
    const wide = document.createElement('div');
    wide.style.cssText = 'width: 100vw; height: 1px; margin-left: 40px;';
    document.body.append(wide);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.scrollTo(200, window.scrollY);
    const de = document.documentElement;
    const out = { scrollbar: window.innerHeight - de.clientHeight, scrollX: window.scrollX };
    wide.remove();
    return out;
  });
  expect(result.scrollbar, 'horizontal scrollbar height').toBe(0);
  expect(result.scrollX, 'page scrolled sideways').toBe(0);
});
