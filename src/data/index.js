import manifest from './projects.json';
import copy from './copy.json';

const bySlug = Object.fromEntries(manifest.items.map(i => [i.slug, i]));

/** All pieces, in the owner's order, with media facts merged with owner copy. */
export const PROJECTS = copy.order.map((slug, idx) => {
  const m = bySlug[slug];
  if (!m) throw new Error(`copy.json lists "${slug}" but the media manifest has no such piece`);
  const c = copy.items[slug] || {};
  return { ...m, idx, title: c.title || slug, desc: c.desc || '', category: c.category || '', ratio: m.width / m.height };
});

if (PROJECTS.length !== manifest.items.length) {
  console.warn('copy.json order does not include every media item');
}

export const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const fmtShort = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60) === 60 ? 59 : Math.round(s % 60)).padStart(2, '0')}`;
export const num = i => String(i + 1).padStart(2, '0');

export function aspectLabel(w, h) {
  const r = w / h;
  const known = [[16 / 9, '16:9'], [9 / 16, '9:16'], [1, '1:1'], [4 / 5, '4:5']];
  const best = known.reduce((a, b) => (Math.abs(b[0] - r) < Math.abs(a[0] - r) ? b : a));
  return best[1];
}
