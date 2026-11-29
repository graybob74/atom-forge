'use strict';
/* ============================================================================
   Atom Forge — canvas renderer
   ========================================================================== */

const R = {
  cv: null, ctx: null, dpr: 1, w: 0, h: 0, cvbg: null, ctxbg: null, // cvbg: the canvas under the WebGL layer (gl.js), when that is in use
  s: 12, cx: 0, cy: 0,             // px per Å, world point at screen centre
  sprites: new Map(),
  view: { bohr: 'auto', labels: true, tracks: true, rays: true, hbonds: true, ionic: true, color: 'element', grid: true, decayCards: true },
  hover: null, sel: null, overlay: null, ghost: null, molTags: [], time: 0, // molTags: names from Identify molecules, shown for a while follow: null, // follow: a particle the view stays centred on
  msel: new Set(), // the Select tool's selection
  oSel: new Set(), // and the placed objects in it (0.70)
  dprMax: 2, lite: false, // (Settings: drawing resolution, and lite: no glows, halos or flashes)
  as: 1, cvd: false, lblMode: 'always', badges: 'always', flashK: 1, // (Settings → Graphics: atom size, colour-blind palette, labels and charge badges always or on hover, flashes toned down)
};
const CHAMBER = { bg0: '#060a10', bg1: '#0b121b', grid: 'rgba(130,170,210,0.055)', box: 'rgba(150,185,220,0.35)',
  text: '#d6e2ee', dim: 'rgba(200,220,240,0.55)' };

function rInit(canvas, bg) {
  R.cv = canvas; R.ctx = canvas.getContext('2d');
  if (bg) { R.cvbg = bg; R.ctxbg = bg.getContext('2d'); }
}
function rResize(w, h) {
  R.dpr = Math.min(R.dprMax || 2, window.devicePixelRatio || 1);
  R.w = w; R.h = h;
  for (const cv of [R.cv, R.cvbg]) { if (!cv) continue; cv.width = Math.round(w * R.dpr); cv.height = Math.round(h * R.dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
}
const ZOOM_MAX = 4000; // px per Å: about 0.25 Å across the view, well inside one atom
const ZOOM_ULTRA = 4e8; // the ultra-realistic mode's: about 0.3 fm across the view, a proton's radius fills a third of it
function zoomMax() { return W.ultra ? ZOOM_ULTRA : ZOOM_MAX; }
/* How much of the chamber the page's bars cover (canvas pixels): the particle bar at the top, the tool's options at the
   bottom, the zoom buttons on the right; at least `margin` all round. Fitting the box keeps it inside the rest (it went
   under the bars in Growing a crystal and 3-D water, bug B15, 1.30). No page (Node): the margin alone. */
function viewInsets(margin = 28) {
  const m = { t: margin, b: margin, l: margin, r: margin };
  if (typeof document === 'undefined' || !R.cv || !R.cv.getBoundingClientRect) return m;
  const c = R.cv.getBoundingClientRect(); if (!(c.height > 0)) return m;
  const box = (id) => { const el = document.getElementById(id); if (!el || el.hidden || !el.offsetParent) return null; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  const pal = box('paletteBar'), opt = box('tooloptsHS'), zm = document.querySelector('.stage .zoom, .zoom');
  if (pal && pal.top - c.top < c.height / 3) m.t = Math.max(m.t, pal.bottom - c.top + 8);
  if (opt && c.bottom - opt.bottom < c.height / 3) m.b = Math.max(m.b, c.bottom - opt.top + 8);
  if (zm && zm.offsetParent) { const z = zm.getBoundingClientRect(); if (z.width > 0 && c.right - z.left < c.width / 4) m.r = Math.max(m.r, c.right - z.left + 6); }
  if (m.t + m.b > 0.5 * c.height) { const k = 0.5 * c.height / (m.t + m.b); m.t *= k; m.b *= k; }
  return m;
}
function fitView(margin = 28) {
  if (W.d3) { R.cx = 0; R.cy = 0; R.follow = null; cam3Fit(); return; } // (3-D: the camera back to its starting view of the whole box; view3d.js)
  const bw = W.box.tw, bh = W.box.th, m = viewInsets(margin);
  R.s = Math.min((R.w - m.l - m.r) / bw, (R.h - m.t - m.b) / bh);
  R.s = clamp(R.s, 0.01, 400);
  R.follow = null;
  // the box's middle at the middle of the free part of the chamber
  R.cx = (R.w / 2 - (m.l + (R.w - m.l - m.r) / 2)) / R.s; R.cy = ((m.t + (R.h - m.t - m.b) / 2) - R.h / 2) / R.s;
  if (Math.abs(R.cx) < 1e-12) R.cx = 0; if (Math.abs(R.cy) < 1e-12) R.cy = 0;
}
function w2sx(x) { return (x - R.cx) * R.s + R.w / 2; }
function w2sy(y) { return (R.cy - y) * R.s + R.h / 2; }
function s2w(px, py) { if (W.d3) { const q = s2w3(px, py); return [q[0], q[1]]; } return [(px - R.w / 2) / R.s + R.cx, R.cy - (py - R.h / 2) / R.s]; }
function rgba(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function hexRGB(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const _hexCache = {};
function hexc(h) { return _hexCache[h] || (_hexCache[h] = hexRGB(h)); }

/* ---------- sprites ---------- */
/* Ball sprites are kept per colour, by radius in half pixels, so finding one costs no string (the drawing asks for
   one per atom per frame). The cache is emptied when the pixel density changes, or when it has grown large. */
const _balls = { by: Object.create(null), n: 0, dpr: 0 };
function ballSprite(col, rpx) {
  if (_balls.dpr !== R.dpr || _balls.n > 600) { _balls.by = Object.create(null); _balls.n = 0; _balls.dpr = R.dpr; }
  let rq2 = Math.round(rpx * 2); if (rq2 < 2) rq2 = 2; // (radius in half pixels, at least 1 px)
  let m = _balls.by[col];
  if (m === undefined) m = _balls.by[col] = [];
  let sp = m[rq2];
  if (sp !== undefined) return sp;
  _balls.n++;
  const rq = rq2 / 2;
  const size = Math.ceil(rq * 2 + 4) * R.dpr;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rq * R.dpr, mid = size / 2;
  const [cr, cg, cb] = hexc(col);
  const grd = g.createRadialGradient(mid - r * 0.35, mid - r * 0.4, r * 0.08, mid, mid, r);
  grd.addColorStop(0, `rgb(${Math.min(255, cr + 90)},${Math.min(255, cg + 90)},${Math.min(255, cb + 90)})`);
  grd.addColorStop(0.45, `rgb(${cr},${cg},${cb})`);
  grd.addColorStop(1, `rgb(${Math.round(cr * 0.45)},${Math.round(cg * 0.45)},${Math.round(cb * 0.45)})`);
  g.fillStyle = grd; g.beginPath(); g.arc(mid, mid, r, 0, Math.PI * 2); g.fill();
  sp = { c, size: size / R.dpr };
  m[rq2] = sp;
  return sp;
}
function glowSprite(rgb, rpx) {
  const rq = Math.max(2, Math.round(rpx));
  const key = 'g' + rgb.join(',') + '|' + rq;
  let sp = R.sprites.get(key);
  if (sp) return sp;
  const size = Math.ceil(rq * 2) * R.dpr;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), m = size / 2;
  const grd = g.createRadialGradient(m, m, 0, m, m, m);
  grd.addColorStop(0, rgba(rgb, 0.9)); grd.addColorStop(0.25, rgba(rgb, 0.45)); grd.addColorStop(1, rgba(rgb, 0));
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  sp = { c, size: size / R.dpr };
  R.sprites.set(key, sp);
  return sp;
}
function drawSprite(sp, x, y, alpha) {
  const ctx = R.ctx;
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.drawImage(sp.c, x - sp.size / 2, y - sp.size / 2, sp.size, sp.size);
  if (alpha !== undefined) ctx.globalAlpha = 1;
}

/* ---------- colours ---------- */
const P_COL = '#ff5a4e', N_COL = '#a9b4c2', E_COL = '#4da8ff', POS_COL = '#ff6fc8';
const PBAR_COL = '#b56dff', NBAR_COL = '#66738a', ANTI_TINT = '#b56dff';
/* Colour-blind friendly palette (Settings → Graphics): the common elements on the Okabe–Ito colours, which stay apart
   for red–green and blue–yellow colour blindness; charges orange (+) and blue (−) instead of red and blue. */
const CVD_COL = { 1: '#f2f2f2', 6: '#5a5a5a', 7: '#0072b2', 8: '#d55e00', 9: '#7fdcc5', 11: '#cc79a7', 12: '#b39ddb', 15: '#e69f00', 16: '#f0e442',
  17: '#009e73', 19: '#a16fae', 20: '#8f8f8f', 26: '#e69f00', 29: '#c0784a', 35: '#7a3b12', 53: '#6a3d9a', 92: '#56b4e9' };
const Q_POS = () => (R.cvd ? '#e69f00' : '#ff5a4e'), Q_NEG = () => (R.cvd ? '#0072b2' : '#4d8dff');
function baseElColor(Z) { return (R.cvd && CVD_COL[Z]) || ELEMENTS[Z].color; }
function elColorsReset() { _elCol.length = 0; _elColAnti.length = 0; _stySig = ''; R.sprites.clear(); }
const lblOn = (p) => R.view.labels && !R.menu && (R.lblMode !== 'hover' || p === R.hover || p === R.sel); // (R.menu: behind the main menu, the chamber without words)
const badgeOn = (p) => R.badges === 'always' || (R.badges === 'hover' && (p === R.hover || p === R.sel));
function atomColor(p) {
  if (R.view.color === 'charge') {
    const q = p.q + p.qp;
    if (Math.abs(q) < 0.05) return '#8a96a3';
    const t = clamp(Math.abs(q) / 1.2, 0, 1);
    return q > 0 ? mixHex('#8a96a3', Q_POS(), t) : mixHex('#8a96a3', Q_NEG(), t);
  }
  if (R.view.color === 'heat') {
    const T = p.tLocal || 0;
    const t = clamp(Math.log10(Math.max(T, 10)) / 5, 0, 1);
    return heatHex(t);
  }
  if (p.anti && p.el) return mixHex(baseElColor(p.Z), ANTI_TINT, 0.5);
  if (p.mu) return '#96e1ff'; // (muonium: the colour it had as an exo, 1.12)
  return p.el ? baseElColor(p.Z) : '#cccccc';
}
function mixHex(a, b, t) {
  const A = hexc(a), B = hexc(b);
  const c = [0, 1, 2].map(i => Math.round(A[i] + (B[i] - A[i]) * t));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
function heatHex(t) {
  const stops = [[0, '#2b3a8f'], [0.35, '#2fb8c8'], [0.55, '#f0e14a'], [0.75, '#ff7a2a'], [1, '#ffffff']];
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
    return mixHex(c0, c1, (t - t0) / (t1 - t0));
  }
  return '#ffffff';
}
function luminance(hex) { const [r, g, b] = hexc(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

/* ---------- main draw ---------- */
function render(rt) {
  if (W.d3) { render3d(rt); return; } // (a 3-D world: view3d.js)
  R.time = rt;
  const dpr = R.dpr;
  // the WebGL layer (gl.js) takes the balls, glows and bonds when it can: the background goes on the canvas under it and
  // the rest on the transparent one above; without it everything is drawn on the one canvas
  R.gl = !!R.cvbg && typeof glReady === 'function' && glReady() && !(W.ultra && R.s > ZOOM_MAX); // (past the normal zoom, Canvas 2D: the WebGL layer works in single precision, a few fm at best)
  _colFrame++;
  if (typeof glShow === 'function') glShow(R.gl);
  if (R.gl) { glBegin(); glSlotsPrepare(); }
  const ctx = R.gl ? R.ctxbg : R.ctx;
  R.ctx = ctx; // (the drawing below the particles goes here)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // chamber background
  const bg = ctx.createRadialGradient(R.w / 2, R.h / 2, 0, R.w / 2, R.h / 2, Math.max(R.w, R.h) * 0.75);
  bg.addColorStop(0, CHAMBER.bg1); bg.addColorStop(1, CHAMBER.bg0);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, R.w, R.h);
  drawGrid();
  drawFields();
  if (W.objs.length) drawObjects();
  drawBox();
  if (R.view.tracks) drawTracks(rt);
  if (R.gl) { drawChipsUnder(); drawBonds(rt); } // (on the WebGL layer; the chip packages under it)
  // from here on, the canvas above the WebGL layer
  if (R.gl) { R.ctx = R.cv.getContext('2d'); R.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); R.ctx.clearRect(0, 0, R.w, R.h); }
  if (!R.gl) drawBonds(rt);
  if (R.view.hbonds) drawHBonds();
  if (R.view.ionic) drawIonic();
  if (!R.gl) drawChipsUnder();
  R.lblLater = PI.on && PI.n && R.s >= 30 ? [] : null;
  if (WAVE.n) drawWaves(); // (Experimental: electrons as waves, 1.15)
  drawParticles(rt);
  if (XF.spin) xfDrawSpins(R.ctx); // (Experimental: atomic moments, 1.34)
  if (PI.on && PI.n) drawRings();
  if (R.lblLater) { for (const a of R.lblLater) label(R.ctx, ...a); R.lblLater = null; }
  drawMeasure();
  drawChips(rt);
  drawExos(); drawStrings(rt);
  if (FW.n) fwDraw(R.ctx); // (electrons as full waves, 1.32 item 76)
  drawFlashes(rt);
  if (R.view.rays) { drawRays(rt); drawFlights(); drawPhotonLabels(rt); }
  drawZones(); // (before the captions, so a setup's labels do not print over them, bug B11, 1.30)
  drawEvents(rt);
  drawQGP();
  drawSources();
  drawOverlay();
  drawScaleBar();
  if (XN.last) xnDraw(R.ctx); // (Experimental: nucleons inside nuclei, the last collision's inset, 1.34 item 92)
}

function drawGrid() {
  if (!R.view.grid) return;
  const ctx = R.ctx;
  let step = 10;
  while (step * R.s < 36) step *= 2;
  while (step * R.s > 160 && step > (W.ultra ? 1e-9 : 0.5)) step /= 2;
  const [x0, y1] = s2w(0, 0), [x1, y0] = s2w(R.w, R.h);
  ctx.strokeStyle = CHAMBER.grid; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) { const sx = Math.round(w2sx(x)) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, R.h); }
  for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) { const sy = Math.round(w2sy(y)) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(R.w, sy); }
  ctx.stroke();
}
function drawBox() {
  const ctx = R.ctx;
  const x0 = w2sx(-W.box.w / 2), y0 = w2sy(W.box.h / 2), w = W.box.w * R.s, h = W.box.h * R.s;
  ctx.save();
  ctx.strokeStyle = CHAMBER.box; ctx.lineWidth = W.wall === 'reflect' ? 1.5 : 1;
  if (W.wall === 'wrap') ctx.setLineDash([6, 5]); else if (W.wall === 'open') ctx.setLineDash([2, 6]);
  if (W.wall === 'reflect') ctx.strokeRect(x0, y0, w, h);
  else { // (dashed walls: each side cut to the view, 1.39.1; the dashes start again at each corner)
    const per = W.wall === 'wrap' ? 11 : 8; ctx.beginPath();
    for (const [ax, ay, bx, by] of [[x0, y0, x0 + w, y0], [x0 + w, y0, x0 + w, y0 + h], [x0 + w, y0 + h, x0, y0 + h], [x0, y0 + h, x0, y0]]) if (clipLine(ax, ay, bx, by, per)) { ctx.moveTo(_cl[0], _cl[1]); ctx.lineTo(_cl[2], _cl[3]); }
    ctx.stroke();
  }
  if (W.glow && W.wall === 'reflect' && W.T > 700) { // glowing walls: the colour of a black body at the bath temperature
    const c = blackbodyRGB(W.T), a = clamp((W.T - 700) / 1500, 0, 1);
    ctx.setLineDash([]); ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`; ctx.lineWidth = 3; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 12 * a;
    ctx.strokeRect(x0, y0, w, h); ctx.shadowBlur = 0;
  }
  if (W.box.tw !== W.box.w || W.box.th !== W.box.h) {
    ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(255,200,120,0.5)';
    ctx.strokeRect(w2sx(-W.box.tw / 2), w2sy(W.box.th / 2), W.box.tw * R.s, W.box.th * R.s);
  }
  ctx.restore();
}
/* Placed objects (props.js): mirrors silver, splitters half-tone, lenses as lenses, prisms as glass, the screen with
   its spectrum drawn along it, the beam stop dark and thick, walls grey, foils gold, plates red (+) and blue (−). */
function drawObjects() {
  const ctx = R.ctx, s = R.s;
  ctx.save(); ctx.setLineDash([]); ctx.lineCap = 'round';
  const seg = (ax, ay, bx, by) => { ctx.beginPath(); ctx.moveTo(w2sx(ax), w2sy(ay)); ctx.lineTo(w2sx(bx), w2sy(by)); ctx.stroke(); };
  const lw = (px, lo, hi) => clamp(px * s, lo, hi);
  for (const ob of W.objs) {
    const k = ob.kind, sel = R.objSel === ob || R.oSel.has(ob), [nx, ny] = objNormal(ob), L = objLen(ob), mx = (ob.x0 + ob.x1) / 2, my = (ob.y0 + ob.y1) / 2;
    if (sel) { ctx.strokeStyle = 'rgba(120,200,255,0.35)'; ctx.lineWidth = lw(0.9, 8, 26); seg(ob.x0, ob.y0, ob.x1, ob.y1); }
    if (k === 'mirror' || k === 'splitter') {
      ctx.strokeStyle = k === 'mirror' ? 'rgba(225,235,250,0.95)' : 'rgba(200,225,255,0.75)'; ctx.lineWidth = lw(0.25, 2.5, 7);
      if (k === 'splitter') ctx.setLineDash([lw(0.5, 4, 10), lw(0.3, 3, 6)]);
      seg(ob.x0, ob.y0, ob.x1, ob.y1); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(120,130,150,0.8)'; ctx.lineWidth = 1; // (the back of the mirror: hatched)
      if (k === 'mirror') for (let t = 0.05; t < 1; t += Math.max(0.04, 6 / (L * s))) { const x = ob.x0 + (ob.x1 - ob.x0) * t, y = ob.y0 + (ob.y1 - ob.y0) * t; seg(x, y, x - nx * 0.6 + (ob.x1 - ob.x0) / L * 0.4, y - ny * 0.6 + (ob.y1 - ob.y0) / L * 0.4); }
    } else if (k === 'lens') {
      const b = clamp(L * 0.12, 0.4, 3) * (ob.f >= 0 ? 1 : -0.6), w0 = ob.f >= 0 ? 0.15 : 0.9; // (bulge: convex or concave)
      const P = (t, side) => { const x = ob.x0 + (ob.x1 - ob.x0) * t, y = ob.y0 + (ob.y1 - ob.y0) * t, h = side * (w0 + b * 4 * t * (1 - t)); return [w2sx(x + nx * h), w2sy(y + ny * h)]; };
      ctx.beginPath(); for (let i = 0; i <= 24; i++) { const [x, y] = P(i / 24, 1); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } for (let i = 24; i >= 0; i--) { const [x, y] = P(i / 24, -1); ctx.lineTo(x, y); } ctx.closePath();
      ctx.fillStyle = 'rgba(140,200,255,0.18)'; ctx.fill(); ctx.strokeStyle = 'rgba(170,215,255,0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (k === 'prism') {
      const [ax, ay] = prismApex(ob);
      ctx.beginPath(); ctx.moveTo(w2sx(ob.x0), w2sy(ob.y0)); ctx.lineTo(w2sx(ob.x1), w2sy(ob.y1)); ctx.lineTo(w2sx(ax), w2sy(ay)); ctx.closePath();
      ctx.fillStyle = 'rgba(160,210,255,0.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(180,220,255,0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (k === 'screen') {
      ctx.strokeStyle = 'rgba(120,255,170,0.9)'; ctx.lineWidth = lw(0.3, 3, 8); seg(ob.x0, ob.y0, ob.x1, ob.y1);
      const H = ob.hits;
      if (H && H.n && ob.view === 'where' && H.posP) { // where the hits landed: a bar for each strip of it, light (violet) on top of particles (green), 1.02
        let mx2 = 1; for (let i = 0; i < POS_BINS; i++) mx2 = Math.max(mx2, H.posP[i] + H.posL[i]);
        const bw = L / POS_BINS, hmax = Math.min(14, L * 0.6), ux = (ob.x1 - ob.x0) / L, uy = (ob.y1 - ob.y0) / L;
        const bar = (i, h0, h1, col) => { if (h1 <= h0) return; const t0 = i / POS_BINS, x = ob.x0 + (ob.x1 - ob.x0) * t0, y = ob.y0 + (ob.y1 - ob.y0) * t0, x2 = x + ux * bw * 0.85, y2 = y + uy * bw * 0.85;
          ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(w2sx(x - nx * h0), w2sy(y - ny * h0)); ctx.lineTo(w2sx(x2 - nx * h0), w2sy(y2 - ny * h0)); ctx.lineTo(w2sx(x2 - nx * h1), w2sy(y2 - ny * h1)); ctx.lineTo(w2sx(x - nx * h1), w2sy(y - ny * h1)); ctx.fill(); };
        for (let i = 0; i < POS_BINS; i++) { const hp = hmax * H.posP[i] / mx2, hl = hmax * H.posL[i] / mx2; bar(i, 0, hp, 'rgba(120,255,170,0.5)'); bar(i, hp, hp + hl, 'rgba(200,160,255,0.6)'); }
      } else if (H && H.n) { // the spectrum, as bars standing on its right side (low energies at x0)
        const mx2 = Math.max(...H.bins), bw = L / OBJ_BINS, hmax = Math.min(12, L * 0.6);
        ctx.fillStyle = 'rgba(120,255,170,0.45)';
        for (let i = 0; i < OBJ_BINS; i++) { if (!H.bins[i]) continue; const t0 = i / OBJ_BINS, hb = hmax * H.bins[i] / mx2;
          const x = ob.x0 + (ob.x1 - ob.x0) * t0, y = ob.y0 + (ob.y1 - ob.y0) * t0, x2 = x + (ob.x1 - ob.x0) / L * bw * 0.85, y2 = y + (ob.y1 - ob.y0) / L * bw * 0.85;
          ctx.beginPath(); ctx.moveTo(w2sx(x), w2sy(y)); ctx.lineTo(w2sx(x2), w2sy(y2)); ctx.lineTo(w2sx(x2 - nx * hb), w2sy(y2 - ny * hb)); ctx.lineTo(w2sx(x - nx * hb), w2sy(y - ny * hb)); ctx.fill(); }
      }
      if (R.view.labels !== false) { ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = 'rgba(150,255,190,0.95)'; ctx.textAlign = 'center';
        ctx.fillText(H && H.n ? `${H.n.toLocaleString('en-US')} hit${H.n > 1 ? 's' : ''}` : 'detector', w2sx(mx + nx * 1.5), w2sy(my + ny * 1.5)); }
    } else if (k === OBJ_DET) { // (1.39.3 item 115) the layers as rings, what each measured lit in it, the missing momentum as an arrow
      const [cx, cy, Rr] = detGeo(ob), sx = w2sx(cx), sy = w2sy(cy), rs = Rr * R.s, ev = detEvent(ob);
      const ring = (f0, f1, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, f1 * rs, 0, 2 * Math.PI); ctx.arc(sx, sy, f0 * rs, 0, 2 * Math.PI, true); ctx.fill(); };
      ring(0, DET_R[0], 'rgba(110,160,255,0.05)'); ring(DET_R[0], DET_R[1], 'rgba(110,230,140,0.10)'); ring(DET_R[1], DET_R[2], 'rgba(255,170,80,0.10)'); ring(DET_R[2], DET_R[3], 'rgba(190,150,255,0.08)');
      ctx.lineWidth = 1; for (let i = 0; i < 4; i++) { ctx.strokeStyle = ['rgba(110,160,255,0.55)', 'rgba(110,230,140,0.55)', 'rgba(255,170,80,0.55)', 'rgba(190,150,255,0.6)'][i]; ctx.beginPath(); ctx.arc(sx, sy, DET_R[i] * rs, 0, 2 * Math.PI); ctx.stroke(); }
      if (ob.det) for (const d of ob.det.dep) { // (each deposit a wedge in its layer, its size growing with the energy, fading over DET_WIN)
        const age = (W.rt - d.rt) / DET_WIN; if (age > 1) continue;
        const a = -Math.atan2(d.y - cy, d.x - cx), f0 = DET_R[d.li - 1], f1 = DET_R[d.li], w = d.li === 3 ? 0.05 : clamp(0.03 + 0.02 * Math.log10(Math.max(1, d.E / 1e6)), 0.03, 0.14);
        ctx.fillStyle = (d.li === 1 ? 'rgba(110,230,140,' : d.li === 2 ? 'rgba(255,170,80,' : 'rgba(190,150,255,') + (0.85 * (1 - age)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(sx, sy, f1 * rs, a - w, a + w); ctx.arc(sx, sy, f0 * rs, a + w, a - w, true); ctx.fill();
      }
      if (ev && ev.n && ev.miss > 0) { // (the missing momentum: from the centre, its length against the largest measured)
        let mx2 = 1; for (const d of ob.det.dep) if (W.rt - d.rt <= DET_WIN) mx2 = Math.max(mx2, Math.hypot(d.px, d.py));
        const L2 = Math.min(1, ev.miss / mx2) * DET_R[0] * rs, ux = ev.mx / ev.miss, uy = ev.my / ev.miss, ex = sx + ux * L2, ey = sy - uy * L2;
        ctx.strokeStyle = 'rgba(255,90,120,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
        const ah = 7, an = Math.atan2(-uy, ux); ctx.fillStyle = 'rgba(255,90,120,0.9)'; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - ah * Math.cos(an - 0.4), ey - ah * Math.sin(an - 0.4)); ctx.lineTo(ex - ah * Math.cos(an + 0.4), ey - ah * Math.sin(an + 0.4)); ctx.fill();
      }
      if (R.view.labels !== false) { ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(220,225,240,0.9)';
        ctx.fillText(ev && ev.n ? `ECAL ${fmtE(ev.ec)} · HCAL ${fmtE(ev.hc)} · μ ${ev.mu} · missing ${fmtE(ev.miss)}/c` : 'particle detector', sx, sy + rs + 14); }
    } else if (k === 'stop') {
      ctx.strokeStyle = 'rgba(70,72,84,0.95)'; ctx.lineWidth = lw(0.9, 6, 20); ctx.lineCap = 'butt'; seg(ob.x0, ob.y0, ob.x1, ob.y1);
      ctx.strokeStyle = 'rgba(255,190,80,0.7)'; ctx.lineWidth = 1.2; seg(ob.x0, ob.y0, ob.x1, ob.y1); ctx.lineCap = 'round';
    } else if (k === 'wall') {
      ctx.strokeStyle = 'rgba(165,172,186,0.9)'; ctx.lineWidth = lw(0.4, 4, 12); seg(ob.x0, ob.y0, ob.x1, ob.y1);
    } else if (k === OBJ_SLIT) { // (a dark sheet with its openings left out, 1.27 feature 19)
      const tx = (ob.x1 - ob.x0) / (L || 1), ty = (ob.y1 - ob.y0) / (L || 1), cut = [];
      for (let i = 0; i < ob.ns; i++) { const c = (i - (ob.ns - 1) / 2) * ob.sd; cut.push([c - ob.sa / 2, c + ob.sa / 2]); }
      ctx.strokeStyle = 'rgba(70,72,84,0.95)'; ctx.lineWidth = lw(0.5, 4, 12); ctx.lineCap = 'butt';
      let s0 = -L / 2; for (const [a0, a1] of cut.concat([[L / 2, L / 2]])) { const e0 = Math.min(a0, L / 2); if (e0 > s0) seg(mx + tx * s0, my + ty * s0, mx + tx * e0, my + ty * e0); s0 = Math.max(s0, a1); }
      ctx.lineCap = 'round';
    } else if (k === OBJ_POL) { // (a dark sheet; its axis drawn on it: strokes along it for the part in the plane, dots for the part across, 1.27)
      ctx.strokeStyle = 'rgba(120,110,150,0.85)'; ctx.lineWidth = lw(0.3, 3, 8); seg(ob.x0, ob.y0, ob.x1, ob.y1);
      const tx = (ob.x1 - ob.x0) / (L || 1), ty = (ob.y1 - ob.y0) / (L || 1), ca = Math.cos(ob.pa * Math.PI / 180), sa = Math.sin(ob.pa * Math.PI / 180), n = clamp(Math.round(L / 2), 2, 24);
      ctx.strokeStyle = 'rgba(225,215,255,0.9)'; ctx.fillStyle = 'rgba(225,215,255,0.9)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = ob.x0 + (ob.x1 - ob.x0) * t, y = ob.y0 + (ob.y1 - ob.y0) * t, a = 0.35 * ca * L / n;
        if (a * s > 1) seg(x - tx * a, y - ty * a, x + tx * a, y + ty * a);
        if (sa > 0.05) { ctx.beginPath(); ctx.arc(w2sx(x), w2sy(y), 0.5 + 1.5 * sa, 0, 2 * Math.PI); ctx.fill(); } }
    } else if (k === 'foil') {
      ctx.strokeStyle = 'rgba(255,205,90,0.9)'; ctx.lineWidth = lw(0.12, 1.5, 4); seg(ob.x0, ob.y0, ob.x1, ob.y1);
    } else if (k === 'plates') {
      const g = ob.gap, pos = ob.V >= 0;
      ctx.lineWidth = lw(0.35, 3, 9);
      ctx.strokeStyle = pos ? 'rgba(255,110,100,0.9)' : 'rgba(110,150,255,0.9)'; seg(ob.x0, ob.y0, ob.x1, ob.y1);
      ctx.strokeStyle = pos ? 'rgba(110,150,255,0.9)' : 'rgba(255,110,100,0.9)'; seg(ob.x0 + nx * g, ob.y0 + ny * g, ob.x1 + nx * g, ob.y1 + ny * g);
      if (ob.V) { ctx.strokeStyle = 'rgba(255,214,120,0.35)'; ctx.lineWidth = 1; const n = clamp(Math.round(L / 4), 2, 12), dir = pos ? 1 : -1; // (field lines, + to −)
        for (let i = 1; i < n; i++) { const t = i / n, x = ob.x0 + (ob.x1 - ob.x0) * t, y = ob.y0 + (ob.y1 - ob.y0) * t, a = 0.2 * g, b = 0.8 * g;
          const [sx, sy] = dir > 0 ? [x + nx * a, y + ny * a] : [x + nx * b, y + ny * b], [ex, ey] = dir > 0 ? [x + nx * b, y + ny * b] : [x + nx * a, y + ny * a];
          seg(sx, sy, ex, ey); const hx = w2sx(ex), hy = w2sy(ey), ang = Math.atan2(w2sy(ey) - w2sy(sy), w2sx(ex) - w2sx(sx));
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - 6 * Math.cos(ang - 0.4), hy - 6 * Math.sin(ang - 0.4)); ctx.moveTo(hx, hy); ctx.lineTo(hx - 6 * Math.cos(ang + 0.4), hy - 6 * Math.sin(ang + 0.4)); ctx.stroke(); } }
    }
    if (R.view.labels !== false && k !== 'screen' && (sel || R.objHover === ob)) {
      ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = 'rgba(220,230,245,0.9)'; ctx.textAlign = 'center';
      ctx.fillText(objText(ob), w2sx(mx - nx * 2), w2sy(my - ny * 2));
    }
  }
  ctx.restore();
}
function drawFields() {
  const ctx = R.ctx;
  // magnets
  for (const m of W.magnets) {
    const x = w2sx(m.x), y = w2sy(m.y), r = m.R * R.s;
    const col = m.B >= 0 ? [255, 96, 86] : [86, 140, 255];
    const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.8);
    g.addColorStop(0, rgba(col, 0.20)); g.addColorStop(0.55, rgba(col, 0.10)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = rgba(col, 0.55); ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // field symbols: ⊙ out of screen (north facing you), ⊗ into screen
    const sp = Math.max(18, r / 3);
    ctx.strokeStyle = rgba(col, 0.45); ctx.fillStyle = rgba(col, 0.45); ctx.lineWidth = 1;
    for (let yy = -r; yy <= r; yy += sp) for (let xx = -r; xx <= r; xx += sp) {
      if (xx * xx + yy * yy > r * r * 0.8) continue;
      const px = x + xx, py = y + yy;
      ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2); ctx.stroke();
      if (m.B >= 0) { ctx.beginPath(); ctx.arc(px, py, 1, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(px - 2.4, py - 2.4); ctx.lineTo(px + 2.4, py + 2.4); ctx.moveTo(px + 2.4, py - 2.4); ctx.lineTo(px - 2.4, py + 2.4); ctx.stroke(); }
    }
    ctx.font = '600 12px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = rgba(col, 0.9); ctx.textAlign = 'center';
    ctx.fillText((m.B >= 0 ? 'N ' : 'S ') + fmtTesla(Math.abs(m.B)), x, y - r - 8);
  }
  // uniform B field indicator & E-field arrows
  const ctx2 = ctx;
  if (W.Bz) {
    const col = W.Bz > 0 ? [255, 120, 110] : [110, 150, 255];
    ctx2.fillStyle = rgba(col, 0.06); ctx2.fillRect(w2sx(-W.box.w / 2), w2sy(W.box.h / 2), W.box.w * R.s, W.box.h * R.s);
  }
  const E = Math.hypot(W.Ex, W.Ey);
  if (E > 0) {
    const ux = W.Ex / E, uy = W.Ey / E, a = clamp(0.08 + E * 0.12, 0.08, 0.35);
    ctx.strokeStyle = `rgba(255,214,120,${a})`; ctx.lineWidth = 1.2;
    const sp = 70;
    ctx.beginPath();
    for (let y = sp / 2; y < R.h; y += sp) for (let x = sp / 2; x < R.w; x += sp) {
      const L = 16, x1 = x + ux * L, y1 = y - uy * L;
      ctx.moveTo(x - ux * L, y + uy * L); ctx.lineTo(x1, y1);
      const ax = -ux, ay = uy;
      ctx.moveTo(x1, y1); ctx.lineTo(x1 + (ax * 0.8 - ay * 0.5) * 7, y1 + (ay * 0.8 + ax * 0.5) * 7);
      ctx.moveTo(x1, y1); ctx.lineTo(x1 + (ax * 0.8 + ay * 0.5) * 7, y1 + (ay * 0.8 - ax * 0.5) * 7);
    }
    ctx.stroke();
  }
}
/* 750 kT, 1.2 MT, 800 kV: SI prefixes, never an exponent (and 999.7 kT rounds up to 1.0 MT). */
function fmtSI(v, unit, d) {
  const a = Math.abs(v), k = 1 - 0.5 * Math.pow(10, -d);
  for (const [s, pre] of [[1e15, 'P'], [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, '']]) {
    if (a < s * k && s > 1) continue;
    const x = v / s;
    return (Math.abs(Number(x.toPrecision(d))) >= Math.pow(10, d) ? x.toFixed(0) : x.toPrecision(d)) + ' ' + pre + unit; // (99.97 → 100, not 1.0e+2)
  }
  return '';
}
function fmtTesla(B) { return fmtSI(B, 'T', 2); }

/* Cloud-chamber look (W.cloud): a track as a line of droplets, condensed where the particle ionized the vapour —
   white, a little scattered, thicker for a heavily ionizing particle (an α) than a light one (an electron), lingering. */
function cloudTrack(ctx, t, a) {
  const pts = t.pts, heavy = t.w > 2, step = heavy ? 0.45 : 0.9, rad = clamp(Math.sqrt(R.s) * (heavy ? 0.9 : 0.55), heavy ? 1.3 : 0.8, heavy ? 3.2 : 2), jit = heavy ? 0.35 : 0.25;
  ctx.fillStyle = `rgba(235,240,245,${(0.75 * a).toFixed(3)})`;
  ctx.beginPath();
  for (let k = 2; k < pts.length; k += 2) {
    const x0 = pts[k - 2], y0 = pts[k - 1]; let h = (((x0 * 977) | 0) ^ ((y0 * 1489) | 0) * 31) & 0x7fffffff; // (each stretch's droplets stay put as the track ages)
    const dx = pts[k] - x0, dy = pts[k + 1] - y0, L = Math.hypot(dx, dy), n = Math.min(60, Math.ceil(L / step));
    for (let j = 0; j < n; j++) {
      h = (h * 1103515245 + 12345) & 0x7fffffff; const jx = ((h & 0xffff) / 65536 - 0.5) * jit, jy = (((h >> 16) & 0x7fff) / 32768 - 0.5) * jit;
      const x = w2sx(x0 + dx * j / n + jx), y = w2sy(y0 + dy * j / n + jy);
      ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, 2 * Math.PI);
    }
  }
  ctx.fill();
}
function drawTracks(rt) {
  const ctx = R.ctx;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // a trail shows the last TRAIL_S[Settings] seconds of a path: of real time (the same length whatever the speed), or of
  // simulated time (that many seconds' worth at the setup's normal speed: longer when sped up, shorter in slow motion)
  const cloud = !!W.cloud, win = cloud ? Math.max(3, trailWindow()) : trailWindow(), simClock = !cloud && trailSim(), now = simClock ? W.t : rt;
  const wrap = W.wall === 'wrap', bw = W.box.w, bh = W.box.h, hbw = bw / 2, hbh = bh / 2;
  if (wrap) { ctx.beginPath(); ctx.rect(w2sx(-hbw), w2sy(hbh), bw * R.s, bh * R.s); ctx.clip(); } // (the pieces past an edge stay inside the box)
  for (let i = W.tracks.length - 1; i >= 0; i--) {
    const t = W.tracks[i], T = simClock ? t.tt : t.ts;
    const idle = T && T.length ? now - T[T.length - 1] : rt - t.upd; // (since its particle last moved on)
    if (idle > (T ? win : Math.min(win, 1.6))) { W.tracks.splice(i, 1); continue; }
    if (T) { let k = 0; while (k < T.length - 2 && now - T[k] > win) k++; if (k) trkDrop(t, k); }
    const a = clamp(1 - idle / win, 0, 1) * 0.85;
    const pts = t.pts;
    if (pts.length < 4) continue;
    if (cloud) { if (!t.dash) cloudTrack(ctx, t, a); continue; } // (neutral particles leave no trail of ions to condense on)
    ctx.strokeStyle = rgba(t.c, a);
    ctx.lineWidth = t.w;
    if (t.dash) ctx.setLineDash([3, 4]); else ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(w2sx(pts[0]), w2sy(pts[1]));
    if (wrap) { // periodic box: a step across an edge goes on out through it and comes back in through the opposite one (it drew a line straight across the box, 0.95)
      for (let k = 2; k < pts.length; k += 2) {
        const x0 = pts[k - 2], y0 = pts[k - 1], x1 = pts[k], y1 = pts[k + 1];
        let dx = x1 - x0, dy = y1 - y0;
        if (dx > hbw) dx -= bw; else if (dx < -hbw) dx += bw;
        if (dy > hbh) dy -= bh; else if (dy < -hbh) dy += bh;
        if (dx === x1 - x0 && dy === y1 - y0) { ctx.lineTo(w2sx(x1), w2sy(y1)); continue; }
        ctx.lineTo(w2sx(x0 + dx), w2sy(y0 + dy)); ctx.moveTo(w2sx(x1 - dx), w2sy(y1 - dy)); ctx.lineTo(w2sx(x1), w2sy(y1));
      }
    } else for (let k = 2; k < pts.length; k += 2) ctx.lineTo(w2sx(pts[k]), w2sy(pts[k + 1]));
    ctx.stroke();
  }
  ctx.restore();
}

/* Bonds are gathered into one path per colour, line width and (finely quantized) opacity, and each path stroked once:
   a large world has thousands of bonds, and a stroke call for each half-bond cost more than the lines themselves. */
const _bondPaths = new Map(); // colour → Path2D[] by width class (0: single, 1: multiple) × 64 opacity steps
function bondPath(col, cls, aq) {
  let arr = _bondPaths.get(col);
  if (!arr) { arr = new Array(128).fill(null); _bondPaths.set(col, arr); }
  return arr[cls * 64 + aq] || (arr[cls * 64 + aq] = new Path2D());
}
function drawBonds(rt) {
  if (R.view.bohr === 'nuc') { drawBondPairs(rt); return; }
  if (R.gl) { drawBondsGL(); return; }
  const ctx = R.ctx, s = R.s, orb = R.view.bohr === 'orb';
  const lw = Math.min(W.ultra ? 6 : 1e9, orb ? Math.max(1, 0.05 * s) : Math.max(1.4, 0.13 * s)); // (ultra-realistic: a bond is not a rod; zoomed in to nuclei, a thin line)
  const off = Math.min(W.ultra ? 8 : 1e9, Math.max(2, 0.11 * s)), aMul = orb ? 0.45 : 1;
  const X = S.x, Y = S.y, wrap = W.wall === 'wrap', hbw = W.box.w / 2, hbh = W.box.h / 2, cx = R.cx, cy = R.cy, hw = R.w / 2, hh = R.h / 2, Rw = R.w, Rh = R.h;
  const bonds = BO.any ? W.bonds.concat(boDrawBonds()) : W.bonds, nb = bonds.length; // (continuous bond orders: drawn from this step's orders)
  for (let k = 0; k < nb; k++) {
    const bd = bonds[k], a = bd.a, b = bd.b, ia = a.i, ib = b.i;
    const ax = X[ia], ay = Y[ia], bx = X[ib], by = Y[ib];
    if (wrap && (Math.abs(bx - ax) > hbw || Math.abs(by - ay) > hbh)) continue;
    const x0 = (ax - cx) * s + hw, y0 = (cy - ay) * s + hh, x1 = (bx - cx) * s + hw, y1 = (cy - by) * s + hh;
    if ((x0 < -40 && x1 < -40) || (x0 > Rw + 40 && x1 > Rw + 40) || (y0 < -40 && y1 < -40) || (y0 > Rh + 40 && y1 > Rh + 40)) continue;
    const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    const ar = !!bd.arom, n = ar ? 2 : bd.order, mx = (x0 + x1) / 2, my = (y0 + y1) / 2; // (aromatic: a full line and a faint one, alike all round the ring)
    const ca = atomColor(a), cb = atomColor(b);
    const stretch = clamp((L / s - bd.r0) / (bd.rb || 1.5), 0, 1);
    const aq = Math.round((0.95 - stretch * 0.6) * aMul * (bd.fade === undefined ? 1 : bd.fade) * 64) & 63, cls = n > 1 ? 1 : 0; // (fade: a bond order's line fading to nothing near its threshold, 1.40.1)
    const pa = bondPath(ca, cls, aq), pb = ca === cb ? pa : bondPath(cb, cls, aq);
    const aq2 = ar ? Math.round(aq * 0.8 * clamp((bd.fo || 1.5) - 1, 0.1, 1)) & 63 : aq, pa2 = ar ? bondPath(ca, cls, aq2) : pa, pb2 = ar ? (ca === cb ? pa2 : bondPath(cb, cls, aq2)) : pb;
    for (let q = 0; q < n; q++) {
      const o = (q - (n - 1) / 2) * off, ox = nx * o, oy = ny * o, qa = q === 1 ? pa2 : pa, qb = q === 1 ? pb2 : pb;
      qa.moveTo(x0 + ox, y0 + oy); qa.lineTo(mx + ox, my + oy);
      qb.moveTo(mx + ox, my + oy); qb.lineTo(x1 + ox, y1 + oy);
    }
  }
  ctx.save(); ctx.lineCap = 'round';
  for (const [col, arr] of _bondPaths) {
    ctx.strokeStyle = col;
    for (let idx = 0; idx < 128; idx++) {
      const path = arr[idx];
      if (!path) continue;
      ctx.lineWidth = idx >= 64 ? lw * 0.7 : lw;
      ctx.globalAlpha = (idx & 63) / 64;
      ctx.stroke(path);
      arr[idx] = null;
    }
  }
  ctx.restore();
  if (_bondPaths.size > 64) _bondPaths.clear(); // (colours come and go with the view settings)
}
/* An atom's colour as [r, g, b], found once a frame per slot (the bonds ask for each atom's colour several times). */
let _colGen = new Int32Array(0), _colRGB = [], _colFrame = 0;
function slotColor(i, p) {
  if (_colGen.length < S.size) { const g = new Int32Array(S.size); g.set(_colGen); _colGen = g; _colRGB.length = S.size; }
  if (_colGen[i] === _colFrame) return _colRGB[i];
  const c = hexc(atomColor(p || S.obj[i])); _colRGB[i] = c; _colGen[i] = _colFrame;
  return c;
}
/* The same bonds on the WebGL layer, drawn by the GPU from the slot textures (gl.js): the vertex buffer is rebuilt only
   when the bonding changes; each frame costs one draw call and no JavaScript per bond. */
function drawBondsGL() {
  const s = R.s, orb = R.view.bohr === 'orb';
  const hw = Math.min(W.ultra ? 3 : 1e9, (orb ? Math.max(1, 0.05 * s) : Math.max(1.4, 0.13 * s)) / 2);
  const off = Math.min(W.ultra ? 8 : 1e9, Math.max(2, 0.11 * s)), aMul = orb ? 0.45 : 1;
  if (BO.any) glBondsBuild(W.bonds.concat(boDrawBonds()), -(R.boGen = (R.boGen || 0) + 1)); else glBondsBuild(W.bonds, W.topo); // (continuous bond orders: built again each frame)
  glDrawBonds(hw, off, aMul, W.wall === 'wrap', W.box.w / 2, W.box.h / 2);
}
/* The slot textures for this frame: positions always; the balls' colours and styles when they may have changed (per
   frame when the colour follows charge or heat; else when a count changed, and every eighth frame anyway, since an ion
   forming changes a radius without any count changing). Leptons and bare nuclei are left out (drawn by other means). */
const _elCol = [], _elColAnti = [];
function elColor(Z, anti) { const T = anti ? _elColAnti : _elCol; let c = T[Z]; if (!c) { c = T[Z] = hexc(anti ? mixHex(baseElColor(Z), ANTI_TINT, 0.5) : baseElColor(Z)); } return c; }
let _stySig = '', _styFrame = 0;
function glSlotsPrepare() {
  const hi = S.hi;
  glSlotPositions(hi);
  const mode = R.view.color, bohr = R.view.bohr, perFrame = mode !== 'element';
  const sig = `${W.topo}|${W.dirty}|${W.spawned}|${W.deaths}|${mode}|${bohr}|${hi}|${R.as}|${R.cvd}|${W.d3 ? 3 : 2}`;
  if (!perFrame && sig === _stySig && (++_styFrame & 7)) return;
  _stySig = sig; _styFrame = 0;
  const C = GL_T.colA, Y = GL_T.styA, DEAD = S.dead, K = S.k, Z = S.Z, NE = S.ne, ANTI = S.anti, OBJ = S.obj;
  const maxAtom = bohr === 'auto' ? 30 : 1e9, nCol = hexc(N_COL); // (an atom drawn 30 px or bigger gets the Bohr picture instead)
  for (let i = 0; i < hi; i++) {
    const c4 = 4 * i;
    if (DEAD[i] === 1 || K[i] !== NUC || (Z[i] > 0 && NE[i] === 0)) { C[c4 + 3] = 0; continue; }
    if (Z[i] === 0) { Y[c4] = FREE_N_R; Y[c4 + 1] = 1.6; Y[c4 + 2] = 1e9; C[c4] = nCol[0]; C[c4 + 1] = nCol[1]; C[c4 + 2] = nCol[2]; C[c4 + 3] = 255; continue; }
    const p = OBJ[i], col = mode === 'element' ? elColor(Z[i], ANTI[i] === 1) : hexc(atomColor(p));
    Y[c4] = (W.d3 && typeof rd3 === 'function' ? rd3(p) : p.rd) * R.as; Y[c4 + 1] = 2.4; Y[c4 + 2] = maxAtom; C[c4] = col[0]; C[c4 + 1] = col[1]; C[c4 + 2] = col[2]; C[c4 + 3] = 255; // (3-D: lone ions drawn smaller, rd3, 1.23.2)
  }
  glSlotStyle(hi);
}
/* Particle view: a bond is its shared electrons, one pair per bond order, swirling between the two nuclei and
   sitting nearer the more electronegative atom. */
function drawBondPairs(rt) {
  const ctx = R.ctx;
  ctx.save();
  for (const bd of BO.any ? W.bonds.concat(boDrawBonds().filter(b => b.fade >= 0.5)) : W.bonds) { // (bond orders' and quantum bonds' too: they hold no stored bonds; those counted, half faded in, 1.40.1 bug fix)
    const a = bd.a, b = bd.b;
    if (W.wall === 'wrap' && (Math.abs(b.x - a.x) > W.box.w / 2 || Math.abs(b.y - a.y) > W.box.h / 2)) continue;
    const x0 = w2sx(a.x), y0 = w2sy(a.y), x1 = w2sx(b.x), y1 = w2sy(b.y);
    if ((x0 < -40 && x1 < -40) || (x0 > R.w + 40 && x1 > R.w + 40) || (y0 < -40 && y1 < -40) || (y0 > R.h + 40 && y1 > R.h + 40)) continue;
    bondPair(ctx, bd, x0, y0, x1, y1);
  }
  ctx.restore();
}
/* One bond's shared electrons between its two nuclei drawn at (x0, y0) and (x1, y1), sized by R.s (the 3-D view sets it
   to the scale at the bond's depth: the particle view in 3-D, 1.26 sweep). */
function bondPair(ctx, bd, x0, y0, x1, y1) {
  const a = bd.a, b = bd.b, s = R.s, er = electronR(), sep = Math.max(1.6, 0.1 * s), off = Math.max(3, 0.24 * s);
  {
    const L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, nx = -uy, ny = ux;
    // between the edges of the two (enlarged) nuclei, nearer the more electronegative atom
    const ra = nucleonR() * rnUnit(a.Z + a.N), rb = nucleonR() * rnUnit(b.Z + b.N);
    const hg = Math.max(0, (L - ra - rb) / 2), t = hg > 0 ? ra + hg : L / 2;
    const pull = clamp(0.15 * (((b.el && b.el.en) || 2.5) - ((a.el && a.el.en) || 2.5)), -0.35, 0.35) * (hg > 0 ? hg : L / 2);
    const mx = x0 + ux * (t + pull), my = y0 + uy * (t + pull);
    const sp = ballSprite(a.anti ? POS_COL : E_COL, er), n = bd.order;
    for (let k = 0; k < n; k++) {
      const o = (k - (n - 1) / 2) * off, cx = mx + nx * o, cy = my + ny * o;
      const ph = W.at * 2.4 + (a.id * 7 + b.id * 13 + k * 2.1) % 6.283;
      const c = Math.cos(ph) * sep, sn = Math.sin(ph) * sep * 0.55; // the pair swirls in a flat ellipse along the bond
      const dx = ux * c + nx * sn, dy = uy * c + ny * sn;
      drawSprite(sp, cx + dx, cy + dy); drawSprite(sp, cx - dx, cy - dy);
    }
  }
}
function drawHBonds() {
  if (R.s < 6) return;
  const ctx = R.ctx;
  const H = [], acc = [];
  for (const p of W.parts) {
    if (p.dead || p.k !== NUC) continue;
    if (p.polarH) H.push(p);
    else if ((p.Z === 7 || p.Z === 8 || p.Z === 9) && p.ne > 0 && p.lp > 0) acc.push(p);
  }
  if (!H.length || !acc.length || H.length * acc.length > 120000) return;
  ctx.save(); ctx.strokeStyle = 'rgba(140,200,255,0.45)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
  ctx.beginPath();
  for (const h of H) {
    const d = h.bonds[0] ? other(h.bonds[0], h) : null;
    for (const a of acc) {
      if (a === d) continue;
      const dx = a.x - h.x, dy = a.y - h.y, r2 = dx * dx + dy * dy;
      if (r2 < 1.5 * 1.5 || r2 > 2.3 * 2.3) continue;
      ctx.moveTo(w2sx(h.x), w2sy(h.y)); ctx.lineTo(w2sx(a.x), w2sy(a.y));
    }
  }
  ctx.stroke(); ctx.restore();
}

/* Ionic attractions (Lab → View): a dotted line between ions of opposite charge that are touching, held by their
   charges alone — the bond of a salt, which shares no electrons and so has no bond line of its own. Thicker for
   higher charges (the pull goes as q₁q₂). Sorted along x and swept, so a crystal of thousands of ions costs little. */
/* Quantum nuclei (1.12): each atom's ring of beads, where its nucleus could be found, as small dots joined in a loop
   over the atom (drawn once the spread is a few pixels: from 30 px per Å). */
function drawRings() {
  if (R.s < 30) return;
  const ctx = R.ctx, P = PI.P, cap = PI.cap, L = PI.list, rb = clamp(0.035 * R.s, 1, 4);
  ctx.save(); ctx.globalCompositeOperation = 'source-over';
  for (let a = 0; a < PI.n; a++) {
    const i = L[a], p = S.obj[i]; if (!p || p.dead) continue;
    const x = w2sx(p.x), y = w2sy(p.y); if (x < -20 || y < -20 || x > R.w + 20 || y > R.h + 20) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let k = 0; k <= P; k++) { const o = (k % P) * cap + i, bx = x + PI.ox[o] * R.s, by = y - PI.oy[o] * R.s; k ? ctx.lineTo(bx, by) : ctx.moveTo(bx, by); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let k = 0; k < P; k++) { const o = k * cap + i; ctx.beginPath(); ctx.arc(x + PI.ox[o] * R.s, y - PI.oy[o] * R.s, rb, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}
function drawIonic() {
  if (R.s < 4) return;
  // (1.12) The ions are lone ions and charged molecules (CN⁻, OH⁻, NO₃⁻ …: the whole molecule's net charge, wherever its
  // formal charge sits). A line joins a cation and an anion in contact, drawn between their closest atoms; contact is
  // judged with each atom's force-field size (half its LJ diameter ljR: a lone ion's ionic radius, an atom in a molecule
  // its van der Waals size), not the drawing radius, which for an atom in a molecule is its small covalent one (C in
  // CN⁻ reached only 1.99 Å from Na⁺, which it touches at 2.7 Å).
  const at = [], seen = new Set();
  for (const p of W.parts) {
    if (p.dead || p.k !== NUC || p.ne <= 0 || p.q === 0 || seen.has(p)) continue;
    const g = linked(p) ? molecule(p) : [p];
    let Q = 0; for (const a of g) { seen.add(a); Q += a.q; }
    if (Math.abs(Q) < 1) continue;
    for (const a of g) at.push({ p: a, g, Q });
  }
  if (at.length < 2) return;
  at.sort((a, b) => a.p.x - b.p.x);
  const best = new Map(); // (one line for each pair of ions: their closest atoms)
  for (let i = 0; i < at.length; i++) {
    const A = at[i], a = A.p, ra = 0.5 * a.ljR;
    for (let j = i + 1; j < at.length; j++) {
      const B = at[j], b = B.p, dx = b.x - a.x;
      if (dx > 8) break;
      if (A.Q * B.Q >= 0) continue;
      const dy = b.y - a.y, r = Math.hypot(dx, dy), reach = 1.3 * (ra + 0.5 * b.ljR);
      if (r > reach || r < 0.3) continue;
      const key = A.Q > 0 ? A.g[0].id + ':' + B.g[0].id : B.g[0].id + ':' + A.g[0].id, o = best.get(key);
      if (!o || r < o.r) best.set(key, { r, a, b, qq: Math.abs(A.Q * B.Q) });
    }
  }
  const ctx = R.ctx, byW = new Map();
  for (const { a, b, qq } of best.values()) {
    const w = clamp(0.8 + 0.35 * Math.sqrt(qq), 1, 2.6), k = w.toFixed(1);
    let list = byW.get(k); if (!list) byW.set(k, list = []);
    list.push(w2sx(a.x), w2sy(a.y), w2sx(b.x), w2sy(b.y));
  }
  if (!byW.size) return;
  ctx.save(); ctx.strokeStyle = R.cvd ? 'rgba(240,228,66,0.6)' : 'rgba(255,196,120,0.6)'; ctx.setLineDash([1.5, 3.5]); ctx.lineCap = 'round';
  for (const [k, L] of byW) {
    ctx.lineWidth = +k; ctx.beginPath();
    for (let i = 0; i < L.length; i += 4) { ctx.moveTo(L[i], L[i + 1]); ctx.lineTo(L[i + 2], L[i + 3]); }
    ctx.stroke();
  }
  ctx.restore();
}

/* The Measure tool's marks: lines between the atoms picked, each with its length, and the angle's arc at the middle
   atom of three. They follow the atoms. */
function drawMeasure() {
  const m = (R.measure || []).filter(p => !p.dead); if (!m.length) return;
  const ctx = R.ctx, P = m.map(p => [w2sx(p.x), w2sy(p.y)]), acc = cssVar('--accent') || '#6aa6ff';
  ctx.save(); ctx.lineWidth = 1.6; ctx.strokeStyle = acc; ctx.fillStyle = acc; ctx.setLineDash([5, 3]);
  ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.setLineDash([]);
  for (const [x, y] of P) { ctx.beginPath(); ctx.arc(x, y, Math.max(6, Math.min(18, 0.45 * R.s)), 0, Math.PI * 2); ctx.stroke(); }
  const tag = (t, x, y) => { ctx.font = '600 12px ' + (cssVar('--font-data') || 'monospace'); const w = ctx.measureText(t).width + 10; ctx.fillStyle = 'rgba(8,14,22,0.82)'; ctx.fillRect(x - w / 2, y - 10, w, 20); ctx.fillStyle = '#eaf2ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y + 0.5); };
  for (let i = 0; i + 1 < m.length; i++) tag(fmtA(measureDist(m[i], m[i + 1])), (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2 - 14);
  if (m.length >= 3) {
    const [bx, by] = P[1], a1 = Math.atan2(P[0][1] - by, P[0][0] - bx), a2 = Math.atan2(P[2][1] - by, P[2][0] - bx), r = 28;
    let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    ctx.strokeStyle = acc; ctx.beginPath(); ctx.arc(bx, by, r, a1, a1 + d, d < 0); ctx.stroke();
    const am = a1 + d / 2; tag(measureAngle(m[0], m[1], m[2]).toFixed(1) + '°', bx + Math.cos(am) * (r + 22), by + Math.sin(am) * (r + 22));
  }
  ctx.restore();
}

/* The ultra-realistic mode's particles (1.03): at their true sizes. A free electron or positron, a point, and a bare
   nucleus or a neutron smaller than a pixel are a one-pixel dot; a nucleus is 1.2·A^⅓ fm in radius. An atom is its
   electron cloud as usual until that is larger than the view, then a faint wash with its nucleus, at its true size,
   at the centre. */
function drawUltraParts(ctx, rt) {
  const s = R.s, bohrMode = R.view.bohr, Wd = R.w, Ht = R.h, diag = Math.hypot(Wd, Ht);
  ctx.globalCompositeOperation = 'source-over';
  for (const p of W.parts) {
    if (p.dead) continue;
    const x = w2sx(p.x), y = w2sy(p.y);
    if (p.k !== NUC) { if (x < -4 || y < -4 || x > Wd + 4 || y > Ht + 4) continue; ctx.fillStyle = p.k === ELEC ? E_COL : POS_COL; ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5); continue; }
    const rn = trueRfm(p) * FM * s;
    if (p.Z === 0 || p.ne === 0) { // a neutron or a bare nucleus
      if (x < -rn - 4 || y < -rn - 4 || x > Wd + rn + 4 || y > Ht + rn + 4) continue;
      ultraNucleus(ctx, x, y, rn, p.Z, p.N, p.anti, diag, p.id || 0);
      if (rn > 7 && lblOn(p)) smallTag(ctx, speciesLabel(p), x, y + rn + 9);
      continue;
    }
    const r = Math.max(2.4, p.rd * R.as * s);
    if (x < -r || y < -r || x > Wd + r || y > Ht + r) continue;
    const col = atomColor(p);
    if (r <= 1500) {
      if (bohrMode === 'orb') drawOrbitalAtom(ctx, p, x, y, true);
      else if (bohrMode === 'on' || bohrMode === 'nuc' || (bohrMode === 'auto' && r >= 30)) drawBohr(ctx, p, x, y, r, rt, col, rn);
      else { drawSprite(ballSprite(col, r), x, y); if (lblOn(p) && r >= 8.5) labelAtom(ctx, p.mu ? 'Mu' : p.anti ? barSym(p.el.sym) : elSym(p), x, y, r, luminance(col) > 150 ? '#16202b' : '#f1f5f9'); }
    } else { // inside the atom's electron cloud: a faint wash of its colour
      const c = hexc(col); ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.10)`;
      const d = Math.hypot(x - Wd / 2, y - Ht / 2);
      if (d + diag / 2 < r) ctx.fillRect(0, 0, Wd, Ht); else { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
    if (rn >= 0.5) { ultraNucleus(ctx, x, y, rn, p.Z, p.N, p.anti, diag, p.id || 0); if (rn > 7 && lblOn(p)) smallTag(ctx, nucSym(p.Z, p.N), x, y + rn + 9); }
  }
}
function ultraNucleus(ctx, x, y, rn, Z, N, anti, diag, seed = 0) {
  const A = Z + N, pc = anti ? PBAR_COL : P_COL, nc = anti ? NBAR_COL : N_COL;
  if (rn < 1.2) { ctx.fillStyle = Z ? (A > 70 ? '#e8796f' : pc) : nc; ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5); return; }
  if (rn > 4 * diag) { ctx.fillStyle = 'rgba(232,121,111,0.35)'; ctx.fillRect(0, 0, R.w, R.h); return; } // (inside the nucleus)
  if (rn < 20 || A <= 1) {
    if (A === 1 && rn >= 20) { nucleonBall(ctx, x, y, rn, !!Z, anti, 0); return; } // (a lone proton or neutron, with its quarks when large)
    ctx.fillStyle = A === 1 ? (Z ? pc : nc) : A > 70 ? '#e8796f' : pc; ctx.beginPath(); ctx.arc(x, y, rn, 0, Math.PI * 2); ctx.fill(); return;
  }
  // (1.11, more detail) A ball of A nucleons, each at its true size (0.88 fm) in a sphere of 1.2·A^⅓ fm, drawn back to
  // front and shaded; the diffuse edge of the nuclear density (Woods–Saxon, 0.55 fm skin) as a glow; deformed nuclei
  // stretched along an axis (β₂ estimated from their valence nucleons, nucDeform); quarks inside each nucleon when
  // they are large enough to see.
  const L = nucLayout(Z, N, seed), s = rn / L.R, a = 0.55 * s, b2 = L.beta, ax = 1 + 0.63 * b2, ay = 1 - 0.32 * b2, c = Math.cos(L.psi), sn = Math.sin(L.psi);
  ctx.save(); ctx.translate(x, y); ctx.rotate(L.psi); ctx.scale(ax, ay); // (the skin, in the frame of the symmetry axis: density falling from 90% to 10% over about 4.4a)
  const g = ctx.createRadialGradient(0, 0, Math.max(0, rn - 2 * a), 0, 0, rn + 3 * a), sk = anti ? '120,200,255' : '255,170,120';
  g.addColorStop(0, `rgba(${sk},0.45)`); g.addColorStop(0.45, `rgba(${sk},0.18)`); g.addColorStop(1, `rgba(${sk},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rn + 3 * a, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  const br = 0.88 * s;
  for (const q of L.order) {
    const u = L.px[q] * ax * s, v = L.py[q] * ay * s; // (in the frame of the symmetry axis, then turned)
    nucleonBall(ctx, x + u * c - v * sn, y + u * sn + v * c, br, L.isP[q], anti, L.pz[q]);
  }
  if (rn > 70) smallTag(ctx, `R ≈ ${(1.2 * Math.cbrt(A)).toFixed(1)} fm · ${Z} p, ${N} n${b2 >= 0.08 ? ` · prolate, β₂ ≈ ${b2.toFixed(2)}` : ' · about spherical'}`, x, y + rn * Math.max(ax, ay) + 24);
}
/* One nucleon, shaded as a ball; from 26 px its three valence quarks (uud, udd; for antinucleons the antiquarks),
   in the three colour charges, lettered from 60 px. depth (−1 … 1) dims the ones at the back. */
function nucleonBall(ctx, x, y, r, isP, anti, depth) {
  const col = isP ? (anti ? PBAR_COL : P_COL) : (anti ? NBAR_COL : N_COL), [cr, cg, cb] = hexc(col), k = 0.78 + 0.22 * (depth || 0);
  const g = ctx.createRadialGradient(x - 0.35 * r, y - 0.4 * r, 0.1 * r, x, y, r);
  g.addColorStop(0, `rgb(${Math.min(255, cr * k + 70)},${Math.min(255, cg * k + 70)},${Math.min(255, cb * k + 70)})`);
  g.addColorStop(0.7, `rgb(${cr * k | 0},${cg * k | 0},${cb * k | 0})`); g.addColorStop(1, `rgb(${cr * k * 0.55 | 0},${cg * k * 0.55 | 0},${cb * k * 0.55 | 0})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (r < 26) return;
  const fl = isP ? ['u', 'u', 'd'] : ['u', 'd', 'd'], qc = ['#ff4d4d', '#3ddc84', '#4d8bff'], qr = Math.max(2, 0.13 * r);
  for (let i = 0; i < 3; i++) {
    const th = -Math.PI / 2 + i * 2.0944, qx = x + 0.42 * r * Math.cos(th), qy = y + 0.42 * r * Math.sin(th);
    ctx.fillStyle = qc[i]; ctx.beginPath(); ctx.arc(qx, qy, qr, 0, Math.PI * 2); ctx.fill();
    if (r >= 60) { ctx.fillStyle = '#fff'; ctx.font = `600 ${Math.round(qr * 1.1)}px ${R.fontData || 'monospace'}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(anti ? fl[i] + '\u0304' : fl[i], qx, qy); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; }
  }
}
/* Where a nucleus's nucleons sit (fm, in the frame of its symmetry axis), back to front: a low-discrepancy fill of
   the sphere of radius 1.2·A^⅓ − 0.88 fm, protons and neutrons interleaved; cached per nuclide and orientation. */
const _nucLay = new Map();
function nucLayout(Z, N, seed) {
  const key = Z + '_' + N + '_' + (seed & 7); let L = _nucLay.get(key); if (L) return L;
  const A = Z + N, R0 = 1.2 * Math.cbrt(A), rIn = Math.max(0, R0 - 0.88), px = new Float32Array(A), py = new Float32Array(A), pz = new Float32Array(A), isP = new Array(A);
  let np = 0;
  for (let k = 0; k < A; k++) {
    const r = rIn * Math.cbrt((k + 0.5) / A), cz = 1 - 2 * ((k * 0.7548776662 + 0.25) % 1), ph = 2 * Math.PI * ((k * 0.5698402910 + (seed & 7) * 0.13) % 1), sz = Math.sqrt(Math.max(0, 1 - cz * cz));
    px[k] = r * sz * Math.cos(ph); py[k] = r * cz; pz[k] = r * sz * Math.sin(ph) / Math.max(0.01, rIn);
    isP[k] = (np + 0.5) / Math.max(1, Z) <= (k + 1) / A && np < Z; if (isP[k]) np++;
  }
  const order = Array.from({ length: A }, (_, k) => k).sort((i, j) => pz[i] - pz[j]);
  L = { R: R0, px, py, pz, isP, order, beta: nucDeform(Z, N), psi: ((seed * 0.6180339887) % 1) * Math.PI };
  if (_nucLay.size > 64) _nucLay.clear();
  _nucLay.set(key, L); return L;
}
/* The quadrupole deformation β₂ of a nucleus in its ground state, estimated from its valence nucleons (Casten's P
   factor, P = NpNn/(Np + Nn), counted from the nearest magic numbers): spherical near closed shells, about 0.3 in the
   middle of the rare earths and the actinides (²³⁸U: P 6.7 → 0.30 (the cap), measured 0.29; ¹⁵⁴Sm 0.30, measured 0.34;
   ²⁰⁸Pb 0). Drawn only; nothing in the physics uses it. */
function nucDeform(Z, N) {
  if (Z + N < 40) return 0;
  const val = (n, M) => { let d = 1e9; for (const m of M) d = Math.min(d, Math.abs(n - m)); return d; };
  const Np = val(Z, [2, 8, 20, 28, 50, 82, 114]), Nn = val(N, [2, 8, 20, 28, 50, 82, 126, 184]);
  if (!Np || !Nn) return 0;
  const P = Np * Nn / (Np + Nn);
  return clamp(0.3 * (P - 2) / 3.5, 0, 0.3);
}
function nucleusBeads(ctx, x, y, rn, Z, N, alpha, anti) {
  const A = Z + N;
  if (A <= 0) return;
  const pc = anti ? PBAR_COL : P_COL, nc = anti ? NBAR_COL : N_COL;
  if (A > 70 || rn < 3) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = A > 70 ? '#e8796f' : pc;
    ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, rn), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    return;
  }
  const br = Math.max(0.8, rn / Math.sqrt(A) * 1.05);
  // deterministic interleave of protons and neutrons
  let pz = 0;
  for (let k = 0; k < A; k++) {
    const rr = A === 1 ? 0 : rn * Math.sqrt((k + 0.5) / A) * 0.92, th = k * 2.39996; // (a lone nucleon sits at the centre)
    const isP = (pz + 0.5) / Z <= (k + 1) / A && pz < Z;
    if (isP) pz++;
    const bx = x + rr * Math.cos(th), by = y + rr * Math.sin(th);
    ctx.globalAlpha = alpha;
    drawSprite(ballSprite(isP ? pc : nc, br), bx, by);
  }
  ctx.globalAlpha = 1;
}

function drawParticles(rt) {
  const ctx = R.ctx, s = R.s;
  const bohrMode = R.view.bohr;
  const pad = 40;
  R.orbBudget = 2.5e5; // pixels of new orbital pictures per frame (a few ms)
  ctx.save();
  // incandescent halos & excitation glow (additive)
  ctx.globalCompositeOperation = 'lighter';
  const parts = W.parts, np = parts.length, PI = partsSync(), X = S.x, Y = S.y, DEAD = S.dead, K = S.k, NE = S.ne;
  const cx = R.cx, cy = R.cy, hw = R.w / 2, hh = R.h / 2, xMax = R.w + pad, yMax = R.h + pad;
  const gl = R.gl, Z = S.Z;
  if (W.ultra) drawUltraParts(ctx, rt); else {
  if (!R.lite) for (let j = 0; j < np; j++) {
    const i = PI[j];
    if (DEAD[i] === 1) continue;
    const x = (X[i] - cx) * s + hw, y = (cy - Y[i]) * s + hh;
    if (x < -pad || y < -pad || x > xMax || y > yMax) continue;
    const p = parts[j];
    if (K[i] === NUC && NE[i] > 0 && p.tLocal > 900 && !p.fast) {
      const a = clamp((p.tLocal - 900) / 4000, 0, 0.7), rg = clamp(p.rd * R.as * s * 3.2, 6, 48); // (capped: zoomed in, a halo, not a blob)
      if (gl) glGlow(x, y, rg, blackbodyRGB(p.tLocal), a); else drawSprite(glowSprite(blackbodyRGB(p.tLocal), rg), x, y, a);
    }
    if (p.glow > 0.02 && p.glowC) { const rg = clamp(p.rd * R.as * s * 5, 10, 32); if (gl) glGlow(x, y, rg, p.glowC, p.glow); else drawSprite(glowSprite(p.glowC, rg), x, y, p.glow); } // (light given off: a glint, however far zoomed in)
  }
  ctx.globalCompositeOperation = 'source-over';
  // the WebGL layer: the plain balls (atoms, ions, neutrons, free leptons with their glows) in one draw call each,
  // laid down here; the 2D pass below then adds what goes on top of them and draws whatever is not a plain ball
  const glBalls = gl && (bohrMode === 'auto' || bohrMode === 'on');
  if (glBalls) {
    const lite = R.lite, rl = lepR(s), rlg = clamp(rl * 4.5, 7, 28), eCol = hexc(E_COL), pCol = hexc(POS_COL);
    const bohrAll = bohrMode === 'on';
    if (!bohrAll) glDrawSlots(S.hi); // atoms and neutrons: one draw call from the slot textures
    for (let j = 0; j < np; j++) { // free leptons, with their glows, by item (few)
      const i = PI[j];
      if (DEAD[i] === 1 || K[i] === NUC) continue;
      const x = (X[i] - cx) * s + hw, y = (cy - Y[i]) * s + hh;
      if (x < -pad || y < -pad || x > xMax || y > yMax) continue;
      const p = parts[j], c = K[i] === ELEC ? eCol : pCol; if (!lite) glGlow(x, y, rlg, c, p.rad ? 1 : 0.55); glBall(x, y, lite ? rl * 1.2 : rl, c);
    }
    glFlush();
  }
  // with the balls on the WebGL layer, a plain atom too small for a label or a charge badge needs nothing more here
  const ANTI = S.anti, plainSkip = glBalls && s * 1.6 < 5;
  const lateLeptons = bohrMode === 'orb' ? [] : null; // over the orbital clouds, free electrons go on top
  for (let j = 0; j < np; j++) {
    const i = PI[j];
    if (DEAD[i] === 1) continue;
    if (glBalls && K[i] !== NUC) continue; // (free leptons: on the WebGL layer)
    if (plainSkip && NE[i] > 0 && ANTI[i] === 0 && Z[i] > 0) continue;
    const x = (X[i] - cx) * s + hw, y = (cy - Y[i]) * s + hh;
    if (x < -pad || y < -pad || x > xMax || y > yMax) continue;
    const p = parts[j];
    if (K[i] !== NUC) {
      if (lateLeptons) lateLeptons.push(p); else drawLepton(ctx, p, x, y, bohrMode);
      continue;
    }
    if (p.Z === 0) { // neutron
      if (bohrMode === 'nuc') { // a single nucleon, the same size as those in nuclei, with a faint halo
        const rb = 1.12 * nucleonR();
        if (!R.lite) { ctx.globalCompositeOperation = 'lighter'; drawSprite(glowSprite([150, 165, 185], Math.max(6, rb * 4)), x, y, 0.3); }
        ctx.globalCompositeOperation = 'source-over'; drawSprite(nucleusSprite(0, 1, nucleonR(), p.anti), x, y);
        continue;
      }
      const r = freeR(FREE_N_R, s); // (1.39.6: half what it was)
      if (!glBalls) drawSprite(ballSprite(N_COL, r), x, y);
      if (r > 9 && bohrMode !== 'nuc') label(ctx, 'n', x, y, r, '#1b2430');
      continue;
    }
    if (p.ne === 0 && p.mu) { muNucleus(ctx, x, y); continue; } // (a bare μ⁺ (muonium stripped): a lepton, not a proton, 1.26 bug fix)
    if (p.ne === 0 && bohrMode === 'nuc') { // bare nucleus, every nucleon shown
      const nsp = nucleusSprite(p.Z, p.N, nucleonR(), p.anti);
      ctx.globalCompositeOperation = 'lighter'; // true size, so a halo marks it out
      if (!R.lite) drawSprite(glowSprite(p.anti ? [190, 120, 255] : [255, 110, 90], Math.max(7, nsp.rn * 3.2)), x, y, 0.4);
      ctx.globalCompositeOperation = 'source-over';
      drawSprite(nsp, x, y);
      if (p.muB) muOrbit(ctx, p, x, y, nsp.rn);
      continue;
    }
    if (p.ne === 0) { // bare nucleus
      const rn = p.Z + p.N === 1 ? freeR(p.rd * FREE_P_K * R.as, s) : Math.max(2.6, p.rd * R.as * s); // (a lone proton or antiproton half its size, 1.39.6)
      ctx.globalCompositeOperation = 'lighter';
      if (!R.lite) drawSprite(glowSprite(p.anti ? [190, 120, 255] : [255, 110, 90], rn * 3.2), x, y, 0.35);
      ctx.globalCompositeOperation = 'source-over';
      nucleusBeads(ctx, x, y, rn, p.Z, p.N, 1, p.anti);
      if (p.muB) muOrbit(ctx, p, x, y, rn); // (a bare nucleus with a muon: it shows, 1.39.6)
      if (p.Z + p.N === 1 && bohrMode !== 'nuc') { if (rn > 9) label(ctx, p.anti ? 'p̄' : 'p', x, y, rn, '#2a1414'); } // (a lone proton's symbol inside, as the neutron's, 1.39.6)
      else if (rn > 7 && lblOn(p) && bohrMode !== 'nuc') smallTag(ctx, speciesLabel(p), x, y + rn + 9);
      continue;
    }
    const r = Math.max(2.4, p.rd * R.as * s);
    if (bohrMode === 'nuc') { drawNucView(p, x, y, r, rt); continue; }
    if (bohrMode === 'orb') {
      const rv = drawOrbitalAtom(ctx, p, x, y);
      if (lblOn(p) && rv >= 12) {
        ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = CHAMBER.dim; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(speciesLabel(p), x, y + rv + 9);
      }
      if (p.anti) {
        ctx.save(); ctx.strokeStyle = 'rgba(190,130,255,0.85)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(x, y, rv + 3, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      if (p.q !== 0 && rv >= 5 && badgeOn(p)) chargeBadge(ctx, p.q, x + rv * 0.78, y - rv * 0.78, Math.min(rv, 20));
      continue;
    }
    const col = atomColor(p);
    const bohr = bohrMode === 'on' || (bohrMode === 'auto' && r >= 30);
    if (bohr) drawBohr(ctx, p, x, y, r, rt, col);
    else {
      if (!glBalls) drawSprite(ballSprite(col, r), x, y);
      if (lblOn(p) && r >= 8.5) labelAtom(ctx, p.mu ? 'Mu' : p.anti ? barSym(p.el.sym) : elSym(p), x, y, r, luminance(col) > 150 ? '#16202b' : '#f1f5f9');
    }
    if (p.anti) { // antimatter: a dashed violet halo
      ctx.save(); ctx.strokeStyle = 'rgba(190,130,255,0.85)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(x, y, r + 3, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (p.q !== 0 && r >= 5 && badgeOn(p)) chargeBadge(ctx, p.q, x + r * 0.78, y - r * 0.78, r);
  }
  if (lateLeptons) for (const p of lateLeptons) drawLepton(ctx, p, w2sx(p.x), w2sy(p.y), bohrMode);
  } // (not the ultra-realistic mode)
  ctx.restore();
  // the Select tool's selection: a ring round each (a tint only, when there are thousands)
  if (R.msel.size) {
    ctx.save(); ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.fillStyle = 'rgba(255,209,102,0.35)'; ctx.lineWidth = 1.5;
    const many = R.msel.size > 2500;
    ctx.beginPath();
    for (const p of R.msel) {
      if (p.dead) continue;
      const x = w2sx(p.x), y = w2sy(p.y); if (x < -20 || y < -20 || x > R.w + 20 || y > R.h + 20) continue;
      const r = Math.max(4, (p.k === NUC ? p.rd : 0.15) * s) + (many ? 1 : 3);
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    if (many) ctx.fill(); else ctx.stroke();
    ctx.restore();
  }
  if (R.molTags.length) { // names from Identify molecules, over each molecule for a while, fading at the end
    const now = W.rt; let live = 0;
    ctx.save(); ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of R.molTags) {
      const left = t.until - now; if (left <= 0 || t.p.dead) continue; live++;
      const x = w2sx(t.p.x), y = w2sy(t.p.y) - Math.max(6, t.p.rd * s) - 10; if (x < -80 || y < -20 || x > R.w + 80 || y > R.h + 20) continue;
      ctx.globalAlpha = Math.min(1, left / 1.5); const w = ctx.measureText(t.text).width + 10;
      ctx.fillStyle = 'rgba(16,27,36,0.78)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 8, w, 16, 4); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.fillText(t.text, x, y);
    }
    ctx.restore();
    if (!live) R.molTags.length = 0;
  }
  // selection / hover rings (a photon, neutrino or unstable particle in flight: a ring where it is now)
  if (R.selX) { const h = selXHead(); if (h) { ctx.save(); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w2sx(h[0]), w2sy(h[1]), 9, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); } }
  for (const p of [R.sel, R.hover]) {
    if (!p || p.dead) continue;
    const x = w2sx(p.x), y = w2sy(p.y), r = Math.max(6, (p.k === NUC ? p.rd : 0.15) * s) + 5;
    ctx.save(); ctx.strokeStyle = p === R.sel ? '#ffd166' : 'rgba(255,255,255,0.6)'; ctx.lineWidth = p === R.sel ? 2 : 1;
    ctx.setLineDash(p === R.sel ? [] : [3, 3]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}
/* Unstable particles in flight (muons, pions, kaons…): a glowing point in the particle's colour with its symbol;
   neutral ones, which leave no track in a real detector, a ring and a dotted path. */
const _xpHex = {};
/* Strings breaking (W.strings): a colour string stretching out both ways from a hard collision, then snapping into
   pieces, each piece the seed of a hadron (shown in real time, about a second; the real thing takes 10⁻²³ s). (The
   quark–gluon plasma: drawQGP.) Pictures of what happened: the products themselves are already flying. */
function drawStrings(rt) {
  const ctx = R.ctx;
  if (W.strings && W.strings.length) {
    ctx.save(); ctx.lineCap = 'round';
    for (let i = W.strings.length - 1; i >= 0; i--) {
      const s = W.strings[i], age = s.age || 0;
      if (age > 1.4 || age < 0) { W.strings.splice(i, 1); continue; }
      const grow = Math.min(1, age / 0.35), Lpx = Math.max(60, 12 * R.s) * grow, a = age < 0.9 ? 1 : 1 - (age - 0.9) / 0.5; // (its length on screen, in pixels)
      const x = w2sx(s.x), y = w2sy(s.y), ux = s.ax, uy = -s.ay, n = s.n, broken = age > 0.35;
      ctx.lineWidth = 3; ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 10;
      for (const sg of [1, -1]) for (let k = 0; k < n / 2; k++) {
        const t0 = k / (n / 2), t1 = (k + 1) / (n / 2), gap = broken ? 0.12 : 0, L0 = Lpx * (t0 + gap / 2), L1 = Lpx * (t1 - gap / 2);
        ctx.strokeStyle = `rgba(255,${180 - 60 * (k % 2)},${90 + 80 * (k % 3 === 0)},${(0.85 * a).toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(x + sg * ux * L0, y + sg * uy * L0); ctx.lineTo(x + sg * ux * L1, y + sg * uy * L1); ctx.stroke();
      }
      ctx.shadowBlur = 0;
      if (R.view.labels && s.nh) { // (1.34.1, the owner: a label for "the big colored dashed streaks": what they are, by the end of one arm)
        const lab = broken ? `string broke into ${s.nh} hadrons` : 'colour string (QCD) stretching';
        ctx.font = `600 10px ${CH_FONT}`; ctx.textBaseline = 'middle'; const w = ctx.measureText(lab).width;
        const side = ux >= 0 ? 1 : -1, ex = x + side * ux * Lpx, ey = y + side * uy * Lpx;
        const tx = clamp(ex + 8 > R.w - w - 4 ? ex - 8 - w : ex + 8, 4, R.w - w - 4), ty = clamp(ey - 10, 8, R.h - 8);
        ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = `rgba(6,10,16,${(0.85 * a).toFixed(3)})`; ctx.strokeText(lab, tx, ty);
        ctx.fillStyle = `rgba(255,205,140,${a.toFixed(3)})`; ctx.fillText(lab, tx, ty); ctx.lineWidth = 3;
      }
    }
    ctx.restore();
  }
}
/* A quark–gluon plasma (W.qgp): a hot drop of free quarks (coloured) and gluons (pale) that swells, cools from white to
   red and freezes out into hadrons. Drawn above the hadron spray and the event captions, at least about 70 pixels
   across whatever the zoom, on its own clock (0.91: it was small, under everything, and a slow frame could skip it). */
/* (1.30, item 65: the owner, "the cloud of quarks is drawn a little weird after extreme collisions, maybe simulate the
   quarks") A plasma drop's partons, followed on the picture's own clock (the real plasma lives 10⁻²³ s, far less than a
   step: this is display only, the hadrons were made at the collision). The quarks come in colour-neutral sets that will
   be its hadrons: a quark and an antiquark of the matching anticolour (a meson), or red, green and blue (a baryon; an
   antibaryon in the anticolours), more of them the more hadrons it froze into, with gluons (a colour and an anticolour)
   among them. Hot, they fly about freely, unbound by colour, across the drop as it grows; cooling, they slow; at
   freeze-out each set draws together, joined by its colour string, the gluons gone into them, and flies off outward as
   its hadron. Its own random numbers (not the simulation's), so it never touches what happens. */
function qgpRand(seed) { let t = (seed >>> 0) || 1; return () => (t = (Math.imul(t, 1664525) + 1013904223) >>> 0) / 4294967296; }
const QGP_COL = [[255, 80, 80], [70, 220, 110], [90, 140, 255]], QGP_ACOL = [[80, 235, 235], [235, 90, 235], [240, 225, 70]]; // (red, green, blue; their anticolours cyan, magenta, yellow)
function qgpInit(g) {
  const rn = g.rn = qgpRand(Math.floor(g.x * 7919 + g.y * 104729 + (g.t0 || 0) * 1e4) ^ Math.imul(g.n | 0, 2654435761));
  const P = [], C = [], nh = clamp(Math.round(Math.sqrt(g.n || 1) * 3.2), 8, 32), anti = (g.sNN || 0) > 20000 ? 0.4 : 0.15; // (sets shown: more for more hadrons; antibaryons commoner at higher energy)
  const add = (cl, col, an, glu) => { const r0 = 0.75 * Math.sqrt(rn()), t0 = 2 * Math.PI * rn(), th = 2 * Math.PI * rn(); P.push({ x: r0 * Math.cos(t0), y: r0 * Math.sin(t0), vx: Math.cos(th), vy: Math.sin(th), col, an, glu, cl }); };
  for (let k = 0; k < nh; k++) {
    const th = 2 * Math.PI * rn(), bar = rn() < 0.18, cl = { ux: Math.cos(th), uy: Math.sin(th), n: bar ? 3 : 2, sp: 0.9 + 0.8 * rn() };
    C.push(cl);
    if (bar) { const an = rn() < anti; for (let c = 0; c < 3; c++) add(k, c, an, false); }
    else { const c = Math.floor(3 * rn()); add(k, c, false, false); add(k, c, true, false); }
  }
  for (let k = 0, ng = Math.round(nh * 0.9); k < ng; k++) { const c = Math.floor(3 * rn()); add(-1, c, false, (c + 1 + Math.floor(2 * rn())) % 3); } // (a gluon: a colour and a different anticolour)
  g.pp = P; g.cl = C; g.lastAge = g.age || 0;
}
/* Freeze-out: neighbours join (coalescence). Each quark takes the nearest antiquark of its anticolour (a meson), or the
   nearest two of the other colours (a baryon, or an antibaryon); one left with no partner fades as the gluons do. */
function qgpGroup(g) {
  g.grouped = true;
  const Q = g.pp.filter(q => q.glu === false); for (const q of Q) q.cl = -2;
  const C = [], d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2, rn = g.rn;
  const near = (q, ok) => { let best = null, bd = Infinity; for (const o of Q) if (o !== q && o.cl === -2 && ok(o)) { const d = d2(q, o); if (d < bd) { bd = d; best = o; } } return best; };
  for (const q of Q) {
    if (q.cl !== -2) continue;
    const m = near(q, o => o.an !== q.an && o.col === q.col);
    const b1 = near(q, o => o.an === q.an && o.col === (q.col + 1) % 3), b2 = b1 ? near(q, o => o !== b1 && o.an === q.an && o.col === (q.col + 2) % 3) : null;
    let set = null;
    if (m && (!b1 || !b2 || d2(q, m) <= 0.5 * (d2(q, b1) + d2(q, b2)) || rn() < 0.75)) set = [q, m];
    else if (b1 && b2) set = [q, b1, b2];
    if (!set) { q.cl = -3; continue; } // (no partner: it fades)
    const th = Math.atan2(q.y, q.x) + (rn() - 0.5) * 0.8, k = C.length;
    C.push({ ux: Math.cos(th), uy: Math.sin(th), n: set.length, sp: 0.9 + 0.8 * rn() });
    for (const o of set) o.cl = k;
  }
  g.cl = C;
}
function qgpStep(g) {
  const age = g.age || 0, dt = clamp(age - g.lastAge, 0, 0.05); g.lastAge = age;
  if (!(dt > 0)) return;
  const rn = g.rn, heat = Math.max(0, 1 - age / 1.4), sp = 0.25 + 1.1 * heat; // (unit: the drop's radius a second; slower as it cools)
  const F0 = 1.1, F1 = 1.45; // (freeze-out begins, and ends: each set then leaves as one hadron)
  if (age >= F0 && !g.grouped) qgpGroup(g);
  if (age < F1) for (const C of g.cl) { C.mx = 0; C.my = 0; C.k = 0; }
  for (const q of g.pp) if (q.cl >= 0 && age < F1) { const C = g.cl[q.cl]; C.mx += q.x; C.my += q.y; C.k++; }
  for (const C of g.cl) if (C.k) { C.mx /= C.k; C.my /= C.k; }
  for (const q of g.pp) {
    if (q.cl < 0 || age < F0) { // (free: a thermal random walk, kept inside the drop)
      const th = (rn() - 0.5) * 2.4 * dt * 8, c = Math.cos(th), s_ = Math.sin(th), vx = q.vx * c - q.vy * s_, vy = q.vx * s_ + q.vy * c; q.vx = vx; q.vy = vy;
      q.x += q.vx * sp * dt; q.y += q.vy * sp * dt;
      const rr = Math.hypot(q.x, q.y); if (rr > 0.82) { const nx = q.x / rr, ny = q.y / rr, d = q.vx * nx + q.vy * ny; if (d > 0) { q.vx -= 2 * d * nx; q.vy -= 2 * d * ny; } q.x = nx * 0.82; q.y = ny * 0.82; }
      continue;
    }
    const C = g.cl[q.cl];
    if (age < F1) { const k = Math.min(1, dt * 6), ox = 0.06 * Math.cos(q.col * 2.1 + age * 9), oy = 0.06 * Math.sin(q.col * 2.1 + age * 9); q.x += (C.mx + ox - q.x) * k; q.y += (C.my + oy - q.y) * k; }
    else { if (C.ox === undefined) { C.ox = C.mx; C.oy = C.my; } const d = (age - F1) * C.sp * 1.6; q.x = C.ox + C.ux * d + 0.05 * Math.cos(q.col * 2.1 + age * 9); q.y = C.oy + C.uy * d + 0.05 * Math.sin(q.col * 2.1 + age * 9); }
  }
}
function qgpPartons(ctx, g, x, y, r, a) {
  if (!g.pp) qgpInit(g);
  qgpStep(g);
  const age = g.age || 0, qr = clamp(r / 24, 2.4, 4.5), F0 = 1.1, F1 = 1.45;
  const S = (q) => [x + q.x * r, y - q.y * r];
  if (age >= F0) { // (the colour strings that hold each set)
    const k = clamp((age - F0) / 0.25, 0, 1);
    ctx.strokeStyle = `rgba(255,240,220,${(0.6 * a * k).toFixed(3)})`; ctx.lineWidth = 1.2;
    const by = new Map(); for (const q of g.pp) if (q.cl >= 0) { let l = by.get(q.cl); if (!l) by.set(q.cl, l = []); l.push(S(q)); }
    ctx.beginPath(); for (const l of by.values()) { ctx.moveTo(l[0][0], l[0][1]); for (let i = 1; i < l.length; i++) ctx.lineTo(l[i][0], l[i][1]); if (l.length > 2) ctx.closePath(); } ctx.stroke();
  }
  ctx.lineWidth = 1;
  for (const q of g.pp) {
    const [px, py] = S(q);
    if (q.glu !== false) { // a gluon: half its colour, half its anticolour; it melts into the sets at freeze-out
      const ga = a * (age < F0 ? 0.9 : Math.max(0, 1 - (age - F0) / 0.3)); if (ga <= 0.01) continue;
      const c1 = QGP_COL[q.col], c2 = QGP_ACOL[q.glu], rr = qr * 0.7;
      ctx.fillStyle = rgba(c1, ga); ctx.beginPath(); ctx.arc(px, py, rr, Math.PI / 2, 1.5 * Math.PI); ctx.fill();
      ctx.fillStyle = rgba(c2, ga); ctx.beginPath(); ctx.arc(px, py, rr, -Math.PI / 2, Math.PI / 2); ctx.fill();
      continue;
    }
    const qa = q.cl === -3 ? a * Math.max(0, 1 - (age - F0) / 0.3) : age < F1 ? a : a * Math.max(0, 1 - (age - F1) / 0.75);
    if (qa <= 0.01) continue;
    if (q.an) { ctx.fillStyle = `rgba(20,10,5,${(0.8 * qa).toFixed(3)})`; ctx.strokeStyle = rgba(QGP_ACOL[q.col], qa); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(px, py, qr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1; } // (an antiquark: a ring in its anticolour)
    else { ctx.fillStyle = rgba(QGP_COL[q.col], qa); ctx.strokeStyle = `rgba(20,10,5,${(0.55 * qa).toFixed(3)})`; ctx.beginPath(); ctx.arc(px, py, qr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
  }
}
/* (1.37.1, item 101d; the owner: "make it so QGP is drawn at its true size all the time so zooming doesn't affect it ...
   in ultra realistic mode, it's the true size but in normal mode it's just a fixed game size") Its radius in ångström,
   which the zoom scales like everything else (it was held to 30–160 px whatever the zoom). Ultra-realistic: the drop the
   melted nucleons make, 1.2 fm × (their number)^⅓ (7.3 fm for gold on gold's 394), swelling to twice that by freeze-out;
   at the usual zoom a speck under its caption. Otherwise a fixed size in the game, as the drop looked at 1× zoom: in the
   flat game 6 → 20 Å as it grows, in 3-D 1.5 → 5 Å. */
function qgpRadius(g) {
  const f = Math.min(1, (g.age || 0) / 1.4);
  if (W.ultra) return 1.2e-5 * Math.cbrt(g.Bp || 394) * (1 + f);
  return W.d3 ? 1.5 + 3.5 * f : 6 + 14 * f;
}
function qgpDisc(g) { return [w2sx(g.x), w2sy(g.y), qgpRadius(g) * R.s]; } // (where it is on screen, and how big)
function drawQGP() {
  if (!W.qgp || !W.qgp.length) return;
  const ctx = R.ctx;
  ctx.save();
  for (let i = W.qgp.length - 1; i >= 0; i--) {
    const g = W.qgp[i], age = g.age || 0;
    if (age > 2.2) { W.qgp.splice(i, 1); continue; }
    const [x, y, r] = qgpDisc(g), heat = Math.max(0, 1 - age / 1.4), a = age < 1.4 ? 1 : 1 - (age - 1.4) / 0.8;
    const core = `rgba(255,${Math.round(150 + 105 * heat)},${Math.round(80 + 175 * heat * heat)},${(0.88 * a).toFixed(3)})`;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, core); gr.addColorStop(0.6, `rgba(255,${Math.round(110 + 60 * heat)},40,${(0.72 * a).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,60,20,0)'); // (nearly opaque inside, so the spray and labels under it do not show through)
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
    if (r >= 6) qgpPartons(ctx, g, x, y, r, a); // (simulated quarks, antiquarks and gluons, 1.30 item 65; too small to show under 6 px)
    if (R.view.labels !== false) {
      ctx.font = '600 12px ' + (typeof cssVar === 'function' ? cssVar('--font-data') : 'monospace'); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const t = age < 1.2 ? 'quark–gluon plasma' : `→ ${g.n.toLocaleString('en-US')} hadrons`, w = ctx.measureText(t).width + 12, ty = y - r - 8;
      ctx.fillStyle = `rgba(20,10,6,${(0.75 * a).toFixed(3)})`; ctx.fillRect(x - w / 2, ty - 13, w, 18);
      ctx.fillStyle = `rgba(255,220,190,${a.toFixed(3)})`; ctx.fillText(t, x, ty); ctx.textAlign = 'left';
    }
  }
  ctx.restore();
}
/* Electrons as waves: each packet as a soft disc its size across (to its 1/e density), a faint ring for the spin up ones. */
function drawWaves() {
  const ctx = R.ctx, s = R.s, cx = R.cx, cy = R.cy, hw = R.w / 2, hh = R.h / 2;
  ctx.save();
  for (const p of WAVE.mem) {
    if (!p.wm || p.dead) continue;
    const x = (p.x - cx) * s + hw, y = (cy - p.y) * s + hh, r = Math.max(2, p.ws * s);
    if (x < -r || y < -r || x > R.w + r || y > R.h + r) continue;
    const c = hexc(p.k === ELEC ? E_COL : POS_COL), g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(c, 0.22)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    if (p.spin > 0 && r > 6) { ctx.strokeStyle = rgba(c, 0.25); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.restore();
}
/* (1.28.1, the owner: muonic atoms "look super tiny", positronium's pair "still") The exotic atoms in the usual view:
   muonic hydrogen and (μα)⁺ as a small nucleus with the muon's tight ring and the muon going round it, a hypernucleus
   as a nucleus ringed in white, positronium as its electron and positron going round their middle on a dashed ring
   the size of its orbit (1.06 Å across, twice hydrogen's). Sizes grow with the zoom from a few pixels; the clock is the
   watching one (W.rt), so they go round while running at any speed and stand still paused. s: pixels an ångström.
   Returns how far above the centre to put the name, or 0 for a particle drawn as a point. */
function exoAtomPic(ctx, o, x, y, c, hx, s) {
  const d = XP[o.sp];
  if (d.ps) {
    const R0 = Math.max(W.d3 ? 2.5 : 5, 0.53 * s), th = W.at * 4 + o.id, er = W.d3 ? clamp(0.042 * s, 1.4, 3.6) : Math.max(2.4, 1.2 * electronR()), cx = R0 * Math.cos(th), cy = R0 * Math.sin(th); // (3-D: smaller floors at its own depth's scale: far away it was drawn 7 px round to an atom's 2.4, 1.33)
    ctx.strokeStyle = rgba(c, 0.45); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, R0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    drawSprite(ballSprite(E_COL, er), x + cx, y + cy); drawSprite(ballSprite(POS_COL, er), x - cx, y - cy);
    return R0 + 3;
  }
  if (d.pn) { // (protonium, 1.28.3: the p̄ and the p on opposite sides, the orbit shrinking level by level from n₀ to n₁ as its time, PN_T, runs; at least a few pixels so it is seen)
    const f = o.pnT0 !== undefined ? clamp((W.t - o.pnT0) / PN_T, 0, 1) : 0, n0 = o.pnN0 || 30, n1 = o.pnN1 || 2, n = Math.max(n1, Math.round(n0 - (n0 - n1) * f));
    const R0 = Math.max(3, n * n * 5.77e-4 * s), th = W.at * (3 + 9 * f) + o.id, cx = R0 * Math.cos(th), cy = R0 * Math.sin(th), br = Math.max(2.2, Math.min(4, 0.06 * s));
    ctx.strokeStyle = rgba(c, 0.4); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, R0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    drawSprite(ballSprite('#ff6a5a', br), x + cx, y + cy); drawSprite(ballSprite('#b678ff', br), x - cx, y - cy);
    return R0 + 3;
  }
  if (!(d.atom || d.stuck || d.hyp)) return 0;
  const rb = clamp(0.18 * s, 3.2, 9);
  ctx.globalCompositeOperation = 'lighter'; if (!R.lite) drawSprite(glowSprite(c, Math.max(9, rb * 3)), x, y, 0.5); ctx.globalCompositeOperation = 'source-over';
  if (d.hyp) drawSprite(ballSprite(hx, rb), x, y);
  else { const Z = d.stuck ? 2 : 1, N = d.stuck ? 2 : d.N | 0; drawSprite(nucleusSprite(Z, N, rb / rnUnit(Z + N), !!d.anti), x, y); } // (its nucleus as itself, a red proton, a deuteron's or triton's nucleons; it was a ball in the atom's own green, 1.39.6)
  if (d.hyp) { ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, rb + 1.5, 0, Math.PI * 2); ctx.stroke(); return rb + 4; }
  const R0 = rb + Math.max(2.5, 0.1 * s), th = W.at * 6 + o.id, mc = XP['mu-'].col;
  ctx.strokeStyle = rgba(mc, 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R0, 0, Math.PI * 2); ctx.stroke();
  drawSprite(ballSprite(_xpHex['mu-'] || (_xpHex['mu-'] = '#' + mc.map(v => v.toString(16).padStart(2, '0')).join('')), Math.max(1.4, rb * 0.35)), x + R0 * Math.cos(th), y + R0 * Math.sin(th));
  return R0 + 3;
}
function drawExos() {
  if (!W.exo.length) return;
  const ctx = R.ctx;
  ctx.save();
  ctx.font = '600 10px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  const mg = 30 + (R.view.bohr === 'nuc' ? 0.6 * R.s : 0); // (its orbits reach 0.53 Å out: positronium's ring was cut off, or vanished, near an edge when zoomed in, bug B17, 1.30)
  for (const o of W.exo) { // (a leptoquark is coloured: a faint dashed line to what it is colour-joined to, its antiparticle or, made alone, the rest of the proton; 1.39.4)
    const t = o.dead ? null : o.sp === 'LQ' ? o.pair : o.sp === 'LQs' ? o.rem : null; if (!t || t.dead) continue;
    ctx.strokeStyle = rgba(XP[o.sp].col, 0.55); ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(w2sx(o.x), w2sy(o.y)); ctx.lineTo(w2sx(t.x), w2sy(t.y)); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const o of W.exo) {
    if (o.dead) continue;
    const x = w2sx(o.x), y = w2sy(o.y);
    if (x < -mg || y < -mg || x > R.w + mg || y > R.h + mg) continue;
    const c = XP[o.sp].col, hx = _xpHex[o.sp] || (_xpHex[o.sp] = '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''));
    if (R.view.bohr === 'nuc') { const top = exoInside(ctx, o, x, y, c, hx); if (o.spin && RP.mu) spinArrow(ctx, x, y, o.spin); if (top) { ctx.fillStyle = rgba(c, 0.95); ctx.fillText(o.lab, x, y - top - 3); continue; } }
    else if (plainHadron(o.sp)) { const t = baryonBall(ctx, o, x, y, R.s); if (t > 0) { ctx.fillStyle = rgba(hadronCol(o.sp), 0.95); ctx.fillText(o.lab, x, y - t - 2); } continue; } // (1.39.6)
    else { const top = exoAtomPic(ctx, o, x, y, c, hx, R.s) || exoInsideMin(ctx, o, x, y, c, hx); if (top) { ctx.fillStyle = rgba(c, 0.95); ctx.fillText(o.lab, x, y - top - 2); continue; } } // (1.39.4: what has parts in the particle view shows them here too, at a size that reads: no longer a glowing dot)
    ctx.globalCompositeOperation = 'lighter';
    drawSprite(glowSprite(c, 10), x, y, o.q ? 0.95 : 0.55);
    ctx.globalCompositeOperation = 'source-over';
    if (o.q) drawSprite(ballSprite(hx, isHeavyLep(o.sp) ? lepR(R.s) * LEP_HEAVY : 2.3), x, y); // (a muon or tau as an electron is, a little bigger, 1.39.6)
    else { ctx.strokeStyle = rgba(c, 0.95); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = rgba(c, 0.95);
    ctx.fillText(o.lab, x, y - 5);
  }
  ctx.restore();
}
/* Particle view of an unstable particle, at the same scale as nucleons: a hadron as its valence quarks in a bag the size
   of a nucleon (colour charges red, green, blue; antiquarks in anticolours; a strange quark ringed in white), a
   hypernucleus as its nucleons with the Λ at the centre, ringed, and a muonic atom as its nucleus with the muon's tight
   orbit round it. Leptons have no parts: they stay points. Returns how far above the centre to put the label, or 0. */
/* (1.39.4; the owner: "nothing in 3d should be flat!") In the 3-D view the particle pictures are drawn in depth: R.pic3
   holds the camera's axes (right, up, forward) while drawExos3 draws them. pic3(dx, dy, dz) turns an offset in the
   picture's own space into an offset on the screen and its depth; in the flat view it is the offset itself. A bag is
   a shaded ball, its quarks go round on a tilted ring (or fill a ball, for a strangelet), nearer ones drawn last and
   brighter; orbits are tilted rings; a monopole's field lines leave in every direction. */
const _p3o = [0, 0, 0];
function pic3(dx, dy, dz) {
  const P = R.pic3; if (!P) { _p3o[0] = dx; _p3o[1] = dy; _p3o[2] = 0; return _p3o; }
  _p3o[0] = dx * P.rx + dy * P.ry + dz * P.rz; _p3o[1] = -(dx * P.ux + dy * P.uy + dz * P.uz); _p3o[2] = dx * P.fx + dy * P.fy + dz * P.fz; return _p3o;
}
/* A point at angle th on a ring of radius r tilted by tilt about the picture's x axis (flat: the ring itself). */
function pring3(r, th, tilt) { return pic3(r * Math.cos(th), r * Math.sin(th) * Math.cos(tilt), r * Math.sin(th) * Math.sin(tilt)); }
function strokeRing3(ctx, x, y, r, tilt) { ctx.beginPath(); for (let i = 0; i <= 48; i++) { const q = pring3(r, i / 48 * Math.PI * 2, tilt); if (i) ctx.lineTo(x + q[0], y + q[1]); else ctx.moveTo(x + q[0], y + q[1]); } ctx.stroke(); }
/* A bag: flat, a tinted disc with its rim; in 3-D, a ball lit from the upper left. */
function bagDisc(ctx, x, y, rb, c, fa) {
  if (R.pic3) { const g = ctx.createRadialGradient(x - rb * 0.35, y - rb * 0.4, rb * 0.1, x, y, rb); g.addColorStop(0, rgba(c.map(v => Math.min(255, v + 70)), fa + 0.22)); g.addColorStop(0.7, rgba(c, fa + 0.06)); g.addColorStop(1, rgba(c.map(v => v * 0.45), fa + 0.18)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rb, 0, Math.PI * 2); ctx.fill(); return; }
  ctx.fillStyle = rgba(c, fa); ctx.strokeStyle = rgba(c, 0.8); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, rb, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
function exoInside(ctx, o, x, y, c, hx) {
  const d = XP[o.sp], b = W.ultra ? 0.88 * FM * R.s : nucleonR(); // (ultra-realistic: a nucleon at its true size)
  if (W.ultra && b < 2) return 0;
  if (d.hyp || d.atom || d.stuck) {
    const Z = d.hyp ? d.Z : d.stuck ? 2 : 1, N = d.hyp ? d.N : d.stuck ? 2 : d.N | 0;
    const nsp = nucleusSprite(Z, N, b, !!d.anti); // (antimatter's μ⁺p̄: its antinucleus, 1.39.6)
    ctx.globalCompositeOperation = 'lighter';
    if (!R.lite) drawSprite(glowSprite(c, Math.max(7, nsp.rn * 3)), x, y, 0.4);
    ctx.globalCompositeOperation = 'source-over';
    drawSprite(nsp, x, y);
    if (d.hyp) { // the Λ: in the lowest orbit, so at the middle, ringed so it stands out
      { const lk = d.anti ? 'Lamb' : 'Lam'; drawSprite(ballSprite(_xpHex[lk] || (_xpHex[lk] = '#' + XP[lk].col.map(v => v.toString(16).padStart(2, '0')).join('')), b), x, y); } // (an antihypernucleus's Λ̄, 1.39.6)
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, b * 0.25); ctx.beginPath(); ctx.arc(x, y, b * 1.05, 0, Math.PI * 2); ctx.stroke();
      return nsp.rn + 2;
    }
    const R0 = nsp.rn + Math.max(3, b * 1.5), th = W.at * 6 + o.id, tl = 1.0 + 0.3 * Math.sin(o.id); // the muon, a few hundred times closer in than an electron (on the watching clock, W.rt, so it goes round in slow motion too, 1.28.1)
    ctx.strokeStyle = rgba(c, 0.45); ctx.lineWidth = 1; strokeRing3(ctx, x, y, R0, tl);
    { const q = pring3(R0, th, tl); drawSprite(ballSprite(hx, Math.max(1.2, electronR() * 0.9)), x + q[0], y + q[1]); }
    return R0 + 2;
  }
  if (d.ps) { // positronium (1.27): an electron and a positron going round their middle, its orbit twice hydrogen's
    const R0 = Math.max(W.d3 ? 2.5 : 6, 0.53 * R.s), th = W.at * 4 + o.id, er = electronR(), tl = 1.0 + 0.3 * Math.sin(o.id), q0 = pring3(R0, th, tl), cx = q0[0], cy = q0[1]; // (W.rt: round while running at any speed, 1.28.1: on the pictures' clock they sat still in slow motion)
    ctx.strokeStyle = rgba(c, 0.4); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); strokeRing3(ctx, x, y, R0, tl); ctx.setLineDash([]);
    drawSprite(ballSprite(E_COL, er), x + cx, y + cy); drawSprite(ballSprite(POS_COL, er), x - cx, y - cy);
    return R0 + 2;
  }
  if (d.muonium) { // muonium: a μ⁺ for a nucleus, its electron on hydrogen's orbit (the reduced mass is 0.5% off hydrogen's)
    const rm = Math.max(1.6, electronR() * 1.3), R0 = Math.max(9, 0.53 * R.s), th = W.at * 2 + o.id;
    ctx.globalCompositeOperation = 'lighter';
    if (!R.lite) drawSprite(glowSprite(c, Math.max(7, rm * 4)), x, y, 0.4);
    ctx.globalCompositeOperation = 'source-over';
    drawSprite(ballSprite(hx, rm), x, y);
    const tl = 1.0 + 0.3 * Math.sin(o.id); ctx.strokeStyle = rgba([90, 170, 255], 0.4); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); strokeRing3(ctx, x, y, R0, tl); ctx.setLineDash([]);
    { const q = pring3(R0, th, tl); drawSprite(ballSprite(E_COL, electronR()), x + q[0], y + q[1]); }
    return R0 + 2;
  }
  if (d.hypN) { // (1.39.1 item 104) ⁶ΛΛHe, anti-⁴ΛH: its nucleons (antinucleons), its Λ (Λ̄) ringed at the middle
    const h = d.hypN, nsp = nucleusSprite(h.Z, h.N, b, !!h.anti);
    ctx.globalCompositeOperation = 'lighter';
    if (!R.lite) drawSprite(glowSprite(c, Math.max(7, nsp.rn * 3)), x, y, 0.4);
    ctx.globalCompositeOperation = 'source-over';
    drawSprite(nsp, x, y);
    const lk = h.anti ? 'Lamb' : 'Lam', lc = _xpHex[lk] || (_xpHex[lk] = '#' + XP[lk].col.map(v => v.toString(16).padStart(2, '0')).join(''));
    for (let k = 0; k < h.nL; k++) {
      const q = pic3(h.nL > 1 ? (k ? 0.55 : -0.55) * b : 0, 0, h.nL > 1 ? (k ? 0.3 : -0.3) * b : 0), lx = x + q[0], ly = y + q[1];
      drawSprite(ballSprite(lc, b), lx, ly);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, b * 0.25); ctx.beginPath(); ctx.arc(lx, ly, b * 1.05, 0, Math.PI * 2); ctx.stroke();
    }
    return nsp.rn + 2;
  }
  if (o.sp === 'slet') return sletInside(ctx, o, x, y, c, b);
  if (o.sp === 'BH') { // (a microscopic black hole, glowing with its Hawking radiation, 1.39.1)
    /* (1.39.6; the owner: "isn't the event horizon glow on black hole from gas that's around it?") The dark disc in a
       bright ring was the look of a large black hole lit by the hot gas of its accretion flow, its light bent round the
       shadow. A microscopic one has no gas (it lives about 10⁻²⁷ s); its light is its Hawking radiation, at hundreds of
       GeV, and it comes from the area that would be its shadow (its capture cross-section, the greybody factors): seen,
       a glowing disc of about 2.6 horizon radii, white-hot, its edge softer as the escape falls off there. */
    const rb = Math.max(2.5, b * 0.9) * 1.25;
    ctx.globalCompositeOperation = 'lighter'; if (!R.lite) drawSprite(glowSprite([170, 195, 255], Math.max(10, rb * 4)), x, y, 0.65);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rb); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(225,235,255,0.95)'); g.addColorStop(0.85, 'rgba(160,185,255,0.75)'); g.addColorStop(1, 'rgba(120,150,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rb, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    return rb + 2;
  }
  if (o.sp === 'G2370') { // (a glueball: gluons only, as loops of colour field, 1.39.1)
    const rb = b * 1.15; ctx.globalCompositeOperation = 'lighter'; if (!R.lite) drawSprite(glowSprite(c, Math.max(7, rb * 3)), x, y, 0.35); ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = Math.max(1, b * 0.18);
    for (let k = 0; k < 2; k++) { ctx.strokeStyle = Q_COL[k]; ctx.beginPath(); const tl = k ? 1.1 : -0.5; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = rb * (0.55 + 0.12 * Math.sin(a * 8 + W.at * 4 + k * 2)), q = pring3(r, a + W.at * (k ? 0.7 : -0.5), R.pic3 ? tl : 0); if (i) ctx.lineTo(x + q[0], y + q[1]); else ctx.moveTo(x + q[0], y + q[1]); } ctx.stroke(); } // (two loops of colour field; in 3-D in two tilted planes, 1.39.4)
    return rb + 2;
  }
  if (o.sp === 'Rg' || o.sp === 'Rgb') { // (an R-hadron: a heavy gluino at the middle, a quark and an antiquark round it, 1.39.1)
    const anti = o.sp === 'Rgb', gr = b * 0.7, R0 = b * 1.3, th = W.at * 1.3 + o.id;
    ctx.globalCompositeOperation = 'lighter'; if (!R.lite) drawSprite(glowSprite(c, Math.max(7, R0 * 2.5)), x, y, 0.35); ctx.globalCompositeOperation = 'source-over';
    drawSprite(ballSprite('#f0a040', gr), x, y);
    const q = pring3(R0, th, 0.9), qx = q[0], qy = q[1], qz = q[2], s1 = () => drawSprite(ballSprite((anti ? Q_ACOL : Q_COL)[0], b * 0.42), x + qx, y + qy), s2 = () => drawSprite(ballSprite((anti ? Q_COL : Q_ACOL)[1], b * 0.42), x - qx, y - qy);
    if (qz > 0) { s1(); s2(); } else { s2(); s1(); } // (the nearer last)
    return R0 + 2;
  }
  if (d.hypo && !(typeof Q_CONTENT !== 'undefined' && Q_CONTENT[o.sp])) { // (WIMP, axion, dark photon, monopole: points, as leptons; a monopole with its field lines, all out (a north pole))
    const rl = Math.max(1.6, electronR() * 1.3);
    ctx.globalCompositeOperation = 'lighter';
    if (!R.lite) drawSprite(glowSprite(c, Math.max(6, rl * 4)), x, y, 0.45);
    ctx.globalCompositeOperation = 'source-over';
    if (o.sp === 'mono') { const L = Math.max(8, rl * 6); ctx.strokeStyle = rgba(c, 0.55); ctx.lineWidth = 1; ctx.beginPath();
      if (R.pic3) for (let k = 0; k < 14; k++) { const zz = 1 - 2 * (k + 0.5) / 14, rr = Math.sqrt(1 - zz * zz), a = k * 2.39996 + 0.2, q = pic3(rr * Math.cos(a), rr * Math.sin(a), zz), u0 = q[0], u1 = q[1]; ctx.moveTo(x + rl * 1.5 * u0, y + rl * 1.5 * u1); ctx.lineTo(x + L * u0, y + L * u1); } // (in 3-D: lines out in every direction, foreshortened)
      else for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.2; ctx.moveTo(x + rl * 1.5 * Math.cos(a), y + rl * 1.5 * Math.sin(a)); ctx.lineTo(x + L * Math.cos(a), y + L * Math.sin(a)); }
      ctx.stroke(); }
    drawSprite(ballSprite(hx, rl), x, y);
    return o.sp === 'mono' ? Math.max(8, rl * 6) + 2 : rl + 2;
  }
  if (/^(mu|tau)[+-]$/.test(o.sp)) { // a muon or tau: a lepton, with nothing inside (point-like, as an electron)
    const rl = Math.max(1.6, electronR() * 1.3);
    ctx.globalCompositeOperation = 'lighter';
    if (!R.lite) drawSprite(glowSprite(c, Math.max(6, rl * 4)), x, y, 0.45);
    ctx.globalCompositeOperation = 'source-over';
    drawSprite(ballSprite(hx, rl), x, y);
    return rl + 2;
  }
  const qc = typeof Q_CONTENT !== 'undefined' && Q_CONTENT[o.sp];
  if (!qc) return 0;
  if (qc.length === 4) { // (a tetraquark, 1.39.1: two mesons side by side, the "molecule" reading, as the X(3872) and Tcc⁺ sit at their thresholds)
    const q = pic3(b * 0.75, 0, b * 0.4), sx = q[0], sy = q[1], d1 = () => exoBag(ctx, o, x - sx, y - sy, c, b * 0.85, qc[0] + qc[3], 0), d2 = () => exoBag(ctx, o, x + sx, y + sy, c, b * 0.85, qc[1] + qc[2], 2);
    let t1, t2; if (q[2] > 0) { t1 = d1(); t2 = d2(); } else { t2 = d2(); t1 = d1(); }
    return Math.max(t1, t2) + 2;
  }
  if (o.sp === 'Sx' || o.sp === 'Sxb') return exoBag(ctx, o, x, y, c, b * 0.6, qc, 0); // (the sexaquark: compact, smaller than a proton, 1.39.1)
  if (qc.length === 5) { // (a pentaquark, 1.28.3: its baryon and its meson side by side, the "molecule" reading)
    const q = pic3(b * 0.95, 0, b * 0.45), sx = q[0], sy = q[1], d1 = () => exoBag(ctx, o, x - sx, y - sy, c, b, qc.slice(0, 3), 0), d2 = () => exoBag(ctx, o, x + sx * 1.1, y + sy * 1.1, c, b * 0.8, qc.slice(3), 3);
    let t1, t2; if (q[2] > 0) { t1 = d1(); t2 = d2(); } else { t2 = d2(); t1 = d1(); }
    return Math.max(t1, t2) + 2;
  }
  return exoBag(ctx, o, x, y, c, b, qc, 0);
}
/* A strangelet (1.39.1 item 104): its 3A quarks in one bag the size of a nucleus of A (u, d, s about equal; a strange
   quark ringed), spread as a sunflower's seeds, turning slowly. */
function sletInside(ctx, o, x, y, c, b) {
  const A = o.A || XP.slet.B, n = 3 * A, rb = b * 1.15 * Math.cbrt(A), qr = Math.max(0.7, rb * 0.95 / Math.sqrt(n) * 0.8);
  ctx.globalCompositeOperation = 'lighter';
  if (!R.lite) drawSprite(glowSprite(c, Math.max(7, rb * 2.2)), x, y, 0.35);
  ctx.globalCompositeOperation = 'source-over';
  bagDisc(ctx, x, y, rb, c, 0.14);
  if (rb < 3) return rb + 2;
  const qs = sletQuarks(A, o.q), rot = W.at * 0.3 + o.id;
  const ord = [];
  for (let k = 0; k < n; k++) { // (flat: a sunflower's seeds; 3-D: through a ball, turning, the nearer drawn last, 1.39.4)
    let qx, qy, z = 0;
    if (R.pic3) { const zz = 1 - 2 * (k + 0.5) / n, rr = Math.sqrt(1 - zz * zz), rad = rb * 0.85 * Math.cbrt((k * 0.618034) % 1 * 0.9 + 0.1), a = k * 2.39996, ca = Math.cos(rot), sa = Math.sin(rot), lx = rr * Math.cos(a), lz = zz, q = pic3(rad * (lx * ca - lz * sa), rad * rr * Math.sin(a), rad * (lx * sa + lz * ca)); qx = x + q[0]; qy = y + q[1]; z = q[2]; }
    else { const r = rb * 0.92 * Math.sqrt((k + 0.5) / n), a = k * 2.39996 + rot; qx = x + r * Math.cos(a); qy = y + r * Math.sin(a); }
    ord.push([k, qx, qy, z]);
  }
  if (R.pic3) ord.sort((a, b2) => b2[3] - a[3]);
  for (const [k, qx, qy] of ord) {
    drawSprite(ballSprite(Q_COL[k % 3], qr), qx, qy);
    if (qs[k] === 's' && qr > 1.5) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(0.6, qr * 0.22); ctx.beginPath(); ctx.arc(qx, qy, qr * 1.05, 0, Math.PI * 2); ctx.stroke(); }
  }
  return rb + 2;
}
/* One bag of quarks (a hadron, or one part of a pentaquark): its colour charges as the hadron's, a strange quark ringed. */
function exoBag(ctx, o, x, y, c, b, qc, k0) {
  const qs = [...qc], rb = b * (qs.length > 3 ? 1.35 : 1.15), qr = Math.max(0.9, b * (qs.length === 3 ? 0.42 : qs.length > 3 ? 0.36 : 0.48));
  ctx.globalCompositeOperation = 'lighter';
  if (!R.lite) drawSprite(glowSprite(c, Math.max(7, rb * 3)), x, y, 0.35);
  ctx.globalCompositeOperation = 'source-over';
  if (!R.pic3) bagDisc(ctx, x, y, rb, c, 0.16);
  const big = qr > 5;
  if (big) { ctx.font = `600 ${Math.round(qr * 1.2)}px "Azeret Mono", ui-monospace, monospace`; ctx.textBaseline = 'middle'; }
  let ci = 0; const tl = R.pic3 ? 1.0 + 0.4 * Math.sin(o.id + k0) : 0;
  const qq = qs.map((q, k) => { // (in 3-D: on a tilted ring, the nearer drawn last, 1.39.4)
    const anti = q === q.toUpperCase(), th = W.at * 1.3 + o.id + k0 + k * 2 * Math.PI / qs.length, rr = rb * (qs.length > 3 ? 0.58 : 0.5), p = pring3(rr, th, tl);
    return { q, anti, f: q.toLowerCase(), qx: x + p[0], qy: y + p[1], z: p[2], col: qs.length === 2 ? (anti ? Q_ACOL : Q_COL)[(o.id + Math.floor(W.at * 2)) % 3] : (anti ? Q_ACOL : Q_COL)[ci++ % 3] };
  });
  if (R.pic3) qq.sort((a, b2) => b2.z - a.z);
  let bagDone = !R.pic3;
  qq.forEach(({ anti, f, qx, qy, col, z }) => {
    if (!bagDone && z <= 0) { bagDisc(ctx, x, y, rb, c, 0.16); bagDone = true; } // (3-D: the quarks behind the middle seen through the bag, those in front over it)
    drawSprite(ballSprite(col, qr), qx, qy);
    if (f === 's') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, qr * 0.22); ctx.beginPath(); ctx.arc(qx, qy, qr * 1.05, 0, Math.PI * 2); ctx.stroke(); }
    if (big) { ctx.fillStyle = '#10161f'; ctx.fillText(anti ? Q_BAR[f] : Q_SYM[f], qx, qy + 0.5); }
  });
  if (!bagDone) bagDisc(ctx, x, y, rb, c, 0.16);
  if (big) ctx.textBaseline = 'bottom';
  return rb + 2;
}
/* A free electron or positron: a glowing point (classical: it has a position and a path). */
function drawLepton(ctx, p, x, y, bohrMode) {
  const col = p.k === ELEC ? E_COL : POS_COL;
  const r = bohrMode === 'nuc' ? electronR() : lepR(R.s); // (1.39.6: half what it was, and no bigger than LEP_MAX)
  if (!R.lite) {
    ctx.globalCompositeOperation = 'lighter';
    drawSprite(glowSprite(hexc(col), clamp(r * 4.5, 7, 28)), x, y, p.rad ? 1 : 0.55);
    ctx.globalCompositeOperation = 'source-over';
  }
  drawSprite(ballSprite(col, R.lite ? r * 1.2 : r), x, y);
}
/* an atom's symbol; with quantum nuclei on, kept until the bead rings are drawn, so they never cover it (1.13) */
function labelAtom(ctx, text, x, y, r, col) { if (R.lblLater) R.lblLater.push([text, x, y, r, col]); else label(ctx, text, x, y, r, col); }
function label(ctx, text, x, y, r, col) {
  ctx.fillStyle = col;
  ctx.font = `600 ${Math.round(clamp(r * 0.95, 8, 30))}px "Hanken Grotesk", system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
}
function smallTag(ctx, text, x, y) {
  ctx.font = '500 10px "Azeret Mono", ui-monospace, monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = CHAMBER.dim;
  ctx.fillText(text, x, y);
}
function chargeBadge(ctx, q, x, y, r) {
  const t = (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−');
  const fs = Math.round(clamp(r * 0.55, 8, 15));
  ctx.font = `700 ${fs}px "Azeret Mono", ui-monospace, monospace`;
  const w = ctx.measureText(t).width + 6;
  ctx.fillStyle = R.cvd ? (q > 0 ? 'rgba(230,159,0,0.95)' : 'rgba(0,114,178,0.95)') : q > 0 ? 'rgba(255,90,78,0.92)' : 'rgba(77,141,255,0.92)';
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - fs / 2 - 2, w, fs + 4, (fs + 4) / 2) : ctx.rect(x - w / 2, y - fs / 2 - 2, w, fs + 4); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(t, x, y + 0.5);
}
function drawBohr(ctx, p, x, y, r, rt, col, rnTrue) { // rnTrue: the ultra-realistic mode's nucleus, at its true size in pixels (drawn by the caller)
  const sh = shellCounts(p.Z, p.ne);
  const nS = sh.length;
  // electron cloud
  const [cr, cg, cb] = hexc(col);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.25);
  g.addColorStop(0, `rgba(${cr},${cg},${cb},0.30)`); g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, Math.PI * 2); ctx.fill();
  const rn = rnTrue !== undefined ? 0 : clamp(r * 0.2, 3, 22);
  for (let i = 0; i < nS; i++) {
    const R0 = rn + 4 + (r * 1.12 - rn - 4) * (i + 1) / nS;
    ctx.strokeStyle = 'rgba(160,200,240,0.28)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, R0, 0, Math.PI * 2); ctx.stroke();
    const ne = sh[i];
    const w = (0.8 / (i + 1)) * (p.id % 2 ? 1 : -1);
    const er = clamp(r * 0.045, 1.6, 4);
    for (let k = 0; k < ne; k++) {
      const th = W.at * w + k * 2 * Math.PI / ne + i * 0.7;
      drawSprite(ballSprite(p.anti ? POS_COL : E_COL, er), x + R0 * Math.cos(th), y + R0 * Math.sin(th));
    }
  }
  if (rnTrue === undefined) { if (p.mu) muNucleus(ctx, x, y, rn * 0.5); else nucleusBeads(ctx, x, y, rn, p.Z, p.N, 1, p.anti); } // (muonium: its μ⁺)
  if (p.muB && rnTrue === undefined) muOrbit(ctx, p, x, y, rn); // (a muon in the atom: its orbit just outside the nucleus, as the particle view's, 1.39.6; the owner: "in shells view muons don't show")
  if (R.view.labels) {
    ctx.font = '600 12px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = CHAMBER.text; ctx.textAlign = 'center';
    ctx.fillText((p.mu ? 'Mu' : nucSymA(p.Z, p.N, p.anti)) + (p.q ? sup((Math.abs(p.q) > 1 ? Math.abs(p.q) : '') + (p.q > 0 ? '+' : '-')) : ''), x, y + r * 1.25 + 12);
  }
}

/* Orbitals view: each atom's electron density computed from its orbitals (orbitals.js), drawn as light, so where
   clouds overlap (a bond, a metal) they glow brighter. Pictures are made per species and size, a few per frame. */
const _orbSpr = new Map();
let _orbPx = 0;
function orbSprite(Z, ne, D, force) { // D: diameter in device pixels
  const N = clamp(1 << Math.ceil(Math.log2(Math.max(16, D))), 16, 512), key = Z * 512 + ne;
  let c = _orbSpr.get(key + ':' + N);
  if (c) return c;
  if (!force && !(R.orbBudget > 0)) { // made enough this frame: any size already made will do for now
    for (let n = 512; n >= 16; n >>= 1) { const o = _orbSpr.get(key + ':' + n); if (o) return o; }
    return null;
  }
  R.orbBudget -= N * N;
  c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  if (img && img.data) { img.data.set(orbitalPixels(orbitalSet(Z, ne), N)); g.putImageData(img, 0, 0); }
  if (_orbPx > 8e6) for (const [k, v] of _orbSpr) { _orbPx -= v.width * v.height; _orbSpr.delete(k); if (_orbPx < 4e6) break; }
  _orbPx += N * N;
  _orbSpr.set(key + ':' + N, c);
  return c;
}
/* Draws atom p's cloud at (x, y) with its nucleus; returns the radius of the visible cloud in pixels. */
function drawOrbitalAtom(ctx, p, x, y, noNuc) { // noNuc: the ultra-realistic mode draws the nucleus itself, at its true size
  const O = orbitalSet(p.Z, p.ne), D = 2 * O.rmax * R.s, rv = Math.max(4, O.rvis * R.s);
  const sp = orbSprite(p.Z, p.ne, D * R.dpr);
  ctx.globalCompositeOperation = 'screen'; // overlapping clouds brighten without burning out
  if (sp) ctx.drawImage(sp, x - D / 2, y - D / 2, D, D);
  else drawSprite(glowSprite([88, 196, 255], rv), x, y, 0.5);
  ctx.globalCompositeOperation = 'source-over';
  if (!noNuc) drawSprite(ballSprite(p.anti ? PBAR_COL : P_COL, clamp(0.05 * R.s, 1.2, 4)), x, y);
  return rv;
}

/* Particle view: every nucleon of a nucleus, its Z protons and N neutrons, packed in a sunflower spiral and drawn at
   one common size, so a nucleus's area grows with its mass number (uranium-238 really is bigger than carbon-12).
   Each nuclide is drawn once per size and cached as a sprite. */
const _rnU = [];
function rnUnit(A) { // outer radius of the packed cluster, for a nucleon radius of 1
  if (_rnU[A] === undefined) _rnU[A] = A <= 1 ? 1.12 : Math.sqrt((A - 0.5) / 0.82) + 1.12;
  return _rnU[A];
}
function nucleonR() { return clamp(0.045 * R.s, R._nmin || 0.75, Math.max(8, R._nmin || 0)); } // one size for every nucleon, bound or free (R._nmin: exoInsideMin's floor)
/* (1.39.4; the owner: "make hypothetic particles use their 'particle view' look by default" … "and do the same for any particle
   that just looks like a glowing dot") Outside the particle view an unstable particle with parts (a hadron's quarks, a
   strangelet, a monopole's field, a black hole …) is drawn as there, its nucleon-sized bag at least EXO_NMIN px, so it
   reads at any zoom; leptons and other points stay dots. Not in the ultra-realistic mode (true sizes). */
const EXO_NMIN = 4.5, _exoPic = { by: new Map(), dpr: 0 };
/* Zoomed out (the bag at its floor) the picture is the same for every particle of a kind: drawn once into a sprite
   (keyed by species, mass and size) and stamped, as the atoms' balls are: 600 hadrons cost 11 ms a frame drawn each
   time against 2.5 ms as dots. Zoomed in it is drawn live, as in the particle view. */
function exoInsideMin(ctx, o, x, y, c, hx) {
  if (W.ultra) return 0;
  if (0.045 * R.s >= EXO_NMIN) return exoInside(ctx, o, x, y, c, hx);
  if (_exoPic.dpr !== R.dpr || _exoPic.by.size > 400) { _exoPic.by.clear(); _exoPic.dpr = R.dpr; }
  const P = R.pic3, key = `${o.sp}|${Math.round(Math.log(o.m || 1) * 40)}|${o.A || ''}|${o.q}` + (P ? `|${[P.rx, P.ry, P.rz, P.ux, P.uy, P.uz].map(v => Math.round(v * 12)).join(',')}` : ''); // (in 3-D also by the camera's turn, to about 5°)
  let e = _exoPic.by.get(key);
  if (!e) {
    const S = 96, cv = document.createElement('canvas'); cv.width = cv.height = Math.round(S * R.dpr);
    const c2 = cv.getContext('2d'); c2.scale(R.dpr, R.dpr); c2.font = ctx.font; c2.textAlign = 'center'; c2.textBaseline = 'bottom';
    const ctx0 = R.ctx; R.ctx = c2; R._nmin = EXO_NMIN; let top;
    try { top = exoInside(c2, o, S / 2, S / 2, c, hx); } finally { R.ctx = ctx0; R._nmin = 0; }
    e = { c: cv, size: S, top }; _exoPic.by.set(key, e);
  }
  if (!e.top) return 0;
  ctx.drawImage(e.c, x - e.size / 2, y - e.size / 2, e.size, e.size);
  return e.top;
}
function electronR() { return clamp(0.035 * R.s, 1.0, 3.0); }
/* (1.39.6; the owner: "free protons, neutrons, and electrons should be drawn smaller in normal mode") Outside the
   particle view a free electron or positron was 0.12 Å across the radius, a neutron 0.2 Å, a lone proton its 0.21 Å:
   half a hydrogen atom, so a spray of them crowded into one another. Now half that. And a baryon other than the
   nucleon (Λ, Σ, Ξ, Ω, Δ, charm and bottom baryons, pentaquarks, their antiparticles) is drawn as a nucleon is, a ball
   of that size in BARYON_COL with its symbol inside once it is big enough to read, its quarks only in the particle view. */
const FREE_E_R = 0.06, FREE_N_R = 0.1, FREE_P_K = 0.5, BARYON_COL = [175, 125, 255], LEP_MAX = 3.2, LEP_HEAVY = 1.2;
/* A free charged lepton's radius in pixels (s: pixels an ångström): a point, so it grows with the zoom only up to LEP_MAX; a muon or tau the same, LEP_HEAVY times (1.39.6; the owner: "electrons are drawn larger then muons": an electron grew to 50 px zoomed in, a muon stayed 2.3) */
function lepR(s) { return clamp(FREE_E_R * s, 1.2, LEP_MAX); }
const isHeavyLep = (sp) => /^(mu|tau)[+-]$/.test(sp);
function freeR(rd, s) { return Math.max(1.6, rd * s); }
/* (1.39.6, the owner: "Apply the same change to mesons and protons") A meson (a quark and an antiquark, or a tetraquark)
   likewise: a ball the size of a nucleon, in its own colour, its symbol inside. */
function plainMeson(sp) { const d = XP[sp], qc = typeof Q_CONTENT !== 'undefined' && Q_CONTENT[sp]; return !!d && !d.B && !!qc && (qc.length === 2 || qc.length === 4) && !d.hypo && !d.atom && !d.xat; }
/* (1.39.6, the owner: "What about hypotheticals and other multiquarks?") The hypothetical hadrons whose pictures were
   quarks or gluons (a strangelet, R-hadrons, the glueball, a proton's remnant) likewise: a ball, a strangelet's grown
   as a nucleus's with its baryon number; the monopole's field and the black hole keep their pictures (their look, not
   their parts), and the fundamental ones (WIMP, axion, sterile neutrino, Z′, leptoquark …) stay points as leptons do. */
const PLAIN_X = new Set(['slet', 'Rg', 'Rgb', 'G2370', 'qRem']);
function plainHadron(sp) { return plainBaryon(sp) || plainMeson(sp) || PLAIN_X.has(sp); }
function hadronR(o, s) { return freeR(FREE_N_R * 1.05 * (o.sp === 'slet' ? Math.cbrt(Math.max(1, o.A || XP.slet.A || 10)) : 1), s); }
function hadronCol(sp) { return XP[sp].col; } // (each in its own colour: the strange baryons' purples, Λc⁺ blue, Λb⁰ orange, the pentaquarks pink; the owner: "make the charmed/other ones that were blue blue instead of purple")
function hadronSym(o) { const d = XP[o.sp]; return d.sym || o.lab; }
function plainBaryon(sp) { const d = XP[sp]; return !!d && Math.abs(d.B || 0) >= 0.99 && Math.abs(d.B) <= 2.01 && !d.atom && !d.xat && !d.hypN && !d.remnant && sp !== 'slet' && !(d.hypo && d.dark); }
/* A baryon outside the particle view: a ball the size of a free nucleon, its symbol inside when it reads; returns 0 when
   the symbol is inside (no label above), else how far above to put it. */
function baryonBall(ctx, o, x, y, s) {
  const c = hadronCol(o.sp), r = hadronR(o, s), hx = '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  if (!R.lite) { ctx.globalCompositeOperation = 'lighter'; drawSprite(glowSprite(c, clamp(r * 3.2, 7, 30)), x, y, 0.4); ctx.globalCompositeOperation = 'source-over'; }
  drawSprite(ballSprite(hx, r), x, y);
  const t = hadronSym(o); // (the short symbol inside if it fits; else the label above, 1.39.6)
  if (r > 9) { ctx.save(); ctx.font = `600 ${Math.round(clamp(r * 0.95, 8, 30))}px "Hanken Grotesk", system-ui, sans-serif`; const fits = ctx.measureText(t).width < 1.8 * r; if (fits) label(ctx, t, x, y, r, '#1b1430'); ctx.restore(); if (fits) return -1; }
  return r;
}
/* Muonium's nucleus is a μ⁺: a lepton, a point with no nucleons (it was drawn as hydrogen's proton, 1.26 bug fix). */
function muNucleus(ctx, x, y, rmin) {
  const rl = Math.max(rmin || 1.6, electronR() * 1.3);
  ctx.globalCompositeOperation = 'lighter';
  if (!R.lite) drawSprite(glowSprite([150, 225, 255], Math.max(6, rl * 4)), x, y, 0.45);
  ctx.globalCompositeOperation = 'source-over';
  drawSprite(ballSprite('#96e1ff', rl), x, y);
  return rl;
}
function nucleusSprite(Z, N, b, anti) {
  const A = Z + N, bq = b < 2 ? Math.round(b * 10) / 10 : Math.round(b * 4) / 4;
  const key = `nuc|${Z}|${N}|${bq}|${anti ? 1 : 0}`;
  let sp = R.sprites.get(key);
  if (sp) return sp;
  if (R.sprites.size > 600) R.sprites.clear();
  const d = R.dpr, rn = bq * rnUnit(A), size = Math.ceil((2 * rn + 2) * d);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), m = size / 2, cs = bq / Math.sqrt(0.82) * d, br = bq * 1.12 * d;
  const pc = hexc(anti ? PBAR_COL : P_COL), nc = hexc(anti ? NBAR_COL : N_COL);
  // exactly Z of the places are protons, chosen by a fixed shuffle so they mix irregularly with the neutrons
  const order = [];
  for (let k = 0; k < A; k++) { const h = Math.sin((k + 1) * 12.9898 + Z * 78.233 + N * 37.719) * 43758.5453; order.push([h - Math.floor(h), k]); }
  order.sort((u, v) => u[0] - v[0]);
  const prot = new Uint8Array(A);
  for (let j = 0; j < Math.min(Z, A); j++) prot[order[j][1]] = 1;
  const pos = [];
  let pz = 0;
  for (let k = 0; k < A; k++) {
    const isP = prot[k] === 1;
    if (isP) pz++;
    const rr = A === 1 ? 0 : cs * Math.sqrt(k + 0.5), th = k * 2.39996;
    pos.push([m + rr * Math.cos(th), m + rr * Math.sin(th), isP]);
  }
  for (let k = A - 1; k >= 0; k--) { // rim first, so the middle sits on top like the near side of a ball
    const [bx, by, isP] = pos[k], col = isP ? pc : nc;
    if (br >= 1.6) {
      const grd = g.createRadialGradient(bx - br * 0.35, by - br * 0.4, br * 0.1, bx, by, br);
      grd.addColorStop(0, `rgb(${Math.min(255, col[0] + 80)},${Math.min(255, col[1] + 80)},${Math.min(255, col[2] + 80)})`);
      grd.addColorStop(0.5, `rgb(${col[0]},${col[1]},${col[2]})`);
      grd.addColorStop(1, `rgb(${Math.round(col[0] * 0.5)},${Math.round(col[1] * 0.5)},${Math.round(col[2] * 0.5)})`);
      g.fillStyle = grd;
    } else g.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
  }
  sp = { c, size: size / d, rn, Z: pz, N: A - pz };
  R.sprites.set(key, sp);
  return sp;
}
/* Particle view: an atom is only its nucleus and the electrons it keeps to itself, circling in their shells
   (the innermost shell just outside the nucleus); electrons shared in bonds are drawn on the bonds. No colours,
   rings or labels. */
function drawNucView(p, x, y, r, rt) {
  const nsp = p.mu ? null : nucleusSprite(p.Z, p.N, nucleonR(), p.anti), rn = p.mu ? Math.max(1.6, electronR() * 1.3) : nsp.rn; // (muonium: a μ⁺ for a nucleus, 1.26 bug fix)
  const own = Math.max(0, p.ne - p.used);
  if (own > 0) {
    const sh = shellCounts(p.Z, own), er = electronR();
    const nF = Math.max(sh.length, shellCounts(p.Z, Math.max(p.Z, p.ne)).length); // the neutral atom's shells
    const rIn = rn + 1.5 * er + 1, rOut = Math.max(r * 1.05, rIn + (nF - 1) * 2.2 * er);
    const sp = ballSprite(p.anti ? POS_COL : E_COL, er);
    for (let i = 0; i < sh.length; i++) {
      const ne = sh[i]; if (!ne) continue;
      const R0 = nF === 1 ? rOut : rIn + (rOut - rIn) * i / (nF - 1), w = (1.1 / (i + 1)) * (p.id % 2 ? 1 : -1);
      for (let k = 0; k < ne; k++) {
        const th = W.at * w + k * 2 * Math.PI / ne + i * 0.7 + p.id;
        drawSprite(sp, x + R0 * Math.cos(th), y + R0 * Math.sin(th));
      }
    }
  }
  if (p.mu) muNucleus(R.ctx, x, y); else drawSprite(nsp, x, y);
  if (p.muB) muOrbit(R.ctx, p, x, y, rn);
  if (p.mu && p.spin && RP.mu) spinArrow(R.ctx, x, y, p.spin); // (its muon's spin, 1.27)
}
/* (1.26) The muon of a muonic atom in the particle view: a point circling just outside the nucleus (its orbit is 207
   times closer in than a 1s electron's, inside the innermost shell), in the colour the muon has in flight. It was not
   drawn: the atom looked plain. */
/* (1.27) A muon's spin in the particle view: a small arrow from it, in the plane (screen y is down). */
function spinArrow(ctx, x, y, s) {
  const L = Math.hypot(s[0], s[1]); if (!(L > 0.05)) return;
  const len = 14 * Math.min(1, L), ux = s[0] / L, uy = -s[1] / L, ex = x + len * ux, ey = y + len * uy;
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey);
  ctx.moveTo(ex, ey); ctx.lineTo(ex - 4 * ux + 2.5 * uy, ey - 4 * uy - 2.5 * ux); ctx.moveTo(ex, ey); ctx.lineTo(ex - 4 * ux - 2.5 * uy, ey - 4 * uy + 2.5 * ux); ctx.stroke();
}
/* (1.39.6, the owner: "the electron orbit animation slows with sim speed but muon animation doesn't": the muon's, positronium's and protonium's orbits now on the pictures' clock, W.at, as the electrons'; they were on the watching clock, W.rt) */
function muOrbit(ctx, p, x, y, rn) { // (1.28.1, the owner: "add the muon in all muonic atoms to particle view": a faint ring for its orbit, a little further out, and on the watching clock, W.rt, so it goes round in slow motion too; and in 3-D)
  const er = electronR(), R0 = rn + Math.max(2.5, 1.2 * er), th = W.at * 6 + p.id, sp = p.muB.sp || 'mu-';
  const c = sp === 'mu-' ? [110, 245, 200] : sp === 'pbar' ? hexc(PBAR_COL) : XP[sp] ? XP[sp].col : [110, 245, 200]; // (a pion's, kaon's or antiproton's in its own colour, 1.39.6: all were the muon's)
  const spr = ballSprite(sp === 'mu-' || sp === 'mu+' ? '#6ef5c8' : '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), Math.max(1.5, er * (sp === 'pbar' ? 1.6 : 1.2)));
  const mus = p.muB.mus, k = mus && mus.length > 1 ? mus.length : 1;
  if (k === 1) {
    ctx.strokeStyle = rgba(c, 0.45); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R0, 0, Math.PI * 2); ctx.stroke();
    drawSprite(spr, x + R0 * Math.cos(th), y + R0 * Math.sin(th));
    return;
  }
  // (several, 1.40.1: one ring for each shell they fill, two in the first, the rest further out, each muon spaced round its ring)
  const sh = new Map(); for (const u of mus) sh.set(u.n || 1, (sh.get(u.n || 1) || 0) + 1);
  const gap = Math.max(2, 0.9 * er);
  for (const [n, m] of [...sh].sort((a, b) => a[0] - b[0])) {
    const R = R0 + (n - 1) * gap * 1.6, w = th * (n === 1 ? 1 : 0.6 / n);
    ctx.strokeStyle = rgba(c, 0.45); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
    for (let j = 0; j < m; j++) { const a = w + 2 * Math.PI * j / m; drawSprite(spr, x + R * Math.cos(a), y + R * Math.sin(a)); }
  }
}
function drawFlashes(rt) {
  if (R.lite) { W.flashes.length = 0; return; }
  const ctx = R.ctx;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = W.flashes.length - 1; i >= 0; i--) {
    const f = W.flashes[i], age = rt - f.t0;
    if (age > f.life) { W.flashes.splice(i, 1); continue; }
    const k = age / f.life;
    const r = Math.min(Math.max(10, f.s * R.s * (0.6 + 1.6 * k)), 70 + 14 * f.s); // (no bigger than so much screen, zoomed in)
    drawSprite(glowSprite(f.c, r * (R.flashK < 1 ? 0.6 : 1)), w2sx(f.x), w2sy(f.y), (1 - k) * 0.9 * R.flashK);
  }
  ctx.restore();
}
/* A straight line cut to the view (1.39.1). The canvas dashes a dashed line along its whole length, whether it is on
   the screen or not: light rays seen from close up in 3-D ran a million pixels past the screen's edge (a line cut at
   the camera's near plane lands that far out), 180 gamma rays came to 35 million pixels of dashes a frame, and a frame
   that took 7 ms from far away took 143 on the owner's graphics card (and 1.6 s without one). The line from (x0, y0)
   to (x1, y1) is cut to the view and 16 px round it; with per, the length of one round of its dashes, the cut start is
   a whole number of rounds along from the true start, so the dashes on the screen fall where they fell. Gives false
   when none of it is in view; else the cut line in _cl (x0, y0, x1, y1). */
const _cl = [0, 0, 0, 0];
function clipLine(x0, y0, x1, y1, per) {
  const dx = x1 - x0, dy = y1 - y0, pad = 16, xa = -pad, xb = R.w + pad, ya = -pad, yb = R.h + pad;
  if (!(Math.abs(dx) < Infinity && Math.abs(dy) < Infinity)) return false; // (not a number, or without end)
  let ta = 0, tb = 1;
  if (dx === 0) { if (x0 < xa || x0 > xb) return false; } else { let u = (xa - x0) / dx, v = (xb - x0) / dx; if (u > v) { const w = u; u = v; v = w; } if (u > ta) ta = u; if (v < tb) tb = v; }
  if (dy === 0) { if (y0 < ya || y0 > yb) return false; } else { let u = (ya - y0) / dy, v = (yb - y0) / dy; if (u > v) { const w = u; u = v; v = w; } if (u > ta) ta = u; if (v < tb) tb = v; }
  if (!(ta <= tb)) return false;
  if (ta > 0 && per > 0) { const len = Math.sqrt(dx * dx + dy * dy); ta = Math.floor(ta * len / per) * per / len; }
  _cl[0] = x0 + dx * ta; _cl[1] = y0 + dy * ta; _cl[2] = tb < 1 ? x0 + dx * tb : x1; _cl[3] = tb < 1 ? y0 + dy * tb : y1;
  return true;
}
function drawRays(rt) {
  const ctx = R.ctx;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const life = 0.45;
  for (let i = W.rays.length - 1; i >= 0; i--) {
    const r = W.rays[i];
    // its light goes at c on the simulation's clock: at normal speed it is across within the frame, and whenever time
    // is slowed it is seen going, as fast as the Light tool's photons; it fades once it has arrived
    const m = rayFrac(r);
    if (m >= 1 && r.ta === undefined) r.ta = rt;
    const k = r.ta === undefined ? 0 : (rt - r.ta) / life;
    if (k > 1) // (1.30, item 68: no time limit while it is still on its way; the 400-ray cap bounds the list)
      { W.rays.splice(i, 1); continue; }
    const a = (1 - k) * (r.nu ? 0.35 : 0.85);
    const x0 = w2sx(r.x0), y0 = w2sy(r.y0), x1 = w2sx(r.x1), y1 = w2sy(r.y1);
    const hx = x0 + (x1 - x0) * m, hy = y0 + (y1 - y0) * m;
    r.hx = hx; r.hy = hy; r.sx = x0; r.sy = y0; r.alpha = a; // (where its label goes; sx, sy: where the line starts, for a head gone off the screen)
    ctx.strokeStyle = rgba(r.c, a * 0.5); ctx.lineWidth = r.E >= 1e5 ? 1.2 : 1.6;
    if (r.nu) ctx.setLineDash([1, 5]); else if (r.E >= 1e5) ctx.setLineDash([6, 4]); else ctx.setLineDash([]);
    if (clipLine(x0, y0, hx, hy, r.nu ? 6 : r.E >= 1e5 ? 10 : 0)) { ctx.beginPath(); ctx.moveTo(_cl[0], _cl[1]); ctx.lineTo(_cl[2], _cl[3]); ctx.stroke(); } // (cut to the view: zoomed far in, a ray is hundreds of thousands of pixels of dashes, 1.39.1)
    if (!r.nu) { ctx.setLineDash([]); drawSprite(glowSprite(r.c, 7), hx, hy, a); }
  }
  ctx.restore();
}
/* Chips at work (chips.js): each gate glows by its voltage (warm for high, a cool blue for low), carriers run along
   the channels that conduct (electrons blue, holes pink), the flash cell's trapped electrons sit on its floating gate,
   and the circuit's nodes are labelled with their logic level. */
function chipPathAt(path, s) {
  const f = clamp(s, 0, 1) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), t = f - i, a = path[i], b = path[i + 1];
  return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
}
function chipLabel(ctx, x, y, text, col, align) {
  const fs = clamp(R.s * 0.5, 10, 14);
  ctx.font = `700 ${fs}px ${CH_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 8, h = fs + 6;
  if (align === 'left') x += w / 2;
  // (kept inside the canvas and clear of the labels already drawn this frame: the flash memory's "floating gate" labels ran
  // into the next cell's and off the edge, bug B13, 1.30)
  x = clamp(x, w / 2 + 2, Math.max(w / 2 + 2, R.w - w / 2 - 2)); y = clamp(y, h / 2 + 2, Math.max(h / 2 + 2, R.h - h / 2 - 2));
  const L = R.chipLab || (R.chipLab = []);
  for (let k = 0; k < 6 && L.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 + 2 && Math.abs(b[1] - y) < (b[3] + h) / 2 + 1); k++) y += h + 2;
  L.push([x, y, w, h]);
  ctx.fillStyle = 'rgba(8,14,22,0.78)'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = col; ctx.fillText(text, x, y + 0.5);
}
/* Where a gate's output (between its two transistors) or input (above its gates) is drawn, in world coordinates. */
function chipPort(ch, which) {
  const [n, p] = ch.devs;
  if (which === 'out') { const a = n.path[n.path.length - 1], b = p.path[0]; return [(a.x + b.x) / 2, Math.max(a.y, b.y) + 3.2]; }
  let x = 0, k = 0, top = -Infinity; for (const d of ch.devs) for (const q of d.gate) { x += q.x; k++; top = Math.max(top, q.y); }
  return [x / k, top + 2.6];
}
function chipLevelCol(v) { return v > 0.6 * CHIP.VDD ? '#ffb347' : v < 0.4 * CHIP.VDD ? '#7fb6ff' : '#e6e6e6'; }
/* Under the atoms: each gate's block lit by its voltage (amber high, blue low or negative), and a channel that conducts
   glowing along the silicon's top row, brighter the more current it carries. */
function drawChipsUnder() {
  if (!W.chips.length || R.s < 2) return;
  const ctx = R.ctx;
  ctx.save();
  const block = (list, v, vmax) => {
    const [x0, x1, y0, y1] = chipBox(list), k = clamp(Math.abs(v) / vmax, 0, 1), m = 1.1;
    ctx.fillStyle = v >= 0 ? `rgba(255,165,60,${0.08 + 0.4 * k})` : `rgba(80,180,255,${0.08 + 0.4 * k})`;
    const X0 = w2sx(x0 - m), Y0 = w2sy(y1 + m), Wd = (x1 - x0 + 2 * m) * R.s, Hd = (y1 - y0 + 2 * m) * R.s;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(X0, Y0, Wd, Hd, Math.min(10, 0.6 * R.s)); else ctx.rect(X0, Y0, Wd, Hd); ctx.fill();
  };
  for (const ch of W.chips) {
    if (ch.broken) continue;
    const ends = CHIP_ENDS[ch.key] || [];
    ch.devs.forEach((d, i) => {
      block(d.gate, chipNode(ch, ends[i] ? ends[i][2] : 'G'), ch.key === 'flashcell' ? 9 : CHIP.VDD);
      if (d.cg) block(d.cg, ch.v.cg, CHIP.V_PROG);
      const I = Math.abs(d.I);
      if (I > 1e-9) {
        const k = clamp(Math.log10(I / 1e-9) / Math.log10(4e4), 0.05, 1);
        ctx.strokeStyle = d.t === 'n' ? `rgba(77,168,255,${0.55 * k})` : `rgba(255,111,200,${0.55 * k})`;
        ctx.lineWidth = Math.max(3, 1.4 * R.s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); d.path.forEach((p, j) => { const x = w2sx(p.x), y = w2sy(p.y + 0.4); if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
      }
    });
  }
  ctx.restore();
}
function drawChips(rt) {
  if (!W.chips.length || R.s < 2) return;
  R.chipLab = [];
  const ctx = R.ctx, er = clamp(0.22 * R.s, 3, 7);
  let mem = null; // two or more flash cells: each labelled with its place in the memory and the bit it stores
  if (W.chips.length > 1) { const M = flashMemory(); if (M.cells.length > 1) { mem = new Map(); M.cells.forEach((c, i) => mem.set(c, i < 8 * M.bytes ? `bit ${7 - (i % 8)}${M.bytes > 1 ? ` · byte ${(i >> 3) + 1}` : ''}` : `cell ${i + 1}`)); } }
  ctx.save();
  for (const ch of W.chips) { // wires: an output driving another gate's input, coloured by the level it carries
    const src = ch.inFrom;
    if (!src || ch.broken || src.broken || !W.chips.includes(src)) continue;
    const a = chipPort(src, 'out'), b = chipPort(ch, 'in'), ax = w2sx(a[0]), ay = w2sy(a[1]), bx = w2sx(b[0]), by = w2sy(b[1]);
    ctx.strokeStyle = chipLevelCol(src.v.out); ctx.globalAlpha = 0.85; ctx.lineWidth = clamp(0.3 * R.s, 1.5, 4); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, Math.min(ay, by) - 14 - 0.18 * Math.abs(bx - ax), bx, by); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const ch of W.chips) {
    const ends = CHIP_ENDS[ch.key] || [];
    if (ch.broken) {
      let x = 0, y = 0, n = 0; for (const p of ch.ps) if (!p.dead) { x += p.x; y += p.y; n++; }
      if (n) chipLabel(ctx, w2sx(x / n), w2sy(y / n), 'broken', '#ff8a7f');
      continue;
    }
    for (const d of ch.devs) {
      const ball = ballSprite(d.t === 'n' ? E_COL : POS_COL, er);
      for (const o of d.dots) { const [x, y] = chipPathAt(d.path, o.s); drawSprite(ball, w2sx(x), w2sy(y + 0.9 + o.j * 0.5), 1); }
    }
    if (ch.key === 'flashcell') { // the stored electrons, and those tunnelling through the oxide now
      const d = ch.devs[0], ball = ballSprite(E_COL, er * 0.85), n = Math.max(0, ch.nfg);
      for (let k = 0; k < n; k++) {
        const p = d.gate[k % d.gate.length], ring = Math.floor(k / d.gate.length), th = k * 2.39996 + W.at * 0.7;
        drawSprite(ball, w2sx(p.x + (0.45 + 0.25 * ring) * Math.cos(th)), w2sy(p.y + (0.45 + 0.25 * ring) * Math.sin(th)), 0.95);
      }
      for (const h of ch.hops) {
        const j = (h.t * 7 + (h.up ? 0 : 3)) % d.gc, from = d.path[d.g0 + j], to = d.gate[j], f = h.up ? h.t / 30 : 1 - h.t / 30;
        if (from && to) drawSprite(ball, w2sx(from.x + (to.x - from.x) * f), w2sy(from.y + (to.y - from.y) * f), 1);
      }
    }
    // the nodes, each labelled once, where its device ends are
    const spots = new Map();
    ch.devs.forEach((d, i) => {
      const e = ends[i]; if (!e) return;
      const add = (name, p, dy) => { if (!p || /^\d/.test(name)) return; const s0 = spots.get(name) || { x: 0, y: 0, n: 0 }; s0.x += p.x; s0.y += p.y + dy; s0.n++; spots.set(name, s0); };
      add(e[0], d.path[0], 3.2); add(e[1], d.path[d.path.length - 1], 3.2);
      let top = -Infinity, gx = 0; for (const p of (d.cg || d.gate)) { top = Math.max(top, p.y); gx += p.x; }
      add('gate' + i + ':' + (e[2] === 'FG' ? 'CG' : e[2]), { x: gx / (d.cg || d.gate).length, y: top }, 2.6);
    });
    for (const [key, s0] of spots) {
      const name = key.replace(/^gate\d+:/, ''), v = chipNode(ch, name), txt = name === 'CG' ? `CG ${v.toFixed(1)} V` : ch.key === 'transistor' ? `${name} ${v.toFixed(2)} V` : `${name} ${v > 0.6 * CHIP.VDD ? 1 : v < 0.4 * CHIP.VDD ? 0 : '½'}`;
      chipLabel(ctx, w2sx(s0.x / s0.n), w2sy(s0.y / s0.n), txt, name === 'CG' ? '#e6e6e6' : chipLevelCol(v));
    }
    if (ch.key === 'flashcell') {
      const [, x1, y0, y1] = chipBox(ch.devs[0].gate); chipLabel(ctx, w2sx(x1 + 1.6), w2sy((y0 + y1) / 2), (mem ? `FG ${ch.nfg} e⁻` : `floating gate: ${ch.nfg} e⁻`), '#9fd0ff', 'left');
      if (mem && mem.has(ch)) { const b = chipBox(ch.ps.filter(p => !p.dead)), v = flashStored(ch); chipLabel(ctx, w2sx((b[0] + b[1]) / 2), w2sy(b[2] - 2.4), `${mem.get(ch)} = ${v}`, v ? '#ffb347' : '#7fb6ff'); }
    }
    if (ch.key === 'transistor') { const d = ch.devs[0], p = d.path[Math.floor(d.path.length / 2)]; chipLabel(ctx, w2sx(p.x), w2sy(p.y - 4), fmtCurrent(d.I), '#9fd0ff'); }
  }
  ctx.restore();
}
/* Photons in flight (W.flights): a short streak behind a bright head, where light at c has got to by now. */
function drawFlights() {
  if (!W.flights.length) return;
  const ctx = R.ctx;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const f of W.flights) {
    const d = Math.min(f.len, (W.t - f.t0) * PHYS.C), L = f.len || 1, d0 = Math.max(0, d - 4);
    if (d < 0) continue; // (not set off yet: still crossing a prism, 0.91)
    const hx = w2sx(f.x0 + (f.x1 - f.x0) * d / L), hy = w2sy(f.y0 + (f.y1 - f.y0) * d / L);
    const tx = w2sx(f.x0 + (f.x1 - f.x0) * d0 / L), ty = w2sy(f.y0 + (f.y1 - f.y0) * d0 / L);
    const g = ctx.createLinearGradient(tx, ty, hx, hy);
    g.addColorStop(0, rgba(f.c, 0)); g.addColorStop(1, rgba(f.c, 0.9));
    ctx.strokeStyle = g; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
    drawSprite(glowSprite(f.c, 9), hx, hy, 1);
    if (f.pol && RP.pol) { // (its polarization at its head: a bar across its path for the part in the plane, a ring for the part across it, 1.27)
      const ux = (f.x1 - f.x0) / L, uy = (f.y1 - f.y0) / L, [pc, ps] = polPS(f.pol, ux, uy), b = 7 * Math.abs(pc);
      ctx.strokeStyle = rgba(f.c, 0.85); ctx.lineWidth = 1.4;
      if (b > 0.5) { ctx.beginPath(); ctx.moveTo(hx + uy * b, hy + ux * b); ctx.lineTo(hx - uy * b, hy - ux * b); ctx.stroke(); } // (screen y points down: across the path is (uy, ux) on screen)
      if (Math.abs(ps) > 0.1) { ctx.beginPath(); ctx.arc(hx, hy, 2 + 4 * Math.abs(ps), 0, 2 * Math.PI); ctx.stroke(); }
    }
  }
  ctx.restore();
}
/* Each photon's label (photonLabel) by its head: the ones in flight first, then the newest rays; no more than two
   dozen, none on top of another. With the Labels view. */
const LAB_W = new Map(); // label text → its width on screen (measuring text every frame is slow)
/* (1.34.1, the owner: a label for the dashed streaks, the γ rays and neutrinos of a high-energy collision, which run
   off the screen) Where a ray's label goes: by its head, or, when the head has gone off the screen, where the line
   leaves it (the line clipped to the screen, less a margin); none when no part of it is on the screen. */
function rayLabelAt(r) {
  const x1 = r.hx, y1 = r.hy, X0 = 6, Y0 = 10, X1 = R.w - 6, Y1 = R.h - 10;
  if (x1 >= X0 && x1 <= X1 && y1 >= Y0 && y1 <= Y1) return [x1, y1];
  if (r.sx === undefined) return null;
  const x0 = r.sx, y0 = r.sy, dx = x1 - x0, dy = y1 - y0; let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, x0 - X0], [dx, X1 - x0], [-dy, y0 - Y0], [dy, Y1 - y0]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p; if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return t1 - t0 > 0.01 ? [x0 + dx * t1, y0 + dy * t1] : null;
}
function drawPhotonLabels(rt) {
  if (!R.view.labels || R.menu || (!W.flights.length && !W.rays.length)) return;
  const heads = [];
  if (!W.d3) for (const f of W.flights) { if (!f.lab || W.t < f.t0) continue; const d = Math.min(f.len, (W.t - f.t0) * PHYS.C), L = f.len || 1; heads.push([w2sx(f.x0 + (f.x1 - f.x0) * d / L), w2sy(f.y0 + (f.y1 - f.y0) * d / L), f.lab, f.c, 1]); }
  for (let i = W.rays.length - 1; i >= 0; i--) { const r = W.rays[i]; if (!r.lab || r.hx === undefined || !(r.alpha > 0.02)) continue; const e = rayLabelAt(r); if (e) heads.push([e[0], e[1], r.lab, r.c, Math.min(1, r.alpha * 1.1)]); }
  if (!heads.length) return;
  const ctx = R.ctx, boxes = [], caps = R.capRects || []; let n = 0;
  ctx.save(); ctx.font = `600 10px ${CH_FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6,10,16,0.85)';
  if (LAB_W.size > 600) LAB_W.clear();
  for (const [x, y, lab, c, a] of heads) {
    if (n >= 24) break;
    if (x < -20 || y < -20 || x > R.w + 20 || y > R.h + 20) continue;
    let w = LAB_W.get(lab); if (w === undefined) { w = ctx.measureText(lab).width + 5; LAB_W.set(lab, w); }
    let tx = x + 7, ty = y - 8;
    if (tx + w > R.w - 4) tx = x - 7 - w; // (a head near the right edge: its label on its left, not cut off, bug B14, 1.30)
    tx = Math.max(4, tx); ty = clamp(ty, 8, R.h - 8);
    if (boxes.some(b => tx < b[0] + b[2] && tx + w > b[0] && Math.abs(ty - b[1]) < 13)) continue; // never on top of another label
    if (caps.some(q => tx < q[2] && tx + w > q[0] && ty + 6 > q[1] && ty - 8 < q[3])) continue; // nor on an event's caption (the last frame's places: ISOLDE's γ labels ran through them, 1.30.1)
    boxes.push([tx, ty, w]); n++;
    ctx.globalAlpha = a; ctx.strokeText(lab, tx, ty);
    ctx.fillStyle = rgba(c.map(v => Math.round(v + (255 - v) * 0.35)), 1); ctx.fillText(lab, tx, ty); // (lightened: deep red and violet light stay readable)
  }
  ctx.restore();
}
/* ---------- a decay seen up close: the parent nucleus, then what leaves it and what it becomes ----------
   α: a cluster of two protons and two neutrons flies off and the daughter recoils. β⁻: a neutron turns into a
   proton (the flash) as an electron and an antineutrino leave; β⁺ the reverse, with a positron and a neutrino.
   Electron capture: an inner electron falls in, a proton becomes a neutron, a neutrino and an X-ray leave.
   Proton or neutron emission: the nucleon simply drips off. Antinuclei decay as the mirror image. */
function drawDecayInset(ctx, e, cx, cy, Rr, age, c) {
  const n = e.nuc, A0 = n.Z0 + n.N0, t0 = 0.5, t1 = 2.9;
  const k = clamp((age - t0) / (t1 - t0), 0, 1), ease = 1 - (1 - k) * (1 - k), before = age < t0;
  const Z = before ? n.Z0 : n.Z1, N = before ? n.N0 : n.N1, A = Z + N;
  const b = clamp(0.44 * Rr / rnUnit(Math.max(A0, 1)), 0.8, 4), rn = b * rnUnit(Math.max(A0, 1)), eb = Math.max(b * 1.25, 2.3);
  const trail = (x, y, col) => { // from the nucleus to what left it
    const g = ctx.createLinearGradient(cx + ux * rn, cy + uy * rn, x, y);
    g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, 0.75));
    ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx + ux * rn, cy + uy * rn); ctx.lineTo(x, y); ctx.stroke();
  };
  const ux = Math.cos(n.th || 0.6), uy = -Math.sin(n.th || 0.6);
  const anti = !!n.anti, pc = anti ? PBAR_COL : P_COL, ncol = anti ? NBAR_COL : N_COL;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, Rr, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(2,5,9,0.95)'; ctx.fill(); ctx.strokeStyle = rgba(c, 0.45); ctx.lineWidth = 1; ctx.stroke();
  ctx.clip();
  const heavy = n.mode === 'a' || n.mode === 'p' || n.mode === 'n' || n.mode === '2p' || n.mode === '2n';
  const rec = !before && heavy ? Math.min(Rr * 0.12, 30 * (n.mode === 'a' ? 4 : 1) / Math.max(A0, 1) * Rr * 0.12) * ease : 0;
  const nx = cx - ux * rec, ny = cy - uy * rec;
  if (before) { // the parent, about to go
    const pulse = 0.5 + 0.5 * Math.sin(age * 22);
    drawSprite(glowSprite(c, rn * 2.2), cx, cy, 0.25 + 0.25 * pulse);
  }
  if (A > 0) drawSprite(nucleusSprite(Z, N, b, anti), nx, ny);
  const lab = (t, x, y, col) => { ctx.font = '600 10px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y); };
  const ball = (x, y, col, r) => drawSprite(ballSprite(col, r), x, y);
  if (!before && k < 1) {
    const d = rn + k * (Rr + 8 - rn), ex = cx + ux * d, ey = cy + uy * d;
    if (n.mode === 'a' || n.mode === 'p' || n.mode === 'n' || n.mode === '2p' || n.mode === '2n') {
      const parts = n.mode === 'a' ? [[pc, -0.55, -0.55], [ncol, 0.55, -0.55], [ncol, -0.55, 0.55], [pc, 0.55, 0.55]]
        : n.mode === 'p' ? [[pc, 0, 0]] : n.mode === 'n' ? [[ncol, 0, 0]] : n.mode === '2p' ? [[pc, -0.6, 0], [pc, 0.6, 0]] : [[ncol, -0.6, 0], [ncol, 0.6, 0]];
      const sep = n.mode[0] === '2' ? 1 + 2 * ease : 1; // two nucleons drift apart as they go
      trail(ex, ey, [255, 210, 140]);
      drawSprite(glowSprite([255, 220, 150], eb * 4), ex, ey, 0.6);
      for (const [col, ox, oy] of parts) ball(ex + (ox * uy * sep + oy * ux) * eb * 1.15, ey + (-ox * ux * sep + oy * uy) * eb * 1.15, col, eb);
      lab(n.mode === 'a' ? (anti ? 'ᾱ' : 'α') : n.mode.replace('2', '2 ').replace('p', anti ? 'p̄' : 'p').replace('n', anti ? 'n̄' : 'n'), ex + uy * 10, ey - ux * 10, '#ffe2a8');
    } else if (n.mode === 'b-' || n.mode === 'b+') {
      const elec = (n.mode === 'b-') !== anti, lc = elec ? E_COL : POS_COL;
      if (k < 0.35) { // the nucleon that changes
        const fx = cx + rn * 0.35 * Math.cos(n.th * 3.1), fy = cy + rn * 0.35 * Math.sin(n.th * 3.1);
        ctx.strokeStyle = `rgba(255,255,255,${(1 - k / 0.35).toFixed(3)})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(fx, fy, b * (1.5 + 6 * k), 0, Math.PI * 2); ctx.stroke();
      }
      const de = rn + Math.min(1, k * 1.25) * (Rr + 8 - rn), lx = cx + ux * de, ly = cy + uy * de;
      trail(lx, ly, hexc(lc));
      drawSprite(glowSprite(hexc(lc), 9), lx, ly, 0.9); ball(lx, ly, lc, 2.2);
      lab(elec ? 'e⁻' : 'e⁺', lx + uy * 10, ly - ux * 10, elec ? '#9fd0ff' : '#ffb3e6');
      const vt = (n.th || 0) + 2.5, vx = Math.cos(vt), vy = -Math.sin(vt), dn = rn + Math.min(1, k * 1.6) * (Rr + 6 - rn); // the (anti)neutrino: a faint dashed trail
      ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(220,220,235,0.7)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx + vx * rn, cy + vy * rn); ctx.lineTo(cx + vx * dn, cy + vy * dn); ctx.stroke(); ctx.setLineDash([]);
      lab((n.mode === 'b-') !== anti ? 'ν̄' : 'ν', cx + vx * Math.min(dn, Rr - 9), cy + vy * Math.min(dn, Rr - 9) - 8, 'rgba(225,225,240,0.85)');
    } else if (n.mode === 'ec') {
      const orb = Rr * 0.78, lc = anti ? POS_COL : E_COL;
      ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(120,180,255,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, orb, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      if (k < 0.5) { // the inner electron spirals in
        const q = k / 0.5, a = (n.th || 0) + q * 5, r = orb * (1 - q) + rn * 0.4 * q;
        drawSprite(glowSprite(hexc(lc), 9), cx + r * Math.cos(a), cy + r * Math.sin(a), 0.9); ball(cx + r * Math.cos(a), cy + r * Math.sin(a), lc, 2.2);
      } else { // a neutrino and an X-ray leave
        const q = (k - 0.5) / 0.5, dn = rn + q * (Rr + 6 - rn);
        ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(220,220,235,0.7)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx + ux * rn, cy + uy * rn); ctx.lineTo(cx + ux * dn, cy + uy * dn); ctx.stroke(); ctx.setLineDash([]);
        lab(anti ? 'ν̄' : 'ν', cx + ux * Math.min(dn, Rr - 9) + uy * 9, cy + uy * Math.min(dn, Rr - 9) - ux * 9, 'rgba(225,225,240,0.85)');
        const wx = -ux, wy = -uy, px = -wy, py = wx; // the X-ray: a wave packet going the other way
        ctx.strokeStyle = 'rgba(200,170,255,0.9)'; ctx.lineWidth = 1.3; ctx.beginPath();
        for (let j = 0; j <= 16; j++) { const s = dn - 14 + j, w = Math.sin(j * 1.6) * 2.5; const x = cx + wx * s + px * w, y = cy + wy * s + py * w; if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
/* The page's own cards over the chamber (the setup's hint, the narrator, the fps and paused badges), in canvas pixels:
   the captions keep out of them (1.30, bug B11). */
function uiRects() {
  const out = []; if (typeof document === 'undefined' || !R.cv || !R.cv.getBoundingClientRect) return out;
  const c = R.cv.getBoundingClientRect();
  for (const id of ['hint', 'narr', 'fpsBadge', 'pausedBadge']) {
    const el = document.getElementById(id); if (!el || el.hidden || !el.offsetParent) continue;
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    out.push([r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top]);
  }
  return out;
}
/* Where an event's caption box goes (1.30, bug B11): kept inside the chamber clear of the particle bar (top) and the zoom
   buttons (right), its second line wrapped rather than run past the box, tried above, below, right and left of the event
   before stacking; null when it finds no free place (the newest are placed first). The 2-D and 3-D views share it. */
function captionBox(ctx, e, x, y, w1, placed) {
  if (R.bare || R.noCaps) return null; // (a picture without labels and captions, 1.32 item 81; Settings → Display → Event captions: Hidden, 1.33.2)
  ctx.font = '500 11px "Azeret Mono", ui-monospace, monospace';
  const ins = e.nuc && R.view.decayCards && R.w > 360 ? 58 : 0; // a decay gets a close-up of its nucleus beside the words
  const vi = viewInsets(8), padL = 8, padR = Math.max(R.w > 420 ? 52 : 8, Math.min(vi.r, 80)), padT = Math.max(R.h > 300 ? 54 : 8, Math.min(vi.t, 120)), padB = Math.min(vi.b, 120); // (the tool's bar at the bottom too: at 1280×720 LEP's last caption went under it, 1.30.1)
  const maxW = Math.max(120, Math.min(R.w - padL - padR, 520));
  const subs = e.sub ? wrapText(ctx, e.sub, maxW - 22 - ins) : [];
  const w2 = subs.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
  const bw = Math.min(maxW, Math.max(w1, w2) + 22 + ins), bh = Math.max(ins ? 58 : 0, 26 + 15 * subs.length - (subs.length ? 1 : 0));
  const hitAt = (bx, by) => placed.find(q => bx < q[2] + 6 && bx + bw + 6 > q[0] && by < q[3] + 6 && by + bh + 6 > q[1]);
  const fit = (bx, by) => [clamp(bx, padL, Math.max(padL, R.w - padR - bw)), clamp(by, padT, Math.max(padT, R.h - padB - bh))];
  let spot = null;
  for (const [cx, cy] of [[x + 18, y - 30 - bh], [x - 18 - bw, y - 30 - bh], [x + 18, y + 30], [x - 18 - bw, y + 30]]) { const f = fit(cx, cy); if (!hitAt(f[0], f[1])) { spot = f; break; } }
  if (!spot) {
    let [bx, by] = fit(x + 18, y - 30 - bh);
    for (let k = 0; k < 8; k++) { const hit = hitAt(bx, by); if (!hit) { spot = [bx, by]; break; } by = hit[3] + 6; if (by + bh > R.h - padB) break; }
  }
  if (!spot) return null;
  placed.push([spot[0], spot[1], spot[0] + bw, spot[1] + bh]);
  (R.capRects || (R.capRects = [])).push([spot[0], spot[1], spot[0] + bw, spot[1] + bh]);
  return { bx: spot[0], by: spot[1], bw, bh, subs, ins };
}
/* Words split into lines no wider than w (the current font), at most three; the last cut short with an ellipsis. */
function wrapText(ctx, text, w) {
  const out = []; let line = '';
  for (const word of String(text).split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (line && ctx.measureText(t).width > w) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  if (out.length > 3) { out.length = 3; out[2] += ' …'; }
  return out;
}
/* ---------- nuclear events: shock rings, ghosts of what vanished, and a short caption ---------- */
const EV_STYLE = {
  alpha: [255, 205, 110], decay: [255, 205, 110], beta: [110, 190, 255], betap: [255, 125, 205], ec: [120, 220, 200],
  fission: [255, 150, 80], fusion: [255, 236, 170], capture: [170, 205, 255], reaction: [255, 190, 150],
  annih: [205, 150, 255], pair: [210, 190, 255], prod: [255, 175, 95], pdecay: [140, 240, 205], qgp: [255, 120, 70],
};
const EV_LIFE = 4.5;
function drawEvents(rt) {
  const evs = W.events;
  R.capRects = [];
  if (!evs.length) return;
  for (let i = evs.length - 1; i >= 0; i--) if (rt - evs[i].t0 > EV_LIFE || rt < evs[i].t0 - 0.5) evs.splice(i, 1);
  const ctx = R.ctx;
  ctx.save();
  for (const e of evs) {
    const age = Math.max(0, rt - e.t0), c = EV_STYLE[e.kind] || EV_STYLE.decay;
    const x = w2sx(e.x), y = w2sy(e.y);
    if (age < 1.3) { // two expanding rings mark where it happened
      for (const d of [0, 0.3]) {
        const k = clamp((age - d) / 1.0, 0, 1); if (k <= 0 || k >= 1) continue;
        ctx.strokeStyle = rgba(c, (1 - k) * 0.85); ctx.lineWidth = 2.2 * (1 - k) + 0.6;
        ctx.beginPath(); ctx.arc(x, y, 5 + k * Math.max(46, 7 * R.s), 0, Math.PI * 2); ctx.stroke();
      }
    }
    const kg = clamp(age / 2.2, 0, 1); // ghosts of the particles that vanished or changed identity
    if (kg < 1) for (const g of e.ghosts) {
      const gx = w2sx(g.x), gy = w2sy(g.y), r0 = Math.max(5, (g.k === NUC ? Math.max(g.rd, 0.25) : 0.15) * R.s), rr = r0 * (1 + 0.7 * kg);
      ctx.globalAlpha = (1 - kg) * 0.95;
      ctx.setLineDash([3, 3]); ctx.strokeStyle = rgba(c, 1); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(gx, gy, rr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = rgba(c, 1); ctx.fillText(g.lbl, gx, gy - rr - 3);
      ctx.globalAlpha = 1;
    }
  }
  // captions for the newest few, kept clear of each other and of the chamber edges
  const placed = uiRects(), shown = evs.slice(-4), seenCap = new Set(), drops = (W.qgp || []).filter(g => (g.age || 0) < 1.6).map(qgpDisc); // (a caption over a young plasma drop is faded until it cools, 0.91)
  for (let i = shown.length - 1; i >= 0; i--) {
    const key = shown[i].text + '|' + (shown[i].sub || ''); if (seenCap.has(key)) continue; seenCap.add(key); // (the same event again: one caption with its count, not a stack of copies: muonium's "μ⁺ took an electron from Ar" four times, 1.30.1)
    const nRep = shown.filter(q => q.text + '|' + (q.sub || '') === key).length;
    const e = nRep > 1 ? { ...shown[i], text: shown[i].text + '  ×' + nRep } : shown[i], age = Math.max(0, rt - e.t0), c = EV_STYLE[e.kind] || EV_STYLE.decay;
    const a = Math.min(1, age / 0.15) * clamp((EV_LIFE - age) / 1.2, 0, 1);
    if (a <= 0.01) continue;
    const x = w2sx(e.x), y = w2sy(e.y);
    ctx.font = '600 12.5px "Hanken Grotesk", system-ui, sans-serif';
    const w1 = ctx.measureText(e.text).width;
    const L = captionBox(ctx, e, x, y, w1, placed); if (!L) continue;
    const { bx, by, bw, bh, subs, ins } = L;
    ctx.globalAlpha = drops.some(([dx, dy, dr]) => Math.hypot(clamp(dx, bx, bx + bw) - dx, clamp(dy, by, by + bh) - dy) < dr) ? a * 0.18 : a;
    const ax = clamp(x, bx, bx + bw), ay = y < by ? by : by + bh;
    ctx.strokeStyle = rgba(c, 0.7); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ax, ay); ctx.stroke();
    ctx.fillStyle = 'rgba(7,11,17,0.88)'; ctx.strokeStyle = rgba(c, 0.55);
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 7); else ctx.rect(bx, by, bw, bh); ctx.fill(); ctx.stroke();
    ctx.fillStyle = rgba(c, 1); ctx.fillRect(bx, by + 6, 3, bh - 12);
    if (ins) drawDecayInset(ctx, e, bx + 6 + ins / 2, by + bh / 2, ins / 2 - 3, age, c);
    const tx = bx + 10 + ins, ty = ins ? by + bh / 2 - 7 * Math.max(1, subs.length) : by + (subs.length ? 14 : bh / 2);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '600 12.5px "Hanken Grotesk", system-ui, sans-serif'; ctx.fillStyle = '#eef3f8';
    ctx.fillText(e.text, tx, ty, bw - 18 - ins);
    if (subs.length) { ctx.font = '500 11px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = rgba(c, 1); subs.forEach((l, j) => ctx.fillText(l, tx, ty + 15 * (j + 1), bw - 18 - ins)); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
/* Accelerator parts: the beam pipe (the design orbit) and injection lines, bending magnets (bands, ⊙/⊗ for the
   field's direction), quadrupoles (the field rising across the beamline; F focuses across the ring, D along the
   height), RF cavities (their oscillating field as an arrow that swings with it), kicker magnets, separator plates
   and the detectors. */
function drawZones() {
  if (!W.zones.length) return;
  const ctx = R.ctx, s = R.s, C = W.collider, small = s >= 3;
  ctx.save();
  ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // the beam pipes and injection lines
  if (C && C.pipes && C.pipes.length) {
    ctx.strokeStyle = 'rgba(190,205,225,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const g of C.pipes) {
      if (g.hide) continue; // (room in the box only: a fixed-target machine's, 1.36)
      if (g.arc) { const X = w2sx(g.cx), Y = w2sy(g.cy); ctx.moveTo(X + g.r * s * Math.cos(-g.a0), Y + g.r * s * Math.sin(-g.a0)); ctx.arc(X, Y, g.r * s, -g.a0, -g.a1, g.a1 > g.a0); }
      else { ctx.moveTo(w2sx(g.x0), w2sy(g.y0)); ctx.lineTo(w2sx(g.x1), w2sy(g.y1)); }
    }
    ctx.stroke();
  }
  if (C && C.injLines) {
    ctx.strokeStyle = 'rgba(190,205,225,0.3)'; ctx.setLineDash([3, 4]);
    for (const l of C.injLines) { ctx.beginPath(); ctx.moveTo(w2sx(l[0]), w2sy(l[1])); ctx.lineTo(w2sx(l[2]), w2sy(l[3])); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  // the middle of each ring (for its legend and to put labels outside it)
  const mids = {};
  for (const z of W.zones) if (z.kind === 'dipole' && z.ring && z.ahalf !== undefined) { const k = z.beam || '-', m = mids[k] || (mids[k] = { x: 0, y: 0, n: 0, B: 0 }); m.x += z.cx; m.y += z.cy; m.n++; m.B = z.B; }
  const ctr = (z) => { const m = mids[z.beam || '-'] || mids['-'] || Object.values(mids)[0]; return m ? [m.x / m.n, m.y / m.n] : [0, 0]; };
  const outLabel = (z, txt, col, r) => { // a label just outside the ring, clear of the part (radius r on screen)
    const [mx, my] = ctr(z), dx = z.cx - mx, dy = z.cy - my, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = -dy / L;
    const tw = ctx.measureText(txt).width, d = r + 4 + Math.abs(ux) * tw / 2 + Math.abs(uy) * 6, X0 = w2sx(z.cx), Y0 = w2sy(z.cy);
    let X = X0 + ux * d, Y = Y0 + uy * d;
    if (X - tw / 2 < 4 || X + tw / 2 > R.w - 52 || Y < 10 || Y > R.h - 10) { X = X0 - ux * d; Y = Y0 - uy * d; } // (no room outside on screen: inside instead, clear of the zoom buttons)
    ctx.fillStyle = col; ctx.fillText(txt, clamp(X, tw / 2 + 4, R.w - tw / 2 - 4), clamp(Y, 10, R.h - 10));
  };
  for (const z of W.zones) {
    if (z.kind === 'dipole' && z.ring) {
      const x = w2sx(z.cx), y = w2sy(z.cy), col = z.B >= 0 ? [255, 110, 100] : [100, 145, 255];
      let a0, a1; // (screen angles)
      if (z.ahalf !== undefined) { a0 = -(z.amid + z.ahalf); a1 = -(z.amid - z.ahalf); }
      else { a0 = z.half === 1 ? Math.PI : 0; a1 = z.half ? a0 + Math.PI : 2 * Math.PI; }
      ctx.fillStyle = rgba(col, 0.1); ctx.beginPath(); ctx.arc(x, y, z.r1 * s, a0, a1); ctx.arc(x, y, z.r0 * s, a1, a0, true); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(col, 0.42); ctx.lineWidth = 1; ctx.stroke();
      const rm = 0.5 * (z.r0 + z.r1) * s, n = Math.max(1, Math.round((a1 - a0) * rm / 46));
      ctx.strokeStyle = rgba(col, 0.55); ctx.fillStyle = rgba(col, 0.55);
      for (let k = 0; k < n; k++) {
        const a = a0 + (k + 0.5) * (a1 - a0) / n, px = x + rm * Math.cos(a), py = y + rm * Math.sin(a);
        ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2); ctx.stroke();
        if (z.B >= 0) { ctx.beginPath(); ctx.arc(px, py, 1, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(px - 2.4, py - 2.4); ctx.lineTo(px + 2.4, py + 2.4); ctx.moveTo(px + 2.4, py - 2.4); ctx.lineTo(px - 2.4, py + 2.4); ctx.stroke(); }
      }
      if (z.ahalf === undefined) { ctx.fillStyle = rgba(col, 0.9); ctx.fillText(`bending magnets  ${z.B >= 0 ? '⊙' : '⊗'} ${fmtTesla(Math.abs(z.B))}`, x, y + z.r1 * s + 14); }
      continue;
    }
    const x = w2sx(z.cx), y = w2sy(z.cy), w = z.w * s, h = z.h * s;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-(z.ang || 0));
    if (z.kind === 'cavity') {
      const rf = z.Vamp !== undefined || z.rfS !== undefined, on = z.E !== 0;
      ctx.fillStyle = 'rgba(255,200,90,0.07)'; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(255,200,90,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -h / 2, w, h);
      const cells = Math.max(2, Math.round(w / 26));
      for (let k = 1; k < cells; k++) { const cx = -w / 2 + k * w / cells; ctx.beginPath(); ctx.moveTo(cx, -h / 2); ctx.lineTo(cx, -h / 4); ctx.moveTo(cx, h / 4); ctx.lineTo(cx, h / 2); ctx.stroke(); }
      if (on) { // the push it gives a positive charge (an RF cavity's swings as its field oscillates)
        const L = Math.min(w * 0.4, 26), f = rf && z.Vamp > 0 ? clamp(z.E * z.w / z.Vamp, -1, 1) : Math.sign(z.E), d = Math.sign(f), Lf = L * Math.abs(f);
        if (Lf > 2) {
          ctx.strokeStyle = 'rgba(255,214,120,0.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-d * Lf, 0); ctx.lineTo(d * Lf, 0);
          const hd = Math.min(6, Lf); ctx.moveTo(d * Lf, 0); ctx.lineTo(d * (Lf - hd), -4); ctx.moveTo(d * Lf, 0); ctx.lineTo(d * (Lf - hd), 4); ctx.stroke();
        }
      }
      ctx.restore();
      if (rf) { if (small) outLabel(z, z.Vamp > 0 && on ? `RF  ${fmtVolt(z.Vamp)}` : 'RF (off)', 'rgba(255,214,140,0.85)', Math.max(w, h) / 2); }
      else { ctx.fillStyle = 'rgba(255,214,140,0.85)'; ctx.fillText(`${z.label || 'cavity'}  ${fmtVolt(Math.abs(z.E) * z.w)}`, x, y - h / 2 - 9); }
      continue;
    }
    if (z.kind === 'quad') {
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2), col = z.K < 0 ? [110, 160, 255] : [160, 120, 255];
      g.addColorStop(0, rgba(col, 0.24)); g.addColorStop(0.5, rgba(col, 0.02)); g.addColorStop(1, rgba(col, 0.24));
      ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = rgba(col, 0.55); ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -h / 2, w, h);
      if (z.K !== undefined && small && w >= 10) { ctx.fillStyle = rgba(col, 0.9); ctx.font = '600 9px "Azeret Mono", ui-monospace, monospace'; ctx.fillText(z.K < 0 ? 'D' : 'F', 0, -h / 2 + 8); ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; }
      ctx.restore();
      if (z.K === undefined) { ctx.fillStyle = 'rgba(190,170,255,0.9)'; ctx.fillText('focusing', x, y + h / 2 + 10); }
      continue;
    }
    if (z.kind === 'kicker') {
      const col = [90, 220, 190];
      ctx.fillStyle = rgba(col, 0.12); ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.restore();
      if (small) outLabel(z, 'kicker', rgba(col, 0.9), Math.max(w, h) / 2);
      continue;
    }
    if (z.kind === 'sep') { // two plates along the beam; + and − once they are charged
      const col = [120, 210, 255], on = z.Es !== 0, pw = w * 0.9;
      ctx.strokeStyle = rgba(col, on ? 0.75 : 0.35); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-pw / 2, -h / 2); ctx.lineTo(pw / 2, -h / 2); ctx.moveTo(-pw / 2, h / 2); ctx.lineTo(pw / 2, h / 2); ctx.stroke();
      if (on && small) { // the field points from + to −: Es > 0 points to the left of the heading (the plate at −h/2 on screen)
        ctx.fillStyle = rgba(col, 0.9); ctx.font = '600 10px "Azeret Mono", ui-monospace, monospace';
        ctx.fillText(z.Es > 0 ? '−' : '+', 0, -h / 2 + 7); ctx.fillText(z.Es > 0 ? '+' : '−', 0, h / 2 - 7);
        ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace';
      }
      ctx.restore();
      if (small) outLabel(z, 'separator', rgba(col, 0.8), Math.max(w, h) / 2);
      continue;
    }
    if (z.kind === 'dipole') {
      const col = z.B >= 0 ? [255, 110, 100] : [100, 145, 255];
      ctx.fillStyle = rgba(col, 0.1); ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = rgba(col, 0.45); ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.restore();
      continue;
    }
    ctx.restore();
  }
  // each ring's bending field, written in its middle
  for (const m of Object.values(mids)) {
    const col = m.B >= 0 ? [255, 110, 100] : [100, 145, 255];
    ctx.fillStyle = rgba(col, 0.85);
    ctx.fillText(`bending magnets ${m.B >= 0 ? '⊙' : '⊗'} ${fmtTesla(Math.abs(m.B))}`, w2sx(m.x / m.n), w2sy(m.y / m.n) - 24); // (above the middle, clear of labels brought inside)
  }
  for (const d of (C && C.dets) || []) { // the detectors
    ctx.strokeStyle = 'rgba(235,242,250,0.5)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.fillStyle = 'rgba(235,242,250,0.7)';
    if (d.box) {
      const X0 = w2sx(d.box[0]), X1 = w2sx(d.box[1]), Y0 = w2sy(d.box[3]), Y1 = w2sy(d.box[2]);
      ctx.strokeRect(Math.min(X0, X1), Math.min(Y0, Y1), Math.abs(X1 - X0), Math.abs(Y1 - Y0)); ctx.setLineDash([]);
      ctx.fillText(d.lab || 'detector', (X0 + X1) / 2, Math.min(Y0, Y1) - 9);
    } else {
      const x = w2sx(d.x), y = w2sy(d.y), r = Math.max(8, d.r * s);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      const m = Object.values(mids)[0], up = !m || d.y >= m.y / m.n; // (labels outside the ring)
      ctx.fillText(C.kind === 'ring' ? 'detector' : 'collision point', x, up ? y - r - 9 : y + r + 9);
    }
  }
  ctx.restore();
}
function fmtVolt(V) { return fmtSI(V, 'V', 3); }
function drawSources() {
  const ctx = R.ctx;
  for (const L of W.lasers || []) { // a laser: its housing, and its beam faintly along the way it points
    const x = w2sx(L.x0), y = w2sy(L.y0), c = photonColor(L.E), t0 = rayExit(L.x0, L.y0, L.ux, L.uy), oh = W.objs.length ? opticFind(L.x0, L.y0, L.ux, L.uy, t0, L.E) : null, t = oh ? oh.t : t0; // (as far as the first object in its way)
    ctx.save();
    ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.22)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(w2sx(L.x0 + L.ux * t), w2sy(L.y0 + L.uy * t)); ctx.stroke();
    ctx.translate(x, y); ctx.rotate(-Math.atan2(L.uy, L.ux));
    ctx.fillStyle = 'rgba(70,80,95,0.9)'; ctx.fillRect(-16, -5, 16, 10);
    ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(-2, -3, 3, 6);
    ctx.restore();
  }
  for (const src of W.sources || []) {
    // the housing keeps its size on screen at any zoom (as a laser's does); the strip it fires from, which is in the
    // world, is drawn as a thin line across its mouth when it is wider than the housing (0.91)
    const [sx, sy] = srcPos(src), x = w2sx(sx), y = w2sy(sy), strip = 0.5 * (src.jitter || 0) * R.s;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.atan2(src.uy, src.ux));
    if (strip > 6) { ctx.fillStyle = 'rgba(255,200,120,0.55)'; ctx.fillRect(-1, -strip, 2, 2 * strip); ctx.fillRect(-4, -strip, 4, 1.5); ctx.fillRect(-4, strip - 1.5, 4, 1.5); }
    ctx.fillStyle = 'rgba(200,215,235,0.75)'; ctx.fillRect(-14, -6, 14, 12);
    ctx.fillStyle = 'rgba(255,200,120,0.9)'; ctx.fillRect(-2, -4, 4, 8);
    ctx.restore();
  }
}
function drawOverlay() {
  const ctx = R.ctx;
  const g = W.grab, gq = g && (g.p && !g.p.dead ? g.p : g.exo && !g.exo.dead ? g.exo : null); // (an exotic particle held, 1.28.1)
  if (gq) {
    const x0 = w2sx(gq.x), y0 = w2sy(gq.y), x1 = w2sx(g.x), y1 = w2sy(g.y);
    const rr = Math.max(7, (gq.k === NUC ? gq.rd : 0.15) * R.s + 5);
    ctx.save(); ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x0, y0, rr, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,209,102,0.9)'; ctx.beginPath(); ctx.arc(x1, y1, 3.5, 0, Math.PI * 2); ctx.fill();
    if (g.mol) for (const a of g.mol) { if (a === g.p || a.dead) continue; ctx.beginPath(); ctx.arc(w2sx(a.x), w2sy(a.y), Math.max(5, a.rd * R.s + 3), 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  if (R.ghost) { // a paste picked up: the copy, faint, where the pointer is
    const g = R.ghost, s = R.s, x0 = w2sx(g.x), y0 = w2sy(g.y);
    ctx.save(); ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    if (g.clip.bonds.length && s > 2) { ctx.beginPath(); for (const [i, j] of g.clip.bonds) { const a = g.clip.parts[i], b = g.clip.parts[j]; ctx.moveTo(x0 + a.dx * s, y0 - a.dy * s); ctx.lineTo(x0 + b.dx * s, y0 - b.dy * s); } ctx.stroke(); }
    const many = g.clip.parts.length > 3000;
    ctx.beginPath();
    for (const q of g.clip.parts) { const x = x0 + q.dx * s, y = y0 - q.dy * s; if (x < -20 || y < -20 || x > R.w + 20 || y > R.h + 20) continue; const r = Math.max(many ? 1.5 : 3, q.rd * s); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.fillStyle = 'rgba(255,209,102,0.35)'; ctx.fill(); if (!many) ctx.stroke();
    ctx.restore();
  }
  const o = R.overlay;
  if (!o) return;
  ctx.save();
  if (o.brush) {
    ctx.strokeStyle = o.color || 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(w2sx(o.x), w2sy(o.y), Math.max(3, o.brush * R.s), 0, Math.PI * 2); ctx.stroke();
  }
  if (o.aim) {
    const x0 = w2sx(o.aim.x0), y0 = w2sy(o.aim.y0), x1 = w2sx(o.aim.x1), y1 = w2sy(o.aim.y1);
    ctx.setLineDash([]); ctx.strokeStyle = o.aim.color || 'rgba(255,209,102,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    const a = Math.atan2(y1 - y0, x1 - x0);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - 11 * Math.cos(a - 0.4), y1 - 11 * Math.sin(a - 0.4));
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - 11 * Math.cos(a + 0.4), y1 - 11 * Math.sin(a + 0.4)); ctx.stroke();
    if (o.aim.text) {
      ctx.font = '600 12px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = '#ffd166'; ctx.textAlign = 'left';
      ctx.fillText(o.aim.text, x0 + 10, y0 - 10);
    }
  }
  if (o.box) {
    const x0 = w2sx(o.box[0]), y0 = w2sy(o.box[1]), x1 = w2sx(o.box[2]), y1 = w2sy(o.box[3]);
    ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(255,209,102,0.08)';
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  }
  if (o.ghostMagnet) {
    const col = o.ghostMagnet.B >= 0 ? 'rgba(255,96,86,0.6)' : 'rgba(86,140,255,0.6)';
    ctx.strokeStyle = col; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(w2sx(o.x), w2sy(o.y), o.ghostMagnet.R * R.s, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
/* How far up from the chamber's bottom edge the corner marks (the scale bar; the 3-D axis marker) sit clear of the bars
   laid over the chamber's bottom (the tool's options; the rewind bar), measured from the page as it is laid out: they
   covered both in 1.23 (the owner's screenshot: only the tips of y and x showed). Looked up at most five times a
   second (a layout read), so a bar that wraps to two lines or goes away is followed within a fifth of a second. Only
   bars that reach over the left corner count. (1.23.2) */
const BOT_IN = { t: -1e9, v: 0 };
function chamberBottomInset() {
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (now - BOT_IN.t < 200 || !R.cv || !R.cv.getBoundingClientRect || typeof document === 'undefined') return BOT_IN.v;
  BOT_IN.t = now; let v = 0;
  const c = R.cv.getBoundingClientRect();
  for (const id of ['tooloptsHS', 'rewBar']) {
    const el = document.getElementById(id); if (!el || el.hidden || !el.offsetParent || getComputedStyle(el).visibility === 'hidden') continue; // (not drawn: covers nothing)
    const b = el.getBoundingClientRect(); if (!b.height || b.left - c.left > 240 || b.top >= c.bottom || b.bottom <= c.top) continue;
    v = Math.max(v, c.bottom - b.top + 4);
  }
  return (BOT_IN.v = clamp(v, 0, Math.max(0, R.h - 80)));
}
function drawScaleBar() {
  if (R.menu) return; // (not behind the main menu, as the 3-D axis marker: it ran under the 3-D menu's note at 1280 × 720, 1.26 sweep)
  const ctx = R.ctx;
  const targetPx = 110;
  const raw = targetPx / R.s;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  let len = pow; for (const m of [1, 2, 5, 10]) if (m * pow <= raw) len = m * pow;
  const px = len * R.s;
  const x = 16, y = R.h - 18 - chamberBottomInset(); // (above the bars over the chamber's bottom, 1.23.2)
  ctx.save();
  ctx.strokeStyle = CHAMBER.text; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + px, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.moveTo(x + px, y - 4); ctx.lineTo(x + px, y + 4); ctx.stroke();
  ctx.font = '500 11px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = CHAMBER.text; ctx.textAlign = 'left';
  const lbl = len >= 10 ? fmtNum(len / 10, 3) + ' nm' : len >= 1 ? len + ' Å' : len >= 0.0099 ? +(len * 100).toPrecision(3) + ' pm' : +(len * 1e5).toPrecision(3) + ' fm';
  ctx.fillText(lbl, x + px + 8, y + 4);
  ctx.restore();
}

/* Particle under a screen point (within a few pixels). */
/* Where a photon or neutrino in flight (W.flights, W.rays) or an unstable particle (W.exo) is now, in world units. */
function lightHead(o, kind) {
  if (kind === 'exo') return o.dead ? null : [o.x, o.y];
  if (kind === 'flight') { const d = clamp((W.t - o.t0) * PHYS.C, 0, o.len), L = o.len || 1; if (W.t < o.t0) return null; return [o.x0 + (o.x1 - o.x0) * d / L, o.y0 + (o.y1 - o.y0) * d / L]; }
  const m = rayFrac(o); return [o.x0 + (o.x1 - o.x0) * m, o.y0 + (o.y1 - o.y0) * m];
}
/* The nearest photon, neutrino or unstable particle to a point on the screen, within extra pixels (for the Inspect tool). */
function lightHead3(o, kind) { // (3-D: where it is drawn, with its depth; lines without one lie at z = 0, as drawLight3 has them)
  if (kind === 'exo') return o.dead ? null : [o.x, o.y, o.z || 0];
  const z0 = o.z0 || 0, z1 = o.z1 === undefined ? z0 : o.z1;
  let m;
  if (kind === 'flight') { if (W.t < o.t0) return null; m = clamp((W.t - o.t0) * PHYS.C, 0, o.len) / (o.len || 1); } else m = rayFrac(o);
  return [o.x0 + (o.x1 - o.x0) * m, o.y0 + (o.y1 - o.y0) * m, z0 + (z1 - z0) * m];
}
function pickLight(px, py, extra = 10) {
  if (W.d3) { // (bug fix 8 after 1.25: in 3-D its head projected through the camera; it was not looked for at all)
    cam3Update(); const P = [0, 0, 0]; let best3 = null, b3 = extra * extra;
    const near = (o, kind) => { const h = lightHead3(o, kind); if (!h || !proj3(h[0], h[1], h[2], P)) return; const d2 = (P[0] - px) ** 2 + (P[1] - py) ** 2; if (d2 < b3) { b3 = d2; best3 = { kind, o }; } };
    for (const o of W.exo) if (!o.dead) near(o, 'exo');
    for (const f of W.flights) near(f, 'flight');
    for (const r of W.rays) if (!r.landed) near(r, 'ray');
    return best3;
  }
  const [wx, wy] = s2w(px, py); let best = null, bd = extra * extra;
  const consider = (o, kind) => { const h = lightHead(o, kind); if (!h) return; const dx = (h[0] - wx) * R.s, dy = (h[1] - wy) * R.s, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = { kind, o }; } };
  for (const o of W.exo) if (!o.dead) consider(o, 'exo');
  for (const f of W.flights) consider(f, 'flight');
  for (const r of W.rays) if (!r.landed) consider(r, 'ray');
  return best;
}
function pickAt(px, py, extra = 6) {
  if (W.d3) return pick3(px, py, extra); // (3-D: the nearest the camera of those under the pointer; view3d.js)
  const [wx, wy] = s2w(px, py);
  let best = null, bd = Infinity;
  for (const p of W.parts) {
    if (p.dead) continue;
    const rr = (p.k === NUC ? Math.max(p.rd, 0.2) : 0.15) * R.s + extra;
    const dx = (p.x - wx) * R.s, dy = (p.y - wy) * R.s, d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 < bd) { bd = d2; best = p; }
  }
  return best;
}
