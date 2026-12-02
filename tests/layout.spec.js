import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { WIDTHS, ROOT, gotoReady, scrollThrough, pauseMedia } from './helpers.js';

const SHOTS = path.join(ROOT, 'tests', '.screens');
fs.mkdirSync(SHOTS, { recursive: true });

for (const width of WIDTHS) {
  test(`layout @ ${width}px: no horizontal overflow, nothing spills or clips`, async ({ page }, info) => {
    test.skip(!['chromium', 'firefox', 'webkit'].includes(info.project.name), 'desktop engines at explicit widths');
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height: width < 760 ? 844 : 900 });
    await gotoReady(page);
    await scrollThrough(page, 700, 90);

    const res = await page.evaluate(() => {
      const iw = document.documentElement.clientWidth;
      const clipped = el => { // is el inside an ancestor that clips it horizontally (and is itself on-screen)?
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
          const cs = getComputedStyle(a);
          if (/(hidden|clip)/.test(cs.overflowX) || /(hidden|clip)/.test(cs.overflow)) {
            const r = a.getBoundingClientRect();
            return r.left >= -1 && r.right <= iw + 1;
          }
        }
        return false;
      };
      const spill = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
        if (el.closest('.lb, .lb-backdrop, .hero-label, .skip, .sr-only, svg')) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if ((r.right > iw + 1 || r.left < -1) && !clipped(el)) spill.push(`${el.tagName.toLowerCase()}.${el.className} [${Math.round(r.left)}, ${Math.round(r.right)}]`);
      }
      // text that is cut off inside its own box
      const cut = [...document.querySelectorAll('h1,h2,h3,p,a,button,.t,.d,.n')]
        .filter(el => { const cs = getComputedStyle(el); return /(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1; })
        .map(el => el.textContent.trim().slice(0, 40));
      return { sw: document.documentElement.scrollWidth, iw, spill: spill.slice(0, 15), cut };
    });
    expect(res.sw, 'horizontal scrollbar').toBeLessThanOrEqual(res.iw);
    expect(res.spill, 'elements outside the viewport').toEqual([]);
    expect(res.cut, 'clipped text').toEqual([]);

    // full-page screenshot for manual review
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await pauseMedia(page);
    await page.screenshot({ path: path.join(SHOTS, `${info.project.name}-${width}.png`), fullPage: true });
  });
}

test('no layout shift while scrolling (media, masonry, About effects)', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'Layout Instability API is Chromium-only');
  await page.addInitScript(() => {
    window.__cls = 0; window.__shifts = [];
    new PerformanceObserver(l => {
      for (const e of l.getEntries()) {
        if (e.hadRecentInput) continue;
        window.__cls += e.value;
        window.__shifts.push(e.value.toFixed(3) + ' ' + e.sources.map(s => s.node ? s.node.nodeName + '.' + (s.node.className || '') + '[' + (s.node.parentElement ? s.node.parentElement.closest('p,h2,li,div').textContent.trim().slice(0, 28) : '') + '] ' + Math.round(s.previousRect.y) + '→' + Math.round(s.currentRect.y) : '?').join(' | '));
      }
    })
      .observe({ type: 'layout-shift', buffered: true });
  });
  await gotoReady(page);
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => window.__cls);
  await page.locator('#work').scrollIntoViewIfNeeded();
  await scrollThrough(page, 400, 150);
  // park on the About "move," scramble so it always runs inside the measurement window
  await page.locator('.playw').evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(2500);
  const cls = await page.evaluate(() => window.__cls) - before;
  expect(cls, (await page.evaluate(() => window.__shifts)).join(' ;; ')).toBeLessThan(0.02);
});
