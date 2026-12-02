/**
 * Work — replaces the About file's 4 placeholder reel cards with every real piece.
 * Card look (thumb, spinning conic bg, orange play disc, n / title / runtime) is the original's.
 * Each card keeps the media's true aspect ratio; previews load lazily and play only while visible.
 */
import { PROJECTS, num, fmtShort } from '../data/index.js';

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function cardHTML(p) {
  return `
  <button class="reel" type="button" data-slug="${p.slug}" data-c="${esc(p.category)}" aria-label="Play ${esc(p.title)} (${fmtShort(p.duration)})">
    <div class="thumb" style="aspect-ratio:${p.width}/${p.height}">
      <img src="${p.poster}" alt="" width="${p.width}" height="${p.height}" loading="lazy" decoding="async">
      <video muted loop playsinline preload="none" poster="${p.poster}" data-src="${p.preview}" aria-hidden="true" tabindex="-1"></video>
      <div class="play"></div>
    </div>
    <div class="reel-meta"><span class="n">${num(p.idx)}</span><span class="t">${esc(p.title)}</span><span class="d">${fmtShort(p.duration)}</span></div>
    ${p.desc ? `<p>${esc(p.desc)}</p>` : ''}
  </button>`;
}

export function initWork(root, lightbox) {
  const lead = root.querySelector('#workLead');
  const grid = root.querySelector('#workGrid');
  const tabs = root.querySelector('#workTabs');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // first piece (landscape showreel) leads full-width; the rest go in the masonry
  const [first, ...rest] = PROJECTS;
  lead.innerHTML = cardHTML(first);
  grid.innerHTML = rest.map(p => `<li>${cardHTML(p)}</li>`).join('');

  /* masonry spans: each item spans ceil(height / 4px) grid rows */
  const ROW = 4;
  // Spans come from ResizeObserver's own measurements (no forced layout). It reports every card once
  // after the first layout, then again only when a card's height changes (column width, font load).
  const spanRO = new ResizeObserver(entries => {
    for (const e of entries) {
      const h = e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height;
      e.target.parentElement.style.setProperty('--span', String(Math.ceil(h / ROW)));
    }
  });
  [...grid.children].forEach(li => spanRO.observe(li.firstElementChild));

  const bySlug = Object.fromEntries(PROJECTS.map(p => [p.slug, p]));
  const buttons = [...root.querySelectorAll('.reel')];

  /* ---------- open in lightbox ---------- */
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const p = bySlug[btn.dataset.slug];
      const thumb = btn.querySelector('.thumb');
      const r = thumb.getBoundingClientRect();
      lightbox.open(p, {
        from: { x: r.left, y: r.top, w: r.width, h: r.height }, radius: 10, trigger: btn,
        returnRect: () => { const b = thumb.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; },
      });
    });
  });

  /* ---------- lazy previews: play only while visible ---------- */
  const videos = new Map(); // thumb -> video
  let paused = false;       // all previews paused while the lightbox is open
  const visible = new Set();

  const playIn = thumb => {
    const v = videos.get(thumb);
    if (!v.getAttribute('src')) v.src = v.dataset.src;
    const pr = v.play();
    if (pr && pr.catch) pr.catch(() => {}); // e.g. iOS Low Power Mode: poster stays
  };

  if (!reduce && 'IntersectionObserver' in window) {
    buttons.forEach(btn => {
      const thumb = btn.querySelector('.thumb');
      const v = thumb.querySelector('video');
      videos.set(thumb, v);
      v.addEventListener('playing', () => thumb.classList.add('live'));
      v.addEventListener('pause', () => thumb.classList.remove('live'));
    });
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting) { visible.add(e.target); if (!paused) playIn(e.target); }
        else { visible.delete(e.target); videos.get(e.target).pause(); }
      }
    }, { threshold: .25 });
    videos.forEach((_, thumb) => io.observe(thumb));

    lightbox.onChange(isOpen => {
      paused = isOpen;
      if (isOpen) videos.forEach(v => v.pause());
      else visible.forEach(playIn);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) videos.forEach(v => v.pause());
      else if (!paused) visible.forEach(playIn);
    });
  } else {
    // reduced motion: posters only, no autoplaying previews
    root.querySelectorAll('.thumb video').forEach(v => v.remove());
  }

  /* ---------- filter tabs (only once categories exist in copy.json) ---------- */
  const cats = [...new Set(PROJECTS.map(p => p.category).filter(Boolean))];
  if (cats.length) {
    tabs.hidden = false;
    tabs.innerHTML = ['all', ...cats].map((c, i) =>
      `<button class="tab" type="button" aria-pressed="${i === 0}" data-f="${esc(c)}">${c === 'all' ? 'All' : esc(c)}</button>`).join('');
    tabs.addEventListener('click', e => {
      const t = e.target.closest('.tab'); if (!t) return;
      tabs.querySelectorAll('.tab').forEach(x => x.setAttribute('aria-pressed', String(x === t)));
      const f = t.dataset.f;
      buttons.forEach(b => {
        const show = f === 'all' || b.dataset.c === f;
        (b.closest('li') || b).hidden = !show;
      });
    });
  }
}
