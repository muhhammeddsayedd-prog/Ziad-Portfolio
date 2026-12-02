import { test, expect } from '@playwright/test';
import { gotoReady, scrollThrough, watch } from './helpers.js';

test('zero console errors/warnings and zero failed requests through a full visit', async ({ page }) => {
  const issues = watch(page);
  await gotoReady(page);
  await page.waitForTimeout(1500);
  await scrollThrough(page, 500, 150);
  const card = page.locator('#workGrid .reel').nth(3);
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await expect(page.locator('#lb')).toHaveClass(/ready/);
  await page.waitForTimeout(1200);
  await page.keyboard.press('Escape');
  await expect(page.locator('#lb')).toBeHidden();
  await page.locator('#rewind').click();
  await page.waitForTimeout(800);
  expect(issues).toEqual([]);
});

test('contact links are correct', async ({ page }) => {
  await gotoReady(page);
  await expect(page.locator('a.mail')).toHaveAttribute('href', 'mailto:ziadkarama2@gmail.com');
  await expect(page.locator('.chan a[href^="tel:"]')).toHaveAttribute('href', 'tel:+201000164476');
  const ext = await page.locator('a[href^="http"]').evaluateAll(as => as.map(a => ({ href: a.href, target: a.target, rel: a.rel })));
  expect(ext.map(e => e.href).sort()).toEqual(['https://vimeo.com/user238977230', 'https://www.linkedin.com/in/ziad-karama']);
  for (const e of ext) { expect(e.target).toBe('_blank'); expect(e.rel).toContain('noopener'); }
});

test('every in-page link and button works', async ({ page }) => {
  await gotoReady(page);
  const hashes = await page.locator('a[href^="#"]').evaluateAll(as => [...new Set(as.map(a => a.getAttribute('href').slice(1)))]);
  for (const id of hashes) expect(await page.locator(`[id="${id}"]`).count(), `#${id} exists`).toBe(1);
  // nav: on desktop "Work" scrolls Work under the header; on phones the original hero nav shows only the
  // availability pill (other items hidden below 760px by design), which scrolls to Contact
  const work = page.locator('.hero-nav a[href="#work"]');
  const target = (await work.isVisible()) ? 'work' : 'contact';
  await page.locator(target === 'work' ? '.hero-nav a[href="#work"]' : '.hero-pill').click();
  await expect.poll(() => page.evaluate(id => {
    const top = document.getElementById(id).getBoundingClientRect().top;
    const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 2; // contact may sit at page end
    return Math.abs(top - 60) < 4 || (atBottom && top >= 0 && top < innerHeight);
  }, target)).toBe(true);
  await expect(page.locator('#siteHeader')).toHaveClass(/on/);
  const headerContact = page.locator('#siteHeader a[href="#contact"]'); // header nav is hidden below 600px (original)
  if (await headerContact.isVisible()) {
    await headerContact.click();
    await expect.poll(() => page.evaluate(() => document.getElementById('contact').getBoundingClientRect().top < innerHeight)).toBe(true);
  }
  // rewind returns to the top
  await page.locator('#rewind').scrollIntoViewIfNeeded();
  await page.locator('#rewind').click();
  // generous timeout: when the hero scrolls back in, queued card textures upload; under headless
  // SwiftShader (software GPU) that can stall frames for seconds. Real GPUs hold 60 fps here (measured).
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 30000 }).toBe(0);
});

test('keyboard: skip link, reachable cards, trapped focus in the lightbox, visible focus ring', async ({ page }, info) => {
  test.skip(['iphone', 'android'].includes(info.project.name), 'keyboard test on desktop engines');
  test.skip(info.project.name === 'webkit', 'WebKit does not Tab to links by default (macOS setting)');
  await gotoReady(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#work')).toBeFocused();
  await page.keyboard.press('Tab');
  const lead = page.locator('#workLead .reel');
  await expect(lead).toBeFocused();
  const ring = await lead.evaluate(el => getComputedStyle(el).outlineStyle + ' ' + getComputedStyle(el).outlineColor);
  expect(ring).toContain('solid');
  await page.keyboard.press('Enter');
  await expect(page.locator('#lb')).toHaveClass(/ready/);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.getElementById('lb').contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#lb')).toBeHidden();
  await expect(lead).toBeFocused();
});

test('prefers-reduced-motion is honoured', async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'runs once');
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const issues = watch(page);
  await gotoReady(page);
  // no autoplaying previews, posters only
  expect(await page.locator('#work video').count()).toBe(0);
  expect(await page.locator('#work .thumb img').count()).toBe(36);
  // scroll-scrub text is fully visible, CSS animations off
  const s = await page.evaluate(() => ({
    wd: getComputedStyle(document.querySelector('.scrub .wd')).opacity,
    rec: getComputedStyle(document.querySelector('.rec')).animationName,
  }));
  expect(s.wd).toBe('1');
  expect(s.rec).toBe('none');
  // the lightbox still plays on request
  await page.locator('#workGrid .reel').first().click();
  await expect(page.locator('#lb')).toHaveClass(/ready/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#lb')).toBeHidden();
  expect(issues).toEqual([]);
  await ctx.close();
});

test('SEO / meta basics', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'runs once');
  await gotoReady(page);
  await expect(page).toHaveTitle('Ziad Karama — Motion Designer');
  expect(await page.locator('meta[name="description"]').getAttribute('content')).toBeTruthy();
  expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toMatch(/og\.jpg$/);
  expect(await page.locator('h1').count()).toBe(1);
  expect(await page.locator('html').getAttribute('lang')).toBe('en');
  const r = await page.request.get('/og.jpg'); expect(r.status()).toBe(200);
  const f = await page.request.get('/favicon.svg'); expect(f.status()).toBe(200);
});
