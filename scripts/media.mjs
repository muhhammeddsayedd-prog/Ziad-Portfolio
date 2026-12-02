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
const PIPELINE_VERSION = 3;

/**
 * Every real media file in the source folder must be listed here (or in ALIASES).
 * kind 'master' = 1080p original → re-encoded; kind 'web' = already web-encoded → copied as-is.
 */
export const SOURCES = [
  { slug: 'eram-group-showreel',            file: 'eram group showreel vid final.mp4',         kind: 'master' },
  { slug: 'burghr-new-branch',              file: 'Burghr New branch Vid.mp4',                 kind: 'master' },
  { slug: 'el-santo-reel',                  file: 'EL SANTO REEL.mp4',                         kind: 'master' },
  { slug: 'elevate-reel-branding',          file: 'Elevate Reel 1 branding.mp4',               kind: 'master' },
  { slug: 'eram-media-ep01-brand-identity', file: 'Eram meida ep 01 (brand identity).mp4',     kind: 'master' },
  { slug: 'post-7-pool',                    file: 'POST 7 POOL.mp4',                           kind: 'master' },
  { slug: 'tbm-demand-attention',           file: 'TBM demand attention.mp4',                  kind: 'master' },
  { slug: 'club-01-type-animation',         file: 'club 01 type animation.mp4',                kind: 'master' },
  { slug: 'eram-group-02',                  file: 'eram group vid 02.mp4',                     kind: 'master' },
  { slug: 'eram-media-eid-fitr',            file: 'eram media eid fitr vid.mp4',               kind: 'master' },
  { slug: 'eram-media-ep02-positioning',    file: 'eram media ep 02 positioning vid.mp4',      kind: 'master' },
  { slug: 'eram-soft-01',                   file: 'eram soft video 01.mp4',                    kind: 'master' },
  { slug: 'outrun-deadlines',               file: 'outrun deadlines.mp4',                      kind: 'master' },
  { slug: 'saudi-national-day',             file: 'saudi national day.mp4',                    kind: 'master' },
  { slug: 'tbm-branding-motion',            file: 'tbm branding motion 15s.mp4',               kind: 'master' },
  { slug: 'vip-baloot-tamatem',             file: 'landing page/VIP Baloot Tamatem agency.mp4', kind: 'master' },
  ...[
    'arcan-calendar', 'burghr-cola', 'burghr-food', 'burghr-website', 'club-01',
    'el-santo-tacos-motion', 'elevate-site', 'eramex-cities-routes', 'eramex-eid', 'eramex-vsl',
    'eramgroup-brands', 'erammedia-cube-journey', 'erammedia-egypt-branding', 'marmar-logo',
    'mascot-animation', 'mega-home-logo', 'nafisa', 'summer-is-here', 'tbm-logo', 'tbm-shapes-motion',
  ].map(slug => ({ slug, file: `${slug}/full.mp4`, kind: 'web' })),
];
/** Source files that are intentionally represented by another entry (verified duplicates). */
export const ALIASES = {
  'Logo animation.gif': 'marmar-logo', // frame-identical to marmar-logo/full.mp4 (see AUDIT.md §5)
};
/** Files that are derived assets of a 'web' entry, not separate pieces. */
const DERIVED = /(^|\/)(preview\.mp4|poster\.jpg)$/;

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
  if (!forced && old && old.sig === sig && ['full', 'preview', 'poster'].every(k => fs.existsSync(path.join(ROOT, 'public', old[k])))) {
    if (!old.thumb || !fs.existsSync(path.join(ROOT, 'public', old.thumb))) old.thumb = makeThumb(dir, s.slug, path.join(ROOT, 'public', old.poster));
    items.push(old); console.log('skip   ', s.slug); continue;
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

  // preview: 6 s silent loop for the grid, ~15% in so it skips black openings
  const start = si.duration <= 6.2 ? 0 : Math.min(si.duration * 0.15, si.duration - 6);
  const len = Math.min(6, si.duration);
  const small = (n) => `scale='if(gt(iw,ih),-2,${n})':'if(gt(iw,ih),${n},-2)':flags=lanczos`;
  const tmpPrev = path.join(dir, '_preview.mp4');
  ff(['-ss', start.toFixed(3), '-t', len.toFixed(3), '-i', src, '-an', '-vf', small(480),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', tmpPrev]);

  // poster: the preview's first frame, so there is no jump when the preview starts
  const tmpPoster = path.join(dir, '_poster.webp');
  ff(['-ss', start.toFixed(3), '-i', src, '-frames:v', '1', '-vf', small(720), '-c:v', 'libwebp', '-quality', '82', tmpPoster]);

  const full = putHashed(tmpFull, dir, 'full', 'mp4');
  const preview = putHashed(tmpPrev, dir, 'preview', 'mp4');
  const poster = putHashed(tmpPoster, dir, 'poster', 'webp');
  const thumb = makeThumb(dir, s.slug, path.join(dir, poster));
  const fi = info(path.join(dir, full));
  items.push({
    slug: s.slug, source: s.file, sig,
    width: fi.width, height: fi.height, duration: +fi.duration.toFixed(2), hasAudio: fi.hasAudio,
    full: `/media/${s.slug}/${full}`, preview: `/media/${s.slug}/${preview}`, poster: `/media/${s.slug}/${poster}`, thumb,
    bytes: fs.statSync(path.join(dir, full)).size,
  });
}

// remove output folders for slugs that no longer exist
for (const d of fs.readdirSync(OUT_DIR)) if (!SOURCES.some(s => s.slug === d)) fs.rmSync(path.join(OUT_DIR, d), { recursive: true });

fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
fs.writeFileSync(MANIFEST, JSON.stringify({ aliases: ALIASES, items }, null, 2) + '\n');
const total = items.reduce((n, i) => n + i.bytes, 0);
console.log(`\n${items.length} pieces · full videos ${(total / 1e6).toFixed(1)} MB → ${path.relative(ROOT, MANIFEST)}`);
