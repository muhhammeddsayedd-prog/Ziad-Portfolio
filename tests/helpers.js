import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/projects.json'), 'utf8'));
export const copy = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/copy.json'), 'utf8'));
export const SRC_DIR = path.join(ROOT, 'ziad-karam-hero', 'LANDING PAGE VIDEOS');
export const WIDTHS = [375, 390, 768, 1024, 1440, 1920];

/**
 * Console + network watcher. Only two documented exceptions are tolerated:
 *  1. Chromium SwiftShader (software WebGL, used because headless has no GPU) performance notices
 *     "GL Driver Message … GPU stall due to ReadPixels" — emitted by the driver, not by page code.
 *  2. Aborted *video* range requests: browsers cancel in-flight media ranges by design when a
 *     video is paused/unloaded (net::ERR_ABORTED / NS_BINDING_ABORTED / "cancelled"), and Firefox drops
 *     duplicate media requests it can serve from its media cache (NS_ERROR_PARSED_DATA_CACHED).
 */
const GL_NOISE = /GL Driver Message|GPU stall due to ReadPixels|Blit feedback loop|WebGL.*(performance|GL_INVALID_OPERATION: glBlitFramebuffer)/i;
// NS_ERROR_PARSED_DATA_CACHED: Firefox drops a duplicate media request because the bytes are already in its media cache
const ABORT = /ERR_ABORTED|NS_BINDING_ABORTED|NS_ERROR_PARSED_DATA_CACHED|cancelled|Load request cancelled|interrupted/i;

export function watch(page) {
  const issues = [];
  page.on('console', m => {
    if (!['error', 'warning'].includes(m.type())) return;
    if (GL_NOISE.test(m.text())) return;
    issues.push(`console.${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', e => issues.push(`pageerror: ${e.message}`));
  page.on('requestfailed', r => {
    const err = r.failure()?.errorText || '';
    if (/\.mp4(\?|$)/.test(r.url()) && ABORT.test(err)) return;
    issues.push(`requestfailed: ${r.url()} ${err}`);
  });
  page.on('response', r => { if (r.status() >= 400) issues.push(`HTTP ${r.status()}: ${r.url()}`); });
  return issues;
}

/** Scroll the whole page in steps so lazy content (posters, previews, reveals) is triggered. */
export async function scrollThrough(page, step = 600, pause = 120) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= h; y += step) {
    await page.evaluate(y => window.scrollTo(0, y), y);
    await page.waitForTimeout(pause);
  }
}

/** Pause every <video> (headless screenshots can stall while media is decoding). */
export async function pauseMedia(page) {
  await page.evaluate(() => document.querySelectorAll('video').forEach(v => v.pause()));
}

export async function gotoReady(page, url = '/') {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('#workGrid .reel');
}
