'use strict';
/* ============================================================================
   Atom Forge — g-xTB for quantum bonds (PERF-NOTES item 122; quantum method 6)
   g-xTB 2.0.1 (Froitzheim, Müller, Hansen, Grimme 2025: a tight-binding method with a charge-dependent polarized
   basis, a Fock-exchange-like term and its own dispersion, fitted to hybrid density-functional data for H to Lr) as
   axtb computes it (github.com/atomsforhumanity/axtb, a Rust implementation; LGPL-3.0-or-later, carried with Atom
   Forge's changes in gx/axtb/, the wrapper in gx/src/lib.rs). The module (src/wasm/gxtb.wasm, built from gx/ for
   wasm32-wasip1; build.js embeds it as GXTB_WASM_B64) has a memory of its own and runs on the thread that calls it.
   Spins (stage 2): GX.energy computes one spin state (paired, parted, or a number of unpaired electrons); which one a
   cluster is in is gxSpin's business (bo.js).
   There is no JavaScript twin: without WebAssembly, or without the module, the method is not offered (boQmMethod
   keeps the method it had).
   GX.energy is the one call, shaped as FCI.energy: energy (eV), forces' slopes (eV/Å), Mulliken charges, Mayer bond
   orders, with an outside potential per atom. One calculator per cluster (its atoms, charge and unpaired electrons),
   kept by the cluster's signature, each starting its SCF from its own last converged state; a measurement leaves
   that state as it was, so a run is the same however often its energy is read.
   ========================================================================== */
const GX = { on: false, tried: false, loading: null, note: '', module: null, ex: null, mem: null, calcs: new Map(), naoZ: new Map(), keep: 6, cap: 0, ptr: null, tick: 0,
  /* ACC: the SCF's thresholds times this (the game's, as XQ.acc: forces that keep the books). ETEMP < 0: g-xTB's own
     electronic temperature, 0 K (whole occupations): its free atoms are fitted so. At 300 K an oxygen atom's two unpaired
     electrons smear evenly over its three p orbitals and it comes out 1.90 eV higher (−75.0067 against −75.0766 Eh),
     which would bind every oxygen compound 1.9 eV per oxygen too strongly. */
  ACC: 0.01, ETEMP: -1, MAXIT: 250, BOHR: 0.529177210544, EH: 27.211386245988, // (axtb's CODATA 2022 values: its numbers are its own)
  calls: 0, fails: 0, news: 0, traps: 0, swaps: 0, swapE: 0, lastErr: '' };
/* The six imports the module names (wasm32-wasip1): no environment, no output, and a clock that stands still (it only
   times the module's own phases, which nothing here reads; a moving clock would be the one thing in it that differs
   from run to run). */
function gxImports() {
  const dv = () => new DataView(GX.mem.buffer);
  return { wasi_snapshot_preview1: {
    environ_get: () => 0,
    environ_sizes_get: (a, b) => { const v = dv(); v.setUint32(a, 0, true); v.setUint32(b, 0, true); return 0; },
    clock_time_get: (id, prec, out) => { dv().setBigUint64(out, 0n, true); return 0; },
    fd_write: (fd, iov, n, out) => { dv().setUint32(out, 0, true); return 0; },
    proc_exit: (c) => { throw new Error('g-xTB module exit ' + c); },
    sched_yield: () => 0 } };
}
function gxInstantiate(module) {
  GX.module = module; GX.calcs.clear(); GX.cap = 0; GX.ptr = null; GX.naoZ.clear();
  const inst = new WebAssembly.Instance(module, gxImports()); GX.ex = inst.exports; GX.mem = inst.exports.memory;
  if (GX.ex._initialize) GX.ex._initialize();
  GX.on = true; GX.note = '';
}
/* The module made ready: at once in Node (the tests), compiled off the main thread in a page (then(): called when it
   is, or with false when it cannot be). */
function gxLoad(then) {
  if (GX.on) { if (then) then(true); return true; }
  if (GX.tried && !GX.loading) { if (then) then(false); return false; }
  if (GX.loading) { if (then) GX.loading.push(then); return false; }
  GX.tried = true;
  if (typeof WebAssembly === 'undefined') { GX.note = 'no WebAssembly'; if (then) then(false); return false; }
  if (typeof GXTB_WASM_B64 !== 'string' || !GXTB_WASM_B64) { GX.note = 'no module'; if (then) then(false); return false; }
  const bytes = wasmBytes(GXTB_WASM_B64), pr = globalThis.process, isNode = !!(pr && pr.versions && pr.versions.node); // (as wasm.js tells Node from a page)
  if (isNode) {
    try { gxInstantiate(new WebAssembly.Module(bytes)); } catch (e) { GX.note = 'module: ' + (e.message || e); GX.on = false; }
    if (then) then(GX.on); return GX.on;
  }
  GX.loading = then ? [then] : [];
  WebAssembly.compile(bytes).then((m) => { try { gxInstantiate(m); } catch (e) { GX.note = 'module: ' + (e.message || e); GX.on = false; } }, (e) => { GX.note = 'compile: ' + (e.message || e); GX.on = false; })
    .then(() => { const q = GX.loading; GX.loading = null; for (const f of q) f(GX.on); });
  return false;
}
/* room in the module's memory for a cluster of n atoms (grown when a larger one comes) */
function gxRoom(n) {
  if (n <= GX.cap) return GX.ptr;
  const ex = GX.ex, old = GX.ptr, oc = GX.cap, sz = (c) => ({ z: 4 * c, x: 24 * c, v: 8 * c, s: 8 * c, g: 24 * c, q: 8 * c, m: 8 * c, t: 8 * c, b: 8 * c * c, o: 64, e: 512 });
  if (old) { const s = sz(oc); for (const k of Object.keys(s)) ex.gx_dealloc(old[k], s[k]); }
  const cap = Math.max(n, 8), s = sz(cap), p = {}; for (const k of Object.keys(s)) p[k] = ex.gx_alloc(s[k]);
  GX.cap = cap; GX.ptr = p; return p;
}
function gxErrText() {
  const p = GX.ptr; if (!p) return ''; const k = GX.ex.gx_error(p.e, 512), b = new Uint8Array(GX.mem.buffer, p.e, k); let s = ''; for (let i = 0; i < k; i++) s += String.fromCharCode(b[i]); return s;
}
/* Drop every calculator (the method left, a new world): the next cluster starts fresh. */
function gxForget() { if (GX.on) for (const c of GX.calcs.values()) GX.ex.gx_drop(c.h); GX.calcs.clear(); }
/* Energy of the atoms Z at xyz (Å), total charge, uhf unpaired electrons (null: 0 or 1 by the electron count).
   o.grad: the slopes too; o.vext: the outside potential at each atom (Hartree per unit charge) or null; o.sig: the
   cluster's signature (its calculator is kept under it; without one the atoms and charge are it); o.measure: leave
   the calculator's start as it was; o.cold: start the SCF from g-xTB's own start, not the calculator's last state.
   Spins (stage 2): o.unrestricted: two spin channels also with no unpaired electron; o.seed: a magnetization per atom
   that a fresh start begins from and a warm one is nudged by; o.take { u, unrestricted }: start from that
   calculator's last state; o.part (an angle): start from the paired calculator's state (its last call asked for the
   pair) with the top two electrons parted by that angle; o.pair: also tr, the frontier pair's pattern per atom (a seed for parting spins).
   Returns { E, Eext (eV), g (eV/Å, rows) or null, q, bonds (n × n), converged, iterations, nao, mag (alpha minus
   beta electrons per atom), fr (the highest occupied and lowest empty level of the alpha and the beta channel, eV), u }; converged false (and no numbers) when the SCF did not settle; throws on anything else. */
GX.energy = function (Z, xyz, charge, uhf, o = {}) {
  if (!GX.on) throw new Error('g-xTB: ' + (GX.note || 'not loaded'));
  const n = Z.length, ex = GX.ex, p = gxRoom(n), B = GX.BOHR, EH = GX.EH;
  const ne = Z.reduce((a, z) => a + z, 0) - charge, u = uhf === null || uhf === undefined ? ne % 2 : uhf;
  const base = (o.sig || 'z:' + Z.join(',')) + '|' + charge + '|', key = base + u + (o.unrestricted ? 'u' : '');
  new Int32Array(GX.mem.buffer, p.z, n).set(Z);
  const X = new Float64Array(GX.mem.buffer, p.x, 3 * n); for (let i = 0; i < n; i++) { X[3 * i] = xyz[i][0] / B; X[3 * i + 1] = xyz[i][1] / B; X[3 * i + 2] = (xyz[i][2] || 0) / B; }
  let c = GX.calcs.get(key);
  if (!c) {
    const h = ex.gx_new(n, p.z, p.x, charge, u, GX.ACC, GX.ETEMP, GX.MAXIT, o.unrestricted ? 1 : 0);
    if (h < 0) throw new Error('g-xTB: ' + gxErrText());
    c = { h, n, t: 0 }; GX.calcs.set(key, c); GX.news++;
    if (GX.calcs.size > GX.keep) { let old = null, ok = null; for (const [k, v] of GX.calcs) if (v !== c && (!old || v.t < old.t)) { old = v; ok = k; } ex.gx_drop(old.h); GX.calcs.delete(ok); }
  }
  c.t = ++GX.tick;
  if (o.take) { const src = GX.calcs.get(base + o.take.u + (o.take.unrestricted ? 'u' : '')); if (src && src !== c) ex.gx_take(c.h, src.h); } // (start from another spin state's last result)
  if (o.part) { const src = GX.calcs.get(base + '0'); if (src && src !== c && ex.gx_part(c.h, src.h, o.part) !== 0) throw new Error('g-xTB: ' + gxErrText()); } // (from the paired state with its top two electrons parted)
  if (o.vext) new Float64Array(GX.mem.buffer, p.v, n).set(o.vext);
  if (o.seed) new Float64Array(GX.mem.buffer, p.s, n).set(o.seed);
  const flags = (o.grad ? 1 : 0) | 2 | (o.measure ? 4 : 0) | (o.cold ? 8 : 0) | (o.pair ? 16 : 0);
  let st;
  try { st = ex.gx_sp(c.h, p.x, o.vext ? p.v : 0, o.seed ? p.s : 0, flags, p.g, p.q, p.b, p.m, p.t, p.o); }
  catch (e) { GX.traps++; GX.lastErr = String(e && e.message || e); try { gxInstantiate(GX.module); } catch (e2) { GX.on = false; GX.note = 'module: ' + (e2.message || e2); } throw e; } // (a trap leaves the module's memory half written: a fresh instance, every calculator gone)
  GX.calls++;
  if (st === 1) { GX.fails++; GX.lastErr = gxErrText(); return { converged: false, iterations: GX.MAXIT, E: NaN, Eext: 0, g: null, q: null, bonds: null, nao: 0, mag: null, tr: null, fr: null, u }; }
  if (st !== 0) throw new Error('g-xTB: ' + gxErrText());
  const buf = GX.mem.buffer, out = new Float64Array(buf, p.o, 8), q = Array.from(new Float64Array(buf, p.q, n)), mag = Array.from(new Float64Array(buf, p.m, n)), tr = o.pair ? Array.from(new Float64Array(buf, p.t, n)) : null, bonds = Float64Array.from(new Float64Array(buf, p.b, n * n));
  let g = null; if (o.grad) { const G = new Float64Array(buf, p.g, 3 * n), k = EH / B; g = new Array(n); for (let i = 0; i < n; i++) g[i] = [G[3 * i] * k, G[3 * i + 1] * k, G[3 * i + 2] * k]; }
  return { E: out[0] * EH, Eext: out[1] * EH, g, q, bonds, converged: true, iterations: out[2], nao: out[3], mag, tr, fr: [out[4] * EH, out[5] * EH, out[6] * EH, out[7] * EH], u };
};
/* The free atom: the lowest of the unpaired-electron counts its shell allows (Hund's rule found, not assumed). */
GX.atomE = function (Z) {
  let best = Infinity;
  for (let u = Z % 2; u <= Math.min(Z, 8); u += 2) { let r; try { r = GX.energy([Z], [[0, 0, 0]], 0, u); } catch (e) { continue; } if (r.converged && r.E < best) best = r.E; }
  for (const k of [...GX.calcs.keys()]) if (k.startsWith('z:' + Z + '|')) { GX.ex.gx_drop(GX.calcs.get(k).h); GX.calcs.delete(k); }
  if (!(best < Infinity)) throw new Error('g-xTB: no free atom for Z = ' + Z);
  return best;
};
/* a member's orbitals in g-xTB's basis (what a calculation's cost grows with), from the module's own table */
GX.nAO = (Z) => { let v = GX.naoZ.get(Z); if (v === undefined) { v = GX.on ? GX.ex.gx_nao(Z) : 9; if (GX.on) GX.naoZ.set(Z, v); } return v; };
