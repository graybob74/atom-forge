#!/usr/bin/env node
/* src/lattice.gen.js: the spacings the Place tool's Fill lays things at (items 128 and its rest, 1.43), each the one at
   which the lattice has the least energy in the game's own force field. Found, not looked up: the potential energy
   of a patch at rest (every pair counted) is taken over a range of spacings and the lowest narrowed down.
     LAT_A   an element's atoms on a flat triangular lattice (24 × 24): the nearest-neighbour distance, Å
     LAT_A3  the same in 3-D, face-centred cubic (4 × 4 × 4 cells, 256 atoms): the nearest-neighbour distance
     LAT_S   a salt of two single-atom ions (the library's NaCl, KCl, LiF): [flat checkerboard, 3-D rock salt], the
             distance between neighbouring ions
     LAT_G   a molecule of the library, laid as drawn in rows of boxes its own width and height apart plus a gap,
             every other row half a box along (5 × 5): the gap, Å
   (Letting a patch settle does not give these: over a thousand steps a sheet keeps nearly the spacing it was laid at,
   copper 2.35 Å from 2.40 and 2.62 from 2.70, though its energy is least at 2.51.) A thing with no lowest point inside
   its range (ions of one sign, which only push apart) gets no entry, and Fill lays it at its contact distance.
   Run after a change of the force field or of the library: node tools/latgen.js (about 10 min). */
const fs = require('fs'), path = require('path');
const { load } = require('../tests/load.js');
const X = load('all', { seed: 1 }), W = X.W; X.setMaxParts(6000);
const flat = (w) => { X.baseWorld(Math.ceil(w), Math.ceil(w), 0, 0); }, deep = (w) => { X.PRESETS.empty.build(); X.setBox(Math.ceil(w), Math.ceil(w)); X.world3d(Math.ceil(w)); W.T = 0; W.gamma = 0; };
const energy = () => { X.forcesNoEvents(); return X.totalEnergy().pe; };
/* the lowest point of f on [lo, hi]: a scan of K + 1 points, then golden section to tol; null if it is at an end */
const lowest = (f, lo, hi, K, tol) => { const e = []; for (let k = 0; k <= K; k++) e.push(f(lo + (hi - lo) * k / K)); let b = 0; for (let k = 1; k <= K; k++) if (e[k] < e[b]) b = k;
  if (b === 0 || b === K) return null; let a = lo + (hi - lo) * (b - 1) / K, c = lo + (hi - lo) * (b + 1) / K; const g = 0.381966; let x1 = a + g * (c - a), x2 = c - g * (c - a), f1 = f(x1), f2 = f(x2);
  while (c - a > tol) { if (f1 < f2) { c = x2; x2 = x1; f2 = f1; x1 = a + g * (c - a); f1 = f(x1); } else { a = x1; x1 = x2; f1 = f2; x2 = c - g * (c - a); f2 = f(x2); } } return [(a + c) / 2, Math.min(f1, f2)]; };
const A = {}, A3 = {}, S = {}, G = {}, FCC = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];
for (let Z = 1; Z <= 103; Z++) { const el = X.ELEMENTS[Z]; if (!el) continue; const r0 = el.uffR || 3;
  try { const n = 24, r = lowest((a) => { flat(n * a + 80); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) X.addAtom(Z, (i + 0.5 * (j & 1) - n / 2) * a, (j - n / 2) * a * Math.sqrt(3) / 2, { T: 0 }); return energy() / (n * n); }, 0.5 * r0, 1.3 * r0, 24, 0.002); if (r && r[1] < -1e-4) A[Z] = +r[0].toFixed(3); } catch (e) { console.error(Z, el.sym, 'flat:', e.message.slice(0, 60)); }
  try { const n = 4, r = lowest((a) => { const c = a * Math.SQRT2; deep(n * c + 80); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) for (const b of FCC) X.addAtom(Z, (i + b[0] - n / 2) * c, (j + b[1] - n / 2) * c, { T: 0, z: (k + b[2] - n / 2) * c }); return energy() / (4 * n * n * n); }, 0.5 * r0, 1.3 * r0, 24, 0.002); if (r && r[1] < -1e-4) A3[Z] = +r[0].toFixed(3); } catch (e) { console.error(Z, el.sym, '3-D:', e.message.slice(0, 60)); }
  console.error(String(Z).padStart(3), el.sym.padEnd(2), 'flat', A[Z] || '-', '3-D', A3[Z] || '-');
}
const isSalt = (M) => M.atoms.length === 2 && !M.bonds.length && M.atoms[0][3] && M.atoms[1][3] === -M.atoms[0][3];
for (const k of Object.keys(X.MOLECULES)) { const M = X.MOLECULES[k]; if (X.isObject({ kind: 'mol', mol: k })) continue;
  try {
    if (isSalt(M)) { const [p, q] = M.atoms;
      /* A salt's energy against its spacing is not one valley: charges act to 6 Å, so it has a kink wherever a shell of
         neighbours crosses that distance, and the lowest point of a small block can sit on a kink, where the ions' own
         heat carries pairs across the 6 Å and the crystal heats itself (rock salt at 2.55 Å: 300 → 477 K in 8 tu with
         the books 5 eV open; in the next valley, 2.85 Å, 300 → 182 K and the books shut). So: every valley of a block
         big enough to be mostly inside (flat 16 × 16, 3-D 10 × 10 × 10), lowest first, and the first in which a
         crystal laid at 300 K with no bath is no hotter after 120 steps than it began. */
      const lay = (d3, a, T) => { const n = d3 ? 10 : 16; if (d3) deep(n * a + 80); else flat(n * a + 80); W.T = T;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let m = 0; m < (d3 ? n : 1); m++) { const s = (i + j + m) % 2 ? q : p; X.addAtom(s[0], (i - n / 2 + 0.5) * a, (j - n / 2 + 0.5) * a, { charge: s[3], T, z: d3 ? (m - n / 2 + 0.5) * a : 0 }); } return W.parts.length; };
      const temp = (d3) => { let ke = 0, c = 0; for (const o of W.parts) if (!o.dead) { ke += 0.5 * o.m * (o.vx * o.vx + o.vy * o.vy + (o.vz || 0) * (o.vz || 0)); c++; } return ke / c / 8.617e-5 / (d3 ? 1.5 : 1); };
      const valley = (d3) => { const f = (a) => { const N = lay(d3, a, 0); return energy() / N; }, h = 0.025, e = []; for (let a = 1.6; a <= 4.6001; a += h) e.push([a, f(a)]);
        const v = []; for (let k = 1; k < e.length - 1; k++) if (e[k][1] < e[k - 1][1] && e[k][1] <= e[k + 1][1] && e[k][1] < 0) v.push(e[k]); v.sort((x, y) => x[1] - y[1]);
        for (const [a0] of v) { const r = lowest(f, a0 - h, a0 + h, 4, 0.002), a = r ? r[0] : a0; lay(d3, a, 300); W.gamma = 0; X.forcesNoEvents(); const T0 = temp(d3); for (let i = 0; i < 120; i++) { W.dt = X.chooseDt(); X.step(W.dt); } const T1 = temp(d3);
          console.error(k.padEnd(6), d3 ? '3-D' : 'flat', 'valley at', a.toFixed(3), 'Å:', T0.toFixed(0), '→', T1.toFixed(0), 'K', T1 <= T0 ? 'kept' : 'heats itself'); if (T1 <= T0) return +a.toFixed(3); } return 0; };
      const f2 = valley(false), f3 = valley(true); if (f2 || f3) S[k] = [f2, f3]; continue; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const a of M.atoms) { x0 = Math.min(x0, a[1]); x1 = Math.max(x1, a[1]); y0 = Math.min(y0, a[2]); y1 = Math.max(y1, a[2]); } const w = x1 - x0, h = y1 - y0, n = M.atoms.length > 40 ? 4 : 5;
    const r = lowest((g) => { const cx = w + g, cy = h + g; flat(n * Math.max(cx, cy) + 90); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) X.addMolecule(k, (i + 0.5 * (j & 1) - n / 2) * cx, (j - n / 2 + 0.5) * cy, 0, 0); return energy() / (n * n); }, 0.6, 5.4, 16, 0.01);
    if (r) G[k] = +r[0].toFixed(2); console.error(k.padEnd(14), M.atoms.length, 'atoms,', w.toFixed(1), '×', h.toFixed(1), 'Å: gap', r ? r[0].toFixed(2) : '-');
  } catch (e) { console.error(k, ':', e.message.slice(0, 80)); }
}
const J = (o) => JSON.stringify(o).replace(/"([A-Za-z_][A-Za-z0-9_]*)":/g, '$1:').replace(/"(\d+)":/g, '$1:').replace(/,(?=[A-Za-z0-9_]+:)/g, ', ');
const src = `'use strict';
/* Generated by tools/latgen.js: do not edit. The spacings the Place tool's Fill lays things at, each where the lattice
   has the least energy in the game's own force field (Å): LAT_A an element's atoms on a flat triangular lattice, LAT_A3
   the same in 3-D (face-centred cubic), LAT_S a salt's ions [flat checkerboard, 3-D rock salt], LAT_G the gap between
   the boxes of a library molecule laid as drawn. ${Object.keys(A).length} + ${Object.keys(A3).length} elements, ${Object.keys(S).length} salts, ${Object.keys(G).length} molecules. */
const LAT_A = ${J(A)};
const LAT_A3 = ${J(A3)};
const LAT_S = ${J(S)};
const LAT_G = ${J(G)};
`;
fs.writeFileSync(path.join(__dirname, '..', 'src', 'lattice.gen.js'), src);
console.error('wrote src/lattice.gen.js:', Object.keys(A).length, 'flat,', Object.keys(A3).length, '3-D,', Object.keys(S).length, 'salts,', Object.keys(G).length, 'molecules');
