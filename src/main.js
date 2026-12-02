import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource/instrument-sans/latin-400.css';
import '@fontsource/instrument-sans/latin-500.css';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-500.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/hero.css';
import './styles/sections.css';
import './styles/lightbox.css';

import { initLightbox } from './lightbox.js';
import { initHero } from './sections/hero.js';
import { initWork } from './sections/work.js';
import { initAbout } from './sections/about.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lightbox = initLightbox();

initWork(document.getElementById('work'), lightbox);
initAbout();
initHero(document.getElementById('hero'), lightbox);

/* header slides in once the hero (which has its own nav) has scrolled away */
const header = document.getElementById('siteHeader');
new IntersectionObserver(([e]) => header.classList.toggle('on', !e.isIntersecting), { rootMargin: '-64px 0px 0px 0px' }) // > header height: an edge-touching hero counts as intersecting
  .observe(document.getElementById('hero'));

/* in-page anchors: smooth scroll (instant under reduced motion), focus the target for keyboard users */
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return;
  const id = a.getAttribute('href').slice(1);
  const target = id === 'top' ? document.body : document.getElementById(id);
  if (!target) return;
  e.preventDefault();
  const top = id === 'top' ? 0 : target.getBoundingClientRect().top + scrollY - (id === 'hero' ? 0 : 60);
  scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
  history.replaceState(null, '', id === 'top' ? location.pathname : '#' + id);
  if (id !== 'top') { target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
});
