#!/usr/bin/env node
/**
 * Media pipeline: reads the raw video folder (never modifies it) and writes
 * URL-safe, web-optimized, content-hashed copies to public/media/<slug>/,
 * plus src/data/projects.json (the manifest the site and tests use).
 *
 *   npm run media            # incremental (skips unchanged sources)
 *   npm run media -- --force # rebuild everything
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT, 'ziad-karam-hero', 'LANDING PAGE VIDEOS');
const OUT_DIR = path.join(ROOT, 'public', 'media');
const MANIFEST = path.join(ROOT, 'src', 'data', 'projects.json');
const FORCE = process.argv.includes('--force');
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
// bump when encoding settings change so cached outputs are rebuilt
const PIPELINE_VERSION = 3;   // full videos
const PREVIEW_VERSION = 2;    // preview / poster / thumb (regenerated without re-encoding full videos)

import { SOURCES, ALIASES, DERIVED } from './media-sources.mjs';

const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
const probe = (file) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]).toString());
const hash8 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 8);

function listSourceFiles(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(d => {
    const r = rel ? `${rel}/${d.name}` : d.name;
    if (d.name.startsWith('._') || d.name === '.DS_Store') return [];
    return d.isDirectory() ? listSourceFiles(dir, r) : [r];
  });
}

/** Fail loudly if the folder contains anything not covered — no video may be silently dropped. */
function checkCoverage() {
  const listed = new Set(SOURCES.map(s => s.file));
  const unknown = listSourceFiles(SRC_DIR).filter(f => !listed.has(f) && !ALIASES[f] && !DERIVED.test(f));
  const missing = SOURCES.filter(s => !fs.existsSync(path.join(SRC_DIR, s.file)));
  if (unknown.length || missing.length) {
    console.error('Coverage check failed.\n  Unlisted source files:', unknown, '\n  Listed but missing:', missing.map(m => m.file));
    process.exit(1);
  }
}

function info(file) {
  const p = probe(file);
  const v = p.streams.find(s => s.codec_type === 'video');
  const a = p.streams.find(s => s.codec_type === 'audio');
  return { width: v.width, height: v.height, duration: +p.format.duration, hasAudio: !!a, codec: v.codec_name };
}

/** small texture for the 3D hero cards (512 px short side) */
function makeThumb(dir, slug, posterFile) {
  const tmp = path.join(dir, '_thumb.webp');
  ff(['-i', posterFile, '-vf', "scale='if(gt(iw,ih),-2,512)':'if(gt(iw,ih),512,-2)':flags=lanczos", '-c:v', 'libwebp', '-quality', '72', tmp]);
  return `/media/${slug}/${putHashed(tmp, dir, 'thumb', 'webp')}`;
}

const small = (n) => `scale='if(gt(iw,ih),-2,${n})':'if(gt(iw,ih),${n},-2)':flags=lanczos`;

/** visibility score of one frame: brightness + colour (dark intros / black frames score low) */
function frameScore(src, t) {
  const out = execFileSync('ffmpeg', ['-v', 'error', '-ss', t.toFixed(3), '-i', src, '-frames:v', '1',
    '-vf', 'scale=96:-2,signalstats,metadata=print:file=-', '-f', 'null', '-']).toString();
  const y = +(out.match(/YAVG=([d.]+)/) || [])[1] || 0, sat = +(out.match(/SATAVG=([d.]+)/) || [])[1] || 0;
  return y + sat;
}

/** where the 6 s preview starts: 15% in by default, moved only if a candidate is clearly more visible */
function pickStart(src, dur) {
  if (dur <= 6.2) return 0;
  const maxStart = dur - 6;
  const cands = [.15, .25, .35, .45, .55, .65].map(k => Math.min(dur * k, maxStart));
  const scored = cands.map(t => ({ t, s: frameScore(src, t + 0.5) }));
  const base = scored[0], best = scored.reduce((a, b) => (b.s > a.s ? b : a));
  return best.s > base.s * 1.25 + 8 ? best.t : base.t;
}

/** preview (6 s silent loop), poster (= preview's first frame) and hero thumb */
function makePreviews(src, si, dir, slug) {
  const start = pickStart(src, si.duration);
  const len = Math.min(6, si.duration);
  const tmpPrev = path.join(dir, '_preview.mp4');
  ff(['-ss', start.toFixed(3), '-t', len.toFixed(3), '-i', src, '-an', '-vf', small(480),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', tmpPrev]);
  const tmpPoster = path.join(dir, '_poster.webp');
  ff(['-ss', start.toFixed(3), '-i', src, '-frames:v', '1', '-vf', small(720), '-c:v', 'libwebp', '-quality', '82', tmpPoster]);
  const preview = putHashed(tmpPrev, dir, 'preview', 'mp4');
  const poster = putHashed(tmpPoster, dir, 'poster', 'webp');
  const thumb = makeThumb(dir, slug, path.join(dir, poster));
  return { preview: `/media/${slug}/${preview}`, poster: `/media/${slug}/${poster}`, thumb, previewStart: +start.toFixed(2), psig: PREVIEW_VERSION };
}

function putHashed(tmp, dir, base, ext) {
  const name = `${base}.${hash8(tmp)}.${ext}`;
  for (const f of fs.readdirSync(dir)) if (f.startsWith(base + '.') && f.endsWith('.' + ext) && f !== name) fs.rmSync(path.join(dir, f));
  fs.renameSync(tmp, path.join(dir, name));
  return name;
}

const prev = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { items: [] };
const prevBySlug = Object.fromEntries((prev.items || []).map(i => [i.slug, i]));

checkCoverage();
fs.mkdirSync(OUT_DIR, { recursive: true });
const items = [];

for (const s of SOURCES) {
  const src = path.join(SRC_DIR, s.file);
  const st = fs.statSync(src);
  const sig = `${PIPELINE_VERSION}:${s.kind}:${st.size}:${Math.round(st.mtimeMs)}`;
  const dir = path.join(OUT_DIR, s.slug);
  const old = prevBySlug[s.slug];
  const forced = FORCE || ONLY.includes(s.slug);
  if (!forced && old && old.sig === sig && fs.existsSync(path.join(ROOT, 'public', old.full))) {
    const fresh = old.psig === PREVIEW_VERSION && ['preview', 'poster', 'thumb'].every(k => old[k] && fs.existsSync(path.join(ROOT, 'public', old[k])));
    if (fresh) { items.push(old); console.log('skip   ', s.slug); continue; }
    console.log('preview', s.slug);
    items.push({ ...old, ...makePreviews(src, info(src), dir, s.slug) });
    continue;
  }
  fs.mkdirSync(dir, { recursive: true });
  const si = info(src);
  console.log('build  ', s.slug, `${si.width}x${si.height}`, si.duration.toFixed(1) + 's', s.kind);

  // full: lightbox playback with sound
  const tmpFull = path.join(dir, '_full.mp4');
  if (s.kind === 'web') {
    fs.copyFileSync(src, tmpFull); // already H.264 + faststart; re-encoding would only lose quality
  } else {
    ff(['-i', src, '-map', '0:v:0', ...(si.hasAudio ? ['-map', '0:a:0', '-c:a', 'aac', '-b:a', '128k'] : ['-an']),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', tmpFull]);
    // grainy / already-efficient sources can grow when re-encoded: ship the original H.264 bytes instead
    if (fs.statSync(tmpFull).size > st.size * 0.9 && si.codec === 'h264') {
      console.log('         re-encode not smaller than source, keeping original bytes');
      fs.copyFileSync(src, tmpFull);
    }
  }

  const full = putHashed(tmpFull, dir, 'full', 'mp4');
  const pv = makePreviews(src, si, dir, s.slug);
  const fi = info(path.join(dir, full));
  items.push({
    slug: s.slug, source: s.file, sig,
    width: fi.width, height: fi.height, duration: +fi.duration.toFixed(2), hasAudio: fi.hasAudio,
    full: `/media/${s.slug}/${full}`, ...pv,
    bytes: fs.statSync(path.join(dir, full)).size,
  });
}

// remove output folders for slugs that no longer exist
for (const d of fs.readdirSync(OUT_DIR)) if (!SOURCES.some(s => s.slug === d)) fs.rmSync(path.join(OUT_DIR, d), { recursive: true });

fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
fs.writeFileSync(MANIFEST, JSON.stringify({ aliases: ALIASES, items }, null, 2) + '\n');
const total = items.reduce((n, i) => n + i.bytes, 0);
console.log(`\n${items.length} pieces · full videos ${(total / 1e6).toFixed(1)} MB → ${path.relative(ROOT, MANIFEST)}`);
