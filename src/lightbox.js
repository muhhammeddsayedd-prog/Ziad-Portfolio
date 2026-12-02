/**
 * Shared lightbox — the hero's morphing modal (ziad-karam-hero/index.html) generalised:
 * it morphs from any source rect (a 3D hero card or a Work tile), plays the real video
 * with sound, and morphs back. Timings/easing are the original's (800 ms open, 220 ms + 650 ms close).
 */
import { PROJECTS, fmt, num, aspectLabel } from './data/index.js';

const EASE = 'cubic-bezier(.77,0,.18,1)';
const ICON_PLAY = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const ICON_PAUSE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
const ICON_SOUND = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const ICON_MUTED = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';

const kf = (r, rad) => ({ left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', borderRadius: rad + 'px' });

export function initLightbox() {
  const $ = id => document.getElementById(id);
  const modal = $('lb'), backdrop = $('lbBackdrop'), poster = $('lbPoster');
  const content = modal.querySelector('.lb-content');
  const box = $('lbVideo'), media = $('lbMedia');
  const bigPlay = $('lbBigPlay'), pp = $('lbPP'), track = $('lbTrack'), prog = $('lbProg'), timeEl = $('lbTime');
  const muteBtn = $('lbMute'), fullBtn = $('lbFull'), closeBtn = $('lbClose');

  let current = null;     // { p, opts }
  let busy = false;
  let raf = 0;
  const listeners = new Set();

  /* ---------- geometry ---------- */
  function finalRect(p) {
    const iw = innerWidth, ih = innerHeight;
    if (iw < 760) {
      const w = iw * .92, h = ih * .86;
      return { x: (iw - w) / 2, y: (ih - h) / 2, w, h, vw: w, vh: Math.min(w / p.ratio, h * .62) };
    }
    const maxW = Math.min(1240, iw * .88), maxH = ih * .8;
    const infoW = Math.max(300, Math.min(420, iw * .26));
    const vh = Math.min(maxH, (maxW - infoW) / p.ratio);
    const vw = vh * p.ratio;
    const w = vw + infoW, h = vh;
    return { x: (iw - w) / 2, y: (ih - h) / 2, w, h, vw, vh };
  }

  function layout() {
    const f = finalRect(current.p);
    content.style.width = f.w + 'px';
    content.style.height = f.h + 'px';
    if (innerWidth >= 760) {
      content.style.setProperty('--lb-vw', f.vw + 'px');
      box.style.height = f.h + 'px';
    } else {
      content.style.removeProperty('--lb-vw');
      box.style.height = f.vh + 'px';
    }
    return f;
  }

  /* ---------- content ---------- */
  function fill(p) {
    poster.style.backgroundImage = `url("${p.poster}")`;
    $('lbIdx').textContent = `${num(p.idx)} / ${PROJECTS.length} · ${p.category || aspectLabel(p.width, p.height)}`;
    $('lbTitle').textContent = p.title;
    const desc = $('lbDesc');
    desc.textContent = p.desc; desc.hidden = !p.desc;
    $('lbMeta').innerHTML = [['Duration', fmt(p.duration)], ['Format', `${aspectLabel(p.width, p.height)} · ${p.width}×${p.height}`]]
      .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    $('lbTag').textContent = p.title.toUpperCase();
    media.poster = p.poster;
    media.src = p.full;
    media.muted = false;
    updateTime();
  }

  /* ---------- playback ---------- */
  function play() {
    const pr = media.play();
    if (pr && pr.catch) pr.catch(() => {
      // autoplay with sound refused (no user activation left): fall back to muted, user can unmute
      if (!current) return;
      media.muted = true;
      media.play().catch(() => {});
    });
  }
  const toggle = () => (media.paused ? play() : media.pause());

  function updateTime() {
    const d = media.duration || (current && current.p.duration) || 0;
    const t = media.currentTime || 0;
    prog.style.width = (d ? t / d * 100 : 0) + '%';
    timeEl.textContent = `${fmt(t)} / ${fmt(d)}`;
    track.setAttribute('aria-valuenow', String(Math.round(d ? t / d * 100 : 0)));
    track.setAttribute('aria-valuetext', `${fmt(t)} of ${fmt(d)}`);
  }
  function loop() { updateTime(); raf = requestAnimationFrame(loop); }
  function setPlayingUI() {
    const on = !media.paused && !media.ended;
    box.classList.toggle('playing', on);
    pp.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
    pp.setAttribute('aria-label', on ? 'Pause' : 'Play');
    cancelAnimationFrame(raf);
    if (on) raf = requestAnimationFrame(loop); else updateTime();
  }
  function setMuteUI() {
    muteBtn.innerHTML = media.muted ? ICON_MUTED : ICON_SOUND;
    muteBtn.setAttribute('aria-label', media.muted ? 'Unmute' : 'Mute');
  }
  media.addEventListener('play', setPlayingUI);
  media.addEventListener('pause', setPlayingUI);
  media.addEventListener('ended', setPlayingUI);
  media.addEventListener('volumechange', setMuteUI);
  media.addEventListener('loadedmetadata', updateTime);
  media.loop = true;

  bigPlay.addEventListener('click', play);
  pp.addEventListener('click', toggle);
  media.addEventListener('click', toggle);
  muteBtn.addEventListener('click', () => { media.muted = !media.muted; });
  fullBtn.addEventListener('click', () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    if (media.requestFullscreen) media.requestFullscreen().catch(() => {});
    else if (media.webkitEnterFullscreen) media.webkitEnterFullscreen();
  });

  function seekFromEvent(e) {
    const r = track.getBoundingClientRect();
    const k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    if (media.duration) media.currentTime = k * media.duration;
    updateTime();
  }
  track.addEventListener('pointerdown', e => {
    track.setPointerCapture(e.pointerId); seekFromEvent(e);
    const move = ev => seekFromEvent(ev);
    const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); };
    track.addEventListener('pointermove', move); track.addEventListener('pointerup', up);
  });
  track.addEventListener('keydown', e => {
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    media.currentTime = Math.max(0, Math.min(media.duration || 0, media.currentTime + step));
    updateTime();
  });

  /* ---------- open / close ---------- */
  function lockScroll(on) {
    const sb = innerWidth - document.documentElement.clientWidth;
    document.body.style.paddingRight = on && sb > 0 ? sb + 'px' : '';
    document.body.classList.toggle('lb-open', on);
  }

  /**
   * @param p     project
   * @param opts  { from: rect (viewport px), radius?, trigger?: HTMLElement,
   *                onShow?(), returnRect?(): rect|null, onClosed?() }
   */
  function open(p, opts = {}) {
    if (current || busy) return false;
    busy = true;
    current = { p, opts };
    fill(p);
    play(); // inside the user's click → sound allowed
    modal.hidden = false;
    const to = layout();
    const from = opts.from || { x: to.x + to.w / 2 - 20, y: to.y + to.h / 2 - 20, w: 40, h: 40 };
    lockScroll(true);
    backdrop.classList.add('on');
    listeners.forEach(fn => fn(true, p));
    opts.onShow && opts.onShow();
    const anim = modal.animate([kf(from, opts.radius ?? from.w * .07), kf(to, 36)], { duration: 800, easing: EASE, fill: 'forwards' });
    anim.onfinish = () => {
      Object.assign(modal.style, kf(to, 36)); anim.cancel();
      modal.classList.add('ready'); busy = false;
      closeBtn.focus({ preventScroll: true });
    };
    return true;
  }

  function close() {
    if (!current || busy) return;
    busy = true;
    media.pause();
    modal.classList.remove('ready');
    backdrop.classList.remove('on');
    const { p, opts } = current;
    listeners.forEach(fn => fn(false, p));
    setTimeout(() => {
      const from = { x: modal.offsetLeft, y: modal.offsetTop, w: modal.offsetWidth, h: modal.offsetHeight };
      const back = (opts.returnRect && opts.returnRect()) || (opts.from) ||
        { x: from.x + from.w / 2 - 20, y: from.y + from.h / 2 - 20, w: 40, h: 40 };
      const anim = modal.animate([kf(from, 36), kf(back, opts.radius ?? back.w * .07)], { duration: 650, easing: EASE, fill: 'forwards' });
      anim.onfinish = () => {
        modal.hidden = true; anim.cancel();
        media.removeAttribute('src'); media.load();
        lockScroll(false);
        current = null; busy = false;
        opts.onClosed && opts.onClosed();
        if (opts.trigger) opts.trigger.focus({ preventScroll: true });
      };
    }, 220);
  }

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', close);
  addEventListener('keydown', e => {
    if (!current) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === ' ' && !busy && !(e.target instanceof HTMLButtonElement) && e.target !== track) { e.preventDefault(); toggle(); return; }
    if (e.key === 'Tab') { // focus trap
      const f = [...modal.querySelectorAll('button, [tabindex="0"]')].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!modal.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  });
  addEventListener('resize', () => {
    if (current && !busy) { const f = layout(); Object.assign(modal.style, kf(f, 36)); }
  });

  setPlayingUI(); setMuteUI();

  return {
    open, close,
    isOpen: () => !!current,
    /** subscribe to open/close: fn(isOpen, project) */
    onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
