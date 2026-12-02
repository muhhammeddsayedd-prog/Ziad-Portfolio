import { test, expect } from '@playwright/test';
import { gotoReady } from './helpers.js';

test.describe('3D hero (ported from ziad-karam-hero/index.html)', () => {
  test('copy and structure match the original (with the approved name change)', async ({ page }) => {
    await gotoReady(page);
    await expect(page.locator('.hero-eyebrow')).toHaveText('Motion Designer · 3D · Art Direction');
    await expect(page.locator('#heroTitle')).toHaveText('Ziad Karamain motion.');
    await expect(page.locator('.hero-headline p')).toHaveText('Hover a frame to slow the stream. Click to open the piece.');
    await expect(page.locator('.hero-pill')).toHaveText('Available — Q1 2027');
    await expect(page.locator('.hero-corner')).toContainText('Selected work 2022 — 2026');
  });

  test('original type scale and timings are kept', async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium', 'computed-style check, runs once');
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoReady(page);
    const s = await page.evaluate(() => {
      const cs = el => getComputedStyle(document.querySelector(el));
      return {
        h1: cs('#heroTitle').fontSize, ls: cs('#heroTitle').letterSpacing,
        label: cs('#heroLabel').width, stage: cs('.hero-stage').transitionDuration,
      };
    });
    expect(s.h1).toBe('115.2px');           // clamp(44px, 8vw, 120px) at 1440
    expect(parseFloat(s.ls)).toBeCloseTo(-0.045 * 115.2, 1);
    expect(s.label).toBe('240px');
    expect(s.stage).toBe('0.6s');
  });

  test('WebGL stream renders (canvas is not blank)', async ({ page }, info) => {
    test.skip(!['chromium', 'android'].includes(info.project.name), 'headless WebGL is only reliable in Chromium (SwiftShader)');
    await gotoReady(page);
    await page.waitForTimeout(2500);
    const png = await page.locator('#hero').screenshot();
    const lit = await page.evaluate(async b64 => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 120) n++;
      return n / (d.length / 16);
    }, png.toString('base64'));
    expect(lit).toBeGreaterThan(0.05);
  });

  test('hover slows the stream and labels the card; click opens that piece', async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium', 'needs a hover pointer + WebGL');
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoReady(page);
    await page.waitForTimeout(1500);
    const lb = page.locator('#lb');
    let title = null, slowed = false;
    // cards keep drifting (slowly) under the pointer, so: find one, check the slow-down, click; re-scan if it slid away
    for (let attempt = 0; attempt < 3 && !(await lb.isVisible()); attempt++) {
      let hit = null;
      for (let y = 150; y < 760 && !hit; y += 50) for (let x = 80; x < 1400 && !hit; x += 50) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(40);
        if (await page.locator('#heroLabel.on').count()) hit = { x, y };
      }
      expect(hit, 'found a card under the pointer').not.toBeNull();
      // headless software WebGL runs at ~5–10 fps, so the eased speed needs a moment to settle
      slowed ||= await expect.poll(async () => parseFloat(await page.locator('#heroSpeedVal').textContent()), { timeout: 8000 })
        .toBeLessThan(0.45).then(() => true, () => false);
      if (await page.locator('#heroLabel.on').count()) {
        title = await page.locator('#heroLabel .ttl').textContent();
        await page.mouse.click(hit.x, hit.y);
        await page.waitForTimeout(300);
      }
    }
    expect(slowed, 'hover slowed the stream to ~0.3×').toBe(true);
    await expect(lb).toHaveClass(/ready/);
    await expect(page.locator('#lbTitle')).toHaveText(title);
    await expect(page.locator('#hero')).toHaveClass(/dim/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#lb')).toBeHidden();
    await expect(page.locator('#hero')).not.toHaveClass(/dim/);
    // pointer leaves the page (cards drift randomly, so any on-canvas spot could still hover one)
    await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerleave')));
    await expect.poll(async () => parseFloat(await page.locator('#heroSpeedVal').textContent())).toBeGreaterThan(0.9);
  });

  test('render loop pauses when the hero is off-screen', async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium', 'runs once');
    await gotoReady(page);
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const a = await page.locator('#heroSpeedVal').textContent();
    await page.waitForTimeout(500);
    // the speed readout is written every frame while running; nothing changes it while paused
    await page.evaluate(() => { document.getElementById('heroSpeedVal').textContent = 'paused?'; });
    await page.waitForTimeout(400);
    expect(await page.locator('#heroSpeedVal').textContent()).toBe('paused?');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.locator('#heroSpeedVal').textContent()).not.toBe('paused?');
    expect(a).toMatch(/×$/);
  });
});
