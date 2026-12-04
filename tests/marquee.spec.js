import { test, expect } from '@playwright/test';

// The tech stack marquee runs edge to edge. It should end exactly at the page's edges, not under the scrollbar,
// which matters most in the scrollbars project, where the scrollbar takes up width.
test('tech stack marquee fits the page width', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main')).toHaveClass(/is-ready/, { timeout: 30_000 });

  const { left, right, pageWidth } = await page.evaluate(() => {
    const box = document.querySelector('.stack-marquee').getBoundingClientRect();
    return { left: box.left, right: box.right, pageWidth: document.body.getBoundingClientRect().width };
  });
  expect(left, 'left edge').toBeCloseTo(0, 1);
  expect(right, 'right edge').toBeCloseTo(pageWidth, 1);
});
