/**
 * 3D hero — ported from ziad-karam-hero/index.html.
 * Scene, stars, haze, shooting stars, card corridor, turn curve, speeds and the morph are unchanged.
 * Changes: cards show the real pieces (poster textures) instead of mock data; clicking opens the
 * shared lightbox with the real video; coordinates are canvas-relative (the hero now scrolls with
 * the page); the render loop pauses when the hero is off-screen or the tab is hidden.
 */
import {
  WebGLRenderer, Scene, Fog, PerspectiveCamera, Color, BufferGeometry, BufferAttribute, ShaderMaterial,
  Points, AdditiveBlending, Mesh, PlaneGeometry, Shape, ShapeGeometry, CanvasTexture, SRGBColorSpace,
  MeshBasicMaterial, Vector2, Vector3, Raycaster, Clock,
} from 'three';
import { PROJECTS, fmt, fmtShort, num, aspectLabel } from '../data/index.js';

const TAU = Math.PI * 2;

export function initHero(root, lightbox) {
  const canvas = root.querySelector('#heroStage');
  const label = document.getElementById('heroLabel');
  const speedBar = document.getElementById('heroSpeedBar');
  const speedVal = document.getElementById('heroSpeedVal');

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    root.classList.add('no-webgl'); // headline/nav still render; Work grid gives access to everything
    return () => {};
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x0c0c0d, 1);

  const scene = new Scene();
  scene.fog = new Fog(0x0c0c0d, 18, 92);
  const camera = new PerspectiveCamera(55, 1, .1, 200);
  const CAM_Z = 10;
  camera.position.set(0, 0, CAM_Z);

  /* ---------- card textures: real poster + the original editorial overlay ---------- */
  const TEX_W = 512, TEX_H = 717;
  const images = new Array(PROJECTS.length).fill(null);

  function fitTitle(ctx, text, maxW) {
    for (let fs = 62; fs >= 34; fs -= 4) {
      ctx.font = `800 ${fs}px "Bricolage Grotesque Variable", "Bricolage Grotesque", sans-serif`;
      const words = text.split(' ');
      const lines = [''];
      for (const w of words) {
        const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
        if (ctx.measureText(t).width <= maxW || !lines[lines.length - 1]) lines[lines.length - 1] = t; else lines.push(w);
      }
      if (lines.length <= 2 && lines.every(l => ctx.measureText(l).width <= maxW)) return { fs, lines };
    }
    return { fs: 34, lines: [text] };
  }

  function drawCard(cv, p, i) {
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#141416'; ctx.fillRect(0, 0, TEX_W, TEX_H);
    const img = images[i];
    if (img) { // cover-fit the poster
      const s = Math.max(TEX_W / img.naturalWidth, TEX_H / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ctx.drawImage(img, (TEX_W - w) / 2, (TEX_H - h) / 2, w, h);
    }
    // overlay (original)
    const g = ctx.createLinearGradient(0, TEX_H * .5, 0, TEX_H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.82)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, TEX_W, TEX_H);
    const tg = ctx.createLinearGradient(0, 0, 0, 110); tg.addColorStop(0, 'rgba(0,0,0,.45)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = tg; ctx.fillRect(0, 0, TEX_W, 110);
    ctx.fillStyle = '#fff';
    ctx.font = '500 20px "DM Mono", monospace'; ctx.textBaseline = 'top';
    ctx.fillText(num(i) + ' / ' + PROJECTS.length, 32, 30);
    ctx.textAlign = 'right'; ctx.fillText(fmtShort(p.duration), TEX_W - 32, 30); ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const { fs, lines } = fitTitle(ctx, p.title, TEX_W - 60);
    lines.forEach((l, k) => ctx.fillText(l, 30, TEX_H - 70 - (lines.length - 1 - k) * fs * .95));
    ctx.globalAlpha = .7; ctx.font = '400 19px "DM Mono", monospace';
    ctx.fillText((p.category ? p.category.toUpperCase() + '  ·  ' : '') + aspectLabel(p.width, p.height), 32, TEX_H - 36);
    ctx.globalAlpha = 1;
  }

  // Every card starts on one shared dark placeholder; its real texture is drawn ONCE (fonts + poster ready)
  // and swapped in at most 2 per frame, so the GPU never re-uploads 36 large textures at once.
  const ph = document.createElement('canvas'); ph.width = ph.height = 4;
  const phCtx = ph.getContext('2d'); phCtx.fillStyle = '#141416'; phCtx.fillRect(0, 0, 4, 4);
  const placeholder = new CanvasTexture(ph); placeholder.colorSpace = SRGBColorSpace;
  const textures = PROJECTS.map(() => placeholder);
  const ready = [];          // indices whose final texture is built and waiting to be swapped in
  const toDraw = [];         // indices whose poster + fonts are ready; drawn one per frame (no long tasks)
  let fontsLoaded = false;
  function finalize(i) {
    const cv = document.createElement('canvas'); cv.width = TEX_W; cv.height = TEX_H;
    drawCard(cv, PROJECTS[i], i);
    const tex = new CanvasTexture(cv);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    textures[i] = tex; ready.push(i);
  }
  function swapReady() {
    if (fontsLoaded && toDraw.length) finalize(toDraw.shift());
    for (let n = 0; n < 2 && ready.length; n++) {
      const i = ready.shift();
      for (const c of cards) if (c.pi === i) { c.mesh.material.map = textures[i]; c.mesh.material.needsUpdate = true; }
    }
  }

  /* ---------- starlight (unchanged) ---------- */
  const STAR_COLORS = [[1, .97, .9], [1, .88, .66], [.98, .8, .55], [1, .93, .84], [.95, .78, .72]].map(c => new Color(...c));
  function makeStars(count) {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    const size = new Float32Array(count), phase = new Float32Array(count), spd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = Math.random(), v = Math.random();
      const theta = u * TAU, cosPhi = 1 - Math.pow(v, 1.35) * 1.15;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const r = 120 + Math.random() * 40;
      pos[i * 3] = Math.cos(theta) * sinPhi * r * 1.2;
      pos[i * 3 + 1] = Math.sin(theta) * sinPhi * r * .8;
      pos[i * 3 + 2] = CAM_Z - cosPhi * r;
      const c = STAR_COLORS[(Math.random() * STAR_COLORS.length) | 0];
      col.set([c.r, c.g, c.b], i * 3);
      const big = Math.random() < .04;
      size[i] = big ? 3.2 + Math.random() * 2.2 : .9 + Math.pow(Math.random(), 3) * 2.2;
      phase[i] = Math.random() * TAU;
      spd[i] = .4 + Math.random() * 2.2;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    g.setAttribute('aSize', new BufferAttribute(size, 1));
    g.setAttribute('aPhase', new BufferAttribute(phase, 1));
    g.setAttribute('aSpeed', new BufferAttribute(spd, 1));
    const mat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uDim: { value: 1 } },
      vertexShader: `
        attribute float aSize; attribute float aPhase; attribute float aSpeed;
        uniform float uTime; uniform float uPR;
        varying vec3 vCol; varying float vTw;
        void main(){
          vCol = color;
          float tw = .55 + .45*sin(uTime*aSpeed + aPhase);
          tw *= .85 + .15*sin(uTime*aSpeed*3.7 + aPhase*2.0);
          vTw = tw;
          gl_PointSize = aSize * uPR * (.7 + .6*tw) * 2.6;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        }`,
      fragmentShader: `
        uniform float uDim;
        varying vec3 vCol; varying float vTw;
        void main(){
          float d = length(gl_PointCoord - .5);
          float core = smoothstep(.2, .0, d);
          float glow = pow(smoothstep(.5, .0, d), 2.0) * .85;
          float a = (core + glow) * vTw * uDim;
          if(a < .01) discard;
          gl_FragColor = vec4(vCol * (core*1.6 + glow), a);
        }`,
      vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
    });
    return new Points(g, mat);
  }
  const stars = makeStars(innerWidth < 760 ? 3000 : 6500);
  scene.add(stars);

  const haze = new Mesh(new PlaneGeometry(260, 160), new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; void main(){
      vec2 p = (vUv - .5) * vec2(1.6, 1.0);
      float d = length(p);
      float a = smoothstep(.55, .0, d) * .10;
      gl_FragColor = vec4(vec3(1., .78, .52) * a, a);
    }`,
  }));
  haze.position.z = -140;
  scene.add(haze);

  const shootMat = () => new ShaderMaterial({
    uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uA; varying vec2 vUv; void main(){
      float tail = pow(vUv.x, 3.0);
      float w = 1.0 - abs(vUv.y - .5)*2.0;
      float a = tail * w * w * uA;
      gl_FragColor = vec4(vec3(1., .92, .78) * a, a);
    }`,
  });
  const shooters = Array.from({ length: 3 }, () => {
    const m = new Mesh(new PlaneGeometry(16, .22), shootMat());
    m.visible = false; scene.add(m);
    return { m, life: 0, dur: 1, vx: 0, vy: 0, next: 2 + Math.random() * 6 };
  });
  function updateShooters(dt) {
    for (const s of shooters) {
      if (!s.m.visible) {
        s.next -= dt;
        if (s.next <= 0) {
          const dir = Math.random() < .5 ? 1 : -1;
          const rot = Math.atan2(-(.3 + Math.random() * .4), dir);
          s.m.position.set(-dir * (20 + Math.random() * 60), 25 + Math.random() * 35, -120);
          s.m.rotation.z = rot;
          const sp = 70 + Math.random() * 40;
          s.vx = Math.cos(rot) * sp; s.vy = Math.sin(rot) * sp;
          s.life = 0; s.dur = .9 + Math.random() * .6; s.m.visible = true;
        }
        continue;
      }
      s.life += dt;
      const t = s.life / s.dur;
      s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt;
      s.m.material.uniforms.uA.value = Math.sin(Math.PI * Math.min(1, t)) * .9;
      if (t >= 1) { s.m.visible = false; s.next = 4 + Math.random() * 8; }
    }
  }

  function roundedRectGeo(w, h, r, seg = 8) {
    const s = new Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new ShapeGeometry(s, seg);
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (pos.getX(k) - x) / w, (pos.getY(k) - y) / h);
    return g;
  }
  const CW = 3, CH = CW * TEX_H / TEX_W, CR = .2;
  const cardGeo = roundedRectGeo(CW, CH, CR);
  const edgeGeo = roundedRectGeo(CW + .1, CH + .1, CR + .05);

  /* ---------- card corridor (unchanged) ---------- */
  const SPAWN_Z = 12, FAR_Z = -100, DEPTH = SPAWN_Z - FAR_Z, N = 46;
  const cards = [];
  const R = Math.random;
  const DEG = Math.PI / 180;
  function placeCard(c, z) {
    c.side = c.side ?? (cards.length % 2 ? 1 : -1);
    c.x = c.side * (2.9 + R() * 4.8);
    c.y = (R() - .5) * 6.6;
    c.z = z;
    c.ryEnd = -c.side * (80 + R() * 10) * DEG;
    c.rxEnd = (R() - .5) * 40 * DEG;
    c.rzEnd = (R() - .5) * 24 * DEG;
    c.s = .8 + R() * .5;
    c.phase = R() * TAU;
    c.f1 = .35 + R() * .35; c.f2 = .3 + R() * .4; c.f3 = .25 + R() * .3;
  }
  const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const START_DIST = 4;
  const TURN_FROM = START_DIST / .30, TURN_TO = START_DIST / .10;
  for (let i = 0; i < N; i++) {
    const pi = i % PROJECTS.length;
    const mat = new MeshBasicMaterial({ map: textures[pi], fog: true });
    const mesh = new Mesh(cardGeo, mat);
    const edge = new Mesh(edgeGeo, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    edge.position.z = -.01; mesh.add(edge);
    const c = { mesh, edge, pi, h: 0, dim: 1, side: i % 2 ? 1 : -1 };
    placeCard(c, SPAWN_Z - (i + R() * .6) * DEPTH / N);
    mesh.userData.card = c;
    scene.add(mesh); cards.push(c);
  }

  // load poster thumbnails progressively (the stream starts immediately with placeholders)
  let cancelled = false;
  const fontsReady = (document.fonts ? Promise.all([
    document.fonts.load('800 62px "Bricolage Grotesque Variable"'),
    document.fonts.load('500 20px "DM Mono"'), document.fonts.load('400 19px "DM Mono"'),
  ]).catch(() => {}) : Promise.resolve());
  fontsReady.then(() => { fontsLoaded = true; });
  (async () => {
    const queue = PROJECTS.map((p, i) => i);
    const worker = async () => {
      while (queue.length && !cancelled) {
        const i = queue.shift();
        const img = new Image();
        img.decoding = 'async';
        img.src = PROJECTS[i].thumb;
        let ok = true;
        try { await img.decode(); } catch { ok = false; } // missing poster: card still gets its type
        if (cancelled) return;
        if (ok) images[i] = img;
        toDraw.push(i);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  })();

  /* ---------- state / interaction ---------- */
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const BASE_SPEED = reduceMotion ? 1.6 : 7 * .7;
  const HOVER_SPEED = .3;
  let speed = 1, targetSpeed = 1;
  let hovered = null, openCard = null;
  const pointer = new Vector2(), ndc = { x: 0, y: 0, inside: false };
  const raycaster = new Raycaster();
  const meshes = cards.map(c => c.mesh);
  let rect = canvas.getBoundingClientRect();

  function setNdc(e) {
    rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    ndc.inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    ndc.x = x / rect.width * 2 - 1; ndc.y = -(y / rect.height * 2 - 1);
  }
  const onPointerMove = e => { if (e.pointerType !== 'touch') setNdc(e); };
  const onPointerLeave = () => { ndc.inside = false; };
  addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', e => {
    setNdc(e);
    const hit = pick();
    if (e.pointerType === 'touch' || !matchMedia('(hover:hover)').matches) ndc.inside = false;
    if (hit && !openCard && !lightbox.isOpen()) open(hit);
  });

  function pick() {
    if (!ndc.inside) return null;
    pointer.set(ndc.x, ndc.y);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(meshes, false);
    return hits.length ? hits[0].object.userData.card : null;
  }

  /* hover label */
  const lIdx = label.querySelector('.idx'), lTitle = label.querySelector('.ttl'), lMeta = label.querySelector('.meta');
  let labelFor = null;
  const v3 = new Vector3();
  function toScreen(mesh, lx, ly) { // viewport px
    v3.set(lx, ly, 0).applyMatrix4(mesh.matrixWorld).project(camera);
    return { x: rect.left + (v3.x + 1) / 2 * rect.width, y: rect.top + (1 - v3.y) / 2 * rect.height };
  }
  function updateLabel() {
    const c = openCard ? null : hovered;
    if (c !== labelFor) {
      labelFor = c;
      if (c) {
        const p = PROJECTS[c.pi];
        lIdx.textContent = `${num(c.pi)} — ${p.category || aspectLabel(p.width, p.height)}`;
        lTitle.textContent = p.title;
        lMeta.textContent = `${fmt(p.duration)} · ${p.width}×${p.height}`;
      }
      label.classList.toggle('on', !!c);
    }
    if (!c) return;
    const sc = toScreen(c.mesh, 0, 0);
    const toRight = sc.x < rect.left + rect.width / 2;
    const a = toScreen(c.mesh, (toRight ? 1 : -1) * CW / 2, CH / 2);
    label.classList.toggle('right', !toRight);
    const lx = toRight ? a.x + 22 : a.x - 22 - label.offsetWidth;
    const ly = Math.max(rect.top + 80, Math.min(rect.top + rect.height - label.offsetHeight - 20, a.y));
    label.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
  }

  function cardRect(c) {
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => toScreen(c.mesh, sx * CW / 2, sy * CH / 2));
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }

  function open(c) {
    openCard = c; hovered = c; targetSpeed = 0;
    rect = canvas.getBoundingClientRect();
    const ok = lightbox.open(PROJECTS[c.pi], {
      from: cardRect(c),
      onShow: () => { c.mesh.visible = false; root.classList.add('dim'); label.classList.remove('on'); labelFor = null; },
      returnRect: () => { rect = canvas.getBoundingClientRect(); return cardRect(c); },
      onClosed: () => { c.mesh.visible = true; openCard = null; targetSpeed = 1; },
    });
    if (!ok) { openCard = null; targetSpeed = 1; }
  }
  const offLb = lightbox.onChange(isOpen => { if (!isOpen && openCard) root.classList.remove('dim'); });

  /* ---------- loop ---------- */
  const clock = new Clock();
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (dt, tau) => 1 - Math.exp(-dt / tau);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = innerWidth < 760 ? 72 : 55;
    camera.updateProjectionMatrix();
    rect = canvas.getBoundingClientRect();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
  const onScroll = () => { rect = canvas.getBoundingClientRect(); };
  addEventListener('scroll', onScroll, { passive: true });

  function tick() {
    const dt = Math.min(clock.getDelta(), 1 / 20), time = clock.elapsedTime;

    if (!openCard && !lightbox.isOpen()) {
      hovered = pick();
      targetSpeed = hovered ? HOVER_SPEED : 1;
      canvas.style.cursor = hovered ? 'pointer' : '';
    }

    speed = lerp(speed, targetSpeed, damp(dt, .1));
    speedBar.style.transform = `scaleX(${speed})`;
    speedVal.textContent = speed.toFixed(2) + '×';

    const px = openCard ? 0 : (ndc.inside ? ndc.x : 0), py = openCard ? 0 : (ndc.inside ? ndc.y : 0);
    camera.position.x = lerp(camera.position.x, px * .9, damp(dt, .6));
    camera.position.y = lerp(camera.position.y, py * .5, damp(dt, .6));
    camera.lookAt(0, 0, -40);

    const anyFocus = !!(hovered || openCard);
    for (const c of cards) {
      const dist = CAM_Z - c.z;
      const e = easeInOut(clamp01((dist - TURN_FROM) / (TURN_TO - TURN_FROM)));
      c.z -= BASE_SPEED * speed * (1 + .9 * e) * dt;
      if (c.z < FAR_Z && c !== openCard) { placeCard(c, c.z + DEPTH); }

      const isH = c === hovered || c === openCard;
      c.h = lerp(c.h, isH ? 1 : 0, damp(dt, .12));
      c.dim = lerp(c.dim, anyFocus ? (isH ? 1 : .32) : 1, damp(dt, .15));

      const h = c.h, m = c.mesh, k = 1 - h;
      const fx = Math.cos(time * c.f2 + c.phase) * .14, fy = Math.sin(time * c.f1 + c.phase) * .2;
      m.position.set(lerp(c.x + fx, c.x * .72, h), lerp(c.y + fy, c.y * .8, h), c.z + 2.2 * h);
      m.rotation.set(
        (c.rxEnd * e + Math.sin(time * c.f2 + c.phase * 1.3) * .07) * k,
        (c.ryEnd * e + Math.sin(time * c.f1 + c.phase) * .1) * k,
        (c.rzEnd * e + Math.sin(time * c.f3 + c.phase * .7) * .05) * k
      );
      m.scale.setScalar(c.s * (1 + .14 * h));
      m.material.color.setScalar(c.dim);
      c.edge.material.opacity = h * .9;
    }

    stars.material.uniforms.uTime.value = time;
    stars.material.uniforms.uDim.value = lerp(stars.material.uniforms.uDim.value, anyFocus ? .55 : 1, damp(dt, .2));
    updateShooters(dt);

    swapReady();
    renderer.render(scene, camera);
    updateLabel();
  }

  /* run only while visible (or while its card is open in the lightbox) */
  let raf = 0, inView = true;
  const loop = () => { tick(); raf = requestAnimationFrame(loop); };
  const start = () => { if (!raf) { clock.getDelta(); raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; label.classList.remove('on'); labelFor = null; };
  const sync = () => (started && (inView || openCard) && !document.hidden ? start() : stop());
  const io = new IntersectionObserver(([en]) => { inView = en.isIntersecting; if (!inView) ndc.inside = false; sync(); });
  io.observe(root);
  document.addEventListener('visibilitychange', sync);
  // compile shaders off the main thread (KHR_parallel_shader_compile) before the first frame,
  // instead of blocking page start-up on synchronous compilation; falls back to a normal first frame
  let started = false;
  const begin = () => { if (started || cancelled) return; started = true; tick(); sync(); };
  if (renderer.compileAsync && renderer.extensions.has('KHR_parallel_shader_compile')) renderer.compileAsync(scene, camera).then(begin, begin);
  else begin();
  setTimeout(begin, 3000); // never wait longer than this for the first frame

  // test/debug hook (read-only): which project each visible card shows
  root.dataset.cards = String(PROJECTS.length);

  return function destroy() {
    cancelled = true; stop(); io.disconnect(); ro.disconnect(); offLb();
    removeEventListener('pointermove', onPointerMove);
    removeEventListener('scroll', onScroll);
    document.removeEventListener('pointerleave', onPointerLeave);
    document.removeEventListener('visibilitychange', sync);
    new Set([placeholder, ...textures]).forEach(t => t.dispose());
    renderer.dispose();
  };
}
