/**
 * Services / About / Contact / Footer behaviour — ported from the About file's script.
 * Removed with the dropped type-hero: intro timeline, type-in, replay, magnetic button, effect notes.
 * The word-scrub now runs only while the About section is on screen (it used to measure every
 * word on every scroll of the whole page).
 */
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* split text into words/chars, keeping nested elements (original) */
function splitNode(node, mode, counter) {
  counter = counter || { i: 0 };
  Array.prototype.slice.call(node.childNodes).forEach(n => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        if (mode === 'words') {
          const s = document.createElement('span'); s.className = 'wd'; s.textContent = part; frag.appendChild(s);
        } else {
          const w = document.createElement('span'); w.className = 'w';
          Array.prototype.forEach.call(part, c => {
            const ch = document.createElement('span'); ch.className = 'ch'; ch.textContent = c; ch.style.setProperty('--i', counter.i++); w.appendChild(ch);
          });
          frag.appendChild(w);
        }
      });
      node.replaceChild(frag, n);
    } else if (n.nodeType === 1 && !n.querySelector('svg') && n.tagName.toLowerCase() !== 'svg') {
      splitNode(n, mode, counter);
    }
  });
}

export function initAbout() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flash = document.getElementById('flash');

  /* split: chars for [data-split] (services 'move', contact 'move'), words for .scrub paragraphs */
  $$('[data-split]').forEach(el => {
    // keep the word readable for assistive tech once it is split into letters
    const text = el.textContent;
    splitNode(el, 'chars');
    el.querySelectorAll('.w').forEach(w => w.setAttribute('aria-hidden', 'true'));
    const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = text; el.appendChild(sr);
  });
  $$('.scrub').forEach(p => {
    Array.prototype.slice.call(p.childNodes).forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const s = document.createElement('span'); s.className = 'wd'; s.textContent = part; frag.appendChild(s);
        });
        p.replaceChild(frag, n);
      } else if (n.nodeType === 1) {
        n.classList.add('wd');
      }
    });
  });

  /* ---------- scrub opacity (original maths) ---------- */
  const about = document.getElementById('about');
  const wds = $$('.scrub .wd');
  let ticking = false, aboutVisible = false;
  function scrub() {
    ticking = false;
    const h = window.innerHeight, mid = h * 0.78, span = h * 0.22;
    // read all positions, then write all opacities (interleaving forces a style recalc per word)
    const tops = wds.map(w => w.getBoundingClientRect().top);
    wds.forEach((w, i) => {
      if (w.classList.contains('fixed')) return;
      const p = Math.max(0, Math.min(1, (mid - tops[i]) / span));
      if (w.classList.contains('quiet')) w.style.opacity = (0.2 + 0.08 * p).toFixed(3);
      else w.style.opacity = (0.22 + 0.78 * p).toFixed(3);
    });
  }
  const onScroll = () => { if (aboutVisible && !ticking) { ticking = true; requestAnimationFrame(scrub); } };
  if (!reduce) {
    new IntersectionObserver(([e]) => { aboutVisible = e.isIntersecting; if (aboutVisible) scrub(); }, { rootMargin: '20% 0px' }).observe(about);
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    // no initial call: the observer above runs it as soon as About approaches the viewport
  }

  /* ---------- in-view arming (services lines) ---------- */
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('armed'); io.unobserve(e.target); } });
    }, { threshold: .5 });
    $$('#svc li').forEach((li, i) => { li.style.animationDelay = (i * 0.08) + 's'; io.observe(li); });
  }

  /* ---------- freeze-frame ---------- */
  function freeze() {
    document.body.classList.add('frozen'); flash.classList.add('on');
    return sleep(300).then(() => { document.body.classList.remove('frozen'); flash.classList.remove('on'); });
  }

  /* ---------- about peaks (original) ---------- */
  function fire(el) {
    const t = el.getAttribute('data-peak');
    if (t === 'play') {
      const final = el.textContent, glyphs = '#%&@*+=?', n = final.length; let i = 0;
      // lock the word's box while it scrambles: glyphs of different widths would otherwise
      // re-wrap the whole sentence every frame (layout shift). Same look, no reflow.
      el.style.width = el.getBoundingClientRect().width + 'px';
      el.style.whiteSpace = 'nowrap';
      const timer = setInterval(() => {
        let out = '';
        for (let k = 0; k < n; k++) out += (k < i) ? final[k] : glyphs[Math.floor(Math.random() * glyphs.length)];
        el.textContent = out;
        i += 0.5;
        if (i >= n) { clearInterval(timer); el.textContent = final; el.style.width = ''; el.style.whiteSpace = ''; el.classList.add('hit'); setTimeout(freeze, 150); }
      }, 70);
    } else if (t === 'focus') {
      const fks = $$('.fk', el); let j = 0;
      (function hop() {
        fks.forEach(f => f.classList.remove('hot'));
        if (j < fks.length) { fks[j].classList.add('hot'); j++; setTimeout(hop, j === fks.length ? 0 : 1100); }
      })();
    } else if (t === 'shine') {
      el.classList.add('hit'); setTimeout(() => { el.classList.remove('hit'); el.classList.add('done'); }, 1700);
    }
  }
  if ('IntersectionObserver' in window && !reduce) {
    const pio = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting) { pio.unobserve(e.target); fire(e.target); } });
    }, { threshold: .8, rootMargin: '-10% 0px -15% 0px' });
    $$('[data-peak]').forEach(el => pio.observe(el));
  }

  /* ---------- marquee duplicate ---------- */
  const tr = document.getElementById('toolsTrack');
  const clone = tr.innerHTML;
  tr.insertAdjacentHTML('beforeend', clone.replace(/<span/g, '<span aria-hidden="true"'));

  /* ---------- rewind (footer) ---------- */
  document.getElementById('rewind').addEventListener('click', () => {
    const start = window.pageYOffset, dur = Math.min(2600, 600 + start * 0.5); let t0 = null;
    document.body.classList.add('rewinding');
    function step(t) {
      if (t0 === null) t0 = t;
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 2);
      window.scrollTo(0, start * (1 - e));
      if (p < 1) requestAnimationFrame(step); else document.body.classList.remove('rewinding');
    }
    if (reduce) { window.scrollTo(0, 0); document.body.classList.remove('rewinding'); } else requestAnimationFrame(step);
  });
}
