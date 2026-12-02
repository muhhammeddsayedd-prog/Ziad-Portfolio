import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { manifest, copy, SRC_DIR, gotoReady, watch } from './helpers.js';
import { SOURCES, ALIASES, DERIVED } from '../scripts/media-sources.mjs';

const slugs = manifest.items.map(i => i.slug).sort();
const desktop = ['chromium', 'firefox', 'webkit'];

function listFiles(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(d => {
    const r = rel ? `${rel}/${d.name}` : d.name;
    if (d.name.startsWith('._') || d.name === '.DS_Store') return [];
    return d.isDirectory() ? listFiles(dir, r) : [r];
  });
}

test.describe('every source video is on the site', () => {
  test('source folder → manifest (36 pieces, nothing dropped)', async ({}, info) => {
    test.skip(info.project.name !== 'chromium', 'data check, runs once');
    test.skip(!fs.existsSync(SRC_DIR), 'raw source folder not present on this machine');
    const files = listFiles(SRC_DIR);
    const bySource = Object.fromEntries(SOURCES.map(s => [s.file, s.slug]));
    const mapped = files.map(f => {
      if (bySource[f]) return [f, bySource[f]];
      if (ALIASES[f]) return [f, ALIASES[f]];
      if (DERIVED.test(f)) return [f, f.split('/')[0]];
      return [f, null];
    });
    const unmapped = mapped.filter(([, s]) => !s).map(([f]) => f);
    expect(unmapped, 'source files not represented on the site').toEqual([]);
    expect(new Set(mapped.map(([, s]) => s))).toEqual(new Set(slugs));
    expect(slugs).toHaveLength(36);
    // the one verified duplicate is mapped, not silently dropped
    expect(ALIASES['Logo animation.gif']).toBe('marmar-logo');
    // the owner's copy file lists every piece exactly once
    expect([...copy.order].sort()).toEqual(slugs);
  });

  test('page renders a card for every piece, in the hero and in Work', async ({ page }) => {
    await gotoReady(page);
    const onPage = await page.locator('#work .reel').evaluateAll(els => els.map(e => e.dataset.slug));
    expect(onPage.sort()).toEqual(slugs);
    await expect(page.locator('#hero')).toHaveAttribute('data-cards', '36');
  });
});

test.describe('media files are served correctly', () => {
  test('every full / preview / poster / thumb returns 200 or 206 with the right type', async ({ request }, info) => {
    test.skip(info.project.name !== 'chromium', 'HTTP check, runs once');
    const bad = [];
    for (const it of manifest.items) {
      for (const key of ['full', 'preview', 'poster', 'thumb']) {
        const r = await request.get(it[key], { headers: { Range: 'bytes=0-1023' } });
        const type = r.headers()['content-type'] || '';
        const want = key === 'full' || key === 'preview' ? 'video/mp4' : 'image/webp';
        if (![200, 206].includes(r.status()) || !type.includes(want)) bad.push(`${it[key]} → ${r.status()} ${type}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test('range requests are honoured for video (206 Partial Content)', async ({ request }, info) => {
    test.skip(info.project.name !== 'chromium', 'HTTP check, runs once');
    const r = await request.get(manifest.items[0].full, { headers: { Range: 'bytes=100-199' } });
    expect(r.status()).toBe(206);
    expect((await r.body()).length).toBe(100);
  });
});

test.describe('playback', () => {
  test('every full video loads (readyState ≥ 2) and actually plays', async ({ page }, info) => {
    test.skip(!desktop.includes(info.project.name), 'desktop browsers');
    test.setTimeout(240_000);
    await gotoReady(page);
    const urls = manifest.items.map(i => i.full);
    const failures = await page.evaluate(async urls => {
      const out = [];
      const one = url => new Promise(resolve => {
        const v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto';
        const done = (err) => { clearTimeout(t); v.pause(); v.removeAttribute('src'); v.load(); resolve(err); };
        const t = setTimeout(() => done(`timeout rs=${v.readyState}`), 45000);
        v.addEventListener('error', () => done(`error ${v.error && v.error.code}`), { once: true });
        v.addEventListener('loadeddata', async () => {
          if (v.readyState < 2) return done(`readyState ${v.readyState}`);
          try { await v.play(); } catch (e) { return done('play() rejected: ' + e.name); }
          // over a real network a 1080p file may still be buffering: allow up to 10 s of real progress
          const t0 = v.currentTime, started = Date.now();
          (function check() {
            if (v.currentTime > t0 + 0.2) return done(null);
            if (Date.now() - started > 10000) return done(`did not advance (${t0} → ${v.currentTime}, rs=${v.readyState})`);
            setTimeout(check, 250);
          })();
        }, { once: true });
        v.src = url;
      });
      const queue = [...urls];
      await Promise.all([0, 1, 2].map(async () => {
        while (queue.length) { const u = queue.shift(); const e = await one(u); if (e) out.push(`${u}: ${e}`); }
      }));
      return out;
    }, urls);
    expect(failures).toEqual([]);
  });

  test('grid shows posters before previews load; previews are lazy', async ({ page }) => {
    await gotoReady(page);
    // nothing below the hero has started downloading video yet
    const early = await page.locator('#workGrid video').evaluateAll(vs => vs.map(v => ({ src: v.getAttribute('src'), poster: v.getAttribute('poster') })));
    expect(early.every(v => !v.src)).toBe(true);
    expect(early.every(v => v.poster && v.poster.endsWith('.webp'))).toBe(true);
    // posters render
    await page.locator('#workLead').scrollIntoViewIfNeeded();
    const img = page.locator('#workLead .thumb img');
    await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true);
  });

  test('previews play only while visible; off-screen previews are paused', async ({ page }, info) => {
    await gotoReady(page);
    await page.locator('#workGrid li').nth(8).scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('#work .thumb.live').count(), { timeout: 20_000 }).toBeGreaterThan(0);
    // scroll far away: everything that was playing must pause
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    const state = await page.locator('#work video').evaluateAll(vs => vs.map(v => {
      const r = v.getBoundingClientRect();
      const visible = r.bottom > 0 && r.top < innerHeight;
      return { visible, paused: v.paused, muted: v.muted, src: !!v.getAttribute('src') };
    }));
    expect(state.filter(s => !s.visible && !s.paused)).toEqual([]);
    expect(state.filter(s => s.src).every(s => s.muted)).toBe(true);
  });

  test('mobile: previews autoplay muted inline', async ({ page }, info) => {
    test.skip(!['iphone', 'android'].includes(info.project.name), 'mobile emulation only');
    await gotoReady(page);
    await page.locator('#workGrid li').nth(1).scrollIntoViewIfNeeded();
    const v = page.locator('#workGrid li').nth(1).locator('video');
    await expect.poll(() => v.evaluate(v => !v.paused && v.muted && v.playsInline), { timeout: 20_000 }).toBe(true);
  });
});

test.describe('lightbox', () => {
  test('opens with sound, closes with Esc, close button and backdrop', async ({ page }, info) => {
    const issues = watch(page);
    await gotoReady(page);
    const lb = page.locator('#lb');
    const card = page.locator('#workGrid .reel').first();
    const canDecode = true;

    for (const how of ['Escape', 'close', 'backdrop']) {
      await card.scrollIntoViewIfNeeded();
      await card.click();
      await expect(lb).toHaveClass(/ready/);
      await expect(page.locator('#lbTitle')).toHaveText(copy.items[await card.getAttribute('data-slug')].title);
      if (canDecode) {
        await expect.poll(() => page.locator('#lbMedia').evaluate(v => !v.paused && v.currentTime > 0)).toBe(true);
        expect(await page.locator('#lbMedia').evaluate(v => v.muted)).toBe(false);
      }
      await expect(page.locator('#lbClose')).toBeFocused();
      if (how === 'Escape') await page.keyboard.press('Escape');
      if (how === 'close') await page.locator('#lbClose').click();
      if (how === 'backdrop') await page.mouse.click(5, 5);
      await expect(lb).toBeHidden();
      await expect(card).toBeFocused();
      expect(await page.evaluate(() => document.body.classList.contains('lb-open'))).toBe(false);
    }
    expect(issues).toEqual([]);
  });
});
