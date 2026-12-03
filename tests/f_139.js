'use strict';
/* 1.39 (item 103, the owner, 2026-11-22: "add strange matter or dark matter or stuff like that based off of what's been
   found about it"; all four kinds chosen). found: X(3872), Tcc⁺, ⁶ΛΛHe and antihyperhydrogen-4 decay as listed, the
   books exact. wimp: recoils off nuclei at the coherent A² rate (xenon, not hydrogen), none in ultra-realistic. axion:
   turns into a photon in a magnetic field as sin²(gBL/2). slet: a strangelet swallows neutrons. mono: a monopole ionizes
   (68.5 β) and, in 3-D, a field along its axis speeds it up, the books kept. hypo: the others, and the labels.
   Run by t_features or alone: node tests/f_139.js [part …] */
const path = require('path');
const { load } = require(path.join(__dirname, 'load.js'));
const PARTS = {};
const big = (W) => { for (const k of ['w', 'tw']) W.box[k] = 120; for (const k of ['h', 'th']) W.box[k] = 70; if (W.d3) for (const k of ['d', 'td']) W.box[k] = 70; };
const BK = (X, W) => X.totalEnergy().total + W.ledger.bath - W.ledger.nuc;
const QB = (X, W) => { let q = 0, b = 0; for (const o of W.exo) if (!o.dead) { q += o.q; b += X.XP[o.sp].B || 0; } for (const p of W.parts) if (!p.dead && p.k === X.NUC) { const s = p.anti ? -1 : 1; q += s * p.Z - (p.ne || 0) * 0; b += s * (p.Z + p.N); } else if (!p.dead) q += p.k === X.ELEC ? -1 : 1; return [q, b]; };
PARTS.found = async (page, check) => {
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 4 }), W = X.W; (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build(); big(W);
    W.decayOn = false; W.gamma = 0;
    const res = {}; let bk = 0, cons = true;
    for (const sp of ['X3872', 'Tcc', 'Tccb', 'LL6He', 'ahy1_2', 'Ap']) {
      const seen = new Set();
      for (let i = 0; i < 30; i++) {
        W.exo.length = 0; W.parts.length = 0;
        const o = X.addExo(sp, 0, 0, 2e8, 1, 0, X.XP[sp].m, 0, 0);
        const [q0, b0] = QB(X, W), e0 = BK(X, W);
        if (d3) X.decayExo3(o); else X.decayExo(o);
        const [q1, b1] = QB(X, W); bk = Math.max(bk, Math.abs(BK(X, W) - e0)); if (q1 !== q0 || b1 !== b0) cons = false;
        seen.add(/→ (.*)$/.exec(o.fate || '') ? /→ (.*)$/.exec(o.fate)[1] : o.fate);
      }
      res[sp] = seen.size;
    }
    check(Object.values(res).every(n => n >= 1) && res.X3872 >= 3 && res.Tcc >= 2 && cons && bk < 1e-3, `1.39 ${d3 ? '3-D' : 'flat'}: X(3872), Tcc⁺, T̄cc⁻, ⁶ΛΛHe, anti-⁴ΛH and the X17 decay as listed (${Object.entries(res).map(([k, n]) => `${k} ${n} kinds`).join(', ')}), charge and baryon number kept, books to ${bk.toExponential(1)} eV`,
      `1.39 ${d3 ? '3-D' : 'flat'} decays: ${JSON.stringify(res)} kept ${cons} books ${bk}`);
  }
};
PARTS.wimp = async (page, check) => {
  // single passes through one nucleus: the chance per pass, and the recoil's books (a keV xenon ion then crashing through
  // a gas is the engine's ordinary ion physics, measured elsewhere)
  const pass = (el, A, ultra, boost, n) => {
    const X = load('all', { seed: 2 }), W = X.W; X.PRESETS.empty.build(); big(W); W.decayOn = false; W.gamma = 0; W.ultra = ultra; if (boost) X.DKM.boost = boost;
    let hits = 0, bk = 0, Tmax = 0;
    for (let k = 0; k < n; k++) {
      X.PRESETS.empty.build(); W.decayOn = false; W.gamma = 0; W.ultra = ultra;
      const tg = X.addAtom(el, 0, 0, { A }); tg.vx = tg.vy = 0; X.step(1e-9);
      const o = X.addExo('wimp', 3, 0.2, 1e4, 1, 0), e0 = BK(X, W), c0 = W.count.wimp || 0;
      X.wimpStep(o, -3, 0.2, 0);
      if ((W.count.wimp || 0) > c0) { hits++; Tmax = Math.max(Tmax, 0.5 * tg.m * (tg.vx * tg.vx + tg.vy * tg.vy)); }
      bk = Math.max(bk, Math.abs(BK(X, W) - e0));
    }
    const mA = X.nucMeV(54, 77), mu = 4e4 * mA / (4e4 + mA);
    return { f: hits / n, bk, Tmax, Tkin: 4 * mu * mu / (4e4 * mA) * 1e4 };
  };
  const mn = 938.92, mun = 4e4 * mn / (4e4 + mn), mA = 122000, mu = 4e4 * mA / (4e4 + mA);
  const Pxe = 2.2e-48 * 1e16 * 131 * 131 * (mu / mun) ** 2 * 1e23 / (Math.PI * 1.4 * 1.4);
  const xe = pass('Xe', 131, false, 0, 4000), h = pass('H', 1, false, 0, 4000), u = pass('Xe', 131, true, 0, 4000), all = pass('Xe', 131, false, 1e40, 60);
  check(Math.abs(xe.f - Pxe) < 4 * Math.sqrt(Pxe / 4000) && h.f === 0 && u.f === 0 && all.f === 1 && all.bk < 1e-6 && all.Tmax <= all.Tkin * 1.0001 && all.Tmax > 0.5 * all.Tkin,
    `1.39 a WIMP at LZ's limit (shown ×10²³) strikes a xenon nucleus it passes ${(100 * xe.f).toFixed(2)}% of the time (σ_A/πR²: ${(100 * Pxe).toFixed(2)}%), hydrogen ${h.f} (the coherent A²(μ_A/μ_n)²: 10⁷ times rarer), none in ultra-realistic; recoils up to ${(all.Tmax / 1e3).toFixed(2)} keV (kinematic limit ${(all.Tkin / 1e3).toFixed(2)} keV for 10 keV), books to ${all.bk.toExponential(1)} eV`,
    `1.39 wimp: Xe ${xe.f} vs ${Pxe}, H ${h.f}, ultra ${u.f}, forced ${all.f} bk ${all.bk} T ${all.Tmax}/${all.Tkin}`);
};
PARTS.axion = async (page, check) => {
  const X = load('all', { seed: 6 }), W = X.W; X.PRESETS.empty.build(); big(W); W.decayOn = false; W.gamma = 0;
  const B = 40, L = 60; W.Bz = B; let conv = 0, bk = 0; const N = 300, xs = [];
  for (let k = 0; k < N; k++) {
    W.exo.length = 0; const o = X.addExo('axion', -L / 2, 0, 1e4, 1, 0); const e0 = BK(X, W);
    for (let s = 0; s < 400 && !o.dead && o.x < L / 2; s++) X.step(0.002);
    if (o.dead && /photon/.test(o.fate || '')) { conv++; xs.push(o.x); }
    bk = Math.max(bk, Math.abs(BK(X, W) - e0));
  }
  const a = X.DKM.gAg * X.DKM.axBoost * B * L * X.DKM.axK, P = Math.sin(a) ** 2, f = conv / N;
  check(Math.abs(f - P) < 4 * Math.sqrt(P * (1 - P) / N) + 0.02 && bk < 1e-3, `1.39 an axion across ${L} Å of ${B} T turns into a photon ${(100 * f).toFixed(0)}% of the time, sin²(gBL/2) = ${(100 * P).toFixed(0)}% (g shown 10¹⁷× CAST's limit); books to ${bk.toExponential(1)} eV`,
    `1.39 axion: ${f} vs ${P} books ${bk}`);
};
PARTS.slet = async (page, check) => {
  const X = load('all', { seed: 8 }), W = X.W; X.PRESETS.empty.build(); big(W); W.decayOn = false; W.gamma = 0;
  for (let x = -20; x <= 20; x += 4) { const n = X.addNuc(0, 1, 0, x, 0, 0, 0); n.vx = n.vy = 0; }
  const o0 = X.addExo('slet', -25, 0, 1e8, 1, 0); const e0 = BK(X, W);
  for (let s = 0; s < 4000 && W.exo.some(o => !o.dead && o.sp === 'slet' && o.x < 24); s++) X.step(0.002);
  const sl = W.exo.find(o => !o.dead && o.sp === 'slet'), nLeft = W.parts.filter(p => !p.dead && p.Z === 0 && p.N === 1).length, bk = Math.abs(BK(X, W) - e0);
  check(sl && sl.A >= 25 && sl.q === 2 && W.count.slet >= 5 && bk < 1e-3, `1.39 a strangelet (A = 20) flies through a row of 11 neutrons and swallows ${W.count.slet}: A = ${sl && sl.A}, charge kept +${sl && sl.q}, ${nLeft} left; books to ${bk.toExponential(1)} eV`,
    `1.39 slet: A ${sl && sl.A} q ${sl && sl.q} eaten ${W.count.slet} books ${bk} (${o0.fate})`);
};
PARTS.mono = async (page, check) => {
  const X = load('all', { seed: 9 }), W = X.W; X.PRESETS.empty.build(); big(W); W.decayOn = false; W.gamma = 0;
  for (let x = -20; x <= 20; x += 4) for (let y = -4; y <= 4; y += 4) { const p = X.addAtom('Si', x, y); p.vx = p.vy = 0; }
  const o = X.addExo('mono', -25, 0, 5e9, 1, 0), K0 = o.KE, e0 = BK(X, W);
  for (let s = 0; s < 400 && !o.dead && o.x < 24; s++) X.step(0.05);
  const lost = K0 - o.KE, bk = Math.abs(BK(X, W) - e0), ion = W.count.ionize;
  // 3-D: along the field
  const Y = load('all', { seed: 9 }), V = Y.W; Y.PRESETS.d3empty.build(); big(V); let gain = 0, bk3 = 0, want = 0;
  if (V.d3) { V.decayOn = false; V.gamma = 0; V.Bz = 100; V.Bax3 = 'z'; const m = Y.addExo('mono', 0, 0, 1e6, 0, 0, undefined, -20, 1); const k0 = m.KE, z0 = m.z, b0 = BK(Y, V);
    for (let s = 0; s < 200 && !m.dead && m.z < 20; s++) Y.step(0.05);
    gain = m.KE - k0; want = 2.054 * 100 * (m.z - z0); bk3 = Math.abs(BK(Y, V) - b0); }
  check(lost > 500 && ion >= 5 && bk < 0.05 && (!V.d3 || (Math.abs(gain / want - 1) < 0.02 && bk3 < 0.05)), `1.39 a 5 GeV monopole through 40 Å of silicon loses ${X.fmtE(lost)} and frees ${ion} electrons (as a charge of 68.5β); in 3-D a 100 T field along its path gives ${Y.fmtE(gain)} over ${(want / 205.4).toFixed(1)} Å (gcB: ${Y.fmtE(want)}); books to ${Math.max(bk, bk3).toExponential(1)} eV`,
    `1.39 mono: lost ${lost} ion ${ion} bk ${bk}; 3-D gain ${gain} want ${want} bk ${bk3}`);
};
PARTS.hypo = async (page, check) => {
  const X = load('all', { seed: 1 }), W = X.W; X.PRESETS.empty.build(); big(W); W.decayOn = true; W.gamma = 0; W.warp = 1e9;
  for (let x = -20; x <= 20; x += 2.5) for (let y = -4; y <= 4; y += 2.5) { const p = X.addAtom('Pb', x, y); p.vx = p.vy = 0; p.fixed = true; }
  W.wall = 'open'; const s = X.addExo('Sx', -25, 0, 1e9, 1, 0); // (open walls: it leaves, 1.39.1)
  for (let k = 0; k < 400 && !s.dead && s.x < 24; k++) X.step(0.05);
  const grp = X.PCATS.find(g => g[0] === 'Hypothetical'), sps = grp ? grp[1].map(e => e.sp) : [];
  const names = sps.every(sp => /hypothetical/.test(X.XP_NAME[sp] || '')), kinds = sps.every(sp => X.madeKind({ t: 'x', sp }) === 'Hypothetical');
  const multi = ['X3872', 'Tcc'].every(sp => X.PCATS.find(g => g[0] === 'Multiquarks')[1].some(e => e.sp === sp));
  check(s.fate === 'left the chamber' && s.KE === 1e9 && sps.length === 17 && names && kinds && multi, `1.39 the sexaquark crosses 40 Å of lead untouched and leaves, stable; the Hypothetical menu holds 16 (7 in 1.39.0), each named "hypothetical" and listed so in Made here; the tetraquarks are under Multiquarks`,
    `1.39 hypo: Sx dead ${s.dead} KE ${s.KE}, ${sps}, names ${names} kinds ${kinds} multi ${multi}`);
};
PARTS.page = async (page, check) => {
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)), o = { cards: {} };
    loadPreset('empty'); setRunning(false);
    for (const sp of ['X3872', 'Tcc', 'LL6He', 'ahy1_2', 'wimp', 'axion', 'slet', 'mono', 'Sx', 'Ap']) {
      const x = fireSpec({ kind: 'exo', sp }, 0, 0, 1, 0, 1e6, false); if (!x) { o.cards[sp] = null; continue; }
      R.sel = null; R.selX = { kind: 'exo', o: x, t0: W.rt }; renderInspect(); await w(20);
      o.cards[sp] = $('tp-inspect').textContent; x.dead = true;
    }
    o.groups = PCATS.map(g => g[0]); o.bp = bpCats().map(c => [c[0], c[2].map(e => e.lab).join(' ')]);
    o.urls = ['wimp', 'axion', 'slet', 'mono', 'X3872', 'Ap'].map(sp => specWebURL({ kind: 'exo', sp }));
    return o;
  });
  const hyp = ['wimp', 'axion', 'slet', 'mono', 'Sx', 'Ap'].every(sp => r.cards[sp] && /hypothetical/.test(r.cards[sp]));
  const found = ['X3872', 'Tcc', 'LL6He', 'ahy1_2'].every(sp => r.cards[sp] && !/hypothetical/.test(r.cards[sp]));
  const rows = /LZ 2024/.test(r.cards.wimp) && /CAST 2024/.test(r.cards.axion) && /Baryon number A/.test(r.cards.slet) && /68\.5 e/.test(r.cards.mono) && /Both Λ bound by/.test(r.cards.LL6He);
  const bpH = r.bp.find(c => c[0] === 'Hypothetical'), urls = r.urls.every(u => /wikipedia\.org\/wiki\//.test(u || ''));
  check(hyp && found && rows && r.groups.includes('Hypothetical') && bpH && /strangelet/.test(bpH[1]) && urls, `1.39 page: each card says hypothetical or not as it is (WIMP, axion, strangelet, monopole, sexaquark, X17 / X(3872), Tcc⁺, ⁶ΛΛHe, anti-⁴ΛH), with its limit rows; a Hypothetical menu and picker group; i opens Wikipedia (${r.urls.map(u => decodeURIComponent(u.split('/wiki/')[1] || u)).join(', ')})`,
    `1.39 page: hyp ${hyp} found ${found} rows ${rows} groups ${r.groups} bp ${JSON.stringify(bpH)} urls ${r.urls} cards ${JSON.stringify(r.cards).slice(0, 600)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39 page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.menu = async (page, check) => { // (1.39.1: long labels ran over the names)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(() => ['Hypothetical', 'Multiquarks', 'Exotic', 'Leptons'].map(cat => {
    const ci = PCATS.findIndex(g => g[0] === cat); pmenuOpen(ci, document.querySelector(`[data-ci="${ci}"]`) || document.body); const m = $('pmenu');
    const rows = [...m.querySelectorAll('.pm-i:not(.more)')].map(b => { const l = b.querySelector('b').getBoundingClientRect(), n = b.querySelector('span:last-child').getBoundingClientRect(); return [l.right <= n.left + 0.5, Math.round(n.left), Math.round(l.height)]; });
    pmenuClose(); return [cat, rows.every(x => x[0]), new Set(rows.map(x => x[1])).size, Math.max(...rows.map(x => x[2]))];
  }));
  check(r.every(x => x[1] && x[2] === 1 && x[3] < 24), `1.39.1 in the particle menus (${r.map(x => x[0]).join(', ')}) no label runs into its name or wraps, and the names line up`, `1.39.1 menu: ${JSON.stringify(r)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.1 menu errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.walls = async (page, check) => { // (1.39.1: the soft walls' quick test uses the largest drawn radius, not a tenth of the box)
  // the same pushes as the old test gives (every atom within a tenth of the box looked up), force for force and in
  // sum, flat and in 3-D, with small and big atoms and ions at and past every wall; and no nucleus is drawn larger than
  // the radius the test relies on, in any of the setups
  const res = [];
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 11 }), W = X.W, S = X.S; (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build();
    for (const k of ['w', 'tw']) W.box[k] = 80; for (const k of ['h', 'th']) W.box[k] = 50; if (d3) for (const k of ['d', 'td']) W.box[k] = 44;
    const hw = 40, hh = 25, hd = 22, syms = ['H', 'He', 'O', 'Ar', 'Cs', 'Xe', 'Na', 'Cl', 'Fr', 'U'];
    for (let i = 0; i < 400; i++) { // (a third well inside, the rest in a band from 3 Å inside the wall line to 1.5 Å past it)
      const edge = () => (Math.random() < 0.5 ? -1 : 1), band = (h) => edge() * (h - 3 + 4.5 * Math.random()), inside = (h) => (Math.random() - 0.5) * 1.6 * h, pick = (h) => (Math.random() < 0.6 ? band(h) : inside(h));
      const o = { T: 300 }; if (i % 7 === 0) o.charge = i % 14 === 0 ? 1 : -1; if (d3) o.z = pick(hd);
      X.addAtom(syms[i % syms.length], pick(hw), pick(hh), o);
    }
    X.forcesNoEvents(); // (the lists the walls walk)
    const mdI = X._mdI, nmd = X._nmd, n = S.hi, rdMax = Math.max(...W.parts.map((p) => p.rd));
    const old = () => { // (the test as it was before 1.39.1)
      const R0 = 0.1 * (d3 ? Math.min(W.box.w, W.box.h, W.box.d) : Math.min(W.box.w, W.box.h)); let fs = 0, slow = 0;
      for (let q = 0; q < nmd; q++) {
        const i = mdI[q], x = S.x[i], y = S.y[i], z = d3 ? S.z[i] : 0;
        if (x <= hw - R0 && x >= R0 - hw && y <= hh - R0 && y >= R0 - hh && (!d3 || (z <= hd - R0 && z >= R0 - hd))) continue;
        if (S.k[i] !== X.NUC) continue;
        slow++;
        const k = 30 * Math.min(1, S.m[i]), r = X.wallIn(S.obj[i]), w = hw - r, h = hh - r, dd = hd - r;
        if (!d3 && x <= w && x >= -w && y <= h && y >= -h) continue;
        if (x > w) { S.fx[i] -= k * (x - w); fs += k * (x - w); } else if (x < -w) { S.fx[i] += k * (-w - x); fs += k * (-w - x); }
        if (y > h) { S.fy[i] -= k * (y - h); fs += k * (y - h); } else if (y < -h) { S.fy[i] += k * (-h - y); fs += k * (-h - y); }
        if (d3) { if (z > dd) { S.fz[i] -= k * (z - dd); fs += k * (z - dd); } else if (z < -dd) { S.fz[i] += k * (-dd - z); fs += k * (-dd - z); } }
      }
      return { fs, slow };
    };
    const zero = () => { S.fx.fill(0, 0, n); S.fy.fill(0, 0, n); if (d3) S.fz.fill(0, 0, n); }, copy = () => [S.fx.slice(0, n), S.fy.slice(0, n), d3 ? S.fz.slice(0, n) : null];
    zero(); const o = old(), A = copy();
    zero(); if (d3) X.softWalls3(mdI, nmd, hw, hh, hd); else X.softWalls(mdI, nmd, hw, hh); const B = copy(), fsNew = X._wallFs;
    let same = true, pushed = 0; for (let i = 0; i < n; i++) { if (!Object.is(A[0][i], B[0][i]) || !Object.is(A[1][i], B[1][i]) || (d3 && !Object.is(A[2][i], B[2][i]))) same = false; if (B[0][i] !== 0 || B[1][i] !== 0 || (d3 && B[2][i] !== 0)) pushed++; }
    res.push({ d3, same, sum: Object.is(o.fs, fsNew), pushed, slow: o.slow, rdMax, bound: X._rdMax });
  }
  let over = ''; { const X = load('all', { seed: 5 }); for (const k of Object.keys(X.PRESETS)) { try { X.PRESETS[k].build(); } catch (e) { continue; } for (const p of X.W.parts) if (p.k === X.NUC && p.rd > X._rdMax) over += ` ${k}:${p.Z}`; } }
  check(res.every((r) => r.same && r.sum && r.pushed > 100 && r.bound >= r.rdMax && r.bound < 3) && !over,
    `1.39.1 soft walls: the quick test on the largest drawn radius (${res[0].bound.toFixed(2)} Å here) pushes the same ${res[0].pushed} flat and ${res[1].pushed} 3-D atoms with the same forces and sum as looking up all ${res[0].slow} and ${res[1].slow} near the walls; no nucleus in any setup is drawn larger`,
    `1.39.1 soft walls: ${JSON.stringify(res)} larger than the bound:${over || ' none'}`);
};
PARTS.seed = async (page, check) => { // (1.39.1: the benchmark's worlds are the same in every run)
  // rndUse puts the benchmark's seeded source under the engine's random numbers; with the bath's seed, the step size and
  // the clock's carry set as the benchmark sets them, the same world built three times on one engine (another world run
  // in between) steps to the same positions and velocities, to the bit: salt, liquid water, and water with 40 molecules
  // ionized. Without rndUse the engine keeps the source it had when it loaded.
  const { seeded } = require(path.join(__dirname, 'load.js'));
  const X = load('all', { seed: 3 }), S = X.S;
  const hash = () => { let h = 0x811c9dc5; for (const a of [S.x, S.y, S.vx, S.vy]) { const u = new Uint32Array(a.buffer, a.byteOffset, 2 * S.hi); for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 0x01000193); } } return (h >>> 0).toString(16); };
  const world = (which, steps) => {
    const g = seeded(12), realR = Math.random; Math.random = g; const was = X.rndUse(g);
    if (which === 'ion') { X.PRESETS.water.build(); X.settleOverlaps(); const Os = X.W.parts.filter((p) => p.Z === 8); for (let i = 0; i < 40; i++) X.userIonize(Os[i]); } else { X.PRESETS[which].build(); X.settleOverlaps(); }
    const W = X.W; W.decayOn = false; W.bathSeed = 0x5eed1234; W.dt = 0; W.vmax = 0; W.amax = 0; W.tc = 0;
    for (let i = 0; i < steps; i++) { if (W.fSpawn !== W.spawned) { X.forcesNoEvents(); W.fSpawn = W.spawned; } W.dt = X.chooseDt(); X.step(W.dt); }
    const h = hash(); X.rndUse(was); Math.random = realR; return h;
  };
  const out = {};
  for (const which of ['salt', 'water', 'ion']) {
    const a = world(which, 60); X.PRESETS.argon.build(); for (let i = 0; i < 23; i++) { X.W.dt = X.chooseDt(); X.step(X.W.dt); }
    out[which] = [a, world(which, 60), world(which, 60)];
  }
  const u1 = X.rnd(), g2 = seeded(77), was = X.rndUse(g2), v = X.rnd(), w = seeded(77)(); X.rndUse(was); const u2 = X.rnd();
  check(Object.values(out).every((h) => h[0] === h[1] && h[1] === h[2]) && v === w && u1 !== u2,
    `1.39.1 the benchmark's seeding: salt, water and ionized water built three times on one engine step to the same state (${Object.values(out).map((h) => h[0]).join(', ')}); the engine draws from the source rndUse gives it and goes back to its own`,
    `1.39.1 seeding: ${JSON.stringify(out)} rnd ${v} ${w}`);
};
PARTS.layout = async (page, check) => { // (1.39.1: the big shared arrays no longer all start at the same place in a page)
  // every Float64 array of the store starts on a cache-line boundary and at its own offset within a 4 KB page (they all
  // sat at one offset, the same cache set for one atom's entries in every array), still after the store has grown to
  // 32,768 slots; the kernels are still in use (the memory did not fill) and a small array is not padded
  const X = load('all', { seed: 4 }), S = X.S, F = ['x', 'y', 'vx', 'vy', 'fx', 'fy', 'gx', 'gy', 'ox', 'oy', 'm', 'im', 'q', 'qp', 'ljR', 'ljS'];
  const where = () => F.map((k) => S[k].byteOffset & 4095);
  const top0 = X.WK.top; X.shArray(Float64Array, 16); const small = X.WK.top - top0;
  X.storeGrow(32768);
  const w = where(), distinct = new Set(w).size, lined = w.every((v) => v % 64 === 0);
  X.PRESETS.water.build(); for (let i = 0; i < 20; i++) { X.W.dt = X.chooseDt(); X.step(X.W.dt); }
  check(X.WK.on && lined && distinct === F.length && small === 128 && S.size === 32768 && X.wasmReady(),
    `1.39.1 layout: the store's ${F.length} hottest arrays start at ${distinct} different places in a page, each on a cache line; a 16-number array takes its 128 bytes; the WebAssembly kernels run`,
    `1.39.1 layout: ${JSON.stringify({ w, distinct, lined, small, on: X.WK.on, size: S.size })}`);
};
PARTS.leppairs = async (page, check) => { // (1.39.1: the free leptons' pairs found through cells, not every pair)
  // flLepPairs must give the list the plain way gave, pair for pair in the same order: flat and 3-D; closed, open and
  // periodic walls; a few leptons (the plain way still) and many (cells), in a clump, spread out, all at one place and
  // over a box so wide the cells are capped; some of them fast (not in the list).
  const X = load('all', { seed: 5 }), S = X.S, out = [];
  let allOk = true, pairs = 0;
  for (const [d3, wall, n, bw, clump] of [[false, 'reflect', 40, 200, 30], [false, 'reflect', 900, 300, 20], [true, 'reflect', 900, 240, 24], [false, 'wrap', 500, 120, 30], [true, 'wrap', 300, 80, 20], [true, 'open', 700, 200, 0.001], [false, 'reflect', 800, 6000, 400], [true, 'reflect', 800, 5000, 30]]) {
    (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build(); const W = X.W;
    for (const k of ['w', 'tw']) W.box[k] = bw; for (const k of ['h', 'th']) W.box[k] = bw * 0.7; if (d3) for (const k of ['d', 'td']) W.box[k] = bw * 0.6;
    W.wall = wall; W.gamma = 0;
    const bh = W.box.h, bd = d3 ? W.box.d : 0;
    for (let i = 0; i < 20; i++) X.addAtom('Ar', (X.rnd() - 0.5) * bw * 0.8, (X.rnd() - 0.5) * bh * 0.8, d3 ? { T: 300, z: (X.rnd() - 0.5) * bd * 0.8 } : { T: 300 });
    const made = [];
    for (let i = 0; i < n; i++) { const mid = i % 2 === 0, sp = (v) => (X.rnd() - 0.5) * (mid ? clump : v * 0.9);
      made.push(d3 ? X.addLepton(i % 7 ? X.ELEC : X.POS, sp(bw), sp(bh), 0.01 * X.rnd(), 0.01 * X.rnd(), sp(bd), 0) : X.addLepton(i % 7 ? X.ELEC : X.POS, sp(bw), sp(bh), 0.01 * X.rnd(), 0.01 * X.rnd())); }
    X.forcesNoEvents();
    for (let i = 0; i < made.length; i += 13) if (made[i] && !made[i].dead) made[i].fast = true; // (turned fast since the lists were made: isLepMD leaves them out)
    X.flBuild();
    const FL = X.FL, got = []; for (let k = 0; k < FL.nl; k++) got.push(FL.li[k] * 65536 + FL.lj[k]);
    const idx = X._mdLI, nL = X._nmdL, want = [], md = (i) => S.dead[i] === 0 && S.fast[i] === 0 && S.rad[i] === 0, wrap = wall === 'wrap', hw = bw / 2, hh = bh / 2, hd = bd / 2, R2 = X.RLF2;
    for (let q = 0; q < nL; q++) { const L = idx[q]; if (!md(L)) continue;
      for (let q2 = q + 1; q2 < nL; q2++) { const M = idx[q2]; if (!md(M)) continue;
        let dx = S.x[M] - S.x[L], dy = S.y[M] - S.y[L], dz = d3 ? S.z[M] - S.z[L] : 0;
        if (wrap) { if (dx > hw) dx -= bw; else if (dx < -hw) dx += bw; if (dy > hh) dy -= bh; else if (dy < -hh) dy += bh; if (d3) { if (dz > hd) dz -= bd; else if (dz < -hd) dz += bd; } }
        if ((d3 ? dx * dx + dy * dy + dz * dz : dx * dx + dy * dy) < R2) want.push(L * 65536 + M); } }
    const same = got.length === want.length && got.every((v, k) => v === want[k]);
    if (!same || !want.length) allOk = false; pairs += want.length;
    out.push(`${d3 ? '3-D' : 'flat'} ${wall} ${nL} leptons: ${want.length} pairs${same ? '' : ' DIFFERENT (' + got.length + ')'}`);
  }
  check(allOk, `1.39.1 the free leptons' pair list through cells is the plain way's list, pair for pair in its order: ${out.join('; ')}`, `1.39.1 lepton pairs: ${out.join('; ')}`);
};
PARTS.localphi = async (page, check) => { // (1.39.1: lepLocalPhi from the store's arrays)
  // the same number to the bit as the sum through the particles' getters and minImg, for every free electron against
  // some atom: flat and 3-D, closed and periodic, with antimatter, the dead and a nucleus in radiation flight among them
  const X = load('all', { seed: 6 }), out = []; let ok = true, n = 0, nonzero = 0;
  const old = (L, A) => { let u = 0; const W = X.W, d3 = W.d3;
    for (const p of W.parts) { if (p.dead || p === L || p === A || p.rad) continue;
      const q = p.k === X.NUC ? (p.anti ? -p.q : p.q) : p.q; if (!q) continue;
      const m = X.minImg(p.x - L.x, p.y - L.y, d3 ? p.z - L.z : 0), dx = m[0], dy = m[1], dz = d3 ? m[2] : 0, r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > 64) continue;
      u += X.PHYS.KE * L.q * q / Math.sqrt(r2 + (p.k === X.NUC ? p.sEN || 0 : 0.0016)); }
    return Math.min(0, u); };
  for (const [d3, wall] of [[false, 'reflect'], [true, 'reflect'], [false, 'wrap'], [true, 'wrap']]) {
    (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build(); const W = X.W;
    for (const k of ['w', 'tw']) W.box[k] = 40; for (const k of ['h', 'th']) W.box[k] = 30; if (d3) for (const k of ['d', 'td']) W.box[k] = 30;
    W.wall = wall; W.gamma = 0;
    const at = (v) => (X.rnd() - 0.5) * v, atoms = [];
    for (let i = 0; i < 60; i++) atoms.push(X.addAtom(['O', 'Na', 'Ar', 'C'][i % 4], at(36), at(26), d3 ? { T: 300, z: at(26) } : { T: 300 }));
    for (let i = 0; i < 30; i++) X.userIonize(atoms[i]);
    for (let i = 0; i < 80; i++) { if (d3) X.addLepton(i % 5 ? X.ELEC : X.POS, at(36), at(26), 0.01, 0, at(26), 0); else X.addLepton(i % 5 ? X.ELEC : X.POS, at(36), at(26), 0.01, 0); }
    atoms[31].anti = true; atoms[32].rad = true; atoms[33].dead = true;
    const leps = W.parts.filter((p) => !p.dead && p.k !== X.NUC);
    for (let i = 0; i < leps.length; i++) { const A = atoms[(i * 7) % 30], a = X.lepLocalPhi(leps[i], A), b = old(leps[i], A); n++; if (a !== 0) nonzero++; if (!Object.is(a, b)) ok = false; }
    out.push(`${d3 ? '3-D' : 'flat'} ${wall}`);
  }
  check(ok && nonzero > 40, `1.39.1 lepLocalPhi from the store is the old sum to the bit: ${n} leptons (${nonzero} in a well) in ${out.join(', ')}`, `1.39.1 lepLocalPhi differs from the old sum (${n} tried, ${nonzero} nonzero)`);
};
PARTS.segturned = async (page, check) => { // (1.39.1: segTargets3 after a flag change uses the grid, not every particle)
  // 3-D, 300 atoms. After the lists are made some nuclei turn fast and are carried far from their cells, one dies and
  // one is made: every particle used to be tested then. The grid (built again because a flag changed) with the side
  // lists must find what testing every particle finds, for segments through the box and through the moved nuclei's new
  // places. It fails if the grid stops being rebuilt on a flag change.
  const X = load('all', { seed: 7 }), S = X.S; X.PRESETS.d3empty.build(); const W = X.W;
  for (const k of ['w', 'tw']) W.box[k] = 90; for (const k of ['h', 'th']) W.box[k] = 80; for (const k of ['d', 'td']) W.box[k] = 80; W.gamma = 0;
  const at = (v) => (X.rnd() - 0.5) * v, atoms = [];
  for (let i = 0; i < 300; i++) atoms.push(X.addAtom(['O', 'Ar', 'C'][i % 3], at(80), at(70), { T: 300, z: at(70) }));
  X.forcesNoEvents();
  const g0 = X._flagGen === X._flagGenForces;
  const late = X.addAtom('Ne', 3, 3, { T: 300, z: 3 });
  X.gridEnsure(); // (the grid as it stands when the nuclei turn: they stay in their old cells)
  const moved = []; for (let i = 0; i < 300; i += 11) { const p = atoms[i]; p.fast = true; p.x = at(80); p.y = at(70); p.z = at(70); moved.push(p); }
  atoms[5].dead = true;
  const brute = (x0, y0, z0, x1, y1, z1, R) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L2 = dx * dx + dy * dy + dz * dz, h = [];
    for (const p of W.parts) { if (p.dead || p.k !== X.NUC) continue; const px = p.x - x0, py = p.y - y0, pz = p.z - z0, t = (px * dx + py * dy + pz * dz) / L2; if (t < 0 || t >= 1) continue;
      const ex = px - t * dx, ey = py - t * dy, ez = pz - t * dz, b2 = ex * ex + ey * ey + ez * ez; if (b2 < R * R) h.push([t, p.id, Math.sqrt(b2)]); }
    return h.sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
  let ok = true, hits = 0, onMoved = 0, n = 0;
  const tryIt = (x0, y0, z0, x1, y1, z1, R) => { const got = X.segTargets3(x0, y0, z0, x1, y1, z1, R, (t) => t.k === X.NUC).map((h) => [h[0], h[1].id, h[2]]), want = brute(x0, y0, z0, x1, y1, z1, R); n++; hits += want.length;
    if (got.length !== want.length || !got.every((h, k) => h[0] === want[k][0] && h[1] === want[k][1] && h[2] === want[k][2])) ok = false;
    return want; };
  for (let i = 0; i < 300; i++) tryIt(at(80), at(70), at(70), at(80), at(70), at(70), 1 + 2 * X.rnd());
  for (const p of moved.concat([late])) { const w = tryIt(p.x - 4, p.y - 0.2, p.z + 0.1, p.x + 4, p.y + 0.2, p.z - 0.1, 1.5); if (w.some((h) => h[1] === p.id)) onMoved++; }
  check(g0 && X._flagGen !== X._flagGenForces && ok && onMoved === moved.length + 1 && hits > 100,
    `1.39.1 segTargets3 after nuclei turned fast, one died and one was made: the grid and the side lists find what every particle tested finds (${n} segments, ${hits} hits, all ${onMoved} moved or new nuclei found at their new places)`,
    `1.39.1 segTargets3 after a flag change: same ${ok}, moved found ${onMoved} of ${moved.length + 1}, hits ${hits}, flags ${g0}`);
};
PARTS.benchids = async (page, check) => { // (1.39.1: a benchmark world's ids start at the same place in the 360 cycle)
  // the crowd built and stepped after two different pasts (the count of ids 1 and somewhere odd) is the same world to the
  // bit with benchIds, no id is given twice (the count only goes up), and it starts at 1 over a multiple of 360
  const { seeded } = require(path.join(__dirname, 'load.js'));
  const X = load('all', { seed: 8 }), S = X.S, starts = [], hs = [];
  const hash = () => { let h = 0x811c9dc5; const f = new Float64Array(1), u = new Uint32Array(f.buffer); for (const p of X.W.parts) { if (p.dead) continue; for (const v of [p.x, p.y, p.vx, p.vy]) { f[0] = v; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); } } return (h >>> 0).toString(16) + '/' + X.W.parts.length; };
  let up = true;
  for (const past of [0, 1, 2]) {
    if (past) { X.PRESETS.water.build(); for (let i = 0; i < 7 * past; i++) X.addAtom('Ar', i, 0, { T: 300 }); for (let i = 0; i < 9; i++) { X.W.dt = X.chooseDt(); X.step(X.W.dt); } }
    const before = X.W.nextId, g = seeded(12), realR = Math.random; Math.random = g; const was = X.rndUse(g);
    X.benchIds(); starts.push(X.W.nextId); if (X.W.nextId < before) up = false;
    X.benchDebris(false, 400); const W = X.W; W.decayOn = false; W.bathSeed = 0x5eed1234; W.dt = 0; W.vmax = 0; W.amax = 0; W.tc = 0;
    for (let i = 0; i < 25; i++) { if (W.fSpawn !== W.spawned) { X.forcesNoEvents(); W.fSpawn = W.spawned; } W.dt = X.chooseDt(); X.step(W.dt); }
    hs.push(hash()); X.rndUse(was); Math.random = realR;
  }
  check(up && starts.every((s) => s % 360 === 1) && starts[1] > starts[0] && starts[2] > starts[1] && hs[0] === hs[1] && hs[1] === hs[2],
    `1.39.1 the benchmark's crowd is the same world after any past: ids from ${starts.join(', ')} (never one given twice), 25 steps to ${hs[0]} each time`,
    `1.39.1 benchmark ids: starts ${starts.join(', ')}, hashes ${hs.join(', ')}, count only up ${up}`);
};
PARTS.cliplines = async (page, check) => { // (1.39.1: dashed lines cut to the view before they are drawn)
  // clipLine: a line wholly in view comes back as it is; one wholly outside gives false; one through the view comes
  // back as a piece of the same line, inside the view and its 16 px margin (and up to one round of dashes before it),
  // starting a whole number of dash rounds from the true start; a million-pixel line comes back no longer than the
  // view's diagonal and a little. Then the 3-D view itself: 60 dashed rays through a box seen from inside it, and the
  // dashed lines handed to the canvas in one frame add up to less than 40 screens' width, not millions of pixels.
  const X = load('all', { seed: 9 }), R = X.R; R.w = 1600; R.h = 900;
  const C = X._cl; let ok = true, n = 0, kept = 0, out = 0, longest = 0; const why = [];
  const bad = (m) => { ok = false; if (why.length < 3) why.push(m); };
  if (!X.clipLine(10, 10, 500, 400, 10) || C[0] !== 10 || C[1] !== 10 || C[2] !== 500 || C[3] !== 400) bad('a line in view changed');
  if (X.clipLine(-500, -50, 3000, -40, 10) || X.clipLine(5000, 0, 6000, 900, 0) || X.clipLine(NaN, 0, 5, 5, 0) || X.clipLine(0, 0, Infinity, 5, 6)) bad('a line out of view, or not a number, was kept');
  for (let i = 0; i < 4000; i++) {
    const big = i % 2 ? 2e6 : 5000, x0 = (X.rnd() - 0.5) * big, y0 = (X.rnd() - 0.5) * big, x1 = (X.rnd() - 0.5) * big, y1 = (X.rnd() - 0.5) * big, per = [0, 6, 10, 11][i % 4];
    n++;
    if (!X.clipLine(x0, y0, x1, y1, per)) { out++; continue; }
    kept++;
    const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, a = (C[0] - x0) * ux + (C[1] - y0) * uy, b = (C[2] - x0) * ux + (C[3] - y0) * uy, tol = 1e-6 * (1 + len);
    const off = (px, py) => Math.abs((px - x0) * uy - (py - y0) * ux); // distance from the true line
    if (off(C[0], C[1]) > tol || off(C[2], C[3]) > tol) bad('off the line');
    if (a < -tol || b > len + tol || a > b + tol) bad('outside the true ends');
    const m = 16 + (per || 0) + 1e-3 * (1 + len / 1e4);
    for (const [px, py] of [[C[0], C[1]], [C[2], C[3]]]) if (px < -m || px > R.w + m || py < -m || py > R.h + m) bad(`outside the view: ${px.toFixed(1)}, ${py.toFixed(1)}`);
    if (per && a > tol) { const k = a / per; if (Math.abs(k - Math.round(k)) > 1e-4 * (1 + len / 1e4)) bad(`dash phase: ${a} of ${per}`); }
    longest = Math.max(longest, b - a);
  }
  // the 3-D view: what one frame hands to the canvas with a dash set
  X.PRESETS.d3empty.build(); const W = X.W; for (const k of ['w', 'tw']) W.box[k] = 360; for (const k of ['h', 'th', 'd', 'td']) W.box[k] = 240; W.wall = 'open';
  for (let i = 0; i < 60; i++) { const th = X.rnd() * 6.283, ph = (X.rnd() - 0.5) * 2; W.rays.push({ x0: (X.rnd() - 0.5) * 20, y0: (X.rnd() - 0.5) * 20, z0: (X.rnd() - 0.5) * 20, x1: 170 * Math.cos(th), y1: 110 * Math.sin(th), z1: 110 * ph, c: [255, 255, 255], E: 511000, nu: true, landed: true }); } // (neutrinos' rays: dashed, and no glow sprite, which needs a real canvas)
  X.cam3Fit(); const d0 = R.cam3.dist; R.cam3.dist = d0 * 0.06; X.cam3Update();
  let dashed = 0, dashOn = false, lx = 0, ly = 0, lines = 0;
  const ctx = new Proxy({}, { get: (t, k) => k === 'setLineDash' ? (d) => { dashOn = d.length > 0; } : k === 'moveTo' ? (x, y) => { lx = x; ly = y; } : k === 'lineTo' ? (x, y) => { if (dashOn) { dashed += Math.hypot(x - lx, y - ly); lines++; } lx = x; ly = y; } : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  let drew = true; try { X.drawBox3(ctx, false); X.drawBox3(ctx, true); X.drawLight3(ctx, 0); } catch (e) { drew = false; why.push('drawing threw: ' + e.message); }
  check(ok && drew && kept > 300 && out > 300 && longest < Math.hypot(R.w, R.h) + 60 && lines >= 40 && dashed < 40 * R.w,
    `1.39.1 dashed lines are cut to the view: ${kept} of ${n} random lines kept, on their line, in the view, in step with their dashes, none longer than ${longest.toFixed(0)} px; 60 dashed rays and the box's edges from inside an open 3-D box: ${lines} dashed lines, ${Math.round(dashed).toLocaleString('en-US')} px in all`,
    `1.39.1 clipLine: ${why.join('; ') || 'counts'} (kept ${kept}, out ${out}, longest ${longest.toFixed(0)}, 3-D dashed lines ${lines}, ${Math.round(dashed)} px, drew ${drew})`);
};
PARTS.tile = async (page, check) => { // (1.39.1: "monopole" ran far out of the card's symbol tile)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    loadPreset('empty'); setRunning(false); showTab('inspect'); const out = [];
    for (const sp of ['mono', 'slet', 'LL6He', 'Ap', 'Tcc', 'Sxb', 'X3872', 'Pcs4338', 'wimp']) {
      const x = fireSpec({ kind: 'exo', sp }, 0, 0, 1, 0, 1e6, false); R.sel = null; R.selX = { kind: 'exo', o: x, t0: W.rt }; renderInspect();
      await new Promise(res => setTimeout(res, 30));
      const t = document.querySelector('#tp-inspect .tilebox'), sEl = t && t.querySelector('.s');
      out.push([sp, sEl ? sEl.scrollWidth <= t.clientWidth : false, sEl ? parseFloat(getComputedStyle(sEl).fontSize) : 0]); x.dead = true;
    }
    return out;
  });
  check(r.every(x => x[1] && x[2] >= 9) && r.find(x => x[0] === 'wimp')[2] === 30, `1.39.1 every card's symbol fits its tile (${r.map(x => `${x[0]} ${x[2]} px`).join(', ')}); short ones keep 30 px`, `1.39.1 tile: ${JSON.stringify(r)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.1 tile errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.kept = async (page, check) => { // (1.39.1 item 105: kept in the box unless its walls are open)
  const res = {};
  for (const d3 of [false, true]) for (const wall of ['reflect', 'wrap', 'open']) {
    const X = load('all', { seed: 3 }), W = X.W; (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build(); W.decayOn = false; W.gamma = 0; W.wall = wall;
    const os = ['axion', 'wimp', 'slet', 'mono', 'Sx'].map(sp => X.addExo(sp, 0, 0, 1e6, 0.6, 0.8, undefined, 0, 0));
    let inside = true, maxDt = 0; const t0 = W.t, r0 = Date.now();
    for (let f = 0; f < 120; f++) { X.simFrame(1 / 60, 50); maxDt = Math.max(maxDt, W.dt);
      for (const o of os) if (!o.dead && (Math.abs(o.x) > W.box.w / 2 + 1e-6 || Math.abs(o.y) > W.box.h / 2 + 1e-6 || (d3 && Math.abs(o.z) > W.box.d / 2 + 1e-6))) inside = false; }
    res[(d3 ? '3-D ' : '') + wall] = { alive: os.filter(o => !o.dead).length, inside, tu: +(W.t - t0).toFixed(1), ms: Date.now() - r0 };
  }
  const closed = Object.entries(res).filter(([k]) => !/open/.test(k)), open = Object.entries(res).filter(([k]) => /open/.test(k));
  check(closed.every(([, r]) => r.alive === 5 && r.inside && r.tu > 170) && open.every(([, r]) => r.alive === 0), `1.39.1 an axion, a WIMP, a strangelet, a monopole and a sexaquark stay in a reflecting or wrapping box, flat and 3-D, for 2 s, and the world runs at full speed (${closed.map(([k, r]) => `${k} ${r.tu} tu, ${r.ms} ms`).join('; ')}); with open walls all leave`,
    `1.39.1 kept: ${JSON.stringify(res)}`);
  // the axion's conversion along its zigzag: the same sin²(gBL/2), L its whole path
  const X = load('all', { seed: 6 }), W = X.W; X.PRESETS.empty.build(); W.decayOn = false; W.gamma = 0; W.Bz = 0.5; W.wall = 'reflect';
  let conv = 0, Ls = []; const N = 200;
  for (let k = 0; k < N; k++) { W.exo.length = 0; const o = X.addExo('axion', 0, 0, 1e4, 0.6, 0.8); for (let s = 0; s < 20 && !o.dead; s++) X.step(0.01); if (o.dead) conv++; }
  const L = 20 * 0.01 * X.PHYS.C, a = X.DKM.gAg * X.DKM.axBoost * 0.5 * L * X.DKM.axK, P = Math.sin(a) ** 2;
  check(Math.abs(conv / N - P) < 4 * Math.sqrt(P * (1 - P) / N) + 0.02, `1.39.1 an axion bouncing in a 0.5 T box for ${L.toFixed(0)} Å of path turns into a photon ${(100 * conv / N).toFixed(0)}% of the time (sin²(gBL/2): ${(100 * P).toFixed(0)}%)`, `1.39.1 kept axion: ${conv / N} vs ${P}`);
};
PARTS.inside = async (page, check) => { // (1.39.1 item 104: a particle view and an Inside close-up for the new particles)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    loadPreset('empty'); setRunning(false); showTab('inspect'); if (R.view.bohr !== 'nuc') toggleParticleView(); R.s = 200;
    const out = {}, cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    for (const sp of ['slet', 'Sx', 'X3872', 'Tcc', 'Pc4312', 'dstar', 'LL6He', 'ahy1_2', 'mono', 'wimp', 'axion', 'Ap']) {
      W.exo.length = 0; const o = fireSpec({ kind: 'exo', sp }, 0, 0, 1, 0, 1e-3, false); o.KE = 0; o.v = 0; o.stop = true;
      R.sel = null; R.selX = { kind: 'exo', o, t0: W.rt }; renderInspect(); await new Promise(res => setTimeout(res, 30));
      const h = [...document.querySelectorAll('#tp-inspect section')].find(e => /^Inside/.test((e.querySelector('h3') || {}).textContent || ''));
      out[sp] = { view: exoInside(ctx, o, 50, 50, XP[sp].col, '#ffffff'), head: h ? h.querySelector('h3').textContent : '', note: h ? h.textContent : '', n: QV.qs ? QV.qs.length : 0,
        cols: QV.qs ? [0, 1, 2].map(c => QV.qs.filter(q => !q.anti && q.col === c).length - QV.qs.filter(q => q.anti && q.col === c).length) : [] };
      if (h) out[sp].n = QV.qs.length;
    }
    return out;
  });
  const lep = Object.entries(r).filter(([, v]) => /lepton/.test(v.note)).map(([k]) => k), noView = Object.entries(r).filter(([, v]) => !(v.view > 0)).map(([k]) => k);
  const quark = ['slet', 'Sx', 'X3872', 'Tcc', 'Pc4312', 'dstar'].every(k => /quarks and gluons/.test(r[k].head) && !/a quark and an antiquark/.test(r[k].note));
  const neutral = ['Sx', 'X3872', 'Tcc', 'Pc4312', 'dstar'].every(k => r[k].cols.every((c, i, a) => c === a[0])); // (colourless: as many of each colour, net of anticolours)
  const sl = r.slet.n === 60 && /22 up, 19 down, 19 strange/.test(r.slet.note), fund = ['mono', 'wimp', 'axion', 'Ap'].every(k => /Hypothetical/.test(r[k].note)) && /’t Hooft/.test(r.mono.note);
  const hyN = !r.LL6He.head && !r.ahy1_2.head;
  check(!lep.length && !noView.length && quark && neutral && sl && fund && hyN, `1.39.1 the particle view draws every new particle (a strangelet's 60 quarks, the compact sexaquark, the tetraquarks as two mesons, ⁶ΛΛHe's two Λ, the antihypernucleus, the monopole's field lines); Inside shows the strangelet's 22 u, 19 d, 19 s, multiquarks as tetra-/penta-/hexaquarks, colourless (no longer "a quark and an antiquark"), and notes for the WIMP, axion, dark photon and monopole (none called a lepton)`,
    `1.39.1 inside: lepton ${lep} noView ${noView} quark ${quark} neutral ${neutral} slet ${sl} fund ${fund} hyN ${hyN} ${JSON.stringify(r).slice(0, 900)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.1 inside errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.wrapskip = async (page, check) => { // (1.39.1: slow atoms inside a periodic box skip the walls pass, as in a closed box)
  // The same periodic worlds stepped on two engines, this one and one with the skip taken back out (every atom through
  // walls() and updateFast() each step, as to 1.39.0), must be the same to the bit: flat and 3-D, hot enough that atoms
  // leave by one side and come in at the other, with a fast atom and free electrons among them.
  const A = load('all', { seed: 11 }), B = load('all', { seed: 11, patch: (src) => src.replace("else if (k === NUC) { // an atom inside the box, going at an atom's pace", "else if (k === NUC && !wrap) { // an atom inside the box, going at an atom's pace") });
  const out = []; let ok = true;
  for (const d3 of [false, true]) {
    const res = [];
    for (const X of [A, B]) {
      (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build(); const W = X.W;
      for (const k of ['w', 'tw']) W.box[k] = 44; for (const k of ['h', 'th']) W.box[k] = 36; if (d3) for (const k of ['d', 'td']) W.box[k] = 36;
      W.wall = 'wrap'; W.T = 2500; W.gamma = 0.05; W.bathSeed = 0x5eed1234; W.decayOn = false;
      const at = (v) => (X.rnd() - 0.5) * v, atoms = [];
      for (let i = 0; i < 150; i++) atoms.push(X.addAtom(['Ar', 'Ne', 'He', 'O'][i % 4], at(42), at(34), d3 ? { T: 2500, z: at(34) } : { T: 2500 }));
      atoms[0].vx = 30; X.updateFast(atoms[0]); // (a fast atom)
      for (let i = 0; i < 6; i++) X.userIonize(atoms[10 + i]);
      let crossed = 0; const lastX = new Map();
      for (let s = 0; s < 400; s++) { if (W.fSpawn !== W.spawned) { X.forcesNoEvents(); W.fSpawn = W.spawned; } W.dt = X.chooseDt(); X.step(W.dt);
        for (const p of W.parts) { if (p.dead || p.k !== X.NUC) continue; const x0 = lastX.get(p.id); if (x0 !== undefined && Math.abs(p.x - x0) > 20) crossed++; lastX.set(p.id, p.x); } }
      let h = 0x811c9dc5, outside = 0; const f = new Float64Array(1), u = new Uint32Array(f.buffer);
      for (const p of W.parts) { if (p.dead) continue; for (const v of [p.x, p.y, p.z || 0, p.vx, p.vy, p.vz || 0]) { f[0] = v; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); } if (p.k === X.NUC && !p.fast && (Math.abs(p.x) > 22.5 || Math.abs(p.y) > 18.5)) outside++; }
      res.push({ h: (h >>> 0).toString(16), n: W.parts.length, t: W.t, crossed, outside });
    }
    if (res[0].h !== res[1].h || res[0].n !== res[1].n || res[0].t !== res[1].t || res[0].crossed < 5 || res[0].outside) ok = false;
    out.push(`${d3 ? '3-D' : 'flat'}: ${res[0].h} and ${res[1].h}, ${res[0].n} particles, ${res[0].crossed} crossings`);
  }
  check(ok, `1.39.1 atoms inside a periodic box skip the walls pass and nothing changes: 400 steps with and without the skip, ${out.join('; ')}`, `1.39.1 periodic box, walls pass skipped for atoms inside: ${out.join('; ')}`);
};
PARTS.pick = async (page, check) => { // (1.39.1 item 109: a J/ψ over two nuclei could not be clicked)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const res = [];
  for (const d3 of [false, true]) {
    const at = await page.evaluate(async (d3) => {
      loadPreset(d3 ? 'd3empty' : 'empty'); setRunning(false); setTool('inspect'); if (R.view.bohr !== 'nuc') toggleParticleView();
      const a = addNuc(82, 126, 0, -0.3, 0, 0, 0), b = addNuc(82, 126, 0, 0.35, 0.1, 0, 0); a.vx = a.vy = b.vx = b.vy = 0;
      const j = addExo('Jpsi', 0.05, 0.05, 0, 1, 0, XP.Jpsi.m, 0, 0); j.KE = 0; j.v = 0; j.stop = true; j.wait = true; W.decayOn = false;
      if (!d3) { R.s = 120; R.cx = 0; R.cy = 0; } else { R.cam3.dist = 6; }
      await new Promise(r => setTimeout(r, 200));
      let sx, sy; if (d3) { cam3Update(); const P = [0, 0, 0]; proj3(j.x, j.y, j.z, P); sx = P[0]; sy = P[1]; } else { sx = w2sx(j.x); sy = w2sy(j.y); }
      const r = R.cv.getBoundingClientRect(), k = r.width / R.w; window._pk = { a, b, j };
      return { x: r.left + sx * k, y: r.top + sy * k };
    }, d3);
    const seq = [];
    for (let i = 0; i < 4; i++) { await page.mouse.click(at.x, at.y); await new Promise(r => setTimeout(r, 120));
      seq.push(await page.evaluate(() => { const { a, b, j } = window._pk; return R.selX && R.selX.o === j ? 'J/ψ' : R.sel === a ? 'Pb a' : R.sel === b ? 'Pb b' : R.sel ? 'other' : 'none'; })); }
    const note = await page.evaluate(() => $('tip').hidden ? '' : $('tip').textContent);
    res.push([d3 ? '3-D' : 'flat', seq, note]);
  }
  const ok = res.every(([, s]) => s[0] === 'J/ψ' && s.includes('Pb a') && s.includes('Pb b') && s[3] === 'J/ψ');
  check(ok && res.every(r => /of 3 here/.test(r[2])), `1.39.1 a J/ψ drawn over two lead nuclei is picked first, and clicking again goes through what is under it and round (${res.map(r => `${r[0]}: ${r[1].join(' → ')}`).join('; ')}), saying "${res[0][2]}"`,
    `1.39.1 pick: ${JSON.stringify(res)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.1 pick errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.bar = async (page, check) => { // (1.39.1 item 107: six menus on the bar, the old thirteen in them)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    loadPreset('empty'); const cats = [...document.querySelectorAll('#palette .cat:not(.find)')], names = cats.map(b => b.textContent.replace(' ▾', ''));
    const seen = new Set(), heads = {};
    for (const b of cats) { b.click(); const m = $('pmenu');
      const grab = () => { for (const it of m.querySelectorAll('.pm-i[data-k]')) seen.add(it.textContent.trim()); };
      const subs = [...m.querySelectorAll('[data-sub]')];
      heads[b.textContent.replace(' ▾', '')] = [...m.querySelectorAll('.pm-h')].map(h => h.textContent).join('/') + (subs.length ? ` [${subs.length} lists]` : '');
      if (subs.length) for (let i = 0; i < subs.length; i++) { m.querySelectorAll('[data-sub]')[i].click(); grab(); const back = m.querySelector('[data-back]'); if (!back) return { err: 'no back' }; back.click(); }
      else grab();
      pmenuClose(); }
    const all = new Set(); for (const [, l] of pcats()) for (const sp of l) if (sp !== 'pt') all.add(1);
    const want = pcats().reduce((a, [, l]) => a + l.filter(x => x !== 'pt').length, 0);
    let got = 0; for (const [, l] of pcats()) for (const sp of l) if (sp !== 'pt') got++;
    // every particle of the old menus is in a new one: by its label and name
    const miss = []; for (const [n, l] of pcats()) for (const sp of l) if (sp !== 'pt' && ![...seen].some(t => t.includes(specLabel(sp)) && t.includes(specName(sp)))) miss.push(n + ':' + specLabel(sp));
    return { names, heads, miss };
  });
  check(!r.err && r.names.join('|') === 'Leptons|Hadrons|Nuclei|Bosons|Light|Antimatter & hypothetical' && !r.miss.length && /\[5 lists\]/.test(r.heads.Hadrons),
    `1.39.1 the bar holds six menus (${r.names.join(', ')}) instead of thirteen; every particle of the old menus is in one (Hadrons and Nuclei open a list of their groups, each with a way back; the others show their groups headed: ${Object.entries(r.heads).map(([k, v]) => `${k}: ${v}`).join('; ')})`,
    `1.39.1 bar: ${JSON.stringify(r)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.1 bar errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.mass = async (page, check) => { // (1.39.1 item 106: masses in u, MeV/c², or as fits)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => { loadPreset('empty'); setRunning(false); showTab('inspect'); const out = {};
    const a = addAtom('C', 0, 0), o = addExo('Jpsi', 3, 0, 0, 1, 0); o.wait = true;
    for (const v of ['auto', 'u', 'MeV']) { document.querySelector(`#segMUnit [data-v="${v}"]`).click();
      R.selX = null; R.sel = a; renderInspect(); const t1 = ($('tp-inspect').textContent.match(/Mass\s*([\d.,]+ (?:u|[MGT]eV\/c²))/) || [])[1];
      R.sel = null; R.selX = { kind: 'exo', o, t0: W.rt }; renderInspect(); const t2 = ($('tp-inspect').textContent.match(/Rest mass\s*([\d.,]+ (?:u|[MGT]eV\/c²))/) || [])[1];
      out[v] = [String(t1).trim(), String(t2).trim()]; }
    document.querySelector('#segMUnit [data-v="auto"]').click(); return out; });
  const ok = /^12 u/.test(r.auto[0]) && /3,097 MeV\/c²/.test(r.auto[1]) && /^12 u/.test(r.u[0]) && /3\.32\d* u/.test(r.u[1]) && /11\.17\d* GeV\/c²/.test(r.MeV[0]) && /3,097 MeV\/c²/.test(r.MeV[1]);
  check(ok, `1.39.1 Settings → masses in: as fits (carbon ${r.auto[0]}, J/ψ ${r.auto[1]}), u (${r.u[0]}, ${r.u[1]}), MeV/c² (${r.MeV[0]}, ${r.MeV[1]})`, `1.39.1 mass: ${JSON.stringify(r)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.1 mass errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.more = async (page, check) => { // (1.39.1 item 108: more hypothetical particles)
  const res = {}; let bk = 0, chg = true;
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 5 }), W = X.W, BKx = () => X.totalEnergy().total + W.ledger.bath - W.ledger.nuc;
    for (const sp of ['nuS', 'HNL', 'G2370', 'Rg', 'Rgb', 'Zp', 'BH']) {
      let n = 0, fate = '';
      for (let i = 0; i < 4; i++) {
        (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build(); W.decayOn = false; W.gamma = 0;
        const o = X.addExo(sp, 0, 0, 1e6, 1, 0, X.XP[sp].res ? X.XP[sp].m : undefined, 0, 0), e0 = BKx();
        const Q = () => { let q = 0; for (const e of W.exo) if (!e.dead) q += e.q; for (const p of W.parts) if (!p.dead) q += p.k === X.NUC ? (p.anti ? -1 : 1) * p.Z - (p.ne || 0) : p.k === X.ELEC ? -1 : 1; return q; };
        const q0 = Q(); if (d3) X.decayExo3(o); else X.decayExo(o);
        if (Math.abs(Q() - q0) > 1e-9) chg = false; bk = Math.max(bk, Math.abs(BKx() - e0) / (X.XP[sp].m * 1e6)); n += W.exo.filter(e => !e.dead).length; fate = o.fate || '';
      }
      if (!d3) res[sp] = [Math.round(n / 4), fate.replace('decayed: ', '').slice(0, 50)];
    }
  }
  // the neutralino recoils as a WIMP; a millicharged particle barely ionizes (10⁻⁶ of a proton's loss at the same speed)
  const X = load('all', { seed: 2 }), W = X.W; let hit = 0;
  for (let k = 0; k < 40; k++) { X.PRESETS.empty.build(); W.decayOn = false; W.gamma = 0; X.DKM.boost = 1e40; const t = X.addAtom('Xe', 0, 0, { A: 131 }); t.vx = t.vy = 0; X.step(1e-9);
    const o = X.addExo('neut', 3, 0.2, 1e4, 1, 0), c0 = W.count.wimp || 0; X.wimpStep(o, -3, 0.2, 0); if ((W.count.wimp || 0) > c0) hit++; }
  const loss = (sp) => { const Y = load('all', { seed: 3 }), V = Y.W; Y.PRESETS.empty.build(); V.decayOn = false; V.gamma = 0;
    for (let x = -16; x <= 16; x += 4) for (let y = -2; y <= 2; y += 2) { const p = Y.addAtom('Si', x, y); p.vx = p.vy = 0; }
    V.wall = 'open'; Y.forcesNoEvents(); V.fSpawn = V.spawned; Y.step(1e-9); const o = Y.addExo(sp, -19, 0, 2e5, 1, 0), K0 = o.KE; for (let s = 0; s < 400 && !o.dead && o.x < 18; s++) Y.step(0.002); return K0 - o.KE; };
  const lm = loss('mCP'), lp = loss('pi+');
  const Y = load('all', { seed: 1 }), grp = Y.PCATS.find(g => g[0] === 'Hypothetical')[1].map(e => e.sp), kinds = ['Zp', 'BH', 'nuS'].every(sp => Y.madeKind({ t: 'x', sp }) === 'Hypothetical');
  check(chg && bk < 1e-12 && hit === 40 && lp > 0 && lm <= lp * 1e-4 && grp.length === 17 && kinds,
    `1.39.1 more hypothetical particles, each decaying with charge kept and the books exact (to ${bk.toExponential(0)} of its mass), flat and 3-D: ${Object.entries(res).map(([k, v]) => `${k} → ${v[1]}${v[0] > 3 ? ` (${v[0]} made)` : ''}`).join('; ')}; the neutralino recoils off xenon as a WIMP; a millicharged particle loses ${lm < 1e-3 ? "nothing measurable" : X.fmtE(lm)} where a pion loses ${X.fmtE(lp)}; Hypothetical holds 16, listed so in Made here (the Z′ too)`,
    `1.39.1 more: charge ${chg} books ${bk} hit ${hit} loss ${lm}/${lp} grp ${grp.length} kinds ${kinds} ${JSON.stringify(res)}`);
};
PARTS.anim = async (page, check) => { // (1.39.2: the new navigation animated)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    loadPreset('empty'); const m = $('pmenu'), w = (ms) => new Promise(res => setTimeout(res, ms)), out = [];
    const had = [...document.querySelectorAll('#palette .cat')].find(b => /Hadrons/.test(b.textContent));
    const step = (what) => { const first = m.firstElementChild; out.push([what, [...m.classList].filter(c => c.startsWith('pm-')).join(), getComputedStyle(m).animationName, first ? getComputedStyle(first).animationName : '', getComputedStyle(had.querySelector('.chev')).transform !== 'none']); };
    had.click(); await w(40); step('open');
    m.querySelector('[data-sub]').click(); await w(40); step('group');
    m.querySelector('[data-back]').click(); await w(40); step('back');
    await w(300); const settled = getComputedStyle(m).opacity;
    pmenuClose(); await w(250); const chevClosed = getComputedStyle(had.querySelector('.chev')).transform;
    return { out, settled, chevClosed };
  });
  const [o, g, b] = r.out;
  const ok = o[2] === 'moPop' && o[4] && g[3] === 'pmFwd' && b[3] === 'pmBack' && r.settled === '1' && (r.chevClosed === 'none' || /matrix\(1, 0, 0, 1/.test(r.chevClosed));
  check(ok, `1.39.2 the particle menus move: Hadrons drops in (${o[2]}), its ▾ turns over while open and back when closed, a group slides in from the right (${g[3]}), ‹ back slides the groups in from the left (${b[3]}), all settled after 0.3 s`, `1.39.2 anim: ${JSON.stringify(r)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.2 anim errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.cards = async (page, check) => { // (1.39.2: "some of these panels on certain particles look very messy")
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 1400 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => { loadPreset('empty'); setRunning(false); showTab('inspect'); const out = {};
    for (const sp of ['Zp', 'slet', 'Jpsi', 'W+', 'Rg', 'BH', 'wimp', 'Pc4312']) {
      W.exo.length = 0; const o = fireSpec({ kind: 'exo', sp }, 0, 0, 1, 0, 1e6, false); o.wait = true; R.sel = null; R.selX = { kind: 'exo', o, t0: W.rt }; renderInspect(); await new Promise(res => setTimeout(res, 40));
      const box = $('tp-inspect'), dds = [...box.querySelectorAll('.kv dd')];
      out[sp] = { tall: dds.filter(d => d.getBoundingClientRect().height > 40 && !d.classList.contains('w')).map(d => d.textContent.slice(0, 30)),
        odd: /∞|— km|electron masses\)|drawn from its width|Put it back/.test(box.textContent), items: box.querySelectorAll('.kvl li').length, note: (box.textContent.match(/A charmonium[^.]*/) || [''])[0] };
    }
    return out; });
  const tall = Object.entries(r).filter(([, v]) => v.tall.length).map(([k, v]) => k + ': ' + v.tall.join('|')), odd = Object.entries(r).filter(([, v]) => v.odd).map(([k]) => k);
  check(!tall.length && !odd.length && r.Zp.items === 9 && r.Jpsi.items === 9 && r.slet.items === 0 && /charmonium/.test(r.Jpsi.note),
    `1.39.2 the cards are tidy: no short-row value wraps (Z′, strangelet, J/ψ, W⁺, R-hadron, black hole, WIMP, Pc⁺), decays one a line with their shares (Z′ 9, J/ψ 9), a stable particle says "stable" (no ∞ or "— km"), a resonance's table mass and width get their own rows; the J/ψ's close-up says "${r.Jpsi.note}"`,
    `1.39.2 cards: tall ${tall} odd ${odd} ${JSON.stringify(r)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.2 cards errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.anti = async (page, check) => { // (1.39.2: "anti-elements get drawn WAY bigger than they should be")
  const X = load('all', { seed: 1 }); X.PRESETS.empty.build(); const out = [];
  for (const [el, k] of [['Cu', 15], ['Fe', 3], ['O', 2], ['Yb', 10]]) {
    const a = X.addAtom(el, 0, 0, { anti: true }), b = X.addAtom(el, 9, 0); a.ne = a.Z - k; a.q = -k; X.setSize(a); b.ne = b.Z - k; b.q = k; X.setSize(b);
    out.push([el, k, +a.rd.toFixed(3), +b.rd.toFixed(3), +a.ljR.toFixed(3), +b.ljR.toFixed(3)]);
  }
  check(out.every(r => r[2] === r[3] && r[4] === r[5]), `1.39.2 an antimatter ion is the size of its matter twin (anti-Cu missing 15 positrons: ${out[0][2]} Å, as Cu¹⁵⁺; it was 7.33 Å, sized as a −15 anion), drawn and in its forces: ${out.map(r => `${r[0]} ±${r[1]} ${r[2]} Å`).join(', ')}`,
    `1.39.2 anti: ${JSON.stringify(out)}`);
};
PARTS.grabsel = async (page, check) => { // (1.39.2: "when you select some stuff when you use grab it should group the selected items together")
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const res = {};
  for (const sel of [true, false]) {
    const at = await page.evaluate((sel) => { loadPreset('empty'); setRunning(true); W.gamma = 0; W.T = 0;
      const a = addAtom('Ar', -6, 0), b = addAtom('Ar', 0, 6), c = addAtom('Ar', 6, -4), d = addAtom('Ar', 8, 8); for (const p of [a, b, c, d]) { p.vx = p.vy = 0; }
      R.msel.clear(); if (sel) { R.msel.add(a); R.msel.add(b); R.msel.add(c); } selChanged(); setTool('grab'); R.s = 20; R.cx = 0; R.cy = 0;
      window._g = { a, b, c, d, p0: [a, b, c, d].map(p => [p.x, p.y]) };
      const r = R.cv.getBoundingClientRect(), k = r.width / R.w; return { x: r.left + w2sx(a.x) * k, y: r.top + w2sy(a.y) * k, k };
    }, sel);
    await page.mouse.move(at.x, at.y); await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(at.x, at.y - i * 6); await new Promise(r => setTimeout(r, 30)); }
    await new Promise(r => setTimeout(r, 400)); await page.mouse.up();
    res[sel ? 'selected' : 'alone'] = await page.evaluate(() => { const { a, b, c, d, p0 } = window._g; return [a, b, c, d].map((p, i) => +Math.hypot(p.x - p0[i][0], p.y - p0[i][1]).toFixed(1)); });
  }
  const S = res.selected, A = res.alone;
  check(S[0] > 2 && S[1] > 0.6 * S[0] && S[2] > 0.6 * S[0] && S[3] < 0.5 && A[0] > 2 && A[1] < 0.5 && A[2] < 0.5,
    `1.39.2 Grab on a selected atom carries the whole selection (three selected argon atoms moved ${S.slice(0, 3).join(', ')} Å, the unselected one ${S[3]} Å); with nothing selected it takes the one atom (${A[0]} Å; the others ${A.slice(1).join(', ')})`,
    `1.39.2 grabsel: ${JSON.stringify(res)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.2 grabsel errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.ptable = async (page, check) => { // (1.39.2: "more like a real periodic table, with the info in the space between Be and B"; the About as a drop-down; a back button in the isotope builder)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => { const w = (ms) => new Promise(res => setTimeout(res, ms));
    openPT({ Z: 29, A: 63, q: 0, bare: false, anti: false }); UI.ptInfo = false; renderPTDetail(); await w(100);
    const key = $('ptKey'), kr = key.getBoundingClientRect(), be = document.querySelector('.pcell[data-z="4"]').getBoundingClientRect(), b5 = document.querySelector('.pcell[data-z="5"]').getBoundingClientRect(), sc = document.querySelector('.pcell[data-z="21"]').getBoundingClientRect();
    const inGap = kr.left >= be.right - 1 && kr.right <= b5.left + 1 && kr.bottom <= sc.top + 1, keyTxt = key.textContent.replace(/\s+/g, ' ');
    const cell = document.querySelector('.pcell[data-z="29"]').textContent;
    const dlg = document.querySelector('#ptModal .dialog'), h0 = dlg.scrollHeight;
    $('ptInfo').click(); await w(250); const box = $('pdetail').querySelector('.infobox'), h1 = dlg.scrollHeight, drop = box && getComputedStyle(box).position === 'absolute', pop = box && box.classList.contains('pop');
    $('ptInfo').click(); await w(50);
    $('pdetail').querySelector('#ptBuild').click(); await w(150); const inB = !$('nucModal').hidden; NB.N += 1; nbChanged(); $('nucBack').click(); await w(150);
    const back = !$('ptModal').hidden && $('nucModal').hidden, A = UI.ptSel.A;
    setPTAnti(true); await w(100); const c1 = document.querySelector('.pcell[data-z="1"]'), kz = $('ptKey').querySelector('.pk-tile .z'), kov = $('ptKey').querySelector('.pk-tile .ov');
    const clear = c1.querySelector('.s').getBoundingClientRect().top >= c1.querySelector('.z').getBoundingClientRect().bottom - 0.5 && kov.getBoundingClientRect().top >= kz.getBoundingClientRect().bottom - 0.5; setPTAnti(false);
    return { inGap, keyTxt: keyTxt.slice(0, 80), cell, h0, h1, drop, pop, inB, back, A, clear };
  });
  check(r.inGap && /Copper/.test(r.keyTxt) && /electronegativity/.test(r.keyTxt) && /Copper/.test(r.cell) && /63\.5/.test(r.cell) && r.drop && r.pop && r.h1 === r.h0 && r.inB && r.back && r.A === 64 && r.clear,
    `1.39.2 the periodic table: each cell has its name and mass ("${r.cell}"), the chosen element large in the gap between Be and B with its facts ("${r.keyTxt.slice(0, 40)}…"); About drops down over the window (its height ${r.h0} px before and after); the isotope builder's "‹ Periodic table" goes back to the table at what was built (⁶⁴Cu); an anti-element's bar sits over its symbol, clear of the atomic number (cells and the big tile)`,
    `1.39.2 ptable: ${JSON.stringify(r)}`);
  if (own) { if (own.errors.length) check(false, '', '1.39.2 ptable errors: ' + own.errors.join(' | ')); await own.browser.close(); }
};
PARTS.lq = async (page, check) => { // (1.39.2 item 110: leptoquarks, made and decaying as pairs)
  const res = []; let ok = true;
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 4 }), W = X.W;
    for (let k = 0; k < 3; k++) {
      (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build(); W.decayOn = false; W.gamma = 0;
      const BK = () => X.totalEnergy().total + W.ledger.bath - W.ledger.nuc, Q = () => { let q = 0; for (const e of W.exo) if (!e.dead) q += e.q; for (const p of W.parts) if (!p.dead) q += p.k === X.NUC ? (p.anti ? -1 : 1) * p.Z - (p.ne || 0) : p.k === X.ELEC ? -1 : 1; return q; };
      const a = X.fireSpec({ kind: 'exo', sp: 'LQ' }, 0, 0, 1, 0, 1e6, false, 0, 0), live = W.exo.filter(e => !e.dead), pair = live.length === 2 && live[1].sp === 'LQb' && a.pair === live[1] && Math.abs(live[0].q + live[1].q) < 1e-12;
      const e0 = BK(), q0 = Q(); if (d3) X.decayExo3(a); else X.decayExo(a);
      const leps = W.parts.filter(p => !p.dead && (p.k === X.ELEC || p.k === X.POS)).length + W.exo.filter(e => !e.dead && /^e[+-]$/.test(e.sp)).length;
      const r = { pair, dq: Math.abs(Q() - q0), bk: Math.abs(BK() - e0) / 4e12, made: W.exo.filter(e => !e.dead).length, both: a.dead && a.pair.dead };
      if (!(r.pair && r.dq < 1e-9 && r.bk < 1e-13 && r.made > 20 && r.both)) ok = false; res.push(r);
    }
  }
  const Y = load('all', { seed: 1 }), card = Y.fmtQ(-1 / 3);
  check(ok && card === '−⅓', `1.39.2 a leptoquark (2 TeV, charge ${card}) is placed with its antiparticle, flying apart; the two decay together to e⁻ e⁺ and two jets (${res.map(r => r.made).join(', ')} hadrons), charge kept and the books to ${Math.max(...res.map(r => r.bk)).toExponential(0)} of their energy, flat and 3-D`,
    `1.39.2 lq: ${JSON.stringify(res)} card ${card}`);
};
PARTS.exo3 = async (page, check) => { // (1.39.3 items 111, 118, 119: a single leptoquark; pionium, true muonium, p̄He⁺; Ωccc, Pcs(4459))
  const res = {}; let ok = true;
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 3 }), W = X.W;
    for (const sp of ['LQs', 'pHe', 'A2pi', 'TMp', 'TMo', 'Omccc', 'Omcccb', 'Pcs4459']) {
      (d3 ? X.PRESETS.d3empty : X.PRESETS.empty).build(); W.decayOn = false; W.gamma = 0;
      const BK = () => X.totalEnergy().total + W.ledger.bath - W.ledger.nuc;
      const Q = () => { let q = 0; for (const e of W.exo) if (!e.dead) q += e.q; for (const p of W.parts) if (!p.dead) q += p.k === X.NUC ? (p.anti ? -1 : 1) * p.Z - (p.ne || 0) : p.k === X.ELEC ? -1 : 1; return q; };
      const B = () => { let b = 0; for (const e of W.exo) if (!e.dead) b += X.XP[e.sp].B || 0; for (const p of W.parts) if (!p.dead && p.k === X.NUC) b += (p.anti ? -1 : 1) * (p.Z + p.N); return b; };
      const a = X.fireSpec({ kind: 'exo', sp }, 0, 0, 1, 0, 50, false, 0, 0);
      const rem = sp === 'LQs' ? a.rem && a.rem.lq === a && a.rem.sp === 'qRem' : true;
      const e0 = BK(), q0 = Q(), b0 = B(); if (d3) X.decayExo3(a); else X.decayExo(a);
      const r = [+(BK() - e0).toExponential(1), +(Q() - q0).toFixed(9), +(B() - b0).toFixed(9), a.dead, rem];
      if (!(Math.abs(r[0]) < 1e-2 && r[1] === 0 && r[2] === 0 && r[3] && r[4])) ok = false;
      res[(d3 ? '3' : '2') + sp] = r;
    }
  }
  const Y = load('all', { seed: 1 }), grp = Y.PCATS.flatMap(c => c[1]).map(x => x && x.sp || x), seen = ['A2pi', 'TMp', 'TMo', 'pHe', 'Pcs4459', 'LQs', 'Omccc'].every(k => grp.includes(k)) && Y.XP.Omccc.unseen && Y.XP.TMp.unseen && !Y.XP.A2pi.unseen;
  const keys = ['Omccc', 'A2pi', 'TMp', 'pHe', 'qRem', 'LQs'].map(Y.infoKeyX);
  check(ok && seen && keys.every(Boolean), `1.39.3 a single leptoquark (with the proton's remnant), pionium, true muonium (predicted), antiprotonic helium, Ωccc (predicted) and Pcs(4459) decay keeping charge, baryon number and the energy books, flat and 3-D (${Object.keys(res).length} decays)`,
    `1.39.3 exo3: ${JSON.stringify(res)} palette ${seen} keys ${keys}`);
};
PARTS.bsmc = async (page, check) => { // (1.39.3 item 112: hypothetical particles made in the colliders)
  const books = (X) => X.totalEnergy().total - X.W.ledger.nuc + X.W.ledger.bath;
  const chg = (X) => { const W = X.W; let q = (W.ledger.qOut || 0) + (W.ledger.qWall || 0); for (const p of W.parts) if (!p.dead) q += p.q; for (const o of W.exo) if (!o.dead) q += o.q; return Math.round(q * 1e6) / 1e6; };
  const bar = (X) => { let b = 0; for (const p of X.W.parts) if (!p.dead && p.k === X.NUC) b += (p.anti ? -1 : 1) * (p.Z + p.N); for (const o of X.W.exo) if (!o.dead) b += X.XP[o.sp].B || 0; return Math.round(b * 1e6) / 1e6; };
  const fresh = (X, d3) => { const W = X.W; X.PRESETS[d3 ? 'd3empty' : 'empty'].build(); W.T = 0; W.gamma = 0; W.decayOn = false; W.wall = 'open'; W.collider = { made: {} }; };
  const clear = (X) => { const W = X.W; for (const p of W.parts) X.kill(p); W.parts = []; W.exo = []; W.rays = []; X.forcesNoEvents(); };
  const r = {}; let ok = true;
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 5 }), W = X.W; fresh(X, d3); X.RP.bsm = true; X.BSM.boost = 1e15; // (for the test: about half the collisions)
    const got = {}; let worst = 0, bad = 0, linked = 0, want = 0;
    for (let k = 0; k < 80; k++) {
      clear(X);
      const a = X.addNuc(1, 0, 0, -0.01, 0, 0, 0, false), b = X.addNuc(1, 0, 0, 0.01, 0, 0, 0, false), K = (100e6 / 2 - 938.272) * 1e6;
      if (d3) { X.setMotion(a, K, 0, 0.6, 0, 0, 0.8); X.setMotion(b, K, 0, -0.6, 0, 0, -0.8); } else { X.setMotion(a, K, 1, 0); X.setMotion(b, K, -1, 0); }
      X.forcesNoEvents(); const E0 = books(X), Q0 = chg(X), B0 = bar(X), P = X.add4(X.p4of(a, true), X.p4of(b, true)), c0 = W.count.bsm || 0;
      if (!X.nnInelastic(a, b, 0, 0, P, X.mass4(P))) continue;
      if ((W.count.bsm || 0) > c0) {
        const xs = W.exo.filter(o => !o.dead), h = xs.find(o => ['Zp', 'LQ', 'LQs', 'BH'].includes(o.sp)); got[h ? h.sp : '?'] = (got[h ? h.sp : '?'] || 0) + 1;
        if (h && (h.sp === 'LQ' || h.sp === 'LQs')) { want++; if (h.sp === 'LQ' ? h.pair && h.pair.pair === h : h.rem && h.rem.lq === h) linked++; }
        for (const o of xs) if (!o.dead && ['Zp', 'LQ', 'LQb', 'LQs', 'BH'].includes(o.sp)) { if (d3) X.decayExo3(o); else X.decayExo(o); }
      }
      worst = Math.max(worst, Math.abs(books(X) - E0) / 1e14); if (chg(X) !== Q0 || bar(X) !== B0) bad++;
    }
    let zp = 0; // (e⁺e⁻ at the Z′'s 6 TeV: its real rate wins)
    for (let k = 0; k < 20; k++) {
      clear(X);
      const e = X.addLepton(X.ELEC, -0.01, 0), p = X.addLepton(X.POS, 0.01, 0), K = 3000 * 1e9 - 0.51099895e6;
      if (d3) { X.setMotion(e, K, 0.6, 0, 0, 0, 0.8); X.setMotion(p, K, -0.6, 0, 0, 0, -0.8); } else { X.setMotion(e, K, 1, 0); X.setMotion(p, K, -1, 0); }
      X.forcesNoEvents(); const E0 = books(X), Q0 = chg(X);
      X.eeEvent(e, p, 0, 0); if (W.exo.some(o => !o.dead && o.sp === 'Zp')) zp++;
      X.moveExos(1e-9); worst = Math.max(worst, Math.abs(books(X) - E0) / 6e12); if (chg(X) !== Q0) bad++;
    }
    r[d3 ? '3D' : 'flat'] = { got, linked, want, worst: +worst.toExponential(1), bad, zp };
    if (!(Object.keys(got).length >= 2 && linked === want && worst < 1e-12 && bad === 0 && zp >= 15)) ok = false;
  }
  const Y = load('all', { seed: 1 }); // (the real rates at 13 TeV, and nothing drawn with the switch off)
  const s13 = ['Zp', 'LQ', 'LQs'].map(k => +Y.bsmSig(k, 1.3e7).toFixed(3)), off = Y.bsmDraw(1.4e7, 1e7) === null && !Y.RP.bsm && !Y.SET_DEF.rpBsm && !!Y.SDESC.setRpBsm && !!Y.SDESC3.setRpBsm;
  check(ok && s13.join() === '0.15,0.04,0.6' && off, `1.39.3 TeV proton collisions make a Z′, leptoquarks (pairs and single, linked) and black holes (boosted for the test), an e⁺e⁻ collider at 6 TeV the Z′ (${r.flat.zp} of 20), charge, baryon number and books exact, flat and 3-D; off by default (${JSON.stringify(r.flat.got)})`,
    `1.39.3 bsmc: ${JSON.stringify(r)} σ13 ${s13} off ${off}`);
};
PARTS.labs = async (page, check) => { // (1.39.3 items 113, 114: LZ and CAST, Real labs)
  const X = load('all', { seed: 4 }), W = X.W; X.PRESETS.lz.build();
  let f = 0; while (W.t < 200 && f < 12000) { X.simFrame(1 / 60, 1e6); f++; }
  const n = W.count.wimp || 0, x = W.count.wimpX || 0, kr = W.dark.kr0 - W.parts.filter(p => !p.dead && p.Z === 36).length, lzOk = W.dark.kind === 'wimp' && x > 2 && Math.abs(n - x) < 3 * Math.sqrt(x) + 1 && W.parts.length >= 390;
  const Y = load('all', { seed: 4 }), V = Y.W; Y.PRESETS.cast.build();
  for (let i = 0; i < 20000; i++) Y.step(1e-5);
  const scr = V.objs.find(o => o.kind === 'screen'), N = V.count.axion + V.count.axOut, P = Math.sin(Y.DKM.gAg * Y.DKM.axBoost * 9 * 200 * Y.DKM.axK) ** 2, fr = scr.hits.light / N;
  const castOk = V.dark.kind === 'axion' && N > 200 && Math.abs(fr - P) < 4 * Math.sqrt(P * (1 - P) / N) && scr.hits.parts === 0;
  check(lzOk && castOk && Y.PRESETS.lz.group === 'Real labs' && Y.PRESETS.cast.group === 'Real labs', `1.39.3 LZ: ${n} xenon recoils against ${x.toFixed(1)} expected in ${W.t.toFixed(0)} tu (${kr} ⁸⁵Kr decays); CAST: ${(100 * fr).toFixed(0)} % of ${N} axions caught as photons against sin²(gBL/2) = ${(100 * P).toFixed(0)} %, the screen blind to the axions`,
    `1.39.3 labs: lz ${n} vs ${x} kr ${kr} parts ${W.parts.length}; cast ${scr.hits.light}/${N} = ${fr} vs ${P}, parts on screen ${scr.hits.parts}`);
};
PARTS.labsPage = async (page, check) => { // (1.39.3: the readout in the Data tab)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)), o = {};
    for (const k of ['lz', 'cast']) { loadPreset(k); setRunning(true); showTab('data', true); await w(2500); renderData(); o[k] = [$('dDarkSec').hidden, $('dDarkH').textContent, $('dDarkBig').textContent, $('dDarkVal').textContent]; }
    loadPreset('empty'); renderData(); o.gone = $('dDarkSec').hidden; return o;
  });
  if (own) { if (own.errors.length) check(false, '', '1.39.3 labs page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(!r.lz[0] && /Dark-matter/.test(r.lz[1]) && /expected/.test(r.lz[3]) && !r.cast[0] && /helioscope/.test(r.cast[1]) && /sin²/.test(r.cast[3]) && r.gone,
    `1.39.3 the Data tab's readout: LZ "${r.lz[2]}, ${r.lz[3]}"; CAST "${r.cast[2]}, ${r.cast[3]}"; gone in other setups`, `1.39.3 labsPage: ${JSON.stringify(r)}`);
};
PARTS.det = async (page, check) => { // (1.39.3 item 115: the particle detector in layers)
  const mk = () => { const X = load('all', { seed: 3 }), W = X.W; X.PRESETS.empty.build(); for (const k of ['w', 'tw', 'h', 'th']) W.box[k] = 200; W.wall = 'open'; W.decayOn = false; W.gamma = 0; return X; };
  const run = (X, n) => { for (let i = 0; i < n; i++) X.step(0.0005); };
  // one of each: where it stops
  const X = mk(), W = X.W, ob = X.objAdd('detector', -40, 0, 40, 0), go = (sp, ux, uy, KE) => X.fireSpec(sp, 0, 0, ux, uy, KE, false);
  go({ kind: 'exo', sp: 'mu-' }, 1, 0, 5e9); go({ kind: 'exo', sp: 'pi+' }, 0, 1, 5e9); go({ kind: 'e' }, -1, 0, 5e8); go({ kind: 'gamma' }, 0, -1, 2e8); go(X.SPEC_P, 0.7, 0.7, 3e9); go({ kind: 'exo', sp: 'axion' }, -0.7, 0.7, 1e4);
  run(X, 4000);
  const lay = ob.det.dep.map(d => d.li + '@' + Math.round(Math.atan2(d.y, d.x) * 180 / Math.PI)).sort().join(' '), want = ['1@-90', '1@180', '2@45', '2@90', '3@0'].sort().join(' ');
  // back-to-back muons: nothing missing; a muon alone: its momentum is missing (as a W → μν's neutrino)
  const Y = mk(), o2 = Y.objAdd('detector', -40, 0, 40, 0); Y.fireSpec({ kind: 'exo', sp: 'mu-' }, 0, 0, 0.6, 0.8, 4e10, false); Y.fireSpec({ kind: 'exo', sp: 'mu+' }, 0, 0, -0.6, -0.8, 4e10, false); run(Y, 2000);
  const ev2 = Y.detEvent(o2), bal = ev2.mu === 2 && ev2.miss / 4e10 < 1e-9;
  const Z = mk(), o3 = Z.objAdd('detector', -40, 0, 40, 0); Z.fireSpec({ kind: 'exo', sp: 'mu-' }, 0, 0, 0.6, 0.8, 4e10, false); run(Z, 2000);
  const ev3 = Z.detEvent(o3), one = ev3.mu === 1 && Math.abs(ev3.miss / 4.01e10 - 1) < 0.01 && ev3.mx < 0 && ev3.my < 0;
  // atoms and slow electrons do not feel it
  const A = mk(); A.objAdd('detector', -40, 0, 40, 0); const at = A.addAtom('Ar', 18, 0), pe = A.objPE(at), e = A.addLepton(A.ELEC, 17, 0.1); A.setMotion(e, 5, 1, 0); const ex0 = e.vx; A.forcesNoEvents(); for (let i = 0; i < 50; i++) A.step(0.02);
  const calm = pe === 0 && e.vx > 0 && Math.sign(ex0) === Math.sign(e.vx);
  check(lay === want && ob.det.trk >= 3 && bal && one && calm && /Detector/.test(X.objText(ob)) === false && /Particle detector: ECAL/.test(X.objText(ob)),
    `1.39.3 the particle detector: a photon and an electron stop in the ECAL, a pion and a proton in the HCAL, a muon reaches the chambers, an axion passes (${lay}, ${ob.det.trk} tracks); back-to-back muons leave nothing missing, one alone its whole momentum (${(ev3.miss / 1e9).toFixed(1)} GeV/c); atoms and slow electrons do not feel it`,
    `1.39.3 det: ${lay} vs ${want}, trk ${ob.det.trk}, bal ${JSON.stringify(ev2)}, one ${JSON.stringify(ev3)}, calm ${pe} ${ex0} ${e.vx}; ${X.objText(ob)}`);
};
PARTS.imass = async (page, check) => { // (1.39.3 item 116: the invariant mass of lepton and photon pairs, a log scale)
  const clear = (X) => { const W = X.W; for (const p of W.parts) X.kill(p); W.parts = []; W.exo = []; W.rays = []; X.forcesNoEvents(); };
  const inBin = (X, key, m) => { const H = X.PAIRS.h[key]; let b = 0; for (let i = 0; i < 200; i++) if (H[i] > H[b]) b = i; return X.pairBinLo(key, b) <= m && m < X.pairBinLo(key, b + 1); };
  const r = {}; let ok = true;
  for (const [d3, n] of [[false, 600], [true, 300]]) {
    const X = load('all', { seed: 9 }), W = X.W; X.PRESETS[d3 ? 'd3empty' : 'empty'].build(); W.gamma = 0; W.decayOn = false; W.wall = 'open';
    for (let k = 0; k < n; k++) { // (e⁺e⁻ at the Z peak: its lepton pairs at 91 GeV)
      clear(X); const e = X.addLepton(X.ELEC, -0.01, 0), p = X.addLepton(X.POS, 0.01, 0), K = 91.19 / 2 * 1e9 - 0.51099895e6;
      if (d3) { X.setMotion(e, K, 0.6, 0, 0, 0, 0.8); X.setMotion(p, K, -0.6, 0, 0, 0, -0.8); } else { X.setMotion(e, K, 1, 0); X.setMotion(p, K, -1, 0); }
      X.forcesNoEvents(); X.eeEvent(e, p, 0, 0); for (let i = 0; i < 4; i++) X.moveExos(1e-6);
    }
    const nZ = X.PAIRS.h.ee.reduce((a, c) => a + c, 0) + X.PAIRS.h.mm.reduce((a, c) => a + c, 0), zOk = nZ >= 10 && inBin(X, 'ee', 91188) && inBin(X, 'mm', 91188);
    for (const k of Object.keys(X.PAIRS.h)) { X.PAIRS.h[k].fill(0); X.PAIRS.ls[k].fill(0); } X.PAIRS.ev.clear();
    for (let k = 0; k < 500; k++) { clear(X); const o = d3 ? X.addExo('Jpsi', 0, 0, 1e6, 1, 0, undefined, 0, 0) : X.addExo('Jpsi', 0, 0, 1e6, 1, 0); o.ev = o.root = 1e7 + k; if (d3) X.decayExo3(o); else X.decayExo(o); for (let i = 0; i < 3; i++) X.moveExos(1e-6); }
    for (let k = 0; k < 200; k++) { clear(X); const o = d3 ? X.addExo('pi0', 0, 0, 2e8, 1, 0, undefined, 0, 0) : X.addExo('pi0', 0, 0, 2e8, 1, 0); o.ev = o.root = 2e7 + k; if (d3) X.decayExo3(o); else X.decayExo(o); }
    const jOk = inBin(X, 'ee', 3097) && inBin(X, 'mm', 3097), gOk = inBin(X, 'gg', 135);
    r[d3 ? '3D' : 'flat'] = { nZ, zOk, jOk, gOk }; if (!(zOk && jOk && gOk)) ok = false;
  }
  check(ok, `1.39.3 pair masses of leptons and photons: the Z's e⁺e⁻ and μ⁺μ⁻ at 91 GeV (${r.flat.nZ} pairs), the J/ψ's at 3.1 GeV, the π⁰'s γγ at 135 MeV, flat and 3-D`, `1.39.3 imass: ${JSON.stringify(r)}`);
};
PARTS.fey = async (page, check) => { // (1.39.3 item 117: Feynman diagrams of events)
  const X = load('all', { seed: 1 });
  const want = { // text → [force (start), carrier, shape]
    'Decay: n → p + e⁻ + ν̄ₑ': ['weak', 'W⁻', 'decay'], 'β⁻ decay: ¹⁴C → ¹⁴N + e⁻ + ν̄ₑ': ['weak', 'W⁻', 'decay'], 'Decay: Λ → p + π⁻': ['weak', 'W⁻', 'decay'],
    'Decay: μ⁻ → e⁻ + ν̄ₑ + νμ': ['weak', 'W⁻', 'decay'], 'Decay: π⁺ → μ⁺ + νμ': ['weak', 'W⁺', 'annih1'], 'Decay: π⁰ → 2γ': ['electromagnetic', null, 'loop'],
    'Decay: J/ψ → e⁻ + e⁺': ['electromagnetic', 'γ', 'annih1'], 'Decay: Z⁰ → u ū, d d̄ or s s̄: two jets, 22 hadrons': ['weak', null, 'emit0'], 'Decay: ρ⁰ → π⁺ + π⁻': ['strong', null, 'emit'],
    'e⁻ + e⁺ → μ⁻ + μ⁺': ['electromagnetic', 'γ', 's'], 'e⁺ hits the wall → 2γ': ['electromagnetic', 'e', 'tt'], 'e⁻ + e⁺ → Z⁰': ['weak', null, 'merge'],
    'WIMP recoil: χ + Xe → χ + Xe': ['unknown', '?', 't'], 'p̄ + p → 2π⁺ + 2π⁻ + π⁰': ['strong', null, 'blob'], 'n + ¹²C → ¹²C + n': ['strong', 'g', 't'], 'α + ¹²C → ¹²C + α': ['electromagnetic', 'γ', 't'],
  };
  const bad = [];
  for (const [t, [fo, me, to]] of Object.entries(want)) { const f = X.feyParse(t), P = f && X.feyPlan(f); if (!P || !P.force.startsWith(fo) || P.med !== me || P.topo !== to) bad.push(`${t}: ${JSON.stringify(P)}`); }
  // a run records them: the Z factory's
  const Y = load('all', { seed: 5 }), V = Y.W; Y.PRESETS.lep.build(); V.slowmo = false; for (let f = 0; f < 600; f++) Y.simFrame(1 / 60, 50);
  const rec = (V.fey || []).length, drawn = (V.fey || []).filter(e => Y.feyParse(e.text)).length;
  // the page: drawn without errors, and the arrows step through them
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const pg = await page.evaluate(async () => {
    const w = (ms) => new Promise(r => setTimeout(r, ms)); loadPreset('empty'); setRunning(false);
    W.fey = ['Decay: n → p + e⁻ + ν̄ₑ', 'e⁻ + e⁺ → μ⁻ + μ⁺', 'Decay: π⁰ → 2γ'].map(text => ({ kind: 'decay', text, sub: '', t: 0 })); FEY.follow = true;
    showTab('data', true); renderData(); await w(100); const o = { hidden: $('dFeySec').hidden, a: $('feyWhich').textContent, n1: $('feyNote').textContent };
    $('feyPrev').click(); await w(50); o.b = $('feyWhich').textContent; o.n2 = $('feyNote').textContent; return o;
  });
  if (own) { if (own.errors.length) check(false, '', '1.39.3 fey page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const pOk = !pg.hidden && /3 of 3/.test(pg.a) && /2 of 3/.test(pg.b) && /Force: electromagnetic/.test(pg.n1) && /μ⁻ \+ μ⁺/.test(pg.n2);
  check(!bad.length && rec > 5 && drawn === rec && pOk, `1.39.3 Feynman diagrams: ${Object.keys(want).length} processes get their force, carrier and shape (β decay through a W⁻, J/ψ → e⁺e⁻ through a photon, π⁰ → γγ a loop …); the Z factory recorded ${rec} events, all drawable; the Data tab steps through them`,
    `1.39.3 fey: ${bad.join(' | ')} rec ${rec} drawn ${drawn} page ${JSON.stringify(pg)}`);
};
PARTS.defon = async (page, check) => { // (1.39.3 item 120: the realistic switches that cost nothing on from the start, listed after those off)
  const X = load('all', { seed: 1 }), keys = ['rpPs', 'rpMu', 'rpExo', 'rpRes', 'rpNuc', 'rpExm', 'rpAq', 'xbi', 'xrad'];
  const node = keys.every(k => X.SET_DEF[k] === true && X.expFree(k)) && !X.SET_DEF.rpRay && !X.SET_DEF.rpPwave && !X.SET_DEF.rpPol && !X.SET_DEF.ultra && X.expSummary() === 'Experimental: all normal';
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async (keys) => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)), o = {};
    o.on = keys.map(k => SET[k]).every(Boolean) && RP.ps && RP.mu && RP.exo && RP.res && RP.nuc && RP.exm && RP.aq && XF.bi && XF.rad;
    openSettings('exp'); await w(80);
    const order = (sel) => [...document.querySelectorAll(sel)].map(e => { const k = EXP_SET[e.id] || e.id.slice(3, 4).toLowerCase() + e.id.slice(4); return SET_DEF[k] === true ? 1 : 0; });
    o.rp = order('#setModal .rpl input[type=checkbox]').join(''); o.xf = order('#setModal .swl input[type=checkbox]').join('');
    $('setRpPs').click(); o.sum = expSummary(); o.kept = JSON.parse(store('settings')).rpPs; settingsLoad(); o.after = SET.rpPs; $('setRpPs').click(); o.back = SET.rpPs && expSummary() === 'Experimental: all normal';
    hideModal('setModal'); return o;
  }, keys);
  if (own) { if (own.errors.length) check(false, '', '1.39.3 defon page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const sorted = (t) => /^0*1*$/.test(t) && t.includes('1');
  check(node && r.on && sorted(r.rp) && sorted(r.xf) && /no positronium/.test(r.sum) && r.kept === false && r.after === false && r.back,
    `1.39.3 positronium, muonium, exotic atoms, resonance widths, nuclear spin, unstable particles meeting, hydrated electrons, fields of and radiation from moving charges on from the start, the summary "all normal" with them; turned off it stays off; in Settings those off from the start come first (${r.rp}, ${r.xf})`,
    `1.39.3 defon: node ${node} ${JSON.stringify(r)}`);
};
PARTS.lqplace = async (page, check) => { // (1.39.4: a leptoquark set down with the place tool decayed into nothing; the three looked the same)
  const X = load('all', { seed: 1 }), W = X.W, r = {}; let ok = true;
  for (const d3 of [false, true]) for (const sp of ['LQ', 'LQs']) {
    X.PRESETS[d3 ? 'd3empty' : 'empty'].build(); W.gamma = 0; const BK = () => X.totalEnergy().total + W.ledger.bath - W.ledger.nuc;
    X.placeFly({ kind: 'exo', sp }, 0, 0, 1, 0); const a = W.exo.find(o => o.sp === sp), linked = sp === 'LQ' ? !!(a.pair && a.pair.sp === 'LQb') : !!(a.rem && a.rem.sp === 'qRem');
    const e1 = BK(); X.step(1e-9); const made = W.exo.filter(o => !o.dead).length + W.parts.length, dE = Math.abs(BK() - e1);
    r[(d3 ? '3' : '2') + sp] = [linked, made, +dE.toExponential(1)]; if (!(linked && a.dead && made > 10 && dE < 0.05)) ok = false;
  }
  const labs = ['LQ', 'LQb'].map(k => X.XP[k].lab);
  check(ok && labs[0] !== labs[1] && /⁻¹ᐟ³/.test(labs[0]) && /⁺¹ᐟ³/.test(labs[1]), `1.39.4 the place tool sets a leptoquark down with its antiparticle (or, single, with the proton's remnant), and it decays into its products with the books kept, flat and 3-D; labelled with their charges (${labs.join(', ')})`,
    `1.39.4 lqplace: ${JSON.stringify(r)} ${labs}`);
};
PARTS.spdcol = async (page, check) => { // (1.39.4: the speed number orange again when the game slows down)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const v = $('speedVal'), col = () => getComputedStyle(v).color, o = {}; loadPreset('empty'); setRunning(false);
    UI.capped = false; UI.slow = false; W.slowSet = false; syncSpeed(); o.normal = col();
    UI.capped = true; syncSpeed(); o.capped = col(); UI.capped = false; UI.slow = true; syncSpeed(); o.slow = col();
    W.slowSet = true; syncSpeed(); o.chosen = col(); W.slowSet = false; UI.slow = false; syncSpeed(); o.hot = getComputedStyle(document.body).getPropertyValue('--hot').trim(); return o;
  });
  if (own) { if (own.errors.length) check(false, '', '1.39.4 spdcol page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(r.capped !== r.normal && r.slow === r.capped && r.chosen === r.normal, `1.39.4 the speed number turns orange (${r.capped}) at the computer's limit and in automatic slow motion, not at a slow speed the player chose`, `1.39.4 spdcol: ${JSON.stringify(r)}`);
};
PARTS.look = async (page, check) => { // (1.39.4: outside the particle view, what has parts shows them; points stay dots)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)); loadPreset('empty'); setRunning(false); W.decayOn = false; R.view.bohr = 'off';
    const o = {}, ctx = R.ctx, sps = ['pi+', 'Lam', 'Jpsi', 'slet', 'mono', 'BH', 'Sx', 'mu-', 'tau-', 'wimp', 'axion'];
    for (const sp of sps) { const e = addExo(sp, 0, 0, 0.03, 1, 0); const c = XP[sp].col, hx = '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); o[sp] = exoInsideMin(ctx, e, 50, 50, c, hx); e.dead = true; }
    W.ultra = true; const e = addExo('pi+', 0, 0, 0.03, 1, 0); o.ultra = exoInsideMin(ctx, e, 50, 50, [255, 160, 70], '#ffa046'); W.ultra = false;
    for (let i = 0; i < 600; i++) addExo(['pi+', 'K+', 'Lam'][i % 3], -28 + (i % 30) * 2, -18 + Math.floor(i / 30) * 2, 0.03, 1, 0);
    const t = []; for (let k = 0; k < 30; k++) { const t0 = performance.now(); drawExos(); t.push(performance.now() - t0); } t.sort((a, b) => a - b); o.ms = +t[15].toFixed(1); return o;
  });
  if (own) { if (own.errors.length) check(false, '', '1.39.4 look page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const parts = ['pi+', 'Lam', 'Jpsi', 'slet', 'mono', 'BH', 'Sx'].every(k => r[k] >= 5), dots = ['mu-', 'tau-', 'wimp', 'axion'].every(k => r[k] < 5); // (a point is drawn as a point: its label just above it)
  check(parts && dots && !r.ultra && r.ms < 8, `1.39.4 outside the particle view, hadrons, strangelets, monopoles and black holes show their parts; leptons, WIMPs and axions stay points; 600 hadrons drawn in ${r.ms} ms`, `1.39.4 look: ${JSON.stringify(r)}`);
};
PARTS.look3 = async (page, check) => { // (1.39.4: "nothing in 3d should be flat": the particle pictures drawn in depth)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)), o = {}; loadPreset('d3empty'); setRunning(false); W.decayOn = false; RP.ps = true;
    for (const [i, sp] of ['pi+', 'Lam', 'Jpsi', 'slet', 'mono', 'G2370', 'Rg', 'X3872', 'Pc4312', 'oPs', 'muP', 'BH'].entries()) addExo(sp, -12 + (i % 4) * 8, 9 - Math.floor(i / 4) * 8, 0.03, 1, 0, undefined, 0, 0);
    cam3Update(); R.pic3 = C3; const f = pic3(C3.fx, C3.fy, C3.fz).slice(), rr = pic3(C3.rx, C3.ry, C3.rz).slice(); R.pic3 = null; const flat = pic3(1, 2, 3).slice();
    o.depth = Math.abs(f[2] - 1) < 1e-9 && Math.abs(f[0]) < 1e-9 && Math.abs(rr[0] - 1) < 1e-9 && Math.abs(rr[2]) < 1e-9; o.flat = flat.join() === '1,2,0';
    for (const v of ['off', 'nuc']) { R.view.bohr = v; R.dirty = true; await w(150); } R.view.bohr = 'off';
    o.cleared = R.pic3 === null; o.drawn = W.exo.filter(e => e._pic3).length; return o;
  });
  if (own) { if (own.errors.length) check(false, '', '1.39.4 look3 page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(r.depth && r.flat && r.cleared && r.drawn >= 10, `1.39.4 in 3-D the particle pictures turn with the camera (bags as shaded balls, quarks on tilted rings in front of and behind the middle, orbits tilted, a monopole's lines in every direction, a strangelet a ball of quarks); ${r.drawn} of 12 drawn as pictures; the flat view unchanged`, `1.39.4 look3: ${JSON.stringify(r)}`);
};
PARTS.nspall = async (page, check) => { // (1.39.5: neutrons over 20 MeV stay in a closed box's wall instead of bouncing for ever)
  const run = (nw) => { const X = load('all', { seed: 4 }), W = X.W; X.PRESETS.empty.build(); W.decayOn = true; W.nWall = nw; const out = [];
    for (const [i, E] of [1e6, 1.41e7, 5e7, 1e9, 5e9].entries()) { const n = X.addNuc(0, 1, 0, -15 + i * 7, -10 + i * 4, 0, 0, false); X.setMotion(n, E, 0.8, 0.6); out.push(n); }
    const BK = () => X.totalEnergy().total + W.ledger.bath - W.ledger.nuc, e0 = BK(); for (let f = 0; f < 120; f++) X.simFrame(1 / 60, 1e6);
    return { left: out.map(n => n.dead ? 0 : 1).join(''), dE: Math.abs(BK() - e0) }; };
  const r = run('reflect'), a = run('absorb');
  check(r.left === '11000' && a.left.endsWith('000') && r.dE < 1 && a.dE < 1, `1.39.5 a closed box sends back neutrons of 1 and 14 MeV (a reflector's) but keeps those of 50 MeV, 1 and 5 GeV in its wall (they bounced hundreds of times before), the books kept`, `1.39.5 nspall: ${JSON.stringify({ r, a })}`);
};
PARTS.sizes = async (page, check) => { // (1.39.6: free p, n, e drawn half as big; baryons as purple nucleons with their symbol)
  const X = load('all', { seed: 1 });
  const bar = ['Lam', 'Sig+', 'Xi-', 'Omg-', 'Lc+', 'Lamb', 'Omccc', 'Pc4312'].filter(k => X.XP[k]), not = ['pi+', 'K-', 'Jpsi', 'slet', 'qRem', 'wimp', 'mu-'].filter(k => X.XP[k]);
  const bOk = bar.every(X.plainBaryon) && !not.some(X.plainBaryon);
  const mOk = ['pi+', 'pi0', 'K-', 'Jpsi', 'X3872'].filter(k => X.XP[k]).every(X.plainMeson) && !['slet', 'mu-', 'wimp', 'Lam', 'G2370'].some(X.plainMeson); // (1.39.6: mesons likewise)
  const hOk = ['slet', 'Rg', 'G2370', 'qRem', 'Tcc', 'Pc4312', 'dstar', 'Sx'].every(X.plainHadron) && !['mono', 'BH', 'wimp', 'axion', 'LQ', 'Zp', 'mu-'].some(X.plainHadron); // (and the multiquarks and quark-built hypotheticals)
  X.PRESETS.empty.build(); X.placeFly({ kind: 'exo', sp: 'LQ' }, 0, 0, 1, 0); const lq = X.W.exo.find(o => o.sp === 'LQ'), apart = Math.hypot(lq.x - lq.pair.x, lq.y - lq.pair.y);
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)); loadPreset('empty'); setRunning(false); W.decayOn = false; await w(100); R.s = 100;
    const o = { e: Math.max(1.2, FREE_E_R * R.s), n: freeR(FREE_N_R, R.s), H: addNuc(1, 0, 1, 3, 1, 0, 0, false).rd * R.s };
    for (const sp of ['Lam', 'Omg-']) addExo(sp, 0, 0, 0.03, 1, 0); R.dirty = true; await w(200); return o;
  });
  if (own) { if (own.errors.length) check(false, '', '1.39.6 sizes page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(hOk && mOk && Math.abs(apart - 0.8) < 1e-9 && bOk && r.e === 6 && r.n === 10 && r.n < r.H / 3, `1.39.6 at 100 px/Å a free electron is drawn 6 px across its radius (12 before), a neutron 10 (20), a hydrogen atom ${r.H.toFixed(0)}; Λ, Σ, Ξ, Ω, charm and bottom baryons, Ωccc and pentaquarks drawn as purple nucleons, mesons, multiquarks, strangelets, R-hadrons and the glueball as balls in their colours (monopole, black hole and the fundamental ones as before); a placed leptoquark pair set 0.8 Å apart`,
    `1.39.6 sizes: baryons ${bOk} mesons ${mOk} hyp ${hOk} apart ${apart} ${JSON.stringify(r)}`);
};
PARTS.fci = async (page, check) => { // (1.39.6 item 121: the exact solver against textbook full-CI and SCF numbers)
  const X = load('all', { seed: 1 }), F = X.FCI, B = F.BOHR;
  const h2 = F.solve([1, 1], [[0, 0, 0], [0, 0, 0.735 / B]], 0, null, null), he = F.solve([2], [[0, 0, 0]], 0, null, null), h = F.solve([1], [[0, 0, 0]], 0, null, null);
  const th = 104.52 * Math.PI / 180, R = 1.809, wat = F.solve([8, 1, 1], [[0, 0, 0], [R * Math.sin(th / 2), 0, R * Math.cos(th / 2)], [-R * Math.sin(th / 2), 0, R * Math.cos(th / 2)]], 0, null, null);
  const far = F.solve([1, 1], [[0, 0, 0], [0, 0, 20]], 0, null, null);
  const xyz = [[0, 0, 0], [0.74, 0.05, 0], [1.6, 1.3, 0]], o = F.energy([1, 1, 1], xyz, 0, 0, { grad: true }); let fd = 0;
  let an = 0; for (const [Z, Rb, ch, vx] of [[[3, 1], [[0, 0, 0], [2.9, 0.4, -0.2]], 0, null], [[8, 1, 1], [[0, 0, 0], [1.8, 0.1, 0.2], [-0.5, 1.7, -0.1]], 0, [0.02, 0.04, 0.06]], [[1, 1, 1], [[0, 0, 0], [1.6, 0.1, 0], [0.7, 1.4, 0.3]], 1, null]]) { // (1.39.6: the analytic forces against central differences, in x, y, z, with an outside potential)
    const Rx = Rb.map(r => r.map(v => v * B)), a = F.energy(Z, Rx, ch, 0, { grad: true, d3: true, vext: vx }), nm = F.energy(Z, Rx, ch, 0, { grad: true, d3: true, vext: vx, numeric: true });
    for (let m = 0; m < Z.length; m++) for (let c = 0; c < 3; c++) an = Math.max(an, Math.abs(a.g[m][c] - nm.g[m][c])); }
  for (let m = 0; m < 3; m++) for (let c = 0; c < 2; c++) { const at = (d) => { const x = xyz.map(r => r.slice()); x[m][c] += d; return F.energy([1, 1, 1], x, 0, 0, {}).E; }; fd = Math.max(fd, Math.abs((at(1e-3) - at(-1e-3)) / 2e-3 - o.g[m][c])); }
  const out = { h2: +h2.E.toFixed(7), h2hf: +h2.Ehf.toFixed(7), he: +he.E.toFixed(7), h: +h.E.toFixed(7), wat: +wat.Ehf.toFixed(5), watd: wat.det, far: +(far.E - 2 * h.E).toExponential(1), fd: +fd.toExponential(1), an: +an.toExponential(1), fits: [F.fits([8, 1, 1], 0), F.fits([7, 1, 1, 1], 0), F.fits([11], 0), F.fits([8, 8], 0)] };
  check(Math.abs(h2.E + 1.137306) < 2e-6 && Math.abs(h2.Ehf + 1.116999) < 2e-6 && Math.abs(he.E + 2.807784) < 2e-6 && Math.abs(h.E + 0.4665819) < 1e-6 && Math.abs(wat.Ehf + 74.96293) < 3e-5 && wat.det === 441 && Math.abs(far.E - 2 * h.E) < 1e-6 && fd < 2e-4 && an < 1e-5 && out.fits.join() === 'true,false,false,false',
    `1.39.6 the exact solver (full CI in STO-3G): H₂ at 0.735 Å ${out.h2} Ha (the textbook −1.137306; its SCF ${out.h2hf}, −1.116999), He ${out.he} (−2.807784), H ${out.h} (−0.4665819), water's SCF ${out.wat} (Szabo and Ostlund −74.96293) over ${out.watd} arrangements; two far-apart H atoms exactly twice one (${out.far} Ha off); forces the energy's slopes to ${out.fd} eV/Å, the analytic ones the central differences' to ${out.an} eV/Å (LiH, water in an outside potential, H\u2083\u207a, in x, y, z); water fits, ammonia (3136 arrangements), Na and O₂ do not`, '1.39.6 fci: ' + JSON.stringify(out));
};
PARTS.fcigame = async (page, check) => { // (1.39.6: the exact method in the game: books, forces, the switch to GFN2 past its limit)
  const out = {};
  { const X = load('all', { seed: 5 }), W = X.W;
    X.addMolecule('H2', 0, 0, 0, 0); X.addMolecule('H2', 2.2, 0.5, 1.0, 0); X.addAtom('Na', -3, -2, { charge: 1, T: 0 });
    for (const p of W.parts) if (p.k !== X.NUC) X.kill(p);
    X.boQmMethod(5); X.boSet(2); X.forcesNoEvents(); W.T = 300; W.gamma = 0; out.fci = X.XQ.fci; out.mem = W.parts.filter(p => p.bom && !p.dead).length;
    const E0 = X.totalEnergy().total; for (let i = 0; i < 80; i++) { W.dt = X.chooseDt(); X.step(W.dt); } out.drift = +(X.totalEnergy().total - E0).toExponential(1); out.fails = X.XQ.fails;
    X.forcesNoEvents(); const all = W.parts.filter(p => !p.dead && p.k === X.NUC), Fs = all.map(p => [X.S.fx[p.i], X.S.fy[p.i]]); let worst = 0; const PE = () => X.totalEnergy().pe;
    all.forEach((p, u) => { for (const c of [0, 1]) { const A = c ? 'y' : 'x', x0 = p[A]; p[A] = x0 + 1e-3; X.gridTouch(); const e1 = PE(); p[A] = x0 - 1e-3; X.gridTouch(); const e2 = PE(); p[A] = x0; X.gridTouch(); worst = Math.max(worst, Math.abs(-(e1 - e2) / 2e-3 - Fs[u][c])); } });
    out.dF = +worst.toExponential(1); out.bonds = X.XQ.pq.map(q => +q.n.toFixed(2)); }
  { const X = load('all', { seed: 2 }), W = X.W; // (two waters: 20 electrons, past the limit: GFN2-xTB, with its own atoms)
    X.addMolecule('H2O', 0, 0, 0, 0); X.addMolecule('H2O', 2.9, 0.2, 1, 0); for (const p of W.parts) if (p.k !== X.NUC) X.kill(p);
    X.boQmMethod(5); X.boSet(2); X.forcesNoEvents(); W.gamma = 0; const E0 = X.totalEnergy().total; for (let i = 0; i < 40; i++) { W.dt = X.chooseDt(); X.step(W.dt); }
    out.two = { fci: X.XQ.fci, mem: W.parts.filter(p => p.bom && !p.dead).length, drift: +(X.totalEnergy().total - E0).toExponential(1) }; }
  check(out.fci && out.mem === 4 && Math.abs(out.drift) < 1e-3 && out.fails === 0 && out.dF < 1e-3 && out.bonds.length === 2 && out.bonds.every(b => b > 0.9 && b < 1.05) && out.two.fci === false && out.two.mem === 6 && Math.abs(out.two.drift) < 0.01,
    `1.39.6 the exact method in the game: two H₂ beside a Na⁺, solved exactly, keep their energy over 80 insulated steps to ${out.drift} eV, forces the total energy's slopes to ${out.dF} eV/Å, Mayer bond orders ${out.bonds.join(', ')}; two waters (20 electrons) go to GFN2-xTB (drift ${out.two.drift} eV)`, '1.39.6 fcigame: ' + JSON.stringify(out));
};
PARTS.ringh2 = async (page, check) => { // (bug fix 1.39.6: π-stacking in 3-D asked an H₂'s hydrogens about each other forever)
  const X = load('all', { seed: 1 }); X.PRESETS.empty.build(); X.setBox(20, 20); X.world3d(20); X.addMolecule('H2', 0, 0, 0, 300); X.SITES.pi = true;
  let r; try { r = X.ringType(X.W.parts.find(p => p.Z === 1)); } catch (e) { r = e.message; }
  check(r === 0, '1.39.6 π-stacking in 3-D takes an H₂ (its hydrogens on no carbon: no ring)', '1.39.6 ringh2: ' + r);
};
PARTS.realsw = async (page, check) => { // (1.39.6 item 121: the Maximum realism switch)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)); loadPreset('empty'); setRunning(false); await w(50);
    setSetting('rpPol', false); setSetting('pi', 8); setSetting('rpExo', false);
    const o = { row: !!$('setReal'), btn5: !!document.querySelector('#segXq [data-v="5"]'), def: SET_DEF.real, exp: SET_EXP.includes('real') };
    $('setReal').checked = true; $('setReal').dispatchEvent(new Event('change'));
    o.on = { real: SET.real, xq: SET.xq, bo: SET.bo, method: XQ.method, qm: BO.qm, pi: SET.pi, beads: PI.on ? PI.P : 0, ultra: W.ultra, waveF: SET.waveF, rc: SET.rc, dt: SET.dtMax, rpPol: SET.rpPol, rpExo: SET.rpExo, xspin: SET.xspin, summary: expSummary().slice(0, 60) };
    $('setModal').hidden = false; syncSettings(); o.cost = $('realCost').textContent.slice(0, 30); $('setModal').hidden = true;
    addMolecule('H2', 0, 0, 0, 300); for (let i = 0; i < 2; i++) { W.dt = chooseDt(); step(W.dt); } o.fci = XQ.fci;
    store('settings', JSON.stringify(SET)); Object.assign(SET, SET_DEF); settingsLoad(); o.reload = { real: SET.real, rpExo: SET.rpExo, rpPol: SET.rpPol, pi: SET.pi }; // (a start: back to off, the kept switches as they were)
    Object.assign(SET, { real: true }); store('realPrev', JSON.stringify({ rpPol: false, pi: 8, rpExo: false, bo: 0, xq: 1, ultra: false })); realSet(false);
    o.off = { real: SET.real, xq: SET.xq, bo: SET.bo, pi: SET.pi, rpPol: SET.rpPol, rpExo: SET.rpExo, qm: BO.qm, ultra: W.ultra };
    expResetAll(); o.reset = Object.keys(expOn()); loadPreset('empty'); return o;
  });
  if (own) { if (own.errors.length) check(false, '', '1.39.6 realsw page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const on = r.on, off = r.off;
  check(r.row && r.btn5 && r.def === false && r.exp && on.real && on.xq === 5 && on.bo === 2 && on.method === 5 && on.qm && on.pi === 32 && on.ultra && on.waveF === 'full' && on.rc === 12 && on.dt === 0.01 && on.rpPol && on.rpExo && on.xspin === 2 && r.fci && /^Measured/.test(r.cost) &&
    r.reload.real === false && r.reload.rpExo === false && r.reload.rpPol === false && r.reload.pi === 0 && !off.real && off.xq === 1 && off.bo === 0 && off.pi === 8 && off.rpPol === false && off.rpExo === false && !off.qm && !off.ultra && r.reset.length === 0,
    `1.39.6 Maximum realism (Settings → Experimental): one switch sets the exact quantum bonds, 32 beads, full waves, the ultra-realistic mode, reach 12 Å, the 0.1 fs step and every realistic switch (an H₂ is then solved exactly); turned off, each goes back to what it was; at a start it is off and the kept switches it changed are as they were`, '1.39.6 realsw: ' + JSON.stringify(r));
};
PARTS.madehypo = async (page, check) => { // (1.39.6: hypothetical particles made in collisions are in the Data tab's Made here, tagged)
  const X = load('all', { seed: 5 }), W = X.W; X.PRESETS.empty.build(); W.T = 0; W.gamma = 0; W.decayOn = false; W.wall = 'open'; W.collider = { made: {} }; X.RP.bsm = true; X.BSM.boost = 1e15;
  for (let k = 0; k < 40; k++) {
    for (const p of W.parts) X.kill(p); W.parts = []; W.exo = []; W.rays = []; X.forcesNoEvents();
    const a = X.addNuc(1, 0, 0, -0.01, 0, 0, 0, false), b = X.addNuc(1, 0, 0, 0.01, 0, 0, 0, false), K = (100e6 / 2 - 938.272) * 1e6;
    X.setMotion(a, K, 1, 0); X.setMotion(b, K, -1, 0); X.forcesNoEvents(); const P = X.add4(X.p4of(a, true), X.p4of(b, true)); X.nnInelastic(a, b, 0, 0, P, X.mass4(P));
  }
  const hyp = W.made ? [...W.made.part.keys()].filter(k => X.XP[k].hypo) : [];
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const rows = await page.evaluate(() => { W.made = null; noteMade([{ t: 'x', sp: 'BH' }, { t: 'x', sp: 'wimp' }, { t: 'x', sp: 'pi0' }], [], 'test'); renderMade(); const r = [...$('dMade').querySelectorAll('tr')].map(t => t.innerText.replace(/\s+/g, ' ')); W.made = null; renderMade(); return r; });
  if (own) await own.browser.close();
  const tag = (s) => rows.some(r => r.includes(s) && r.includes('hypothetical'));
  check(hyp.length >= 2 && tag('black hole') && tag('WIMP') && rows.some(r => r.includes('WIMP') && r.includes('stable')) && !rows.some(r => r.includes('pion') && r.includes('hypothetical')),
    `1.39.6 hypothetical particles made in collisions (${hyp.join(', ')}) are listed in Made here, tagged "hypothetical" (a pion is not), a WIMP's life as stable`, '1.39.6 madehypo: ' + JSON.stringify({ hyp, rows }));
};
PARTS.clearprod = async (page, check) => { // (1.39.6: Clear chamber in the collider panel: the products go, the machine, beams and target stay)
  const out = {};
  for (const [kind, a, b, E] of [['linear', 'p', 'pbar', 1e9], ['ring', 'pos', 'e', 2e9], ['fixed', 'p', 'p', 1e9]]) {
    const X = load('all', { seed: 3 }), W = X.W;
    X.PRESETS[kind === 'linear' ? 'linac' : 'ring'].build(); X.setupCollider(kind, a, b, E); X.settleOverlaps(); W.baseSpf = W.simPerFrame;
    for (let f = 0; f < 3000 && !(W.collider.hits > 3 || (W.collider.sent || 0) > 2 && W.parts.some(p => !p.dead && !p.beam && !p.tgt)); f++) X.simFrame(1 / 60, 1e9);
    const cnt = () => ({ beams: W.parts.filter(p => !p.dead && p.beam).length + W.exo.filter(o => !o.dead && o.xb).length, tgt: W.parts.filter(p => !p.dead && p.tgt).length, prod: W.parts.filter(p => !p.dead && !p.beam && !p.tgt).length + W.exo.filter(o => !o.dead && !o.xb).length + W.rays.length + W.flights.length + W.tracks.filter(t => !t.beam).length });
    const b0 = cnt(), made = JSON.stringify(W.collider.made || {}), n = X.clearProducts(), b1 = cnt();
    out[kind] = { before: b0, after: b1, n, kept: !!W.collider && JSON.stringify(W.collider.made || {}) === made };
  }
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  out.page = await page.evaluate(async () => { const w = (ms) => new Promise(r => setTimeout(r, ms)); loadPreset('linac'); await w(1500); const had = !!W.collider, btn = $('bClearProd'); btn.click(); const left = W.parts.filter(p => !p.dead && !p.beam && !p.tgt).length; const o = { had, btn: !!btn, shown: !!btn && btn.offsetParent !== null, still: !!W.collider, left }; loadPreset('empty'); return o; });
  if (own) { if (own.errors.length) check(false, '', '1.39.6 clearprod page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const ok = ['linear', 'ring', 'fixed'].every(k => out[k].before.prod > 0 && out[k].after.prod === 0 && out[k].after.beams === out[k].before.beams && out[k].after.tgt === out[k].before.tgt && out[k].kept) && out.fixed.before.tgt > 0 && out.page.had && out.page.btn && out.page.still && out.page.left === 0;
  check(ok, `1.39.6 Clear chamber (the collider panel): the products go (linear ${out.linear.n}, ring ${out.ring.n}, fixed target ${out.fixed.n}, with light and tracks), the collider, its beams, its target and the list of what was made stay`, '1.39.6 clearprod: ' + JSON.stringify(out));
};
PARTS.exoatoms = async (page, check) => { // (1.39.6: exotic atoms: the Push/Pull tool, meeting each other, their nucleus's colour, their orbits' clock, shells view)
  const out = {};
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 2 }), W = X.W; X.PRESETS[d3 ? 'd3empty' : 'empty'].build(); W.T = 0; W.gamma = 0; W.decayOn = false;
    const z = (o) => { if (d3) { o.z = 0; o.uz = 0; } return o; };
    const a = z(X.addExo('muP', -3, 0.05, 20, 1, 0)), b = z(X.addExo('muD', 3, -0.05, 20, -1, 0)), c = z(X.addExo('oPs', -3, 6, 5, 1, 0)), e = z(X.addExo('Mu', 3, 6.05, 5, -1, 0));
    const K0 = a.KE + b.KE + c.KE + e.KE, n0 = W.count.muScat || 0;
    for (let i = 0; i < 3000 && (W.count.muScat || 0) - n0 < 2; i++) X.step(0.002);
    const r = { meets: (W.count.muScat || 0) - n0, dK: +(a.KE + b.KE + c.KE + e.KE - K0).toExponential(1) };
    const Y = load('all', { seed: 2 }), V = Y.W; Y.PRESETS[d3 ? 'd3empty' : 'empty'].build(); V.T = 0; V.decayOn = false;
    const m = z(Y.addExo('muP', 4, 0, 0, 1, 0)), ps = z(Y.addExo('oPs', -4, 0, 0, 1, 0));
    V.tool = { active: true, type: 'pull', x: 0, y: 0, z: 0, R: 12, s: 100 }; for (let i = 0; i < 200; i++) Y.step(0.002);
    r.pull = { mu: +m.KE.toFixed(3), muIn: m.ux < 0, ps: +ps.KE.toFixed(3), psIn: ps.ux > 0 };
    out[d3 ? 'd3' : 'flat'] = r;
  }
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1000, height: 700 }, settle: 800 }); page = own.page; }
  out.page = await page.evaluate(async () => {
    const w = (ms) => new Promise(r => setTimeout(r, ms)); loadPreset('empty'); setRunning(false); W.decayOn = false;
    addExo('muP', 0, 0, 0, 1, 0); const C = addAtom('C', 5, 0, { T: 0 }); C.muB = { m: 0, Eb: 1, sp: 'pi-', n: 1, zx: 1, n0: 1 };
    R.cx = 0; R.cy = 0; zoomAt(w2sx(0), w2sy(0), 5); R.view.bohr = 'auto'; W.dirty++; await w(400);
    const n0 = nucleusSprite; let pz = 0; nucleusSprite = function (Z, N, ...r) { if (Z === 1 && N === 0) pz++; return n0.call(this, Z, N, ...r); }; W.dirty++; await w(300); nucleusSprite = n0; const px = [pz];
    const o0 = muOrbit; let calls = 0; muOrbit = function (...a) { calls++; return o0.apply(this, a); };
    R.view.bohr = 'on'; R.cx = 5; W.dirty++; await w(400); muOrbit = o0; R.view.bohr = 'auto';
    const src = exoAtomPic.toString() + exoInside.toString() + o0.toString();
    loadPreset('empty'); return { px, shellCalls: calls, rtClock: /W\.rt \* [46]/.test(src), atClock: /W\.at \* 6/.test(src) };
  });
  if (own) { if (own.errors.length) check(false, '', '1.39.6 exoatoms page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const ok = ['flat', 'd3'].every(k => out[k].meets >= 2 && Math.abs(out[k].dK) < 1e-9 && out[k].pull.mu > 0.5 && out[k].pull.muIn && out[k].pull.ps > 0.5 && out[k].pull.psIn) &&
    out.page.px[0] > 0 && out.page.shellCalls > 0 && !out.page.rtClock && out.page.atClock;
  check(ok, `1.39.6 exotic atoms: μp and μd, o-Ps and muonium bounce off each other (kinetic energy kept to ${out.flat.dK} eV flat, ${out.d3.dK} in 3-D); the Attract tool pulls them in (μp ${out.flat.pull.mu} eV, o-Ps ${out.flat.pull.ps} eV); μp's middle a red proton, not green; a pionic atom's orbit in the shells view; the orbits on the simulation's clock`, '1.39.6 exoatoms: ' + JSON.stringify(out));
};
PARTS.hypohad = async (page, check) => { // (1.39.6: strangelets, sexaquarks, R-hadrons collide; free leptons' sizes)
  const out = {};
  for (const d3 of [false, true]) {
    const r = {};
    for (const pair of [['slet', 'slet'], ['Sx', 'Sx'], ['slet', 'C'], ['Sx', 'O']]) {
      const X = load('all', { seed: 4 }), W = X.W; X.PRESETS[d3 ? 'd3empty' : 'empty'].build(); W.T = 0; W.gamma = 0; W.decayOn = false; W.wall = 'reflect';
      const z = (o) => { if (d3) { o.z = 0; if ('uz' in o || o.ux !== undefined) o.uz = 0; } return o; };
      const a = z(X.addExo(pair[0], -3, 0.02, 2e3, 1, 0)), b = X.XP[pair[1]] ? z(X.addExo(pair[1], 3, -0.02, 2e3, -1, 0)) : X.addAtom(pair[1], 3, 0, { T: 0 }); if (d3 && !X.XP[pair[1]]) b.z = 0;
      X.forcesNoEvents(); const books = () => X.totalEnergy().total - W.ledger.nuc + W.ledger.bath; let E = books(), worst = 0, turned = false;
      for (let i = 0; i < 2500 && !turned; i++) { const h0 = (W.count.hypoScat || 0) + (W.count.muScat || 0); X.step(0.0005); const e = books(); if ((W.count.hypoScat || 0) + (W.count.muScat || 0) > h0) { worst = Math.max(worst, Math.abs(e - E)); turned = true; } E = e; }
      r[pair.join('+')] = { turned, dE: +worst.toExponential(1) };
    }
    out[d3 ? 'd3' : 'flat'] = r;
  }
  const X = load('all', { seed: 1 }); out.lep = { far: X.lepR(10), near: X.lepR(4000), mu: X.lepR(4000) * X.LEP_HEAVY };
  const ok = ['flat', 'd3'].every(k => Object.values(out[k]).every(v => v.turned && v.dE < 1e-6)) && out.lep.near <= 3.2 && out.lep.mu > out.lep.near && out.lep.far >= 1.2;
  check(ok, `1.39.6 strangelets and sexaquarks bounce off each other and turn off nuclei, the books exact at each hit (flat and 3-D); a free electron no bigger than ${out.lep.near} px zoomed in, a muon ${out.lep.mu.toFixed(2)} (an electron was 50 px beside a 2.3 px muon)`, '1.39.6 hypohad: ' + JSON.stringify(out));
};
PARTS.notices = async (page, check) => { // (1.39.6: other people's work named in Help, the notices and licence texts in the page and beside the Windows app)
  const fs = require('fs'), root = path.join(__dirname, '..'), files = ['LICENSE.md', 'THIRD-PARTY-NOTICES.md', 'LICENSES/LGPL-3.0.txt', 'LICENSES/GPL-3.0.txt', 'LICENSES/Apache-2.0.txt', 'gx/axtb/NOTICE', 'gx/CRATES.md'], top = ['COPYING', 'COPYING.LESSER', 'LICENSE', 'LICENSE.txt'].filter(f => fs.existsSync(path.join(root, f))); // (1.44.1: LICENSE.md, and no licence text in the top folder for GitHub to take for the whole)
  const have = files.every(f => fs.existsSync(path.join(root, f))), built = fs.readFileSync(path.join(root, 'dist', 'atom-forge.html'), 'utf8');
  const stage = fs.readFileSync(path.join(root, 'tools', 'stage-app.js'), 'utf8'), staged = files.every(f => stage.includes("'" + f + "'"));
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)); openHelp(); await w(50);
    const d = $('licDet'), t = $('licText'), h = $('helpModal').textContent, o = { own: /No licence is granted for the rest/.test(AF_NOTICES) && AF_NOTICES.indexOf('Atom Forge: its licence') < AF_NOTICES.indexOf('=== Notices'), sec: /Other people’s work/.test(h), lgpl: /GNU Lesser General Public License, version 3 or later/.test(h), repo: /github\.com\/graybob74\/atom-forge/.test(h), det: !!d, closed: !!d && !d.open };
    if (d) { d.open = true; await w(50); const tx = t.textContent, b = t.getBoundingClientRect(), hb = document.querySelector('#helpModal .hbody').getBoundingClientRect();
      Object.assign(o, { len: tx.length, notices: /tblite/.test(tx) && /simple-dftd3/.test(tx) && /dftd4/.test(tx) && /mctc-lib/.test(tx), axtb: /axtb: upstream work/.test(tx) && /explicit permission to use g-xTB/.test(tx) && /Thomas Froitzheim and Stefan Grimme/.test(tx) && /65d0f64a9a8211f73b0738ff908b7a414975f50b/.test(tx) && /faer \| 0\.22/.test(tx), gxHelp: /g-xTB 2\.0\.1/.test(h) && /axtb/.test(h), lgplText: /GNU LESSER GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/.test(tx), gplText: /GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/.test(tx), apache: /Apache License\s+Version 2\.0, January 2004/.test(tx), fits: b.width > 200 && b.width <= hb.width && t.scrollHeight > t.clientHeight });
      d.open = false; }
    hideModal('helpModal'); return o; });
  if (own) { if (own.errors.length) check(false, '', '1.39.6 notices page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(have && staged && !top.length && r.own && /const AF_NOTICES = "/.test(built) && r.sec && r.lgpl && r.repo && r.det && r.closed && r.notices && r.axtb && r.gxHelp && r.lgplText && r.gplText && r.apache && r.fits && r.len > 50000,
    `1.39.6 other people's work: Help names the LGPL parts (tblite, simple-dftd3, dftd4) and the repository, and axtb (g-xTB), and holds the notices, axtb's own notice with the g-xTB authors' permission, the module's Rust crates and the LGPL, GPL and Apache texts (${r.len} characters, folded until opened); the same files are staged beside the Windows app's page; first of them LICENSE.md (1.44.1: other people's parts on their own licences, no licence granted for the rest), and no licence text is left in the top folder`,
    '1.39.6 notices: ' + JSON.stringify({ have, staged, top, built: /const AF_NOTICES = "/.test(built), ...r }));
};
PARTS.gxtb = async (page, check) => { // (item 122: the g-xTB module itself, against the unchanged axtb program's numbers; its outside potential)
  const ref = require('./fixtures/gxtb-ref.json'), X = load(null, { seed: 1 }), GX = X.GX; X.gxLoad();
  if (!GX.on) { check(false, '', 'item 122 g-xTB module: not loaded (' + GX.note + ')'); return; }
  const EH = GX.EH, B = GX.BOHR, o = { dE: 0, dg: 0, dq: 0, n: 0 };
  GX.ACC = 1; // (the program's own thresholds, for its own numbers)
  for (const m of Object.values(ref.mols)) { const r = GX.energy(m.Z, m.xyz, m.q, null, { grad: true }); o.n++;
    o.dE = Math.max(o.dE, Math.abs(r.E / EH - m.E)); for (let i = 0; i < m.Z.length; i++) { o.dq = Math.max(o.dq, Math.abs(r.q[i] - m.charges[i])); for (let c = 0; c < 3; c++) o.dg = Math.max(o.dg, Math.abs(r.g[i][c] * B / EH - m.grad[i][c])); } }
  check(o.n === 9 && o.dE < 1e-9 && o.dg < 1e-9 && o.dq < 1e-9,
    `item 122 g-xTB: the module (WebAssembly, with Atom Forge's changes) gives the unchanged axtb program's g-xTB 2.0.1 on ${o.n} molecules, ions and a radical (energies within ${o.dE.toExponential(0)} Eh, gradients ${o.dg.toExponential(0)} Eh/bohr, charges ${o.dq.toExponential(0)})`, 'item 122 g-xTB reference: ' + JSON.stringify(o));
  // the outside potential: E gains sum q v, dE/dv_A = q_A, and the forces are still the energy's slopes
  GX.ACC = 1e-5; X.gxForget();
  { const m = ref.mols.water_dimer, n = m.Z.length, v = m.Z.map((z, i) => 0.03 * Math.sin(1.7 * i + 0.3) + 0.01), r = GX.energy(m.Z, m.xyz, m.q, null, { grad: true, vext: v }), r0 = GX.energy(m.Z, m.xyz, m.q, null, {});
    let sum = 0, dq = 0, dg = 0; for (let i = 0; i < n; i++) sum += r.q[i] * v[i] * EH;
    for (let a = 0; a < n; a++) { const vp = v.slice(), vm = v.slice(); vp[a] += 1e-4; vm[a] -= 1e-4; dq = Math.max(dq, Math.abs((GX.energy(m.Z, m.xyz, m.q, null, { vext: vp }).E - GX.energy(m.Z, m.xyz, m.q, null, { vext: vm }).E) / (2e-4 * EH) - r.q[a])); }
    const d = 3e-4; for (let a = 0; a < n; a++) for (let c = 0; c < 3; c++) { const e = [-2, -1, 1, 2].map((k) => { const x = m.xyz.map((q) => q.slice()); x[a][c] += k * d; return GX.energy(m.Z, x, m.q, null, { vext: v }).E; }); dg = Math.max(dg, Math.abs((e[0] - 8 * e[1] + 8 * e[2] - e[3]) / (12 * d) - r.g[a][c])); }
    const pol = r.E - r.Eext - r0.E;
    check(Math.abs(r.Eext - sum) < 1e-9 && dq < 1e-6 && dg < 1e-6 && pol > 1e-4 && pol < 0.5,
      `item 122 g-xTB: an outside potential at each atom (the charges around the quantum atoms) enters the calculation: dE/dv = the atom's charge (within ${dq.toExponential(0)}), the forces are the energy's slopes with it (${dg.toExponential(0)} eV/Å), the electrons give way (their own energy up ${pol.toFixed(3)} eV)`, 'item 122 g-xTB outside potential: ' + JSON.stringify({ Eext: r.Eext, sum, dq, dg, pol })); }
  // free atoms in their lowest spin state, at g-xTB's own 0 K: water's atomization energy (10.08 eV from experiment, without zero-point energy)
  GX.ACC = 0.01; X.gxForget();
  { const w = ref.mols.water, At = GX.atomE(8) + 2 * GX.atomE(1) - GX.energy(w.Z, w.xyz, 0, null, {}).E, O = GX.atomE(8) / EH;
    check(Math.abs(At - 10.08) < 0.15 && Math.abs(O + 75.07663) < 1e-4, `item 122 g-xTB: free atoms in their lowest spin state (O −75.0766 Eh, a triplet): water takes ${At.toFixed(2)} eV to take apart (10.08 measured)`, 'item 122 g-xTB atoms: ' + JSON.stringify({ At, O })); }
};
PARTS.gxgame = async (page, check) => { // (item 122: g-xTB as the game's quantum method 6: books, forces, 3-D, the same run twice, a step it does not settle, a page without the module)
  const go = (X, k) => { const W = X.W; for (let i = 0; i < k; i++) { W.dt = X.chooseDt(); X.step(W.dt); } };
  const mk = (seed, build, o = {}) => { const X = load('all', { seed, ...o }), W = X.W; if (o.d3) { X.PRESETS.empty.build(); X.setBox(20, 20); X.world3d(20); } build(X); for (const p of W.parts) if (p.k !== X.NUC) X.kill(p); if (o.d3) X.settleOverlaps(); X.boQmMethod(6); X.boSet(2); X.forcesNoEvents(); W.gamma = 0; return X; };
  const slopes = (X, dims) => { const W = X.W; X.forcesNoEvents(); const all = W.parts.filter(p => !p.dead && p.k === X.NUC), Fs = all.map(p => [X.S.fx[p.i], X.S.fy[p.i], X.S.fz[p.i]]); let worst = 0; const PE = () => X.totalEnergy().pe;
    all.forEach((p, u) => { for (let c = 0; c < dims; c++) { const A = 'xyz'[c], x0 = p[A]; p[A] = x0 + 1e-3; X.gridTouch(); const e1 = PE(); p[A] = x0 - 1e-3; X.gridTouch(); const e2 = PE(); p[A] = x0; X.gridTouch(); worst = Math.max(worst, Math.abs(-(e1 - e2) / 2e-3 - Fs[u][c])); } }); X.forcesNoEvents(); return worst; };
  const ions = (X) => { X.addMolecule('H2O', 0, 0, 0, 0); X.addMolecule('H2O', 2.9, 0.2, 1, 0); X.addAtom('Na', -3.2, -2, { charge: 1, T: 0 }); X.addAtom('Cl', 3.5, 3.4, { charge: -1, T: 0 }); };
  const state = (X) => X.W.parts.map(p => [p.x, p.y, p.vx, p.vy]).flat(), same = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  { const X = mk(2, ions), W = X.W, o = { method: X.XQ.method, gx: X.XQ.gx, mem: W.parts.filter(p => p.bom && !p.dead).length, E: X.BO.E, bonds: X.XQ.pq.filter(q => q.n > 0.5).length };
    o.dF = slopes(X, 2); const E0 = X.totalEnergy().total; go(X, 100); o.drift = X.totalEnergy().total - E0; o.miss = X.XQ.gxMiss || 0; o.fails = X.XQ.fails;
    check(o.method === 6 && o.gx && o.mem === 6 && o.bonds === 4 && o.E < -18.5 && o.E > -21 && o.dF < 3e-4 && Math.abs(o.drift) < 3e-4 && !o.miss && !o.fails,
      `item 122 g-xTB in the game (quantum method 6): two waters beside Na⁺ and Cl⁻ are six members with four O–H bonds, ${(-o.E).toFixed(2)} eV below their atoms; forces are the energy's slopes (${o.dF.toExponential(0)} eV/Å) and the insulated books keep to ${Math.abs(o.drift).toExponential(0)} eV over 100 steps`, 'item 122 g-xTB game: ' + JSON.stringify(o)); }
  { const a = mk(3, ions), b = mk(3, ions), c = mk(3, ions); go(a, 40); go(b, 40); for (let i = 0; i < 40; i++) { go(c, 1); c.totalEnergy(); c.totalEnergy(); }
    const ab = same(state(a), state(b)), ac = same(state(a), state(c));
    check(ab && ac, 'item 122 g-xTB: the same setup run twice gives the same run to the last bit, also with the energy read twice after every step (a measurement leaves the next step\'s start alone)', 'item 122 g-xTB reproducible: ' + JSON.stringify({ ab, ac })); }
  { const X = mk(3, (Y) => { Y.addMolecule('H2O', 0, 0, 0, 300); Y.addMolecule('NH3', 3.0, 0.4, 1, 300); }, { d3: true }), W = X.W; go(X, 30);
    const o = { d3: !!W.d3, z: Math.max(...W.parts.filter(p => !p.dead).map(p => Math.abs(p.z))), dF: slopes(X, 3) }; const E0 = X.totalEnergy().total; go(X, 100); o.drift = X.totalEnergy().total - E0; o.gx = X.XQ.gx;
    check(o.d3 && o.gx && o.z > 0.2 && o.dF < 3e-4 && Math.abs(o.drift) < 3e-4, `item 122 g-xTB in 3-D: water and ammonia in space (atoms up to ${o.z.toFixed(1)} Å out of the plane): forces are the slopes in all three directions (${o.dF.toExponential(0)} eV/Å), books within ${Math.abs(o.drift).toExponential(0)} eV over 100 steps`, 'item 122 g-xTB 3-D: ' + JSON.stringify(o)); }
  { // a step g-xTB does not settle is GFN2-xTB's, the jump between the two methods booked to the bath both ways (here forced: one iteration allowed for three steps)
    const X = mk(2, (Y) => { Y.addMolecule('H2O', 0, 0, 0, 300); Y.addMolecule('H2O', 2.9, 0.2, 1, 300); Y.addAtom('Na', -3.2, -2, { charge: 1, T: 0 }); }), W = X.W, GX = X.GX, T = () => X.totalEnergy().total;
    go(X, 20); const E0 = T(), b0 = W.ledger.bath, o = {};
    GX.MAXIT = 1; X.gxForget(); go(X, 3); o.gfn2 = !X.XQ.gx; o.miss = X.XQ.gxMiss; o.jump = T() - E0; o.open1 = o.jump + W.ledger.bath - b0;
    GX.MAXIT = 250; X.gxForget(); go(X, 20); o.back = X.XQ.gx; o.swaps = GX.swaps; o.end = T() - E0; o.open2 = o.end + W.ledger.bath - b0;
    check(o.gfn2 && o.miss === 3 && o.back && o.swaps === 2 && Math.abs(o.jump) > 0.3 && Math.abs(o.open1) < 0.03 && Math.abs(o.open2) < 0.01,
      `item 122 g-xTB: three steps it was not let settle were GFN2-xTB's; the ${Math.abs(o.jump).toFixed(2)} eV between the two methods went to the heat bath and came back (books open by ${Math.abs(o.open1).toExponential(0)} eV meanwhile, ${Math.abs(o.open2).toExponential(0)} eV after)`, 'item 122 g-xTB fallback: ' + JSON.stringify(o)); }
  { const X = load('all', { seed: 2, gxtb: false }); X.boQmMethod(2); X.boQmMethod(6); const o = { method: X.XQ.method, want: X.XQ.want, on: X.GX.on };
    const Y = load('all', { seed: 2 }); Y.boQmMethod(6); Y.boQmMethod(2); o.left = Y.XQ.method; o.calcs = Y.GX.calcs.size;
    check(o.method === 2 && o.want === 6 && !o.on && o.left === 2 && o.calcs === 0, 'item 122 g-xTB: without the module (or without WebAssembly) choosing it leaves the method as it was; leaving it drops its calculators', 'item 122 g-xTB no module: ' + JSON.stringify(o)); }
  { // a hot mixture of eight molecules, 22 atoms, 150 steps
    const X = load('all', { seed: 6 }), W = X.W; ['H2', 'O2', 'H2', 'H2O', 'CH4', 'O2', 'H2', 'NH3'].forEach((m, i) => X.addMolecule(m, -6 + 4 * (i % 4) + 0.3 * X.rnd(), -2.5 + 5 * Math.floor(i / 4) + 0.3 * X.rnd(), 6.28 * X.rnd(), 0));
    for (const p of W.parts) if (p.k !== X.NUC) X.kill(p); X.boQmMethod(6); X.boSet(2); for (const p of W.parts) if (p.k === X.NUC && !p.dead) { const s = Math.sqrt(8.617e-5 * 2500 / p.m); p.vx = s * X.gauss(); p.vy = s * X.gauss(); }
    X.forcesNoEvents(); W.gamma = 0; const E0 = X.totalEnergy().total, b0 = W.ledger.bath; let worst = 0; for (let i = 0; i < 150; i++) { go(X, 1); worst = Math.max(worst, Math.abs(X.totalEnergy().total - E0 + W.ledger.bath - b0)); }
    const o = { mem: W.parts.filter(p => p.bom && !p.dead).length, worst, miss: X.XQ.gxMiss || 0, fails: X.XQ.fails, it: X.XQ.it / X.XQ.calls, traps: X.GX.traps };
    check(o.mem === 22 && o.worst < 0.02 && !o.fails && !o.traps && o.miss <= 2, `item 122 g-xTB: eight molecules (22 atoms) at 2500 K for 150 steps: every step settled (${o.it.toFixed(0)} SCF iterations a step, ${o.miss} left to GFN2-xTB), books within ${o.worst.toExponential(0)} eV`, 'item 122 g-xTB mixture: ' + JSON.stringify(o)); }
  // in the page: the module is compiled when the method is first chosen (off the main thread), the method changes when it is ready
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)), o = { had: typeof GXTB_WASM_B64 === 'string' && GXTB_WASM_B64.length, early: GX.on };
    PRESETS.empty.build(); addMolecule('H2O', 0, 0, 0, 300); addMolecule('H2O', 2.9, 0.2, 1, 300); for (const p of W.parts) if (p.k !== NUC) kill(p);
    const m0 = XQ.method; boSet(2); boQmMethod(6); o.atOnce = XQ.method; for (let i = 0; i < 100 && XQ.method !== 6; i++) await w(50);
    o.method = XQ.method; o.note = GX.note; forcesNoEvents(); W.gamma = 0; const E0 = totalEnergy().total; for (let i = 0; i < 30; i++) { W.dt = chooseDt(); step(W.dt); }
    o.gx = XQ.gx; o.drift = totalEnergy().total - E0; o.E = BO.E; o.bonds = XQ.pq.filter(q => q.n > 0.5).length; boQmMethod(m0); boSet(0); PRESETS.empty.build(); return o; });
  if (own) { if (own.errors.length) check(false, '', 'item 122 g-xTB page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(r.had > 2e6 && !r.early && r.method === 6 && r.gx && r.bonds === 4 && Math.abs(r.drift) < 3e-4 && r.E < -18.5 && r.E > -21,
    `item 122 g-xTB in the page: the module (${(r.had * 0.75 / 1e6).toFixed(1)} MB, carried in the page) is compiled only when the method is chosen; two waters then run on it (${(-r.E).toFixed(2)} eV below their atoms, books within ${Math.abs(r.drift).toExponential(0)} eV over 30 steps)`, 'item 122 g-xTB page: ' + JSON.stringify(r));
};
PARTS.mustore = async (page, check) => { // (1.39.6 item 123: a slow μ⁺ among the atoms, pulled by every charge)
  const out = {};
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 3 }), W = X.W; X.PRESETS[d3 ? 'd3empty' : 'empty'].build(); W.T = 0; W.gamma = 0; W.decayOn = false; X.RP.mu = true;
    const e = X.addLepton(X.ELEC, -2, 0, 0, 0); if (d3) e.z = 0;
    const m = X.addExo('mu+', 2, 0, 0, 1, 0); if (d3) { m.z = 0; m.uz = 0; }
    X.forcesNoEvents(); const books = () => X.totalEnergy().total - W.ledger.nuc + W.ledger.bath, E0 = books(); let E = E0, conv = 0, rec = -1;
    for (let i = 0; i < 20000 && rec < 0; i++) { X.step(0.0005); const b = books(); if (i === 0) conv = Math.abs(b - E); E = b; const mu = W.parts.find(p => !p.dead && p.mu); if (mu && mu.ne > 0) rec = i; }
    const mu = W.parts.find(p => !p.dead && p.mu);
    out[d3 ? 'd3' : 'flat'] = { exo: W.exo.filter(o => !o.dead).length, made: mu ? X.speciesLabel(mu) : null, fs: +(rec * 0.0005 * 10.18).toFixed(2), conv: +conv.toExponential(1), drift: +(books() - E0).toExponential(1), light: +W.ledger.escaped.toFixed(2) };
  }
  const ok = ['flat', 'd3'].every(k => out[k].exo === 0 && out[k].made === 'Mu' && out[k].fs > 0.2 && out[k].conv < 1e-6 && Math.abs(out[k].drift) < 5e-3 && out[k].light > 5);
  check(ok, `1.39.6 a slow μ⁺ becomes a bare μ⁺ among the atoms (books exact, ${out.flat.conv} eV): placed 4 Å from an electron, the two pull together and make muonium in ${out.flat.fs} fs, ${out.flat.light} eV leaving as light (3-D ${out.d3.fs} fs)`, '1.39.6 mustore: ' + JSON.stringify(out));
};
PARTS.antixa = async (page, check) => { // (1.39.6 item 124: μ⁺, π⁺, K⁺ caught by antiatoms, the mirror of the exotic atoms)
  const books = (X) => X.totalEnergy().total - X.W.ledger.nuc + X.W.ledger.bath;
  const chg = (X) => { const W = X.W; let q = (W.ledger.qOut || 0) + (W.ledger.qWall || 0) + (W.ledger.qObj || 0); for (const p of W.parts) if (!p.dead) q += p.q; for (const o of W.exo) if (!o.dead) q += o.q; return Math.round(q * 1e6) / 1e6; };
  const r = {}; let ok = true;
  for (const [sp, Z, A, want] of [['mu+', 1, 1, /μ⁺ caught by H̄ → μ⁺p̄/], ['mu+', 6, 12, /μ⁺ caught by C̄/], ['pi+', 8, 16, /π⁺ \+ \S*O/], ['K+', 1, 1, /K⁺ \+ p̄ → .*(Λ̄|Σ̄)/], ['pi+', 1, 1, /π⁺ \+ p̄ → n̄/]]) {
    const X = load('all', { seed: 7 }), W = X.W; X.PRESETS.empty.build(); W.T = 0; W.gamma = 0; W.decayOn = true; W.warp = 1e6; X.RP.exo = true; X.RP.mu = true;
    const tg = X.addNuc(Z, A - Z, Z, 0, 0, 0, 0, true); X.addExo(sp, 0.8, 0, 5, -1, 0);
    X.forcesNoEvents(); const Q0 = chg(X); let E = books(X), worst = 0; const evs = new Set();
    for (let i = 0; i < 3000; i++) { X.step(0.0005); const e = books(X); worst = Math.max(worst, Math.abs(e - E)); E = e; for (const ev of W.events) evs.add(ev.text); }
    const txt = [...evs].join(' | '), matter = W.parts.some(p => !p.dead && p.k === X.NUC && p.Z + p.N > 0 && !p.anti && p.Z > 0);
    r[sp + Z] = { worst: +worst.toExponential(1), q: chg(X) === Q0, matter, re: want.test(txt), txt: txt.slice(0, 120) };
    if (!(worst < 1e-3 && chg(X) === Q0 && !matter && want.test(txt))) ok = false;
  }
  check(ok, `1.39.6 antimatter's exotic atoms: a μ⁺ caught by antihydrogen (μ⁺p̄) and by anticarbon, a π⁺ by antioxygen and antihydrogen, a K⁺ by antihydrogen (→ Λ̄ or Σ̄): their antiparticles' cascades and absorptions mirrored, books and charge exact, nothing of matter made`, '1.39.6 antixa: ' + JSON.stringify(r));
};
PARTS.gxspin = async (page, check) => { // (item 122, stage 2: g-xTB's spins: bonds breaking into radicals, O₂ and atoms in their ground states, the books)
  const go = (X, k, each) => { const W = X.W; for (let i = 0; i < k; i++) { W.dt = X.chooseDt(); X.step(W.dt); if (each) each(i); } };
  const mk = (seed, build) => { const X = load('all', { seed }), W = X.W; build(X); for (const p of W.parts) if (p.k !== X.NUC) X.kill(p); X.boQmMethod(6); X.boSet(2); X.forcesNoEvents(); W.gamma = 0; return X; };
  const nuc = (X) => X.W.parts.filter(p => !p.dead && p.k === X.NUC), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), books = (X, E0, b0) => X.totalEnergy().total - E0 + X.W.ledger.bath - b0;
  { // the module: the parted state of H₂ (two spin channels, as many up as down), found from the paired one
    const X = load(null, { seed: 1 }), GX = X.GX; X.gxLoad(); const Z = [1, 1], EH = GX.atomE(1), at = (R) => [[0, 0, 0], [R, 0, 0]], o = {};
    const two = (R) => { const r = GX.energy(Z, at(R), 0, 0, { sig: 'a', pair: true }), b = GX.energy(Z, at(R), 0, 0, { sig: 'a', unrestricted: true, part: 0.5 }); return [r.E - 2 * EH, b.E - 2 * EH, Math.abs(b.mag[0]), b.mag[0] + b.mag[1]]; };
    o.near = two(1.2); o.mid = two(1.5); o.far = two(2.2); o.wide = two(4.0); let t = GX.energy(Z, at(2.2), 0, 2, { sig: 'a' }); o.trip = t.E - 2 * EH;
    GX.ACC = 1e-5; X.gxForget(); const R0 = 1.8, g0 = (GX.energy(Z, at(R0), 0, 0, { sig: 'b', pair: true }), GX.energy(Z, at(R0), 0, 0, { sig: 'b', unrestricted: true, part: 0.5, grad: true })), d = 3e-4;
    const e = [-2, -1, 1, 2].map((k) => GX.energy(Z, at(R0 + k * d), 0, 0, { sig: 'b', unrestricted: true }).E); o.dg = Math.abs((e[0] - 8 * e[1] + 8 * e[2] - e[3]) / (12 * d) - g0.g[1][0]); o.m0 = Math.abs(g0.mag[0]);
    check(Math.abs(o.near[0] - o.near[1]) < 1e-4 && o.near[2] < 1e-3 && o.mid[1] < o.mid[0] - 0.03 && o.mid[2] > 0.3 && o.far[1] < o.far[0] - 1 && o.far[2] > 0.9 && Math.abs(o.far[3]) < 1e-6 && Math.abs(o.wide[1]) < 0.02 && o.wide[0] > 3 && o.trip > 0.1 && o.far[1] < -0.1 && o.dg < 1e-5 && o.m0 > 0.5,
      `item 122 g-xTB spins: H₂'s two electrons part beyond 1.4 Å (at 1.2 Å the two-channel calculation is the paired one; at 2.2 Å it lies ${(o.far[0] - o.far[1]).toFixed(2)} eV lower, one electron on each atom, m ±${o.far[2].toFixed(2)}); two atoms 4 Å apart are ${Math.abs(o.wide[1]).toFixed(3)} eV from free (paired: ${o.wide[0].toFixed(1)} eV up); the parted state's forces are its slopes (${o.dg.toExponential(0)} eV/Å)`, 'item 122 g-xTB spins module: ' + JSON.stringify(o)); }
  { // H₂ given 6.4 eV flies apart into two atoms; and the same run twice
    const run = () => { const X = mk(1, (Y) => Y.addMolecule('H2', 0, 0, 0, 0)), a = nuc(X), v = Math.sqrt(2 * 3.2 / a[0].m), dx = a[1].x - a[0].x, dy = a[1].y - a[0].y, d = Math.hypot(dx, dy);
      a[0].vx = -v * dx / d; a[0].vy = -v * dy / d; a[1].vx = v * dx / d; a[1].vy = v * dy / d; X.forcesNoEvents(); const E0 = X.totalEnergy().total, b0 = X.W.ledger.bath; go(X, 160);
      return { X, o: { R: dist(a[0], a[1]), E: X.BO.E, m: a.map(p => Math.abs(p.gxm || 0)), open: books(X, E0, b0), bath: X.W.ledger.bath - b0, miss: X.XQ.gxMiss || 0, ke: X.totalEnergy().ke }, bits: a.map(p => [p.x, p.y, p.vx, p.vy]).flat() }; };
    const A = run(), B = run(), o = A.o, same = A.bits.every((v, i) => Object.is(v, B.bits[i]));
    check(o.R > 8 && Math.abs(o.E) < 0.01 && o.m.every(m => m > 0.98) && Math.abs(o.open) < 0.02 && Math.abs(o.bath) < 0.05 && !o.miss && Math.abs(o.ke - (6.4 - 4.64)) < 0.1 && same,
      `item 122 g-xTB spins: H₂ given 6.4 eV comes apart into two atoms (${o.R.toFixed(0)} Å apart, ${Math.abs(o.E).toFixed(3)} eV from free, one unpaired electron each, ${o.ke.toFixed(2)} eV of motion left); the books with the bath within ${Math.abs(o.open).toExponential(0)} eV, ${Math.abs(o.bath).toFixed(3)} eV through the bath; the same run twice to the last bit`, 'item 122 g-xTB spins apart: ' + JSON.stringify({ ...o, same })); }
  { // two H atoms drifting together: no hump on the way in, a bond at the bottom
    const X = mk(1, (Y) => { Y.addAtom('H', -1.5, 0, { T: 0 }); Y.addAtom('H', 1.5, 0, { T: 0 }); }), a = nuc(X); a[0].vx = 0.05; a[1].vx = -0.05; X.forcesNoEvents();
    const st0 = X.XQ.gs.un, E0 = X.totalEnergy().total, b0 = X.W.ledger.bath, o = { parted: st0, top: -9, low: 9, Rmin: 9 };
    go(X, 420, () => { const R = dist(a[0], a[1]); if (R > 0.74) { o.top = Math.max(o.top, X.BO.E); } o.low = Math.min(o.low, X.BO.E); o.Rmin = Math.min(o.Rmin, R); }); o.open = books(X, E0, b0); o.bath = X.W.ledger.bath - b0;
    check(o.parted && o.top < 0.005 && o.low < -4.5 && o.Rmin < 0.74 && Math.abs(o.bath) < 0.1,
      `item 122 g-xTB spins: two hydrogen atoms 3 Å apart start with one unpaired electron each and fall together with no hump on the way (never above ${Math.max(o.top, 0).toFixed(3)} eV) into the bond (${o.low.toFixed(2)} eV)`, 'item 122 g-xTB spins meet: ' + JSON.stringify(o)); }
  { // O₂ and a lone O atom in their ground states; water with one hydrogen knocked out ends as OH and H
    const A = mk(1, (Y) => Y.addMolecule('O2', 0, 0, 0, 300)); go(A, 6); const B = mk(1, (Y) => Y.addAtom('O', 0, 0, { T: 0 })); go(B, 3);
    const o = { o2: A.BO.E, u: A.XQ.gs.u, atom: B.BO.E, ua: B.XQ.gs.u };
    const X = mk(1, (Y) => Y.addMolecule('H2O', 0, 0, 0, 0)), a = nuc(X), O = a.find(p => p.Z === 8), H = a.find(p => p.Z === 1), dx = H.x - O.x, dy = H.y - O.y, d = Math.hypot(dx, dy), v = Math.sqrt(2 * 7 / H.m);
    H.vx = v * dx / d; H.vy = v * dy / d; X.forcesNoEvents(); const E0 = X.totalEnergy().total, b0 = X.W.ledger.bath; o.water = X.BO.E; go(X, 250);
    Object.assign(o, { R: dist(O, H), oh: X.BO.E, mH: Math.abs(H.gxm), parted: X.XQ.gs.un || X.XQ.gs.u === 2, open: books(X, E0, b0), bath: X.W.ledger.bath - b0 });
    check(o.u === 2 && o.o2 < -4.9 && o.o2 > -5.4 && o.ua === 2 && Math.abs(o.atom) < 1e-6 && o.water < -9.8 && o.R > 6 && o.oh < -4.0 && o.oh > -4.9 && o.mH > 0.98 && o.parted && Math.abs(o.bath) < 0.05 && Math.abs(o.open) < 0.05,
      `item 122 g-xTB spins: O₂ has two unpaired electrons and lies ${(-o.o2).toFixed(2)} eV below its atoms (5.12 measured, 5.21 without zero-point energy); a lone O atom is its own free atom (${Math.abs(o.atom).toExponential(0)} eV); water with a hydrogen knocked out at 7 eV ends as OH and H (${(-o.oh).toFixed(2)} eV below the atoms, the H with one unpaired electron), ${Math.abs(o.bath).toFixed(3)} eV through the bath, the books within ${Math.abs(o.open).toExponential(0)} eV`, 'item 122 g-xTB spins O2/water: ' + JSON.stringify(o)); }
  { // a mixture with two O₂: four unpaired electrons, found in two steps; the books
    const X = load('all', { seed: 6 }), W = X.W; ['H2', 'O2', 'H2', 'H2O', 'CH4', 'O2', 'H2', 'NH3'].forEach((m, i) => X.addMolecule(m, -6 + 4 * (i % 4) + 0.3 * X.rnd(), -2.5 + 5 * Math.floor(i / 4) + 0.3 * X.rnd(), 6.28 * X.rnd(), 0));
    for (const p of W.parts) if (p.k !== X.NUC) X.kill(p); X.boQmMethod(6); X.boSet(2); for (const p of W.parts) if (p.k === X.NUC && !p.dead) { const s = Math.sqrt(8.617e-5 * 1500 / p.m); p.vx = s * X.gauss(); p.vy = s * X.gauss(); }
    X.forcesNoEvents(); W.gamma = 0; go(X, 4); const o = { u: X.XQ.gs.u, mO: nuc(X).filter(p => p.Z === 8 && Math.abs(p.gxm || 0) > 0.9).length }, E0 = X.totalEnergy().total, b0 = W.ledger.bath; let worst = 0;
    go(X, 120, () => { worst = Math.max(worst, Math.abs(books(X, E0, b0))); }); o.worst = worst; o.miss = X.XQ.gxMiss || 0; o.uEnd = X.XQ.gs.u; o.probes = X.GXS.probes;
    check(o.u === 4 && o.mO === 4 && o.worst < 0.03 && !o.miss, `item 122 g-xTB spins: eight molecules with two O₂ among them settle at four unpaired electrons (one on each oxygen atom of the O₂) within four steps; 120 steps on, the books with the bath within ${o.worst.toExponential(0)} eV (${o.probes} times the neighbouring spin states were tried)`, 'item 122 g-xTB spins mixture: ' + JSON.stringify(o)); }
};
PARTS.amcf = async (page, check) => { // (1.39.6: antimatter's muon-catalysed fusion, and antihypernuclei)
  const books = (X) => X.totalEnergy().total - X.W.ledger.nuc + X.W.ledger.bath, out = {};
  for (const d3 of [false, true]) {
    const X = load('all', { seed: 11 }), W = X.W; X.PRESETS[d3 ? 'd3empty' : 'empty'].build(); W.T = 30; W.gamma = 0; W.decayOn = true; W.warp = 3e8; X.RP.exo = true;
    for (let i = 0; i < 6; i++) { const a = X.addNuc(1, 1 + (i % 2), 1, Math.cos(i) * 1.2, Math.sin(i) * 1.2, 0, 0, true); if (d3) a.z = 0; }
    const o = X.addExo('muDb', 0, 0, 0.02, 1, 0); if (d3) { o.z = 0; o.uz = 0; }
    X.forcesNoEvents(); let E = books(X), worst = 0; const evs = new Set();
    for (let i = 0; i < 4000; i++) { X.step(0.002); const e = books(X); worst = Math.max(worst, Math.abs(e - E)); E = e; for (const ev of W.events) evs.add(ev.text); }
    out[d3 ? 'd3' : 'flat'] = { fus: W.count.fusion, worst: +worst.toExponential(1), matter: W.parts.some(p => !p.dead && p.k === X.NUC && p.Z > 0 && !p.anti) || W.exo.some(q => !q.dead && ['muD', 'muT', 'muP', 'muHe', 'mu-'].includes(q.sp)), txt: [...evs].filter(t => /fusion/.test(t)).join(' | ').slice(0, 120) };
  }
  let made = 0, dec = 0, hm = 0; const htx = new Set();
  for (let seed = 1; seed <= 40 && made < 1; seed++) {
    const X = load('all', { seed }), W = X.W; X.PRESETS.empty.build(); W.T = 0; W.gamma = 0; W.decayOn = true; W.warp = 1; X.RP.exo = true;
    X.addNuc(6, 6, 6, 0, 0, 0, 0, true); X.addExo('K+', 0.8, 0, 5, -1, 0); X.forcesNoEvents();
    for (let i = 0; i < 1500; i++) X.step(0.0005);
    const h = W.exo.filter(o => !o.dead && X.XP[o.sp].hyp && X.XP[o.sp].anti); if (!h.length) continue;
    made++; W.warp = 1e6; for (let i = 0; i < 3000 && h.some(o => !o.dead); i++) X.step(0.0005); if (h.every(o => o.dead)) dec++;
    for (const ev of W.events) if (/Λ̄/.test(ev.text)) htx.add(ev.text);
    if (W.parts.some(p => !p.dead && p.k === X.NUC && p.Z > 0 && !p.anti)) hm++;
  }
  out.hyp = { made, dec, matter: hm, txt: [...htx].slice(-2).join(' | ').slice(0, 160) };
  const ok = ['flat', 'd3'].every(k => out[k].fus >= 1 && !out[k].matter && out[k].worst < 0.05) && made >= 1 && dec >= 1 && hm === 0;
  check(ok, `1.39.6 antimatter's muon-catalysed fusion (${out.flat.txt}) and antihypernuclei from a K⁺ in anticarbon (${out.hyp.txt}): nothing of matter made`, '1.39.6 amcf: ' + JSON.stringify(out));
};
PARTS.gxset = async (page, check) => { // (item 122, stage 3: g-xTB in Settings: the choice, its note, cost tag and summary; chosen, the world runs on it; kept in a save of the settings)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => {
    const w = (ms) => new Promise(res => setTimeout(res, ms)), b = () => document.querySelector('#segXq [data-v="6"]'), o = { btn: !!b() && !b().disabled, label: b() ? b().textContent.replace(/×.*/, '').trim() : '', ok: SET_OK.xq.includes(6), def: SET_DEF.xq, real: REAL_MAX().xq };
    const notes = [...document.querySelectorAll('p.note')].map(p => p.textContent).filter(t => /^g-xTB \(since/.test(t)); o.note = notes.length === 1 && /axtb/.test(notes[0]) && /0\.16 eV/.test(notes[0]) && /11%/.test(notes[0]) && /WebAssembly/.test(notes[0]);
    loadPreset('empty'); setRunning(false); addMolecule('H2O', 0, 0, 0, 0); addMolecule('O2', 3.4, 0.3, 1, 0); for (const p of W.parts) if (p.k !== NUC) kill(p);
    setSetting('bo', 2); setSetting('xq', 6); o.set = SET.xq; for (let i = 0; i < 100 && XQ.method !== 6; i++) await w(50); o.method = XQ.method; syncCosts();
    o.cost = (b().querySelector('.oc') || {}).textContent; o.sum = expSummary();
    forcesNoEvents(); W.gamma = 0; const E0 = totalEnergy().total, b0 = W.ledger.bath; for (let f = 0; f < 30; f++) { W.dt = chooseDt(); step(W.dt); }
    o.gx = XQ.gx; o.open = totalEnergy().total - E0 + W.ledger.bath - b0; o.u = XQ.gs ? XQ.gs.u : -1; o.n = W.parts.filter(p => p.bom && !p.dead).length; o.E = BO.E;
    openSettings('exp'); await w(50); setPrevShow('segXq', null); o.pane = $('setPrevD').textContent;
    o.pressed = b().getAttribute('aria-pressed') === 'true' || b().classList.contains('on'); hideModal('setModal');
    setSetting('xq', 2); o.left = XQ.method; o.calcs = GX.calcs.size; setSetting('xq', 6); o.again = XQ.method; setSetting('xq', 1); setSetting('bo', 0); o.back = [XQ.method, BO.on, SET.xq]; loadPreset('empty'); return o; });
  if (own) { if (own.errors.length) check(false, '', 'item 122 g-xTB settings page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(r.btn && r.label === 'g-xTB' && r.ok && r.def === 1 && r.real === 5 && r.set === 6 && r.method === 6 && /×1/.test(r.cost || '') && /quantum bonds \(g-xTB\)/.test(r.sum) && r.gx && r.n === 5 && r.u === 2 && Math.abs(r.open) < 5e-3 && r.E < -14.5 && r.E > -16
    && /g-xTB/.test(r.pane) && r.note && r.pressed && r.left === 2 && r.calcs === 0 && r.again === 6 && r.back[0] === 1 && !r.back[1] && r.back[2] === 1,
    `item 122 g-xTB in Settings: Experimental → Quantum method has "g-xTB" (cost ${r.cost}, GFN1 staying the normal choice and Maximum realism the exact method); chosen, a water and an O₂ run on it (${(-r.E).toFixed(2)} eV below their atoms, the O₂'s two electrons unpaired, books with the bath within ${Math.abs(r.open).toExponential(0)} eV over 30 steps); the summary says "quantum bonds (g-xTB)", the note gives its measured strengths and weaknesses; back and forth between methods works`, 'item 122 g-xTB settings: ' + JSON.stringify(r));
};
PARTS.gxreal = async (page, check) => { // (item 122: with Maximum realism, a cluster past the exact method's limit is g-xTB's, not GFN2-xTB's)
  const mk = (build, past) => { const X = load('all', { seed: 2 }), W = X.W; build(X); for (const p of W.parts) if (p.k !== X.NUC) X.kill(p); X.boQmMethod(5); X.boQmPast(past); X.boSet(2); X.forcesNoEvents(); W.gamma = 0; return X; };
  const waters = (Y) => { Y.addMolecule('H2O', 0, 0, 0, 300); Y.addMolecule('H2O', 2.9, 0.2, 1, 300); }, o = {};
  { const X = mk(waters, 6), W = X.W; o.w = { method: X.XQ.method, fci: X.XQ.fci, gx: X.XQ.gx, E: X.BO.E }; const E0 = X.totalEnergy().total, b0 = W.ledger.bath; for (let i = 0; i < 60; i++) { W.dt = X.chooseDt(); X.step(W.dt); } o.w.open = X.totalEnergy().total - E0 + W.ledger.bath - b0; o.w.miss = X.XQ.gxMiss || 0;
    const T0 = X.totalEnergy().total, c0 = W.ledger.bath; X.boQmPast(2); X.forcesNoEvents(); o.sw = { gx: X.XQ.gx, E: X.BO.E, open: X.totalEnergy().total - T0 + W.ledger.bath - c0, calcs: X.GX.calcs.size }; }
  { const X = mk((Y) => { Y.addMolecule('H2', 0, 0, 0, 300); Y.addMolecule('H2', 2.4, 0.4, 1, 300); }, 6); o.h = { fci: X.XQ.fci, gx: X.XQ.gx }; }
  { const X = mk(waters, 2); o.g = { fci: X.XQ.fci, gx: X.XQ.gx, E: X.BO.E }; }
  { const X = load('all', { seed: 2, gxtb: false }); X.boQmMethod(5); X.boQmPast(6); o.none = X.XQ.past || 2; }
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = await page.evaluate(async () => { const w = (ms) => new Promise(res => setTimeout(res, ms)); loadPreset('empty'); setRunning(false); await w(50); const q = { before: XQ.past || 2 };
    realSet(true); for (let i = 0; i < 100 && XQ.past !== 6; i++) await w(50); q.on = { real: SET.real, xq: SET.xq, method: XQ.method, past: XQ.past, sum: expSummary() }; q.note = /are done by g-xTB instead/.test(document.body.textContent);
    realSet(false); q.off = { real: SET.real, past: XQ.past || 2, method: XQ.method }; loadPreset('empty'); return q; });
  if (own) { if (own.errors.length) check(false, '', 'item 122 g-xTB maximum realism page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(o.w.method === 5 && !o.w.fci && o.w.gx && o.w.E < -18.5 && o.w.E > -21 && Math.abs(o.w.open) < 5e-4 && !o.w.miss && !o.sw.gx && o.sw.E < -26 && Math.abs(o.sw.open) < 1e-6 && o.sw.calcs === 0 && o.h.fci && !o.h.gx && !o.g.gx && o.g.E < -26 && o.none === 2
    && r.before === 2 && r.on.real && r.on.xq === 5 && r.on.method === 5 && r.on.past === 6 && /g-xTB past 10 electrons/.test(r.on.sum) && r.note && !r.off.real && r.off.past === 2,
    `item 122 Maximum realism: two waters (20 electrons, past the exact method's 10) are g-xTB's (${(-o.w.E).toFixed(2)} eV below their atoms; GFN2-xTB, as without Maximum realism, ${(-o.g.E).toFixed(2)}), the books within ${Math.abs(o.w.open).toExponential(0)} eV over 60 steps, and changing which takes them over is booked (${Math.abs(o.sw.open).toExponential(0)} eV open); two H₂ stay the exact method's; the switch turns it on and off in the page, the summary saying "g-xTB past 10 electrons"; without the module it stays GFN2-xTB`, 'item 122 g-xTB maximum realism: ' + JSON.stringify({ o, r }));
};
PARTS.bohover = async (page, check) => { // (1.40.1 bug fix: quantum bonds and bond orders in the hover box, Inspect and the particle view)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1100, height: 760 }, settle: 800 }); page = own.page; }
  const out = {};
  for (const m of [6, 2, 0]) {
    out['m' + m] = await page.evaluate(async (m) => {
      const w = (ms) => new Promise(r => setTimeout(r, ms)); loadPreset('empty'); setRunning(false);
      if (m) { setSetting('xq', m); setSetting('bo', 2); } else setSetting('bo', 0);
      addMolecule('H2O', 0, 0, 0, 0); for (let i = 0; i < 4; i++) { W.dt = chooseDt(); step(W.dt); }
      if (m === 6 && typeof GX !== 'undefined' && GX.ready === false) await w(1500);
      for (let i = 0; i < 4; i++) { W.dt = chooseDt(); step(W.dt); }
      const O = W.parts.find(p => !p.dead && p.Z === 8), H = W.parts.find(p => !p.dead && p.Z === 1);
      R.cx = O.x; R.cy = O.y; W.dirty++; await w(100);
      updateHover(w2sx(O.x), w2sy(O.y)); const tip = $('tip').innerText.replace(/\s+/g, ' ');
      const b0 = bondPair; let pairs = 0; bondPair = function (...a) { pairs++; return b0.apply(this, a); }; R.view.bohr = 'nuc'; W.dirty++; await w(300); bondPair = b0; R.view.bohr = 'auto';
      const r = { member: !!O.bom, qm: BO.qm, stored: O.bonds.length, tip: tip.slice(0, 120), shown: bondsUsed(O), hShown: bondsUsed(H), pairs };
      setSetting('bo', 0); setSetting('xq', 1); loadPreset('empty'); return r;
    }, m);
  }
  if (own) { if (own.errors.length) check(false, '', '1.40.1 bohover page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const okQ = (r) => r.member && r.stored === 0 && r.shown > 1.6 && r.shown < 2.4 && r.hShown > 0.8 && /bonds (1\.[6-9]|2(\.[0-3])?)\/2/.test(r.tip) && r.pairs >= 2;
  const ok = okQ(out.m6) && okQ(out.m2) && !out.m0.member && out.m0.shown === 2 && /bonds 2\/2/.test(out.m0.tip) && out.m0.pairs >= 2;
  check(ok, `1.40.1 a water molecule under quantum bonds (g-xTB: oxygen's bonds ${out.m6.shown}/2; GFN2-xTB: ${out.m2.shown}/2) shows its bonds in the hover box and Inspect (they read 0) and in the particle view (${out.m6.pairs} bonds' electron pairs drawn; none were)`, '1.40.1 bohover: ' + JSON.stringify(out));
};
PARTS.bolink = async (page, check) => { // (1.40.1 bug fix: one bond-order threshold for the lines drawn, the molecule and the count)
  const X = load('all', { seed: 3 }), W = X.W; X.PRESETS.empty.build(); W.T = 300;
  [[0, 0], [2.4, 0.3], [1.1, 2.2], [-1.0, -2.3], [1.3, -1.1]].forEach(([x, y], i) => X.addAtom(i === 4 ? 'C' : 'Zn', x, y, { T: 0 }));
  X.boQmMethod(2); X.boSet(2); X.forcesNoEvents();
  for (let i = 0; i < 300; i++) { W.dt = X.chooseDt(); X.step(W.dt); }
  const drawn = X.boDrawBonds().filter(b => b.fade >= 0.5), links = W.parts.filter(p => !p.dead).reduce((s, p) => s + X.boNbrs(p).length, 0) / 2;
  const inDrawn = new Set(drawn.flatMap(b => [b.a, b.b])), mol = X.molecule(W.parts.find(p => p.Z === 6 && !p.dead));
  const r = { drawn: drawn.length, links, formula: X.isoFormula(mol), allIn: [...inDrawn].every(p => mol.includes(p)), weakest: +Math.min(...X.boBonds().map(b => b[2])).toFixed(2), fades: X.boDrawBonds().map(b => +b.fade.toFixed(2)) };
  { // (fading: an order crossing the threshold changes its line a little at a time)
    const f = (n) => { const t = Math.min(1, Math.max(0, (n - 0.3) / 0.2)); return t * t * (3 - 2 * t); }; r.smooth = Math.max(...[0.29, 0.3, 0.31, 0.35, 0.4, 0.45, 0.5].map((n, i, a) => i ? Math.abs(f(n) - f(a[i - 1])) : 0)) <= 0.5 && f(0.3) === 0 && f(0.5) === 1; }
  check(r.drawn === r.links && r.allIn && r.weakest >= 0.4 && r.smooth, `1.40.1 under quantum bonds, a zinc–carbon cluster: the ${r.drawn} lines drawn at least half are the ${r.links} bonds its molecule (${r.formula}) is made of (drawn from 0.15, joined from 0.5 before: a zinc drawn bonded was left out); lines fade in from order 0.3 to 0.5 instead of popping`, '1.40.1 bolink: ' + JSON.stringify(r));
};
PARTS.xqpull = async (page, check) => { // (1.40.1 item 125: slow charged unstable particles pulled by every charge; capture by energy; a bare nucleus catches only what is bound to it)
  const books = (X) => X.totalEnergy().total - X.W.ledger.nuc + X.W.ledger.bath;
  const mk = (seed, d3) => { const X = load('all', { seed }), W = X.W; X.PRESETS.empty.build(); if (d3) { X.setBox(20, 20); X.world3d(20); } W.T = 0; W.gamma = 0; W.decayOn = false; X.RP.exo = true; X.RP.mu = true; return X; };
  const r = {};
  for (const d3 of [false, true]) { // a μ⁻ at rest 3 Å from O⁶⁺ falls in and is caught; one 3 Å from a bare O⁸⁺ falls in, bound to it alone, and is caught too
    for (const ne of [2, 0]) {
      const X = mk(3, d3), W = X.W, tg = X.addNuc(8, 8, ne, 0, 0), o = X.addExo('mu-', 3, 0, 0.03, 0, 1); X.forcesNoEvents();
      const E0 = books(X); let worst = 0; for (let i = 0; i < 3000 && !o.dead; i++) { W.dt = X.chooseDt(); X.step(W.dt); worst = Math.max(worst, Math.abs(books(X) - E0)); }
      r[(d3 ? '3d' : 'flat') + ne] = { caught: X.muCount(tg) === 1, worst: +worst.toExponential(1), t: +W.t.toFixed(2) };
    }
  }
  { // 10 eV muons fired past a bare O⁸⁺ swing past (nothing takes their energy), however close they come
    let caught = 0, worst = 0, close = 9;
    for (let s = 1; s <= 8; s++) { const X = mk(s), W = X.W, tg = X.addNuc(8, 8, 0, 0, 0), o = X.addExo('mu-', -5.9, (s - 4.5) * 0.05, 10, 1, 0); X.forcesNoEvents(); const E0 = books(X);
      for (let i = 0; i < 3000 && !o.dead && Math.abs(o.x) < 8; i++) { W.dt = X.chooseDt(); X.step(W.dt); worst = Math.max(worst, Math.abs(books(X) - E0)); if (!o.dead) close = Math.min(close, Math.hypot(o.x, o.y)); }
      if (X.muCount(tg)) caught++; }
    r.past = { caught, worst: +worst.toExponential(1), close: +close.toFixed(3) };
  }
  { // a μ⁻ and a positron pull each other, a μ⁻ and an electron push apart; the books
    const one = (kind) => { const X = mk(4), W = X.W, o = X.addExo('mu-', 0, 0, 0.05, 0, 1), e = X.addLepton(X[kind], 2, 0.3, 0, 0); X.forcesNoEvents(); const E0 = books(X), d0 = 2.02; let worst = 0, dmin = 9, dmax = 0;
      for (let i = 0; i < 200; i++) { W.dt = X.chooseDt(); X.step(W.dt); worst = Math.max(worst, Math.abs(books(X) - E0)); if (!e.dead) { const d = Math.hypot(e.x - o.x, e.y - o.y); dmin = Math.min(dmin, d); dmax = Math.max(dmax, d); } }
      return { worst: +worst.toExponential(1), dmin: +dmin.toFixed(2), dmax: +dmax.toFixed(1) }; };
    r.ep = one('POS'); r.em = one('ELEC');
  }
  const ok = ['flat2', 'flat0', '3d2', '3d0'].every(k => r[k].caught && r[k].worst < 1e-3) && r.past.caught === 0 && r.past.worst < 1e-3 && r.past.close < 0.1 && r.ep.dmin < 1 && r.ep.worst < 0.1 && r.em.dmin > 1.9 && r.em.dmax > 5 && r.em.worst < 0.05;
  check(ok, `1.40.1 item 125: a slow μ⁻ is pulled in by an ion (O⁶⁺, caught in ${r.flat2.t} tu) and by a bare O⁸⁺ (bound to it, caught), flat and 3-D, the books kept to ${Math.max(r.flat2.worst, r.flat0.worst, r['3d2'].worst, r['3d0'].worst)} eV; 10 eV muons swing past a bare nucleus (${r.past.caught} of 8 caught, as close as ${r.past.close} Å); a μ⁻ pulls a positron to ${r.ep.dmin} Å and pushes an electron away (books ${r.ep.worst}, ${r.em.worst} eV)`, '1.40.1 xqpull: ' + JSON.stringify(r));
};
PARTS.xqmany = async (page, check) => { // (1.40.1 item 125: several muons in one atom, by shells; one at a time they go; the antimatter mirror; the hyperons)
  const books = (X) => X.totalEnergy().total - X.W.ledger.nuc + X.W.ledger.bath;
  const chg = (X) => { const W = X.W; let q = (W.ledger.qOut || 0) + (W.ledger.qWall || 0) + (W.ledger.qObj || 0); for (const p of W.parts) if (!p.dead) q += p.q; for (const o of W.exo) if (!o.dead) q += o.q; return Math.round(q * 1e6) / 1e6; };
  const mk = (seed, d3) => { const X = load('all', { seed }), W = X.W; X.PRESETS.empty.build(); if (d3) { X.setBox(20, 20); X.world3d(20); } W.T = 0; W.gamma = 0; W.decayOn = false; X.RP.exo = true; X.RP.mu = true; return X; };
  const r = {};
  for (const [lab, sp, anti, d3] of [['mu', 'mu-', false, false], ['mu3', 'mu-', false, true], ['anti', 'mu+', true, false]]) { // eight round O⁸⁺ (and μ⁺ round Ō⁸⁻)
    const X = mk(5, d3), W = X.W, tg = X.addNuc(8, 8, 0, 0, 0, 0, 0, anti);
    for (let i = 0; i < 8; i++) { const a = 2 * Math.PI * i / 8, o = X.addExo(sp, 2 * Math.cos(a), 2 * Math.sin(a), 0.03, -Math.sin(a), Math.cos(a)); if (d3) o.z = 0.3 * Math.sin(3 * a); }
    X.forcesNoEvents(); const E0 = books(X), Q0 = chg(X); let worst = 0;
    for (let i = 0; i < 400; i++) { W.dt = X.chooseDt(); X.step(W.dt); worst = Math.max(worst, Math.abs(books(X) - E0)); }
    const B = tg.muB, k = X.muCount(tg), sh = B ? B.mus.map(u => u.n).join('') : '';
    const o = { k, q: tg.q, sh, Eb1: B ? Math.round(B.mus[0].Eb) : 0, Eb2: B && B.mus[1] ? Math.round(B.mus[1].Eb) : 0, lab: X.speciesLabel(tg), worst: +worst.toExponential(1), q0: chg(X) === Q0 };
    if (lab === 'mu') { // then they go, one at a time
      W.decayOn = true; W.warp = 3e6; const E1 = books(X); let w2 = 0, seen = new Set();
      for (let i = 0; i < 3000 && X.muCount(tg) > 2; i++) { W.dt = X.chooseDt(); X.step(W.dt); w2 = Math.max(w2, Math.abs(books(X) - E1)); for (const e of W.events) seen.add(e.text); }
      const atom = W.parts.find(p => !p.dead && p.muB); o.left = atom ? X.muCount(atom) : 0; o.w2 = +w2.toExponential(1); o.ev = [...seen].filter(t => /decays|capture/.test(t)).slice(0, 2).join(' | ');
    }
    r[lab] = o;
  }
  { // Σ⁻ and Ξ⁻ pulled in by an ion and caught, then absorbed; Σ̄⁺ by an antiion
    for (const [sp, anti] of [['Sig-', false], ['Xi-', false], ['Sigb+', true]]) {
      const X = mk(4), W = X.W, tg = X.addNuc(8, 8, 6, 0, 0, 0, 0, anti), o = X.addExo(sp, 3.2, 0, 0.05, 0, 1); X.forcesNoEvents(); const E0 = books(X), Q0 = chg(X); let worst = 0; const evs = new Set();
      for (let i = 0; i < 400 && !o.dead; i++) { W.dt = X.chooseDt(); X.step(W.dt); worst = Math.max(worst, Math.abs(books(X) - E0)); for (const e of W.events) evs.add(e.text); }
      r[sp] = { caught: [...evs].some(t => /hyperonic atom/.test(t)), worst: +worst.toExponential(1), q: chg(X) === Q0, txt: [...evs].join(' | ').slice(0, 90) };
    }
  }
  const M = r.mu, ok = M.k === 7 && M.q === 1 && M.sh === '1122222' && M.Eb1 > 1.7e5 && M.Eb2 < M.Eb1 && /μ₇¹⁶O⁺/.test(M.lab) && M.worst < 1e-3 && M.q0 && M.left <= 2 && M.w2 < 1e-3 && /decays|capture/.test(M.ev) &&
    r.mu3.k >= 6 && r.mu3.worst < 1e-3 && r.anti.k >= 6 && r.anti.worst < 1e-3 && r.anti.q0 && ['Sig-', 'Xi-', 'Sigb+'].every(k => r[k].caught && r[k].q && r[k].worst < 0.05);
  check(ok, `1.40.1 item 125: eight slow μ⁻ round a bare O⁸⁺: ${M.k} bind (two in 1s, ${M.k - 2} in n = 2; the first by ${(M.Eb1 / 1e3).toFixed(0)} keV, the second ${(M.Eb2 / 1e3).toFixed(0)}), ${M.lab}, the 8th left free; 3-D ${r.mu3.k}, μ⁺ round anti-oxygen ${r.anti.k}; then one at a time they decay or are captured (${M.left} left), the books to ${Math.max(M.worst, M.w2, r.mu3.worst, r.anti.worst)} eV; Σ⁻, Ξ⁻ and Σ̄⁺ pulled in, caught and absorbed`, '1.40.1 xqmany: ' + JSON.stringify(r));
};
PARTS.xqpage = async (page, check) => { // (1.40.1 item 125: an atom holding seven muons in Inspect, in a save, a paste and undo, drawn in the particle and shells views, flat and 3-D)
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1100, height: 760 }, settle: 800 }); page = own.page; }
  const out = {};
  for (const d3 of [false, true]) {
    out[d3 ? 'd3' : 'flat'] = await page.evaluate(async (d3) => {
      const w = (ms) => new Promise(r => setTimeout(r, ms));
      document.querySelectorAll('.modal').forEach(m => { m.hidden = true; });
      setSetting('rpExo', true); loadPreset(d3 ? 'd3empty' : 'empty'); setRunning(false); W.decayOn = false; W.T = 0; W.gamma = 0;
      const c = addNuc(8, 8, 0, 0, 0); if (d3) c.z = 0;
      for (let i = 0; i < 8; i++) { const a = 2 * Math.PI * i / 8, o = addExo('mu-', 2 * Math.cos(a), 2 * Math.sin(a), 0.03, -Math.sin(a), Math.cos(a), undefined, 0, 0); }
      forcesNoEvents(); W.fSpawn = W.spawned;
      for (let i = 0; i < 300; i++) { W.dt = chooseDt(); step(W.dt); }
      const sig = () => W.parts.filter(p => !p.dead && p.muB).map(p => `${p.Z}:${p.muB.zx}:${Math.round(p.muB.Eb)}:${(p.muB.mus || []).map(u => u.n).join('')}:${p.q}`).join(' ');
      const o = { s0: sig() };
      R.sel = c; showTab('inspect', true); renderInspect(); const t = $('tp-inspect').textContent.replace(/\s+/g, ' ');
      o.inspect = /7 μ⁻ in orbit: 2 in n = 1, 5 in n = 2/.test(t) && /Muons/.test(t) && /7th/.test(t) && /hydrogen/.test(t);
      R.msel = new Set([c]); copySelection(); pasteClip(-4, -3, 0); o.pasted = sig();
      worldFromJSON(JSON.parse(JSON.stringify(worldToJSON()))); o.saved = sig();
      undoMark('Place'); addAtom('H', 6, -5); undoStep(-1); o.undo = sig();
      let err = '', calls = 0; const o0 = muOrbit; muOrbit = (...a) => { if (a[1] && a[1].muB && a[1].muB.zx === 7) calls++; return o0(...a); };
      try { const q = W.parts.find(p => !p.dead && p.muB); R.cx = q.x; R.cy = q.y; if (!d3) zoomAt(w2sx(q.x), w2sy(q.y), 5); else { Object.assign(R.cam3, { tx: q.x, ty: q.y, tz: q.z || 0, dist: 4 }); cam3Update(); } for (const v of ['nuc', 'on', 'auto']) { R.view.bohr = v; W.dirty++; await w(300); } } catch (e) { err = e.message; }
      muOrbit = o0; R.view.bohr = 'auto'; o.err = err; o.drawn = calls;
      return o;
    }, d3);
  }
  if (own) { if (own.errors.length) check(false, '', '1.40.1 xqpage page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const okA = (r) => /^8:7:\d+:1122222:1$/.test(r.s0) && r.inspect && r.pasted === r.s0 + ' ' + r.s0 && r.saved === r.pasted && r.undo === r.pasted && !r.err && r.drawn > 0;
  check(okA(out.flat) && okA(out.d3), `1.40.1 item 125: seven muons in one oxygen (${out.flat.s0}) in Inspect (shell by shell, each muon's binding), copied, saved and undone with every muon, drawn in both views, flat and 3-D`, '1.40.1 xqpage: ' + JSON.stringify(out));
};
PARTS.exobath = async (page, check) => { // (1.41.1 item 126: exotic particles in flight feel the heat bath, those that meet matter; its exchanges booked)
  const r = {};
  for (const d3 of [false, true]) {
    for (const sp of ['muP', 'slet', 'mono', 'Rg', 'wimp', 'axion']) {
      const X = load('all', { seed: 3 }), W = X.W; X.PRESETS.empty.build(); if (d3) { X.setBox(20, 20); X.world3d(20); } X.RP.exo = true;
      W.T = 300; W.gamma = 0.05; W.decayOn = false;
      const os = []; for (let i = 0; i < 6; i++) os.push(X.addExo(sp, -8 + 3 * i, (i % 2) * 4, 1, Math.cos(i), Math.sin(i)));
      X.forcesNoEvents(); const books = () => X.totalEnergy().total - W.ledger.nuc + W.ledger.bath, E0 = books(); let s = 0, n = 0, worst = 0;
      for (let i = 0; i < 40000 && W.t < 300; i++) { W.dt = X.chooseDt(); X.step(W.dt); worst = Math.max(worst, Math.abs(books() - E0)); if (W.t > 100) { n++; for (const o of os) s += o.KE; } }
      r[(d3 ? '3d ' : '') + sp] = { T: +(s / n / os.length / (X.PHYS.KB * (d3 ? 1.5 : 1))).toFixed(0), books: +worst.toExponential(1) };
    }
  }
  const hot = ['muP', 'slet', 'mono', 'Rg'].flatMap(k => [r[k], r['3d ' + k]]), cold = ['wimp', 'axion'].flatMap(k => [r[k], r['3d ' + k]]);
  const ok = hot.every(o => o.T > 200 && o.T < 420 && o.books < 1e-6) && cold.every(o => o.T > 7000);
  check(ok, `1.41.1 item 126: in a 300 K bath, muonic hydrogen, strangelets, monopoles and R-hadrons fired at 1 eV settle at ${hot.map(o => o.T).join(', ')} K (flat, 3-D; six of each, mean from 100 to 300 tu), the bath's exchanges booked (${Math.max(...hot.map(o => o.books))} eV); WIMPs and axions keep their 1 eV`, '1.41.1 exobath: ' + JSON.stringify(r));
};
PARTS.biglimit = async (page, check) => { // (item 127: particle limits to two million in the desktop app: the kernel's memory to 4 GB, the store's growth, a full memory, the Settings choices)
  const cu = (X, nx, j0, j1, x0, y0) => { for (let j = j0; j < j1; j++) for (let i = 0; i < nx; i++) X.addAtom('Cu', x0 + (i + 0.5 * (j & 1)) * 2.4, y0 + j * 2.078, { T: 300 }); };
  const temp = (X) => { let ke = 0, bad = 0; for (const p of X.W.parts) { ke += 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy); if (!Number.isFinite(p.x + p.y + p.vx + p.vy)) bad++; } return [ke / X.W.parts.length / 8.617e-5, bad]; };
  { // the ceiling: 1 GB in the page as before, 4 GB as the desktop app; a world with every kernel array above 2 GB runs to the bit as one at the bottom
    const A = load('all', { seed: 5 }), o = { page: A.WK.MAX_PAGES, pageBig: A.AF_BIG, okPage: A.SET_OK.maxParts.includes(250000) };
    const run = (bump) => { const X = load('all', { seed: 5, big: true }), W = X.W; for (let b = 0; b < bump; b += 400 * 1048576) X.wasmAlloc(400 * 1048576);
      X.setMaxParts(30000); X.baseWorld(400, 300, 300, 0.05); for (let i = 0; i < 40; i++) for (let j = 0; j < 30; j++) X.addMolecule(['H2O', 'CH4', 'NH3', 'CO2'][(i + j) % 4], -190 + i * 9.4 + (X.rnd() - 0.5) * 0.4, -140 + j * 9.3 + (X.rnd() - 0.5) * 0.4, X.rnd() * 6, 300);
      cu(X, 40, 0, 20, -48, 150 - 44); X.settleOverlaps(); for (let i = 0; i < 25; i++) { W.dt = X.chooseDt(); X.step(W.dt); }
      return { X, top: X.WK.top, on: X.WK.on, max: X.WK.MAX_PAGES, big: X.AF_BIG, ok: X.SET_OK.maxParts.includes(2000000), bits: W.parts.map(p => [p.x, p.y, p.vx, p.vy]).flat() }; };
    const lo = run(0), hi = run(2300 * 1048576); o.app = lo.max; o.appBig = lo.big; o.okApp = lo.ok; o.on = [lo.on, hi.on]; o.gb = hi.top / 2 ** 30; o.n = lo.bits.length / 4; o.same = lo.bits.length === hi.bits.length && lo.bits.every((v, i) => Object.is(v, hi.bits[i]));
    check(o.page === 16384 && !o.pageBig && !o.okPage && o.app === 65536 && o.appBig && o.okApp && o.on[0] && o.on[1] && o.gb > 2.2 && o.n > 5000 && o.same,
      `item 127: the fast kernel's memory may grow to 4 GB in the desktop app (1 GB in the page, as before); ${o.n} molecules' atoms and copper run 25 steps with every kernel array above 2 GB (at ${o.gb.toFixed(1)} GB) to the last bit as at the bottom of the memory`, 'item 127 ceiling: ' + JSON.stringify(o)); }
  { // the store: doubling as ever under a limit of 100,000; with a limit of a million, straight to the limit's size past 262,144 slots; 300,000 atoms run
    const A = load('all', { seed: 1 }); A.setMaxParts(100000); A.baseWorld(900, 500, 300, 0.05); cu(A, 350, 0, 200, -420, -208); const o = { small: A.S.size, nSmall: A.W.parts.length };
    const X = load('all', { seed: 1, big: true }), W = X.W; X.setMaxParts(1000000); X.baseWorld(1500, 1200, 300, 0.05); cu(X, 600, 0, 500, -720, -520); o.n = W.parts.length; o.size = X.S.size;
    X.forcesNoEvents(); const t = []; for (let i = 0; i < 3; i++) { const t0 = Date.now(); W.dt = X.chooseDt(); X.step(W.dt); t.push(Date.now() - t0); } const [T, bad] = temp(X);
    Object.assign(o, { T, bad, on: X.WK.on, perAtom: X.WK.top / o.n, mb: X.WK.top / 1e6, ms: Math.min(...t), pairs: X.VL.np / o.n });
    check(o.small === 131072 && o.nSmall === 70000 && o.n === 300000 && o.size === 1028096 && o.on && !o.bad && Math.abs(o.T - 300) < 6 && o.mb < 1000 && o.mb > 400 && o.pairs > 10,
      `item 127: a store under a limit of 100,000 doubles as before (70,000 atoms: 131,072 slots); under a limit of a million it goes from 262,144 slots straight to the limit's 1,028,096; 300,000 copper atoms then run on the fast kernel (${Math.round(o.ms)} ms a step here, ${Math.round(o.T)} K, ${Math.round(o.mb)} MB of its memory)`, 'item 127 store: ' + JSON.stringify(o)); }
  { // a full kernel memory: the JavaScript kernels take over, the world goes on
    const X = load('all', { seed: 5, big: true }), W = X.W; X.setMaxParts(60000); X.baseWorld(700, 500, 300, 0.05); cu(X, 200, 0, 60, -240, -200); for (let i = 0; i < 4; i++) { W.dt = X.chooseDt(); X.step(W.dt); }
    const o = { on0: X.WK.on, n0: W.parts.length }; X.WK.MAX_PAGES = Math.ceil(X.WK.mem.buffer.byteLength / 65536) + 40; let err = null;
    try { cu(X, 200, 60, 180, -240, -200); for (let i = 0; i < 4; i++) { W.dt = X.chooseDt(); X.step(W.dt); } } catch (e) { err = e.message; } const [T, bad] = temp(X); Object.assign(o, { err, on: X.WK.on, note: X.WK.note, n: W.parts.length, T, bad });
    check(o.on0 && !o.err && !o.on && /memory is full/.test(o.note) && o.n === 36000 && !o.bad && Math.abs(o.T - 300) < 8,
      `item 127: when the kernel's memory is full (here made to be, at 12,000 atoms of 36,000) nothing stops: the JavaScript kernels take over and say so, and the world goes on (${Math.round(o.T)} K)`, 'item 127 full memory: ' + JSON.stringify(o)); }
  // Settings: the four larger limits are the desktop app's
  const { openPage } = require('./browser'), look = async (big) => { const own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800, big });
    const r = await own.page.evaluate(async () => { const w = (ms) => new Promise(res => setTimeout(res, ms)), bs = [...document.querySelectorAll('#segMax [data-big]')], o = { big: AF_BIG, n: bs.length, shown: bs.filter(b => !b.hidden).length, note: !$('bigNote').hidden, ok: SET_OK.maxParts.includes(1000000), takes: setOk('maxParts', 1000000), max0: MAX_PARTS, def: SET_DEF.maxParts };
      if (AF_BIG) setSetting('maxParts', 1000000); o.set = SET.maxParts; o.max = MAX_PARTS; openSettings('gen'); await w(50); syncCosts(); const b = document.querySelector('#segMax [data-v="1000000"]'); o.cost = b ? ((b.querySelector('.oc') || {}).textContent || '') : ''; o.label = b ? b.textContent.replace(/up to.*/, '').trim() : ''; hideModal('setModal');
      loadPreset('empty'); await w(700); o.ro = typeof UI.roCost === 'number'; setSetting('maxParts', SET_DEF.maxParts); o.back = MAX_PARTS; return o; });
    const errors = own.errors.slice(); await own.browser.close(); return { r, errors }; };
  const app = await look(true), web = await look(false), a = app.r, b = web.r;
  if (app.errors.length || web.errors.length) check(false, '', 'item 127 settings page errors: ' + app.errors.concat(web.errors).join(' | '));
  check(a.big && a.n === 4 && a.shown === 4 && a.note && a.ok && a.set === 1000000 && a.max === 1000000 && /×250/.test(a.cost) && a.label === '1M' && a.ro && a.back === 4000 && a.def === 4000
    && a.takes && !b.big && b.n === 4 && b.shown === 0 && !b.note && !b.ok && !b.takes && b.max === 4000,
    `item 127 Settings: as the desktop app, Particle limit goes on to 250k, 500k, 1M and 2M with a note on what they take (1M: "${a.cost}"), and choosing 1M sets the limit to 1,000,000; in a browser the four are not shown, and a saved setting of one is not taken`, 'item 127 settings: ' + JSON.stringify({ a, b }));
};
PARTS.fill = async (page, check) => { // (item 128: Place → Count → Fill: a sheet of an element on a lattice at its least-energy spacing, over the box or a dragged rectangle)
  { const X = load('all', { seed: 4 }), W = X.W; X.setMaxParts(100000); X.baseWorld(600, 400, 300, 0); X.addMolecule('H2O', 20, 30, 0, 300);
    const sp = { kind: 'atom', Z: 29 }, a = X.fillPlan(sp).a, n = X.fillLattice(sp, -300, -200, 300, 200), cu = W.parts.filter(p => !p.dead && p.Z === 29), wat = W.parts.filter(p => !p.dead && p.Z !== 29 && p.k === X.NUC);
    let nn = 0, c = 0, close = 9; for (const p of cu.slice(5000, 5120)) { let b = 9; for (const q of cu) if (q !== p) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < b) b = d; } nn += b; c++; }
    for (const w of wat) for (const q of cu) close = Math.min(close, Math.hypot(w.x - q.x, w.y - q.y));
    const T = (list) => { let ke = 0; for (const p of list) ke += 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy); return ke / list.length / 8.617e-5; };
    X.forcesNoEvents(); const T0 = T(cu); for (let i = 0; i < 300; i++) { W.dt = X.chooseDt(); X.step(W.dt); } const T1 = T(cu);
    const o = { a, n, want: Math.round(588 * 388 / (0.866 * a * a)), nn: nn / c, close, T0, T1, again: X.fillLattice(sp, -300, -200, 300, 200), xmax: Math.max(...cu.map(p => Math.abs(p.x))), bonds: W.bonds.filter(b => b.a.Z === 29).length };
    // the spacing is where a sheet's energy is least: a patch laid 0.1 Å closer or wider lies higher; and the limit stops a fill
    const Y = load('all', { seed: 4 }); Y.setMaxParts(4000); const pe = (d) => { Y.baseWorld(200, 200, 0, 0); for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) Y.addAtom('Cu', (i + 0.5 * (j & 1) - 7) * d, (j - 7) * d * 0.8660254, { T: 0 }); Y.forcesNoEvents(); return Y.totalEnergy().pe / 196; };
    o.pe = [pe(a - 0.1), pe(a), pe(a + 0.1)];
    const Z = load('all', { seed: 4 }); Z.setMaxParts(2000); Z.baseWorld(600, 400, 300, 0); o.lim = Z.fillLattice(sp, -300, -200, 300, 200); o.limN = Z.W.parts.length;
    o.ok = [X.fillOK(sp), X.fillOK({ kind: 'atom', Z: 29, anti: true }), X.fillOK({ kind: 'mol', mol: Object.keys(X.MOLECULES).find(k => X.isObject({ kind: 'mol', mol: k })) }), X.fillOK({ kind: 'e' })]; /* (molecules, ions and bare nuclei: PARTS.fillrest, 1.43) */ o.table = Object.keys(X.LAT_A).length; o.ar = X.LAT_A[18]; o.fe = X.LAT_A[26];
    check(Math.abs(o.a - 2.506) < 0.02 && Math.abs(o.n - o.want) < 0.06 * o.want && o.n > 40000 && Math.abs(o.nn - o.a) < 1e-6 && o.close >= 0.85 * o.a - 1e-9 && o.close < 2 * o.a && o.T0 > 285 && o.T1 > 0.38 * o.T0 && o.T1 < 0.56 * o.T0 && o.pe[1] < o.pe[0] - 0.003 && o.pe[1] < o.pe[2] - 0.003 && o.again === 0 && o.xmax < 300 - 1 && o.lim === 2000 && o.limN === 2000 && o.ok.join() === 'true,false,false,false' && o.table > 90 && o.ar > 3.5 && o.fe < 2.7,
      `item 128 Fill: a 60 × 40 nm box takes ${o.n.toLocaleString('en-US')} copper atoms ${o.a.toFixed(2)} Å apart (where a flat copper sheet's energy is least: ${o.pe[1].toFixed(3)} eV an atom, ${o.pe[0].toFixed(3)} and ${o.pe[2].toFixed(3)} at 0.1 Å closer and wider), none within ${(0.85 * o.a).toFixed(1)} Å of the water already there, none over one already placed; left to itself with no bath the sheet shares its motion with its springs, as a crystal placed moving but undistorted does (${Math.round(o.T0)} K → ${Math.round(o.T1)} K); a limit of 2,000 stops it at 2,000`, 'item 128 fill: ' + JSON.stringify(o)); }
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  await page.evaluate(() => { loadPreset('empty'); setRunning(false); setSetting('maxParts', 20000); setBox(240, 160); fitView(); setTool('place'); selectSpec({ kind: 'atom', Z: 29 }); OPT.place.count = 'fill'; buildToolOpts(); });
  await page.waitForTimeout(150);
  const pt = (x, y) => page.evaluate(([x, y]) => { const c = $('cv').getBoundingClientRect(); return [c.left + w2sx(x), c.top + w2sy(y)]; }, [x, y]);
  const info = () => page.evaluate(() => { const cu = W.parts.filter(p => !p.dead && p.Z === 29); return { n: cu.length, x: [Math.min(...cu.map(p => p.x)), Math.max(...cu.map(p => p.x))], y: [Math.min(...cu.map(p => p.y)), Math.max(...cu.map(p => p.y))] }; });
  const r = {}; r.opts = await page.evaluate(() => ({ fill: !!document.querySelector('#toolopts [data-g="count"] [data-v="fill"]'), help: /whole box/.test($('toolopts').textContent) }));
  const a = await pt(-60, -30), b = await pt(30, 40); await page.mouse.move(...a); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6); await page.mouse.up(); await page.waitForTimeout(100);
  r.rect = await info(); const c = await pt(90, -60); await page.mouse.move(...c); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(150); r.whole = await info();
  r.undo = await page.evaluate(() => { undoStep(-1); return W.parts.filter(p => !p.dead && p.Z === 29).length; });
  r.other = await page.evaluate(() => { selectSpec({ kind: 'mol', mol: 'H2O' }); buildToolOpts(); const mol = !!document.querySelector('#toolopts [data-g="count"] [data-v="fill"]'); selectSpec({ kind: 'atom', Z: 29 }); OPT.place.count = 1; setTool('grab'); loadPreset('empty'); return { mol }; });
  if (own) { if (own.errors.length) check(false, '', 'item 128 fill page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(r.opts.fill && r.opts.help && r.rect.n > 800 && r.rect.n < 1200 && r.rect.x[0] > -61 && r.rect.x[1] < 31 && r.rect.y[0] > -31 && r.rect.y[1] < 41 && r.whole.n > 5500 && r.whole.x[0] < -115 && r.whole.x[1] > 115 && r.whole.y[1] > 75 && r.undo === r.rect.n && r.other.mol,
    `item 128 Fill in the page: with copper chosen, Place → Count offers Fill; a dragged rectangle takes ${r.rect.n.toLocaleString('en-US')} atoms inside it, a click then fills the rest of the 24 × 16 nm box (${r.whole.n.toLocaleString('en-US')}), one Undo takes that fill back; a molecule is offered Fill too (1.43)`, 'item 128 fill page: ' + JSON.stringify(r));
};
PARTS.fillrest = async (page, check) => { // (1.43, the rest of item 128: Fill for salts, molecules, ions and bare nuclei, and all of them in 3-D)
  const kB = 8.617e-5, live = (W) => W.parts.filter(p => !p.dead);
  const temp = (W) => { let ke = 0, c = 0; for (const p of live(W)) { ke += 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy + (p.vz || 0) * (p.vz || 0)); c++; } return ke / c / kB / (W.d3 ? 1.5 : 1); };
  const run = (X, n) => { const W = X.W; X.forcesNoEvents(); const T0 = temp(W); for (let i = 0; i < n; i++) { W.dt = X.chooseDt(); X.step(W.dt); } return [T0, temp(W)]; };
  const world = (seed, w, h, d) => { const X = load('all', { seed }); X.setMaxParts(20000); X.baseWorld(w, h, 300, 0); if (d) X.world3d(d); return X; };
  const near = (list, p, same) => { const d = []; for (const q of list) if (q !== p && (same === undefined || (q.Z === p.Z) === same)) d.push(Math.hypot(q.x - p.x, q.y - p.y, (q.z || 0) - (p.z || 0))); return d.sort((a, b) => a - b); };
  const mid = (list) => list.reduce((b, p) => (Math.hypot(p.x, p.y, p.z || 0) < Math.hypot(b.x, b.y, b.z || 0) ? p : b));
  const o = {};
  { const X = world(4, 120, 80), W = X.W, a = X.LAT_S.NaCl[0]; o.sn = X.fillLattice({ kind: 'mol', mol: 'NaCl' }, -60, -40, 60, 40); const L = live(W), m = mid(L), d = near(L, m, false);
    o.sNa = L.filter(p => p.Z === 11).length; o.sCl = L.filter(p => p.Z === 17).length; o.sq = L.every(p => p.Z - p.ne === (p.Z === 11 ? 1 : -1)); o.sa = a; o.sd = [d[0], d[3], d[4]]; o.sT = run(X, 150); o.sBonds = W.bonds.length; }
  { const X = world(4, 120, 80), W = X.W; for (let i = 0; i < 5; i++) X.addAtom('Cu', -20 + i * 2.5, 10, { T: 0 }); const g = X.LAT_G.H2O; o.wn = X.fillLattice({ kind: 'mol', mol: 'H2O' }, -60, -40, 60, 40); const L = live(W), O = L.filter(p => p.Z === 8), cu = L.filter(p => p.Z === 29);
    o.wg = g; o.wAtoms = L.length - 5; o.wBonds = W.bonds.length; o.wOO = near(O, mid(O))[0]; let c = 9; for (const q of cu) for (const w of O) c = Math.min(c, Math.hypot(q.x - w.x, q.y - w.y)); o.wClear = c; o.wAgain = X.fillLattice({ kind: 'mol', mol: 'H2O' }, -60, -40, 60, 40); }
  { const X = world(4, 120, 80), W = X.W, ion = { kind: 'atom', Z: 11, charge: 1 }, bare = { kind: 'atom', Z: 2, bare: true }; o.ok = [X.fillOK(ion), X.fillOK(bare), X.fillOK({ kind: 'mol', mol: 'H2O' }), X.fillOK({ kind: 'mol', mol: 'NaCl' })];
    o.in = X.fillLattice(ion, -60, -40, 60, 40); const L = live(W).filter(p => p.Z === 11); o.iq = L.length === o.in && L.every(p => p.Z - p.ne === 1); o.id = near(L, mid(L))[0]; o.ia = X.LAT_A[11]; o.iT = run(X, 60);
    const Y = world(4, 120, 80); o.bn = Y.fillLattice(bare, -60, -40, 60, 40); o.bq = live(Y.W).filter(p => p.Z === 2).every(p => p.ne === 0); }
  { const X = world(4, 40, 40, 40), W = X.W, a = X.LAT_A3[29]; o.cn = X.fillLattice({ kind: 'atom', Z: 29 }, -20, -20, 20, 20); const L = live(W), d = near(L, mid(L)); o.ca = a; o.cd = [d[0], d[11], d[12]]; o.cz = Math.max(...L.map(p => Math.abs(p.z))); o.cT = run(X, 100); o.cAgain = X.fillLattice({ kind: 'atom', Z: 29 }, -20, -20, 20, 20);
    const Y = world(4, 40, 40, 40); o.blockN = Y.fillLattice({ kind: 'atom', Z: 29 }, -12, -8, 12, 8, -5, 5); const B = live(Y.W); o.block = [Math.max(...B.map(p => Math.abs(p.x))), Math.max(...B.map(p => Math.abs(p.y))), Math.max(...B.map(p => Math.abs(p.z)))]; }
  { const X = world(4, 26, 26, 26), W = X.W, a = X.LAT_S.NaCl[1]; o.rn = X.fillLattice({ kind: 'mol', mol: 'NaCl' }, -13, -13, 13, 13); const L = live(W), m = mid(L), d = near(L, m, false), e = near(L, m, true);
    o.rNa = L.filter(p => p.Z === 11).length; o.rCl = L.filter(p => p.Z === 17).length; o.ra = a; o.rd = [d[0], d[5], d[6], e[0]]; o.rT = run(X, 100);
    // the spacing is the valley the crystal stays cool in: the deeper one beside it (2.55 Å) heats itself, and Fill does not use it
    const Y = world(4, 60, 60, 60), n = 8; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) Y.addAtom((i + j + k) % 2 ? 'Cl' : 'Na', (i - n / 2 + 0.5) * 2.55, (j - n / 2 + 0.5) * 2.55, { charge: (i + j + k) % 2 ? -1 : 1, T: 300, z: (k - n / 2 + 0.5) * 2.55 }); o.hot = run(Y, 100); }
  { const X = world(4, 30, 30, 30), W = X.W; o.w3 = X.fillLattice({ kind: 'mol', mol: 'H2O' }, -15, -15, 15, 15); const L = live(W), O = L.filter(p => p.Z === 8), H = L.filter(p => p.Z === 1); o.w3Atoms = L.length; o.w3Bonds = W.bonds.length; o.w3OO = near(O, mid(O))[0];
    let tip = 0; for (const b of W.bonds) tip = Math.max(tip, Math.abs((b.a.z || 0) - (b.b.z || 0))); o.w3Tip = tip; o.w3z = Math.max(...O.map(p => Math.abs(p.z))); o.tables = [Object.keys(X.LAT_A3).length, Object.keys(X.LAT_S).length, Object.keys(X.LAT_G).length]; }
  const r6 = (v) => Math.abs(v) < 1e-6;
  check(o.sn > 900 && o.sn % 2 === 0 && o.sNa === o.sCl && o.sq && r6(o.sd[0] - o.sa) && r6(o.sd[1] - o.sa) && o.sd[2] > 1.9 * o.sa && o.sT[1] < 0.8 * o.sT[0] && o.sBonds === 0
    && o.rn > 400 && o.rNa === o.rCl && r6(o.rd[0] - o.ra) && r6(o.rd[1] - o.ra) && o.rd[2] > 1.5 * o.ra && r6(o.rd[3] - o.ra * Math.SQRT2) && o.rT[1] < 0.85 * o.rT[0] && o.hot[1] > 1.15 * o.hot[0] && Math.abs(o.ra - 2.84) < 0.06,
    `1.43 Fill, salts: a 12 × 8 nm box takes ${o.sn} ions of table salt as a checkerboard, as many Na⁺ as Cl⁻, each with four of the other kind ${o.sa.toFixed(2)} Å off; in 3-D a 2.6 nm cube takes ${o.rn} as rock salt, each with six of the other kind ${o.ra.toFixed(2)} Å off (real salt: 2.82); left alone with no bath both share their motion with their springs and cool (${Math.round(o.sT[0])} → ${Math.round(o.sT[1])} K flat, ${Math.round(o.rT[0])} → ${Math.round(o.rT[1])} K in 3-D), where rock salt laid at the deeper spacing beside it, 2.55 Å, heats itself (${Math.round(o.hot[0])} → ${Math.round(o.hot[1])} K)`, '1.43 fill salts: ' + JSON.stringify(o));
  check(o.wn > 800 && o.wAtoms === 3 * o.wn && o.wBonds === 2 * o.wn && o.wOO > 2.4 && o.wOO < 4.5 && o.wClear > 1.5 && o.wAgain === 0 && o.w3 > 300 && o.w3Atoms === 3 * o.w3 && o.w3Bonds === 2 * o.w3 && o.w3Tip > 0.5 && o.w3z > 9 && o.w3OO > 2.4
    && o.tables[0] > 90 && o.tables[1] === 3 && o.tables[2] > 120,
    `1.43 Fill, molecules: a 12 × 8 nm box takes ${o.wn} water molecules whole (${o.wAtoms} atoms, ${o.wBonds} bonds), ${o.wg.toFixed(1)} Å between one and the next, none within ${o.wClear.toFixed(1)} Å of the copper already there, and a second fill adds none; a 3 nm cube in 3-D takes ${o.w3}, tipped out of the plane (${o.tables[2]} molecules have a measured gap)`, '1.43 fill molecules: ' + JSON.stringify(o));
  check(o.ok.join() === 'true,true,true,true' && o.in > 500 && o.iq && r6(o.id - o.ia) && o.iT[1] > 2 * o.iT[0] && o.bn > 500 && o.bq,
    `1.43 Fill, ions and bare nuclei: laid as the atom is (${o.in} Na⁺, ${o.ia.toFixed(2)} Å apart, each still 1+; ${o.bn} bare helium nuclei, each 2+), and they then push each other apart as charges of one sign do (Na⁺: ${Math.round(o.iT[0])} → ${Math.round(o.iT[1])} K in ${60} steps)`, '1.43 fill ions: ' + JSON.stringify(o));
  check(o.cn > 4000 && r6(o.cd[0] - o.ca) && r6(o.cd[1] - o.ca) && o.cd[2] > 1.3 * o.ca && o.cz > 15 && o.cT[1] < 0.8 * o.cT[0] && o.cAgain === 0 && o.blockN > 100 && o.blockN < o.cn / 8 && o.block[0] <= 12 && o.block[1] <= 8 && o.block[2] <= 5 && o.block[2] > 2.5,
    `1.43 Fill in 3-D: a 4 nm cube takes ${o.cn.toLocaleString('en-US')} copper atoms face-centred cubic, each with twelve neighbours ${o.ca.toFixed(2)} Å off, through the whole depth; left alone they cool as an undistorted crystal does (${Math.round(o.cT[0])} → ${Math.round(o.cT[1])} K); a block of 24 × 16 × 10 Å takes ${o.blockN}, all inside it`, '1.43 fill 3-D: ' + JSON.stringify(o));
  // in the page: water by a click; then a 3-D box of copper by a click, and a dragged part of it
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ viewport: { width: 1280, height: 860 }, settle: 800 }); page = own.page; }
  const r = {}, click = async (dx, dy, tx, ty) => { const c = await page.evaluate(() => { const b = $('cv').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await page.mouse.move(c[0] + dx, c[1] + dy); await page.mouse.down();
    if (tx !== undefined) for (let i = 1; i <= 6; i++) await page.mouse.move(c[0] + dx + (tx - dx) * i / 6, c[1] + dy + (ty - dy) * i / 6); await page.mouse.up(); await page.waitForTimeout(250); };
  await page.evaluate(() => { loadPreset('empty'); setRunning(false); setSetting('maxParts', 20000); setBox(120, 80); fitView(); setTool('place'); selectSpec({ kind: 'mol', mol: 'H2O' }); OPT.place.count = 'fill'; buildToolOpts(); }); await page.waitForTimeout(150);
  r.help = await page.evaluate(() => [...document.querySelectorAll('#toolopts .help')].map(e => e.textContent).find(t => /^Click:/.test(t))); await click(40, 20);
  r.water = await page.evaluate(() => ({ o: W.parts.filter(p => !p.dead && p.Z === 8).length, n: W.parts.filter(p => !p.dead).length, bonds: W.bonds.length })); r.undo = await page.evaluate(() => { undoStep(-1); return W.parts.filter(p => !p.dead).length; });
  await page.evaluate(() => { loadPreset('d3empty'); setRunning(false); for (const p of W.parts) p.dead = true; W.parts.length = 0; W.bonds.length = 0; setTool('place'); selectSpec({ kind: 'atom', Z: 29, A: 63 }); OPT.place.count = 'fill'; buildToolOpts(); }); await page.waitForTimeout(500);
  r.d3 = await page.evaluate(() => ({ d3: W.d3, box: [W.box.w, W.box.h, W.box.d], left: W.parts.length, fill: !!document.querySelector('#toolopts [data-g="count"] [data-v="fill"]'), help: [...document.querySelectorAll('#toolopts .help')].map(e => e.textContent).find(t => /^Click:/.test(t)) }));
  const cu = () => page.evaluate(() => { const L = W.parts.filter(p => !p.dead && p.Z === 29), ext = (k) => (L.length ? Math.max(...L.map(p => Math.abs(p[k]))) : 0); return { n: L.length, x: ext('x'), y: ext('y'), z: ext('z') }; });
  await click(-50, -40, 50, 40); r.part = await cu(); await click(0, 0); r.all = await cu();
  await page.evaluate(() => { OPT.place.count = 1; setTool('grab'); loadPreset('empty'); });
  if (own) { if (own.errors.length) check(false, '', '1.43 fill page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(/water molecules|H₂O molecules|molecules/.test(r.help) && r.water.o > 800 && r.water.n === 3 * r.water.o && r.water.bonds === 2 * r.water.o && r.undo === 0 && r.d3.d3 && r.d3.left === 0 && r.d3.fill && /face-centred cubic/.test(r.d3.help)
    && r.part.n > 0 && r.part.n < r.all.n && Math.max(r.part.x, r.part.y, r.part.z) > 0.3 * r.d3.box[0] && r.all.n > 0.5 * 4 * r.d3.box[0] * r.d3.box[1] * r.d3.box[2] / Math.pow(2.352 * Math.SQRT2, 3) && Math.min(r.all.x, r.all.y, r.all.z) > 0.3 * r.d3.box[0],
    `1.43 Fill in the page: with water chosen a click fills the 12 × 8 nm box with ${r.water.o} molecules ("${r.help}") and one Undo takes them back; in the empty 3-D box Count offers Fill for copper ("${r.d3.help}"): a drag fills the rectangle drawn, through the box along the view (${r.part.n} atoms, ${(2 * Math.max(r.part.x, r.part.y, r.part.z)).toFixed(0)} Å deep), a click the rest of the box (${r.all.n.toLocaleString('en-US')} in all), in every direction`, '1.43 fill page: ' + JSON.stringify(r));
};
PARTS.limitrow = async (page, check) => { // (1.43.1: the particle limit's choices no longer push the Settings window's rows out to the right)
  const { openPage } = require('./browser'), o = {};
  for (const [name, big, w] of [['app', true, 1280], ['narrow', true, 400], ['page', false, 1280]]) { const own = await openPage({ big, viewport: { width: w, height: 860 }, settle: 600 });
    o[name] = await own.page.evaluate(async () => { openSettings('perf'); await new Promise(r => setTimeout(r, 200)); const box = document.querySelector('#setModal .sbox'), s = $('segMax'), b = [...s.querySelectorAll('button')].filter(e => !e.hidden), R = box.getBoundingClientRect(), tops = [...new Set(b.map(e => Math.round(e.getBoundingClientRect().top)))];
      const other = [...box.querySelectorAll('.spane:not([hidden]) .srow > .seg, .spane:not([hidden]) .srow > button')].filter(e => e.offsetParent).every(e => e.getBoundingClientRect().right <= R.right + 1);
      const fits = b.every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= s.getBoundingClientRect().right + 1); b[b.length - 1].click(); await new Promise(r => setTimeout(r, 100));
      return { n: b.length, over: box.scrollWidth - box.clientWidth, seg: Math.round(s.getBoundingClientRect().width), room: box.clientWidth, lines: tops.length, other, fits, set: SET.maxParts }; });
    if (own.errors.length) check(false, '', '1.43.1 limit row page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  const ok = (r, n, lines, set) => r.n === n && r.over === 0 && r.seg <= r.room && r.lines === lines && r.other && r.fits && r.set === set;
  check(ok(o.app, 13, 2, 2000000) && ok(o.page, 9, 1, 100000) && o.narrow.n === 13 && o.narrow.over === 0 && o.narrow.seg <= o.narrow.room && o.narrow.lines >= 3 && o.narrow.fits,
    `1.43.1 Settings, Particle limit: its thirteen choices in the desktop app take ${o.app.lines} lines ${o.app.seg} px wide in a window with ${o.app.room} px of room, which is no wider for it (${o.app.over} px over; it was 295), every other row's control inside the window, the last choice still sets two million; ${o.narrow.lines} lines in a 400 px window; the page's nine stay on one line`, '1.43.1 limit row: ' + JSON.stringify(o));
};
PARTS.lgplzip = async (page, check) => { // (1.44.1: the source of the LGPL parts comes with the game itself: an archive in the page, handed over from Help)
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), { lgplFiles, unzip } = require('../tools/lgplzip.js');
  const built = fs.readFileSync(path.join(root, 'dist', 'atom-forge.html'), 'utf8'), zipFile = fs.readFileSync(path.join(root, 'src', 'lgpl-source.zip'));
  const m = built.match(/const AF_LGPL_ZIP_B64 = "([A-Za-z0-9+/=]+)";/), inPage = m ? Buffer.from(m[1], 'base64') : Buffer.alloc(0), files = unzip(inPage), names = Object.keys(files);
  // the archive is the files as they are now (in the suite's copy of the repository only part of them is there: those are compared)
  const whole = fs.existsSync(path.join(root, '.git')) && fs.existsSync(path.join(root, 'gx', 'Cargo.toml')), want = whole ? lgplFiles() : names.filter(n => n !== 'README.md' && fs.existsSync(path.join(root, n))).map(n => [n, n]);
  const stale = want.filter(([n, f]) => !files[n] || !files[n].equals(fs.readFileSync(path.join(root, f)))).map(x => x[0]), extra = whole ? names.filter(n => !want.some(w => w[0] === n)) : [];
  const has = (re) => names.some(n => re.test(n)), readme = (files['README.md'] || '').toString();
  // what its README tells a reader to do is true of the page: each part sits in it as the block named
  const xa = built.indexOf('/* ---- xtb.js ---- */\n'), xb = built.indexOf('\n/* ---- ', xa + 10), block = xa >= 0 ? built.slice(xa + 23, xb) : '', xtb = fs.readFileSync(path.join(root, 'src', 'xtb.js'), 'utf8');
  const gx = fs.readFileSync(path.join(root, 'src', 'wasm', 'gxtb.wasm')).toString('base64'), gxIn = built.includes('const GXTB_WASM_B64 = "' + gx + '";');
  const stage = fs.readFileSync(path.join(root, 'tools', 'stage-app.js'), 'utf8').includes('atom-forge-lgpl-parts-source.zip');
  check(inPage.equals(zipFile) && names.length > 150 && !stale.length && !extra.length && has(/^tools\/xtb\/gfn2\.js$/) && has(/^tools\/xtb\/mksrc\.js$/) && has(/^gx\/src\/lib\.rs$/) && has(/^gx\/axtb\/crates\/gxtb\/src\/scf\.rs$/) && has(/^gx\/Cargo\.toml$/) && has(/^LICENSES\/LGPL-3\.0\.txt$/) && has(/^LICENSES\/GPL-3\.0\.txt$/) && has(/^THIRD-PARTY-NOTICES\.md$/) && has(/^\.github\/workflows\/gxtb\.yml$/)
    && /\/\* ---- xtb\.js ---- \*\//.test(readme) && /const GXTB_WASM_B64 = "/.test(readme) && /wasm32-wasip1/.test(readme) && block.trim() === xtb.trim() && gxIn && stage,
    `1.44.1 the source of the LGPL parts comes with the game: the page carries an archive of ${names.length} files (${(inPage.length / 1e6).toFixed(2)} MB; the quantum-bonds translations, the g-xTB module's Rust with Atom Forge's changes, its build recipe, the licence texts and notices), each the same as the file in the repository now${whole ? '' : ' (those this copy of the repository has)'}; its README's two steps hold for the page (the xtb.js block is src/xtb.js as it stands, the g-xTB module is the base64 on the line named); the Windows app gets the archive in its licenses folder`,
    '1.44.1 lgpl archive: ' + JSON.stringify({ inPage: inPage.length, file: zipFile.length, names: names.length, whole, stale: stale.slice(0, 8), extra: extra.slice(0, 8), block: block.length, xtb: xtb.length, gxIn, stage }) + ' (after a change in tools/xtb, gx, LICENSES or the notices: node tools/lgplzip.js, then node build.js)');
  let own = null; if (!page) { const { openPage } = require('./browser'); own = await openPage({ settle: 600 }); page = own.page; }
  const r = await page.evaluate(() => { openHelp(); const a = $('lgplZip'); a.scrollIntoView(); return { link: !!a, text: a.textContent, size: $('lgplSize').textContent, shown: a.offsetParent !== null, gh: [...document.querySelectorAll('#helpModal a[data-wiki]')].map(e => e.getAttribute('href')), len: lgplSource().length }; });
  let got = null; try { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#lgplZip')]); const p = await d.path(); got = { name: d.suggestedFilename(), same: !!p && fs.readFileSync(p).equals(zipFile) }; } catch (e) { got = { error: String(e).slice(0, 160) }; }
  await page.evaluate(() => hideModal('helpModal'));
  if (own) { if (own.errors.length) check(false, '', '1.44.1 lgpl archive page errors: ' + own.errors.join(' | ')); await own.browser.close(); }
  check(r.link && r.shown && /download the source of the LGPL parts/.test(r.text) && /zip archive, 1\.\d MB/.test(r.size) && r.len === zipFile.length && r.gh.length === 1 && r.gh[0] === 'https://github.com/graybob74/atom-forge/' && got.name === 'atom-forge-lgpl-parts-source.zip' && got.same,
    `1.44.1 Help, Other people's work: "${r.text}" ${r.size} hands over ${got.name}, byte for byte the archive in the repository, with no site asked; the repository's address is beside it as a second place`, '1.44.1 lgpl download: ' + JSON.stringify({ r, got }));
  // inside another site's page, set up as Patch's play page is (another origin; a sandbox that allows neither downloads nor new tabs): the archive's own address, to copy
  const http = require('http'), D = require('./deps'), { chromium } = D.dep('playwright'), html = fs.readFileSync(path.join(__dirname, 'skeleton-head.html'), 'utf8') + built + '</body></html>';
  const game = http.createServer((q, w) => { const u = q.url.split('?')[0], body = u === '/' ? Buffer.from(html) : u === '/licenses/atom-forge-lgpl-parts-source.zip' ? zipFile : null; if (!body) { w.writeHead(404); w.end(); return; } w.writeHead(200, { 'Content-Type': u === '/' ? 'text/html; charset=utf-8' : 'application/zip', 'Content-Length': body.length }); w.end(q.method === 'HEAD' ? undefined : body); });
  const host = http.createServer((q, w) => { w.writeHead(200, { 'Content-Type': 'text/html' }); w.end(`<!doctype html><title>host</title><iframe src="http://127.0.0.1:${game.address().port}/" style="position:fixed;inset:0;width:100%;height:100%;border:0" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms" allow="fullscreen; gamepad; autoplay; clipboard-write"></iframe>`); });
  await new Promise(res => game.listen(0, '127.0.0.1', res)); await new Promise(res => host.listen(0, '127.0.0.1', res));
  const browser = await chromium.launch(D.launchOpts({ headless: true })), ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 860 } }), pg = await ctx.newPage(), h = {};
  try { await pg.goto(`http://localhost:${host.address().port}/`); await pg.waitForFunction(() => window.frames.length > 0, null, { timeout: 20000 }); const g = pg.frames().find(f => f.url().includes(':' + game.address().port)); await g.waitForFunction(() => typeof openHelp === 'function' && typeof W !== 'undefined', null, { timeout: 30000 });
    await g.evaluate(() => { openHelp(); $('lgplZip').scrollIntoView({ block: 'center' }); }); await g.waitForFunction(() => !$('lgplAt').hidden, null, { timeout: 10000 }).catch(() => {});
    try { await Promise.all([pg.waitForEvent('download', { timeout: 4000 }), g.click('#lgplZip')]); h.dl = true; } catch (e) { h.dl = false; }
    try { await Promise.all([ctx.waitForEvent('page', { timeout: 3000 }), g.click('#helpModal a[data-wiki]')]); h.tab = true; } catch (e) { h.tab = false; }
    Object.assign(h, await g.evaluate(() => ({ shown: !$('lgplAt').hidden, url: $('lgplUrl').textContent }))); await g.click('#lgplCopy'); await pg.waitForTimeout(300); h.btn = await g.evaluate(() => $('lgplCopy').textContent);
    h.gives = h.url ? await new Promise(res => http.get(h.url, (x) => { const c = []; x.on('data', d => c.push(d)); x.on('end', () => res(x.statusCode === 200 && Buffer.concat(c).equals(zipFile))); }).on('error', () => res(false))) : false;
  } catch (e) { h.error = String(e).slice(0, 200); }
  await browser.close(); game.close(); host.close();
  check(h.dl === false && h.tab === false && h.shown && /\/licenses\/atom-forge-lgpl-parts-source\.zip$/.test(h.url) && /Copied|Select it and copy/.test(h.btn) && h.gives === true,
    `1.44.1 inside another site's page, set up as Patch's is (it lets the game neither download nor open a tab: neither happened here), Help gives the archive's own address beside the game, ${String(h.url).replace(/^http:\/\/[^/]+/, '…')}, with a button that copies it ("${h.btn}"), and that address answers with the archive, byte for byte`, '1.44.1 lgpl in a sandbox: ' + JSON.stringify(h));
};
module.exports = async function f139(page, check, say, openPage, only) {
  for (const [k, f] of Object.entries(PARTS)) {
    if (only && only.length && !only.includes(k)) continue;
    try { await f(page, check); } catch (e) { check(false, '', `1.39 ${k}: ${e.message.split('\n')[0]}`); }
  }
};
if (require.main === module) (async () => {
  let fails = 0; const check = (ok, good, bad) => { if (ok) console.log('  ' + good); else { fails++; console.log('FAIL ' + bad); } };
  await module.exports(null, check, null, null, process.argv.slice(2));
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();
