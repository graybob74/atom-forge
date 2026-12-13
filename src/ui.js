'use strict';
/* ============================================================================
   Atom Forge — user interface: tools, palette, panels, presets, main loop
   ========================================================================== */

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function store(k, v) { try { if (v === undefined) return localStorage.getItem('atomforge.' + k); localStorage.setItem('atomforge.' + k, v); } catch (e) { return null; } return null; }

const UI = {
  running: true, stepOnce: false, tool: 'place', spec: null, preset: 'soup', tab: 'lab',
  pointers: new Map(), drag: null, hoverP: null, mouse: null, spaceDown: false, clip: null, // clip: the Select tool's copied particles
  lastUI: 0, lastPanel: 0, lastHist: 0, lastLogSeq: -1, logFilter: { chem: true, em: true, nuc: true, tool: true },
  customSpec: null, ptSel: { Z: 26, A: 56, q: 0, bare: false, anti: false }, ptBound: false, fitted: false, vis: 0,
};

/* ------------------------------------------------------------------ particle specs */
const SPEC_P = { kind: 'atom', Z: 1, A: 1, bare: true };
const SPEC_ALPHA = { kind: 'atom', Z: 2, A: 4, bare: true };
const SPEC_PBAR = { kind: 'pbar' };
const SPEC_NBAR = { kind: 'nbar' };
const SPEC_HBAR = { kind: 'atom', Z: 1, A: 1, anti: true };
const QUICK = [
  { spec: SPEC_P, label: 'p⁺', color: '#ff5a4e', title: 'Proton: a bare hydrogen-1 nucleus, charge +1' },
  { spec: { kind: 'n' }, label: 'n', color: '#a9b4c2', title: 'Neutron: no charge; free neutrons decay (t½ 10 min)' },
  { spec: { kind: 'e' }, label: 'e⁻', color: '#4da8ff', title: 'Electron, charge −1' },
  { spec: SPEC_ALPHA, label: 'α', color: '#ffc85a', title: 'Alpha particle: a helium-4 nucleus, charge +2' },
  'sep',
  { spec: { kind: 'pos' }, label: 'e⁺', color: '#ff6fc8', title: 'Positron: the electron’s antiparticle, charge +1' },
  { spec: SPEC_PBAR, label: 'p̄', color: '#b56dff', title: 'Antiproton: the proton’s antiparticle, charge −1. Annihilates with ordinary matter' },
  { spec: SPEC_NBAR, label: 'n̄', color: '#66738a', title: 'Antineutron: the neutron’s antiparticle, no charge. Annihilates when it meets a nucleus; on its own it decays to an antiproton, a positron and a neutrino (t½ 10 min)' },
  { spec: SPEC_HBAR, label: 'H̄', color: '#d6a3ff', title: 'Antihydrogen: an antiproton orbited by a positron' },
  'sep',
  ...['H', 'He', 'C', 'N', 'O', 'Na', 'Cl', 'Fe', 'Cu', 'U'].map(sym => ({ spec: { kind: 'atom', Z: SYM2Z[sym], A: COMMON_A[SYM2Z[sym]] } })),
  'sep',
  ...['H2O', 'O2', 'H2', 'CH4'].map(m => ({ spec: { kind: 'mol', mol: m } })),
];
function sameSpec(a, b) {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === 'mol') return a.mol === b.mol;
  if (a.kind === 'exo') return a.sp === b.sp;
  if (a.kind === 'nu') return !!a.anti === !!b.anti && (a.fl || 'e') === (b.fl || 'e');
  if (a.kind === 'atom') return a.Z === b.Z && a.A === b.A && !!a.bare === !!b.bare && !!a.anti === !!b.anti && (a.charge || 0) === (b.charge || 0);
  return true;
}
function specLabel(s) {
  switch (s.kind) {
    case 'e': return 'e⁻';
    case 'pos': return 'e⁺';
    case 'pbar': return 'p̄';
    case 'nbar': return 'n̄';
    case 'n': return 'n';
    case 'gamma': return 'γ';
    case 'exo': return XP[s.sp].lab;
    case 'nu': return nuLab(s.anti, s.fl);
    case 'mol': return isoFormula(MOLECULES[s.mol].atoms.map(a => ({ el: ELEMENTS[SYM2Z[a[0]]], q: a[3] || 0, A: a[4] || 0 })));
    case 'atom': {
      if (s.bare) {
        if (s.Z === 1 && s.A === 1) return s.anti ? 'p̄' : 'p⁺';
        if (s.Z === 2 && s.A === 4 && !s.anti) return 'α';
        return nucSymA(s.Z, s.A - s.Z, s.anti) + sup((s.Z > 1 ? s.Z : '') + (s.anti ? '-' : '+'));
      }
      const iso = s.A !== COMMON_A[s.Z] ? sup(s.A) : '';
      const q = s.charge || 0;
      return iso + (s.anti ? barSym(ELEMENTS[s.Z].sym) : ELEMENTS[s.Z].sym) + (q ? sup((Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '-')) : '');
    }
  }
  return '?';
}
function specName(s) {
  switch (s.kind) {
    case 'e': return 'Electron';
    case 'pos': return 'Positron';
    case 'pbar': return 'Antiproton';
    case 'nbar': return 'Antineutron';
    case 'n': return 'Neutron';
    case 'gamma': return 'Photon (light, X-ray or γ ray)';
    case 'exo': return XP_NAME[s.sp] || PART_NAMES[s.sp] || (XP[s.sp].hyp ? hypName(s.sp) : XP[s.sp].lab);
    case 'nu': return ({ e: 'Electron ', mu: 'Muon ', tau: 'Tau ' })[s.fl || 'e'] + (s.anti ? 'antineutrino' : 'neutrino');
    case 'mol': return MOLECULES[s.mol].name;
    case 'atom': {
      const el = ELEMENTS[s.Z];
      if (s.anti) {
        if (s.bare) return s.Z === 1 && s.A === 1 ? 'Antiproton' : `Anti-${el.name.toLowerCase()}-${s.A} nucleus`;
        return s.Z === 1 ? (s.A === 1 ? 'Antihydrogen' : `Antihydrogen-${s.A}`) : `Anti-${el.name.toLowerCase()}-${s.A}`;
      }
      if (s.bare) return s.Z === 1 && s.A === 1 ? 'Proton' : s.Z === 2 && s.A === 4 ? 'Alpha particle' : `${el.name}-${s.A} nucleus`;
      const q = s.charge || 0;
      return `${el.name}-${s.A}${q ? (q > 0 ? ' cation' : ' anion') : ''}`;
    }
  }
  return '';
}
function specColor(s) {
  switch (s.kind) {
    case 'e': return E_COL; case 'pos': return POS_COL; case 'n': return N_COL; case 'gamma': return '#c9a7ff';
    case 'exo': return `rgb(${XP[s.sp].col.join(',')})`; case 'nu': return 'rgb(120,255,170)';
    case 'pbar': return PBAR_COL;
    case 'nbar': return NBAR_COL;
    case 'mol': return ELEMENTS[SYM2Z[MOLECULES[s.mol].atoms[0][0]]].color;
    case 'atom': return s.anti ? (s.bare ? PBAR_COL : mixHex(ELEMENTS[s.Z].color, ANTI_TINT, 0.5)) : s.bare ? P_COL : ELEMENTS[s.Z].color;
  }
  return '#ccc';
}
const _molR = new Map();
function molRadius(k) { // centroid to outermost atom, Å
  let r = _molR.get(k);
  if (r === undefined) {
    const A = MOLECULES[k].atoms; let cx = 0, cy = 0;
    for (const a of A) { cx += a[1]; cy += a[2]; } cx /= A.length; cy /= A.length;
    r = 0; for (const a of A) r = Math.max(r, Math.hypot(a[1] - cx, a[2] - cy));
    _molR.set(k, r);
  }
  return r;
}
function specSize(s) { // rough radius (Å) for spacing placements
  if (s.kind === 'mol') return molRadius(s.mol) + 1.2;
  if (s.kind === 'atom' && !s.bare) return Math.max(0.8, 0.5 * (ELEMENTS[s.Z].uffR || 3));
  return 0.6;
}

/* ------------------------------------------------------------------ tools */
const ICONS = {
  place: '<path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".5"/>',
  grab: '<path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11m0-5.5V5a1.5 1.5 0 0 1 3 0v6m0-4.5a1.5 1.5 0 0 1 3 0V13c0 4-2.5 7-6.5 7S5 17.5 4.3 15.4L3.6 13a1.5 1.5 0 0 1 2.8-1l1.6 2.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  pull: '<circle cx="12" cy="12" r="2.4" fill="currentColor"/><path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M10.4 5.9 12 7.5l1.6-1.6M10.4 18.1 12 16.5l1.6 1.6M5.9 10.4 7.5 12l-1.6 1.6M18.1 10.4 16.5 12l1.6 1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  fire: '<path d="M4 19 14.5 8.5M10 6h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="5" cy="18" r="2.2" fill="currentColor"/>',
  heat: '<path d="M12 3c.5 3.2 4.5 5.2 4.5 10a4.5 4.5 0 0 1-9 0c0-2.2 1.2-3.6 2.2-4.6.2 1.6.9 2.6 2 3.1C11 9.2 11 6 12 3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  spark: '<path d="M13.5 2.8 5.5 13.2h6l-1.2 8 8.2-10.6h-6.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  magnet: '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M6 7.5h4M14 7.5h4" stroke="currentColor" stroke-width="1.7"/>',
  light: '<circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  erase: '<path d="m4.5 15.5 9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H7.2z M9 11l5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 20h8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  inspect: '<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m15 15 5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  objects: '<path d="M5 19 19 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M3 9h7l-2.5-2.5M10 9l-2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/>',
  measure: '<path d="M3.5 16.5 16.5 3.5l4 4-13 13z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m7 13 1.6 1.6M9.5 10.5l2.3 2.3M12 8l1.6 1.6M14.5 5.5l2.3 2.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  select: '<rect x="4" y="4" width="13" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="3 2.2"/><path d="m13.5 13.5 2.2 6.5 1.6-2.7 2.7-1.6z" fill="currentColor"/>',
};
const TOOLS = [
  { id: 'place', name: 'Place', key: 'P', help: 'Click to place the selected particle, drag to spray. Count \u2192 Fill: the box or a dragged area filled with it, on its lattice.' },
  { id: 'grab', name: 'Grab', key: 'G', help: 'Drag a particle on a spring (directly while paused).' },
  { id: 'select', name: 'Select', key: 'T', help: 'Drag a box to select (Shift adds), drag the selection to move it. Ctrl+C / Ctrl+V copy and paste, Delete removes, Ctrl+A selects all.' },
  { id: 'pull', name: 'Push/Pull', key: 'U', help: 'Hold to pull in or push away everything nearby. Shift + wheel: its radius.' },
  { id: 'fire', name: 'Fire', key: 'F', help: 'Drag to aim, release to fire.' },
  { id: 'heat', name: 'Heat', key: 'H', help: 'Hold to heat or cool a region. Shift + wheel: its radius.' },
  { id: 'spark', name: 'Spark', key: 'S', key3: 'Z', help: 'Click to dump energy into the atoms under the cursor. Shift + wheel: its radius.' },
  { id: 'magnet', name: 'Magnet', key: 'M', help: 'Click to place a magnet pole; drag one to move it. Shift + wheel: its radius.' },
  { id: 'objects', name: 'Objects', key: 'D', help: 'Drag to draw a mirror, lens, prism, screen, wall, foil or plates; drag one to move it, right-click to change it.' },
  { id: 'light', name: 'Light', key: 'L', help: 'Drag to aim a beam of light.' },
  { id: 'erase', name: 'Erase', key: 'E', key3: 'X', help: 'Drag to remove particles, magnets and beams. Shift + wheel: its radius.' },
  { id: 'measure', name: 'Measure', key: 'K', help: 'Click two particles for their distance, a third for the angle; right-click one to stop measuring it.' },
  { id: 'inspect', name: 'Inspect', key: 'I', help: 'Click a particle for its physics. Right-click anything for a quick menu.' },
];
const OPT = {
  place: { count: 1, Es: 600, rest: false, shape: 'plane' }, // (shape: 3-D, several at once across the plane or through a ball, 1.33.1)
  grab: { mol: true, s: 'strong' },
  select: { whole: true },
  pull: { mode: 'pull', R: 10, s: 100 },
  fire: { proj: 'sel', s: 300, source: false, rate: 3 },
  heat: { mode: 'heat', s: 348, R: 8 },
  spark: { s: 218, R: 8 },
  magnet: { s: 430, pol: 1, R: 9 },
  objects: { kind: 'mirror', f: 20, Vs: 200, Z: 79, layers: 10, pa: 0, ns: 2, sd: 10, sa2: 4 }, // (ns, sd, sa2: slits' number, spacing Å, width in half-ångströms, 1.27 feature 19) // (pa: the polarizer's axis from the plane, degrees, 1.27)
  light: { s: 132.33, rate: 80, follow: true, mount: false, pol: 'p' }, // (s: 589 nm, sodium's line, exactly; pol: with Photon polarization on, 'p' in the plane (3-D vertical), 's' across it (horizontal), 'u' unpolarized, 1.27)
  erase: { R: 3 },
};
const fireKE = () => Math.pow(10, OPT.fire.s / 100 - 2);
const heatT = () => OPT.heat.mode === 'cool' ? 15 : Math.pow(10, OPT.heat.s / 100);
const sparkE = () => Math.pow(10, OPT.spark.s / 100);
const pullU = () => Math.pow(10, OPT.pull.s / 100 - 2); // well depth, 0.01 eV … 10 keV
const PULL_PRESETS = [[30, 'Very gentle'], [100, 'Gentle'], [170, 'Medium'], [250, 'Strong'], [330, 'Very strong'], [500, 'Extreme']];
/* Tool radii: a logarithmic slider (0 … 200) from each tool's smallest radius up to 1,000 Å. */
const RAD_MIN = { pull: 3, heat: 3, spark: 2, magnet: 3, erase: 1 }, RAD_MAX = 1000;
const radS = (t, R) => Math.round(200 * Math.log(clamp(R, RAD_MIN[t], RAD_MAX) / RAD_MIN[t]) / Math.log(RAD_MAX / RAD_MIN[t]));
function radR(t, s) { const r = RAD_MIN[t] * Math.pow(RAD_MAX / RAD_MIN[t], s / 200); return r < 20 ? Math.round(r) : r < 100 ? 2 * Math.round(r / 2) : r < 400 ? 5 * Math.round(r / 5) : 10 * Math.round(r / 10); }
const radCtl = (t, R) => rangeCtl('oR', 'Radius', 0, 200, radS(t, R), fmtA(R));
function pullWord(U) { const r = U / (PHYS.KB * Math.max(W.T, 1)); return r < 3 ? 'barely holds' : r < 15 ? 'gentle' : r < 60 ? 'firm' : r < 400 ? 'strong' : 'violent'; }
const magB = () => OPT.magnet.pol * Math.pow(10, OPT.magnet.s / 100);
const lightE = () => Math.pow(10, OPT.light.s / 100 - 1);
/* The Light tool's and a laser's polarization (Realistic particles 7, 1.27): o (emitPhoton's options) with pol added when
   the switch is on and the light polarized. Flat: 'p' in the plane (k̂ × ẑ), 's' across it (ẑ). 3-D: 'p' vertical (the
   part of +y across the beam), 's' horizontal (k̂ × that). */
function lightPol(o, mode, ux, uy, uz = 0) {
  if (!RP.pol || !mode || mode === 'u') return o;
  let e;
  if (!W.d3) e = mode === 's' ? [0, 0, 1] : [uy, -ux, 0];
  else { const v = polAcross([0, 1, 0], ux, uy, uz) || polAcross([1, 0, 0], ux, uy, uz); e = mode === 's' ? [uy * v[2] - uz * v[1], uz * v[0] - ux * v[2], ux * v[1] - uy * v[0]] : v; }
  o.pol = e; return o;
}
const FIRE_PROJ = [
  { id: 'sel', label: 'Selected' }, { id: 'e', label: 'e⁻', spec: { kind: 'e' } }, { id: 'p', label: 'p⁺', spec: SPEC_P },
  { id: 'n', label: 'n', spec: { kind: 'n' } }, { id: 'a', label: 'α', spec: SPEC_ALPHA }, { id: 'pbar', label: 'p̄', spec: SPEC_PBAR }, { id: 'nbar', label: 'n̄', spec: SPEC_NBAR },
  { id: 'g', label: 'γ', spec: { kind: 'gamma' } }, { id: 'mu', label: 'μ⁻', spec: { kind: 'exo', sp: 'mu-' } },
];
/* The Fire tool's projectile row: the first button is the particle selected in the bar, unless that particle already has a
   button of its own (p⁺ selected: one p⁺ button, lit; bug B6, 1.30). */
function projSeg(list, cur) {
  const sl = specLabel(UI.spec || SPEC_P), dup = list.find(f => f.id !== 'sel' && f.label === sl);
  return seg('Projectile', list.filter(f => !(dup && f.id === 'sel')).map(f => [f.id, f.id === 'sel' ? esc(sl) : f.label]), cur === 'sel' && dup ? dup.id : cur);
}
function fireSpecNow() { const f = FIRE_PROJ.find(f => f.id === OPT.fire.proj); return f && f.spec ? f.spec : UI.spec; }
function wavelengthText(E) {
  const nm = PHYS.HC / E;
  let band = '';
  if (E >= 1.24e5) band = 'gamma ray'; else if (E >= 124) band = 'X-ray'; else if (nm < 380) band = 'ultraviolet';
  else if (nm <= 780) band = 'visible'; else band = 'infrared';
  const lam = nm >= 1e4 ? fmtNum(nm / 1000, 3) + ' µm' : nm >= 1 ? nm.toPrecision(3) + ' nm' : nm >= 1e-3 ? (nm * 1000).toPrecision(3) + ' pm' : (nm * 1e6).toPrecision(3) + ' fm';
  return { lam, band, E: fmtE(E) };
}

function buildTools() {
  const nav = $('tools');
  nav.innerHTML = TOOLS.map(t => `<button class="tool" data-tool="${t.id}" aria-pressed="false" title="${esc(t.name)} (${t.key}) — ${esc(t.help)}">
    <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[t.id]}</svg>${t.name}<kbd>${t.key}</kbd></button>`).join('');
  nav.addEventListener('click', (e) => { const b = e.target.closest('.tool'); if (b) setTool(b.dataset.tool); });
}
function setTool(id) {
  if (W.d3 && TOOLS_NO3D.has(id)) { const t = TOOLS.find(x => x.id === id); log('tool', `${t ? t.name : id}: ${not3d()}`); return; }
  UI.tool = id; UI.pasting = false; R.ghost = null; if (id !== 'objects') R.objSel = null;
  for (const b of document.querySelectorAll('.tool')) b.setAttribute('aria-pressed', b.dataset.tool === id ? 'true' : 'false');
  if (W.tool) W.tool.active = false;
  W.grab = null; R.overlay = null;
  buildToolOpts();
  store('tool', id);
}

/* ------------------------------------------------------------------ palette */
/* Every particle, by kind (the menus at the start of the palette): each opens a list of its members. */
const PCATS = [
  ['Leptons', [{ kind: 'e' }, { kind: 'pos' }, { kind: 'exo', sp: 'mu-' }, { kind: 'exo', sp: 'mu+' }, { kind: 'exo', sp: 'tau-' }, { kind: 'exo', sp: 'tau+' }]],
  ['Neutrinos', ['e', 'mu', 'tau'].flatMap(fl => [{ kind: 'nu', fl }, { kind: 'nu', fl, anti: true }])],
  ['Nucleons', [SPEC_P, { kind: 'n' }, SPEC_PBAR, SPEC_NBAR]],
  ['Light nuclei', [{ kind: 'atom', Z: 1, A: 2, bare: true }, { kind: 'atom', Z: 1, A: 3, bare: true }, { kind: 'atom', Z: 2, A: 3, bare: true }, SPEC_ALPHA, 'pt']],
  ['Mesons', ['pi+', 'pi-', 'pi0', 'K+', 'K-', 'K0S', 'K0L', 'eta'].map(sp => ({ kind: 'exo', sp }))],
  ['Baryons', ['Lam', 'Lamb', 'Sig+', 'Sig-', 'Xi0', 'Xi-', 'Omg-', 'Sigb-', 'Sigb+', 'Xib0', 'Xib+', 'Omgb+', 'Omccc'].map(sp => ({ kind: 'exo', sp }))],
  ['Resonances', ['rho0', 'rho+', 'rho-', 'omega', 'phi', 'Ks+', 'Ks-', 'Ks0', 'Ksb0', 'Dpp', 'Dp', 'D0', 'Dm'].map(sp => ({ kind: 'exo', sp }))],
  ['Multiquarks', ['X3872', 'Tcc', 'Tccb', 'Pc4312', 'Pc4440', 'Pc4457', 'Pcs4338', 'Pcs4459', 'dstar'].map(sp => ({ kind: 'exo', sp }))], // (1.28.3, item 52)
  ['Bosons', ['W+', 'W-', 'Z0', 'H0'].map(sp => ({ kind: 'exo', sp }))], // (1.27; the Higgs boson: feature 25)
  ['Light', [{ kind: 'gamma' }]],
  ['Antimatter', [{ kind: 'pos' }, SPEC_PBAR, SPEC_NBAR, SPEC_HBAR, { kind: 'atom', Z: 1, A: 2, bare: true, anti: true }, { kind: 'atom', Z: 2, A: 4, bare: true, anti: true }, 'pt']],
  ['Exotic', ['muP', 'muD', 'muT', 'Mu', 'pPs', 'oPs', 'A2pi', 'TMp', 'TMo', 'pHe', 'LL6He', 'ahy1_2'].concat([[1, 1], [1, 2], [2, 1], [2, 2], [3, 3], [4, 4], [5, 6], [6, 6], [8, 7], [14, 13], [20, 19], [39, 49], [82, 125]].map(([z, n]) => hypSpecies(z, n)).filter(Boolean)).map(sp => ({ kind: 'exo', sp }))],
  ['Hypothetical', ['wimp', 'neut', 'axion', 'nuS', 'HNL', 'slet', 'mono', 'Sx', 'Sxb', 'G2370', 'Rg', 'Ap', 'Zp', 'LQ', 'LQs', 'mCP', 'BH'].map(sp => ({ kind: 'exo', sp }))], // (1.39, item 103: not found; their numbers are the experiments' limits or a model's)
];
/* Type-to-find: every particle of the menus, matched on its symbol, its name, its id and the spelled-out Greek. */
const PF_GREEK = [['lambda', 'Λ'], ['sigma', 'Σ'], ['xi', 'Ξ'], ['omega', 'Ω'], ['delta', 'Δ'], ['pion', 'π'], ['pi', 'π'], ['rho', 'ρ'], ['phi', 'φ'], ['eta', 'η'], ['kaon', 'K'], ['muon', 'μ'], ['mu', 'μ'], ['tau', 'τ'], ['nu', 'ν'], ['neutrino', 'ν'], ['gamma', 'γ'], ['photon', 'γ'], ['alpha', 'α'], ['anti', '̄'], ['bar', '̄']];
/* The particle menus: all of them, or in 3-D those whose members work there (spec3dOK). */
function pcats() { return W.d3 ? PCATS.map(([n, l]) => [n, l.filter(sp => sp === 'pt' || spec3dOK(sp))]).filter(([, l]) => l.some(sp => sp !== 'pt')) : PCATS; }
function pfindItems() { const out = []; for (const [cat, list] of pcats()) for (const sp of list) if (sp !== 'pt' && !out.some(o => sameSpec(o.sp, sp))) out.push({ sp, cat, hay: `${specLabel(sp)} ${specName(sp)} ${sp.sp || ''} ${sp.kind} ${cat}`.toLowerCase() }); return out; }
function pfindMatch(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  let g = q; for (const [w, c] of PF_GREEK) g = g.replace(new RegExp('\\b' + w, 'g'), c.toLowerCase());
  const words = q.split(/\s+/), gw = g.split(/\s+/);
  return pfindItems().map(it => { const lab = specLabel(it.sp).toLowerCase(), id = (it.sp.sp || '').toLowerCase(); const score = (id === q || lab === q || lab === g ? 0 : id.startsWith(q) || lab.startsWith(g) ? 1 : 2) + (words.every(w => it.hay.includes(w)) || gw.every(w => it.hay.includes(w)) ? 0 : 9); return [score, it]; })
    .concat(pfindEls(q)).filter(([sc]) => sc < 9).sort((a, b) => a[0] - b[0]).slice(0, 12).map(([, it]) => it);
}
/* (1.34.3, the owner: "make the searchbar in the top left work for elements") Elements and isotopes in the particle
   search, as the collider's beam search reads them: a symbol or a name (or the start of names), an atomic number, an
   isotope as C-14, 14C, carbon 14 or uranium-235 (one that holds together). An element is its usual isotope, neutral,
   as the periodic table places it; [score, item] pairs, 0 for an exact match. */
function pfindEls(q) {
  const t = q.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).replace(/\s+/g, ' ').trim(), out = [];
  const item = (Z, A, sc) => { const iso = A && A !== COMMON_A[Z], sp = iso ? isoSpec(Z, A) : { kind: 'atom', Z, A: COMMON_A[Z] }; if (!out.some(([, o]) => sameSpec(o.sp, sp))) out.push([sc, { sp, cat: 'Elements', hay: `${ELEMENTS[Z].name} ${ELEMENTS[Z].sym}`.toLowerCase() }]); };
  let m;
  if ((m = /^(\d{1,3}) ?-? ?([a-z]+)$/.exec(t)) || (m = /^([a-z]+) ?-? ?(\d{1,3})$/.exec(t))) { // an isotope
    const num = /^\d/.test(m[1]) ? +m[1] : +m[2], w = /^\d/.test(m[1]) ? m[2] : m[1], Z = elementZ(w);
    if (Z && beamIsotopes(Z).includes(num)) item(Z, num, 0);
    else if (Z) item(Z, 0, 1);
    return out;
  }
  if (/^\d{1,3}$/.test(t)) { const Z = +t; if (Z >= 1 && Z <= Z_TABLE) item(Z, 0, 0); return out; }
  if (!/^[a-z]+$/.test(t)) return out;
  const Z0 = elementZ(t); if (Z0 && (ELEMENTS[Z0].sym.toLowerCase() === t || ELEMENTS[Z0].name.toLowerCase() === t || EL_ALIASES[t])) item(Z0, 0, 0);
  for (let Z = 1; Z <= Z_TABLE && out.length < 8; Z++) { const E = ELEMENTS[Z]; if ((t.length >= 2 && E.name.toLowerCase().startsWith(t)) || (t.length <= 2 && E.sym.toLowerCase().startsWith(t))) item(Z, 0, 1.5); }
  return out;
}
function pfindOpen(btn) {
  const m = $('pmenu');
  if (!m.hidden && m.dataset.ci === 'find') { pmenuClose(); return; }
  m.dataset.ci = 'find';
  m.innerHTML = `<div class="pm-h">Search particles and elements</div><input class="msearch pf-q" id="pfQ" placeholder="pi-, lambda, gold, C-14, 92 …" autocomplete="off" spellcheck="false" aria-label="Find a particle or an element"><div id="pfR"></div>`;
  const r = btn.getBoundingClientRect(), st = $('stage').getBoundingClientRect(), ui = SET.ui || 1;
  m.hidden = false; m.style.left = Math.max(4, Math.min((r.left - st.left) / ui, (st.width / ui) - 320)) + 'px'; m.style.top = ((r.bottom - st.top) / ui + 4) + 'px';
  let res = [];
  const isoChips = (it) => it.cat !== 'Elements' ? '' : `<span class="pf-isos">${pfindIsos(it.sp.Z).map(A => `<span class="pf-iso" role="button" tabindex="-1" data-z="${it.sp.Z}" data-a="${A}" title="Place ${esc(ELEMENTS[it.sp.Z].name.toLowerCase())}-${A}">${sup(A)}${esc(ELEMENTS[it.sp.Z].sym)}</span>`).join('')}</span>`; // (1.34.3: three common isotopes, shown on hover)
  const show = () => { res = pfindMatch($('pfQ').value); $('pfR').innerHTML = res.length ? res.map((it, k) => `<button class="pm-i${it.cat === 'Elements' ? ' el' : ''}" data-k="${k}"><span class="sw" style="background:${specColor(it.sp)}"></span><b>${esc(specLabel(it.sp))}</b><span>${esc(specName(it.sp))} · ${esc(it.cat)}</span>${isoChips(it)}</button>`).join('') : `<div class="pm-h" style="text-transform:none">${$('pfQ').value.trim() ? 'Nothing by that name' : 'Type a name or symbol'}</div>`; };
  const q = $('pfQ'); q.oninput = () => { show(); pmFit(m); }; show(); pmFit(m); q.focus();
  q.onkeydown = (e) => { if (e.key === 'Enter' && res.length) { e.preventDefault(); pmenuClose(); selectSpec(res[0].sp); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); pmenuClose(); } };
  m.onclick = (e) => {
    const c = e.target.closest('.pf-iso'); if (c) { const Z = +c.dataset.z, A = +c.dataset.a; pmenuClose(); selectSpec(A === COMMON_A[Z] ? { kind: 'atom', Z, A } : isoSpec(Z, A)); return; } // (an isotope chip: that isotope)
    const b = e.target.closest('.pm-i'); if (!b || !res[+b.dataset.k]) return; pmenuClose(); selectSpec(res[+b.dataset.k].sp);
  };
  m.oncontextmenu = (e) => { const b = e.target.closest('.pm-i'); if (!b || !res[+b.dataset.k]) return; chipCard(e, res[+b.dataset.k].sp); };
}
/* Three common isotopes of an element (1.34.3, the owner: "when you hover over one you searched for you can choose isotope
   from a list of 3 common ones"): its usual one, then its other stable ones nearest it, then the longest-lived (measured ones first). */
function pfindIsos(Z) {
  const all = beamIsotopes(Z), A0 = COMMON_A[Z], info = (A) => nuclideInfo(Z, A - Z);
  const rest = all.filter(A => A !== A0).sort((a, b) => { const ea = info(a).estimated ? 1 : 0, eb = info(b).estimated ? 1 : 0; if (ea !== eb) return ea - eb; const sa = info(a).stable ? 1 : 0, sb = info(b).stable ? 1 : 0; if (sa !== sb) return sb - sa; /* (measured ones before the table's estimates) */ if (sa) return Math.abs(a - A0) - Math.abs(b - A0) || a - b; return (info(b).t12 || 0) - (info(a).t12 || 0); });
  return (all.includes(A0) ? [A0] : []).concat(rest).slice(0, 3).sort((a, b) => a - b);
}
/* (1.39.1, the owner's screenshots: long labels such as "strangelet" or "Tcc(3875)⁺" ran over the names) The label column
   of a particle menu as wide as its widest label, so every name starts in one line after it. */
function pmFit(m) {
  m.style.removeProperty('--pmw');
  let w = 0; for (const b of m.querySelectorAll('.pm-i:not(.more) b')) w = Math.max(w, b.scrollWidth);
  if (w > 0) m.style.setProperty('--pmw', Math.ceil(w + 1) + 'px');
}
/* (1.39.1 item 107; the owner: "compacting these a bit more, maybe combining a few or putting these dropdowns under other
   more general dropdowns", then "keep bosons and light separate") Six menus on the bar instead of thirteen, the old
   menus in them: a short one shows its groups one under another, headed; a long one (Hadrons, Nuclei) lists its groups
   first, each opening its own list, with a way back. */
const PBAR = [['Leptons', ['Leptons', 'Neutrinos']], ['Hadrons', ['Nucleons', 'Mesons', 'Baryons', 'Resonances', 'Multiquarks']], ['Nuclei', ['Light nuclei', 'Exotic']], ['Bosons', ['Bosons']], ['Light', ['Light']], ['Antimatter & hypothetical', ['Antimatter', 'Hypothetical']]];
const CAT_TITLE = { Exotic: 'Exotic atoms and nuclei' };
function catTitle(n) { return CAT_TITLE[n] || n; }
function pbars() { const cs = pcats(); return PBAR.map(([n, subs]) => [n, subs.map(x => cs.findIndex(c => c[0] === x)).filter(i => i >= 0)]).filter(([, l]) => l.length); }
function pmenuOpenBar(bi, btn, anim) {
  const m = $('pmenu'), bar = pbars()[bi]; if (!bar) return;
  const [name, cis] = bar, cs = pcats(), key = 'b' + bi;
  if (!m.hidden && m.dataset.bar === key) { pmenuClose(); return; }
  const n = cis.reduce((a, ci) => a + cs[ci][1].length, 0);
  if (cis.length === 1 || n <= 16) { pmenuList(cis.length === 1 ? [[name, cs[cis[0]][1]]] : cis.map(ci => [catTitle(cs[ci][0]), cs[ci][1]]), btn, key); return; }
  m.dataset.ci = key; m.dataset.bar = key;
  m.innerHTML = `<div class="pm-h">${esc(name)}</div>` + cis.map(ci => `<button class="pm-i more" data-sub="${ci}">${esc(catTitle(cs[ci][0]))} <span>${cs[ci][1].filter(x => x !== 'pt').length} ›</span></button>`).join('');
  pmenuPlace(m, btn, anim);
  m.onclick = (e) => { const b = e.target.closest('[data-sub]'); if (!b) return; const ci = +b.dataset.sub; pmenuList([[catTitle(cs[ci][0]), cs[ci][1]]], btn, key, null, () => { m.dataset.bar = ''; pmenuOpenBar(bi, btn, 'back'); }, name); };
  m.oncontextmenu = null;
}
/* (1.39.2; the owner: "can you animate the new navigation") A menu drops in (fades and slides down from its button), a
   group's list slides in from the right, "‹ back" slides the groups in from the left; the button's ▾ turns over while its
   menu is open. Short (0.16 s) and off when the system asks for reduced motion. */
function pmenuAnim(m, kind) { m.classList.remove('pm-in', 'pm-fwd', 'pm-back'); void m.offsetWidth; m.classList.add('pm-' + kind); }
function pmenuPlace(m, btn, anim) {
  const r = btn.getBoundingClientRect(), st = $('stage').getBoundingClientRect(), ui = SET.ui || 1;
  m.hidden = false; pmFit(m); m.style.left = Math.max(4, Math.min((r.left - st.left) / ui, (st.width / ui) - m.offsetWidth - 4)) + 'px'; m.style.top = ((r.bottom - st.top) / ui + 4) + 'px';
  for (const b of document.querySelectorAll('#palette .cat')) b.setAttribute('aria-expanded', String(b === btn));
  pmenuAnim(m, anim || 'in');
}
function pmenuOpen(ci, btn) { // (one of the old menus by itself: the bar's lists, and the tests)
  const m = $('pmenu'), [name, list] = pcats()[ci];
  if (!m.hidden && m.dataset.ci === String(ci)) { pmenuClose(); return; }
  pmenuList([[catTitle(name), list]], btn, String(ci));
}
/* A menu of particles in headed groups (secs: [[title, list]]); back: a "‹ name" row first, back to the menu of groups. */
function pmenuList(secs, btn, key, single, back, backName) {
  const m = $('pmenu'), list = [];
  m.dataset.ci = key; m.dataset.bar = key.startsWith('b') ? key : '';
  let html = back ? `<button class="pm-i more pm-back" data-back="1">‹ ${esc(backName || 'Back')}</button>` : '';
  for (const [title, l] of secs) {
    html += `<div class="pm-h">${esc(single || title)}</div>` + l.map((sp) => { const k = list.length; list.push(sp); return sp === 'pt'
    ? `<button class="pm-i more" data-k="pt">Any nucleus, any isotope… <span>Elements</span></button>`
    : `<button class="pm-i" data-k="${k}" aria-pressed="${sameSpec(sp, UI.spec)}"><span class="sw" style="background:${specColor(sp)}"></span><b>${esc(specLabel(sp))}</b><span>${esc(specName(sp))}</span></button>`; }).join('');
    single = null;
  }
  m.innerHTML = html;
  pmenuPlace(m, btn, back ? 'fwd' : 'in'); m.scrollTop = 0;
  m.onclick = (e) => { const b = e.target.closest('.pm-i'); if (!b) return; if (b.dataset.back) { back(); return; } pmenuClose(); if (b.dataset.k === 'pt') { openPT(); return; } selectSpec(list[+b.dataset.k]); };
  m.oncontextmenu = (e) => { const b = e.target.closest('.pm-i'); if (!b || b.dataset.k === 'pt') return; chipCard(e, list[+b.dataset.k]); };
}
function pmenuClose() { const m = $('pmenu'); if (m) m.hidden = true; for (const b of document.querySelectorAll('#palette .cat')) b.setAttribute('aria-expanded', 'false'); }
function buildPalette() {
  const pal = $('palette');
  const items = W.d3 ? QUICK.filter((q, i, a) => q === 'sep' ? i > 0 && a[i - 1] !== 'sep' && spec3dOK(a[i - 1].spec) : spec3dOK(q.spec)) : QUICK.slice(); // (3-D: what works there)
  if (UI.customSpec && !QUICK.some(q => q !== 'sep' && sameSpec(q.spec, UI.customSpec)) && (!W.d3 || spec3dOK(UI.customSpec))) items.push('sep', { spec: UI.customSpec });
  let html = `<button class="chip cat find" data-find="1" aria-haspopup="menu" title="Search for a particle by typing: pi-, lambda, muonium, deuteron … (/)">Search…</button>` + pbars().map(([name, cis], bi) => `<button class="chip cat" data-bi="${bi}" aria-haspopup="menu" aria-expanded="false" title="${esc(cis.map(ci => catTitle(pcats()[ci][0])).join(', '))}">${esc(name)} <span class="chev" aria-hidden="true">▾</span></button>`).join('') + '<span class="sep" aria-hidden="true"></span>';
  items.forEach((q, i) => {
    if (q === 'sep') { html += '<span class="sep" aria-hidden="true"></span>'; return; }
    const s = q.spec, col = q.color || specColor(s), lab = q.label || specLabel(s);
    html += `<button class="chip" data-i="${i}" aria-pressed="${sameSpec(s, UI.spec)}" title="${esc(q.title || specName(s))}"><span class="sw" style="background:${col}"></span>${esc(lab)}</button>`;
  });
  pal.innerHTML = html;
  placeHint();
  pal.onclick = (e) => {
    const fb = e.target.closest('[data-find]'); if (fb) { pfindOpen(fb); return; }
    const c = e.target.closest('.cat'); if (c) { pmenuOpenBar(+c.dataset.bi, c); return; } // (1.39.1 item 107: six menus, the old ones in them)
    const b = e.target.closest('.chip'); if (!b) return;
    const q = items[+b.dataset.i]; if (q && q !== 'sep') selectSpec(q.spec);
  };
  pal.oncontextmenu = (e) => { const b = e.target.closest('.chip[data-i]'); if (!b) return; const q = items[+b.dataset.i]; if (q && q !== 'sep') chipCard(e, q.spec); }; // (what it is: 1.01)
  const sel = pal.querySelector('.chip[aria-pressed="true"]'); // keep the chosen particle in view
  const M = 56; // (clear of the scroll arrows and their 48 px fade, bug B10, 1.30)
  if (sel && (sel.offsetLeft < pal.scrollLeft + (pal.scrollLeft > 2 ? M : 0) || sel.offsetLeft + sel.offsetWidth > pal.scrollLeft + pal.clientWidth - M)) pal.scrollLeft = Math.max(0, sel.offsetLeft - M);
}
/* keep the hint card clear of the palette, whose chips wrap onto more rows on narrow stages */
function placeHint() {
  const h = $('hint'), pal = $('paletteBar');
  if (window.matchMedia('(max-width: 820px)').matches) { h.style.top = ''; return; }
  h.style.top = (pal.offsetTop + pal.offsetHeight + 8) + 'px';
}
function selectSpec(s) {
  if (W.d3 && !spec3dOK(s)) { log('tool', `${specLabel(s)}: ${not3d()}`); return; }
  if (!W.d3 && s && s.kind === 'mol' && MOLECULES[s.mol] && !molFits(MOLECULES[s.mol], false)) { log('tool', `${MOLECULES[s.mol].name}: made for the 3-D lab (main menu → 3-D)`); return; } // (the 3-D library's own, 1.23.2)
  UI.spec = s;
  if (!QUICK.some(q => q !== 'sep' && sameSpec(q.spec, s))) UI.customSpec = s;
  buildPalette();
  if (UI.tool !== 'place' && UI.tool !== 'fire') setTool('place'); else buildToolOpts();
}

/* ------------------------------------------------------------------ side-scrolling strips */
/* host is a .hs wrapper whose first child scrolls sideways. Arrows show only toward hidden content;
   the mouse wheel and a mouse or pen drag scroll it too (a drag never triggers the button under it). */
function makeHScroll(host, opts = {}) {
  const strip = host.firstElementChild;
  const arrow = (side, label, glyph, dir) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'hs-arrow ' + side + (opts.lite ? ' lite' : ''); b.textContent = glyph;
    b.setAttribute('aria-label', label); b.title = label; b.hidden = true;
    b.onclick = () => strip.scrollBy({ left: dir * Math.max(90, strip.clientWidth * 0.7), behavior: 'smooth' });
    host.appendChild(b); return b;
  };
  const L = arrow('l', 'Scroll left', '‹', -1), Rr = arrow('r', 'Scroll right', '›', 1);
  const update = () => {
    const max = strip.scrollWidth - strip.clientWidth, l = strip.scrollLeft > 2, r = strip.scrollLeft < max - 2;
    L.hidden = !l; Rr.hidden = !r;
    host.classList.toggle('fade-l', l); host.classList.toggle('fade-r', r);
  };
  strip.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(strip);
  new MutationObserver(() => requestAnimationFrame(update)).observe(strip, { childList: true, subtree: true });
  if (opts.wheel !== false) strip.addEventListener('wheel', (e) => {
    if (strip.scrollWidth <= strip.clientWidth + 1) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d) return;
    strip.scrollLeft += d * (e.deltaMode === 1 ? 18 : 1);
    e.preventDefault();
  }, { passive: false });
  let drag = null;
  strip.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0 || e.target.closest('input, select, textarea')) return;
    drag = { x: e.clientX, s: strip.scrollLeft, id: e.pointerId, moved: false };
  });
  strip.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6 && strip.scrollWidth > strip.clientWidth + 1) {
      drag.moved = true; host.classList.add('dragging');
      try { strip.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    }
    if (drag.moved) strip.scrollLeft = drag.s - dx;
  });
  const end = () => {
    if (!drag) return;
    if (drag.moved) {
      const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      strip.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => strip.removeEventListener('click', swallow, { capture: true }), 0);
    }
    drag = null; host.classList.remove('dragging');
  };
  strip.addEventListener('pointerup', end);
  strip.addEventListener('pointercancel', end);
  update();
  return update;
}

/* ------------------------------------------------------------------ isotope picker */
/* [class, short label, long label] for a nuclide's lifetime: st stable · lg ≥ 1 year · md ≥ 1 minute · sh shorter */
function isoLife(Z, A) {
  const nuc = nuclideInfo(Z, A - Z);
  if (nuc.stable) return ['st', 'stable', 'stable'];
  if (nuc.unbound) return ['sh', 'unbound', 'unbound: it falls apart at once'];
  const t = nuc.t12, txt = 't½ ' + fmtTime(t);
  return [t >= PHYS.YEAR ? 'lg' : t >= 60 ? 'md' : 'sh', txt, txt + (nuc.estimated ? ' (estimated)' : '')];
}
function isoOptions(Z, A) {
  const list = isotopeList(Z).slice();
  if (!list.includes(A)) { list.push(A); list.sort((a, b) => a - b); }
  return list;
}
/* ---- My isotopes: atoms, ions and bare nuclei saved from the isotope builder, the periodic table or the inspector.
   They stay in the Place tool's bar under the chamber, and are kept in this browser (as My molecules are). */
const MYISO = [], MYISO_MAX = 40;
function isoSpec(Z, A, charge, bare, anti) { const s = { kind: 'atom', Z, A, charge: bare ? 0 : charge || 0, bare: !!bare }; if (anti) s.anti = true; return s; }
function isoSaved(s) { return !!s && s.kind === 'atom' && MYISO.some(m => sameSpec(m, s)); }
function myIsoStore() { store('myisos', JSON.stringify(MYISO.map(s => [s.Z, s.A, s.charge || 0, s.bare ? 1 : 0, s.anti ? 1 : 0]))); }
/* Save it, or forget it if it is saved already; returns whether it is saved now. */
function myIsoToggle(s) {
  if (!s || s.kind !== 'atom') return false;
  const i = MYISO.findIndex(m => sameSpec(m, s));
  if (i >= 0) MYISO.splice(i, 1);
  else { MYISO.push(isoSpec(s.Z, s.A, s.charge, s.bare, s.anti)); if (MYISO.length > MYISO_MAX) MYISO.shift(); }
  myIsoStore(); buildToolOpts();
  log('tool', i >= 0 ? `${specName(s)} taken off your saved isotopes` : `Saved ${specName(s)}: it stays in the Place tool's bar, in this browser`);
  return i < 0;
}
function myIsoLoad() {
  let list;
  try { list = JSON.parse(store('myisos') || 'null'); } catch (e) { list = null; }
  if (!Array.isArray(list)) return;
  for (const r of list) {
    if (!Array.isArray(r) || MYISO.length >= MYISO_MAX) break;
    const [Z, A, q, bare, anti] = r;
    if (!Number.isInteger(Z) || Z < 1 || Z > 118 || !ELEMENTS[Z] || !Number.isInteger(A) || A < Z || A - Z > Math.max(4, 2 * Z + 10)) continue;
    const ex = maxExtraElectrons(Z);
    if (!Number.isInteger(q) || q < (anti ? -Z : -ex) || q > (anti ? ex : Z)) continue;
    const s = isoSpec(Z, A, q, bare === 1, anti === 1);
    if (!isoSaved(s)) MYISO.push(s);
  }
}
/* The Save button's face for a spec (the builder, the periodic table and the inspector share it). */
function saveBtnFace(s) { const on = isoSaved(s); return { on, text: on ? '★ Saved' : '☆ Save', title: on ? 'Saved in the Place tool’s bar: press to take it off' : 'Keep it in the Place tool’s bar under the chamber (saved in this browser)' }; }
/* The saved ones as buttons for the Place (and Fire) tool's bar. */
function savedIsoHTML() { // (only those of the element being placed)
  const sp = UI.spec, mine = sp && sp.kind === 'atom' ? MYISO.map((m, i) => [m, i]).filter(([m]) => m.Z === sp.Z && !!m.anti === !!sp.anti) : [];
  if (!mine.length) return '';
  return `<span class="lbl">Saved</span><span class="segc">` + mine.map(([m, i]) => {
    const [cls, , long] = isoLife(m.Z, m.A);
    return `<button class="opt iso" data-my="${i}" aria-pressed="${sameSpec(m, UI.spec)}" title="${esc(`${specName(m)}, ${long}. Take it off in Elements…`)}"><i class="life ${cls}" aria-hidden="true"></i>${esc(specLabel(m))}</button>`;
  }).join('') + '</span>';
}
/* Decay time covered by one second of watching (one clock: the motion's pace times the decay speed-up). */
function decayPerSecond() { return W.warp * W.simPerFrame * PHYS.TU_S * 60; }
/* What the chosen isotope will do once placed, at the current decay speed. */
function isoNote(Z, A) {
  const [cls, , long] = isoLife(Z, A);
  if (cls === 'st') return 'stable';
  const nuc = nuclideInfo(Z, A - Z);
  if (nuc.unbound) return long;
  if (!W.decayOn) return long + ' (decay paused)';
  const watch = nuc.t12 / decayPerSecond(), real = warpWords() === 'real';
  if (watch < 0.2) return long + ': decays almost at once';
  if (watch < 30) return long + ': decays within seconds here';
  if (watch < 3600) return long + `: ${fmtTime(watch)} per half-life here`;
  return long + (real ? ': too slow to see (speed decay up in Lab)' : '');
}
function isoPickerHTML(sp) {
  if (!sp || sp.kind !== 'atom') return '';
  const el = ELEMENTS[sp.Z];
  const btns = isoOptions(sp.Z, sp.A).map(A => {
    const [cls, short] = isoLife(sp.Z, A);
    return `<button class="opt iso" data-iso="${A}" aria-pressed="${A === sp.A}" title="${esc(nucName(sp.Z, A - sp.Z) + ': ' + short)}"><i class="life ${cls}" aria-hidden="true"></i>${sup(A)}${symHTML(el.sym, sp.anti)}</button>`;
  }).join('');
  return `<span class="lbl">Isotope</span><span class="segc">${btns}</span><span class="help">${esc(isoNote(sp.Z, sp.A))}</span>`;
}

/* ------------------------------------------------------------------ tool options bar */
function seg(name, opts, cur) {
  return `<span class="lbl">${name}</span><span class="segc">` + opts.map(([v, l]) => `<button class="opt" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('') + '</span>'; // (segc: one segmented control, 1.39.2)
}
function rangeCtl(id, label, min, max, val, text, step = 1) {
  return `<label><span class="lbl">${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="num" id="${id}V">${text}</span></label>`;
}
/* (1.39.2; the owner: "can you make these toolbars look more stylish as well?") A slider's track filled up to its value
   (the CSS reads --fill). */
function rangeFill(r) { const lo = +r.min || 0, hi = +r.max || 100, f = hi > lo ? (r.value - lo) / (hi - lo) : 0; r.style.setProperty('--fill', (100 * Math.max(0, Math.min(1, f))).toFixed(1) + '%'); }
function buildToolOpts() {
  if (UI.started) optSave();
  const el = $('toolopts'), t = UI.tool, o = OPT[t];
  const sp = UI.spec || SPEC_P;
  let h = '';
  switch (t) {
    case 'place':
      if (FLY_KINDS.has(sp.kind)) { // (not an atom: an energy for light and neutrinos, a lifetime for the rest)
        const d = sp.kind === 'exo' ? XP[sp.sp] : null;
        h = `<span class="lbl">Placing</span><span><span class="swatch" style="background:${specColor(sp)}"></span> <b>${esc(specLabel(sp))}</b> <span class="help">${esc(specName(sp))}</span></span>` +
          (d ? `<span data-g="count">${seg('Count', [[1, '1'], [5, '5'], [20, '20']], o.count)}</span><span class="help">${d.ps && !RP.ps ? esc(PS_NEED) : d.res ? `made at rest; decays at once (${fmtTime(d.tau)}) into ${d.ew ? ewDecList(sp.sp).sort((x, y) => y[0] - x[0]).slice(0, 3).map(e => e[1]).join(', or ') : d.dec.map(([, ps]) => ps.map(t => labelOf(item(t))).join(' ')).slice(0, 3).join(', or ')}` : `made at rest; decays in place (mean life ${fmtTime(d.tau)}${d.tau > 1e-12 ? '; speed decay up in Lab' : ''})`}</span>`
            : rangeCtl('oPE', 'Energy', 0, 900, o.Es, fmtE(placeE())) + `<span class="help">${sp.kind === 'gamma' ? 'leaves in a random direction at c' : 'leaves at c and passes through everything'}</span>`);
        break;
      }
      h = `<span class="lbl">Placing</span><span><span class="swatch" style="background:${specColor(sp)}"></span> <b>${esc(specLabel(sp))}</b> <span class="help">${esc(specName(sp))}</span></span>
        ${savedIsoHTML()}${isoPickerHTML(sp)}${isObject(sp) ? `<span class="help">${MOLECULES[sp.mol].atoms.length} atoms, one per click. Keep the bath near room temperature or it falls apart.</span>`
          : `<span data-g="count">${seg('Count', [[1, '1'], [5, '5'], [20, '20']].concat(MAX_PARTS >= 8000 ? [[100, '100']] : [], fillOK(sp) ? [['fill', 'Fill']] : []), fillOK(sp) || o.count !== 'fill' ? o.count : 1)}</span>${o.count === 'fill' && fillOK(sp) ? `<span class="help">${esc(fillHelp(sp))}</span>` : ''}<span data-g="rest">${seg('Moving', [['false', 'At the bath temperature'], ['true', 'At rest']], String(!!o.rest))}</span>`}`;
      if (W.d3 && !isObject(sp)) h += `<span data-g="shape">${seg('Spread', [['plane', 'Plane'], ['sphere', 'Sphere']], o.shape || 'plane')}</span><span class="help">${(o.shape || 'plane') === 'sphere' ? 'Several at once go out through a ball round the point.' : 'Several at once spread across the plane.'}</span>`; // (1.33.1)
      if (W.d3) h += rangeCtl('oPD', 'Depth', -100, 100, Math.round(100 * P3.off / plane3Lim()), plane3Text()) + '<span class="help">The plane things go on (Shift + wheel); over an atom, they go against its near side.</span>'; // (3-D: the placing plane, 1.24)
      break;
    case 'grab':
      h = `<span data-g="mol">${seg('Grab', [['true', 'Whole molecule or crystal'], ['false', 'Single atom']], String(o.mol))}</span><span data-g="s">${seg('Strength', [['gentle', 'Gentle'], ['strong', 'Strong'], ['max', 'Very strong']], o.s)}</span><span class="help">${o.s === 'gentle' ? 'At most 3 km/s: it trails the mouse at high speeds.' : o.s === 'strong' ? 'Keeps up with the mouse (30 km/s, 8 eV/Å).' : 'Keeps up when dragged fast (100 km/s, 30 eV/Å).'}</span>`;
      break;
    case 'pull':
      h = `<span data-g="mode">${seg('Force', [['pull', 'Attract'], ['push', 'Repel']], o.mode)}</span>` +
        `<span data-g="s">${seg('Strength', PULL_PRESETS, PULL_PRESETS.some(p => p[0] === o.s) ? o.s : '')}</span>` +
        rangeCtl('oS', 'Depth', 0, 600, o.s, fmtE(pullU())) + `<span class="help" id="oSword">${pullWord(pullU())} at ${fmtT(W.T)}</span>` +
        radCtl(t, o.R) + '<span class="help">A wider well pulls more gently at the same depth.</span>';
      break;
    case 'fire': {
      const fs = fireSpecNow() || SPEC_P;
      if (W.d3) { // (3-D: the projectiles that work there, single shots, at any energy)
        h = `<span data-g="proj">${projSeg(FIRE_PROJ.filter(f => spec3dOK(f.spec || UI.spec || SPEC_P)), o.proj)}</span>` +
          rangeCtl('oKE', 'Energy', 0, 1700, o.s, fmtE(fireKE3())) + `<span class="help" id="oFireNote">Click to fire from the camera toward the pointer (straight at an atom under it); drag to aim in the plane facing you. In 3-D: single shots, at any energy; beam sources: ${not3d()}.</span>`;
        break;
      }
      h = `<span data-g="proj">${projSeg(FIRE_PROJ, o.proj)}</span>` +
        (o.proj === 'sel' ? savedIsoHTML() + isoPickerHTML(UI.spec) : '') +
        rangeCtl('oKE', 'Energy', 0, 1700, o.s, fmtE(fireKE())) +
        `<span data-g="source">${seg('Mode', [['false', 'Single shot'], ['true', 'Beam source']], String(o.source))}</span>` +
        (o.source ? `<span data-g="rate">${seg('Rate', [[1, '1'], [3, '3'], [10, '10']], o.rate)}</span><span class="help">per 100 fs</span>` : '') +
        `<span class="help" id="oFireNote">${esc(fireNote(fs, fireKE()))}</span>`;
      break;
    }
    case 'heat':
      h = `<span data-g="mode">${seg('Mode', [['heat', 'Heat'], ['cool', 'Cool to 15 K']], o.mode)}</span>` +
        (o.mode === 'heat' ? rangeCtl('oT', 'To', 200, 900, o.s, fmtT(heatT())) : '') + radCtl(t, o.R);
      break;
    case 'spark':
      h = rangeCtl('oE', 'Energy', 0, 900, o.s, fmtE(sparkE())) + radCtl(t, o.R) +
        (W.d3 ? '<span class="help">Shared by the atoms within the radius of the atom under the pointer (or of the middle of the box), in pairs. keV: they fly apart; MeV: nuclear reactions.</span>' : '<span class="help">Shared by the atoms in the radius. keV: they fly apart; MeV: nuclear reactions.</span>');
      break;
    case 'magnet':
      h = `<span data-g="pol">${seg('Pole', W.d3 ? [[1, `N +${W.Bax3 || 'z'}`], [-1, `S −${W.Bax3 || 'z'}`]] : [[1, 'N ⊙'], [-1, 'S ⊗']], o.pol)}</span>` + rangeCtl('oB', 'Field', 100, 900, o.s, fmtTesla(Math.abs(magB()))) +
        radCtl(t, o.R) + `<button class="opt" id="oMagClear">Remove all</button>`;
      break;
    case 'light': {
      const w = wavelengthText(lightE());
      h = rangeCtl('oL', 'Photon', 0, 730, o.s, w.lam) + `<span><span class="swatch" id="oLsw" style="background:${lightSwatch(lightE())}"></span> <span class="help" id="oLtxt">${w.band}, ${w.E}</span></span>` +
        `<span data-g="lpre">${seg('Presets', [[9.34, 'IR 10 µm'], [132.33, 'Na 589 nm'], [200.86, 'Lyman-α'], [500, 'X-ray 10 keV'], [700, 'γ 1 MeV']], o.s)}</span>` +
        rangeCtl('oRate', 'Intensity', 5, 400, o.rate, o.rate + '/s') +
        `<span data-g="mount">${seg('Mode', [['false', 'While held'], ['true', 'Leave on (laser)']], String(!!o.mount))}</span>` +
        (RP.pol ? `<span data-g="pol">${seg('Polarization', W.d3 ? [['p', 'Vertical'], ['s', 'Horizontal'], ['u', 'Unpolarized']] : [['p', 'In the plane'], ['s', 'Across ⊙'], ['u', 'Unpolarized']], o.pol)}</span>` : '') + // (Photon polarization, 1.27)
        (W.lasers.length ? `<button class="opt" id="oLaserClear">Turn off ${W.lasers.length > 1 ? `all ${W.lasers.length} lasers` : 'the laser'}</button>` : '') +
        `<span class="help">${W.d3 ? 'In 3-D: a click (held) shines from the camera toward the pointer, straight at an atom under it; a drag aims in the plane facing you. ' : ''}${o.mount ? 'Stays on after release (Erase removes it). ' : ''}Time slows while light is in flight, so you can see it move.</span>`;
      break;
    }
    case 'objects': {
      if (o.kind === OBJ_POL && !RP.pol) o.kind = 'mirror'; // (the polarizer is offered with Photon polarization on, 1.27)
      if (o.kind === OBJ_SLIT && !RP.pwave) o.kind = 'mirror'; // (the slits with Photons as waves on, 1.27 feature 19)
      const k = o.kind;
      h = `<span data-g="kind">${seg('Object', OBJ_KINDS.concat(RP.pol ? [OBJ_POL] : []).concat(RP.pwave ? [OBJ_SLIT] : []).concat([OBJ_DET]).map(q => [q, OBJ_NAME[q].replace('Detector screen', 'Screen').replace('Charged plates', 'Plates').replace('Particle detector', 'Detector')]), k)}</span>` + // (the polarizer with Photon polarization on, 1.27)
        (k === OBJ_POL ? rangeCtl('oOpa', 'Axis', 0, 90, o.pa, objPaText(o.pa)) : '') +
        (k === OBJ_SLIT ? `<span data-g="ns">${seg('Slits', [[1, '1'], [2, '2'], [5, '5 (grating)']], o.ns)}</span>` + rangeCtl('oOsa', 'Width', 1, 40, o.sa2, `${o.sa2 / 2} Å`) + (o.ns > 1 ? rangeCtl('oOsd', 'Apart', 1, 60, o.sd, `${o.sd} Å`) : '') : '') + // (1.27 feature 19)
        (k === 'lens' ? rangeCtl('oOf', 'Focal length', -100, 100, o.f, objFText(o.f)) : '') +
        (k === 'plates' ? rangeCtl('oOV', 'Voltage', 0, 500, o.Vs, objVText(objV())) : '') +
        (k === 'foil' ? `<span data-g="Z">${seg('Metal', [[79, 'Gold'], [47, 'Silver'], [29, 'Copper'], [13, 'Aluminium'], [6, 'Carbon']], o.Z)}</span>` + rangeCtl('oOL', 'Layers', 1, 100, o.layers, `${o.layers}`) : '') +
        (W.objs.length ? `<button class="opt" id="oObjClear">Remove all (${W.objs.length})</button>` : '') +
        `<span class="help">${esc(OBJ_HELP[k])}</span>`;
      break;
    }
    case 'erase':
      h = radCtl(t, o.R);
      break;
    case 'inspect':
      h = '<span class="help">Click any particle. Hover for a summary.</span>';
      break;
    case 'measure': {
      const m = R.measure || [];
      h = `<span class="num" id="oMeasT">${m.length >= 2 ? measureText() : m.length ? 'now click a second particle' : 'click a particle'}</span><button class="btn small" id="oMeasClr"${m.length ? '' : ' disabled'}>Clear</button><span class="help">Two: distance. Three: the angle at the middle one. Click empty space to restart.</span>`;
      break;
    }
    case 'select': {
      const n = selCount(), clip = UI.clip ? UI.clip.parts.length + (UI.clip.exo ? UI.clip.exo.length : 0) : 0;
      h = `<span data-g="whole">${seg('Box picks', [['true', 'Whole molecules'], ['false', 'Atoms only']], String(o.whole))}</span>` +
        `<span class="num" id="oSelN">${UI.pasting ? 'click where the copy goes (Shift-click: several; Esc cancels)' : n ? n.toLocaleString('en-US') + ' selected' : 'nothing selected'}</span>` +
        `<button class="opt" id="oSelCopy" ${n ? '' : 'disabled'} title="Ctrl+C">Copy</button><button class="opt" id="oSelPaste" ${clip ? '' : 'disabled'} ${UI.pasting ? 'aria-pressed="true"' : ''} title="Ctrl+V: pick the copy up, then click where it goes">${UI.pasting ? 'Placing' : 'Paste'}${clip ? ' ' + clip.toLocaleString('en-US') : ''}</button>` +
        `<button class="opt" id="oSelDel" ${n ? '' : 'disabled'} title="Delete">Delete</button><button class="opt" id="oSelAll" title="Ctrl+A">Select all</button><button class="opt" id="oSelNone" ${n ? '' : 'disabled'} title="Escape">Clear</button>`;
      break;
    }
  }
  el.innerHTML = h; for (const r of el.querySelectorAll("input[type=range]")) rangeFill(r);
  toolTyped(t, o);
  el.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'oMagClear') { W.magnets.length = 0; log('tool', 'Magnets removed'); return; }
    if (b.id === 'oSelCopy') { copySelection(); return; }
    if (b.id === 'oSelPaste') { if (UI.pasting) cancelPaste(); else armPaste(); return; }
    if (b.id === 'oSelDel') { deleteSelection(); return; }
    if (b.id === 'oSelAll') { selectAll(); return; }
    if (b.id === 'oLaserClear') { W.lasers.length = 0; buildToolOpts(); return; }
    if (b.id === 'oObjClear') { undoMark('Remove objects'); W.objs.length = 0; W.dirty++; log('tool', 'Objects removed'); buildToolOpts(); return; }
    if (b.id === 'oSelNone') { clearSelection(); return; }
    if (b.id === 'oMeasClr') { if (R.measure) R.measure.length = 0; buildToolOpts(); return; }
    if (b.dataset.iso) { selectSpec(Object.assign({}, UI.spec, { A: +b.dataset.iso })); return; }
    if (b.dataset.my !== undefined) { const m = MYISO[+b.dataset.my]; if (m) selectSpec(isoSpec(m.Z, m.A, m.charge, m.bare, m.anti)); return; }
    const g = b.closest('[data-g]'); if (!g) return;
    const key = g.dataset.g, v = b.dataset.v;
    if (key === 'lpre') { OPT.light.s = +v; buildToolOpts(); return; }
    o[key] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
    buildToolOpts();
  };
  el.oninput = (e) => {
    const inp = e.target; if (inp.type !== 'range') return;
    const v = +inp.value, out = $(inp.id + 'V');
    switch (inp.id) {
      case 'oR': o.R = radR(t, v); out.textContent = fmtA(o.R); break;
      case 'oS': { o.s = v; out.textContent = fmtE(pullU()); $('oSword').textContent = `${pullWord(pullU())} at ${fmtT(W.T)}`;
        for (const b of el.querySelectorAll('[data-g="s"] .opt')) b.setAttribute('aria-pressed', String(+b.dataset.v === v)); break; }
      case 'oPE': o.Es = v; out.textContent = fmtE(placeE()); break;
      case 'oPD': plane3Set(v / 100 * plane3Lim()); out.textContent = plane3Text(); break; // (3-D: the placing plane, 1.24)
      case 'oOf': o.f = v; out.textContent = objFText(v); break;
      case 'oOpa': o.pa = v; out.textContent = objPaText(v); break; // (the polarizer's axis, 1.27)
      case 'oOsa': o.sa2 = v; out.textContent = `${v / 2} Å`; break; case 'oOsd': o.sd = v; out.textContent = `${v} Å`; break; // (the slits, 1.27 feature 19)
      case 'oOV': o.Vs = v; out.textContent = objVText(objV()); break;
      case 'oOL': o.layers = v; out.textContent = String(v); break;
      case 'oKE': o.s = v; out.textContent = fmtE(W.d3 ? fireKE3() : fireKE()); { const n = $('oFireNote'); if (n && !W.d3) n.textContent = fireNote(fireSpecNow() || SPEC_P, fireKE()); } break;
      case 'oT': o.s = v; out.textContent = fmtT(heatT()); break;
      case 'oE': o.s = v; out.textContent = fmtE(sparkE()); break;
      case 'oB': o.s = v; out.textContent = fmtTesla(Math.abs(magB())); break;
      case 'oL': { o.s = v; const w = wavelengthText(lightE()); out.textContent = w.lam; $('oLtxt').textContent = `${w.band}, ${w.E}`; $('oLsw').style.background = lightSwatch(lightE()); break; }
      case 'oRate': o.rate = v; out.textContent = v + '/s'; break;
    }
  };
}
function lightSwatch(E) { const c = photonColor(E); return `rgb(${c[0]},${c[1]},${c[2]})`; }
function fireNote(spec, KE) {
  if (spec.kind === 'gamma') return KE > 1.022e6 ? 'Can create e⁻e⁺ pairs.' : KE >= 1e5 ? 'Compton-scatters off electrons.' : 'Photon: ionizes what it can.';
  if (spec.kind === 'n') return KE < 1 ? 'Slow neutron: best for capture and ²³⁵U fission.' : KE > 1e6 ? 'Fast neutron: knocks nuclei; captured once slowed.' : 'No charge: it only hits nuclei.';
  if (spec.kind === 'nbar') return 'No charge: flies straight until it hits a nucleus, then annihilates (pions + γ, 1.9 GeV).';
  if (spec.kind === 'pbar' || (spec.kind === 'atom' && spec.anti)) return KE > 2e3 ? 'Ionizes its way in, then annihilates once slowed (pions + γ, 1.9 GeV).' : 'Annihilates on contact: pions + γ, 1.9 GeV.';
  const isLep = spec.kind === 'e' || spec.kind === 'pos';
  if (isLep) return KE > 1e3 ? 'Ionizing track through matter (Bethe stopping).' : KE > 10 ? 'Enough to ionize or excite atoms it hits.' : 'Slow: easily captured by ions.';
  if (spec.kind === 'atom' && spec.bare) return KE > 1e5 ? 'Can tunnel through Coulomb barriers (fusion).' : 'Fast ions ionize and knock atoms aside.';
  return KE > 5 ? 'Energetic enough to break bonds on impact.' : 'Chemistry-scale collision energy.';
}

/* ------------------------------------------------------------------ periodic table & molecules */
const CAT_COL = { nm: '#4fb06d', ng: '#a07ce0', am: '#e0614f', ae: '#e39b3d', tm: '#d2b44a', pt: '#7aa6c8', ml: '#44b5a6', hl: '#58b9e0', ln: '#d97fb0', an: '#e07f98' };
/* The anti-elements tab is the same table for antimatter: antiprotons and antineutrons in the nucleus, positrons
   around it. Chemistry and nuclear physics are the mirror image (CPT symmetry), so every value carries over. */
function antiName(Z) { return Z === 1 ? 'Antihydrogen' : 'Anti-' + ELEMENTS[Z].name.toLowerCase(); }
function symHTML(sym, anti) { return anti ? `<span class="ov">${esc(sym)}</span>` : esc(sym); }
function ptQRange(s) { // charges on offer: up to +8 and a few extra electrons for matter; the mirror for antimatter
  const ex = maxExtraElectrons(s.Z), pos = Math.min(s.Z, 8);
  return s.anti ? [-pos, ex] : [-ex, pos];
}
function buildPTGrid(anti) {
  const g = $('pgrid');
  let cells = '';
  for (let Z = 1; Z <= 118; Z++) {
    const el = ELEMENTS[Z]; if (!el) continue;
    let [r, c] = ptablePos(Z); if (r >= 8) r += 1;
    const cc = CAT_COL[el.cat] || '#888';
    cells += `<button class="pcell" data-z="${Z}" style="grid-row:${r + 1};grid-column:${c + 1};--cc:${cc}" title="${esc(anti ? antiName(Z) : el.name)}"><span class="z">${Z}</span><span class="s">${el.sym}</span><span class="n">${esc(el.name)}</span><span class="m">${el.mass >= 100 ? Math.round(el.mass) : el.mass.toFixed(el.mass < 10 ? 2 : 1)}</span></button>`; // (1.39.2; the owner: "make this look more like a real periodic table, with the info in the space between Be and B": the name and the mass in each cell, tinted by its family)
  }
  cells += '<div class="pgap" style="grid-row:9"></div><div class="pkey" id="ptKey" style="grid-row:1 / span 3;grid-column:3 / span 10" aria-live="polite"></div>'; // (the chosen element, large, in the gap above the transition metals, as printed tables put their key)
  g.innerHTML = cells;
  g.classList.toggle('anti', anti);
  g.dataset.anti = anti ? '1' : '0';
  $('ptLegend').innerHTML = Object.entries(CAT_NAMES).map(([k, n]) => `<span><i style="background:${CAT_COL[k]}"></i>${n}</span>`).join('') +
    (anti ? '<span class="antilg">Antimatter: antiprotons and antineutrons in the nucleus, positrons around it. It annihilates on touching ordinary matter.</span>' : '');
  for (const b of $('ptTabs').querySelectorAll('button')) b.setAttribute('aria-pressed', String((b.dataset.anti === '1') === anti));
  $('ptTitle').textContent = anti ? 'Periodic table of anti-elements' : 'Periodic table';
}
/* (1.32, item 78, the owner: "the element selection box should be animated when you click around") One highlight box
   over the grid, moved to the chosen cell with a short eased slide (CSS transition; none with reduced motion). */
function ptHighlight() {
  const g = $('pgrid'); if (!g) return;
  let h = g.querySelector('.pt-hl'); if (!h) { h = document.createElement('div'); h.className = 'pt-hl'; h.setAttribute('aria-hidden', 'true'); g.appendChild(h);
    // (the grid's cells move when the window's layout changes, a scroll bar coming or going as the detail grows or shrinks:
    // the highlight follows at once; it stayed on the old place, beside the chosen cell, 1.33.2)
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { const k = g.querySelector('.pt-hl'); if (k && !k.hidden) { k.classList.add('now'); ptHighlight(); void k.offsetWidth; k.classList.remove('now'); } }).observe(g); }
  const c = g.querySelector(`.pcell[data-z="${UI.ptSel.Z}"]`); if (!c) { h.hidden = true; return; }
  const first = h.hidden || !h.style.width; h.hidden = false;
  if (first) h.classList.add('now');
  h.style.width = c.offsetWidth + 'px'; h.style.height = c.offsetHeight + 'px'; h.style.transform = `translate(${c.offsetLeft}px, ${c.offsetTop}px)`;
  if (first) { void h.offsetWidth; h.classList.remove('now'); }
}
function setPTAnti(anti) {
  const s = UI.ptSel;
  if (!!s.anti === anti) return;
  s.anti = anti;
  const [lo, hi] = ptQRange(s);
  s.q = clamp(-s.q, lo, hi); // the mirror ion: an extra electron becomes an extra positron
  buildPTGrid(anti); renderPTDetail();
}
function openPT(sel) {
  if (sel) UI.ptSel = sel;
  else if (UI.spec && UI.spec.kind === 'atom') UI.ptSel = { Z: UI.spec.Z, A: UI.spec.A, q: UI.spec.charge || 0, bare: !!UI.spec.bare, anti: !!UI.spec.anti };
  const g = $('pgrid');
  if (!g.childElementCount || g.dataset.anti !== (UI.ptSel.anti ? '1' : '0')) buildPTGrid(!!UI.ptSel.anti);
  if (!UI.ptBound) {
    UI.ptBound = true;
    g.onclick = (e) => { const b = e.target.closest('.pcell'); if (!b) return; const Z = +b.dataset.z; UI.ptSel = { Z, A: COMMON_A[Z], q: 0, bare: false, anti: !!UI.ptSel.anti }; renderPTDetail(); };
    $('ptTabs').onclick = (e) => { const b = e.target.closest('button'); if (b) setPTAnti(b.dataset.anti === '1'); };
  }
  renderPTDetail();
  showModal('ptModal');
  { const h = $('pgrid').querySelector('.pt-hl'); if (h) h.style.width = ''; ptHighlight(); } // (placed at once on opening, the window now laid out; it slides from then on)
}
function renderPTDetail() {
  const s = UI.ptSel, el = ELEMENTS[s.Z], anti = !!s.anti, lep = anti ? 'positron' : 'electron';
  for (const b of document.querySelectorAll('.pcell')) b.setAttribute('aria-pressed', +b.dataset.z === s.Z ? 'true' : 'false');
  ptHighlight(); // (1.32 item 78: the highlight slides to the chosen cell)
  const isos = isotopeList(s.Z); if (!isos.includes(s.A)) isos.push(s.A), isos.sort((a, b) => a - b);
  const nuc = nuclideInfo(s.Z, s.A - s.Z);
  const life = nuc.stable ? 'stable' : nuc.unbound ? 'unbound' : 't½ ' + fmtTime(nuc.t12) + (nuc.estimated ? ' (est.)' : '');
  const modes = nuc.modes.map(m => modeLabel(m.mode) + (m.br < 0.999 ? ` ${(m.br * 100).toPrecision(2)}%` : '')).join(', ');
  const [minQ, maxQ] = ptQRange(s);
  const ne = s.bare ? 0 : anti ? s.Z + s.q : s.Z - s.q;
  const spec = { kind: 'atom', Z: s.Z, A: s.A, charge: s.bare ? 0 : s.q, bare: s.bare };
  if (anti) spec.anti = true;
  const key = $('ptKey'); if (key) key.innerHTML = `<div class="pk-tile" style="--cc:${CAT_COL[el.cat] || '#888'}"><span class="z">${s.Z}</span><span class="s">${symHTML(el.sym, anti)}</span><span class="n">${esc(anti ? antiName(s.Z) : el.name)}</span><span class="m">${esc(fmtMassU(el.mass, 5))}</span></div><div class="facts">
      <span><b>${esc(anti ? antiName(s.Z) : el.name)}</b> (${CAT_NAMES[el.cat] || ''}${anti ? ', antimatter' : ''})</span>
      <span>${anti ? 'antiprotons' : 'Z'} <b>${s.Z}</b></span><span>mass <b>${esc(fmtMassU(el.mass, 5))}</b></span>
      <span>electronegativity <b>${el.en ? el.en.toFixed(2) : '—'}</b></span>
      <span>1st ionization <b>${el.ie1 ? el.ie1.toFixed(2) + ' eV' : '—'}</b></span>
      <span>melts <b>${el.tm ? fmtT(el.tm) : '—'}</b></span>
      <span>${lep}s <b>${ne ? esc(configString(s.Z, ne)) : 'none (bare ' + (anti ? 'antinucleus' : 'nucleus') + ')'}</b></span>
      <span>${sup(s.A)}${symHTML(el.sym, anti)}: <b>${esc(life)}</b>${modes ? ' · ' + esc(modes) : ''}</span>
      ${(() => { // where it ends up
        if (nuc.stable || nuc.unbound) return '';
        const ch = decayChain(s.Z, s.A - s.Z, 40), end = ch[ch.length - 1], sy = (c) => nucSymA(c.Z, c.N, anti);
        const path = ch.map((c, i) => sy(c) + (i + 1 < ch.length ? ` →${MODE_SHORT[c.mode] || ''}` : '')).join(' ');
        return `<span title="${esc(path)}">decays to <b>${esc(end.stable ? sy(end) : end.mode === 'sf' ? 'fission fragments' : sy(end))}</b> in ${ch.length - 1} step${ch.length > 2 ? 's' : ''}</span>`;
      })()}
</div>`;
  $('pdetail').innerHTML = `
    <div class="facts"></div>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
      <span class="stepper" aria-label="Charge"><button data-q="-1" aria-label="${anti ? 'Remove a positron' : 'Add an electron'}" ${s.bare || s.q <= minQ ? 'disabled' : ''}>−</button><span>${s.bare ? 'bare' : 'charge ' + (s.q > 0 ? '+' : '') + s.q}</span><button data-q="1" aria-label="${anti ? 'Add a positron' : 'Remove an electron'}" ${s.bare || s.q >= maxQ ? 'disabled' : ''}>+</button></span>
      <label class="check"><input type="checkbox" id="ptBare" ${s.bare ? 'checked' : ''}> Bare ${anti ? 'antinucleus' : 'nucleus'}</label>
      <button class="btn" id="ptBuild" title="Drag ${anti ? 'antiprotons, antineutrons and positrons' : 'protons, neutrons and electrons'} in and out of this atom">Isotope builder…</button>
      ${(() => { const f = saveBtnFace(spec); return `<button class="btn savebtn" id="ptSave" aria-pressed="${f.on}" title="${esc(f.title)}">${f.text}</button>`; })()}
      <button class="btn" id="ptUse" style="background:var(--accent);color:var(--accent-fg);border-color:var(--accent)">Use ${esc(specLabel(spec))}</button>
    </div>
    <div class="isorow"><span class="lbl">Isotope</span><div class="isochips" role="group" aria-label="Isotope">${isos.map(A => { const [cls, short] = isoLife(s.Z, A); return `<button class="isochip" data-a2="${A}" aria-pressed="${A === s.A}"><i class="life ${cls}" aria-hidden="true"></i><b>${sup(A)}${symHTML(el.sym, anti)}</b><span>${esc(short)}</span></button>`; }).join('')}</div></div>
    ${MYISO.some(m => m.Z === s.Z && !!m.anti === anti) ? `<div class="isorow"><span class="lbl">Saved</span><div class="isochips" role="group" aria-label="Saved isotopes">${MYISO.map((m, i) => { if (m.Z !== s.Z || !!m.anti !== anti) return ''; /* (only this element's: 1.32 item 77) */ const [cls, short] = isoLife(m.Z, m.A); return `<span class="isosaved"><button class="isochip" data-my="${i}" aria-pressed="${sameSpec(m, spec)}" title="${esc(specName(m))}"><i class="life ${cls}" aria-hidden="true"></i><b>${esc(specLabel(m))}</b><span>${esc(short)}</span></button><button class="isox" data-myx="${i}" aria-label="Take ${esc(specName(m))} off your saved isotopes" title="Take it off your saved isotopes">×</button></span>`; }).join('')}</div></div>` : ''}
    ${EL_INFO[s.Z] ? `<div class="elinfo"><button class="btn small infobtn" id="ptInfo" aria-expanded="${UI.ptInfo ? 'true' : 'false'}" title="A few words about ${esc(el.name.toLowerCase())}, and a link to read more">ⓘ About ${esc(anti ? antiName(s.Z) : el.name)} <span class="chev" aria-hidden="true">▾</span></button>${UI.ptInfo ? infoElHTML(s.Z, anti) : ''}</div>` : ''}`; // (info, 1.28.1)
  $('pdetail').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.my !== undefined) { // a saved one: show it here
      const m = MYISO[+b.dataset.my]; if (!m) return;
      UI.ptSel = { Z: m.Z, A: m.A, q: m.bare ? 0 : m.charge || 0, bare: !!m.bare, anti: !!m.anti };
      if (!!m.anti !== anti) buildPTGrid(!!m.anti);
      renderPTDetail(); return;
    }
    if (b.dataset.myx !== undefined) { // first press arms it, the second takes it off
      if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Remove'; return; }
      const m = MYISO[+b.dataset.myx]; if (m) myIsoToggle(m);
      renderPTDetail(); return;
    }
    if (b.id === 'ptInfo') { UI.ptInfo = !UI.ptInfo; renderPTDetail(); const ib = $('pdetail').querySelector('.elinfo .infobox'); if (ib) ib.classList.add('pop'); return; } // (pop: it drops in when opened, not again on each element chosen while it stays open, 1.39.2) // (the element's info, kept open from one element to the next, 1.28.1)
    if (b.id === 'ptSave') { myIsoToggle(spec); renderPTDetail(); return; }
    if (b.dataset.a2) { s.A = +b.dataset.a2; renderPTDetail(); }
    else if (b.dataset.q) { s.q = clamp(s.q + +b.dataset.q, minQ, maxQ); renderPTDetail(); }
    else if (b.id === 'ptUse') { hideModal('ptModal'); selectSpec(spec); }
    else if (b.id === 'ptBuild') { hideModal('ptModal'); openNucBuilder({ Z: s.Z, N: s.A - s.Z, ne, anti }); }
  };
  $('ptBare').onchange = (e) => { s.bare = e.target.checked; renderPTDetail(); };
}
/* ------------------------------------------------------------------ molecule library picker */
const MOL_UI = { cat: '', q: '', bound: false };
const _molThumb = new Map(), _molPlain = new Map();
function molPlainFormula(k) {
  let f = _molPlain.get(k);
  if (!f) { f = hill(MOLECULES[k].atoms.map(a => ({ el: ELEMENTS[SYM2Z[a[0]]], q: a[3] || 0 })), true); _molPlain.set(k, f); }
  return f;
}
/* Structure drawing for a library card: the molecule as it will appear in the chamber. */
function molThumb(k) {
  let svg = _molThumb.get(k);
  if (svg) return svg;
  const m = MOLECULES[k], A = m.atoms, VW = 120, VH = 76, pad = 5;
  const rad = A.map(a => 0.3 + 0.28 * ELEMENTS[SYM2Z[a[0]]].rc);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  A.forEach((a, i) => { x0 = Math.min(x0, a[1] - rad[i]); x1 = Math.max(x1, a[1] + rad[i]); y0 = Math.min(y0, a[2] - rad[i]); y1 = Math.max(y1, a[2] + rad[i]); });
  const s = Math.min((VW - 2 * pad) / (x1 - x0), (VH - 2 * pad) / (y1 - y0), 20);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, X = (x) => +(VW / 2 + (x - cx) * s).toFixed(1), Y = (y) => +(VH / 2 - (y - cy) * s).toFixed(1);
  const lw = clamp(0.12 * s, 0.9, 2.2);
  let out = `<g stroke="#8a9db1" stroke-width="${lw.toFixed(2)}" stroke-linecap="round">`;
  for (const [i, j, o] of m.bonds) {
    const ax = X(A[i][1]), ay = Y(A[i][2]), bx = X(A[j][1]), by = Y(A[j][2]);
    const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L, off = Math.max(1.6, 0.13 * s);
    for (let t = 0; t < o; t++) {
      const d = (t - (o - 1) / 2) * off;
      out += `<line x1="${(ax + nx * d).toFixed(1)}" y1="${(ay + ny * d).toFixed(1)}" x2="${(bx + nx * d).toFixed(1)}" y2="${(by + ny * d).toFixed(1)}"/>`;
    }
  }
  out += '</g>';
  A.forEach((a, i) => { out += `<circle cx="${X(a[1])}" cy="${Y(a[2])}" r="${Math.max(1.4, rad[i] * s * 0.82).toFixed(1)}" fill="${ELEMENTS[SYM2Z[a[0]]].color}" stroke="rgba(0,0,0,.45)" stroke-width=".6"/>`; });
  svg = `<svg viewBox="0 0 ${VW} ${VH}" aria-hidden="true" focusable="false">${out}</svg>`;
  _molThumb.set(k, svg);
  return svg;
}
function molCard(k) {
  const m = MOLECULES[k];
  const card = `<button class="mcard" data-m="${k}" title="${esc(m.name + ' — ' + m.note)}"><span class="mth">${molThumb(k)}</span><span class="mtx"><span class="mn">${esc(m.name)}</span><span class="mf">${esc(specLabel({ kind: 'mol', mol: k }))}</span></span></button>`;
  const ed = m.atoms.length <= MB_MAX ? `<button class="medit${m.mine ? ' mine' : ''}" data-edit="${k}" aria-label="${m.mine ? 'Edit' : 'Edit a copy of'} ${esc(m.name)}" title="${m.mine ? 'Edit its name and structure in the builder' : 'Edit a copy in the builder, to make your own version'}">✎</button>` : '';
  if (!m.mine) return ed ? `<div class="mcwrap">${card}${ed}</div>` : card;
  const from = m.cat === 'custom' ? 'My molecules' : 'the library (added by Claude or you)';
  return `<div class="mcwrap">${card}${ed}<button class="mdel" data-del="${k}" aria-label="Remove ${esc(m.name)} from ${from}" title="Remove from ${from}">×</button></div>`;
}
function molCatName(c) { const r = MOLECULE_CATS.find(x => x[0] === c); return r ? r[1] : c; }
/* Search: names first, then formulas (typed plainly: c2h6o), then the notes and categories. */
function molSearch(q) {
  const t = q.trim().toLowerCase(), tf = t.replace(/\s+/g, '');
  const out = [];
  for (const k in MOLECULES) {
    const m = MOLECULES[k]; if (!molFits(m, W.d3)) continue; // (this mode's library only, 1.23.2)
    const n = m.name.toLowerCase(), f = molPlainFormula(k).toLowerCase();
    let sc = 0;
    if (n.startsWith(t) || n.split(/[\s(,-]+/).some(w => w.startsWith(t))) sc = 4;
    else if (n.includes(t)) sc = 3;
    else if (f === tf) sc = 3.5;
    else if (tf.length >= 2 && f.startsWith(tf)) sc = 2;
    else if (m.note.toLowerCase().includes(t) || molCatName(m.cat).toLowerCase().includes(t)) sc = 1;
    if (sc && (!MOL_UI.cat || m.cat === MOL_UI.cat)) out.push([sc, k]);
  }
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
function renderMolList() {
  const box = $('mgrid'), q = MOL_UI.q.trim();
  let html = '';
  if (q) {
    const ks = molSearch(q);
    html = ks.length ? `<div class="mgrid">${ks.map(molCard).join('')}</div>`
      : `<p class="mempty">No molecule matches “${esc(q)}”${MOL_UI.cat ? ' in ' + esc(molCatName(MOL_UI.cat)) : ''}. Try a formula such as C2H6O, or a word such as acid.</p>`;
    if (AI.sample) html += `<p class="mask"><button class="btn small" data-ai="1">Ask Claude to build “${esc(q.slice(0, 60))}”</button> <span class="help">Claude answers with a recipe and the builder makes it, checking every bond. It uses your own Claude usage.</span></p>`;
  } else {
    for (const [c, name] of MOLECULE_CATS) {
      if (MOL_UI.cat && c !== MOL_UI.cat) continue;
      const ks = Object.keys(MOLECULES).filter(k => MOLECULES[k].cat === c && molFits(MOLECULES[k], W.d3)); // (this mode's library, 1.23.2)
      if (!ks.length) continue;
      html += `<section class="msec">${MOL_UI.cat ? '' : `<h3>${esc(name)}</h3>`}<div class="mgrid">${ks.map(molCard).join('')}</div></section>`;
    }
  }
  box.innerHTML = html;
  box.scrollTop = 0;
  for (const b of $('molCats').querySelectorAll('.mcat')) b.setAttribute('aria-pressed', String(b.dataset.c === MOL_UI.cat));
}
function renderMolCats() {
  const fit = Object.values(MOLECULES).filter(m => molFits(m, W.d3)), n = fit.length, count = (c) => fit.filter(m => m.cat === c).length; // (this mode's library, 1.23.2)
  if (MOL_UI.cat && !count(MOL_UI.cat)) MOL_UI.cat = '';
  $('molCount').textContent = String(n);
  $('molSearch').placeholder = `Search ${n} molecules${W.d3 ? ' for 3-D' : ''} by name, formula or use`; { const t = $('molTitle3'); if (t) t.hidden = !W.d3; }
  $('molCats').innerHTML = `<button class="mcat" data-c="" aria-pressed="true">All<span>${n}</span></button>` +
    MOLECULE_CATS.filter(([c]) => count(c)).map(([c, name]) => `<button class="mcat" data-c="${c}" aria-pressed="false">${esc(name)}<span>${count(c)}</span></button>`).join('');
}
function openMol() {
  renderMolCats(); // again each time: My molecules can change
  if (!MOL_UI.bound) {
    MOL_UI.bound = true;
    $('molCats').onclick = (e) => { const b = e.target.closest('.mcat'); if (!b) return; MOL_UI.cat = b.dataset.c; renderMolList(); };
    $('molSearch').addEventListener('input', (e) => { MOL_UI.q = e.target.value; renderMolList(); });
    $('molSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.stopPropagation(); e.target.value = ''; MOL_UI.q = ''; renderMolList(); }
      else if (e.key === 'Enter') { const b = $('mgrid').querySelector('.mcard'); if (b) b.click(); }
    });
    $('mgrid').onclick = (e) => {
      if (e.target.closest('[data-ai]')) { const q = MOL_UI.q.trim(); openMolBuilder(); $('aiAsk').value = q; aiAsk(q); return; }
      const ed = e.target.closest('.medit');
      if (ed) { mbLoadMol(ed.dataset.edit, true); return; }
      const del = e.target.closest('.mdel');
      if (del) { // first press arms it, the second removes
        if (!del.classList.contains('armed')) { del.classList.add('armed'); del.textContent = 'Remove'; return; }
        myMolRemove(del.dataset.del); renderMolCats(); renderMolList(); return;
      }
      const b = e.target.closest('.mcard'); if (!b) return; hideModal('molModal'); selectSpec({ kind: 'mol', mol: b.dataset.m });
    };
  }
  renderMolList();
  showModal('molModal');
  if (window.matchMedia('(pointer: fine)').matches) { const s = $('molSearch'); s.focus(); s.select(); }
}
let _lastFocus = null;
function showModal(id) { _lastFocus = document.activeElement; const m = $(id); m.hidden = false; const f = m.querySelector('button'); if (f) f.focus(); }
function hideModal(id) { $(id).hidden = true; if (_lastFocus && _lastFocus.focus) _lastFocus.focus(); }

/* ------------------------------------------------------------------ stage input */
function evPos(e) { const r = R.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
const isObject = (s) => !!s && s.kind === 'mol' && molWhole(MOLECULES[s.mol]);
/* A tiny object (hundreds of atoms) goes down one at a time, as drawn (not turned), with room made for it: the box
   grows if it is too small (a free expansion), and the object takes the clear spot nearest the click. */
function placeObject(spec, x, y) {
  const M = MOLECULES[spec.mol], m = 3;
  let cx = 0, cy = 0; for (const a of M.atoms) { cx += a[1]; cy += a[2]; } cx /= M.atoms.length; cy /= M.atoms.length;
  let hx = 0, hy = 0; for (const a of M.atoms) { hx = Math.max(hx, Math.abs(a[1] - cx)); hy = Math.max(hy, Math.abs(a[2] - cy)); }
  const needW = 2 * (hx + m), needH = 2 * (hy + m);
  if (W.box.w < needW || W.box.h < needH) {
    const asp = W.box.h / W.box.w, w = Math.max(W.box.w, needW, needH / asp);
    W.box.w = W.box.tw = w; W.box.h = W.box.th = Math.max(w * asp, needH);
    W.dirty++; fitView(); syncLab();
    log('tool', `The box opened to ${fmtNum(W.box.w / 10, 3)} × ${fmtNum(W.box.h / 10, 3)} nm to fit ${M.name}`);
  }
  const lx = W.box.w / 2 - hx - m, ly = W.box.h / 2 - hy - m;
  const ps = spawnSpec(spec, clamp(x, -lx, lx), clamp(y, -ly, ly));
  if (!ps.length) return [];
  const skip = new Set(ps), x0 = ps.reduce((s, p) => s + p.x, 0) / ps.length, y0 = ps.reduce((s, p) => s + p.y, 0) / ps.length;
  // (1.46: the spot clicked first, then the grid's spots within 30 steps of it, then the whole box; nearest first each time,
  // so the same spot is taken as before. Listing and sorting every spot of a big empty box first took over a second, in
  // a 5,000 Å box, before the click itself was looked at.)
  const st = Math.max(2, Math.min(hx, hy)), near = 30 * st;
  const tryAt = (cand) => {
    cand.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
    for (const [dx, dy] of cand) {
      if (Math.abs(x0 + dx) > lx + 1e-6 || Math.abs(y0 + dy) > ly + 1e-6 || crowdedAt(ps, dx, dy, skip)) continue;
      for (const p of ps) { p.x += dx; p.y += dy; }
      W.dirty++;
      return true;
    }
    return false;
  };
  const grid = (r) => { const c = [[0, 0]]; // (stepped exactly as before, so every spot is the same number to the last bit)
    for (let gx = -lx; gx <= lx + 1e-9; gx += st) { if (r && Math.abs(gx - x0) > r) continue; for (let gy = -ly; gy <= ly + 1e-9; gy += st) if (!r || Math.hypot(gx - x0, gy - y0) <= r) c.push([gx - x0, gy - y0]); }
    return c; };
  if (tryAt([[0, 0]]) || tryAt(grid(near)) || tryAt(grid(0))) return ps;
  // nowhere clear: the box opens up sideways (a free expansion), and the object goes into the new, empty space
  const w0 = W.box.w;
  W.box.w = W.box.tw = w0 + 2 * needW; W.box.h = W.box.th = Math.max(W.box.h, needH);
  const dx = w0 / 2 + needW / 2 - x0, dy = clamp(y0, -(W.box.h / 2 - hy - m), W.box.h / 2 - hy - m) - y0;
  for (const p of ps) { p.x += dx; p.y += dy; }
  W.dirty++; fitView(); syncLab();
  log('tool', `The box opened to ${fmtNum(W.box.w / 10, 3)} nm wide to make room for ${M.name}`);
  return ps;
}
/* A 3-D tiny object (1.23.2) goes down one at a time, as built (turned about the vertical only), centred where it is
   put but kept inside the box, moved to the nearest clear spot (placeClear), and not at all when the box is too small
   or too full for it (a 3-D box keeps its size). */
function placeObject3(spec, x, y, z) {
  const M = MOLECULES[spec.mol], m = 1.2, n = M.atoms.length;
  let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += M.atoms[i][1]; cy += M.atoms[i][2]; cz += M.z[i]; } cx /= n; cy /= n; cz /= n;
  let hx = 0, hy = 0, hz = 0; for (let i = 0; i < n; i++) { hx = Math.max(hx, Math.abs(M.atoms[i][1] - cx)); hy = Math.max(hy, Math.abs(M.atoms[i][2] - cy)); hz = Math.max(hz, Math.abs(M.z[i] - cz)); }
  const lx = W.box.w / 2 - hx - m, ly = W.box.h / 2 - hy - m, lz = W.box.d / 2 - hz - m, r = Math.max(hx, hy, hz);
  if (lx < 0 || ly < 0 || lz < 0) { log('tool', `${M.name} is ${fmtNum(2 * r / 10, 2)} nm across: too big for this ${fmtNum(W.box.w / 10, 2)} nm box`); return []; }
  const ps = spawnSpec(spec, clamp(x, -lx, lx), clamp(y, -ly, ly), undefined, clamp(z, -lz, lz));
  if (!ps.length) return [];
  _crowd = null; const ok = placeClear(ps, Math.max(8, r)); _crowd = null;
  if (!ok) { for (const p of ps) kill(p); W.parts = W.parts.filter(p => !p.dead); W.dirty++; log('tool', `No room for ${M.name} here: clear a space first`); return []; }
  W.dirty++;
  return ps;
}
const FLY_KINDS = new Set(['exo', 'nu', 'gamma']); // (unstable particles, neutrinos, light: not atoms; placed by placeFly)
/* Place → Count → Fill (item 128, and the rest of it in 1.43): the box, or the area dragged, filled with what is picked,
   on the lattice and at the spacing where that lattice has the least energy in the game's own force field
   (src/lattice.gen.js, tools/latgen.js), so that it starts unstrained:
     an element's atoms (ions and bare nuclei as the atom is)   flat: a triangular sheet; 3-D: face-centred cubic
     a salt of two single-atom ions (NaCl, KCl, LiF)            flat: a checkerboard; 3-D: rock salt
     a molecule                                                 flat: as drawn, in rows of boxes its own size apart
                                                                plus a gap, every other row half a box along;
                                                                3-D: on a cubic lattice, each tipped at random
   What has no entry (a molecule built by the player, ions of one sign) goes at its contact distance. Places too near
   anything already there, or on a placed object's edge, are left empty; it stops at the particle limit. */
const fillSalt = (sp) => { const M = sp.kind === 'mol' ? MOLECULES[sp.mol] : null; return M && M.atoms.length === 2 && !M.bonds.length && M.atoms[0][3] && M.atoms[1][3] === -M.atoms[0][3] ? M.atoms : null; };
const fillOK = (sp) => !!sp && ((sp.kind === 'atom' && !sp.anti && !!ELEMENTS[sp.Z]) || (sp.kind === 'mol' && !!MOLECULES[sp.mol] && !isObject(sp))) && (!W.d3 || spec3dOK(sp));
function fillPlan(sp) {
  const d3 = !!W.d3, T = typeof LAT_A !== 'undefined';
  if (sp.kind === 'atom') { const a = (T && (d3 ? LAT_A3 : LAT_A)[sp.Z]) || 2 * specSize(sp); return { kind: 'atom', a, near: 0.85 * a, per: 1, say: `${a.toFixed(2)} Å apart${d3 ? ', face-centred cubic' : ''}` }; }
  const salt = fillSalt(sp);
  if (salt) { const a = (T && LAT_S[sp.mol] && LAT_S[sp.mol][d3 ? 1 : 0]) || Math.abs(salt[1][1] - salt[0][1]) || 2.8; return { kind: 'salt', a, near: 0.85 * a, per: 1, ions: salt, say: `ions ${a.toFixed(2)} Å apart${d3 ? ', as rock salt' : ', as a checkerboard'}` }; }
  const M = MOLECULES[sp.mol]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const a of M.atoms) { x0 = Math.min(x0, a[1]); x1 = Math.max(x1, a[1]); y0 = Math.min(y0, a[2]); y1 = Math.max(y1, a[2]); }
  const g = T && LAT_G[sp.mol] !== undefined ? LAT_G[sp.mol] : 3.2, r = molRadius(sp.mol), D = 2 * r + g;
  return d3 ? { kind: 'mol', cx: D, cy: D, cz: D, near: r + 0.5 * g, per: M.atoms.length, say: `${D.toFixed(1)} Å apart, each tipped at random` }
    : { kind: 'mol', cx: x1 - x0 + g, cy: y1 - y0 + g, near: r + 0.5 * g, per: M.atoms.length, say: `${g.toFixed(1)} Å between one and the next` };
}
const fillHelp = (sp) => { const P = fillPlan(sp), w = W.d3 ? 'box' : 'whole box'; return `Click: ${P.kind === 'atom' ? `${W.d3 ? 'a crystal' : 'a sheet'} of ${specLabel(sp)}` : P.kind === 'salt' ? `a crystal of ${specLabel(sp)}` : `${specLabel(sp)} molecules`} through the ${w}, ${P.say}, where nothing is yet. Drag: over the rectangle drawn${W.d3 ? ', through the box in the direction you look along' : ''}. It stops at the particle limit.`; };
function fillLattice(sp, xa, ya, xb, yb, za, zb) {
  if (!fillOK(sp)) return 0;
  const d3 = !!W.d3, P = fillPlan(sp), R = P.near, m = P.kind === 'mol' ? molRadius(sp.mol) + 0.6 : 0.6 * P.a;
  const lim = (a, b, half) => [Math.max(Math.min(a, b), -half + m), Math.min(Math.max(a, b), half - m)];
  const [x0, x1] = lim(xa, xb, W.box.w / 2), [y0, y1] = lim(ya, yb, W.box.h / 2), hd = d3 ? W.box.d / 2 : 0, [z0, z1] = d3 ? lim(za === undefined ? -hd : za, zb === undefined ? hd : zb, hd) : [0, 0];
  if (!(x1 > x0 && y1 > y0 && (!d3 || z1 > z0))) { log('tool', 'Fill: the area is smaller than one’s room'); return 0; }
  // what is there already, by cells one reach wide (looked at once, not once a place)
  const cells = new Map(), key = (cx, cy, cz) => ((cx + 4096) * 8192 + (cy + 4096)) * 8192 + (cz + 4096), cz0 = (z) => (d3 ? Math.floor(z / R) : 0);
  const put = (x, y, z) => { const k = key(Math.floor(x / R), Math.floor(y / R), cz0(z)); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(x, y, z); };
  const inR = (o) => !o.dead && o.x > x0 - 2 * R && o.x < x1 + 2 * R && o.y > y0 - 2 * R && o.y < y1 + 2 * R && (!d3 || ((o.z || 0) > z0 - 2 * R && (o.z || 0) < z1 + 2 * R));
  for (const p of W.parts) if (inR(p)) put(p.x, p.y, p.z || 0);
  for (const x of W.exo) if (inR(x)) put(x.x, x.y, x.z || 0);
  const taken = (x, y, z) => { const cx = Math.floor(x / R), cy = Math.floor(y / R), cz = cz0(z); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = d3 ? -1 : 0; l <= (d3 ? 1 : 0); l++) { const c = cells.get(key(cx + i, cy + j, cz + l)); if (c) for (let k = 0; k < c.length; k += 3) { const dx = c[k] - x, dy = c[k + 1] - y, dz = c[k + 2] - z; if (dx * dx + dy * dy + dz * dz < R * R) return true; } } return false; };
  const T = OPT.place.rest ? 0 : W.T, nob = W.objs ? W.objs.length : 0; let made = 0, skipped = 0, full = false, go = true; const before = W.parts.length; // (go: the loops' own flag, false once the limit is reached)
  const site = (x, y, z, how) => { // one place: false when the limit is reached
    if (cells.size && taken(x, y, z)) { skipped++; return true; }
    if (nob) for (let k = 0; k < nob; k++) if (objDist(W.objs[k], x, y) < R) { skipped++; return true; }
    if (W.parts.length + P.per > MAX_PARTS) { full = true; return false; }
    const ps = how(x, y, z); if (!ps || !ps.length) { full = true; return false; } made++;
    if (OPT.place.rest) for (const p of ps) { p.vx = 0; p.vy = 0; if (d3) p.vz = 0; }
    return true;
  };
  const ctr = (lo, hi, n, step) => lo + (hi - lo - (n - 1) * step) / 2; // (the lattice centred in its room)
  if (P.kind === 'atom') { const a = P.a, how = (x, y, z) => spawnSpec(sp, x, y, T, z);
    if (!d3) { const h = a * Math.sqrt(3) / 2, nx = Math.floor((x1 - x0 - a / 2) / a) + 1, ny = Math.floor((y1 - y0) / h) + 1, sx = ctr(x0, x1 - a / 2, nx, a), sy = ctr(y0, y1, ny, h);
      for (let j = 0; j < ny && go; j++) for (let i = 0; i < nx && go; i++) go = site(sx + (i + 0.5 * (j & 1)) * a, sy + j * h, 0, how); }
    else { const c = a * Math.SQRT2, B = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]], n = (lo, hi) => Math.max(1, Math.floor((hi - lo - c / 2) / c) + 1), nx = n(x0, x1), ny = n(y0, y1), nz = n(z0, z1), sx = ctr(x0, x1 - c / 2, nx, c), sy = ctr(y0, y1 - c / 2, ny, c), sz = ctr(z0, z1 - c / 2, nz, c);
      for (let k = 0; k < nz && go; k++) for (let j = 0; j < ny && go; j++) for (let i = 0; i < nx && go; i++) for (let b = 0; b < 4 && go; b++) { const x = sx + (i + B[b][0]) * c, y = sy + (j + B[b][1]) * c, z = sz + (k + B[b][2]) * c; if (x > x1 || y > y1 || z > z1) continue; go = site(x, y, z, how); } }
  } else if (P.kind === 'salt') { const a = P.a, [p, q] = P.ions, how = (s) => (x, y, z) => [addAtom(s[0], x, y, { charge: s[3], A: s[4] || 0, T, z })];
    let nx = Math.floor((x1 - x0) / a) + 1, ny = Math.floor((y1 - y0) / a) + 1, nz = d3 ? Math.floor((z1 - z0) / a) + 1 : 1; if ((nx * ny * nz) % 2 && nx > 1) nx--; // (as many of the one ion as of the other)
    const sx = ctr(x0, x1, nx, a), sy = ctr(y0, y1, ny, a), sz = d3 ? ctr(z0, z1, nz, a) : 0, hp = how(p), hq = how(q);
    for (let k = 0; k < nz && go; k++) for (let j = 0; j < ny && go; j++) for (let i = 0; i < nx && go; i++) go = site(sx + i * a, sy + j * a, sz + k * a, (i + j + k) % 2 ? hq : hp);
  } else { const { cx, cy } = P, cz = P.cz || 0, nx = Math.max(0, Math.floor((x1 - x0 - (d3 ? 0 : cx / 2)) / cx) + 1), ny = Math.floor((y1 - y0) / cy) + 1, nz = d3 ? Math.floor((z1 - z0) / cz) + 1 : 1;
    const sx = ctr(x0, x1 - (d3 ? 0 : cx / 2), nx, cx), sy = ctr(y0, y1, ny, cy), sz = d3 ? ctr(z0, z1, nz, cz) : 0, how = (x, y, z) => addMolecule(sp.mol, x, y, d3 ? rnd() * Math.PI * 2 : 0, T, z);
    for (let k = 0; k < nz && go; k++) for (let j = 0; j < ny && go; j++) for (let i = 0; i < nx && go; i++) go = site(sx + (i + (d3 ? 0 : 0.5 * (j & 1))) * cx, sy + j * cy, sz + k * cz, how);
  }
  W.dirty++;
  const N = (n) => n.toLocaleString('en-US'), atoms = W.parts.length - before, what = P.kind === 'atom' ? `${N(made)} ${specLabel(sp)} atoms` : P.kind === 'salt' ? `${N(made)} ${specLabel(sp)} ions` : `${N(made)} ${specLabel(sp)} molecules (${N(atoms)} atoms)`;
  log('tool', made ? `Filled: ${what}, ${P.say}${skipped ? `; ${N(skipped)} places left empty (taken)` : ''}${full ? `; the particle limit (${N(MAX_PARTS)}) is reached` : ''}` : full ? `Fill: the particle limit (${N(MAX_PARTS)}) is reached` : 'Fill: no room there');
  if (full && !made) toolNote(`The particle limit (${N(MAX_PARTS)}) is reached: Settings → Particle limit.`);
  return made;
}
function placeSpec(spec, x, y, count, z = 0) { // (z: 3-D)
  if (W.d3 && !spec3dOK(spec)) { log('tool', `${specLabel(spec)}: ${not3d()}`); return []; }
  if (FLY_KINDS.has(spec.kind)) return placeFly(spec, x, y, count, z);
  if (isObject(spec)) return W.d3 ? placeObject3(spec, x, y, z) : placeObject(spec, x, y);
  const out = [];
  const sz = specSize(spec);
  if (W.d3) cam3Update();
  for (let i = 0; i < count; i++) {
    let px = x, py = y, pz = z;
    if (count > 1 && W.d3 && OPT.place.shape === 'sphere') { // (3-D, Sphere: out through a ball round the point, each with a ball of room as on the plane each has a disc; a golden spiral over directions, 1.33.1)
      const rr = i ? sz * 1.9 * Math.cbrt(i + 0.5) : 0, u = 1 - 2 * ((i * 0.6180339887) % 1), a = i * 2.39996, w = Math.sqrt(Math.max(0, 1 - u * u));
      px += rr * w * Math.cos(a); py += rr * u; pz += rr * w * Math.sin(a);
    } else if (count > 1) { const a = i * 2.39996, rr = sz * 1.9 * Math.sqrt(i + 0.5), c = rr * Math.cos(a), s = rr * Math.sin(a);
      if (W.d3) { px += c * C3.rx + s * C3.ux; py += c * C3.ry + s * C3.uy; pz += c * C3.rz + s * C3.uz; } else { px += c; py += s; } } // (3-D: spread on the plane square to the view)
    const ps = spawnClear(spec, px, py, undefined, false, pz);
    for (const p of ps) out.push(p);
  }
  if (OPT.place.rest) for (const p of out) { if (p.rad || p.fast) { p.rad = false; p.fast = false; p.KE = 0; } p.vx = 0; p.vy = 0; if (W.d3) p.vz = 0; } // (motionless, whatever the bath: it warms or cools from there)
  return out;
}
/* Placing what is not an atom: an unstable particle is made nearly at rest (it decays where it is, on its own mean
   life: Lab → Decay speed to see the slow ones go); light and neutrinos cannot be still, so they leave the click in a
   random direction with the energy set (Place → Energy). */
const placeE = () => Math.pow(10, OPT.place.Es / 100); // eV, 1 eV … 1 GeV
/* A tool that cannot do what was asked says so where it is seen (the hint bar over the chamber), not only in the Log,
   with a button that turns on the switch it needs (bug B7, 1.30). */
function toolNote(text, key, btn) {
  const h = $('hint'), t = $('hintText'); if (!h || !t) return;
  t.innerHTML = esc(text) + (key ? ` <button class="mini" id="hintOn">${esc(btn)}</button>` : '');
  h.classList.remove('won'); h.hidden = false; hintFit();
  const b = $('hintOn'); if (b) b.onclick = (e) => { e.stopPropagation(); setSetting(key, true); h.hidden = true; };
}
const PS_NEED = 'Positronium is placed with the Positronium switch on (Settings → Experimental → Realistic particles → Positronium): its decays, its pick-off in matter and its conversion by O₂ are that switch\u2019s.'; // (1.27 item 32)
function placeFly(spec, x, y, count, z = 0) {
  _evTag = 0; _evRoot = 0;
  if (spec.kind === 'exo' && XP[spec.sp] && XP[spec.sp].ps && !RP.ps) { log('tool', PS_NEED); toolNote(PS_NEED, 'rpPs', 'Turn Positronium on'); return []; } // (positronium needs its switch: what it does in matter is that switch's, 1.27 item 32)
  if (W.d3 && spec.kind === 'gamma') { for (let i = 0; i < count; i++) emitPhoton(x, y, placeE(), undefined, undefined, { travel: true, z }); return []; } // (3-D: a random direction on the sphere, from its depth, 1.24)
  if (W.d3 && spec.kind === 'nu') { for (let i = 0; i < count; i++) emitNeutrino(x, y, placeE(), undefined, undefined, !!spec.anti, 'placed by hand', spec.fl || 'e', z); return []; }
  if (W.d3 && spec.kind === 'exo') { for (let i = 0; i < count; i++) { const u = rndDir(), k = count > 1 ? 0.5 * Math.sqrt(i) : 0; if (spec.sp === 'Mu') addMuonium(x + k * u[0], y + k * u[1], 1.5 * PHYS.KB * W.T, u[0], u[1], 1, z + k * u[2], u[2]); else if (XP[spec.sp] && (XP[spec.sp].pairMade || XP[spec.sp].singleMade)) fireSpec(spec, x + k * u[0], y + k * u[1], u[0], u[1], 0.03, false, z + k * u[2], u[2]); /* (1.39.4) */ else if (W.exo.length < MAX_EXO) addExo(spec.sp, x + k * u[0], y + k * u[1], 0.03, u[0], u[1], resPlaceMass(spec.sp), z + k * u[2], u[2]); } return []; } // (made nearly at rest, in depth)
  for (let i = 0; i < count; i++) {
    const [ux, uy] = rdir();
    if (spec.kind === 'exo' && spec.sp === 'Mu') addMuonium(x + (count > 1 ? 0.5 * ux * Math.sqrt(i) : 0), y + (count > 1 ? 0.5 * uy * Math.sqrt(i) : 0), PHYS.KB * W.T, ux, uy); // (1.12: an atom, in MD)
    else if (spec.kind === 'exo' && XP[spec.sp] && (XP[spec.sp].pairMade || XP[spec.sp].singleMade)) fireSpec(spec, x, y, ux, uy, 0.03); // (a leptoquark: with its antiparticle, or alone with the proton's remnant and its positron, as the fire tool makes it; placed bare it decayed into nothing, 1.39.4)
    else if (spec.kind === 'exo') { if (W.exo.length < MAX_EXO) addExo(spec.sp, x + (count > 1 ? 0.5 * ux * Math.sqrt(i) : 0), y + (count > 1 ? 0.5 * uy * Math.sqrt(i) : 0), 0.03, ux, uy, resPlaceMass(spec.sp)); } // (a resonance's own mass from its width, Realistic particles 5, 1.27; off: the table's)
    else if (spec.kind === 'gamma') emitPhoton(x, y, placeE(), ux, uy, { travel: true });
    else emitNeutrino(x, y, placeE(), ux, uy, !!spec.anti, 'placed by hand', spec.fl || 'e');
  }
  return [];
}
function brushFor(tool) {
  switch (tool) {
    case 'pull': return { r: OPT.pull.R, c: OPT.pull.mode === 'pull' ? 'rgba(122,180,255,0.6)' : 'rgba(255,150,120,0.6)' };
    case 'heat': return { r: OPT.heat.R, c: OPT.heat.mode === 'cool' ? 'rgba(90,200,255,0.7)' : 'rgba(255,140,80,0.7)' };
    case 'spark': return { r: OPT.spark.R, c: 'rgba(255,220,120,0.7)' };
    case 'erase': return { r: OPT.erase.R, c: 'rgba(255,255,255,0.55)' };
  }
  return null;
}
function magnetAt(x, y) { for (let i = W.magnets.length - 1; i >= 0; i--) { const m = W.magnets[i]; if (Math.hypot(m.x - x, m.y - y) < m.R) return m; } return null; }
/* (3-D, 1.24) The magnet whose ball is drawn under the pointer, the nearest the camera. */
function magnetAt3(px, py) {
  cam3Update(); const o = [0, 0, 0]; let best = null, bz = Infinity;
  for (const m of W.magnets) if (proj3(m.x, m.y, m.z || 0, o) && Math.hypot(o[0] - px, o[1] - py) < Math.max(8, m.R * C3.F / o[2]) && o[2] < bz) { bz = o[2]; best = m; }
  return best;
}

const UNDO_TOOLS = new Set(['place', 'erase', 'fire', 'spark', 'heat', 'pull', 'magnet', 'light', 'objects']); // (tools that change the world when pressed: undo can take them back)
function onDown(e) {
  R.cv.setPointerCapture(e.pointerId);
  const [px, py] = evPos(e);
  UI.pointers.set(e.pointerId, { x: px, y: py });
  hideTip();
  if (UI.pointers.size === 2) { // pinch: cancel any tool action
    endToolAction();
    const [a, b] = [...UI.pointers.values()];
    UI.drag = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), s0: R.s, mid: [(a.x + b.x) / 2, (a.y + b.y) / 2], c0: [R.cx, R.cy] };
    if (W.d3) Object.assign(UI.drag, { dist0: R.cam3.dist, yaw0: R.cam3.yaw, pitch0: R.cam3.pitch }); // (3-D: two fingers turn the view and pinch zooms)
    return;
  }
  const rc = e.button === 2 || (e.button === 0 && e.ctrlKey && e.pointerType === 'mouse'); // (Ctrl-click: a Mac's right-click)
  if (!rc) lpStart(e, px, py);
  if (QM.open) { closeQuickMenu(); if (!rc) { UI.drag = { kind: 'none' }; return; } } // a click outside the menu only closes it
  if (W.d3 && (e.button === 1 || rc || (e.button === 0 && e.altKey && !UI.spaceDown))) { UI.drag = { kind: e.shiftKey ? 'pan' : 'orbit', x: px, y: py, lx: px, ly: py, cx: R.cx, cy: R.cy, rc }; return; } // (3-D: right, middle or Alt+left drag turns the view; with Shift, pans)
  if (UI.spaceDown && !rc && e.button !== 1 && !UI.spacePan) { UI.spacePan = true; setRunning(!UI.running); } // (Space held to pan: its press did not mean play / pause)
  if (e.button === 1 || rc || UI.spaceDown) { UI.drag = { kind: 'pan', x: px, y: py, cx: R.cx, cy: R.cy, rc }; return; }
  const t = UI.tool;
  let [wx, wy] = s2w(px, py), wz = 0;
  if (W.d3) { // (3-D: the point in depth: the atom under the pointer's, else the target plane's; the brushes that reach through everything seen, the target plane's)
    if (TOOLS_NO3D.has(t)) { UI.drag = { kind: 'none' }; return; }
    [wx, wy, wz] = t === 'heat' || t === 'erase' ? s2w3(px, py) : t === 'place' && !UI.pasting ? place3At(px, py, UI.spec || SPEC_P) : ptr3(px, py); // (Place: against the surface of the atom under the pointer, else on the placing plane, 1.24)
  }
  const plane = W.d3 ? [wx, wy, wz] : null; // (a drag in 3-D keeps to the plane square to the view through where it began)
  if (UI.pasting) { // a paste picked up with Ctrl+V: this click puts it down (Shift: and keeps it for another)
    const n = W.parts.length;
    undoMark('Paste'); pasteClip(wx, wy, wz);
    if (!e.shiftKey || W.parts.length === n) cancelPaste(); else { R.ghost = { clip: UI.clip, x: wx, y: wy }; }
    UI.drag = { kind: 'none' };
    return;
  }
  if (REW.open && (UNDO_TOOLS.has(t) || t === 'grab' || t === 'select')) rewCommit(false); // (changing the world shown: carry on from it)
  if (UNDO_TOOLS.has(t)) undoMark((TOOLS.find(x => x.id === t) || { name: t }).name);
  switch (t) {
    case 'place': {
      const sp = UI.spec || SPEC_P;
      if (OPT.place.count === 'fill' && fillOK(sp)) { UI.drag = { kind: 'fillbox', x0: wx, y0: wy, z0: wz, x1: wx, y1: wy, z1: wz, px, py, px1: px, py1: py, sp }; break; } // (Fill: on release, the box or the rectangle drawn, item 128)
      placeSpec(sp, wx, wy, OPT.place.count === 'fill' ? 1 : OPT.place.count, wz);
      UI.drag = isObject(sp) ? null : { kind: 'spray', lx: wx, ly: wy, lz: wz, plane }; // (objects: one per click)
      break;
    }
    case 'grab': {
      const gc = pickCycled(px, py), lx = gc && gc.x, xo = lx && lx.kind === 'exo' && !lx.o.xb && !lx.o.dead ? lx.o : null; // (1.39.1: what is on top, or the next one down on a click again) // (an unstable particle or exotic atom under the pointer: held too, 1.28.1)
      if (xo) {
        undoMark('Grab');
        W.grab = { exo: xo, x: wx, y: wy, s: OPT.grab.s, hist: [] };
        UI.drag = { kind: 'grab' };
        if (W.d3) { const at = [xo.x, xo.y, xo.z || 0], q = s2wPlane(px, py, at); W.grab.x = q[0]; W.grab.y = q[1]; W.grab.z = q[2]; UI.drag.plane = at; }
        grabHold(W.grab);
        break;
      }
      const p = pickNear(px, py, 40);
      if (p) {
        undoMark('Grab');
        const sel = R.msel.has(p) ? [...R.msel].filter(q => !isX(q) && !q.dead) : null; // (1.39.2; the owner: "when you select some stuff when you use grab it should group the selected items together": a selected atom brings the whole selection, and each one's molecule)
        const grp = sel && sel.length > 1 ? (OPT.grab.mol ? [...new Set(sel.flatMap(q => q.k === NUC ? grabGroup(q) : [q]))] : sel) : OPT.grab.mol && p.k === NUC ? grabGroup(p) : null;
        W.grab = { p, x: wx, y: wy, s: OPT.grab.s, mol: grp && grp.length > 1 ? grp : null, hist: [] };
        if (p.rad || p.fast) { p.rad = false; p.fast = false; p.KE = 0; p.vx = 0; p.vy = 0; if (W.d3) p.vz = 0; }
        UI.drag = { kind: 'grab' };
        if (W.d3) { const at = [p.x, p.y, p.z], q = s2wPlane(px, py, at); W.grab.x = q[0]; W.grab.y = q[1]; W.grab.z = q[2]; UI.drag.plane = at; } // (3-D: dragged on the plane square to the view through the atom)
      } else UI.drag = { kind: 'pan', x: px, y: py, cx: R.cx, cy: R.cy };
      break;
    }
    case 'pull':
      W.tool = { type: 'pull', active: true, x: wx, y: wy, R: OPT.pull.R, s: OPT.pull.mode === 'pull' ? pullU() : -pullU() };
      if (W.d3) W.tool.z = wz; // (3-D: a ball round the point)
      UI.drag = { kind: 'tool', plane };
      break;
    case 'heat':
      W.tool = { type: 'heat', active: true, x: wx, y: wy, R: OPT.heat.R, T: heatT() };
      if (W.d3) { W.tool.z = wz; W.tool.cone = toolCone3(px, py, OPT.heat.R); } // (3-D: what is seen under the brush, all the way through)
      UI.drag = { kind: 'tool', plane };
      break;
    case 'spark':
      spark(wx, wy, OPT.spark.R, sparkE(), wz);
      UI.drag = { kind: 'none' };
      break;
    case 'magnet': {
      const m = W.d3 ? magnetAt3(px, py) : magnetAt(wx, wy);
      if (m && W.d3) { const at = [m.x, m.y, m.z || 0], q = s2wPlane(px, py, at); UI.drag = { kind: 'magnet', m, ox: m.x - q[0], oy: m.y - q[1], oz: at[2] - q[2], plane: at }; } // (3-D: dragged on the plane facing the camera through it, 1.24)
      else if (m) UI.drag = { kind: 'magnet', m, ox: m.x - wx, oy: m.y - wy };
      else {
        const nm = { x: wx, y: wy, R: OPT.magnet.R, B: magB() };
        if (W.d3) nm.z = wz; // (3-D: a ball, 1.24)
        W.magnets.push(nm);
        log('tool', `Magnet placed: ${magB() >= 0 ? 'N' : 'S'} pole, ${fmtTesla(Math.abs(nm.B))}`);
        UI.drag = { kind: 'magnet', m: nm, ox: 0, oy: 0, oz: 0, plane };
      }
      break;
    }
    case 'fire': case 'light':
      UI.drag = { kind: t, x0: wx, y0: wy, x1: wx, y1: wy, z0: wz, z1: wz, acc: 0, plane, px0: px, py0: py, px1: px, py1: py }; // (px…: 3-D, a click fires from the camera, 1.24)
      break;
    case 'objects': {
      const ob = objAtPx(px, py);
      if (ob) { UI.drag = { kind: 'objmove', ob, lx: wx, ly: wy }; R.objSel = ob; break; }
      const o = OPT.objects, nb = objAdd(o.kind, wx, wy, wx, wy, { f: o.f || 20, V: objV(), Z: o.Z, layers: o.layers, pa: o.pa, ns: o.ns, sd: o.sd, sa: o.sa2 / 2 }); // (pa: a polarizer's axis, 1.27)
      UI.drag = { kind: 'objnew', ob: nb, x0: wx, y0: wy }; R.objSel = nb;
      break;
    }
    case 'erase':
      if (W.d3) eraseHere3(px, py); else eraseHere(wx, wy);
      UI.drag = { kind: 'erase' };
      break;
    case 'measure': {
      // any particle: atoms, nuclei, nucleons, electrons (W.parts), unstable particles (W.exo) and photons and neutrinos
      // in flight (followed through a live stand-in, as they are drawn along their path)
      const mc = pickCycled(px, py), lt = mc && mc.x; // (1.39.1)
      const p = lt ? (lt.kind === 'exo' ? lt.o : measurePt(lt.kind, lt.o)) : mc ? mc.p : pickNear(px, py, 24), m = R.measure || (R.measure = []);
      if (!p) m.length = 0; else { if (m.length >= 3) m.length = 0; if (!m.some(q => q === p || (q._o && q._o === p._o))) m.push(p); }
      UI.drag = { kind: 'none' }; buildToolOpts();
      break;
    }
    case 'inspect': {
      const c = pickCycled(px, py), p = c && c.p, x = c && c.x; // (click again: the next one under it, 1.39.1)
      R.sel = p || null; R.selX = x ? { kind: x.kind, o: x.o, t0: W.rt } : null;
      if (p || x) showTab('inspect', true);
      renderInspect();
      UI.drag = { kind: 'none' };
      break;
    }
    case 'select': {
      const sc = pickCycled(px, py), lx = sc && sc.x, p = sc && sc.p ? sc.p : lx && lx.kind === 'exo' && selectableX(lx.o) ? lx.o : null; // (1.39.1: click again for the next one under it) // (muonic hydrogen and the other exotic atoms in W.exo too, 1.26)
      if (((p && R.msel.has(p)) || (!p && R.oSel.size && R.oSel.has(objAtPx(px, py)))) && !e.shiftKey) { undoMark('Move the selection'); UI.drag = { kind: 'selmove', lx: wx, ly: wy, lz: wz, moved: false, plane }; } // on the selection (a particle or an object in it): drag moves it (Ctrl+Z takes it back: 1.26 sweep, it could not be undone)
      else UI.drag = { kind: 'selbox', x0: wx, y0: wy, x1: wx, y1: wy, px, py, px1: px, py1: py, add: e.shiftKey, hit: p };
      break;
    }
  }
}
/* ------------------------------------------------------------------ selection, copy and paste (the Select tool) */
function selCount() { let n = R.oSel.size; for (const p of R.msel) if (!p.dead) n++; return n; }
function selChanged() { if (UI.tool === 'select') buildToolOpts(); }
function clearSelection() { R.msel.clear(); R.oSel.clear(); selChanged(); }
function selectAll() { R.msel.clear(); for (const p of W.parts) if (!p.dead && selectable(p)) R.msel.add(p); for (const o of W.exo) if (selectableX(o)) R.msel.add(o); if (UI.tool !== 'select') setTool('select'); selChanged(); }
const selectable = (p) => (p.k === NUC || p.k === ELEC || p.k === POS) && !p.beam; // (photons, flying exotics and a collider's beams are not picked up)
/* (1.26) The exotic atoms and nuclei that live in W.exo (muonic hydrogen, (μα)⁺, hypernuclei: placed from the Exotic atoms
   menu and slow), picked by the Select tool as atoms are: moved, deleted, copied and pasted. Select passed them by. */
const selectableX = (o) => !!o && !o.dead && !o.xb && !!XP[o.sp] && !!(XP[o.sp].atom || XP[o.sp].stuck || XP[o.sp].hyp || XP[o.sp].ps); // (positronium too, 1.27)
const isX = (p) => p.sp !== undefined && p.lab !== undefined && p.k === undefined; // (a W.exo member in R.msel)
/* The box, done: everything inside it (and, if asked, the rest of each molecule touched). */
function finishSelBox(d) {
  const tiny = W.d3 ? Math.hypot(d.px1 - d.px, d.py1 - d.py) < 4 : Math.hypot(w2sx(d.x1) - d.px, w2sy(d.y1) - d.py) < 4; // (a click, not a box)
  if (!d.add) { R.msel.clear(); R.oSel.clear(); }
  let picked = [];
  if (tiny) { if (d.hit && (selectableX(d.hit) || (!isX(d.hit) && selectable(d.hit)))) picked = [d.hit]; else { const ob = objAtPx(d.px, d.py); if (ob) { if (d.add && R.oSel.has(ob)) R.oSel.delete(ob); else R.oSel.add(ob); } } }
  else if (W.d3) { // (3-D: the atoms whose centres are drawn inside the box on the screen)
    const x0 = Math.min(d.px, d.px1), x1 = Math.max(d.px, d.px1), y0 = Math.min(d.py, d.py1), y1 = Math.max(d.py, d.py1), o = [0, 0, 0];
    cam3Update();
    for (const p of W.parts) if (!p.dead && selectable(p) && proj3(p.x, p.y, p.z, o) && o[0] >= x0 && o[0] <= x1 && o[1] >= y0 && o[1] <= y1) picked.push(p);
    for (const p of W.exo) if (selectableX(p) && proj3(p.x, p.y, p.z, o) && o[0] >= x0 && o[0] <= x1 && o[1] >= y0 && o[1] <= y1) picked.push(p);
  } else {
    const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
    for (const p of W.parts) if (!p.dead && selectable(p) && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) picked.push(p);
    for (const p of W.exo) if (selectableX(p) && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) picked.push(p);
    for (const ob of W.objs) { const mx = (ob.x0 + ob.x1) / 2, my = (ob.y0 + ob.y1) / 2; if (mx >= x0 && mx <= x1 && my >= y0 && my <= y1) R.oSel.add(ob); } // (placed objects, by their middle: 0.70)
  }
  for (const p of picked) {
    if (d.add && tiny && R.msel.has(p)) { // Shift-click on a selected particle: out it goes (its molecule with it, when molecules are picked whole)
      const g = OPT.select.whole && p.k === NUC && !isX(p) && linked(p) ? molecule(p) : [p];
      for (const a of g) R.msel.delete(a);
      continue;
    }
    R.msel.add(p);
    if (OPT.select.whole && p.k === NUC && !isX(p) && linked(p)) for (const a of molecule(p)) if (!a.dead) R.msel.add(a);
  }
  selChanged();
}
function moveSelection(ddx, ddy, ddz = 0) { // (ddz: 3-D)
  for (const ob of R.oSel) { ob.x0 += ddx; ob.x1 += ddx; ob.y0 += ddy; ob.y1 += ddy; W.dirty++; } // (objects in it go along)
  for (const o of R.msel) if (isX(o) && !o.dead) { o.x += ddx; o.y += ddy; if (W.d3) o.z += ddz; o.x = clamp(o.x, -W.box.w / 2, W.box.w / 2); o.y = clamp(o.y, -W.box.h / 2, W.box.h / 2); if (W.d3) o.z = clamp(o.z, -W.box.d / 2, W.box.d / 2); o.KE = Math.min(o.KE, 0.03); exoSpeed(o); } // (exotic atoms: moved, and stopped as the atoms are, 1.26)
  const g = [...R.msel].filter(a => !a.dead && !isX(a)); if (!g.length) return;
  const skip = R.msel, stuck = crowdedAt(g, 0, 0, skip);
  for (const f of [1, 0.5, 0.25]) {
    if (!stuck && crowdedAt(g, ddx * f, ddy * f, skip, ddz * f)) continue;
    for (const a of g) { a.x += ddx * f; a.y += ddy * f; if (W.d3) { a.z += ddz * f; a.vz = 0; } if (a.rad) { a.rad = false; a.KE = 0; } a.vx = 0; a.vy = 0; if (a.fast) { a.fast = false; updateFast(a); } }
    keepInside(g); W.dirty++; W.spawned++; break;
  }
}
function deleteSelection() {
  if (selCount()) undoMark('Delete the selection'); // (Ctrl+Z puts it back, as a deleted atom: 1.26 sweep)
  let n = 0; for (const p of R.msel) if (!p.dead) { if (isX(p)) { p.dead = true; p.fate = 'deleted'; } else kill(p); n++; } // (an exotic atom in W.exo goes as the Erase tool takes it, 1.26)
  for (const ob of R.oSel) { objRemove(ob); n++; } R.oSel.clear();
  R.msel.clear(); if (R.sel && R.sel.dead) { R.sel = null; renderInspect(); }
  if (n) log('tool', `Deleted ${n.toLocaleString('en-US')} selected particle${n === 1 ? '' : 's'}`);
  selChanged();
}
/* The clipboard: the selected nuclei, atoms, ions and free leptons, relative to their centre, with the bonds among them. */
function copySelection() {
  const xs = [...R.msel].filter(o => isX(o) && selectableX(o)); // (exotic atoms, 1.26: pasted again as made by hand)
  const ps = [...R.msel].filter(p => !p.dead && !isX(p) && selectable(p)), obs = [...R.oSel];
  if (!ps.length && !obs.length && !xs.length && R.selX && R.selX.kind === 'exo' && selectableX(R.selX.o)) xs.push(R.selX.o);
  if (!ps.length && !obs.length && !xs.length && R.sel && !R.sel.dead && selectable(R.sel)) ps.push(R.sel);
  if (!ps.length && !obs.length && !xs.length) return;
  let cx = 0, cy = 0; for (const p of ps.concat(xs)) { cx += p.x; cy += p.y; } for (const ob of obs) { cx += (ob.x0 + ob.x1) / 2; cy += (ob.y0 + ob.y1) / 2; } cx /= ps.length + xs.length + obs.length; cy /= ps.length + xs.length + obs.length;
  let cz = 0; if (W.d3 && ps.length + xs.length) { for (const p of ps.concat(xs)) cz += p.z; cz /= ps.length + xs.length; } // (3-D: the depths too, about their middle)
  const idx = new Map(ps.map((p, i) => [p, i]));
  const parts = ps.map(p => ({ k: p.k, Z: p.Z, N: p.N, ne: p.ne, anti: !!p.anti, mu: !!p.mu, muB: p.muB ? (p.muB.zx ? Object.assign({}, p.muB, { lines: p.muB.lines ? p.muB.lines.map(l => l.slice()) : null, mus: p.muB.mus ? p.muB.mus.map(u => Object.assign({}, u)) : undefined }) : true) : false, dx: p.x - cx, dy: p.y - cy, dz: W.d3 ? p.z - cz : 0, rd: p.k === NUC ? p.rd : 0.15, el: p.el })); // (mu, muB: muonium pasted as hydrogen and a muonic atom as a plain one, 1.26)
  const bonds = [];
  for (const p of ps) for (const bd of p.bonds) { const i = idx.get(bd.a), j = idx.get(bd.b); if (i !== undefined && j !== undefined && bd.a === p) bonds.push([i, j, bd.order]); }
  // working parts (transistors, gates, memory cells) whose atoms are all in the selection go with it, wired and in the
  // state they are in; a gate fed by another copied gate stays fed by its copy
  const whole = W.chips.filter(ch => ch.ps.every(p => idx.has(p)));
  const chips = whole.map(ch => ({ key: ch.key, at: ch.ps.map(p => idx.get(p)), v: { ...ch.v }, nfg: ch.nfg, drive: ch.drive ? { ...ch.drive } : null,
    label: ch.label, broken: ch.broken, nb0: ch.nb0, q0: ch.q0 ? ch.q0.slice() : null, inFrom: ch.inFrom ? whole.indexOf(ch.inFrom) : -1 }));
  const partial = W.chips.filter(ch => !whole.includes(ch) && ch.ps.some(p => idx.has(p))).length;
  const objs = obs.map(ob => { const o = objToJSON(ob); o.x0 -= cx; o.x1 -= cx; o.y0 -= cy; o.y1 -= cy; return o; }); // (placed objects, relative to the centre: 0.70)
  const exo = xs.map(o => ({ sp: o.sp, dx: o.x - cx, dy: o.y - cy, dz: W.d3 ? o.z - cz : 0, m: RP.res && XP[o.sp].res ? o.m : undefined })); // (m: a resonance keeps its own mass, Realistic particles 5, 1.27)
  UI.clip = { parts, bonds, chips, objs, exo, at: W.rt };
  log('tool', `Copied ${(parts.length + exo.length).toLocaleString('en-US')} particle${parts.length + exo.length === 1 ? '' : 's'}${bonds.length ? ` and ${bonds.length.toLocaleString('en-US')} bond${bonds.length === 1 ? '' : 's'}` : ''}${chips.length ? `, with ${chips.length} working part${chips.length === 1 ? '' : 's'}` : ''}${partial ? ` (${partial} part${partial === 1 ? ' is' : 's are'} only partly selected: those atoms paste as plain atoms)` : ''}`);
  selChanged();
}
/* Ctrl+V picks the copy up: it follows the pointer as a ghost until a click puts it down (onDown), so it lands exactly
   where it is wanted; Escape or another tool puts it away. */
function armPaste() {
  if (!UI.clip || !(UI.clip.parts.length || (UI.clip.exo && UI.clip.exo.length))) return;
  if (UI.tool !== 'select') setTool('select');
  UI.pasting = true;
  const m = UI.mouse, inside = m && m[0] >= 0 && m[1] >= 0 && m[0] <= R.w && m[1] <= R.h, [wx, wy] = inside ? s2w(m[0], m[1]) : [R.cx, R.cy];
  R.ghost = { clip: UI.clip, x: wx, y: wy };
  buildToolOpts();
}
function cancelPaste() { UI.pasting = false; R.ghost = null; if (UI.tool === 'select') buildToolOpts(); }
/* Paste at a point (the pointer, or the middle of the view): the copies are nudged to a clear spot nearby if they would land
   on something, given one thermal velocity as a group, and become the selection (so they can be moved or pasted again). */
function pasteClip(wx, wy, wz = 0) { // (wz: 3-D)
  const c = UI.clip; if (!c || (!c.parts.length && !(c.objs && c.objs.length) && !(c.exo && c.exo.length))) return;
  if (wx === undefined) { const m = UI.mouse, inside = m && m[0] >= 0 && m[1] >= 0 && m[0] <= R.w && m[1] <= R.h; if (W.d3) [wx, wy, wz] = inside ? ptr3(m[0], m[1]) : s2w3(R.w / 2, R.h / 2); else [wx, wy] = inside ? s2w(m[0], m[1]) : [R.cx, R.cy]; }
  if (W.d3 && c.objs && c.objs.length) { log('tool', 'Paste: placed objects are not in 3-D yet'); if (!c.parts.length) return; }
  const madeObj = (W.d3 ? [] : c.objs || []).map(o => objFromJSON(Object.assign({}, o, { x0: o.x0 + wx, x1: o.x1 + wx, y0: o.y0 + wy, y1: o.y1 + wy }))).filter(Boolean);
  for (const ob of madeObj) W.objs.push(ob); if (madeObj.length) { W.dirty++; R.oSel.clear(); for (const ob of madeObj) R.oSel.add(ob); }
  const pasteX = () => (c.exo || []).filter(q => XP[q.sp] && W.exo.length < MAX_EXO).map(q => { const u = rdir(); return addExo(q.sp, clamp(wx + q.dx, -W.box.w / 2, W.box.w / 2), clamp(wy + q.dy, -W.box.h / 2, W.box.h / 2), 0.03, u[0], u[1], q.m || resPlaceMass(q.sp), W.d3 ? clamp(wz + (q.dz || 0), -W.box.d / 2, W.box.d / 2) : 0, u[2] || 0); }); // (exotic atoms, made again as by hand: nearly at rest, 1.26)
  if (!c.parts.length) { const mx = pasteX(); if (mx.length) { R.msel.clear(); for (const o of mx) R.msel.add(o); if (UI.tool !== 'select') setTool('select'); } log('tool', mx.length ? `Pasted ${mx.length} particle${mx.length === 1 ? '' : 's'}` : `Pasted ${madeObj.length} object${madeObj.length === 1 ? '' : 's'}`); selChanged(); return; }
  if (W.parts.length + c.parts.length > MAX_PARTS) { log('tool', `Paste: no room for ${c.parts.length.toLocaleString('en-US')} more particles (the limit is ${MAX_PARTS.toLocaleString('en-US')}; Settings → Max particles)`); return; }
  const zOf = (q) => (W.d3 ? wz + (q.dz || 0) : 0); // (3-D: at the depth pasted at; a copy from a flat world goes in flat, at that depth)
  const made = c.parts.map(q => q.k === NUC ? (q.mu && q.Z === 1 && q.N === 0 ? addMuonium(wx + q.dx, wy + q.dy, 0, 1, 0, q.ne, zOf(q)) : addNuc(q.Z, q.N, q.ne, wx + q.dx, wy + q.dy, 0, 0, q.anti, zOf(q))) : addLepton(q.k, wx + q.dx, wy + q.dy, 0, 0, zOf(q)));
  c.parts.forEach((q, i) => { const p = made[i]; if (q.muB && p && p.Z >= 2) { const Eb = q.muB.zx ? q.muB.Eb : MU_EB(p.Z) * MEV; p.muB = q.muB.zx ? Object.assign({}, q.muB, { lines: q.muB.lines ? q.muB.lines.map(l => l.slice()) : null, mus: q.muB.mus ? q.muB.mus.map(u => Object.assign({}, u)) : undefined }) : { m: MU_M * MEV - Eb, Eb }; p.m = atomMass(p); p.im = 1 / p.m; if (q.muB.zx) refresh(p); (W.muBound || (W.muBound = [])).push(p); } }); // (an exotic atom of the realistic-particle switch keeps what it is, 1.27) // (a muonic atom's copy keeps its muon, made again: 1.26)
  for (const [i, j, o] of c.bonds) if (made[i] && made[j]) addBond(made[i], made[j], o);
  // a clear spot near the pointer (as the Place tool finds one); none within a few radii of the group: nothing is pasted,
  // rather than copies landing on top of what is there (which would fly apart hot)
  keepInside(made);
  let r = 0; for (const q of c.parts) r = Math.max(r, Math.hypot(q.dx, q.dy));
  if (!placeClear(made, Math.max(8, 2 * r + 4))) {
    for (const p of made) kill(p);
    log('tool', `Paste: no clear spot for ${made.length.toLocaleString('en-US')} particle${made.length === 1 ? '' : 's'} near the pointer; try an emptier place, or the Erase tool first`);
    return;
  }
  let mt = 0; for (const p of made) mt += p.m;
  const [vx, vy, vz] = thermalV(mt, W.T);
  for (const p of made) { p.vx = vx; p.vy = vy; p.ox = p.x; p.oy = p.y; if (W.d3) { p.vz = vz; p.oz = p.z; } updateFast(p); }
  W.dirty++;
  const nch = c.chips ? c.chips.length : 0;
  if (nch) { // the copied working parts, wired up on the new atoms and set as they were
    const mk = c.chips.map(q => { const ch = chipAdd(q.key, q.at.map(i => made[i])); if (!ch) return null;
      ch.v = { ...q.v }; if (q.nfg !== undefined) ch.nfg = q.nfg; if (q.drive) ch.drive = { ...q.drive };
      ch.label = q.label ? q.label + ' (copy)' : ''; ch.broken = q.broken; if (q.nb0 !== undefined) ch.nb0 = q.nb0; if (q.q0) ch.q0 = q.q0.slice(); return ch; });
    c.chips.forEach((q, k) => { if (mk[k] && q.inFrom >= 0) mk[k].inFrom = mk[q.inFrom]; });
  }
  const mx = pasteX();
  R.msel.clear(); for (const p of made.concat(mx)) R.msel.add(p);
  if (UI.tool !== 'select') setTool('select');
  log('tool', `Pasted ${(made.length + mx.length).toLocaleString('en-US')} particle${made.length + mx.length === 1 ? '' : 's'}${nch ? `, with ${nch} working part${nch === 1 ? '' : 's'}` : ''}`);
  selChanged();
}
/* The particle under the pointer, or failing that the nearest one within maxPx: hot atoms move several
   pixels per frame, so an exact hit is hard. */
/* What a whole-molecule grab takes: the molecule, and the ions held to it ionically (opposite charges in contact, as
   the Ionic view draws them), and theirs in turn: a salt crystal comes along whole. */
function grabGroup(p) {
  const rOf = (q) => (q.ionic && q.ionR > 0 ? q.ionR : q.rd), seen = new Set(), out = [];
  const add = (q) => { for (const m of molecule(q)) if (!seen.has(m)) { seen.add(m); out.push(m); } };
  add(p);
  const ions = W.parts.filter(q => !q.dead && q.k === NUC && q.ne > 0 && Math.abs(q.q) >= 1); // (the ions, looked through directly: the neighbour grid may not be built yet)
  if (!ions.length) return out;
  for (let i = 0; i < out.length && out.length < 4000; i++) {
    const a = out[i]; if (a.dead || a.k !== NUC || a.ne <= 0 || Math.abs(a.q) < 1) continue;
    for (const b of ions) {
      if (seen.has(b) || a.q * b.q >= 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y; if (Math.abs(dx) > 8 || Math.abs(dy) > 8) continue;
      if (Math.hypot(dx, dy) < 1.3 * (rOf(a) + rOf(b))) add(b);
    }
  }
  return out;
}
/* (1.39.1 item 109; the owner: "if there's something on another layer you can click it multiple times to access it. for
   example i can't click this jpsi") Everything under the pointer, top first: an unstable particle or a photon drawn within
   9 px (small, drawn over the atoms: the J/ψ over two nuclei lost to them, as atoms were looked for first), then atoms,
   nuclei and electrons (3-D: nearest the camera first), then particles and light a little further off. Each entry
   { p } (W.parts) or { x: { kind, o } } (W.exo, flights, rays). pickCycled: a click again on the same spot, soon, takes the
   next one down, round and round, and says "2 of 3". */
function pickStack(px, py, onlyParts) {
  const lt = [], ps = [];
  if (W.d3) {
    cam3Update(); const P = [0, 0, 0];
    if (!onlyParts) { const near = (o, kind) => { const h = lightHead3(o, kind); if (!h || !proj3(h[0], h[1], h[2], P)) return; const d = Math.hypot(P[0] - px, P[1] - py); if (d < 14) lt.push({ d, x: { kind, o } }); };
      for (const o of W.exo) if (!o.dead && !o.xb) near(o, 'exo'); for (const f of W.flights) near(f, 'flight'); for (const r of W.rays) if (!r.landed) near(r, 'ray'); }
    for (const p of W.parts) {
      if (p.dead || !proj3(p.x, p.y, p.z, P)) continue;
      const sc = C3.F / P[2], r = p.k === NUC ? Math.max(p.Z === 0 ? 2.2 : 2.4, Math.max(rd3(p), 0.2) * sc) : Math.max(1.8, 0.15 * sc), d = Math.hypot(P[0] - px, P[1] - py);
      if (d <= r + 4) ps.push({ d: P[2], p });
    }
  } else {
    const [wx, wy] = s2w(px, py);
    if (!onlyParts) { const near = (o, kind) => { const h = lightHead(o, kind); if (!h) return; const d = Math.hypot((h[0] - wx) * R.s, (h[1] - wy) * R.s); if (d < 14) lt.push({ d, x: { kind, o } }); };
      for (const o of W.exo) if (!o.dead && !o.xb) near(o, 'exo'); for (const f of W.flights) near(f, 'flight'); for (const r of W.rays) if (!r.landed) near(r, 'ray'); }
    for (const p of W.parts) {
      if (p.dead) continue;
      const rr = (p.k === NUC ? Math.max(p.rd, 0.2) : 0.15) * R.s + 10, d = Math.hypot((p.x - wx) * R.s, (p.y - wy) * R.s);
      if (d < rr) ps.push({ d, p });
    }
  }
  const by = (a, b) => a.d - b.d; lt.sort(by); ps.sort(by);
  return [...lt.filter(c => c.d < 9), ...ps, ...lt.filter(c => c.d >= 9)].map(c => c.p ? { p: c.p } : { x: c.x });
}
const PICKC = { px: -99, py: -99, t: 0, o: null };
function pickCycled(px, py, onlyParts) {
  const st = pickStack(px, py, onlyParts), now = performance.now();
  if (!st.length) { PICKC.o = null; return null; }
  const obj = (c) => c.p || c.x.o;
  let i = 0;
  if (PICKC.o && Math.hypot(PICKC.px - px, PICKC.py - py) < 6 && now - PICKC.t < 6000) { const k = st.findIndex(c => obj(c) === PICKC.o); if (k >= 0) i = (k + 1) % st.length; }
  Object.assign(PICKC, { px, py, t: now, o: obj(st[i]) });
  if (st.length > 1) { const tip = $('tip'); if (tip) { tip.innerHTML = `<div class="t2">${i + 1} of ${st.length} here: click again for the next</div>`; tip.hidden = false; tip.style.left = Math.max(4, Math.min(px + 14, R.w - tip.offsetWidth - 6)) + 'px'; tip.style.top = Math.max(4, py - 30) + 'px'; PICKC.tipT = now; } }
  return st[i];
}
function pickNear(px, py, maxPx) {
  if (W.d3) return pick3(px, py, maxPx);
  const hit = pickAt(px, py, 10);
  if (hit) return hit;
  let best = null, bd = maxPx * maxPx;
  for (const p of W.parts) {
    if (p.dead) continue;
    const dx = w2sx(p.x) - px, dy = w2sy(p.y) - py, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = p; }
  }
  return best;
}
function eraseHere(wx, wy) {
  const r = OPT.erase.R;
  const n = eraseAt(wx, wy, r);
  for (let i = W.magnets.length - 1; i >= 0; i--) if (Math.hypot(W.magnets[i].x - wx, W.magnets[i].y - wy) < W.magnets[i].R) W.magnets.splice(i, 1);
  for (let i = W.sources.length - 1; i >= 0; i--) if (Math.hypot(W.sources[i].x - wx, W.sources[i].y - wy) < r + 1.5) W.sources.splice(i, 1);
  for (let i = W.lasers.length - 1; i >= 0; i--) if (Math.hypot(W.lasers[i].x0 - wx, W.lasers[i].y0 - wy) < r + 1.5) W.lasers.splice(i, 1);
  for (let i = W.objs.length - 1; i >= 0; i--) if (objDist(W.objs[i], wx, wy) < r + 0.5) { W.objs.splice(i, 1); W.dirty++; }
  if (R.sel && R.sel.dead) R.sel = null;
  return n;
}
/* (3-D) Erase what is seen under the brush, all the way through. */
function eraseHere3(px, py) {
  const reach = { cone: toolCone3(px, py, OPT.erase.R) }; let n = 0;
  for (const p of W.parts) if (!p.dead && inTool3(reach, p.x, p.y, p.z)) { kill(p); n++; }
  for (const o of W.exo) if (!o.dead && !o.xb && inTool3(reach, o.x, o.y, o.z || 0)) { o.dead = true; o.fate = 'erased'; n++; } // (unstable particles and muonic hydrogen, in W.exo, 1.26 bug fix)
  for (let i = W.magnets.length - 1; i >= 0; i--) { const m = W.magnets[i]; if (inTool3(reach, m.x, m.y, m.z || 0)) W.magnets.splice(i, 1); } // (magnets too, 1.24)
  const r1 = { cone: toolCone3(px, py, OPT.erase.R + 1.5) }; // (lasers left on, at their housing (drawLasers3), as the flat Erase takes them: it left them on in 3-D, 1.26 sweep)
  for (let i = W.lasers.length - 1; i >= 0; i--) { const L = W.lasers[i]; if (inTool3(r1, L.x0, L.y0, L.z0 || 0)) W.lasers.splice(i, 1); }
  if (R.sel && R.sel.dead) R.sel = null;
  return n;
}
function onMove(e) {
  const [px, py] = evPos(e);
  if (UI.pointers.has(e.pointerId)) UI.pointers.set(e.pointerId, { x: px, y: py });
  UI.mouse = [px, py];
  const d = UI.drag;
  let [wx, wy] = s2w(px, py), wz = 0;
  if (W.d3) [wx, wy, wz] = d && d.plane ? s2wPlane(px, py, d.plane) : UI.tool === 'heat' || UI.tool === 'erase' || d ? s2w3(px, py) : ptr3(px, py); // (3-D: as onDown, a drag on its plane)
  if (UI.pasting && R.ghost) { R.ghost.x = wx; R.ghost.y = wy; }
  lpMove(e, px, py);
  if (d && d.kind === 'pinch' && UI.pointers.size >= 2) {
    const [a, b] = [...UI.pointers.values()];
    const dd = Math.hypot(a.x - b.x, a.y - b.y);
    const s = clamp(d.s0 * dd / Math.max(10, d.d0), 0.01, zoomMax());
    const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    if (W.d3 && d.dist0) { const c = R.cam3; c.dist = clamp(d.dist0 * Math.max(10, d.d0) / Math.max(10, dd), cam3Min(), 1e6); c.yaw = d.yaw0 - (mid[0] - d.mid[0]) * 0.008 * orbitK(); c.pitch = clamp(d.pitch0 + (mid[1] - d.mid[1]) * 0.008 * orbitK(), -CAM3_PITCH, CAM3_PITCH); return; }
    // keep the world point under the initial midpoint under the current midpoint
    const wmx = (d.mid[0] - R.w / 2) / d.s0 + d.c0[0], wmy = d.c0[1] - (d.mid[1] - R.h / 2) / d.s0;
    R.s = s; R.cx = wmx - (mid[0] - R.w / 2) / s; R.cy = wmy + (mid[1] - R.h / 2) / s;
    return;
  }
  if (d) {
    switch (d.kind) {
      case 'orbit': cam3Orbit((px - d.lx) * orbitK(), (py - d.ly) * orbitK()); d.lx = px; d.ly = py; break; // (3-D; Settings → 3-D: speed and direction)
      case 'pan': if (W.d3) { const lx = d.lx === undefined ? d.x : d.lx, ly = d.ly === undefined ? d.y : d.ly; cam3Pan(px - lx, py - ly); d.lx = px; d.ly = py; if (Math.hypot(px - d.x, py - d.y) >= 6) R.follow = null; break; }
        R.cx = d.cx - (px - d.x) / R.s; R.cy = d.cy + (py - d.y) / R.s; if (Math.hypot(px - d.x, py - d.y) >= 6) R.follow = null; break;
      case 'spray': {
        const sp = UI.spec || SPEC_P, gap = Math.max(1.4, specSize(sp) * 2.2);
        if (W.d3 ? Math.hypot(wx - d.lx, wy - d.ly, wz - d.lz) >= gap : Math.hypot(wx - d.lx, wy - d.ly) >= gap) { placeSpec(sp, wx, wy, 1, wz); d.lx = wx; d.ly = wy; d.lz = wz; }
        break;
      }
      case 'grab':
        if (W.grab) {
          if (!UI.running && W.grab.p && !W.grab.p.dead) {
            // paused: move the atoms directly, but never into another atom (that would go off on resume)
            const ddx = wx - W.grab.x, ddy = wy - W.grab.y, ddz = W.d3 ? wz - W.grab.z : 0, g = (W.grab.mol || [W.grab.p]).filter(a => !a.dead), skip = new Set(g);
            const stuck = crowdedAt(g, 0, 0, skip); // already touching something: let it be pulled clear
            for (const f of [1, 0.5, 0.25]) {
              if (!stuck && crowdedAt(g, ddx * f, ddy * f, skip, ddz * f)) continue;
              for (const a of g) { a.x += ddx * f; a.y += ddy * f; a.vx = 0; a.vy = 0; if (W.d3) { a.z += ddz * f; a.vz = 0; } }
              keepInside(g); W.dirty++; break;
            }
          }
          W.grab.x = wx; W.grab.y = wy; if (W.d3) W.grab.z = wz;
          grabNote(W.grab, e.timeStamp);
          if (W.grab.exo) grabHold(W.grab);
        }
        break;
      case 'tool': if (W.tool) { W.tool.x = wx; W.tool.y = wy; if (W.d3) { W.tool.z = wz; if (W.tool.type === 'heat') W.tool.cone = toolCone3(px, py, W.tool.R); } } break;
      case 'magnet': d.m.x = wx + d.ox; d.m.y = wy + d.oy; if (W.d3) d.m.z = wz + (d.oz || 0); break;
      case 'objnew': d.ob.x1 = wx; d.ob.y1 = wy; W.dirty++; break;
      case 'objmove': { const dx = wx - d.lx, dy = wy - d.ly; d.ob.x0 += dx; d.ob.x1 += dx; d.ob.y0 += dy; d.ob.y1 += dy; d.lx = wx; d.ly = wy; W.dirty++; break; }
      case 'fire': case 'light': d.x1 = wx; d.y1 = wy; d.z1 = wz; d.px1 = px; d.py1 = py; break;
      case 'erase': if (W.d3) eraseHere3(px, py); else eraseHere(wx, wy); break;
      case 'selbox': d.x1 = wx; d.y1 = wy; d.px1 = px; d.py1 = py; break;
      case 'fillbox': d.x1 = wx; d.y1 = wy; d.z1 = wz; d.px1 = px; d.py1 = py; break;
      case 'selmove': moveSelection(wx - d.lx, wy - d.ly, wz - d.lz); d.lx = wx; d.ly = wy; d.lz = wz; d.moved = true; break;
    }
  } else if (!QM.open) { updateHover(px, py, wx, wy); R.objHover = W.objs.length && !R.hover ? objAtPx(px, py) : null; }
  const b = brushFor(UI.tool);
  R.overlay = b ? { x: wx, y: wy, z: wz, brush: b.r, color: b.c } : null;
  if (UI.tool === 'magnet' && !d) R.overlay = { x: wx, y: wy, z: wz, ghostMagnet: { R: OPT.magnet.R, B: magB() } };
  if (d && (d.kind === 'fire' || d.kind === 'light')) R.overlay = W.d3 && click3(d) ? over3(px, py, d.kind) : { aim: aimOverlay(d) };
  else if (W.d3 && !d && !QM.open) { const o3 = over3(px, py, UI.tool); if (o3) R.overlay = o3; }
  else if (W.d3 && d && d.kind === 'spray') R.overlay = { place3: { x: wx, y: wy, z: wz, at: null, spec: UI.spec || SPEC_P } };
  if (d && (d.kind === 'selbox' || (d.kind === 'fillbox' && Math.hypot(d.px1 - d.px, d.py1 - d.py) > 6))) R.overlay = { box: [d.x0, d.y0, d.x1, d.y1], box3: [d.px, d.py, px, py] };
}
/* (3-D, 1.24) What the pointer shows with no drag: Place, the placing plane and a ghost where the item would go (against
   the surface of the atom under the pointer, or on the plane); Fire, a crosshair from the camera (and a ring on the
   atom it would go straight at); pasting, the plane. A drag shorter than 6 px is a click (click3). */
function click3(d) { return d.px0 === undefined || Math.hypot(d.px1 - d.px0, d.py1 - d.py0) < 6; }
function over3(px, py, t) {
  if (UI.pasting) return { plane3: true };
  if (t === 'place') { const sp = UI.spec || SPEC_P, [x, y, z, at] = place3At(px, py, sp); return { place3: { x, y, z, at, spec: sp } }; }
  if (t === 'light') { const p = pick3(px, py, 0), at = p && p.k === NUC && p.Z > 0 ? p : null, w = wavelengthText(lightE()); return { fire3: { px: [px, py], at, text: `${w.lam}  ${w.band}${at ? '  → ' + speciesLabel(at) : ''}` } }; }
  if (t === 'fire') { const p = pick3(px, py, 0), at = p && p.k === NUC && p.Z > 0 ? p : null, sp = fireSpecNow() || SPEC_P; return { fire3: { px: [px, py], at, text: `${specLabel(sp)}  ${fmtE(fireKE3())}${at ? '  → ' + speciesLabel(at) : ''}` } }; }
  return null;
}
function aimOverlay(d) {
  const L = Math.hypot(d.x1 - d.x0, d.y1 - d.y0);
  if (d.kind === 'fire') {
    const sp = fireSpecNow() || SPEC_P;
    if (W.d3) { const [ux, uy, uz] = fireDir3(d); return { x0: d.x0, y0: d.y0, z0: d.z0, x1: d.x0 + 3 * ux, y1: d.y0 + 3 * uy, z1: d.z0 + 3 * uz, text: `${specLabel(sp)}  ${fmtE(fireKE3())}` }; }
    return { x0: d.x0, y0: d.y0, x1: L > 0.3 ? d.x1 : d.x0 + 3, y1: L > 0.3 ? d.y1 : d.y0, text: `${specLabel(sp)}  ${fmtE(fireKE())}${OPT.fire.source ? '  (beam source)' : ''}` };
  }
  const w = wavelengthText(lightE());
  return { x0: d.x0, y0: d.y0, x1: L > 0.3 ? d.x1 : d.x0 + 3, y1: L > 0.3 ? d.y1 : d.y0, text: `${w.lam}  ${w.band}`, color: lightSwatch(lightE()) };
}
function endToolAction() {
  const d = UI.drag;
  if (d && d.kind === 'selbox') { finishSelBox(d); R.overlay = null; }
  if (d && d.kind === 'fillbox') { R.overlay = null; const whole = Math.hypot(d.px1 - d.px, d.py1 - d.py) <= 6, hw = W.box.w / 2, hh = W.box.h / 2, hd = W.d3 ? W.box.d / 2 : 0, f = W.d3 ? (cam3Update(), [Math.abs(C3.fx), Math.abs(C3.fy), Math.abs(C3.fz)]) : [0, 0, 1], along = f.indexOf(Math.max(f[0], f[1], f[2])); // (3-D: the rectangle drawn, through the whole box in the direction most nearly looked along)
    const all = (k, a, b) => whole || (W.d3 && (k === along || Math.abs(a - b) < 1)), X = all(0, d.x0, d.x1), Y = all(1, d.y0, d.y1), Z = all(2, d.z0, d.z1);
    fillLattice(d.sp, X ? -hw : d.x0, Y ? -hh : d.y0, X ? hw : d.x1, Y ? hh : d.y1, Z ? -hd : d.z0, Z ? hd : d.z1); }
  if (d && d.kind === 'objnew') { // a click: one of a usual size, upright (a prism turned for light from the left); a drag: as drawn
    const ob = d.ob;
    if (objLen(ob) < 1.5) {
      const L = ob.kind === 'prism' ? 10 : ob.kind === 'lens' ? 16 : ob.kind === 'plates' ? 24 : 14, a = ob.kind === 'prism' ? -24 * Math.PI / 180 : ob.kind === 'plates' ? 0 : Math.PI / 2;
      ob.x0 = d.x0 - Math.cos(a) * L / 2; ob.y0 = d.y0 - Math.sin(a) * L / 2; ob.x1 = d.x0 + Math.cos(a) * L / 2; ob.y1 = d.y0 + Math.sin(a) * L / 2;
      if (ob.kind === 'plates') { ob.y0 -= ob.gap / 2; ob.y1 -= ob.gap / 2; }
    }
    W.dirty++; log('tool', `${objText(ob)} placed`); buildToolOpts();
  }
  if (d && d.kind === 'light' && OPT.light.mount && W.d3) { // (3-D: a laser along the aim, 1.24)
    const a = light3Aim(d);
    if (a) { if (W.lasers.length >= 12) W.lasers.shift(); W.lasers.push({ x0: a.o[0], y0: a.o[1], z0: a.o[2], ux: a.u[0], uy: a.u[1], uz: a.u[2], E: lightE(), rate: OPT.light.rate, acc: 0, pol: OPT.light.pol }); log('tool', `Laser on: ${wavelengthText(lightE()).lam}, ${OPT.light.rate} photons/s`); buildToolOpts(); }
  } else if (d && d.kind === 'light' && OPT.light.mount) {
    let ux = d.x1 - d.x0, uy = d.y1 - d.y0; const L = Math.hypot(ux, uy);
    if (L < 0.3) { ux = 1; uy = 0; } else { ux /= L; uy /= L; }
    if (W.lasers.length >= 12) W.lasers.shift();
    W.lasers.push({ x0: d.x0, y0: d.y0, ux, uy, E: lightE(), rate: OPT.light.rate, acc: 0, pol: OPT.light.pol }); // (pol: used with Photon polarization on, 1.27)
    log('tool', `Laser on: ${wavelengthText(lightE()).lam}, ${OPT.light.rate} photons/s`); buildToolOpts();
  }
  if (d && d.kind === 'fire' && W.d3) { // (3-D: a click fires from the camera toward the pointer, straight at an atom under it (1.24, the owner's choice); a drag, along the drag in the plane square to the view)
    const sp = fireSpecNow() || SPEC_P, KE = fireKE3();
    if (fireOK3(sp)) {
      if (click3(d)) {
        const f = fire3From(d.px0, d.py0);
        if (!f) log('tool', 'Fire: the line of sight misses the box; aim into it');
        else { fireSpec(sp, f.o[0], f.o[1], f.u[0], f.u[1], KE, false, f.o[2], f.u[2]); log('tool', `Fired ${specLabel(sp)} at ${fmtE(KE)}${f.at ? ` at ${speciesLabel(f.at)}` : ' from the camera'}`); }
      } else { const [ux, uy, uz] = fireDir3(d); fireSpec(sp, d.x0, d.y0, ux, uy, KE, false, d.z0, uz); log('tool', `Fired ${specLabel(sp)} at ${fmtE(KE)}`); }
    }
  } else if (d && d.kind === 'fire') {
    let ux = d.x1 - d.x0, uy = d.y1 - d.y0; const L = Math.hypot(ux, uy);
    if (L < 0.3) { ux = 1; uy = 0; } else { ux /= L; uy /= L; }
    const sp = fireSpecNow() || SPEC_P, KE = fireKE();
    if (OPT.fire.source) {
      W.sources.push({ x: d.x0, y: d.y0, ux, uy, spec: sp, KE, rate: OPT.fire.rate / 10, acc: 0 });
      log('tool', `Beam source: ${specLabel(sp)} at ${fmtE(KE)}, ${OPT.fire.rate} per 100 fs`);
    } else {
      fireSpec(sp, d.x0, d.y0, ux, uy, KE);
      log('tool', `Fired ${specLabel(sp)} at ${fmtE(KE)}`);
    }
  }
  if (W.tool) W.tool.active = false;
  W.grab = null;
  UI.drag = null;
  if (R.overlay && R.overlay.aim) R.overlay = null;
}
/* (3-D) Fire: the direction of the drag (it stays in the plane square to the view), or with none, the screen's right;
   the energy (electrons and positrons below where flight in radiation mode starts: that flight is flat); every
   projectile works in 3-D (1.25: neutrons, and atoms and nuclei at any energy; antimatter since 1.29). */
function fireDir3(d) {
  let ux = d.x1 - d.x0, uy = d.y1 - d.y0, uz = d.z1 - d.z0; const L = Math.sqrt(ux * ux + uy * uy + uz * uz);
  if (L < 0.3) { cam3Update(); return [C3.rx, C3.ry, C3.rz]; }
  return [ux / L, uy / L, uz / L];
}
function fireKE3() { return fireKE(); } // (every projectile at any energy: light, neutrinos and unstable particles since 1.24; atoms, nuclei and neutrons since 1.25, as atoms fly in 3-D and meet nuclei there; electrons and positrons since the 1.26 sweep: they were held below 950 eV, flat radiation flight's threshold, but since bug fix 14 after 1.25 a lepton past 25 keV flies in 3-D)
function fireOK3(sp) { if (spec3dOK(sp)) return true; log('tool', `${specLabel(sp)}: ${not3d()} (Fire)`); return false; }
/* Grab, Strong and Very strong: it keeps up with the mouse in real time, whatever the speed setting or slow motion.
   The spring may draw the atoms along faster (vcap: the gap closed in about 0.12 s of watching, up to the strength's
   limit), and where simulated time crawls (slow motion, a heavy world) the hand itself carries what it holds toward
   the cursor between frames, as it does while paused: moved, not thrown (their own velocities are kept), and never
   into another atom. A single atom carried off its molecule tears its bonds, as a hand would. Gentle is the spring
   alone, as before. */
function grabTick(realDt) {
  const g = W.grab; if (g && g.exo) { grabHold(g); return; }
  if (!g || !g.p || g.p.dead) return;
  const gz = W.d3 && g.z !== undefined ? g.z - g.p.z : 0;
  const rate = Math.max(1e-12, UI.adv || W.simPerFrame) * 60, gx = g.x - g.p.x, gy = g.y - g.p.y, dist = W.d3 ? Math.hypot(gx, gy, gz) : Math.hypot(gx, gy); // (rate: simulated time per second of watching)
  g.vcap = clamp(dist / (0.12 * rate), GRAB_V, GRAB_VMAX[g.s] || GRAB_V);
  if (g.s === 'gentle' || dist < 0.5) return;
  const f = 1 - Math.exp(-Math.min(0.1, realDt) / 0.05), ddx = gx * f, ddy = gy * f, ddz = gz * f;
  const grp = (g.mol || [g.p]).filter(a => !a.dead), skip = new Set(grp), stuck = crowdedAt(grp, 0, 0, skip);
  const L = W.d3 ? Math.hypot(ddx, ddy, ddz) : Math.hypot(ddx, ddy);
  for (const k of [1, 0.5, 0.25, 0.6 / L, 0.25 / L]) { // (in a crowd, a smaller step slips between the neighbours)
    if (!(k > 0 && k <= 1) || (!stuck && crowdedAt(grp, ddx * k, ddy * k, skip, ddz * k))) continue;
    for (const a of grp) { a.x += ddx * k; a.y += ddy * k; if (ddz) a.z += ddz * k; }
    keepInside(grp); W.dirty++; break;
  }
}
/* Let go: with Strong or Very strong, what was held keeps its own jiggle but not the speed it was being drawn at (no
   flinging it across the box at tens of km/s). */
function grabRelease(g, tUp) {
  if (!g) return;
  const th = UI.running ? grabThrow(g, tUp) : null; // (1.28.1, the owner: "if you try to throw a particle it doesn't travel any further than where you let go")
  if (g.exo) { const o = g.exo; if (o.dead) return; const v = th ? Math.hypot(th[0], th[1], th[2]) : 0; exoSetVel(o, th || [0, 0, 0], v); return; }
  if (!g.p) return;
  const as = (g.mol || [g.p]).filter(a => !a.dead && !a.rad); let m = 0, px = 0, py = 0, pz = 0;
  for (const a of as) { m += a.m; px += a.m * a.vx; py += a.m * a.vy; if (W.d3) pz += a.m * a.vz; }
  if (!(m > 0)) return;
  const vx = px / m, vy = py / m, vz = pz / m;
  if (th) { for (const a of as) { a.vx += th[0] - vx; a.vy += th[1] - vy; if (W.d3) a.vz += th[2] - vz; updateFast(a); } return; } // (thrown: its centre of mass at the pointer's speed, each atom's own jiggle kept)
  if (g.s === 'gentle' || !UI.running) return;
  if ((W.d3 ? Math.hypot(vx, vy, vz) : Math.hypot(vx, vy)) <= GRAB_V) return;
  for (const a of as) { a.vx -= vx; a.vy -= vy; if (W.d3) a.vz -= vz; updateFast(a); }
}
/* Throwing (1.28.1): the pointer's path while held, as [simulated time, real time, x, y, z]; let go while it moves and
   what was held leaves at the pointer's speed in the world (its last 0.15 s of pointer-event time against the
   simulated time that went by), up to the Grab strength's top speed (GRAB_VMAX: 3, 30, 100 km/s). A pointer that had
   stopped (nothing in its last 80 ms, or one and a half of its notes' spacing in slow frames) throws nothing. The energy given is the hand's work, as the spring's is. */
function grabNote(g, te) { // (te: the pointer event's own time, so a slow frame does not read as a pointer at rest)
  const h = g.hist || (g.hist = []), now = te || performance.now();
  h.push([W.t, now, g.x, g.y, g.z || 0]);
  while (h.length > 3 && now - h[1][1] > 250) h.shift(); // (a few notes back, however slow the frames)
}
function grabThrow(g, tUp) {
  const h = g.hist; if (!h || h.length < 2) return null;
  const now = tUp || performance.now(), last = h[h.length - 1];
  const gap = (last[1] - h[0][1]) / (h.length - 1); // (the pointer's notes come a frame apart: in a slow frame they are far apart, and so may the last be from the release)
  if (now - last[1] > Math.max(80, 1.5 * gap)) return null;
  let a = null; for (const e of h) if (now - e[1] <= Math.max(150, 2.5 * gap) && e[0] < W.t) { a = e; break; } // (the oldest within the window that is behind in simulated time: moves read in one frame share a time)
  if (!a) return null;
  const dt = W.t - a[0]; if (!(dt > 0)) return null;
  let vx = (g.x - a[2]) / dt, vy = (g.y - a[3]) / dt, vz = W.d3 ? ((g.z || 0) - a[4]) / dt : 0;
  const v = Math.hypot(vx, vy, vz), cap = GRAB_VMAX[g.s] || GRAB_V;
  if (!(v > 0.02)) return null; // (under 0.2 km/s: let go, not thrown)
  if (v > cap) { vx *= cap / v; vy *= cap / v; vz *= cap / v; }
  return [vx, vy, vz];
}
/* An unstable particle or exotic atom held by the Grab tool (1.28.1): where the pointer is, at rest. */
function grabHold(g) {
  const o = g.exo; if (!o || o.dead) { W.grab = null; return; }
  const hw = W.box.w / 2, hh = W.box.h / 2;
  o.x = clamp(g.x, -hw, hw); o.y = clamp(g.y, -hh, hh); if (W.d3 && g.z !== undefined) o.z = clamp(g.z, -W.box.d / 2, W.box.d / 2);
  if (o.KE !== 0) { o.KE = 0; exoSpeed(o); }
}
function onUp(e) {
  lpEnd();
  UI.pointers.delete(e.pointerId);
  if (UI.drag && UI.drag.kind === 'pinch') { if (UI.pointers.size < 2) UI.drag = null; return; }
  const d = UI.drag;
  if (d && d.kind === 'grab') grabRelease(W.grab, e.timeStamp);
  endToolAction();
  if (d && d.rc && e.type === 'pointerup') { const [px, py] = evPos(e); if (Math.hypot(px - d.x, py - d.y) < 6 && !(UI.tool === 'measure' && measureDrop(px, py))) openQuickMenu(px, py); } // (the measure tool: a right-click on a measured particle stops measuring it, the owner's request after 1.26) // a right-click that did not pan
}
function onWheel(e) {
  e.preventDefault();
  closeQuickMenu();
  const [px, py] = evPos(e);
  if (e.shiftKey && !e.ctrlKey && RAD_MIN[UI.tool] && OPT[UI.tool] && OPT[UI.tool].R !== undefined) { toolRadiusWheel(e); return; } // (Shift + wheel: the tool's radius, the owner's request after 1.26; in 3-D the placing plane stays on Shift + wheel for the other tools)
  if (W.d3 && e.shiftKey && !e.ctrlKey) { // (3-D: Shift + wheel moves the placing plane farther (wheel up) or nearer, 1.24; Chromium on Windows turns Shift + wheel sideways)
    const dv = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : 1);
    plane3Set(P3.off - dv / 100 * Math.max(0.25, 0.04 * plane3Lim()));
    const el = $('oPD'); if (el) { el.value = Math.round(100 * P3.off / plane3Lim()); $('oPDV').textContent = plane3Text(); }
    if (!UI.drag) { const o3 = over3(px, py, UI.tool); R.overlay = o3 || R.overlay; }
    return;
  }
  const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015) * (SET.wheel || 1)); // (Settings → Controls: speed, and toward the mouse or the centre)
  if (SET.zoomTo === 'centre') zoomAt(R.w / 2, R.h / 2, f); else zoomAt(px, py, f);
}
/* Shift + wheel over the chamber with a tool that has a radius (Push/Pull, Heat, Spark, Magnet, Erase): one notch moves its
   radius slider by 8 of its 200 steps (about 9–11% a notch, its smallest radius to 1,000 Å), up to enlarge; the slider in
   the tool's options follows. (Chromium on Windows turns Shift + wheel sideways: deltaX then.) */
function toolRadiusWheel(e) {
  const t = UI.tool, o = OPT[t], d = e.deltaY || e.deltaX; if (!d) return;
  const n = e.deltaMode === 1 ? Math.max(1, Math.round(Math.abs(d) / 3)) : Math.max(1, Math.round(Math.abs(d) / 100));
  o.R = radR(t, clamp(radS(t, o.R) + (d < 0 ? 8 : -8) * n, 0, 200));
  const el = $('oR'); if (el) { el.value = radS(t, o.R); const out = $('oRV'); if (out) out.textContent = fmtA(o.R); }
}
/* A right-click with the measure tool: the measured particle under it is dropped (true), else nothing (false). */
function measureDrop(px, py) {
  const m = R.measure; if (!m || !m.length) return false;
  const lt = pickAt(px, py, 10) ? null : pickLight(px, py, 14);
  const p = lt ? (lt.kind === 'exo' ? lt.o : measurePt(lt.kind, lt.o)) : pickNear(px, py, 24);
  if (!p) return false;
  const k = m.findIndex(q => q === p || (q._o && p._o && q._o === p._o)); if (k < 0) return false;
  m.splice(k, 1); buildToolOpts(); return true;
}
function zoomAt(px, py, f) {
  if (W.d3) { cam3Zoom(f); return; } // (3-D: nearer or farther, toward the target)
  const [wx, wy] = s2w(px, py);
  R.s = clamp(R.s * f, 0.01, zoomMax());
  R.cx = wx - (px - R.w / 2) / R.s; R.cy = wy + (py - R.h / 2) / R.s;
}
/* continuous tool effects, once per frame */
function toolTick(realDt) {
  const d = UI.drag;
  if (!UI.running) return;
  grabTick(realDt);
  if (W.ramp) rampTick(realDt);
  for (const L of W.lasers) { // lasers left on: the same light, all the time
    L.acc += L.rate * realDt;
    while (L.acc >= 1) { L.acc -= 1; const off = (rnd() - 0.5) * 0.8;
      if (L.z0 !== undefined) { const q = perp3(L.ux, L.uy, L.uz); emitPhoton(L.x0 + q[0] * off, L.y0 + q[1] * off, L.E, L.ux, L.uy, lightPol({ travel: true, z: L.z0 + q[2] * off, uz: L.uz }, L.pol, L.ux, L.uy, L.uz)); continue; } // (3-D, 1.24)
      emitPhoton(L.x0 - L.uy * off, L.y0 + L.ux * off, L.E, L.ux, L.uy, lightPol({ travel: true }, L.pol, L.ux, L.uy)); } // (lightPol: its polarization, 1.27)
  }
  if (!d) return;
  if (d.kind === 'light' && OPT.light.mount) return; // (aiming a laser: it shines once it is set down)
  if (d.kind === 'light' && W.d3) { // (3-D, 1.24: held, a click shines from the camera toward the pointer (straight at an atom under it), a drag along the drag in the plane facing the camera)
    const a = light3Aim(d); if (!a) return;
    d.acc += OPT.light.rate * realDt;
    const E = lightE(), q = perp3(a.u[0], a.u[1], a.u[2]);
    while (d.acc >= 1) { d.acc -= 1; const off = (rnd() - 0.5) * 1.6; emitPhoton(a.o[0] + q[0] * off, a.o[1] + q[1] * off, E, a.u[0], a.u[1], lightPol({ travel: true, z: a.o[2] + q[2] * off, uz: a.u[2] }, OPT.light.pol, a.u[0], a.u[1], a.u[2])); }
  } else if (d.kind === 'light') {
    let ux = d.x1 - d.x0, uy = d.y1 - d.y0; const L = Math.hypot(ux, uy);
    if (L < 0.3) { ux = 1; uy = 0; } else { ux /= L; uy /= L; }
    d.acc += OPT.light.rate * realDt;
    const E = lightE();
    while (d.acc >= 1) {
      d.acc -= 1;
      const off = (rnd() - 0.5) * 1.6;
      emitPhoton(d.x0 - uy * off, d.y0 + ux * off, E, ux, uy, lightPol({ travel: true }, OPT.light.pol, ux, uy)); // (always watched at c: time slows while it flies)
    }
  }
}

/* (3-D, 1.24) The Light tool's beam: from the camera (fire3From) for a click, else from where the drag began along it;
   null when the line of sight misses the box. perp3: a unit vector square to u (for the beam's width), on the screen. */
function light3Aim(d) {
  if (click3(d)) { if (!d.aim3) d.aim3 = fire3From(d.px0, d.py0) || { miss: true }; return d.aim3.miss ? null : d.aim3; } // (kept for the hold: the pointer's first aim)
  return { o: [d.x0, d.y0, d.z0 || 0], u: fireDir3(d) };
}
function perp3(ux, uy, uz) {
  cam3Update(); let px = uy * C3.fz - uz * C3.fy, py = uz * C3.fx - ux * C3.fz, pz = ux * C3.fy - uy * C3.fx; let L = Math.hypot(px, py, pz);
  if (L < 0.1) { px = C3.rx; py = C3.ry; pz = C3.rz; L = 1; }
  return [px / L, py / L, pz / L];
}
/* ------------------------------------------------------------------ hover tooltip */
function updateHover(px, py) {
  if (PICKC.tipT && performance.now() - PICKC.tipT < 1500 && Math.hypot(px - PICKC.px, py - PICKC.py) < 8) return; // (the "2 of 3" note stays a moment, 1.39.1)
  const p = pickAt(px, py, 6);
  R.hover = p;
  const tip = $('tip');
  if (!p) { tip.hidden = true; return; }
  const ke = W.d3 && !p.rad ? keOf(p) : p.rad ? p.KE : 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy); // (1.46: with the motion in depth, as Inspect and the engine count it; in 3-D a particle moving along the depth showed 0 eV) (the flat game as before)
  let t1 = '', t2 = '';
  if (p.k === ELEC || p.k === POS) { t1 = p.k === ELEC ? 'Free electron' : 'Positron (antimatter)'; t2 = `KE ${fmtE(ke)}`; }
  else if (p.Z === 0) { t1 = p.anti ? 'Antineutron' : 'Neutron'; t2 = `KE ${fmtE(ke)} · t½ ≈ 10 min`; }
  else if (p.ne === 0) { t1 = `${speciesLabel(p)} — ${p.anti && p.Z === 1 && p.N === 0 ? 'antiproton' : (p.anti ? 'anti-' : '') + nucName(p.Z, p.N) + ' nucleus'}`; t2 = `${lifeText(p.nuc, p)} · KE ${fmtE(ke)}`; }
  else {
    const mol = linked(p) ? molecule(p) : null;
    const nm = mol ? moleculeName(mol) : null, en = elemName(p);
    t1 = mol ? `${en} in ${isoFormula(mol)}${nm ? ' (' + nm + ')' : ''}` : `${en}${p.q ? ((p.anti ? -p.q : p.q) > 0 ? ' cation ' : ' anion ') + speciesLabel(p) : ' atom'}`;
    const ic = p.q || (mol && mol.some(a => a.q)) ? ionicCluster(p) : null, it = ic && ionicText(ic, true); // (held ionically: the compound's name)
    if (it) t1 += ` in ${it}`;
    t2 = `${nucSymA(p.Z, p.N, p.anti)} · ${p.ne} ${p.anti ? 'e⁺' : 'e⁻'} · bonds ${bondsUsed(p)}/${p.cap}${p.tLocal ? ' · ' + fmtT(p.tLocal) : ''}`;
  }
  if (W.d3 && SET.dist3) { cam3Update(); t2 += ` · ${fmtNum(Math.hypot(p.x - C3.ex, p.y - C3.ey, (p.z || 0) - C3.ez), 3)} Å from the camera`; } // (Settings → 3-D, 1.33.1)
  tip.innerHTML = `<div class="t1">${esc(t1)}</div><div class="t2">${esc(t2)}</div>`;
  tip.hidden = false;
  const sw = R.w, x = Math.min(px + 14, sw - tip.offsetWidth - 6), y = py + 16 + tip.offsetHeight > R.h ? py - tip.offsetHeight - 10 : py + 16;
  tip.style.left = Math.max(4, x) + 'px'; tip.style.top = y + 'px';
}
function hideTip() { $('tip').hidden = true; R.hover = null; }
/* Element name, with the anti- prefix for antimatter (antihydrogen, anti-carbon …). */
function elemName(p) { if (p.muB && p.muB.zx) return 'Muonic ' + ELEMENTS[p.Z].name.toLowerCase(); return !p.anti ? p.el.name : p.Z === 1 ? 'Antihydrogen' : 'Anti-' + p.el.name.toLowerCase(); } // (an exotic atom's electrons see Z − 1, so p.el is the next element down: its name is the nucleus's, 1.27)
/* A nucleus that decays only by capturing one of its own electrons, with too little energy to make a positron instead,
   cannot decay with none (doDecay): bare ⁷Be is stable, as measured in storage rings. */
function bareStable(nuc, p) { return !!(p && p.ne === 0 && nuc && !nuc.stable && !nuc.unbound && nuc.modes && nuc.modes.length && nuc.modes.every(m => m.mode === 'ec' && !(m.Q > 1.022))); }
function lifeText(nuc, p) {
  if (!nuc) return '';
  if (nuc.stable) return 'stable';
  if (bareStable(nuc, p)) return `stable while bare (t½ ${fmtTime(nuc.t12)} once it has an electron to capture)`;
  if (nuc.unbound) return 'unbound';
  return 't½ ' + fmtTime(nuc.t12) + (nuc.estimated ? ' (est.)' : '');
}

/* ------------------------------------------------------------------ panel tabs */
function showTab(id, fromSelect) {
  UI.tab = id;
  for (const b of document.querySelectorAll('.tab')) b.setAttribute('aria-selected', b.dataset.tab === id ? 'true' : 'false');
  for (const p of document.querySelectorAll('.tabpanel')) p.hidden = p.id !== 'tp-' + id;
  if (!fromSelect) store('tab', id);
  if (fromSelect && window.matchMedia('(max-width: 820px)').matches) $('panel').classList.add('open');
  UI.lastPanel = 0;
  if (id === 'log') UI.lastLogSeq = -1;
}

/* Panels redrawn on a timer keep the reader's place. Their content is replaced on each refresh, which made
   Chrome's scroll anchoring nudge the view up a few pixels every time (it is off in the style sheet), and a refresh
   that comes out shorter clamps the view: the reader's own position is put back once there is room again. */
const _scrollWant = {}, _scrollSet = {};
function trackScroll(id) {
  const b = $(id);
  b.addEventListener('scroll', () => { if (Math.abs(b.scrollTop - (_scrollSet[id] === undefined ? -9 : _scrollSet[id])) > 1) _scrollWant[id] = b.scrollTop; }, { passive: true });
}
function restoreScroll(id) {
  const b = $(id), want = _scrollWant[id];
  if (want !== undefined && Math.abs(b.scrollTop - want) > 1) b.scrollTop = want;
  _scrollSet[id] = b.scrollTop;
  if (want !== undefined && Math.abs(b.scrollTop - want) > 1) requestAnimationFrame(() => { // (clamped: content still filling in, such as a canvas's note; try again once it has)
    if (_scrollWant[id] === want && _scrollSet[id] === b.scrollTop) { b.scrollTop = want; _scrollSet[id] = b.scrollTop; }
  });
}

/* ------------------------------------------------------------------ inspector */
let _insCv = null;
/* ---- Inside a hadron (Inspect tab): its quarks, a sketch — the simulation does not follow quarks one by one, but pulling
   one out happens in the chamber too (quarkRip, hep.js). Valence quarks
   jiggle in a bag about 1.7 fm across, their colour charges (red, green, blue; antiquarks anticolours) swapped by
   gluons so the whole stays colourless; flux tubes join them (a Y for three quarks, a line for a quark and an
   antiquark); virtual quark–antiquark pairs flicker in the sea. Drag a quark out: the tube stretches at about 1 GeV per
   fm until it snaps and its energy makes a new pair, so a meson leaves and no quark ever comes out alone. */
const Q_COL = ['#ff5a5a', '#52d873', '#5a8cff'], Q_ACOL = ['#4fe3e3', '#e65ae6', '#ffd24d'], Q_CNAME = ['red', 'green', 'blue'];
const Q_CHG = { u: 2 / 3, d: -1 / 3, s: -1 / 3, c: 2 / 3, b: -1 / 3 };
const Q_SYM = { u: 'u', d: 'd', s: 's', c: 'c', b: 'b' }, Q_BAR = { u: 'ū', d: 'd̄', s: 's̄', c: 'c̄', b: 'b̄' };
const Q_CONTENT = { p: 'uud', n: 'udd', pbar: 'UUD', nbar: 'UDD', 'pi+': 'uD', 'pi-': 'dU', pi0: 'uU', 'K+': 'uS', 'K-': 'sU', K0S: 'dS', K0L: 'dS', eta: 'sS', Lam: 'uds', Lamb: 'UDS', 'Sig+': 'uus', 'Sig-': 'dds', Xi0: 'uss', 'Xi-': 'dss', 'Omg-': 'sss', 'Sigb-': 'UUS', 'Sigb+': 'DDS', Xib0: 'USS', 'Xib+': 'DSS', 'Omgb+': 'SSS',
  Pc4312: 'uucdC', Pc4440: 'uucdC', Pc4457: 'uucdC', Pcs4338: 'uscdC', Pcb4312: 'UUCDc', Pcb4440: 'UUCDc', Pcb4457: 'UUCDc', Pcsb4338: 'USCDc', dstar: 'uuuddd', Pcs4459: 'uscdC', Omccc: 'ccc', Omcccb: 'CCC', X3872: 'cCuU', Tcc: 'ccUD', Tccb: 'CCud', Sx: 'uuddss', Sxb: 'UUDDSS', // (1.39: X(3872) as cc̄ with uū (a D⁰D̄*⁰ pair), Tcc⁺ cc ū d̄, the sexaquark)
  // (pentaquarks as a charmed baryon and a charmed meson side by side, the 'molecule' picture; the d*: one bag of six, 1.28.3)
  rho0: 'uU', 'rho+': 'uD', 'rho-': 'dU', omega: 'uU', phi: 'sS', 'Ks+': 'uS', 'Ks-': 'sU', Ks0: 'dS', Ksb0: 'sD', Dpp: 'uuu', Dp: 'uud', D0: 'udd', Dm: 'ddd', Dbmm: 'UUU', Dbm: 'UUD', Db0: 'UDD', Dbp: 'DDD',
  Dc0: 'cU', Dcb0: 'uC', 'Dc+': 'cD', 'Dc-': 'dC', 'Ds+': 'cS', 'Ds-': 'sC', 'B+': 'uB', 'B-': 'bU', B0: 'dB', Bb0: 'bD',
  'Lc+': 'udc', 'Lcb-': 'UDC', Bs0: 'sB', Bsb0: 'bS', Lb0: 'udb', Lbb0: 'UDB', Jpsi: 'cC', Ups: 'bB' }; // (the heavy hadrons of Realistic particles 5, 1.27) (capitals: antiquarks; the resonances (ρ, ω, φ, K*, Δ) as their ground-state partners, excited)
const QV = { subj: null, key: '', qs: [], g: null, sea: [], drag: null, out: null, t: 0, msg: '', orig: '', pick: 'p', last: 0 };
function qSubject(p, X) { // what to look inside: { key, content, name, note }
  if (X && X.kind === 'exo' && (XP[X.o.sp].atom || XP[X.o.sp].stuck || XP[X.o.sp].hyp || XP[X.o.sp].hypN)) return null; // (a muonic atom: its nucleus is inside, too small to show here)
  if (X && X.kind === 'exo' && X.o.sp === 'slet') { const A = X.o.A || XP.slet.B; return { key: 'x' + X.o.id + 'A' + A, content: sletQuarks(A, X.o.q), o: X.o, slet: A, head: `Inside its ${3 * A} quarks` }; } // (1.39.1 item 104)
  if (X && X.kind === 'exo' && XP[X.o.sp].hypo && !Q_CONTENT[X.o.sp]) return { key: 'x' + X.o.id, fund: X.o.sp }; // (WIMP, axion, monopole, dark photon …: nothing inside; before the W and Z: the Z′, 1.39.1)
  if (X && X.kind === 'exo' && XP[X.o.sp].ew) return { key: 'x' + X.o.id, boson: true, higgs: X.o.sp === 'H0' }; // (W and Z: fundamental, 1.27; the Higgs boson, feature 25)
  if (X && X.kind === 'exo') { const c = Q_CONTENT[X.o.sp]; return c ? { key: 'x' + X.o.id, content: c, o: X.o } : { key: 'x' + X.o.id, lepton: true }; }
  if (!p || p.k !== NUC || p.Z + p.N < 1) return null;
  if (p.mu) return { key: 'mu' + p.id, lepton: true, mu: true }; // (muonium: its nucleus is a μ⁺, a lepton with no quarks; it was shown as hydrogen's proton, uud, 1.26 bug fix)
  const one = p.Z + p.N === 1, which = one ? (p.Z ? 'p' : 'n') : (p.Z === 0 ? 'n' : p.N === 0 ? 'p' : QV.pick);
  const nm = (p.anti ? 'anti' : '') + (which === 'p' ? 'proton' : 'neutron');
  return { key: p.id + which, content: Q_CONTENT[(which) + (p.anti ? 'bar' : '')], p, one, both: !one && p.Z > 0 && p.N > 0, which, head: !one ? 'Inside one of its nucleons' : p.ne > 0 ? `Inside its nucleus, ${/^[aeiou]/.test(nm) ? 'an' : 'a'} ${nm}` : 'Inside' };
}
function qName(content) {
  const qs = [...content], anti = qs.filter(c => c === c.toUpperCase()).length, f = qs.map(c => c.toLowerCase()).sort().join('');
  const chg = Math.round(qs.reduce((s, c) => s + (c === c.toUpperCase() ? -1 : 1) * Q_CHG[c.toLowerCase()], 0));
  const cs = chg > 0 ? '⁺'.repeat(chg) : chg < 0 ? '⁻'.repeat(-chg) : '⁰';
  if (qs.length === 3) {
    const B = { duu: ['proton', 'p'], ddu: ['neutron', 'n'], uuu: ['Delta', 'Δ'], ddd: ['Delta', 'Δ'], dsu: ['Lambda', 'Λ'], suu: ['Sigma', 'Σ'], dds: ['Sigma', 'Σ'], dss: ['Xi', 'Ξ'], ssu: ['Xi', 'Ξ'], sss: ['Omega', 'Ω'] }; // (keys: the flavours sorted)
    const k = B[f] || ['baryon', 'B']; const isAnti = anti === 3;
    const sym = k[1] === 'p' ? (isAnti ? 'p̄' : 'p') : k[1] === 'n' ? (isAnti ? 'n̄' : 'n') : k[1] + (k[1] === 'Λ' ? '' : cs) + (isAnti ? ' (anti)' : '');
    return { name: (isAnti ? 'anti' : '') + k[0], sym, chg };
  }
  const has = (x) => f.includes(x), M = f === 'cc' && anti === 1 ? ['charmonium (J/ψ, η_c)', 'cc̄'] : f === 'bb' && anti === 1 ? ['bottomonium (ϒ)', 'bb̄'] : has('b') ? ['B meson', 'B'] : has('c') ? (has('s') ? ['Ds meson', 'Ds'] : ['D meson', 'D']) : has('s') ? (f === 'ss' ? ['eta or phi', 'η/φ'] : ['kaon', 'K']) : ['pion', 'π'];
  return { name: M[0], sym: M[1] === 'η/φ' || M[1].length > 2 ? M[1] : M[1] + cs, chg }; // (charmonium, bottomonium: 1.39.2; the J/ψ's close-up said "a D meson")
}
function qReset(sub) {
  QV.key = sub.key; QV.orig = sub.content; QV.out = null; QV.drag = null; QV.msg = ''; QV.sea = []; QV.g = null; QV.t = 0;
  let nq = 0, na = 0; // (colours: the quarks red, green, blue in turn, the antiquarks the anticolours, so any whole is colourless; more than three quarks too, 1.39.1)
  QV.qs = [...sub.content].map((c, i, a) => {
    const anti = c === c.toUpperCase(), n = a.length, ang = n > 6 ? i * 2.39996 : 2 * Math.PI * i / n + 0.3, r = n > 6 ? 0.66 * Math.sqrt((i + 0.5) / n) : 0.42; // (a big bag, a strangelet's: its quarks spread over it, a sunflower's seeds)
    return { f: c.toLowerCase(), anti, col: anti ? na++ % 3 : nq++ % 3, hx: r * Math.cos(ang), hy: r * Math.sin(ang), x: r * Math.cos(ang), y: r * Math.sin(ang), vx: 0, vy: 0, ph: rnd() * 6 };
  });
  QV.jig = QV.qs.length > 6 ? 0.03 : 0.18;
  if (QV.qs.length === 2) QV.qs[1].col = QV.qs[0].col;
}
function quarkSecHTML(sub) {
  if (!sub) return '';
  if (sub.mu) return `<section class="group"><h3>Inside its nucleus, a positive muon</h3><p class="note">Nothing: the muon (μ⁺) is a lepton, like the electron, 207 times heavier. As far as any experiment has found, leptons are not made of anything smaller; they feel no strong force and have no quarks, so this “nucleus” has no nucleons, and nothing in it can react as a nucleus does.</p></section>`;
  if (sub.boson && sub.higgs) return `<section class="group"><h3>Inside</h3><p class="note">Nothing: the Higgs boson is fundamental, as the W and Z are: a ripple in the Higgs field itself, no quarks or gluons inside.</p></section>`; // (1.27 feature 25)
  if (sub.boson) return `<section class="group"><h3>Inside</h3><p class="note">Nothing: the W and Z are fundamental, as the photon is, carriers of a force rather than things made of smaller parts; no quarks, no gluons inside. Their mass (80 and 91 GeV) comes from the Higgs field.</p></section>`; // (1.27)
  if (sub.fund) return `<section class="group"><h3>Inside</h3><p class="note">${esc(FUND_NOTE[sub.fund] || FUND_NOTE.wimp)}</p></section>`; // (1.39.1 item 104)
  if (sub.lepton) return `<section class="group"><h3>Inside</h3><p class="note">Nothing: it is a lepton, like the electron. As far as any experiment has found, leptons are not made of anything smaller; they feel no strong force and have no quarks.</p></section>`;
  if (QV.key !== sub.key) qReset(sub);
  QV.subj = sub;
  const pick = sub.both ? `<div class="seg" data-q="pick" role="group" aria-label="Which nucleon"><button data-v="p" aria-pressed="${sub.which === 'p'}">A proton</button><button data-v="n" aria-pressed="${sub.which === 'n'}">A neutron</button></div>` : '';
  return `<section class="group" id="insQSec"><h3>${esc(sub.head || 'Inside')}: quarks and gluons</h3>${pick}
    <canvas class="quarkcv" id="insQuarks" aria-label="The quarks inside, held together by gluons. Drag a quark out to see confinement."></canvas>
    <div class="row" style="justify-content:flex-start;gap:8px"><span class="note">Drag a quark out of it.</span></div>
    <p class="note" id="insQNote">${esc(qNote())}</p></section>`;
}
function qNote() {
  if (QV.qs.length > 3) return (QV.msg ? QV.msg + ' ' : '') + qNoteMany() + ' (The picture is a sketch: the simulation does not follow quarks one by one.)';
  const qs = QV.qs, nm = qName(qs.map(q => q.anti ? q.f.toUpperCase() : q.f).join(''));
  const list = qs.map(q => { const c = (q.anti ? -1 : 1) * Q_CHG[q.f]; return `${q.anti ? Q_BAR[q.f] : Q_SYM[q.f]} (${c > 0 ? '+' : '−'}${Math.abs(c) > 0.5 ? '2/3' : '1/3'})`; }).join(', ');
  const chgTxt = qs.map(q => (q.anti ? -1 : 1) * Q_CHG[q.f]).reduce((a, b) => a + b, 0);
  const base = qs.length === 3
    ? `${nm.name[0].toUpperCase() + nm.name.slice(1)} (${nm.sym}): three quarks, ${list}; charges add to ${Math.round(chgTxt) > 0 ? '+' : ''}${Math.round(chgTxt)}. One of each colour charge, so the whole is colourless ("white"); gluons keep swapping the colours between them. The quarks themselves weigh only about 1% of it: the rest of its mass is the energy of the gluon field and of the quarks' motion (E = mc²).`
    : `A ${nm.name} (${nm.sym}): a quark and an antiquark, ${list}. A colour and its anticolour make it colourless; it lives only until the weak or electromagnetic force lets it decay.`;
  return (QV.msg ? QV.msg + ' ' : '') + base + ' (The picture is a sketch: the simulation does not follow quarks one by one. Pulling one out does happen in the chamber, though: what it makes appears there.)';
}
/* (1.39.1 item 104) More than three quarks: a tetraquark, pentaquark, hexaquark or a strangelet. (It said "a quark and an
   antiquark" for all of them.) */
function qNoteMany() {
  const qs = QV.qs, n = qs.length, chg = Math.round(qs.reduce((a, q) => a + (q.anti ? -1 : 1) * Q_CHG[q.f], 0)), cs = `${chg > 0 ? '+' : chg < 0 ? '−' : ''}${Math.abs(chg)}`;
  const nq = qs.filter(q => !q.anti).length, na = n - nq, sub = QV.subj || {};
  if (sub.slet) { const c = (f) => qs.filter(q => q.f === f).length;
    return `A strangelet (hypothetical): ${n} quarks, ${c('u')} up, ${c('d')} down, ${c('s')} strange, in one bag, no nucleons inside. Charges add to ${cs}. Strange quarks lower its energy: with three kinds, more quarks fit in the lowest levels (the Pauli principle), which is why strange matter might be more stable than nuclei. A neutron it swallows adds three more.`; }
  const kind = n === 4 ? 'tetraquark' : n === 5 ? 'pentaquark' : n === 6 ? (na ? 'six quarks' : 'hexaquark') : `${n}-quark state`;
  const list = qs.map(q => q.anti ? Q_BAR[q.f] : Q_SYM[q.f]).join(' ');
  const how = n === 4 ? 'Two quarks and two antiquarks: maybe one tight bag, maybe two mesons barely holding on to each other (a “molecule”); experiments are still telling which.'
    : n === 5 ? 'Four quarks and an antiquark: maybe one bag, maybe a baryon and a meson held loosely together.'
    : sub.o && sub.o.sp === 'Sx' || sub.o && sub.o.sp === 'Sxb' ? 'Six quarks in a bag much smaller than a proton (hypothetical): so tightly bound it would be lighter than two protons, stable, and barely touch other matter.'
    : 'Six quarks: one bag, or two baryons stuck together.';
  return `A ${kind}: ${list}; charges add to ${cs}. The colours add to colourless, as in every hadron. ${how}`;
}
const FUND_NOTE = {
  LQs: 'Nothing: a leptoquark would be fundamental. Made alone, it stays colour-joined to the rest of the proton it came from. Hypothetical.',
  LQ: 'Nothing: a leptoquark would be fundamental, a carrier of a force joining quarks and leptons. It has colour like a quark, so it never flies alone: here it comes with its antiparticle. Hypothetical.',
  LQb: 'Nothing: the anti-leptoquark would be fundamental. Hypothetical.',
  nuS: 'Nothing: a sterile neutrino would be fundamental, a fourth neutrino that feels no force but gravity. Hypothetical.',
  HNL: 'Nothing: a heavy neutral lepton would be fundamental, a lepton like the neutrino, much heavier. Hypothetical.',
  neut: 'Nothing: the neutralino would be fundamental, a mix of the supersymmetric partners of the photon, Z and Higgs. Hypothetical.',
  Zp: 'Nothing: a Z′ would be fundamental, the carrier of a new force, as the Z is of the weak force. Hypothetical.',
  mCP: 'Nothing: a millicharged particle would be fundamental, with a charge no combination of quarks can make. Hypothetical.',
  mCPb: 'Nothing: a millicharged particle would be fundamental. Hypothetical.',
  BH: 'A black hole: its mass is inside its horizon, here about 10⁻¹⁹ m across; it is hot (hundreds of GeV) and evaporates at once. Hypothetical.',
  G2370: 'No quarks: gluons only, two or three bound by the colour charge they carry themselves (photons, uncharged, cannot do that). Whether the η(2370) is this, or a quark–antiquark state mixed with it, is not settled.',
  Rg: 'A gluino (supersymmetry’s partner of the gluon, 2.3 TeV) with an up quark and a down antiquark around it, as a meson: the quarks carry the charge, +1. Hypothetical.',
  Rgb: 'A gluino with an up antiquark and a down quark around it. Hypothetical.',
  wimp: 'Nothing, as far as anyone supposes: a WIMP would be a new fundamental particle, like the electron, with no quarks and no strong force; it touches matter only through the weak force (or something as weak). Hypothetical.',
  axion: 'Nothing: an axion would be a fundamental particle, a ripple of a new field (proposed to explain why the strong force keeps time symmetry), far lighter than an electron. Hypothetical.',
  Ap: 'Nothing: a dark photon would be fundamental, as the photon is, a carrier of a new force, with a small mass, that mixes a little with light. Hypothetical.',
  mono: 'Dirac’s monopole is a point, as an electron is. The monopoles grand unified theories predict (’t Hooft–Polyakov) have a core: a knot of the unified force’s fields about 10⁻³¹ m across, holding almost all of their enormous mass (about 10¹⁶ GeV). Hypothetical.',
};
function sletQuarks(A, Z) { // (its quark content: 3A quarks, Z = N_u − A, so N_u = A + Z and the rest down and strange about equally; mixed)
  const nu = A + (Z | 0), nd = Math.ceil((2 * A - (Z | 0)) / 2), ns = 3 * A - nu - nd, out = [];
  for (let i = 0, a = [nu, nd, ns]; out.length < 3 * A; i++) { const k = i % 3; if (a[k] > 0) { out.push('uds'[k]); a[k]--; } }
  return out.join('');
}
function qStep(dt) {
  QV.t += dt;
  const qs = QV.qs, n = qs.length, rot = 0.25 * dt;
  for (const q of qs) {
    const c = Math.cos(rot), s = Math.sin(rot), hx = q.hx * c - q.hy * s, hy = q.hx * s + q.hy * c; q.hx = hx; q.hy = hy;
    if (QV.drag && QV.drag.q === q) continue;
    q.ph += dt * (2 + rnd());
    const tx = q.hx + (QV.jig || 0.18) * Math.sin(q.ph * 1.7), ty = q.hy + (QV.jig || 0.18) * Math.cos(q.ph * 2.3);
    q.vx += (tx - q.x) * 40 * dt - q.vx * 6 * dt + (rnd() - 0.5) * 4 * dt; q.vy += (ty - q.y) * 40 * dt - q.vy * 6 * dt + (rnd() - 0.5) * 4 * dt;
    q.x += q.vx * dt; q.y += q.vy * dt;
  }
  // a gluon carries colour from one quark to another (three quarks: two swap colours; quark–antiquark: both change)
  if (!QV.g && !QV.drag && rnd() < dt * 2.2) { const a = Math.floor(rnd() * n); let b = (a + 1 + Math.floor(rnd() * (n - 1))) % n; QV.g = { a, b, t: 0 }; }
  if (QV.g) { QV.g.t += dt / 0.35; if (QV.g.t >= 1) { const A = qs[QV.g.a], B = qs[QV.g.b];
    if (A.anti === B.anti) { const t = A.col; A.col = B.col; B.col = t; } else { /* (two quarks, or two antiquarks: they swap colours; a quark and an antiquark: both change) */ const c = (A.col + 1 + Math.floor(rnd() * 2)) % 3; A.col = c; B.col = c; }
    QV.g = null; } }
  // the sea: virtual quark–antiquark pairs, there and gone
  if (rnd() < dt * 1.5 && QV.sea.length < 3) { const a = rnd() * 6.28, r = 0.6 * Math.sqrt(rnd()); QV.sea.push({ x: r * Math.cos(a), y: r * Math.sin(a), f: rnd() < 0.8 ? (rnd() < 0.5 ? 'u' : 'd') : 's', t: 0, a: rnd() * 6.28 }); }
  for (const v of QV.sea) v.t += dt / 0.6;
  QV.sea = QV.sea.filter(v => v.t < 1);
  // a meson pulled out flies off
  if (QV.out) { QV.out.t += dt; QV.out.x += QV.out.vx * dt; QV.out.y += QV.out.vy * dt; if (QV.out.t > 2.2) QV.out = null; }
}
function qAnchor(q) { const os = QV.qs.filter(o => o !== q); let x = 0, y = 0; for (const o of os) { x += o.x; y += o.y; } return [x / os.length, y / os.length]; } // (what a pulled quark is pulled away from)
function qJunction() { const qs = QV.qs; if (qs.length === 2) return null; let x = 0, y = 0; for (const q of qs) { x += q.x; y += q.y; } return [x / qs.length, y / qs.length]; } // (the middle of all of them: more than three too, 1.39.1)
function qDraw(dt) {
  const cv = $('insQuarks'); if (!cv) return;
  if (dt > 0) qStep(Math.min(0.05, dt));
  const r = chartCtx(cv); if (!r) return; const [ctx, w, h] = r;
  const S = Math.min(w, h) / 3.4, cx = w / 2, cy = h / 2, X = (x) => cx + x * S, Y = (y) => cy - y * S;
  ctx.fillStyle = '#070b12'; ctx.fillRect(0, 0, w, h);
  // the bag
  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 0.95 * S); bg.addColorStop(0, 'rgba(120,140,200,0.18)'); bg.addColorStop(1, 'rgba(120,140,200,0)');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, 0.95 * S, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(160,175,210,0.25)'; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(cx, cy, 0.85 * S, 0, 6.29); ctx.stroke(); ctx.setLineDash([]);
  const qs = QV.qs, col = (q) => q.anti ? Q_ACOL[q.col] : Q_COL[q.col];
  // flux tubes
  const tube = (x0, y0, q) => { const L = Math.hypot(q.x - x0, q.y - y0); ctx.strokeStyle = col(q); ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(2, 7 - 2.5 * L); ctx.shadowColor = col(q); ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(X(x0), Y(y0)); ctx.lineTo(X(q.x), Y(q.y)); ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1; };
  const J = qJunction();
  if (J && qs.length <= 6) for (const q of qs) tube(J[0], J[1], q);
  else { const [a, b] = qs, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; tube(mx, my, a); tube(mx, my, b); }
  // a gluon on its way: a wiggle from one quark to another
  if (QV.g) { const A = qs[QV.g.a], B = qs[QV.g.b], t = QV.g.t, gx = A.x + (B.x - A.x) * t, gy = A.y + (B.y - A.y) * t, L = Math.hypot(B.x - A.x, B.y - A.y) || 1, nx = -(B.y - A.y) / L, ny = (B.x - A.x) / L;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let k = 0; k <= 16; k++) { const u = Math.max(0, t - 0.25) + (Math.min(1, t) - Math.max(0, t - 0.25)) * k / 16, wv = 0.05 * Math.sin(k * 1.6); const px = A.x + (B.x - A.x) * u + nx * wv, py = A.y + (B.y - A.y) * u + ny * wv; if (k) ctx.lineTo(X(px), Y(py)); else ctx.moveTo(X(px), Y(py)); }
    ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(gx), Y(gy), 3, 0, 6.29); ctx.fill(); }
  // the sea
  ctx.font = '10px ' + cssVar('--font-data'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const v of QV.sea) { const a = Math.sin(Math.PI * v.t) * 0.5, d = 0.12 * Math.sin(Math.PI * v.t), ox = d * Math.cos(v.a), oy = d * Math.sin(v.a);
    ctx.globalAlpha = a; ctx.fillStyle = '#c8d2e6'; ctx.beginPath(); ctx.arc(X(v.x + ox), Y(v.y + oy), 4, 0, 6.29); ctx.arc(X(v.x - ox), Y(v.y - oy), 4, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#c8d2e6'; ctx.fillText(Q_SYM[v.f] + Q_BAR[v.f], X(v.x), Y(v.y) - 11); ctx.globalAlpha = 1; }
  // the quarks
  ctx.font = 'bold 13px ' + cssVar('--font-data');
  const qrp = qs.length > 6 ? Math.max(4, 10 * Math.sqrt(6 / qs.length)) : 10; // (many quarks: smaller, to fit)
  if (qrp < 10) ctx.font = `bold ${Math.max(7, Math.round(qrp * 1.3))}px ` + cssVar('--font-data');
  for (const q of qs) { const x = X(q.x), y = Y(q.y), c = col(q), gr = ctx.createRadialGradient(x - 0.3 * qrp, y - 0.3 * qrp, 1, x, y, qrp * 1.1);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, c); gr.addColorStop(1, c); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, qrp, 0, 6.29); ctx.fill();
    if (qrp >= 6) { ctx.fillStyle = '#0b0f16'; ctx.fillText(q.anti ? Q_BAR[q.f] : Q_SYM[q.f], x, y + 1); } }
  // the string being pulled: its energy
  if (QV.drag) { const q = QV.drag.q, ref = qAnchor(q), L = Math.hypot(q.x - ref[0], q.y - ref[1]);
    ctx.fillStyle = '#ffd166'; ctx.font = '11px ' + cssVar('--font-data'); ctx.textAlign = 'left'; ctx.fillText(`string: ${(0.9 * Math.max(0, L - 0.4)).toFixed(2)} GeV (≈ 0.9 GeV per fm)`, 8, 12); }
  // a meson that left
  if (QV.out) { const o = QV.out, a = Math.max(0, 1 - o.t / 2.2); ctx.globalAlpha = a; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(X(o.x - 0.12), Y(o.y)); ctx.lineTo(X(o.x + 0.12), Y(o.y)); ctx.stroke();
    for (const [i, q] of o.qs.entries()) { const x = X(o.x + (i ? 0.14 : -0.14)), y = Y(o.y); ctx.fillStyle = q.anti ? Q_ACOL[q.col] : Q_COL[q.col]; ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.29); ctx.fill(); ctx.fillStyle = '#0b0f16'; ctx.font = 'bold 11px ' + cssVar('--font-data'); ctx.textAlign = 'center'; ctx.fillText(q.anti ? Q_BAR[q.f] : Q_SYM[q.f], x, y + 1); }
    ctx.fillStyle = '#fff'; ctx.font = '11px ' + cssVar('--font-data'); ctx.fillText(o.name, X(o.x), Y(o.y) - 16); ctx.globalAlpha = 1; }
  ctx.font = '10px ' + cssVar('--font-data'); ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(200,210,230,0.6)'; ctx.fillText(QV.subj && QV.subj.slet ? `≈ ${(2.4 * Math.cbrt(QV.subj.slet)).toFixed(1)} fm across (10⁻¹⁵ m)` : QV.subj && QV.subj.o && (QV.subj.o.sp === 'Sx' || QV.subj.o.sp === 'Sxb') ? '≈ 0.5–1 fm across (10⁻¹⁵ m), if it exists' : '≈ 1.7 fm across (10⁻¹⁵ m)', w - 6, h - 8); // (a strangelet: as a nucleus of A, 1.2 fm·A^⅓ in radius; the sexaquark: compact, 1.39.1) ctx.textAlign = 'left';
  const nt = $('insQNote'); if (nt && (QV.t - QV.last > 0.5 || !nt.textContent)) { QV.last = QV.t; nt.textContent = qNote(); }
}
function qPointer(e, kind) {
  const cv = $('insQuarks'); if (!cv) return;
  const rc = cv.getBoundingClientRect(), S = Math.min(rc.width, rc.height) / 3.4, x = (e.clientX - rc.left - rc.width / 2) / S, y = -(e.clientY - rc.top - rc.height / 2) / S;
  if (kind === 'down') {
    let best = null, bd = 0.3; for (const q of QV.qs) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = q; } }
    if (best && /[cbCB]/.test(QV.orig || '')) { QV.msg = 'Pulling a charm or bottom quark out is not modelled here.'; } // (1.15: its hadrons are made in collisions, not by hand)
    else if (best) { QV.drag = { q: best, at: performance.now() }; e.preventDefault(); }
    return;
  }
  if (!QV.drag) return;
  const q = QV.drag.q;
  if (kind === 'move') {
    q.x = clamp(x, -1.6, 1.6); q.y = clamp(y, -1.6, 1.6); q.vx = 0; q.vy = 0; QV.drag.at = performance.now();
    const ref = qAnchor(q);
    if (Math.hypot(q.x - ref[0], q.y - ref[1]) > 1.35) qSnap(q);
  } else { QV.drag = null; renderInspect(); }
}
/* The string snaps: its energy makes a quark–antiquark pair (u ū or d d̄ mostly, s s̄ now and then). The pulled quark
   leaves with the new antiquark (or the pulled antiquark with the new quark) as a meson; the new one of the pair
   takes its place inside. */
function qSnap(q) {
  const f = rnd() < 0.12 ? 's' : rnd() < 0.5 ? 'u' : 'd';
  const partner = { f, anti: !q.anti, col: q.col };
  const mesonContent = [q, partner].map(o => o.anti ? o.f.toUpperCase() : o.f).join(''), mn = qName(mesonContent);
  const before = qName(QV.qs.map(o => o.anti ? o.f.toUpperCase() : o.f).join(''));
  const L = Math.hypot(q.x, q.y) || 1;
  QV.out = { qs: [{ ...q }, partner], name: mn.sym, x: q.x, y: q.y, vx: q.x / L * 1.2, vy: q.y / L * 1.2, t: 0 };
  q.f = f; q.anti = !partner.anti; q.x *= 0.5; q.y *= 0.5; q.vx = 0; q.vy = 0; // (the new quark of the pair stays, with the colour the string carried)
  const restC = QV.qs.map(o => o.anti ? o.f.toUpperCase() : o.f).join(''), after = qName(restC);
  QV.drag = null;
  if (QV.subj && (QV.subj.o || QV.subj.p)) undoMark('Pull a quark out');
  const sub = QV.subj, r = sub && (sub.o || sub.p) ? quarkRip(sub.o ? { o: sub.o } : { p: sub.p, which: sub.which }, restC, mesonContent) : null;
  if (r) { // the view follows what is left (the hyperon that flew off, or the nucleus): the picture stays as it is
    if (R.follow && (R.follow === sub.p || R.follow === sub.o)) R.follow = r.sel || null;
    R.sel = r.sel; R.selX = r.selX;
    if (r.sel && r.sel.Z + r.sel.N > 1) { const k = [...restC.toLowerCase()].sort().join(''); QV.pick = k === 'ddu' || k === 'ddd' ? 'n' : 'p'; }
    const ns = r.selX ? qSubject(null, r.selX) : r.sel ? qSubject(r.sel) : null;
    if (ns) QV.key = ns.key;
  }
  QV.msg = `The string snapped at about ${(0.9 * 1.0).toFixed(1)} GeV: its energy made a ${Q_SYM[f]} ${Q_BAR[f]} pair. The quark you pulled left with the new ${partner.anti ? 'antiquark' : 'quark'} as a ${mn.name} (${mn.sym})${after.name !== before.name ? `, and what stayed is now a ${after.name} (${after.sym})` : ''}. A quark never comes out alone: that is confinement.${r ? ` In the chamber: ${r.txt}.` : sub && (sub.o || sub.p) ? ' (It is gone from the chamber, so nothing changed there.)' : ''}`;
  renderInspect();
}
/* A photon, neutrino or unstable particle picked with the Inspect tool (R.selX: { kind: exo | flight | ray, o }). */
const XP_NAME = { Pcs4459: 'Strange pentaquark Pcs(4459)⁰', Pcsb4459: 'Antipentaquark P̄cs(4459)⁰', Omccc: 'Triple-charm Ωccc⁺⁺ (predicted, not yet seen)', Omcccb: 'Anti-Ωccc⁻⁻ (predicted, not yet seen)', A2pi: 'Pionium (π⁺π⁻ atom)', TMp: 'True muonium, para (predicted, not yet seen)', TMo: 'True muonium, ortho (predicted, not yet seen)', pHe: 'Antiprotonic helium (p̄He⁺)', LQs: 'Leptoquark, single (hypothetical; made as u + g → LQ + e⁺)', qRem: 'Proton remnant (u d), joined to its leptoquark', LQ: 'Leptoquark (hypothetical; made with its antiparticle)', LQb: 'Anti-leptoquark (hypothetical)', nuS: 'Sterile neutrino (hypothetical dark matter)', HNL: 'Heavy neutral lepton (hypothetical)', G2370: 'Glueball candidate η(2370) (hypothetical as a glueball)', Rg: 'Gluino R-hadron (hypothetical)', Rgb: 'Anti-R-hadron (hypothetical)', neut: 'Neutralino (hypothetical dark matter)', Zp: 'Z′ boson (hypothetical)', mCP: 'Millicharged particle (hypothetical)', mCPb: 'Millicharged antiparticle (hypothetical)', BH: 'Microscopic black hole (hypothetical)',
  X3872: 'X(3872): a charm tetraquark', Tcc: 'Tcc(3875)⁺: a double-charm tetraquark', Tccb: 'Anti-Tcc(3875)⁻', LL6He: 'Double-Λ hypernucleus ⁶ΛΛHe', ahy1_2: 'Antihyperhydrogen-4',
  wimp: 'WIMP (hypothetical dark matter)', axion: 'Axion (hypothetical dark matter)', slet: 'Strangelet (hypothetical strange matter)', mono: 'Magnetic monopole (hypothetical)', Sx: 'Sexaquark (hypothetical dark matter)', Sxb: 'Antisexaquark (hypothetical)', Ap: 'Dark photon X17 (hypothetical)',
  Pc4312: 'Pentaquark Pc(4312)⁺', Pc4440: 'Pentaquark Pc(4440)⁺', Pc4457: 'Pentaquark Pc(4457)⁺', Pcs4338: 'Strange pentaquark Pcs(4338)⁰', Pcb4312: 'Antipentaquark P̄c(4312)⁻', Pcb4440: 'Antipentaquark P̄c(4440)⁻', Pcb4457: 'Antipentaquark P̄c(4457)⁻', Pcsb4338: 'Antipentaquark P̄cs(4338)⁰', dstar: 'Hexaquark candidate d*(2380)', Pn: 'Protonium (a proton and an antiproton going round each other)', eaq: 'Hydrated electron (an electron held by the water round it)', pPs: 'Para-positronium (an electron and a positron, spins opposite)', oPs: 'Ortho-positronium (an electron and a positron, spins parallel)', 'Lc+': 'Charmed lambda baryon', 'Lcb-': 'Charmed antilambda', Bs0: 'Strange B meson', Bsb0: 'Strange anti-B meson', Lb0: 'Bottom lambda baryon', Lbb0: 'Bottom antilambda', Jpsi: 'J/psi meson (charmonium)', Ups: 'Upsilon meson (bottomonium)', // (Realistic particles 5, 1.27)
  'W+': 'W⁺ boson (a carrier of the weak force)', 'W-': 'W⁻ boson (a carrier of the weak force)', Z0: 'Z⁰ boson (the neutral carrier of the weak force)', H0: 'Higgs boson (the Higgs field’s particle)', // (1.27; H0: feature 25)
  Mu: 'Muonium (an electron orbiting a μ⁺: a light hydrogen)', muP: 'Muonic hydrogen (a muon orbiting a proton)', muD: 'Muonic deuterium', muT: 'Muonic tritium', muHe: 'Muonic helium ion: the muon stuck to an α', 'mu-': 'Muon', 'mu+': 'Antimuon', 'pi+': 'Positive pion', 'pi-': 'Negative pion', pi0: 'Neutral pion', 'K+': 'Positive kaon', 'K-': 'Negative kaon',
  K0S: 'Neutral kaon, short-lived (K-short)', K0L: 'Neutral kaon, long-lived (K-long)', eta: 'Eta meson', Lam: 'Lambda baryon', Lamb: 'Antilambda', 'tau-': 'Tau lepton', 'tau+': 'Antitau',
  'Sig+': 'Positive sigma baryon', 'Sig-': 'Negative sigma baryon', Xi0: 'Neutral xi baryon', 'Xi-': 'Negative xi baryon', 'Omg-': 'Omega baryon',
  'Sigb-': 'Antisigma, negative', 'Sigb+': 'Antisigma, positive', Xib0: 'Neutral antixi', 'Xib+': 'Positive antixi', 'Omgb+': 'Antiomega',
  rho0: 'Neutral rho meson', 'rho+': 'Positive rho meson', 'rho-': 'Negative rho meson', omega: 'Omega meson', phi: 'Phi meson', 'Ks+': 'K-star, positive', 'Ks-': 'K-star, negative', Ks0: 'K-star, neutral', Ksb0: 'Anti-K-star, neutral',
  Dpp: 'Delta++ baryon', Dp: 'Delta+ baryon', D0: 'Delta0 baryon', Dm: 'Delta− baryon', Dbmm: 'Anti-delta−−', Dbm: 'Anti-delta−', Db0: 'Anti-delta0', Dbp: 'Anti-delta+' };
const XP_QUARKS = { X3872: 'c c̄ u ū (four quarks: a D⁰ and a D̄*⁰ barely bound, or one bag)', Tcc: 'c c ū d̄ (a D⁰ and a D*⁺ barely bound)', Tccb: 'c̄ c̄ u d', Sx: 'u u d d s s (six quarks, compact)', Sxb: 'ū ū d̄ d̄ s̄ s̄',
  LL6He: '⁴He (2 p, 2 n) and two Λ (u d s)', ahy1_2: 'p̄ n̄ n̄ and a Λ̄ (ū d̄ s̄)', slet: 'about as many u, d and s quarks, in one bag',
  Pc4312: 'u u d c c̄ (five quarks: as a Σc⁺⁺ and a D⁻ held together, or one bag)', Pc4440: 'u u d c c̄ (five quarks)', Pc4457: 'u u d c c̄ (five quarks)', Pcs4338: 'u d s c c̄ (five quarks)', Pcb4312: 'ū ū d̄ c̄ c', Pcb4440: 'ū ū d̄ c̄ c', Pcb4457: 'ū ū d̄ c̄ c', Pcsb4338: 'ū d̄ s̄ c̄ c', dstar: 'u u u d d d (six quarks; or two Δ baryons bound: its nature is still argued)', 'pi+': 'u d̄', 'pi-': 'd ū', pi0: 'a mix of u ū and d d̄', 'K+': 'u s̄', 'K-': 's ū', K0S: 'a mix of d s̄ and s d̄', K0L: 'a mix of d s̄ and s d̄', eta: 'a mix of u ū, d d̄ and s s̄', Lam: 'u d s', Lamb: 'ū d̄ s̄', 'Sig+': 'u u s', 'Sig-': 'd d s', Xi0: 'u s s', 'Xi-': 'd s s', 'Omg-': 's s s',
  'Sigb-': 'ū ū s̄', 'Sigb+': 'd̄ d̄ s̄', Xib0: 'ū s̄ s̄', 'Xib+': 'd̄ s̄ s̄', 'Omgb+': 's̄ s̄ s̄',
  Omccc: 'c c c', Omcccb: 'c̄ c̄ c̄', Pcs4459: 'u d s c c̄', 'Lc+': 'u d c', 'Lcb-': 'ū d̄ c̄', Bs0: 's b̄', Bsb0: 'b s̄', Lb0: 'u d b', Lbb0: 'ū d̄ b̄', Jpsi: 'c c̄', Ups: 'b b̄' }; // (Realistic particles 5, 1.27)
const XP_ABOUT = {
  Pcs4459: 'LHCb’s second strange pentaquark (2021): five quarks with a strange one, seen falling apart to J/ψ and Λ.',
  Omccc: 'A baryon of three charm quarks, as the Ω⁻ is of three strange ones: lattice QCD puts it at 4.8 GeV. Not yet seen: it needs three charm quarks made close together.',
  A2pi: 'A π⁺ and a π⁻ orbiting each other, made at CERN (DIRAC). It lives 3 fs and its lifetime measures how pions scatter at low energy.',
  TMp: 'A μ⁺ and a μ⁻ bound like positronium, 207 times smaller. QED predicts it exactly; no one has made it yet (experiments are trying).',
  TMo: 'True muonium with the muons’ spins parallel: it decays to an electron–positron pair. Predicted, not yet seen.',
  pHe: 'A helium atom with one electron replaced by an antiproton. A few percent of antiprotons stopped in helium end up in states that live microseconds instead of picoseconds; ASACUSA uses them to weigh the antiproton.',
  LQs: 'A leptoquark made alone, as the LHC can: a quark of one proton and a gluon of the other make it and a positron. The rest of that proton flies on, colour-joined to it; when it decays to an electron and an up quark, that quark and the remnant become hadrons together, so the charge stays whole.',
  qRem: 'What is left of a proton whose up quark was taken: a u d pair with a third of a charge. It cannot fly alone: it becomes hadrons with the leptoquark’s quark.',
  LQ: 'A boson that would turn quarks into leptons, as unified theories want. Its charge is a third (−⅓: it decays to an electron and an up quark) and it carries colour, so it is made with its antiparticle, and the two decay together. Leptoquarks were the favourite answer to odd B-meson decays until LHCb remeasured them in 2022 and found the Standard Model.',
  LQb: 'The leptoquark’s antiparticle: it decays to a positron and an up antiquark.',
  nuS: 'A neutrino that feels no force but gravity, mixing slightly with the others. At 7.1 keV it could be dark matter, decaying (very rarely) to a neutrino and a 3.55 keV X-ray: a line once claimed in galaxy clusters, not seen by XRISM in 2025. The lighter, eV kind was all but ruled out in 2025 (MicroBooNE, KATRIN).',
  HNL: 'A heavy relative of the sterile neutrino. Partners like it would explain why neutrinos are so light (the seesaw); if it is its own antiparticle it decays to e⁻π⁺ and e⁺π⁻ alike, breaking lepton number.',
  G2370: 'A particle made of gluons alone, as the theory of the strong force predicts. BESIII found in 2024 that the η(2370) has a glueball’s mass and spin; whether it is one is not settled.',
  Rg: 'Supersymmetry’s partner of the gluon, long-lived, dressed in quarks: a heavy, slow, charged track. Searched for at the LHC up to 2.3 TeV; it ends as a neutralino and hadrons.',
  Rgb: 'The R-hadron’s antiparticle.',
  neut: 'The lightest supersymmetric particle: stable, neutral, a classic WIMP. It touches nuclei as the WIMP does here.',
  Zp: 'A heavier copy of the Z boson, predicted by many unified theories. None below 5.5 TeV (ATLAS, 2026); it would decay as the Z does.',
  mCP: 'A particle with a thousandth of the electron’s charge: barely ionizing, nearly invisible. Some dark sectors predict them.',
  mCPb: 'The millicharged particle’s antiparticle.',
  BH: 'If gravity grows strong at TeV energies (extra dimensions), colliders could make black holes. One evaporates at once in Hawking radiation, every kind of particle at once. None seen below about 11 TeV (CMS, 2026).',
  X3872: 'The first exotic charm meson (Belle, 2003): too heavy and too narrow for a plain c c̄ pair. It sits right at the D⁰D̄*⁰ threshold.',
  Tcc: 'Two charm quarks and two light antiquarks (LHCb, 2021): the longest-lived exotic hadron known, 0.36 keV under the D*⁺D⁰ threshold.',
  Tccb: 'The antiparticle of the Tcc⁺.',
  LL6He: 'Two Λ hyperons on a helium-4 core, seen once in an emulsion at KEK (the Nagara event, 2001). The two Λ attract each other a little (0.6 MeV).',
  ahy1_2: 'The heaviest antimatter hypernucleus found (STAR, 2024, 16 of them): its mean life matches its matter twin’s, as CPT symmetry says.',
  wimp: 'A heavy particle that only weakly touches matter, a leading dark-matter idea. None seen: here at the largest rate experiments still allow.',
  axion: 'A very light particle proposed to fix a puzzle of the strong force; a dark-matter candidate. A magnetic field can turn it into a photon.',
  slet: 'A lump of up, down and strange quarks. If strange matter is more stable than nuclei, a strangelet would swallow neutrons and grow.',
  mono: 'An isolated north or south pole. Dirac showed one would make electric charge come in whole units; none found (MoEDAL, ATLAS).',
  Sx: 'A tightly bound uuddss, stable if lighter than two protons and electrons; proposed as dark matter. Not seen (BaBar searched).',
  Sxb: 'The sexaquark’s antiparticle.',
  Ap: 'A heavy partner of the photon that mixes with it weakly. ATOMKI saw a bump at 17 MeV in nuclear decays (X17); PADME and others are checking.',
  mu: 'A heavy electron (207 times its mass). Cosmic-ray muons reach the ground only because time dilation stretches their 2.2 µs life.',
  pi: 'The lightest meson, a quark and an antiquark; pions carry the force that binds nuclei.',
  K: 'A meson with a strange quark; only the weak force can change strangeness, so it lives long.',
  eta: 'A neutral meson; it decays almost at once to photons or pions.',
  Lam: 'A baryon like a neutron, with a strange quark in place of a down quark.',
  Sig: 'A baryon with one strange quark; the charged ones live about 0.1 ns and decay to a nucleon and a pion.',
  Xi: 'A baryon with two strange quarks; it decays to a Λ and a pion, and the Λ decays in turn: a cascade.',
  Omg: 'Three strange quarks; its discovery in 1964 confirmed the quark model.',
  hy: 'A nucleus holding a Λ. Pauli exclusion does not keep it out of the lowest orbit, so it sinks deep and can bind a nucleus that would otherwise fall apart (⁸Be). It lives about as long as a free Λ.',
  tau: 'The heaviest lepton (3,477 electron masses), heavy enough to decay into pions.',
  W: 'A carrier of the weak force, the one that turns a neutron into a proton in β decay (there through a W far too heavy to make: it is borrowed for 10⁻²⁶ s). Made for real only above about 80 GeV. Above about 100 GeV the weak force and electromagnetism are one force (electroweak); the W and Z are heavy, and the photon is not, because of the Higgs field. Its decays follow the weak force’s handedness: it acts on left-handed particles only.',
  Z: 'The neutral carrier of the weak force, a heavy cousin of the photon (91 GeV). It decays into any fermion pair light enough: quarks (two jets of hadrons), charged leptons, or neutrinos, which leave unseen; that invisible 20% told LEP there are three light neutrino kinds.',
  H: 'The particle of the Higgs field, a ripple in the field that fills all space (125 GeV, found at CERN in 2012). The field’s value everywhere gives the W and Z their masses (so the weak force is short-ranged while the photon is massless) and the quarks and charged leptons theirs; most of a proton’s mass is not from it but from the energy of its quarks and gluons. Spin 0, the only fundamental particle without spin. It lives 1.6×10⁻²² s and decays mostly to the heaviest pair it can make: b b̄ 58%, a W pair 21% (one W virtual: 125 GeV is too little for two), gluons, τ τ, c c̄, a Z pair, and rarely two photons (0.23%), the decay it was found in. Made at the LHC mostly by two gluons fusing, about one collision in a billion.' }; // (W, Z: 1.27; H: feature 25)
function hypName(sp) { const d = XP[sp]; if (d.anti) return `Anti-${ELEMENTS[d.Z].name.toLowerCase()}-${d.Z + d.N + 1} antihypernucleus (${d.Z + d.N === 2 ? 'the antihypertriton' : nucSymA(d.Z, d.N, true) + ' with a Λ̄'})`; return `${ELEMENTS[d.Z].name}-${d.Z + d.N + 1} hypernucleus (${d.Z + d.N === 2 ? 'the hypertriton' : nucSym(d.Z, d.N) + ' with a Λ'})`; } // (an antihypernucleus, 1.39.6)
function selXHead() {
  const X = R.selX; if (!X) return null;
  if (X.kind === 'exo') return X.o.dead ? null : [X.o.x, X.o.y];
  if (X.kind === 'flight') return W.flights.includes(X.o) ? lightHead(X.o, 'flight') : null;
  return W.rays.includes(X.o) && rayFrac(X.o) < 1 ? lightHead(X.o, 'ray') : null;
}
/* (1.27) A muon's spin in Inspect: its direction, the field and its precession there. */
function muSpinRows(I) {
  const s = I.s, ang = Math.round(Math.atan2(s[1], s[0]) * 180 / Math.PI), f = Math.abs(I.f);
  const fq = (v) => (v >= 1e9 ? fmtNum(v / 1e9, 4) + ' GHz' : v >= 1e6 ? fmtNum(v / 1e6, 4) + ' MHz' : v >= 1e3 ? fmtNum(v / 1e3, 4) + ' kHz' : fmtNum(v, 3) + ' Hz');
  const dir = W.d3 ? `(${s.map(v => fmtNum(v, 2)).join(', ')})` : `${ang}° from +x, in the plane`;
  const how = I.free ? 'a bare or bonded muon: 135.5 MHz a tesla' : I.eSpin > 0 ? 'muonium, its electron along the field: ν₁₂ (1.39 MHz a gauss at low field)' : 'muonium, its electron against the field: ν₃₄ (near the hyperfine 4,463 MHz at low field; it averages out)';
  return [['Muon spin', dir], ['Precession', f ? `${fq(f)} in ${fmtTesla(Math.abs(I.B))} (${how}); a turn every ${fmtTime(1 / f)}` : `none: no magnetic field here (${how})`]];
}
function selXHTML() {
  const X = R.selX, o = X.o, kv = [], live = !!selXHead();
  let title, sym, col, about, status;
  const hz = (E) => { const f = E / 4.135667696e-15; return f >= 1e18 ? fmtNum(f / 1e18, 3) + ' EHz' : f >= 1e15 ? fmtNum(f / 1e15, 3) + ' PHz' : f >= 1e12 ? fmtNum(f / 1e12, 3) + ' THz' : fmtNum(f / 1e9, 3) + ' GHz'; };
  if (X.kind === 'exo') {
    const d = XP[o.sp], m = d.res && o.m > 0 ? o.m : d.m; // (a resonance: its own mass, drawn from its width, 1.27)
    title = XP_NAME[o.sp] || (d.hyp ? hypName(o.sp) : o.lab); sym = d.sym || o.lab; // (d.sym: a short symbol where the label is long, the pentaquarks', 1.28.3) col = `rgb(${d.col.join(',')})`;
    const beta = o.v / PHYS.C, life = d.tau * o.gam, path = beta * o.gam * 299792458 * d.tau;
    kv.push(['Charge', fmtQ(d.q)], ['Rest mass', fmtMassMeV(m, 4)]);
    if (m < 2000) kv.push(['In electron masses', fmtNum(m / 0.51099895, 4)]); // (1.39.2: its own row, and only where it helps)
    if (d.res && m !== d.m) kv.push(['Table mass', fmtMassMeV(d.m, 5)], ['Width Γ', fmtMassMeV(d.w, 3).replace('/c²', '')]); // ("Rest mass": this one's, drawn from its width)
    if (XP_QUARKS[o.sp]) kv.push(['Made of', XP_QUARKS[o.sp]]);
    if (d.hyp) kv.push(d.anti ? ['Made of', `${nucSymA(d.Z, d.N, true)} (${d.Z} p̄, ${d.N} n̄) and a Λ̄ (ū d̄ s̄)`] : ['Made of', `${nucSym(d.Z, d.N)} (${d.Z} p, ${d.N} n) and a Λ (u d s)`], [d.anti ? 'Λ̄ bound by' : 'Λ bound by', fmtE(d.BL * MEV)]);
    kv.push(...gyroRows(d.q, m / PHYS.AMU_MEV, o.gam, o.v, o.x, o.y, null));
    if (d.hypo) kv.push(['Status', 'hypothetical']); // (1.39, item 103)
    if (d.unseen) kv.push(['Status', 'predicted, not yet seen']); // (1.39.3)
    if (o.sp === 'wimp') kv.push(['Cross section', `${fmtSci(DKM.sigN, 2)} cm² a nucleon (LZ 2024 limit), × A² × (μ_A/μ_n)² a nucleus`], ['Shown', W.ultra ? 'at that rate' : '10²³ times as often']);
    if (o.sp === 'axion') kv.push(['Coupling to light', `g = ${fmtSci(DKM.gAg, 2)} GeV⁻¹ (CAST 2024 limit)${W.ultra ? '' : ', shown 10¹⁷ times larger'}`], ['Chance to be a photon so far', `${fmtNum(100 * Math.sin(o.axA || 0) ** 2, 3)} %`]);
    if (o.sp === 'slet') { const A = o.A || d.B; kv.push(['Baryon number A', String(A)], ['Energy a baryon', `${fmtNum(sletMass(A) / A, 4)} MeV (n: 939.6)`]); }
    if (o.sp === 'mono') kv.push(['Magnetic charge', '68.5 e (Dirac’s: e/2α)'], ['Ionizes as a charge of', fmtNum(DKM.monoG * o.v / PHYS.C, 3) + ' e (68.5 β)']);
    if (o.sp === 'LL6He') kv.push(['Both Λ bound by', fmtE(d.BLL * MEV)]);
    kv.push(['Kinetic energy', fmtE(o.KE)], ['Total energy', fmtE(o.KE + m * 1e6)], ['Speed', fmtSpeed(o.v)], ['Lorentz factor γ', fmtNum(o.gam, 4)],
      ...(isFinite(d.tau) ? [['Mean life at rest', fmtTime(d.tau)], ['Mean life moving (γτ)', fmtTime(life)], ['Mean distance before decaying', fmtLen(path)]] : [['Mean life', 'stable']]), // (stable: no ∞, no "— km", 1.39.2)
      !d.dec.length && !d.hyp ? null : d.hyp ? ['Decays by', `Λ → p π⁻ or n π⁰ inside (mesonic, ${Math.round(100 * hypMesonic(d.Z + d.N + 1))}%), or Λp → np and Λn → nn (non-mesonic: 176 MeV to the two nucleons, which usually break the nucleus)`] : ['Decays to', (d.ew ? ewDecList(o.sp) : d.dec.map(([b, ps]) => [b, ps.map(t => labelOf(item(t))).join(' ')])).map(([b, dt]) => `${dt} (${b >= 0.9995 ? '100' : b >= 0.01 ? (100 * b).toFixed(b > 0.995 ? 2 : 1) : (100 * b).toPrecision(2)}%)`).join('; ')]);
    about = d.atom ? `An atom with a muon in place of its electron. The muon is 207 times heavier, so its orbit is 207 times smaller (about 0.03 nm → 0.00025 nm): the atom is neutral and tiny, and slips between molecules. Its muon moves to a heavier hydrogen isotope it meets; a muonic tritium atom catches a deuteron into the molecule dμt, where the two nuclei sit so close that they fuse within a picosecond. It bounces off the nuclei it passes (elastic scattering, measured: about 10⁻²⁰ cm² for μp + p), which slows it to the gas's temperature; the scattering size is enlarged here, as for every nuclear process, and it bounces off any nucleus (1.28.1), except in the ultra-realistic mode, where it is hydrogen's measured size off hydrogen only. Bound by ${fmtE(d.Eb * 1e6)}.`
      : d.stuck ? 'The muon has stuck to the helium nucleus made in a catalysed fusion: bound to a charge of +2, it can no longer catalyse; it will decay where it is.'
      : XP_ABOUT[o.sp] || XP_ABOUT[d.hyp ? 'hy' : d.ew ? o.sp[0] : ['mu', 'pi', 'K', 'tau', 'Lam', 'Sig', 'Xi', 'Omg', 'eta'].find(k => o.sp.startsWith(k))] || ''; // (none for the others: they had the η's words, "a neutral meson", for a B⁺ or a Λc, until 1.28.1; the info box below says what each is) // (d.ew: W and Z, 1.27)
    if (d.pn) { // (protonium, 1.28.3: where it is in its fall, instead of a mean life it does not have)
      const f = o.pnT0 !== undefined ? Math.min(1, Math.max(0, (W.t - o.pnT0) / PN_T)) : 0, n0 = o.pnN0 || 30, n1 = o.pnN1 || 2, n = Math.max(n1, Math.round(n0 - (n0 - n1) * f));
      for (let i = kv.length - 1; i >= 0; i--) if (/^(Mean life|Mean distance|Decays to)/.test(kv[i][0])) kv.splice(i, 1);
      kv.push(['Orbit', `n = ${n} (caught at n = ${n0}; annihilates from n = ${n1})`], ['Size', `${fmtNum(n * n * 5.77e-4, 3)} Å, the radius of its orbit (n² × 0.000577 Å)`], ['Annihilates in', fmtTime(Math.max(0, PN_T - (W.t - (o.pnT0 || W.t))) * PHYS.TU_S) + ' (about five pions, and the X-rays of its fall)']);
      about = 'Protonium: an antiproton caught by a hydrogen atom, the two going round each other. Each is 1,836 times an electron’s mass, so the orbits are about 900 times smaller than hydrogen’s; caught high, near an atom’s size, it falls inward level by level, giving off X-rays, until the two touch and annihilate. Here its fall takes 1 ps, the time it takes in a liquid (longer in a gas).';
    }
    if (d.aq) { // (the hydrated electron, 1.29 item 59: what holds it, instead of a mean life)
      for (let i = kv.length - 1; i >= 0; i--) if (/^(Mean life|Mean distance|Decays to|Speed|Kinetic|Lorentz|Total energy)/.test(kv[i][0])) kv.splice(i, 1);
      kv.push(['Bound by', `${fmtE(EAQ.E)} (the water round it; ${fmtE(EAQ.vbe)} to free it at once)`], ['Size', 'a cavity about 2.5 Å across, its electron spread over the six or so waters round it'],
        ['Moves', 'by diffusion, 4.9×10⁻⁵ cm²/s, drawn toward ions near it'], ['Ends', 'meeting a cation within 2.5 Å (H₃O⁺, a metal ion): handed back as a free electron and captured']);
      about = 'An electron that has slowed in water and is held there by the water molecules round it, which turn their hydrogen ends toward it. It absorbs red light (720 nm), which is why water under radiation glows faintly blue to the eye.';
    }
    if (d.ps) { // (positronium, 1.27: its state, binding and life here)
      const I = psInfo(o);
      kv.push(['State', I.para ? 'para-positronium: the two spins opposite (a singlet), 1 in 4' : 'ortho-positronium: the two spins parallel (a triplet), 3 in 4'], ['Binding', `${fmtE(I.Eb)} (half hydrogen\u2019s)`], ['Size', `${fmtNum(I.size, 3)} Å, the radius of its orbit (twice hydrogen\u2019s)`],
        ['Annihilates into', I.para ? '2γ, 511 keV each, back to back' : '3γ sharing 1,022 keV in a plane (in matter mostly 2γ by pick-off)'],
        ['Expected life here', `${fmtTime(I.life)}${I.po > 0 ? ` (pick-off ${fmtTime(1 / I.po)} at ${fmtNum(I.rho, 2)}× water\u2019s electron density${I.conv > 0 ? `, spin turned by O\u2082 in ${fmtTime(1 / I.conv)}` : ''})` : ' (in vacuum)'}`]);
      about = `Positronium is an electron and a positron going round each other, an atom with no nucleus. ${I.para ? 'Para-positronium annihilates in 125 ps.' : 'Ortho-positronium would live 142 ns in vacuum (at this timescale that is forever: speed decay up in Lab to see it), but in matter its positron meets an electron of the molecules round it within nanoseconds (pick-off).'}`;
    }
    const sp = o.spin && RP.mu ? muSpinInfo(o) : null;
    if (sp) kv.push(...muSpinRows(sp));
    if (d.tau < 1e-15) about += ` This one lives so briefly that it decays on average ${fmtLen(path)} from where it was made${path < 1e-14 ? ', less than the width of a nucleus' : path < 1e-10 ? ', less than the width of an atom' : ''}.`; // (from its own distance: a still pentaquark said "a few nanometres" beside 0.000075 fm, bug B18, 1.30)
    else if (path > 1e-6 && isFinite(path)) about += ` Moving this fast it would cross ${fmtLen(path)} on average before decaying, far more than this chamber, so it leaves it — unless decay is sped up (Lab → Decay speed).`;
    status = live ? 'In flight' : o.fate ? o.fate[0].toUpperCase() + o.fate.slice(1) : 'Gone';
  } else {
    const E = o.E, nu = X.kind === 'ray' && o.nu;
    if (nu) {
      title = ({ e: 'Electron ', mu: 'Muon ', tau: 'Tau ' })[o.fl || 'e'] + (o.anti ? 'antineutrino' : 'neutrino'); sym = nuLab(o.anti, o.fl); col = 'rgb(120,255,170)';
      const lag = 0.8 * 0.8 / (2 * E * E); // (1 − v/c for a mass under 0.8 eV)
      kv.push(['Energy', fmtE(E)], ['Charge', '0'], ['Mass', 'under 0.8 eV/c² (not yet measured; a millionth of an electron’s)'], ['Speed', lag < 1e-6 ? `c, to within ${lag.toExponential(0)}` : fmtSpeed(PHYS.C * (1 - lag))]);
      if (o.how) kv.push(['Made by', o.how]);
      about = 'A neutrino feels only the weak force and gravity, so it passes through the chamber, and through the whole Earth, almost never touching anything. It carries its energy away with it (Data → Ledger counts it as escaped). Pauli predicted it in 1930 to explain the energy missing in β decay.';
    } else {
      const nm = PHYS.HC / E, w = wavelengthText(E);
      title = 'Photon: ' + (E >= 1.24e5 ? 'a γ ray' : E >= 124 ? 'an X-ray' : nm < 380 ? 'ultraviolet light' : nm <= 780 ? 'visible light' : 'infrared light'); sym = 'γ';
      const c = photonColor(E); col = `rgb(${c.join(',')})`;
      kv.push(['Energy', fmtE(E)], ['Wavelength', w.lam], ['Frequency', hz(E)], ['Momentum', fmtE(E) + '/c'], ['Speed', 'c, 299,792,458 m/s'], ['Mass, charge', '0, 0']);
      if (o.lab && !/^(γ|X-ray|UV|IR|\d)/.test(o.lab)) kv.push(['Given off by', o.lab.split(' ')[0] + ' (one of its own lines)']);
      const tgt = X.kind === 'flight' ? (o.hit && o.hit.p ? speciesLabel(o.hit.p) : '') : o.hitP;
      kv.push(['Heading for', tgt ? `${tgt}, which it will meet` : 'the wall: nothing is in its way']);
      if (RP.pol) kv.push(['Polarization', polText(o)]); // (Realistic particles 7, 1.27)
      about = E >= 1.24e5 ? 'A γ ray comes from a nucleus or from matter and antimatter annihilating. It is the same thing as light, a photon, a million times more energetic: it can knock electrons out of atoms, scatter off them (Compton) or, above 1.022 MeV, turn into an electron and a positron near a nucleus.'
        : 'A photon is one packet of light: its energy is fixed by its colour (E = hc/λ), and it always moves at c. An atom can only absorb or give off photons whose energy matches a jump between its own levels, which is why each element has its own colours.';
    }
    status = live ? 'In flight' : X.kind === 'flight' || o.hitP || o.landed ? 'Arrived' : nu ? 'Gone: it left the chamber' : 'Gone: it left the chamber, or was absorbed';
  }
  return `<div class="ins-head"><div class="tilebox" style="border-color:${col}"><span class="s">${esc(sym)}</span></div><div><b>${esc(title)}</b><div class="note">${esc(status)}</div></div></div>
    ${kvHTML(kv)}${about ? `<p class="note">${esc(about)}</p>` : ''}${infoPHTML(X.kind === 'exo' ? infoKeyX(o.sp) : X.kind === 'ray' && o.nu ? 'nu' : X.o && X.o.E >= 1.24e5 ? 'gamma' : 'photon')}${X.kind === 'exo' ? quarkSecHTML(qSubject(null, X)) : ''}${X.kind === 'exo' && live && !o.xb ? '<div class="row" style="justify-content:flex-start"><button class="btn small" data-act="delx">Delete</button></div>' : ''}`; // (Delete, as an atom's card has: muonic hydrogen and the other particles in flight had none, 1.26)
}
/* Pinned Inspect cards (1.32 item 82): the pin on a card keeps that particle's card (its head and numbers, updated
   live) above the next one, up to three, each closed with its own ×, so two particles can be compared. */
const PINS = [], PIN_MAX = 3;
function pinToggle(p) { const i = PINS.indexOf(p); if (i >= 0) PINS.splice(i, 1); else { PINS.push(p); if (PINS.length > PIN_MAX) PINS.shift(); } }
/* (1.39.2; the owner, a screenshot of the Z′'s card: "some of these panels on certain particles look very messy, can you
   clean them up a bit") A card's rows: a short value on the right, as before; a long one (over 26 characters) on its
   own full-width line under its name, in the reading font, left-aligned; a list ("a; b; c": decays, isotopes) one item
   a line, its share on the right. */
function fmtQ(q) { const t = Math.round(q * 3); const f = Math.abs(q * 3 - t) < 1e-9 && t % 3 ? (Math.abs(t) === 1 ? '⅓' : Math.abs(t) === 2 ? '⅔' : `${Math.abs(t)}/3`) : String(Math.abs(q)); return q > 0 ? '+' + f : q < 0 ? '−' + f : '0'; } // (a leptoquark's −⅓, 1.39.2)
function kvHTML(kv) {
  return `<dl class="kv">${kv.filter(Boolean).map(([k, v]) => { // (a null row: none, as a stable particle's decays)
    const t = String(v);
    if (t.length <= 26) return `<dt>${esc(k)}</dt><dd>${esc(t)}</dd>`;
    const parts = t.split('; ');
    if (parts.length > 2) return `<dt class="w">${esc(k)}</dt><dd class="w"><ul class="kvl">${parts.map(x => { const m = /^(.*?)\s*\(([^()]*%)\)$/.exec(x); return m ? `<li><span>${esc(m[1])}</span><b>${esc(m[2])}</b></li>` : `<li><span>${esc(x)}</span></li>`; }).join('')}</ul></dd>`;
    return `<dt class="w">${esc(k)}</dt><dd class="w">${esc(t)}</dd>`;
  }).join('')}</dl>`;
}
function renderInspect() { renderInspect1(); pinsDraw(); fitTiles($('tp-inspect')); }
/* (1.39.1, the owner's screenshot: "monopole" ran far out of the card's symbol tile) A symbol too wide for its tile is
   drawn smaller, to fit; the size is measured once for each symbol and kept. */
const TILE_FIT = new Map();
function fitTiles(root) {
  if (!root) return;
  for (const e of root.querySelectorAll('.tilebox .s')) {
    const t = e.textContent; if (t.length < 3) continue;
    let fs = TILE_FIT.get(t);
    if (fs === undefined) {
      e.style.fontSize = ''; const box = e.parentElement.clientWidth - 8, w = e.scrollWidth;
      if (!(box > 0) || !(w > 0)) continue; // (not laid out: hidden)
      fs = w > box ? Math.max(9, Math.floor(parseFloat(getComputedStyle(e).fontSize) * box / w)) : 0;
      TILE_FIT.set(t, fs);
    }
    e.style.fontSize = fs ? fs + 'px' : '';
    if (fs) e.style.top = (22 + (30 - fs) * 0.45) + 'px'; else e.style.top = '';
  }
}
function pinsDraw() {
  for (let i = PINS.length - 1; i >= 0; i--) if (!PINS[i] || PINS[i].dead) PINS.splice(i, 1);
  const box = $('tp-inspect'); if (!box || !PINS.length) return;
  const wrap = document.createElement('div'); wrap.className = 'ins-pins';
  PINS.forEach((q, i) => {
    const c = document.createElement('div'); c.className = 'ins-pin';
    if (!renderInspect1(c, q)) return;
    c.insertAdjacentHTML('afterbegin', `<button class="pin-x" data-unpin="${i}" title="Unpin this card" aria-label="Unpin this card">×</button>`);
    wrap.appendChild(c);
  });
  wrap.onclick = (e) => { const b = e.target.closest('[data-unpin]'); e.stopPropagation(); if (b) { PINS.splice(+b.dataset.unpin, 1); renderInspect(); return; }
    const c = e.target.closest('.ins-pin'); if (c && c._p && !c._p.dead) { R.sel = c._p; renderInspect(); } }; // (a click on a pinned card inspects that particle)
  box.prepend(wrap);
}
function renderInspect1(pinBox, pinP) {
  const box = pinBox || $('tp-inspect');
  if (pinBox) { const p = pinP && !pinP.dead ? pinP : null; if (!p) return false; pinBox._p = p; return inspectBuild(box, p, true); }
  if (QV.drag && performance.now() - QV.drag.at < 3000) return; // (pulling a quark: the card stays as it is until it is let go)
  QV.drag = null;
  if (R.selX && !R.sel) {
    box.innerHTML = selXHTML(); _insCv = null; restoreScroll('tp-inspect');
    box.onclick = (e) => { const b = e.target.closest('[data-act="delx"]'); if (!b || !R.selX || R.selX.kind !== 'exo') return; const o = R.selX.o; undoMark('Delete'); if (!o.dead) { o.dead = true; o.fate = 'deleted'; R.msel.delete(o); log('tool', `Deleted ${o.lab}`); } R.selX = null; renderInspect(); }; // (as the Erase tool takes one, 1.26)
    return;
  }
  const p = R.sel && !R.sel.dead ? R.sel : null;
  if (p) return inspectBuild(box, p, false);
  {
    box.innerHTML = `<div class="empty"><b>Nothing selected.</b> Pick the Inspect tool (I) and click any particle to see its electron configuration, bonds, nucleus and energies. Photons, neutrinos, and pions, kaons and muons in flight can be clicked too.</div>`;
    _insCv = null; restoreScroll('tp-inspect'); return;
  }
}
function inspectBuild(box, p, pinned) {
  const ke = p.rad ? p.KE : W.d3 ? 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy + p.vz * p.vz) : 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy);
  const speed = shownSpeed(p); // (relativistic from its energy: a fast 3-D particle's stored v can pass c, 1.26 bug fix)
  const kv = [];
  let head = '', pills = '', extra = '', bareNote = '';
  if (p.k === ELEC || p.k === POS) {
    head = `<div class="ins-head"><div class="tilebox" style="border-color:${p.k === ELEC ? E_COL : POS_COL}"><span class="s">${p.k === ELEC ? 'e⁻' : 'e⁺'}</span><span class="q">${p.k === ELEC ? '−1' : '+1'}</span></div>
      <div><div class="ins-title">${p.k === ELEC ? 'Free electron' : 'Positron'}</div><div class="ins-sub">Lepton · spin ½ · ${p.k === ELEC ? 'matter' : 'antimatter'}</div></div></div>`;
    pills = `<span class="pill em">${p.rad ? 'ionizing track' : p.fast ? 'fast' : 'thermal'}</span>`;
    kv.push(['Mass', '9.109×10⁻³¹ kg (1/1836 of a proton)'], ['Kinetic energy', fmtE(ke)], ['Speed', fmtSpeed(speed)]);
    kv.push(...gyroRows(p.q, PHYS.ME, p.rad ? 1 + p.KE / (PHYS.ME * PHYS.AMU_MEV * 1e6) : 1, speed, p.x, p.y, p));
    if (p.k === POS) extra = `<p class="note">Meeting an electron, it annihilates into two 511 keV gamma rays. An antiproton captures it to make antihydrogen.</p>`;
  } else if (p.Z === 0) {
    head = `<div class="ins-head"><div class="tilebox"><span class="z">0</span><span class="a">1</span><span class="s">n</span><span class="q">neutral</span></div>
      <div><div class="ins-title">Neutron</div><div class="ins-sub">Baryon · udd quarks · ${massText('939.6 MeV/c²')}</div></div></div>`;
    pills = `<span class="pill hot">t½ 10.2 min (β⁻ → p + e⁻ + ν̄)</span>`;
    kv.push(['Kinetic energy', fmtE(ke)], ['Speed', fmtSpeed(speed)], ['Kind', ke < 1 ? 'thermal (slow)' : ke < 1e5 ? 'epithermal' : 'fast']);
    if (RP.nuc) kv.push(...nucSpinRows(p)); // (Realistic particles 6, 1.27)
    extra = `<p class="note">With no charge, neutrons pass through electron clouds and only interact when they meet a nucleus or another neutron: scattering, capture or fission (and above about 300 MeV, pions).</p>`;
  } else {
    const el = p.el, nuc = p.nuc || nuclideInfo(p.Z, p.N), A = p.Z + p.N;
    const qs = p.q ? (Math.abs(p.q) > 1 ? Math.abs(p.q) : '') + (p.q > 0 ? '+' : '−') : '';
    const mol = linked(p) ? molecule(p) : null, mname = mol ? moleculeName(mol) : null;
    const lep = p.anti ? 'positron' : 'electron', aq = p.anti ? -p.q : p.q; // aq > 0: short of leptons (a cation)
    const iso = elemName(p) + '-' + A;
    const title = p.ne === 0 ? (p.anti ? (p.Z === 1 && p.N === 0 ? 'Antiproton' : `Anti-${nucName(p.Z, p.N).toLowerCase()} nucleus`)
      : p.Z === 1 && p.N === 0 ? 'Proton' : p.Z === 2 && p.N === 2 ? 'Alpha particle' : nucName(p.Z, p.N) + ' nucleus')
      : iso + (aq ? (aq > 0 ? ' cation' : ' anion') : '');
    const muT = p.mu ? (p.ne === 0 ? 'Antimuon (μ⁺)' : 'Muonium' + (aq ? (aq > 0 ? ' cation' : ' anion (muonide)') : '')) : null; // (1.12: an H atom whose nucleus is a μ⁺)
    const icl = p.ne > 0 && (p.q || (mol && mol.some(a => a.q))) ? ionicCluster(p) : null, itx = icl && ionicText(icl, true);
    const sub = (p.ne === 0 ? `Bare ${p.anti ? 'antinucleus' : 'nucleus'}: no ${lep}s` : (p.anti ? 'Antimatter · ' : '') + (p.muB && p.muB.zx ? `Exotic atom, to the outside ${el.name.toLowerCase()}` : CAT_NAMES[el.cat] || '') + (mol ? ` · in ${hill(mol)}${mname ? ' (' + mname + ')' : ''}` : '') + (itx ? ` · held ionically in ${itx}` : ''))
      + (p.Z > Z_TABLE ? ' · never made in any lab: its properties are predictions' : '');
    head = `<div class="ins-head"><div class="tilebox" style="border-color:${atomColor(p)}"><span class="z">${p.anti ? '−' : ''}${p.Z}</span><span class="a">${p.mu ? '' : A}</span><span class="s">${p.mu ? 'Mu' : p.muB && p.muB.zx ? esc(elSym(p)) : symHTML(el.sym, p.anti)}</span><span class="q">${qs || 'neutral'}</span></div>
      <div><div class="ins-title">${esc(muT || title)}</div><div class="ins-sub">${esc(sub)}</div></div></div>`;
    pills = p.mu ? `<span class="pill hot">its muon decays: mean life 2.197 µs (e⁺ + νₑ + ν̄μ)</span>` : `<span class="pill ${nuc.stable || bareStable(nuc, p) ? 'good' : 'hot'}">${esc(nuc.stable ? 'stable nucleus' : lifeText(nuc, p))}</span>`;
    if (!nuc.stable && nuc.modes.length) pills += `<span class="pill hot">${esc(nuc.modes.map(m => modeLabel(m.mode)).join(' / '))}</span>`;
    if (bareStable(nuc, p)) bareNote = `<p class="note">It decays only by pulling in one of its own electrons (electron capture), and it has none: stripped bare it cannot decay, as bare ⁷Be in storage rings does not. Give it an electron (right-click → Add electron) and its half-life applies again.</p>`;
    { const fr = p.cap - Math.round(bondsUsed(p)); if (p.ne > 0 && fr > 0 && !el.dblock) pills += `<span class="pill em">radical: ${fr} free valence</span>`; } // (a bond-order member's: from its orders, 1.40.1)
    if (p.ne > 0 && unpairedOf(p) > 0) pills += `<span class="pill em">paramagnetic</span>`;
    if (FERRO[p.Z] && (p.tLocal || 0) < FERRO[p.Z][0]) pills += `<span class="pill em">ferromagnetic (Curie ${FERRO[p.Z][0]} K)</span>`;
    if (p.anti) pills += `<span class="pill" style="color:${PBAR_COL};border-color:${PBAR_COL}">antimatter: annihilates on contact with matter</span>`;
    if (p.muB && p.muB.zx === 1) { // (an exotic atom of the realistic-particle switch: its state, the lines its cascade gave off, 1.27)
      const I = xaInfo(p), ch = ELEMENTS[p.Z - 1], lines = (I.lines || []).slice().sort((u, v) => v[0] - u[0]).slice(0, 4); // (the strongest lines first)
      pills += `<span class="pill hot">muonic atom: a μ⁻ in its 1s orbit (n = 1), mean life here ${fmtTime(I.tau)}</span>`;
      kv.push(['Muon', `bound by ${fmtE(I.Eb)} in 1s, ${Math.round(207 * xaMred('mu-', p.Z, p.N) / MU_M)} times closer in than a 1s electron; ${I.from ? `came over from ${I.from} into n = ${I.n0}` : `caught into n = ${I.n0}`}; captured by the nucleus (μ⁻ + p → n + ν) ${Math.round(100 * I.cap)}% of the time, else it decays in orbit (μ⁻ → e⁻ ν̄ₑ νμ)`]);
      kv.push(['Cascade', `${lines.length ? 'X-rays ' + lines.map(l => `${fmtE(l[0])} (${l[1]}→${l[2]})`).join(', ') : 'no X-rays'}${I.aug ? `; ${I.aug} Auger electron${I.aug > 1 ? 's' : ''}` : ''}`]);
      kv.push(['Chemistry', `its electrons see Z − 1 = ${p.Z - 1}: to the outside an atom of ${ch.name.toLowerCase()} (its valence, bonds and size)`]);
    } else if (p.muB && p.muB.zx > 1) { // (several muons, 1.40.1)
      const k = p.muB.zx, mus = muList(p.muB), ch = ELEMENTS[p.Z - k], an = p.muB.sp === 'mu+', mu = an ? 'μ⁺' : 'μ⁻', [lc, ld] = muRates(p.Z, p.N);
      const by = new Map(); for (const u of mus) by.set(u.n, (by.get(u.n) || 0) + 1);
      const lines = (p.muB.lines || []).slice().sort((u, v) => v[0] - u[0]).slice(0, 4);
      pills += `<span class="pill hot">${k} ${mu} in orbit: ${[...by].sort((a, b) => a[0] - b[0]).map(([n, m]) => `${m} in n = ${n}`).join(', ')}; each lives about ${fmtTime(1 / (lc + ld))} in 1s</span>`;
      kv.push(['Muons', mus.map((u, j) => `${ordinal(j + 1)} ${fmtE(u.Eb)} (n = ${u.n})`).join(', ') + `; each sees the nucleus less the muons inside it and part of those beside it; one at a time they decay or are taken by the nucleus`]);
      kv.push(['Cascade', `${lines.length ? 'X-rays ' + lines.map(l => `${fmtE(l[0])} (${l[1]}→${l[2]})`).join(', ') : 'no X-rays'}${p.muB.aug ? `; ${p.muB.aug} Auger electron${p.muB.aug > 1 ? 's' : ''}` : ''}`]);
      kv.push(['Chemistry', `its electrons see Z − ${k} = ${p.Z - k}: to the outside ${p.ne ? 'an atom' : 'an ion'} of ${ch.name.toLowerCase()}`]);
    } else if (p.muB) { const [lc, ld] = muRates(p.Z, p.N); pills += `<span class="pill hot">muonic atom: a μ⁻ in its innermost orbit, mean life ${fmtTime(1 / (lc + ld))}</span>`; kv.push(['Muon', `bound by ${fmtE(p.muB.Eb)}, 207 times closer in than a 1s electron; captured by the nucleus (μ⁻ + p → n + ν) ${Math.round(100 * lc / (lc + ld))}% of the time, else it decays in orbit`]); } // (a muonic atom showed as a plain atom, 1.26 bug fix)
    if (p.ne > 0) {
      kv.push([p.anti ? 'Positrons' : 'Electrons', `${p.ne} (${configString(p.Z, p.ne)})`]);
      kv.push([p.anti ? 'Valence positrons' : 'Valence electrons', String(p.val)]);
      if (!el.dblock || p.bonds.length || p.bom) kv.push(['Bonds used / capacity', `${bondsUsed(p)} / ${p.cap}${BO.any && p.bom ? ' (this step\u2019s bond orders)' : ''}`]);
      if (p.lp) kv.push(['Lone pairs', String(p.lp)]);
      kv.push(['Charge', (p.q > 0 ? '+' : '') + p.q + (Math.abs(p.qp) > 0.005 ? ` (partial ${p.qp > 0 ? '+' : ''}${p.qp.toFixed(2)})` : '')]);
      kv.push(['Next ionization energy', fmtE(ionE(p.Z, p.ne) * muIonF(p))]); // (muonium as hydrogen: its own reduced mass, 1.27)
      if (el.en) kv.push(['Electronegativity', el.en.toFixed(2)]);
      if (el.ea) kv.push([p.anti ? 'Positron affinity' : 'Electron affinity', fmtE(el.ea)]);
    } else kv.push(['Charge', (p.anti ? '−' : '+') + p.Z]);
    kv.push(['Mass', fmtMassU(p.m, 6)], ['Kinetic energy', fmtE(ke)], ['Speed', fmtSpeed(speed)]);
    kv.push(...gyroRows(p.ne > 0 ? p.q : (p.anti ? -1 : 1) * p.Z, p.m, p.rad ? 1 + p.KE / (p.m * PHYS.AMU_MEV * 1e6) : 1, speed, p.x, p.y, p));
    if (p.tLocal && p.ne > 0) kv.push(['Local temperature', fmtT(p.tLocal)]);
    if (p.mu && p.spin && RP.mu) kv.push(...muSpinRows(muSpinInfo(p))); // (μSR, 1.27)
    if (p.mu) { kv.push(['Nucleus', 'μ⁺, a positive muon (207 electron masses, 1/9 of a proton)']); extra = `<p class="note">Muonium is a hydrogen atom with a positive muon for its nucleus: the same size and nearly the same binding (13.5 eV), a ninth of the mass, so it moves three times faster at a given temperature and reacts as hydrogen does, with strong isotope effects (Mu + Cl₂ → MuCl + Cl).</p>`; }
    else kv.push(['Nucleus', p.anti ? `${p.Z} p̄ + ${p.N} n̄` : `${p.Z} p + ${p.N} n`], ['Binding energy', A > 1 ? `${fmtE(bindingE(p.Z, p.N) * 1e6, 5)} (${fmtE(bindingE(p.Z, p.N) / A * 1e6, 4)} per nucleon)` : '—']);
    if (p.anti) extra = `<p class="note">Antimatter mirrors matter: the same masses, energy levels, spectra and bonds, with every charge reversed (CPT symmetry). Touching ordinary matter, its positrons annihilate with electrons (two 511 keV γ rays) and each antinucleon with a nucleon (pions and γ rays, about 1.9 GeV).</p>`;
    if (RP.nuc && !p.mu) kv.push(...nucSpinRows(p)); // (its spin, moment and precession, Realistic particles 6, 1.27)
    if (p.iso) { pills += `<span class="pill hot">${esc(isoLabel(p))}: an isomer ${fmtE(p.iso.lev * 1e3)} above its ground state, half-life ${fmtTime(p.iso.t12)}</span>`; kv.push(['Isomer', `${fmtE(p.iso.lev * 1e3)} kept in the nucleus; it decays to the ground state by its γ line${glCascade(p.Z, p.N, p.iso.lev) ? 's ' + glCascade(p.Z, p.N, p.iso.lev).map(l => fmtE(l * 1e3)).join(' + ') : ''}`]); }
    if (!nuc.stable && nuc.modes.length) kv.push(['Decay energy', nuc.modes.map(m => `${modeLabel(m.mode)}: Q ${fmtE(m.Q * 1e6)}`).join('; ')]);
    if (mol) {
      const bonds = [];
      for (const bd of p.bonds) { const o = other(bd, p); bonds.push(`${elSym(p)}${['', '–', '=', '≡'][bd.order]}${elSym(o)} ${fmtE(bd.D)}, ${fmtA(dist(p, o))}`); }
      const lm = libMatch(mol) || libMatch(mol, true); // (heavy water: water's entry)
      const about = lm ? `<section class="group"><h3>Molecule</h3><p class="note"><b>${esc(mname || lm.name)}</b> (${esc(isoFormula(mol))}, ${mol.length} atoms). ${esc(p.anti ? 'The antimatter twin of ' + lm.name.toLowerCase() + '.' : lm.note)}</p></section>` : '';
      extra = about + `<section class="group"><h3>Bonds</h3><p class="note">${bonds.map(esc).join('<br>')}</p></section>`;
    }
  }
  const lepW = p.anti ? 'a positron' : 'an electron';
  const pspec = p.k === NUC && p.Z > 0 && !p.mu /* (muonium: not an isotope of hydrogen to keep, 1.26 bug fix) */ ? isoSpec(p.Z, p.Z + p.N, p.ne ? p.q : 0, p.ne === 0, p.anti) : null, sf = pspec ? saveBtnFace(pspec) : null;
  const actions = p.k === NUC && p.Z > 0 ? `<div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap">
      <button class="btn small" data-act="ion" ${p.ne > 0 ? '' : 'disabled'}>Remove ${lepW}</button>
      <button class="btn small" data-act="add" ${p.ne < p.Z + maxExtraElectrons(p.Z) ? '' : 'disabled'}>Add ${lepW}</button>
      ${sf ? `<button class="btn small savebtn" data-act="save" aria-pressed="${sf.on}" title="${esc(sf.title)}">${sf.text}</button>` : ''}
      ${RP.nuc && !p.mu && (nucSpin(p.Z, p.N) || {}).mu ? `<button class="btn small" data-act="nmr" title="A 90° pulse on every ${esc(nucSym(p.Z, p.N))} in the box: their spins tip over and precess in the field, and their signal's frequency is measured">NMR pulse</button>` : ''}
      <button class="btn small" data-act="pin" aria-pressed="${PINS.includes(p)}" title="Keep this card above the next one you inspect (up to three)">${PINS.includes(p) ? 'Pinned' : 'Pin'}</button>
      <button class="btn small" data-act="del">Delete</button></div>` : `<div class="row" style="justify-content:flex-start;gap:8px"><button class="btn small" data-act="pin" aria-pressed="${PINS.includes(p)}" title="Keep this card above the next one you inspect (up to three)">${PINS.includes(p) ? 'Pinned' : 'Pin'}</button><button class="btn small" data-act="del">Delete</button></div>`;
  if (pinned) { box.innerHTML = `${head}${kvHTML(kv)}`; return true; }
  const od = box.querySelector('#insOrbs'); if (od) UI.orbOpen = od.open;
  const sd = box.querySelector('#insSolver'); if (sd) UI.solverOpen = sd.open;
  if (W.d3) { const kms = 1e-13 / PHYS.TU_S, f = (a, b, c, k, d) => [a, b, c].map(v => (v * k).toFixed(d)).join(', '); kv.push(['Position (x, y, z)', f(p.x, p.y, p.z, 1, 2) + ' Å'], ['Velocity (vx, vy, vz)', f(p.vx, p.vy, p.vz, kms, 2) + ' km/s']); } // (3-D: where it is in the box, and its motion in depth too)
  const orbs = (p.k === NUC && p.Z > 0 && p.ne > 0 ? solverSectionHTML(p) + orbSectionHTML(p) : '') +
    (p.k === NUC && p.Z + p.N > 0 && p.nuc && !p.nuc.stable && !p.nuc.unbound ? chainSectionHTML(p.Z, p.N, p.anti) : '');
  box.innerHTML = `${head}<div>${pills}</div>
    ${p.k === NUC && p.Z > 0 ? `<canvas class="bohr" id="insBohr" aria-label="${R.view.bohr === 'orb' && p.ne > 0 ? 'Electron density' : 'Shell diagram'}"></canvas>` : ''}
    ${kvHTML(kv)}${orbs}${bareNote}${extra}${(() => { const k = infoKeyP(p); return k ? infoPHTML(k) : p.k === NUC && p.Z > 0 && !p.mu ? infoElHTML(p.Z, p.anti) : ''; })()}${quarkSecHTML(qSubject(p))}${actions}`; // (info: the particle's, or the element's for an atom, 1.28.1)
  for (const cv of box.querySelectorAll('canvas.orbcv')) drawOrbThumb(cv, p, +cv.dataset.i);
  const nd = box.querySelector('#insOrbs'); if (nd) nd.addEventListener('toggle', () => { UI.orbOpen = nd.open; });
  const cd = box.querySelector('#insChain'); if (cd) cd.addEventListener('toggle', () => { UI.chainOpen = cd.open; });
  const sv = box.querySelector('#insSolver'); if (sv) sv.addEventListener('toggle', () => { UI.solverOpen = sv.open; });
  const pc = box.querySelector('#solverPlot'); if (pc) drawSolverPlot(pc, _solved.get(p.Z * 512 + p.ne));
  box.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'ion' || a === 'add' || a === 'del') undoMark({ ion: 'Remove an electron', add: 'Add an electron', del: 'Delete' }[a]);
    if (a === 'ion') userIonize(p); else if (a === 'add') userAddElectron(p);
    else if (a === 'save') myIsoToggle(pspec);
    else if (a === 'del') { kill(p); R.sel = null; }
    else if (a === 'solve') runSolver(p.Z, p.ne);
    else if (a === 'pin') pinToggle(p);
    else if (a === 'nmr') { const G = nmrPulse(p.Z, p.N); if (G) log('tool', `NMR: a 90° pulse on ${G.n0} ${nucSym(p.Z, p.N)} nucle${G.n0 === 1 ? 'us' : 'i'}`); } // (1.27)
    renderInspect();
  };
  _insCv = $('insBohr');
  drawInspectBohr();
  restoreScroll('tp-inspect');
}
/* A charged particle in a magnetic field goes round a circle: its size and how often it turns (relativistic: γ m v / qB),
   for Inspect. (A slow particle in a strong field circles on a loop far smaller than an atom, and looks still.) */
function gyroRows(q, mU, gam, v, x, y, p) {
  if (!q || !(v > 0)) return [];
  const B = Bfield(x, y, p); if (!B) return [];
  const om = Math.abs(q * B * PHYS.LOR / ((gam || 1) * mU)), r = v / om, f = om / (2 * Math.PI) / PHYS.TU_S;
  const d = 2 * r, ds = d >= 1e4 ? fmtLen(d * 1e-10) : d >= 0.01 ? fmtA(d) : `${d.toExponential(1).replace('e', '×10^').replace(/\^(-?\d+)/, (m, e) => sup(e))} Å`;
  return [['Circle in the field', `${ds} across, ${fmtNum(f, 3)} turns per second (B = ${fmtTesla(Math.abs(B))})`]];
}
/* A nucleus's spin, moment and Larmor precession, and the NMR signal after a pulse (Realistic particles 6, 1.27: hep.js). */
function nucSpinRows(p) {
  const s = nucSpin(p.Z, p.N), rows = [];
  if (!s) return [['Nuclear spin', 'not in the table of measured moments']];
  if (!s.I) return [['Nuclear spin', 'I = 0 (even protons and neutrons): no magnetic moment']];
  rows.push(['Nuclear spin', `I = ${spinTxt(s.I)}, magnetic moment ${s.mu > 0 ? '+' : '−'}${fmtNum(Math.abs(s.mu), 4)} μN (γ/2π = ${fmtNum(Math.abs(s.f), 4)} MHz/T)`]);
  const B = Math.abs(Bfield(p.x, p.y, p));
  if (B > 0) rows.push(['Larmor precession', `${fmtNum(Math.abs(s.f) * B, 4)} MHz in ${fmtTesla(B)}: one turn in ${fmtTime(1 / (Math.abs(s.f) * B * 1e6))}`]);
  const r = nmrRead();
  if (r && r.Z === p.Z && r.N === p.N && r.n) rows.push(['NMR signal', `${r.n} nucle${r.n === 1 ? 'us' : 'i'}, ${fmtTime(r.t)} after the pulse: turning at ${fmtNum(r.f / 1e6, 5)} MHz${r.B ? ` (${fmtNum(r.f / 1e6 / Math.abs(r.B), 5)} MHz per tesla of ${fmtTesla(Math.abs(r.B))})` : ' (no field: it does not turn)'}, ${Math.round(100 * r.amp)}% in phase`]);
  return rows;
}
function fmtSpeed(v) { // v in Å/tu
  const ms = v * PHYS.V_MS, b = ms / 299792458;
  if (b >= 0.5) { // near light: enough digits to stay below c, and the share of c (299,792 km/s rounded to three figures read "300,000")
    const dec = clamp(Math.ceil(-Math.log10(Math.max(1e-15, 1 - b))), 1, 12);
    return `${(ms / 1e3).toLocaleString('en-US', { maximumFractionDigits: clamp(dec - 3, 0, 9) })} km/s (${(100 * b).toFixed(dec)}% of c)`;
  }
  return ms >= 1e3 ? fmtNum(ms / 1e3, 3) + ' km/s' : ms.toPrecision(3) + ' m/s'; // (12,300 km/s, never 1.23e+4)
}
function drawInspectBohr() {
  const cv = _insCv, p = R.sel;
  if (!cv || !p || p.dead) return;
  const w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  const dpr = R.dpr;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } // (the height too: the graph grows a row for each quantity picked, and a canvas left at its old height was stretched to fit, 0.94)
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = CHAMBER.bg0; ctx.fillRect(0, 0, w, h);
  const saved = R.ctx; R.ctx = ctx;
  const r = Math.min(w, h) * 0.36;
  if (p.ne > 0 && R.view.bohr === 'orb') drawInspectOrbitals(ctx, p, w, h);
  else if (p.ne > 0) drawBohr(ctx, p, w / 2, h / 2 - 8, r, UI.vis, atomColor(p));
  else { nucleusBeads(ctx, w / 2, h / 2, Math.min(40, 8 + 3 * Math.cbrt(p.Z + p.N)), p.Z, p.N, 1, p.anti); }
  R.ctx = saved;
}

/* The selected atom's electron density, with a scale bar. */
function drawInspectOrbitals(ctx, p, w, h) {
  const O = orbitalSet(p.Z, p.ne), D = Math.min(w, h - 20), cx = w / 2, cy = (h - 20) / 2 + 2;
  const sp = orbSprite(p.Z, p.ne, D * R.dpr, true);
  ctx.globalCompositeOperation = 'lighter';
  if (sp) ctx.drawImage(sp, cx - D / 2, cy - D / 2, D, D);
  ctx.globalCompositeOperation = 'source-over';
  drawSprite(ballSprite(p.anti ? PBAR_COL : P_COL, 2.4), cx, cy);
  const pxA = D / (2 * O.rmax); // pixels per ångström
  let L = 0.1;
  for (const v of [0.1, 0.2, 0.5, 1, 2, 5]) if (v * pxA <= w * 0.3) L = v;
  ctx.strokeStyle = CHAMBER.text; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(10, h - 10); ctx.lineTo(10 + L * pxA, h - 10); ctx.stroke();
  ctx.font = '500 10.5px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = CHAMBER.text; ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left'; ctx.fillText(`${L} Å`, 14 + L * pxA, h - 6.5);
  ctx.textAlign = 'right'; ctx.fillStyle = CHAMBER.dim; ctx.fillText('slice through the nucleus', w - 9, h - 6.5);
}
/* The atom solver (solver.js) in the inspector: on request, a self-consistent quantum calculation of this
   atom's or ion's electrons, with the orbital energies and sizes it finds and its radial charge density. The
   result also takes over this species' pictures in the Orbitals view. */
const _solved = new Map(); // Z·512 + ne → result
function runSolver(Z, ne) {
  const key = Z * 512 + ne;
  if (_solved.has(key)) return;
  const res = solveAtom(Z, ne);
  res.unbound = !res.ok && ne > Z; // an extra electron with no bound state
  _solved.set(key, res);
  if (res.ok && useSolverOrbitals(res)) { _orbThumbs.clear(); for (const k of [..._orbSpr.keys()]) if (k.startsWith(key + ':')) _orbSpr.delete(k); }
  UI.solverOpen = true; { const sd = $('insSolver'); if (sd) sd.open = true; } // (the card reads its open state back as it redraws)
  log('tool', `Solver: ${ELEMENTS[Z].sym}${ne !== Z ? sup((Math.abs(Z - ne) > 1 ? Math.abs(Z - ne) : '') + (ne < Z ? '+' : '-')) : ''} ${res.ok ? `converged in ${res.iters} rounds (${res.ms} ms)` : res.unbound ? ': the extra electron is not bound' : 'did not converge'}`);
}
function solverSectionHTML(p) {
  const key = p.Z * 512 + p.ne, res = _solved.get(key), sp = (p.anti ? barSym(p.el.sym) : p.el.sym) + (p.q ? sup((Math.abs(p.q) > 1 ? Math.abs(p.q) : '') + (p.q > 0 ? '+' : '-')) : '');
  const open = UI.solverOpen ? ' open' : '';
  if (!res) return `<details class="solver" id="insSolver"${open}><summary>Quantum solver <span>not run yet</span></summary>
    <p class="note">Solves the Schrödinger equation for ${esc(sp)}'s ${p.ne} electron${p.ne > 1 ? 's' : ''}: each one moving in the field of the nucleus and the average charge of all the others, over and over until that field stops changing (a self-consistent field). It finds every orbital's energy and size, and the Orbitals view then draws ${esc(sp)} from them.</p>
    <button class="btn small" data-act="solve">Solve ${esc(sp)}</button></details>`;
  if (!res.ok) return `<details class="solver" id="insSolver"${open}><summary>Quantum solver <span>${res.unbound ? 'not bound' : 'no answer'}</span></summary>
    <p class="note">${res.unbound ? `No orbital holds the last electron: ${esc(sp)} is not bound. Its extra electrons are pushed away by the others more strongly than the nucleus can hold them, so in empty space it sheds them at once.` : 'The calculation did not settle for this ion.'}</p></details>`;
  const top = res.orbitals.reduce((a, o) => (o.e > a.e ? o : a), res.orbitals[0]);
  const book = ionE(p.Z, p.ne), fr = (r) => fmtA(r);
  const O = orbitalSet(p.Z, p.ne);
  const rows = res.orbitals.map(o => `<tr><td><b>${o.n}${LLET[o.l]}${sup(o.c)}</b></td><td>${fmtE(-o.e).replace(/^/, '−')}</td><td>${fr(o.rMean)}</td></tr>`).join('');
  return `<details class="solver" id="insSolver"${open}><summary>Quantum solver <span>${esc(sp)}, ${res.iters} rounds, ${res.ms} ms</span></summary>
    <canvas class="solverplot" id="solverPlot" aria-label="Radial charge density of each subshell"></canvas>
    <table class="soltab"><thead><tr><th>Subshell</th><th>Energy</th><th>Mean radius</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="note"><b>Ionization energy</b>: ${fmtE(-top.e)} from the solver (the energy of the outermost electron, ${top.n}${LLET[top.l]}), ${book > 0 && isFinite(book) ? `measured ${fmtE(book)}` : 'not measured'}.
    Hartree–Fock–Slater: the electrons' exchange in Slater's local form (Xα), Latter's correction far out. It leaves out relativity, which pulls heavy atoms' inner and s electrons in (gold's 6s comes out 2.7 eV too shallow), and the electrons' spins (half-filled p shells come out 1–3 eV too shallow). The plot shows where the electrons are: the charge in each thin shell around the nucleus, r on a log scale; each peak is a shell.</p></details>`;
}
/* The radial charge density 4πr²ρ(r) of each subshell, stacked (colours as in the Orbitals view), r on a log axis. */
function drawSolverPlot(cv, res) {
  if (!cv || !res || !res.ok) return;
  const w = cv.clientWidth || 300, h = cv.clientHeight || 150, dpr = R.dpr;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = CHAMBER.bg0; ctx.fillRect(0, 0, w, h);
  const r = res.r, n = r.length, x0 = Math.log10(Math.max(1e-3, 0.3 * res.orbitals.reduce((m, o) => Math.min(m, o.rMean), 1e9)));
  const x1 = Math.log10(Math.min(r[n - 1], 4 * res.orbitals.reduce((m, o) => Math.max(m, o.rMean), 0)));
  const px = (rr) => 6 + (Math.log10(rr) - x0) / (x1 - x0) * (w - 12), pad = 16;
  // the density per log r (so equal areas mean equal charge): u(r)·r
  const tot = new Float64Array(n);
  for (const o of res.orbitals) for (let i = 0; i < n; i++) tot[i] += o.c * o.P[i] * o.P[i] * r[i];
  let ymax = 0; for (let i = 0; i < n; i++) if (r[i] >= Math.pow(10, x0) && r[i] <= Math.pow(10, x1)) ymax = Math.max(ymax, tot[i]);
  const py = (v) => h - pad - v / ymax * (h - pad - 8);
  const acc = new Float64Array(n);
  const subs = res.orbitals.slice().sort((a, b) => a.rMean - b.rMean);
  for (const o of subs) {
    const col = hexc(ORB_COL[o.l] || '#ffffff');
    ctx.beginPath();
    let first = true;
    for (let i = 0; i < n; i++) { if (r[i] < Math.pow(10, x0) || r[i] > Math.pow(10, x1)) continue; const v = acc[i] + o.c * o.P[i] * o.P[i] * r[i]; if (first) { ctx.moveTo(px(r[i]), py(acc[i])); first = false; } ctx.lineTo(px(r[i]), py(v)); }
    for (let i = n - 1; i >= 0; i--) { if (r[i] < Math.pow(10, x0) || r[i] > Math.pow(10, x1)) continue; ctx.lineTo(px(r[i]), py(acc[i])); }
    ctx.closePath(); ctx.fillStyle = rgba(col, 0.55); ctx.fill();
    for (let i = 0; i < n; i++) acc[i] += o.c * o.P[i] * o.P[i] * r[i];
  }
  ctx.strokeStyle = 'rgba(235,242,250,0.9)'; ctx.lineWidth = 1.3; ctx.beginPath();
  let first = true;
  for (let i = 0; i < n; i++) { if (r[i] < Math.pow(10, x0) || r[i] > Math.pow(10, x1)) continue; if (first) { ctx.moveTo(px(r[i]), py(tot[i])); first = false; } else ctx.lineTo(px(r[i]), py(tot[i])); }
  ctx.stroke();
  ctx.font = '500 10px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = CHAMBER.dim; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (let d = Math.ceil(x0); d <= Math.floor(x1); d++) {
    const x = px(Math.pow(10, d));
    ctx.fillRect(x, h - pad, 1, 4);
    ctx.fillText(d === 0 ? '1 Å' : d < 0 ? (d === -1 ? '0.1 Å' : d === -2 ? '0.01 Å' : '10' + sup(d) + ' Å') : fmtNum(Math.pow(10, d), 3) + ' Å', clamp(x, 18, w - 18), h - 3);
  }
}
/* Decay chain: where this nucleus goes, step by step, on a chart of the nuclides (neutrons across, protons up),
   with each step's half-life; α steps run diagonally down, β⁻ up-left, β⁺ and electron capture down-right. */
const CHAIN_COL = { a: '#f0b44c', 'b-': '#4da8ff', 'b+': '#ff6fc8', ec: '#45c7b0', p: '#ff5a4e', n: '#a9b4c2', bn: '#7f9cff', '2p': '#ff5a4e', '2n': '#a9b4c2', sf: '#ff8a3d' };
function chainSectionHTML(Z, N, anti) {
  const ch = decayChain(Z, N, 40);
  if (ch.length < 2 && !ch[0].mode) return '';
  const Ns = ch.map(c => c.N), Zs = ch.map(c => c.Z), n0 = Math.min(...Ns), n1 = Math.max(...Ns), z0 = Math.min(...Zs), z1 = Math.max(...Zs);
  const cols = n1 - n0 + 1, rows = z1 - z0 + 1, cell = clamp(Math.floor(Math.min(300 / cols, 150 / rows)), 6, 26);
  const W2 = cols * cell + 6, H2 = rows * cell + 6, cx = (c) => 3 + (c.N - n0 + 0.5) * cell, cy = (c) => 3 + (z1 - c.Z + 0.5) * cell;
  const sym = (c) => c.Z > 0 ? nucSymA(c.Z, c.N, anti) : nucSym(c.Z, c.N);
  let g = '';
  for (let i = 0; i + 1 < ch.length; i++) { // arrows first, under the squares
    const a = ch[i], b = ch[i + 1], col = CHAIN_COL[a.mode] || '#999';
    g += `<line x1="${cx(a)}" y1="${cy(a)}" x2="${cx(b)}" y2="${cy(b)}" stroke="${col}" stroke-width="${Math.max(1.2, cell / 9)}" stroke-linecap="round"/>`;
  }
  ch.forEach((c, i) => {
    const s = cell - 2, x = cx(c) - s / 2, y = cy(c) - s / 2, col = c.stable ? '#2b8a3e' : CHAIN_COL[c.mode] || '#999';
    if (i === 0) g += `<rect x="${x - 2.5}" y="${y - 2.5}" width="${s + 5}" height="${s + 5}" rx="${Math.min(5, s / 3)}" fill="none" stroke="#ffffff" stroke-width="1.6"/>`; // this nucleus
    g += `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${Math.min(4, s / 4)}" fill="${c.stable ? 'var(--ch-bg)' : col}" stroke="${col}" stroke-width="1.2"><title>${esc(sym(c))}: ${c.stable ? 'stable' : 't½ ' + fmtTime(c.t12) + (c.est ? ' (est.)' : '') + ', ' + modeLabel(c.mode)}</title></rect>`;
  });
  const end = ch[ch.length - 1];
  const list = ch.map((c, i) => `<li${i === 0 ? ' class="now"' : ''}><b>${esc(sym(c))}</b>${c.stable ? '<span class="st">stable</span>' :
    `<span>${esc(fmtTime(c.t12))}${c.est ? ' (est.)' : ''}</span><i style="color:${CHAIN_COL[c.mode] || '#999'}">${esc(MODE_SHORT[c.mode] || c.mode)}${c.br < 0.995 ? ` ${(c.br * 100).toPrecision(2)}%` : ''} →</i>`}</li>`).join('');
  const total = ch.reduce((s, c) => s + (c.stable || !isFinite(c.t12) ? 0 : c.t12), 0);
  return `<details class="chain" id="insChain"${UI.chainOpen === false ? '' : ' open'}><summary>Decay chain <span>${ch.length - 1} step${ch.length > 2 ? 's' : ''} to ${esc(end.stable ? sym(end) : end.mode === 'sf' ? 'fission' : sym(end))}</span></summary>
    <svg class="chainsvg" viewBox="0 0 ${W2} ${H2}" width="${W2}" height="${H2}" role="img" aria-label="Decay chain on a chart of the nuclides">${g}</svg>
    <ol class="chainlist">${list}</ol>
    <p class="note">Each step follows the likeliest decay (the less likely branches are left out). Neutrons across, protons up: α decay takes two of each, β⁻ turns a neutron into a proton, β⁺ and electron capture the reverse. The half-lives add to about ${esc(fmtTime(total))} for the whole chain, dominated by the slowest step.</p></details>`;
}
/* Inspector list of an atom's occupied subshells, each drawn on its own with its radial nodes. */
function orbSectionHTML(p) {
  const O = orbitalSet(p.Z, p.ne), open = UI.orbOpen === undefined ? R.view.bohr === 'orb' : UI.orbOpen;
  const fr = (r) => fmtA(r);
  return `<details class="orbs" id="insOrbs"${open ? ' open' : ''}><summary>Orbitals <span>${O.subs.length} subshell${O.subs.length > 1 ? 's' : ''}</span></summary>
    <div class="orb-grid">${O.subs.map((s, i) => `<figure><canvas class="orbcv" data-i="${i}" aria-label="${s.n}${LLET[s.l]} subshell"></canvas>
      <figcaption><b>${s.n}${LLET[s.l]}${sup(s.c)}</b><span>Z<sub>eff</sub> ${s.zeff.toFixed(2)}</span><span>r̄ ${fr(s.rMean)}</span></figcaption></figure>`).join('')}</div>
    <p class="note">Hydrogen-like orbitals with Slater's screened charge Z<sub>eff</sub>, sized by Slater's rules and filled by Hund's rule. Each is a slice through the nucleus in the chamber's plane; dark rings are radial nodes. r̄ is the mean distance from the nucleus. They are drawn from the atom's configuration and do not steer its motion.</p></details>`;
}
const _orbThumbs = new Map();
function drawOrbThumb(cv, p, i) {
  const N = Math.max(32, Math.round((cv.clientWidth || 72) * R.dpr)), key = `${p.Z}:${p.ne}:${i}:${N}`;
  let c = _orbThumbs.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N);
    if (img && img.data) { img.data.set(orbitalPixels(orbitalSet(p.Z, p.ne), N, i)); g.putImageData(img, 0, 0); }
    if (_orbThumbs.size > 240) _orbThumbs.clear();
    _orbThumbs.set(key, c);
  }
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = CHAMBER.bg0; ctx.fillRect(0, 0, N, N);
  ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(c, 0, 0); ctx.globalCompositeOperation = 'source-over';
}

/* ------------------------------------------------------------------ data tab */
function speciesCounts(ionic = true) { // (ionic: ionic compounds as their formula units; off for the pressure's count of movers)
  const seen = new Set(), c = new Map();
  for (const p of W.parts) {
    if (p.dead || seen.has(p)) continue;
    let key, name = '', col = '#999', cl, ci;
    if (p.k === ELEC) { key = 'e⁻'; name = 'free electrons'; col = E_COL; }
    else if (p.k === POS) { key = 'e⁺'; name = 'positrons'; col = POS_COL; }
    else if (p.Z === 0) { key = p.anti ? 'n̄' : 'n'; name = p.anti ? 'antineutrons' : 'neutrons'; col = p.anti ? NBAR_COL : N_COL; }
    else if (ionic && p.ne > 0 && (p.q || (linked(p) && molecule(p).some(a => a.q))) && (cl = ionicCluster(p)) && (ci = ionicName(cl))) { // an ionic compound: its formula units
      for (const a of cl) seen.add(a);
      key = ci.formula; name = (ci.name || 'ionic compound') + (ci.units > 1 ? ' (formula units, in contact)' : ''); col = atomColor(p);
      const e = c.get(key) || { n: 0, name, col }; e.n += ci.units; c.set(key, e); continue;
    }
    else if (linked(p)) { const m = molecule(p); for (const a of m) seen.add(a); key = isoFormula(m); name = moleculeName(m) || (p.anti ? 'antimatter molecule' : ''); col = atomColor(p); }
    else if (p.ne === 0) { key = speciesLabel(p); name = p.anti ? (p.Z === 1 && p.N === 0 ? 'antiprotons' : 'anti-' + nucName(p.Z, p.N).toLowerCase() + ' nuclei') : nucName(p.Z, p.N) + ' nuclei'; col = p.anti ? PBAR_COL : P_COL; }
    else { const aq = p.anti ? -p.q : p.q; key = speciesLabel(p) + (p.N + p.Z !== COMMON_A[p.Z] ? ` (${p.Z + p.N})` : ''); name = elemName(p) + (aq ? (aq > 0 ? ' cations' : ' anions') : ' atoms'); col = atomColor(p); }
    seen.add(p);
    const e = c.get(key) || { n: 0, name, col }; e.n++; c.set(key, e);
  }
  return [...c.entries()].sort((a, b) => b[1].n - a[1].n);
}
/* Pressure on the walls (2-D: force per length of wall, N/m), from the walls' push averaged over about a picosecond
   (engine.js W.pWall), and Z, the ratio to an ideal gas of the same free movers (molecules and unbonded atoms) at the
   measured temperature: 1 for an ideal gas, below 1 where attractions pull the particles together (a dense gas, a
   liquid), above 1 where they are squeezed against each other. Free electrons bounce off the walls on their own and are
   not counted. */
const PRS = { sig: '', Ts: 0, Tn: 0 };
const pUnit = () => (W.d3 ? 'Pa' : 'N/m'); // (3-D: pressure is force per area)
function wallPressure(mols, T) {
  let free = 0; for (const p of W.parts) if (!p.dead && p.k === NUC && !p.bonds.length && !p.rad && !p.beam) free++;
  const d3 = !!W.d3, bd = W.box.d || W.box.h, N = mols + free, PB = W.pB; // (3-D: the six faces' area and the volume, in pascals; it was the flat perimeter and area, N/m, 1.26 sweep)
  const L = d3 ? 2 * (W.box.w * W.box.h + W.box.w * bd + W.box.h * bd) : 2 * (W.box.w + W.box.h), A = d3 ? W.box.w * W.box.h * bd : W.box.w * W.box.h;
  // averaged since the conditions last changed (box, walls, bath, what is free to move): a dilute gas hits the walls seldom
  const sig = [W.box.w, W.box.h, d3 ? bd : 0, W.wall, Math.round(Math.log(Math.max(1, W.T)) * 30), N].join();
  if (sig !== PRS.sig) { PRS.sig = sig; PRS.Ts = 0; PRS.Tn = 0; if (PB) { PB.blocks.length = 0; PB.s = 0; PB.t = 0; } }
  if (T > 0) { PRS.Ts += T; PRS.Tn++; }
  if (!N || !PB || PB.blocks.length < 4 || !PRS.Tn) return null;
  const b = PB.blocks, n = b.length; let s = 0, s2 = 0; for (const v of b) { s += v; s2 += v * v; }
  const F = s / n, se = Math.sqrt(Math.max(0, s2 / n - F * F) / n), Tm = PRS.Ts / PRS.Tn;
  const P = F / L, ideal = N * PHYS.KB * Tm / A, Z = P / ideal, zErr = se / L / ideal; // (eV/Å², 3-D eV/Å³)
  const ok = zErr < 0.15, ps = n * 0.5, k = d3 ? 1.602177e11 : 16.0218, u = pUnit();
  return { P: P * k, Z, ok, zErr, title: `The walls are pushed with ${fmtSI(P * k, u, 3)} on average over ${fmtNum(ps, 3)} ps (${d3 ? 'force per area of wall' : 'in 2-D, pressure is force per length of wall'}). An ideal gas of these ${N} free movers at ${fmtT(Tm)} would push ${fmtSI(ideal * k, u, 3)}: Z = ${Z.toFixed(2)} ± ${zErr.toFixed(2)}. ` +
    (!ok ? 'Still averaging: in a thin gas the particles hit the walls seldom.' : Z > 0.85 && Z < 1.15 ? 'It behaves like an ideal gas.' : Z <= 0.85 ? 'Below 1: the attractions between the particles pull them together, as in a dense gas or a liquid.' : 'Above 1: the particles are squeezed against each other.') };
}
function renderData() {
  const m = measure();
  let mols = 0; const seen = new Set();
  for (const p of W.parts) if (!p.dead && linked(p) && !seen.has(p)) { mols++; for (const a of molecule(p)) seen.add(a); }
  const tiles = [
    ['Measured T', fmtT(m.T)], ['Bath', W.gamma ? fmtT(W.T) : 'insulated'],
    ['Simulated time', fmtTime(W.t * PHYS.TU_S)], ['Decay speed', !W.decayOn ? 'paused' : warpWords()],
    ['Atoms & ions', String(m.atoms)], ['Molecules', String(mols)],
    ['Free electrons', String(W.nE)], ['Ionized', (m.ionFrac * 100).toFixed(0) + '%'],
  ];
  const pr = W.wall === 'reflect' ? wallPressure(mols, m.T) : null;
  if (pr) tiles.push(['Wall pressure', `${fmtSI(pr.P, pUnit(), 2)}`, pr.title], ['vs ideal gas', pr.ok ? `Z = ${pr.Z.toFixed(2)}` : 'averaging …', pr.title]);
  $('dTiles').innerHTML = tiles.map(([k, v, t]) => `<div class="tile"${t ? ` title="${esc(t)}"` : ''}><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');
  const sp = speciesCounts();
  $('dSpecies').innerHTML = sp.length ? sp.slice(0, 40).map(([k, e]) => `<tr><td class="f"><span class="sw" style="background:${e.col}"></span>${esc(k)}</td><td class="nm">${esc(e.name)}</td><td class="n">${e.n}</td></tr>`).join('')
    : '<tr><td class="nm">The chamber is empty.</td></tr>';
  const C = W.count;
  const counts = [['Bonds formed', C.bonds], ['Bonds broken', C.broken], ['Reactions', C.react], ['Electron transfers', C.xfer], ['Ionizations', C.ionize],
    ['Recombinations', C.recomb], ['Photons', C.photons], ['Fusions', C.fusion], ['Fissions', C.fission], ['Decays', C.decay], ['Neutron captures', C.ncap], ['Annihilations', C.annih], ['Stopped in the walls', C.wallStop]];
  $('dCounts').innerHTML = counts.map(([k, v]) => `<dt>${k}</dt><dd>${v.toLocaleString('en-US')}</dd>`).join('');
  const L = W.ledger;
  $('dLedger').innerHTML = [['Chemical heat released', fmtE(L.chem)], ['Nuclear energy released', fmtE(L.nuc)], ['Escaped as radiation & fast particles', fmtE(L.escaped)]]
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  const qs = (q) => (q > 0 ? '+' : q < 0 ? '−' : '') + Math.abs(q).toLocaleString('en-US') + ' e', qb = boxCharge(); // (1.02)
  $('dCharge').innerHTML = [['In the box', qs(qb)], ['Taken in by the walls', qs(L.qWall)], L.qObj ? ['By placed pieces & detectors', qs(L.qObj)] : null,
    L.qOut ? ['Carried out of the open box', qs(L.qOut)] : null, ['All together', qs(qb + L.qWall + L.qObj + L.qOut)]].filter(Boolean)
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  renderMade();
  drawSpec(); explainSync(); drawChain(); drawDark(); drawFey(); drawChainMap();
  UI.lastMT = m.T; drawTChart(); drawEChart(m.T); drawGraph(); drawPairs(); drawDet(); drawZScan();
  restoreScroll('tp-data');
}
/* What collisions, fusions, fissions, captures and decays have made so far (W.made), heaviest first: each nuclide with
   its name, half-life and decay, how many, and the event that first made it; then the unstable particles. */
const PART_NAMES = { 'pi+': 'charged pion', 'pi-': 'charged pion', pi0: 'neutral pion', 'mu-': 'muon', 'mu+': 'antimuon', 'K+': 'charged kaon', 'K-': 'charged kaon',
  K0S: 'neutral kaon (short-lived)', K0L: 'neutral kaon (long-lived)', eta: 'eta meson', Lam: 'lambda baryon', Lamb: 'antilambda', 'tau-': 'tau lepton', 'tau+': 'antitau',
  'Sig+': 'sigma baryon', 'Sig-': 'sigma baryon', Xi0: 'xi baryon', 'Xi-': 'xi baryon', 'Omg-': 'omega baryon', 'Sigb-': 'antisigma', 'Sigb+': 'antisigma', Xib0: 'antixi', 'Xib+': 'antixi', 'Omgb+': 'antiomega', 'W+': 'W boson', 'W-': 'W boson', Z0: 'Z boson', H0: 'Higgs boson', LQs: 'leptoquark', qRem: 'proton remnant', LQ: 'leptoquark', LQb: 'leptoquark', nuS: 'sterile neutrino', HNL: 'heavy neutral lepton', G2370: 'glueball', Rg: 'R-hadron', Rgb: 'R-hadron', neut: 'neutralino', Zp: 'Z prime', mCP: 'millicharged', mCPb: 'millicharged', BH: 'black hole', X3872: 'X(3872) tetraquark', Tcc: 'Tcc tetraquark', Tccb: 'Tcc tetraquark', LL6He: 'double hypernucleus', ahy1_2: 'antihyperhydrogen-4', wimp: 'WIMP', axion: 'axion', slet: 'strangelet', mono: 'magnetic monopole', Sx: 'sexaquark', Sxb: 'antisexaquark', Ap: 'dark photon' }; // (W, Z: 1.27; H0: feature 25; 1.39)
function renderMade() {
  const M = W.made, sec = $('dMadeSec');
  const nuc = M ? [...M.nuc.values()] : [], part = (M ? [...(M.lep ? M.lep.values() : []), ...M.part.values()] : []), nus = M && M.nu ? [...M.nu.values()] : [];
  sec.hidden = !nuc.length && !part.length && !nus.length;
  if (sec.hidden) return;
  nuc.sort((a, b) => b.Z - a.Z || b.N - a.N || a.anti - b.anti);
  part.sort((a, b) => b.n - a.n);
  const els = new Set(nuc.filter(r => r.Z > 0).map(r => r.Z + (r.anti ? 'a' : ''))), top = nuc.find(r => r.Z > 0 && !r.anti);
  const synth = new Set(nuc.filter(r => r.Z > 92 && !r.anti).map(r => r.Z));
  const kinds = nuc.filter(r => r.Z > 0).length;
  let sum = kinds ? `${kinds} nuclide${kinds === 1 ? '' : 's'} of ${els.size} element${els.size === 1 ? '' : 's'}` : 'No new nuclides yet';
  if (top) sum += `; the heaviest element, ${ELEMENTS[top.Z].name.toLowerCase()} (Z = ${top.Z})${top.Z > Z_TABLE ? ', which no lab has made yet' : ''}`;
  if (synth.size) sum += `. ${synth.size === 1 ? 'One element is' : synth.size + ' elements are'} synthetic, beyond uranium: found nowhere in nature, made only in accelerators and reactors`;
  if (part.length || nus.length) sum += `. Particles: ${part.concat(nus).map(r => `${esc(r.lab)}&#8202;×${r.n}`).join(' · ')}`;
  $('dMadeSum').innerHTML = sum + '.';
  // (1.11: an ⓘ on every nuclide, particle and element opens its card; the list opens to show everything)
  // (1.37.1, item 101e: i opens a web page about it; ⌖ beside it finds one in the box, or puts one there)
  const cards = UI.madeCards = [], ib = (spec, what) => { cards.push(spec); const i = cards.length - 1; return ` <button class="ib" data-card="${i}" title="About ${esc(what)} on the web" aria-label="About ${esc(what)} on the web">i</button><button class="ib fb" data-find="${i}" title="Pick ${esc(what)} in the toolbar, and go to one in the box" aria-label="Pick ${esc(what)} and find one in the box">⌖</button>`; };
  const row = (sw, lab, nm, sub, n, spec) => `<tr><td class="f"><span class="sw" style="background:${sw}"></span>${esc(lab)}</td><td class="nm"><b>${nm}</b>${spec ? ib(spec, lab) : ''}<br><span class="sub">${esc(sub)}</span></td><td class="n">${n}</td></tr>`;
  // (1.31, item 73, the owner: "make the made here thing shorter but when you click show all it opens its own window in the
  // middle") The panel shows the first {MADE_SHOW} nuclides and the first few kinds of particle; "Show all" opens the whole
  // list in a window in the middle (madeModal), kept up to date while it is open.
  const build = (N, P, U) => {
  let lastEl = '';
  return N.map(r => {
    if (r.Z === 0) return row(r.anti ? NBAR_COL : N_COL, r.lab, r.anti ? 'Antineutrons' : 'Neutrons', `free, t½ 10 min · first: ${r.how}`, r.n, { kind: r.anti ? 'nbar' : 'n' });
    const elKey = r.Z + (r.anti ? 'a' : ''), head = elKey === lastEl ? '' : (lastEl = elKey, `<tr class="elh"><td colspan="3">${esc(r.anti ? antiName(r.Z) : ELEMENTS[r.Z].name)} <span class="sub">Z = ${r.Z}</span>${ib({ kind: 'atom', Z: r.Z, A: elemA(r.Z), charge: 0, anti: !!r.anti }, r.anti ? antiName(r.Z) : ELEMENTS[r.Z].name)}</td></tr>`);
    const info = nuclideInfo(r.Z, r.N), key = `${r.Z}_${r.N}`, alias = ISO_NAMES[key] && key !== '2_2' ? ISO_NAMES[key] : r.Z === 2 && r.N === 2 ? 'α particle' : '';
    const nm = esc((r.anti ? 'Anti-' + nucName(r.Z, r.N).toLowerCase() : nucName(r.Z, r.N)) + (alias ? ` (${r.anti ? 'anti-' : ''}${alias})` : '')) +
      (r.Z > 103 && !r.anti ? ' <span class="tag">superheavy</span>' : r.Z > 92 && !r.anti ? ' <span class="tag">synthetic</span>' : '');
    const life = info.stable ? 'stable' : info.unbound ? 'unbound: falls apart at once' : `${lifeText(info)}${info.modes && info.modes.length ? ', ' + modeLabel(info.modes[0].mode).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()) : ''}`;
    return head + row(ELEMENTS[r.Z].color, r.lab, nm, `${life} · first: ${r.how} (at ${fmtTime(r.t * PHYS.TU_S)})`, r.n, { kind: 'atom', Z: r.Z, A: r.Z + r.N, bare: true, anti: !!r.anti });
  }).join('') +
    P.map(r => { if (r.key) return row(r.key === 'g' ? '#fff096' : r.key === 'e+' ? POS_COL : E_COL, r.lab, r.key === 'g' ? 'Photons (γ rays)' : r.key === 'e+' ? 'Positrons' : 'Electrons', `${r.key === 'g' ? 'light: travel at c' : 'stable'} · first: ${r.how}`, r.n, { kind: r.key === 'g' ? 'gamma' : r.key === 'e+' ? 'pos' : 'e' }); const d = XP[r.sp]; return row(rgba(d.col, 1), r.lab, esc(PART_NAMES[r.sp] || r.sp) + (d.hypo ? ' <span class="tag">hypothetical</span>' : ''), `${isFinite(d.tau) ? 'mean life ' + fmtTime(d.tau) : 'stable'} · first: ${r.how}`, r.n, { kind: 'exo', sp: r.sp }); } /* (hypothetical ones tagged, as the collider's list groups them; a WIMP's infinite life as stable: 1.39.6) */).join('') +
    U.map(r => row('rgb(120,255,170)', r.lab, ({ e: 'Electron ', mu: 'Muon ', tau: 'Tau ' })[r.fl || 'e'] + (r.anti ? 'antineutrinos' : 'neutrinos'), `left the box at about c, ${fmtE(r.E)} carried off in all · first: ${r.how} (at ${fmtTime(r.t * PHYS.TU_S)})`, r.n, { kind: 'nu', fl: r.fl || 'e', anti: !!r.anti })).join('');
  };
  UI.madeBuild = () => build(nuc, part, nus); // (the whole list, for the copied text)
  const more = nuc.length > MADE_SHOW || part.length + nus.length > MADE_PART;
  const html = build(nuc.slice(0, MADE_SHOW), part.slice(0, MADE_PART), nus.slice(0, Math.max(0, MADE_PART - part.length))) +
    (more ? `<tr class="more"><td colspan="3"><button class="btn small" data-more="1">Show all ${(nuc.length + part.length + nus.length).toLocaleString('en-US')} in a window</button></td></tr>` : '');
  if (!$('madeModal').hidden) {
    const all = build(nuc, part, nus);
    if (UI.madeAllHTML !== all) { UI.madeAllHTML = all; $('dMadeAll').innerHTML = all; madeFilter(); }
    $('madeSum2').innerHTML = $('dMadeSum').innerHTML; $('madeCount').textContent = (nuc.length + part.length + nus.length).toLocaleString('en-US');
  }
  if (UI.madeHTML !== html) { UI.madeHTML = html; $('dMade').innerHTML = html; } // (rebuilt only when it changes: a click is not lost to a rebuild)
}
/* Search in the Made here window (1.33.2): rows whose name, symbol or story contain every word typed; an element's
   heading stays while any of its rows does. */
function madeFilter() {
  const f = $('madeFind'), q = f ? f.value.trim().toLowerCase() : '', words = q.split(/\s+/).filter(Boolean), rows = [...$('dMadeAll').querySelectorAll('tr')];
  let head = null, headHit = false, n = 0;
  const close = () => { if (head) head.hidden = words.length > 0 && !headHit; };
  for (const tr of rows) {
    if (tr.classList.contains('elh')) { close(); head = tr; headHit = false; continue; }
    const t = (tr.textContent + ' ' + (head ? head.textContent : '')).toLowerCase(), hit = !words.length || words.every(w => t.includes(w));
    tr.hidden = !hit; if (hit) { headHit = true; n++; }
  }
  close();
  const c = $('madeFindN'); if (c) c.textContent = words.length ? `${n.toLocaleString('en-US')} found` : '';
}
const MADE_SHOW = 12, MADE_PART = 6; // (the panel's share; the rest in the window, 1.31 item 73: 80 nuclides before)
/* An element's usual isotope, for its card: the stable one nearest its atomic mass, or the longest-lived. */
function elemA(Z) {
  const L = isotopeList(Z), m = ELEMENTS[Z].mass || 2 * Z; let best = L[0], bs = Infinity;
  for (const A of L) { const nu = nuclideInfo(Z, A - Z), sc = nu.stable ? Math.abs(A - m) : 1e3 - Math.log10(Math.max(1e-30, nu.t12 || 1e-30)); if (sc < bs) { bs = sc; best = A; } }
  return best || Math.round(m);
}
/* The ⓘ buttons and the "show all" button of the list of what was made. */
function madeClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.more) { UI.madeAllHTML = null; showModal('madeModal'); renderMade(); return; } // (the whole list in its own window, 1.31)
  if (b.dataset.find !== undefined) { const s = UI.madeCards && UI.madeCards[+b.dataset.find]; if (s) { hideModal('madeModal'); findOrSpawn(s); } return; }
  const s = UI.madeCards && UI.madeCards[+b.dataset.card]; if (!s) return;
  openWeb(specWebURL(s));
}
/* (1.37.1, item 101e; 1.37.2, the owner: "make the find in box button in made here just select it in your toolbar and send
   you to one if there is one") ⌖ picks the kind in the toolbar (Place puts it down), and when one is in the box the view
   goes to it and follows it. A nuclide is picked as its bare nucleus. */
function madeMatch(s) {
  switch (s.kind) {
    case 'e': return W.parts.find(p => !p.dead && p.k === ELEC);
    case 'pos': return W.parts.find(p => !p.dead && p.k === POS);
    case 'n': case 'nbar': return W.parts.find(p => !p.dead && p.Z === 0 && p.N === 1 && !!p.anti === (s.kind === 'nbar'));
    case 'exo': return W.exo.find(o => !o.dead && o.sp === s.sp);
    case 'atom': return W.parts.find(p => !p.dead && p.Z === s.Z && (!s.bare || p.Z + p.N === s.A) && !!p.anti === !!s.anti && p.k === NUC);
  }
  return null;
}
function findOrSpawn(s) {
  const sp = s.kind === 'atom' && s.bare ? { kind: 'atom', Z: s.Z, A: s.A, charge: s.Z, anti: !!s.anti } : s;
  selectSpec(sp);
  const p = s.kind === 'gamma' || s.kind === 'nu' ? null : madeMatch(s);
  if (p && !p.dead) { R.sel = W.exo.includes(p) ? null : p; R.follow = p; if (W.d3) cam3Follow(p); else { R.cx = p.x; R.cy = p.y; } }
  log('tool', `${specName(s)}: picked in the toolbar${p ? '; the view goes to one in the box and follows it (drag to let go)' : ' (none in the box now)'}`);
}
/* (1.31, item 72, the owner: "make all graphs and trees expandable somewhat like settings images") A chart or tree
   opens larger in a window in the middle on a click (or Enter), as a Settings picture does. A canvas chart is drawn again
   at that size by its own drawing function (chartCv gives it the big canvas while the window is open), so it stays live
   and sharp; a decay chain (an SVG) is copied in. Wheel or + / − zoom about the pointer, a drag moves it, double-click
   fits it again, Esc or Close shuts it. */
const CHARTS = { chSpec: () => drawSpec(), chT: () => drawTChart(), chE: () => drawEChart(UI.lastMT || W.T), chG: () => drawGraph(), chMap: () => { UI.mapKey = null; drawChainMap(); }, chScope: () => drawScope(), chDet: () => drawDet(), chZs: () => drawZScan(), chPair: () => drawPairs() };
function chartCv(id) { return UI.big && UI.big.id === id ? $('chBig') : $(id); }
function chartH(cv, h) { if (cv.id !== 'chBig' && cv.style.height !== h) cv.style.height = h; }
function chartTitle(el) { const sec = el.closest('section, .group'), h = sec && sec.querySelector('h3'); return (h && h.textContent.trim()) || el.getAttribute('aria-label') || 'Chart'; }
function chartOpen(el) {
  const svg = el.tagName.toLowerCase() === 'svg';
  UI.big = { id: svg ? null : el.id, z: 1, x: 0, y: 0 };
  $('chartTitle').textContent = svg ? 'Decay chain' : chartTitle(el);
  $('chBig').hidden = svg; const box = $('chSvg'); box.innerHTML = ''; box.hidden = !svg;
  if (svg) { const c = el.cloneNode(true); c.removeAttribute('width'); c.removeAttribute('height'); c.setAttribute('preserveAspectRatio', 'xMidYMid meet'); box.appendChild(c); }
  $('chBigNote').hidden = UI.big.id !== 'chMap'; $('chBigNote').textContent = ''; UI.mapPin = null; UI.mapHov = null; CHOV.chBig = null; chartTipHide();
  showModal('chartModal'); chartTf();
  if (!svg) requestAnimationFrame(() => { const f = CHARTS[el.id]; try { if (f) f(); } catch (e) {} });
}
function chartClose() {
  const id = UI.big && UI.big.id; UI.big = null; UI.mapPin = null; UI.mapHov = null; CHOV.chBig = null; chartTipHide(); hideModal('chartModal');
  if (id) { if (id === 'chMap') UI.mapKey = null; const f = CHARTS[id]; try { if (f) f(); } catch (e) {} } // (the small one drawn again: it waited while the big one was drawn)
}
function chartTf() {
  const B = UI.big; if (!B) return;
  if (B.id === 'chMap') { $('chBig').style.transform = ''; UI.mapKey = null; drawChainMap(); return; } // (1.33.2 item 88: the decay chart and fission tree drawn again at the zoom, sharp, so pointing and clicking find what is there)
  const t = `translate(${B.x}px, ${B.y}px) scale(${B.z})`; $('chBig').style.transform = t; $('chSvg').style.transform = t;
}
function chartZoom(f, px, py) { const B = UI.big; if (!B) return; const z = clamp(B.z * f, 1, B.id === 'chMap' ? 40 : 12), k = z / B.z; B.x = px - (px - B.x) * k; B.y = py - (py - B.y) * k; B.z = z; if (z === 1) { B.x = 0; B.y = 0; } chartTf(); }
function chartWire() {
  for (const id of Object.keys(CHARTS)) { const c = $(id); if (!c) continue; c.classList.add('zoomable'); c.tabIndex = 0; c.title = c.title || 'Click to open it larger';
    c.addEventListener('click', (e) => { if (e.defaultPrevented) return; chartOpen(c); });
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chartOpen(c); } }); }
  document.addEventListener('click', (e) => { const s = e.target.closest && e.target.closest('svg.chainsvg'); if (s && !s.closest('#chartModal')) chartOpen(s); });
  const body = $('chartBody'); let drag = null;
  body.addEventListener('wheel', (e) => { e.preventDefault(); const r = body.getBoundingClientRect(); chartZoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  let down = null;
  body.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; down = [e.clientX, e.clientY]; body.classList.add('drag'); body.setPointerCapture(e.pointerId); });
  body.addEventListener('mousemove', (e) => { if (UI.big && UI.big.id === 'chMap' && !drag) { mapHover(e, true); body.classList.toggle('pick', !!UI.mapHov); } });
  body.addEventListener('mouseleave', () => { if (UI.big && UI.big.id === 'chMap' && UI.mapHov) { UI.mapHov = null; UI.mapKey = null; drawChainMap(); } });
  body.addEventListener('click', (e) => { // (1.33.2 item 88: a nuclide on the decay chart opens it in the Elements window; a fission on the tree stays picked)
    if (!UI.big || UI.big.id !== 'chMap' || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4)) return;
    mapHover(e, true); const h = UI.mapHov;
    if (h && h.kind === 'chart') { const [Z, N] = h.k.split('_').map(Number); chartClose(); openPT({ Z, A: Z + N, q: 0, bare: false, anti: false }); return; }
    UI.mapPin = h && h.kind === 'tree' ? (UI.mapPin && UI.mapPin.k === h.k ? null : h) : null; UI.mapKey = null; drawChainMap();
  });
  body.addEventListener('pointermove', (e) => { if (!drag || !UI.big) return; UI.big.x += e.clientX - drag[0]; UI.big.y += e.clientY - drag[1]; drag = [e.clientX, e.clientY]; chartTf(); });
  body.addEventListener('pointerup', () => { drag = null; body.classList.remove('drag'); });
  body.addEventListener('dblclick', () => { if (UI.big) { UI.big.z = 1; UI.big.x = 0; UI.big.y = 0; chartTf(); } });
  $('chartClose').onclick = chartClose;
  $('madeClose').onclick = () => hideModal('madeModal');
  $('madeFind').addEventListener('input', madeFilter); $('madeFind').addEventListener('keydown', (e) => { if (e.key === 'Escape' && e.target.value) { e.stopPropagation(); e.target.value = ''; madeFilter(); } });
  $('dMadeAll').addEventListener('click', (e) => { if (e.target.closest('button[data-card]')) hideModal('madeModal'); madeClick(e); });
  chartHovWire();
}
function chartCtx(cv) {
  const w = cv.clientWidth, h = cv.clientHeight; if (!w) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } // (the height too: the graph grows a row for each quantity picked, and a canvas left at its old height was stretched to fit, 0.94)
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  return [ctx, w, h];
}
/* ---- hover readouts on the graphs (1.34.5, the owner: "make all graphs interactive, so when you hover over a spot it
   tells you the value of that spot"). Each graph, as it draws, leaves a pick(x, y) for its canvas (chartHov): from a
   point on it (CSS pixels, the canvas's own, under any zoom of the enlarged view) the value there, as { x, y, lines }
   (the marker's place and the readout) or null. One readout box and marker serve every graph; a graph drawn again
   while pointed at refreshes it. The decay chart and fission tree keep their own (mapHover). */
const CHOV = {}, CHOV_AT = { cv: null, cx: 0, cy: 0 };
function chartHov(cv, pick) { CHOV[cv.id] = pick; if (CHOV_AT.cv === cv) chartTip(cv, CHOV_AT.cx, CHOV_AT.cy); }
function chartTipEls() {
  let t = $('chTip'); if (t) return [t, $('chTipDot')];
  t = document.createElement('div'); t.id = 'chTip'; t.className = 'chtip'; t.hidden = true; t.setAttribute('role', 'status');
  const d = document.createElement('div'); d.id = 'chTipDot'; d.className = 'chtipdot'; d.hidden = true;
  document.body.append(t, d); return [t, d];
}
function chartTip(cv, cx, cy) {
  const [t, d] = chartTipEls(), f = CHOV[cv.id], rc = cv.getBoundingClientRect(), sx = rc.width / (cv.clientWidth || 1), sy = rc.height / (cv.clientHeight || 1);
  let r; try { r = f && f((cx - rc.left) / sx, (cy - rc.top) / sy); } catch (e) { r = null; }
  if (!r) { t.hidden = true; d.hidden = true; return; }
  t.innerHTML = r.lines.map((l, i) => `<div${i ? '' : ' class="h"'}>${esc(l)}</div>`).join(''); t.hidden = false;
  const mx = rc.left + r.x * sx, my = rc.top + r.y * sy;
  d.hidden = !Number.isFinite(r.y); d.style.left = mx + 'px'; d.style.top = my + 'px'; if (r.col) d.style.borderColor = r.col; else d.style.borderColor = '';
  const tw = t.offsetWidth, th = t.offsetHeight; let x = cx + 14, y = cy - th - 10;
  if (x + tw > innerWidth - 6) x = cx - tw - 14; if (y < 6) y = cy + 16;
  t.style.left = Math.max(6, x) + 'px'; t.style.top = Math.min(innerHeight - th - 6, y) + 'px';
}
function chartTipHide() { CHOV_AT.cv = null; const t = $('chTip'), d = $('chTipDot'); if (t) t.hidden = true; if (d) d.hidden = true; }
function chartHovWire() {
  for (const id of Object.keys(CHARTS).filter(k => k !== 'chMap').concat('chBig')) {
    const c = $(id); if (!c) continue;
    c.addEventListener('mousemove', (e) => { if (id === 'chBig' && UI.big && UI.big.id === 'chMap') return; CHOV_AT.cv = c; CHOV_AT.cx = e.clientX; CHOV_AT.cy = e.clientY; chartTip(c, e.clientX, e.clientY); });
    c.addEventListener('mouseleave', chartTipHide);
  }
}
/* The nearest of a curve's samples in x (fx: sample i's x), for the readouts of the graphs over time. */
function chartNearI(x, n, fx) { if (n < 1) return -1; let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (fx(m) < x) lo = m; else hi = m; } return Math.abs(fx(lo) - x) <= Math.abs(fx(hi) - x) ? lo : hi; }
function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888'; }
/* A slow change of the bath (Lab → Heat bath): from where it was to the chosen temperature, evenly on a log scale, over
   the chosen seconds of running (paused, it waits). Annealing, crystal growth, a slow quench. */
function rampTick(dt) {
  const r = W.ramp; r.t = Math.min(r.dur, r.t + dt);
  W.T = Math.exp(Math.log(r.from) + (Math.log(r.to) - Math.log(r.from)) * r.t / r.dur);
  if (r.t >= r.dur) { W.T = r.to; W.ramp = null; log('tool', `Bath at ${fmtT(r.to)}`); }
  if (!r.shown || r.t - r.shown > 0.25 || !W.ramp) { r.shown = r.t; $('tSlider').value = Math.round(100 * Math.log10(Math.max(1, W.T))); syncLabText(); rampSync(); }
}
function rampSync() {
  const r = W.ramp, n = $('rampNote');
  $('bRamp').textContent = r ? 'Stop' : 'Start'; $('bRamp').classList.toggle('go', !!r);
  n.hidden = !r; if (r) n.textContent = `Going to ${fmtT(r.to)}: ${Math.round(100 * r.t / r.dur)} % (${fmtNum(r.dur - r.t, 2)} s of running left).`;
}
/* The chain-reaction readout: k (neutrons born per neutron ended, over the last 300 ends, engine.js kEnd), whether the
   chain grows, holds or dies, where the neutrons went, and what would help. */
const KC_COL = ['#ff9f43', '#7aa2ff', '#a0a0a0', '#5c6370'];
/* (1.39.3 items 113, 114) The dark-matter detector's and the helioscope's readout (W.dark, set by the setups lz and cast):
   what was seen against what the model expects. */
function drawDark() {
  const D = W.dark, sec = $('dDarkSec'); if (!sec) return;
  sec.hidden = !D; if (!D) return;
  if (D.kind === 'wimp') {
    const n = W.count.wimp || 0, x = W.count.wimpX || 0, kr = D.kr0 - W.parts.filter(p => !p.dead && p.k === NUC && p.Z === 36 && p.N === 49).length;
    $('dDarkH').textContent = 'Dark-matter detector';
    $('dDarkBig').textContent = `${n} nuclear recoil${n === 1 ? '' : 's'}`;
    $('dDarkVal').textContent = `expected ${fmtNum(x, 3)}`;
    $('dDarkNote').textContent = `Each WIMP that passes near a xenon nucleus strikes it with the chance its cross section gives (LZ’s 2024 limit, ${fmtSci(DKM.sigN, 2)} cm² a nucleon, × A² for coherence${W.ultra ? '' : ', shown 10²³ times'}): the count follows the expectation within about √n. Background: ${kr} ⁸⁵Kr β decay${kr === 1 ? '' : 's'} (electron recoils; decays sped up). A real detector sees a handful of nuclear recoils a year at most, and has seen none from dark matter.`;
  } else {
    const scr = W.objs.find(o => o.kind === 'screen'), n = scr && scr.hits ? scr.hits.light : 0, N = (W.count.axion || 0) + (W.count.axOut || 0), P = Math.sin(DKM.gAg * (W.ultra ? 1 : DKM.axBoost) * D.B * D.L * DKM.axK) ** 2;
    $('dDarkH').textContent = 'Axion helioscope';
    $('dDarkBig').textContent = `${n} photon${n === 1 ? '' : 's'} of ${N} axions`;
    $('dDarkVal').textContent = N ? `${(100 * n / N).toFixed(0)} % (sin²(gBL/2) = ${(100 * P).toFixed(0)} %)` : `sin²(gBL/2) = ${(100 * P).toFixed(0)} %`;
    $('dDarkNote').textContent = `Over the magnet’s ${D.L} Å at ${D.B} T an axion turns into a photon with the chance sin²(gBL/2)${W.ultra ? ' (g at CAST’s limit: none here)' : ', g shown 10¹⁷ times CAST’s limit'}; the screen at its end catches the photons made before it, a fraction that follows that chance within about √(P(1−P)/N). CAST saw no more X-rays with the magnet on the Sun than off it, which sets that limit.`;
  }
}
function drawChain() {
  const K = W.kc, sec = $('dChainSec');
  sec.hidden = !K || K.ends < 5; if (sec.hidden) return;
  const n = Math.min(K.n, KC_N), c = [0, 0, 0, 0]; let s = 0, s2 = 0;
  for (let i = 0; i < n; i++) { const v = K.v[i]; s += v; s2 += v * v; c[K.c[i]]++; }
  const k = s / n, se = Math.sqrt(Math.max(0, s2 / n - k * k) / n);
  $('dChainK').textContent = `k ≈ ${k.toFixed(2)}${n >= 20 ? ` ± ${se.toFixed(2)}` : ''}`;
  $('dChainState').textContent = n < 20 ? 'too few neutrons yet' : k - 2 * se > 1 ? 'supercritical: it grows' : k + 2 * se < 1 ? 'subcritical: it dies out' : 'about critical: it holds';
  const pc = c.map(x => (100 * x / n));
  $('dChainBar').innerHTML = pc.map((p, i) => p > 0 ? `<span style="width:${p}%;background:${KC_COL[i]}"></span>` : '').join('');
  const fuel = W.parts.filter(p => !p.dead && p.k === NUC && !p.anti && ((p.Z === 92 && p.N === 143) || (p.Z === 94 && p.N === 145) || (p.Z === 92 && p.N === 141))).length;
  const tip = c[2] / n > 0.3 ? ' Many escape: a bigger or denser lump of fuel, or reflecting walls, keeps more of them.' : c[1] / n > 0.35 ? ' Many are captured without fission: fewer absorbers in the way; for U-235, slower neutrons are likelier to cause fission.' : c[3] / n > 0.4 ? ' Many end otherwise (decay, other reactions): a denser fuel catches them sooner.' : '';
  $('dChainNote').textContent = `Of the last ${n} neutrons that ended: ${pc[0].toFixed(0)} % caused a fission (orange), ${pc[1].toFixed(0)} % were captured without one (blue), ${pc[2].toFixed(0)} % escaped (grey), ${pc[3].toFixed(0)} % ended otherwise. ` +
    `${K.gen ? `Generation ${K.gen} reached; ` : ''}${fuel ? `${fuel} fissile nuclei left.` : 'the fuel is used up.'} k is the neutrons each one passes on: above 1 the chain grows, below 1 it dies.` + tip;
}
/* Chain-reaction maps (1.11, Data tab), from W.chain (engine.js): the fission tree — each fission a dot, joined to the
   fission whose neutron set it off, generation by generation left to right, with how many fissions each generation
   had — and the decay chart — the chart of nuclides (neutrons across, protons up) around what happened here, each
   decay, neutron capture and fission seen drawn as a step from one nuclide to the next, thicker for more. */
const MAP_COL = { a: '#ff6b6b', 'b-': '#5aa0ff', 'b+': '#3ccf91', ec: '#3ccf91', ncap: '#a8b0b8', fis: '#ff9f43', p: '#c49cff', n: '#c49cff', sf: '#ff9f43' };
const LIFE_COL = { st: '#3fbf6f', lg: '#e0a526', md: '#f0802a', sh: '#e5484d' };
function treeLayout(C) {
  if (UI.mapTree && UI.mapTree.ver === C.ver) return UI.mapTree;
  const F = C.fis, n = F.length, kids = new Array(n), y = new Float32Array(n), cnt = [];
  for (let i = 0; i < n; i++) { const p = F[i].par; if (p >= 0) (kids[p] || (kids[p] = [])).push(i); cnt[F[i].d] = (cnt[F[i].d] || 0) + 1; }
  let leaf = 0;
  for (let r = 0; r < n; r++) { // (each tree in turn, children before their parent: a parent sits at the middle of its children)
    if (F[r].par >= 0) continue;
    const st = [r], at = [0];
    while (st.length) {
      const i = st[st.length - 1], k = kids[i];
      if (k && at[at.length - 1] < k.length) { st.push(k[at[at.length - 1]++]); at.push(0); continue; }
      st.pop(); at.pop();
      if (!k) y[i] = leaf++; else { let sum = 0; for (const c of k) sum += y[c]; y[i] = sum / k.length; }
    }
  }
  for (let d = 0; d < cnt.length; d++) cnt[d] = cnt[d] || 0;
  return (UI.mapTree = { ver: C.ver, y, kids, leaves: Math.max(1, leaf), maxD: cnt.length - 1, cnt });
}
function chartLayout(C, w, maxH) { // (maxH: the enlarged view's height, which it fills, 1.33.2 item 88)
  // nodes: every nuclide a step touched, and everything made; grouped into bands of nearby elements (a fission's
  // fragments and the heavy nuclei it split lie far apart on the chart, and each band is drawn at a readable scale)
  const nodes = new Map(), add = (Z, N) => { if (Z < 1 || Z + N < 2) return; const k = Z + '_' + N; if (!nodes.has(k)) nodes.set(k, { Z, N, frag: false, fis: false }); return nodes.get(k); };
  for (const e of C.edges.values()) { const a = add(e.Z0, e.N0), b = add(e.Z1, e.N1); if (e.mode === 'fis') { if (a) a.fis = true; if (b) b.frag = true; } }
  if (W.made) for (const r of W.made.nuc.values()) if (!r.anti) add(r.Z, r.N);
  const Zs = [...new Set([...nodes.values()].map(v => v.Z))].sort((a, b) => a - b), bands = [];
  for (const Z of Zs) { const b = bands[bands.length - 1]; if (b && Z - b.z1 <= 6) b.z1 = Z; else bands.push({ z0: Z, z1: Z }); }
  for (const b of bands) { b.n0 = 1e9; b.n1 = 0; for (const v of nodes.values()) if (v.Z >= b.z0 && v.Z <= b.z1) { b.n0 = Math.min(b.n0, v.N); b.n1 = Math.max(b.n1, v.N); } b.z0 = Math.max(1, b.z0 - 1); b.z1++; b.n0 = Math.max(0, b.n0 - 1); b.n1++; }
  bands.reverse(); // (the heaviest at the top)
  let cs = 16; for (const b of bands) cs = Math.min(cs, (w - 34) / (b.n1 - b.n0 + 1));
  const rows = bands.reduce((t, b) => t + b.z1 - b.z0 + 1, 0);
  if (maxH) { cs = 40; for (const b of bands) cs = Math.min(cs, (w - 34) / (b.n1 - b.n0 + 1)); cs = clamp(Math.min(cs, (maxH - 14 - 26 * bands.length) / rows), 2, 40); }
  else cs = clamp(Math.min(cs, (420 - 26 * bands.length) / rows), 2, 16);
  let top = 6; for (const b of bands) { b.top = top; b.h = (b.z1 - b.z0 + 1) * cs; top += b.h + 26; }
  const band = (Z) => bands.find(b => Z >= b.z0 && Z <= b.z1);
  return { nodes, bands, cs, h: Math.round(top - 8), band, fx: (N) => 28 + N * cs, fy: (b, Z) => b.top + (b.z1 - Z) * cs };
}
function drawChainMap() {
  drawChainMap0();
  if (UI.big && UI.big.id === 'chMap') { const n = $('chBigNote'); if (n) n.textContent = ($('dMapNote').textContent || '').replace(/Point at a dot for its story\./, 'Point at a dot for its story; click one to keep it picked.') + (UI.mapView === 'chart' || (W.chain && !W.chain.fis.length) ? ' Click a nuclide to open it in the Elements window.' : ''); }
}
function drawChainMap0() {
  const C = W.chain, sec = $('dMapSec');
  sec.hidden = !C || (!C.fis.length && !C.edges.size); if (sec.hidden || !sec.offsetParent) return;
  const view = UI.mapView || (C.fis.length ? 'tree' : 'chart'), cv = chartCv('chMap'), w = cv.clientWidth;
  setSegValue('segMap', view);
  const big = cv.id === 'chBig', B = big ? UI.big : null, H = big ? cv.clientHeight : 0;
  if (!UI.mapHov && UI.mapPin && big) UI.mapHov = UI.mapPin; // (a picked fission stays shown)
  const key = `${view}:${C.ver}:${UI.mapHov ? UI.mapHov.k : ''}:${w}:${H}:${B ? [B.x, B.y, B.z].join() : ''}:${SET.theme}`;
  if (UI.mapKey === key) return; UI.mapKey = key;
  const fg = cssVar('--fg'), mut = cssVar('--muted'), font = '10.5px ' + cssVar('--font-data');
  if (view === 'tree') {
    if (!C.fis.length) { chartH(cv, '60px'); const r = chartCtx(cv); if (r) { r[0].fillStyle = mut; r[0].font = font; r[0].fillText('No fissions yet.', 10, 34); } $('dMapNote').textContent = ''; return; }
    chartH(cv, '230px');
    const r = chartCtx(cv); if (!r) return; const [ctx, , h] = r, T = treeLayout(C), F = C.fis, n = F.length;
    if (B) { ctx.translate(B.x, B.y); ctx.scale(B.z, B.z); }
    const fx = (d) => 14 + d * (w - 28) / Math.max(1, T.maxD), fy = (i) => 10 + (T.leaves > 1 ? T.y[i] / (T.leaves - 1) : 0.5) * (h - 40);
    UI.mapPos = { kind: 'tree', fx, fy };
    const zk = B ? B.z : 1; // (zoomed in: lines as thin and dots growing more slowly than the drawing)
    ctx.strokeStyle = mut; ctx.globalAlpha = n > 3000 ? 0.25 : 0.5; ctx.lineWidth = 1 / zk; ctx.beginPath();
    for (let i = 0; i < n; i++) { const p = F[i].par; if (p < 0) continue; ctx.moveTo(fx(F[p].d), fy(p)); ctx.lineTo(fx(F[i].d), fy(i)); }
    ctx.stroke(); ctx.globalAlpha = 1;
    const rad = (n < 150 ? 3.2 : n < 1500 ? 2 : 1.2) / Math.sqrt(zk);
    for (let i = 0; i < n; i++) {
      const f = F[i], lost = f.end[1] >= f.end[2] ? 1 : 2;
      ctx.fillStyle = f.kids ? KC_COL[0] : (f.end[1] + f.end[2] + f.end[3] ? KC_COL[lost] : mut);
      ctx.beginPath(); ctx.arc(fx(f.d), fy(i), rad, 0, 2 * Math.PI); ctx.fill();
      if (f.src === 'sf' && n < 1500) { ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.stroke(); }
    }
    const hv = UI.mapHov && UI.mapHov.kind === 'tree' ? UI.mapHov.i : -1;
    if (hv >= 0 && hv < n) { // the path back to where its chain began
      ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.beginPath(); let i = hv; ctx.moveTo(fx(F[i].d), fy(i));
      while (F[i].par >= 0) { i = F[i].par; ctx.lineTo(fx(F[i].d), fy(i)); } ctx.stroke();
      ctx.beginPath(); ctx.arc(fx(F[hv].d), fy(hv), rad + 2.5, 0, 2 * Math.PI); ctx.stroke();
    }
    ctx.fillStyle = mut; ctx.font = font; ctx.textAlign = 'center';
    const step = Math.max(1, Math.ceil(26 / Math.max(1, (w - 28) / Math.max(1, T.maxD))));
    for (let d = 0; d <= T.maxD; d += step) ctx.fillText(T.cnt[d].toLocaleString('en-US'), clamp(fx(d), 12, w - 12), h - 8);
    ctx.textAlign = 'left';
    if (hv >= 0 && hv < n) {
      const f = F[hv], gone = f.end[0] + f.end[1] + f.end[2] + f.end[3];
      $('dMapNote').textContent = `Fission ${(hv + 1).toLocaleString('en-US')}, generation ${f.d + 1}: ${nucSym(f.Z, f.N)}${f.src === 'sf' ? ' split by itself' : ' + n'} → ${nucSym(f.ZL, f.NL)} + ${nucSym(f.ZH, f.NH)} + ${f.nu}n at ${fmtTime(f.t * PHYS.TU_S)}. Its neutrons: ${f.kids} set off fissions, ${f.end[1]} captured, ${f.end[2]} escaped${f.end[3] ? `, ${f.end[3]} otherwise` : ''}${f.nu > gone ? `, ${f.nu - gone} still flying` : ''}.`;
    } else {
      const g = T.cnt, ks = []; for (let d = 1; d < g.length - 1 && ks.length < 6; d++) if (g[d - 1] >= 3) ks.push((g[d] / g[d - 1]).toFixed(2));
      $('dMapNote').textContent = `${C.nfis.toLocaleString('en-US')} fission${C.nfis === 1 ? '' : 's'}${C.nfis > n ? ` (the first ${n.toLocaleString('en-US')} drawn)` : ''} in ${T.maxD + 1} generation${T.maxD ? 's' : ''}; the numbers under the map count each generation. Each dot is a fission, joined to the one whose neutron set it off: orange passed the chain on, blue's neutrons were captured, grey's escaped, ringed ones split by themselves.` +
        (ks.length ? ` Each generation against the one before: ${ks.join(', ')}.` : '') + ' Point at a dot for its story.';
    }
    return;
  }
  // the decay chart
  if (!C.edges.size) { chartH(cv, '60px'); const r = chartCtx(cv); if (r) { r[0].fillStyle = mut; r[0].font = font; r[0].fillText('No decays, captures or fissions yet.', 10, 34); } $('dMapNote').textContent = ''; return; }
  const L = chartLayout(C, w, H); chartH(cv, L.h + 'px');
  const r = chartCtx(cv); if (!r) return; const [ctx] = r, cs = L.cs;
  let off = [0, 0];
  if (B) { // (enlarged: the chart in the middle of the window, then the zoom)
    let cw = 0; for (const b of L.bands) cw = Math.max(cw, 34 + (b.n1 - b.n0 + 1) * cs);
    off = [Math.max(0, (w - cw) / 2), Math.max(0, (H - L.h) / 2)];
    ctx.translate(B.x, B.y); ctx.scale(B.z, B.z); ctx.translate(off[0], off[1]);
  }
  UI.mapPos = { kind: 'chart', L, off };
  const here = new Set(); for (const p of W.parts) if (!p.dead && p.k === NUC && !p.anti && p.Z > 0) here.add(p.Z + '_' + p.N);
  const hv = UI.mapHov && UI.mapHov.kind === 'chart' ? UI.mapHov.k : '';
  let mx = 1; for (const e of C.edges.values()) mx = Math.max(mx, e.n);
  ctx.font = font;
  for (const b of L.bands) {
    const ox = 28 - b.n0 * cs, X = (N) => ox + N * cs, Y = (Z) => L.fy(b, Z);
    b.ox = ox;
    ctx.fillStyle = mut; ctx.globalAlpha = 0.13; // every nuclide that exists, faintly: where the band lies on the chart
    for (let Z = b.z0; Z <= b.z1; Z++) for (let N = b.n0; N <= b.n1; N++) { const nu = nuclideInfo(Z, N); if (nu && !nu.unbound && (nu.stable || nu.t12 > 0)) ctx.fillRect(X(N) + 0.5, Y(Z) + 0.5, cs - 1, cs - 1); }
    ctx.globalAlpha = 1;
    for (const [k, v] of L.nodes) {
      if (v.Z < b.z0 || v.Z > b.z1) continue;
      ctx.fillStyle = LIFE_COL[isoLife(v.Z, v.Z + v.N)[0]] || mut; ctx.fillRect(X(v.N) + 0.5, Y(v.Z) + 0.5, cs - 1, cs - 1);
      if (here.has(k) && cs >= 5) { ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.strokeRect(X(v.N) + 0.5, Y(v.Z) + 0.5, cs - 1, cs - 1); }
      if ((v.frag || v.fis) && cs >= 4) { ctx.fillStyle = MAP_COL.fis; ctx.beginPath(); ctx.arc(X(v.N) + cs / 2, Y(v.Z) + cs / 2, Math.max(1.2, cs * (v.fis ? 0.32 : 0.18)), 0, 2 * Math.PI); ctx.fill(); }
      if (k === hv) { ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.strokeRect(X(v.N) - 1, Y(v.Z) - 1, cs + 2, cs + 2); }
    }
    for (const e of C.edges.values()) {
      if (e.mode === 'fis' || e.Z0 < b.z0 || e.Z0 > b.z1 || e.Z1 < b.z0 || e.Z1 > b.z1) continue;
      const x0 = X(e.N0) + cs / 2, y0 = Y(e.Z0) + cs / 2, x1 = X(e.N1) + cs / 2, y1 = Y(e.Z1) + cs / 2, on = hv && (hv === e.Z0 + '_' + e.N0 || hv === e.Z1 + '_' + e.N1);
      ctx.strokeStyle = MAP_COL[e.mode] || MAP_COL.p; ctx.globalAlpha = on || !hv ? 0.95 : 0.3;
      ctx.lineWidth = 1 + 2 * Math.log(1 + e.n) / Math.log(1 + mx) + (on ? 1 : 0);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      if (Math.hypot(x1 - x0, y1 - y0) > 6) { const a = Math.atan2(y1 - y0, x1 - x0), s2 = Math.min(5, cs * 0.6); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - s2 * Math.cos(a - 0.5), y1 - s2 * Math.sin(a - 0.5)); ctx.moveTo(x1, y1); ctx.lineTo(x1 - s2 * Math.cos(a + 0.5), y1 - s2 * Math.sin(a + 0.5)); ctx.stroke(); }
    }
    ctx.globalAlpha = 1; ctx.fillStyle = mut;
    const st = Math.max(1, Math.ceil(13 / cs)); ctx.textAlign = 'right';
    for (let Z = b.z1 - 1; Z > b.z0; Z -= st) ctx.fillText(ELEMENTS[Z] ? ELEMENTS[Z].sym : String(Z), 25, Y(Z) + cs / 2 + 3.5);
    ctx.textAlign = 'center'; const sn = Math.max(1, Math.ceil(24 / cs));
    for (let N = b.n0 + 1; N < b.n1; N++) if ((N - b.n0 - 1) % sn === 0) ctx.fillText('N ' + N, X(N) + cs / 2, b.top + b.h + 12);
    ctx.textAlign = 'left';
  }
  if (hv) {
    const [Z, N] = hv.split('_').map(Number), ins = [], outs = [], mw = { a: 'α', 'b-': 'β⁻', 'b+': 'β⁺', ec: 'EC', ncap: 'n capture', fis: 'fission' };
    for (const e of C.edges.values()) { if (e.Z1 === Z && e.N1 === N) ins.push(`${nucSym(e.Z0, e.N0)} (${mw[e.mode] || e.mode}${e.n > 1 ? ' ×' + e.n : ''})`); if (e.Z0 === Z && e.N0 === N) outs.push(`${nucSym(e.Z1, e.N1)} (${mw[e.mode] || e.mode}${e.n > 1 ? ' ×' + e.n : ''})`); }
    $('dMapNote').textContent = `${nucName(Z, N)}, ${isoLife(Z, Z + N)[2]}${here.has(hv) ? ', in the box now' : ''}. From: ${ins.slice(0, 6).join(', ') || 'nothing seen'}${ins.length > 6 ? ' …' : ''}. To: ${outs.slice(0, 6).join(', ') || 'nothing seen'}${outs.length > 6 ? ' …' : ''}.`;
  } else $('dMapNote').textContent = `${L.nodes.size} nuclides, ${C.edges.size} kinds of step, on the chart of nuclides (protons up, neutrons across${L.bands.length > 1 ? '; bands far apart are drawn separately' : ''}): α decay (red), β⁻ (blue), β⁺ and electron capture (green), neutron capture (grey); orange dots: nuclei that split (large) and their fragments (small). Squares: stable (green), half-life over a year (yellow), a minute to a year (orange), shorter (red); outlined ones are in the box now. Point at one for what led to it and what it became.`;
}
function mapHover(e, big) {
  const P = UI.mapPos, C = W.chain; if (!P || !C) return;
  if (!big && UI.big && UI.big.id === 'chMap') return; // (the small one waits while the big one is open)
  const B = big ? UI.big : null, r = (big ? $('chBig') : $('chMap')).getBoundingClientRect(), ui = SET.ui || 1, z = B ? B.z : 1;
  const o = (big && P.off) || [0, 0], x = ((e.clientX - r.left) / ui - (B ? B.x : 0)) / z - o[0], y = ((e.clientY - r.top) / ui - (B ? B.y : 0)) / z - o[1];
  let hov = null;
  if (P.kind === 'tree') { let bd = 64 / (z * z); const F = C.fis; for (let i = 0; i < F.length; i++) { const dx = P.fx(F[i].d) - x, dy = P.fy(i) - y, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; hov = { kind: 'tree', i, k: 't' + i }; } } }
  else { const L = P.L, b = L.bands.find(b => y >= b.top && y < b.top + b.h); if (b) { const N = Math.floor((x - b.ox) / L.cs), Z = b.z1 - Math.floor((y - b.top) / L.cs), k = Z + '_' + N; if (L.nodes.has(k)) hov = { kind: 'chart', k }; } }
  if ((hov && hov.k) !== (UI.mapHov && UI.mapHov.k)) { UI.mapHov = hov; drawChainMap(); }
}
/* The spectroscope: the light made in the box in the last SPEC_WIN seconds of watching (or since Clear), as counts per
   wavelength — the visible band over its colours with the known lines of the elements that gave it off marked, or
   everything from γ rays to the far infrared on a log scale. */
const SPEC_WIN = 10, SPEC_BANDS = [[1e-3, 'γ'], [0.01, 'X-ray'], [10, 'UV'], [380, 'vis'], [780, 'infrared'], [1e6, '']];
const BALMER = [[656.3, 'Hα'], [486.1, 'Hβ'], [434.0, 'Hγ'], [410.2, 'Hδ']];
let _specView = 'vis', _specFrom = -Infinity;
function specPhotons() {
  const S2 = W.spec; if (!S2) return [];
  const out = [], from = _specFrom > -Infinity ? _specFrom : W.rt - SPEC_WIN; // (since Clear, all that is kept; otherwise the last 10 s)
  for (let i = 0; i < S2.n; i++) { const k = (S2.total - 1 - i) % SPEC_N; if (S2.t[k] < from) break; out.push([S2.nm[k], S2.z[k]]); }
  return out;
}
function drawSpec() {
  const sec = $('dSpecSec'), ph = specPhotons();
  sec.hidden = !W.spec;
  if (sec.hidden) { if (_specFrom > -Infinity) { _specFrom = -Infinity; $('bSpecClear').textContent = 'Clear'; } return; }
  const r = chartCtx(chartCv('chSpec')); if (!r) return; const [ctx, w, h] = r;
  const vis = _specView === 'vis', pad = 6, base = h - 18;
  let lo, hi, fx, nb;
  let nWall0 = 0; for (const q of ph) if (q[1] === -1) nWall0++;
  if (vis) { lo = 380; hi = 780; nb = nWall0 > ph.length / 2 ? 80 : 200; /* (thermal light is a smooth curve: wider bins) */ fx = (nm) => pad + (nm - lo) / (hi - lo) * (w - 2 * pad); }
  else { lo = 1e-6; hi = 1e6; nb = 96; fx = (nm) => pad + (Math.log10(nm) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * (w - 2 * pad); }
  const bins = new Float64Array(nb), zs = new Map();
  let inRange = 0, nWall = 0;
  for (const [nm, z] of ph) {
    if (z === -1) nWall++;
    if (nm < lo || nm >= hi) continue;
    const b = vis ? Math.floor((nm - lo) / (hi - lo) * nb) : Math.floor((Math.log10(nm) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * nb);
    bins[clamp(b, 0, nb - 1)]++; inRange++;
    if (z > 0) zs.set(z, (zs.get(z) || 0) + 1);
  }
  const binNm = (i) => vis ? lo + i / nb * (hi - lo) : Math.pow(10, Math.log10(lo) + i / nb * (Math.log10(hi) - Math.log10(lo)));
  // glowing walls: Planck's law for the photons they gave off, per bin, as a dashed curve over the bars
  let planck = null;
  if (nWall > 20 && W.glow) {
    const kT = PHYS.KB * Math.max(1, W.T), Z3 = 1.2020569;
    planck = new Float64Array(nb);
    for (let i = 0; i < nb; i++) {
      const xa = PHYS.HC / (binNm(i + 1) * kT), xb = PHYS.HC / (binNm(i) * kT); let s = 0;
      for (let j = 0; j < 6; j++) { const x = xa + (j + 0.5) / 6 * (xb - xa); s += x * x / Math.expm1(x); }
      planck[i] = nWall * s * (xb - xa) / 6 / (2 * Z3);
    }
  }
  // the colours (visible) or the bands (everything) along the bottom
  if (vis) { for (let x = pad; x < w - pad; x++) { const nm = lo + (x - pad) / (w - 2 * pad) * (hi - lo), c = wavelengthRGB(nm); ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(x, base + 2, 1, 5); } }
  else {
    ctx.font = '10px ' + cssVar('--font-ui'); ctx.fillStyle = cssVar('--muted');
    for (let i = 0; i < SPEC_BANDS.length - 1; i++) {
      const a = fx(SPEC_BANDS[i][0]), b = fx(SPEC_BANDS[i + 1][0]), lab = SPEC_BANDS[i][1], tw = ctx.measureText(lab).width;
      ctx.fillRect(a, base + 2, 1, 5); if (lab && tw < b - a - 2) ctx.fillText(lab, (a + b - tw) / 2, base + 15);
    }
    const v0 = fx(380), v1 = fx(780); for (let x = Math.floor(v0); x < v1; x++) { const c = wavelengthRGB(380 + (x - v0) / (v1 - v0) * 400); ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(x, base + 2, 1, 5); }
  }
  let top = 0; for (const b of bins) top = Math.max(top, b); if (planck) for (const b of planck) top = Math.max(top, b);
  const bw = (w - 2 * pad) / nb;
  for (let i = 0; i < nb; i++) {
    if (!bins[i]) continue;
    const bh = Math.max(1.5, bins[i] / top * (base - 14)), nm = vis ? lo + (i + 0.5) / nb * (hi - lo) : Math.pow(10, Math.log10(lo) + (i + 0.5) / nb * (Math.log10(hi) - Math.log10(lo)));
    const c = nm >= 380 && nm <= 780 ? wavelengthRGB(nm) : photonColor(PHYS.HC / nm);
    ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(pad + i * bw, base - bh, Math.max(1, bw - (vis ? 0 : 1)), bh);
  }
  if (planck) {
    ctx.strokeStyle = cssVar('--fg'); ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]); ctx.beginPath();
    for (let i = 0; i < nb; i++) { const x = pad + (i + 0.5) * bw, y = base - planck[i] / top * (base - 14); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  // the known lines of the elements that made light here (and hydrogen's Balmer series), marked
  if (vis) {
    const marks = [];
    for (const [z] of [...zs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)) {
      const sym = ELEMENTS[z].sym;
      if (z === 1) for (const [nm, lab] of BALMER) marks.push([nm, lab]);
      else if (LINES[sym]) for (const [nm, wgt] of LINES[sym].l) if (wgt >= 2 && nm >= lo && nm < hi) marks.push([nm, `${sym} ${Math.round(nm)}`]);
    }
    ctx.font = '10px ' + cssVar('--font-data'); ctx.strokeStyle = cssVar('--muted'); ctx.fillStyle = cssVar('--fg'); ctx.setLineDash([2, 3]);
    let lastX = -1e9, row = 0;
    for (const [nm, lab] of marks.sort((a, b) => a[0] - b[0])) {
      const x = fx(nm); ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, 12); ctx.stroke();
      row = x - lastX < 34 ? (row + 1) % 2 : 0; lastX = x; ctx.fillText(lab, x + 2, 10 + row * 10);
    }
    ctx.setLineDash([]);
  }
  if (!inRange) { ctx.fillStyle = cssVar('--muted'); ctx.font = '12px ' + cssVar('--font-ui'); ctx.fillText(vis ? 'No visible light in the last 10 s (try Everything)' : 'No light in the last 10 s', 10, 20); }
  chartHov(chartCv('chSpec'), (x) => {
    const i = Math.floor((x - pad) / bw); if (i < 0 || i >= nb) return null;
    const a = binNm(i), b = binNm(i + 1), bh = bins[i] ? Math.max(1.5, bins[i] / top * (base - 14)) : 0, lam = (v) => v >= 1 ? (v >= 1e4 ? fmtNum(v / 1000, 3) + ' µm' : fmtNum(v, 3) + ' nm') : fmtNum(v * 1000, 3) + ' pm';
    return { x: pad + (i + 0.5) * bw, y: base - bh, lines: [`${lam(a)} – ${lam(b)}`, `${fmtE(PHYS.HC / b)} – ${fmtE(PHYS.HC / a)} a photon`, `${bins[i].toLocaleString('en-US')} photon${bins[i] === 1 ? '' : 's'}`].concat(planck ? [`Planck's law: ${planck[i].toFixed(1)}`] : []) };
  });
  // the note: how many, the strongest line and who made it
  let best = -1, bi = 0; for (let i = 0; i < nb; i++) if (bins[i] > best) { best = bins[i]; bi = i; }
  const peak = vis ? lo + (bi + 0.5) / nb * (hi - lo) : Math.pow(10, Math.log10(lo) + (bi + 0.5) / nb * (Math.log10(hi) - Math.log10(lo)));
  const who = [...zs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([z, n]) => `${ELEMENTS[z].sym} ${n}`).concat(nWall ? [`the glowing walls ${nWall}`] : []).join(', ');
  const wien = W.glow && nWall ? ` The walls at ${fmtT(W.T)} follow Planck's law (dashed); Wien's law puts their brightest light at ${wavelengthText(PHYS.HC / (2.8977719e6 / Math.max(1, W.T))).lam}.` : '';
  $('dSpecNote').textContent = `${ph.length.toLocaleString('en-US')} photon${ph.length === 1 ? '' : 's'} ${_specFrom > -Infinity ? `since Clear (${fmtNum(W.rt - _specFrom, 2)} s)` : `in the last ${SPEC_WIN} s`}` +
    (inRange ? `; strongest at ${vis ? peak.toFixed(0) + ' nm' : wavelengthText(PHYS.HC / peak).lam}` : '') + (who ? `; given off by ${who}` : '') + '.' + (wien || ' Each element gives off its own lines.');
}
function drawTChart() {
  const r = chartCtx(chartCv('chT')); if (!r) return; const [ctx, w, h] = r;
  const H = W.hist; const n = H.T.length;
  if (n < 2) { ctx.fillStyle = cssVar('--muted'); ctx.font = '12px ' + cssVar('--font-ui'); ctx.fillText('Collecting…', 10, 20); return; }
  let lo = Infinity, hi = 0;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, H.T[i], H.bath[i] || Infinity); hi = Math.max(hi, H.T[i], H.bath[i] || 0); }
  lo = Math.max(1, lo); hi = Math.max(hi, lo * 1.2);
  const logy = hi / lo > 20;
  const fy = (T) => { const t = logy ? (Math.log(Math.max(T, 1)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : (T - lo * 0.9) / (hi * 1.05 - lo * 0.9); return h - 8 - clamp(t, 0, 1) * (h - 16); };
  const fx = (i) => 6 + i / (n - 1) * (w - 12);
  ctx.lineWidth = 1.2; ctx.strokeStyle = cssVar('--muted'); ctx.setLineDash([4, 3]); ctx.beginPath();
  for (let i = 0; i < n; i++) { if (!H.bath[i]) continue; const x = fx(i), y = fy(H.bath[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.stroke(); ctx.setLineDash([]);
  ctx.lineWidth = 1.8; ctx.strokeStyle = cssVar('--hot'); ctx.beginPath();
  for (let i = 0; i < n; i++) { const x = fx(i), y = fy(H.T[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.stroke();
  $('chTrange').textContent = `${fmtT(lo)} – ${fmtT(hi)}${logy ? ' (log)' : ''}`;
  chartHov(chartCv('chT'), (x) => { const i = chartNearI(x, n, fx); if (i < 0) return null; return { x: fx(i), y: fy(H.T[i]), col: cssVar('--hot'), lines: [`${fmtT(H.T[i])}`, H.t[i] !== undefined ? `at ${fmtTime(H.t[i] * PHYS.TU_S)}` : '', H.bath[i] ? `bath ${fmtT(H.bath[i])}` : ''].filter(Boolean) }; });
}
function drawEChart(T) {
  const r = chartCtx(chartCv('chE')); if (!r) return; const [ctx, w, h] = r;
  const kT = PHYS.KB * Math.max(T, 1e-3);
  const bins = new Array(24).fill(0), xmax = 6; let n = 0;
  for (const p of W.parts) {
    if (p.dead || p.k !== NUC || p.Z === 0 || p.fast || p.rad) continue;
    const x = 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy) / kT;
    n++; if (x < xmax) bins[Math.floor(x / xmax * bins.length)]++;
  }
  if (n < 4) { ctx.fillStyle = cssVar('--muted'); ctx.font = '12px ' + cssVar('--font-ui'); ctx.fillText('Needs a few atoms', 10, 20); return; }
  const bw = (w - 12) / bins.length, dx = xmax / bins.length;
  const dens = bins.map(b => b / (n * dx));
  const top = 1.15;
  ctx.fillStyle = cssVar('--accent-soft'); ctx.strokeStyle = cssVar('--accent');
  for (let i = 0; i < bins.length; i++) { const bh = clamp(dens[i] / top, 0, 1) * (h - 16); ctx.fillRect(6 + i * bw + 1, h - 8 - bh, bw - 2, bh); }
  ctx.strokeStyle = cssVar('--hot'); ctx.lineWidth = 1.8; ctx.beginPath();
  for (let i = 0; i <= 60; i++) { const x = i / 60 * xmax, y = Math.exp(-x); const px = 6 + x / xmax * (w - 12), py = h - 8 - y / top * (h - 16); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.stroke();
  ctx.fillStyle = cssVar('--muted'); ctx.font = '11px ' + cssVar('--font-data');
  ctx.fillText('0', 6, h - 1); ctx.fillText(`${xmax} kT`, w - 34, h - 1);
  chartHov(chartCv('chE'), (x) => {
    const i = Math.floor((x - 6) / bw); if (i < 0 || i >= bins.length) return null;
    const e0 = i * dx, e1 = (i + 1) * dx, mb = Math.exp(-e0) - Math.exp(-e1);
    return { x: 6 + (i + 0.5) * bw, y: h - 8 - clamp(dens[i] / top, 0, 1) * (h - 16), lines: [`${e0.toFixed(2)}–${e1.toFixed(2)} kT (${fmtE(e0 * kT)}–${fmtE(e1 * kT)})`, `${bins[i]} of ${n} atoms (${(100 * bins[i] / n).toFixed(1)} %)`, `Boltzmann's law: ${(100 * mb).toFixed(1)} %`] };
  });
}

/* ------------------------------------------------------------------ log tab */
const LOG_CLS = { chem: ['Chemistry', '--chem'], em: ['Electrons & light', '--em'], nuc: ['Nuclear', '--nuc'], tool: ['You', '--tool'] };
function buildLogFilters() {
  $('logFilters').innerHTML = Object.entries(LOG_CLS).map(([k, [n, c]]) => `<label class="check"><input type="checkbox" data-f="${k}" ${UI.logFilter[k] ? 'checked' : ''}><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:var(${c})"></i>${n}</label>`).join('');
  $('logFilters').onchange = (e) => { const f = e.target.dataset.f; if (f) { UI.logFilter[f] = e.target.checked; UI.lastLogSeq = -1; renderLog(); } };
  $('logList').onclick = (e) => { const b = e.target.closest('.lgo'); if (b) rewToEvent(+b.dataset.t); };
}
function renderLog() {
  if (UI.lastLogSeq === W.logSeq) return;
  UI.lastLogSeq = W.logSeq;
  const items = W.log.filter(l => UI.logFilter[l.cls] !== false).slice(-120).reverse();
  const canGo = SET.rewOn && undoOK(); // (an event browser: a nuclear event can be rewound to and replayed)
  $('logList').innerHTML = items.length ? items.map(l => `<div class="e"><i style="background:var(${(LOG_CLS[l.cls] || LOG_CLS.tool)[1]})"></i><span>${esc(l.text)}${l.n > 1 ? ` <b>×${l.n}</b>` : ''}${canGo && l.cls === 'nuc' && l.t !== undefined ? ` <button class="lgo" data-t="${l.t}" title="Rewind to just before this and watch it again in slow motion">⟲ replay</button>` : ''}</span><span class="c">${esc(fmtTime(l.t * PHYS.TU_S))}</span></div>`).join('')
    : '<div class="empty">No events yet. Bonds, reactions, ionizations, captures and decays are listed here as they happen.</div>';
  restoreScroll('tp-log');
}

/* ------------------------------------------------------------------ lab panel */
const T_MARKS = [[4.2, 'liquid He'], [77, 'liquid N₂'], [300, 'room'], [1000, '1,000 K'], [1900, 'candle flame'], [5800, 'Sun’s surface'], [3e4, 'plasma'], [1.5e7, 'Sun’s core'], [1.5e8, 'fusion']];
const bFromS = (s) => Math.abs(s) < 3 ? 0 : Math.sign(s) * Math.pow(10, 1 + (Math.abs(s) - 3) / 97 * 4);
const sFromB = (B) => B === 0 ? 0 : Math.sign(B) * Math.round(3 + (clamp(Math.log10(Math.abs(B)), 1, 5) - 1) / 4 * 97);
const spdFromS = (s) => 0.01 * Math.pow(3000, s / 100);
const sFromSpd = (v) => Math.round(100 * Math.log(v / 0.01) / Math.log(3000));
const BOX_MIN = 5, BOX_MAX = 20000; // (1.31, item 74, the owner: "make the minimum box size smaller", "do the same in 3d": 5 Å, was 20 Å)
const boxFromS = (s) => BOX_MIN * Math.pow(BOX_MAX / BOX_MIN, s / 100); // 5 Å … 20,000 Å (2 µm)
const sFromBox = (w) => clamp(Math.round(100 * Math.log(w / BOX_MIN) / Math.log(BOX_MAX / BOX_MIN)), 0, 100);
/* A wrapping box narrower than twice the force reach would let a pair meet through two of its images: below that the
   walls turn solid (and say so over the chamber). */
function boxWrapOk() {
  const b = W.box, m = Math.min(b.tw, b.th, W.d3 ? (b.td > 0 ? b.td : b.d) : Infinity);
  if (W.wall !== 'wrap' || m >= 2 * RC) return;
  W.wall = 'reflect'; setSegValue('segWall', W.wall); syncNWall();
  const t = `Walls made solid: a box whose walls wrap round must be at least ${fmtNum(2 * RC, 2)} Å across (twice the forces' reach), and this one is ${fmtNum(m, 2)} Å.`;
  log('tool', t); toolNote(t);
}
/* Atom drawing: auto, shells, spheres, orbitals (O toggles), or the particle view (nuclei and electrons only, V). */
function setAtomView(v) {
  if (!['auto', 'on', 'off', 'orb', 'nuc'].includes(v)) v = 'auto';
  if (v !== 'nuc' && v !== 'orb') UI.lastView = v;
  R.view.bohr = v; store('bohr', v);
  setSegValue('segBohr', v);
  $('zNuc').setAttribute('aria-pressed', String(v === 'nuc'));
  $('zOrb').setAttribute('aria-pressed', String(v === 'orb'));
  if (UI.tab === 'inspect') renderInspect();
}
function toggleParticleView() { setAtomView(R.view.bohr === 'nuc' ? (UI.lastView || 'auto') : 'nuc'); }
function toggleOrbitalView() { setAtomView(R.view.bohr === 'orb' ? (UI.lastView || 'auto') : 'orb'); }
function setSegValue(id, v) { for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); depSync(); }
/* Settings: a sub-option shows only while its option is on (the owner, 1.27.1): data-dep="segX=v" (that choice),
   "segX!v" (any but that one) or "setX" (that switch on), on the row and on the notes about it. */
function depSync() {
  for (const el of document.querySelectorAll('[data-dep]')) {
    const m = /^(\w+)(?:([=!])(.*))?$/.exec(el.dataset.dep), src = m && document.getElementById(m[1]);
    if (!src) continue;
    let on;
    if (!m[2]) on = !!src.checked;
    else { const b = src.querySelector('button[aria-pressed="true"]'), v = b ? b.dataset.v : null; on = m[2] === '=' ? v === m[3] : v !== null && v !== m[3]; }
    el.classList.toggle('depoff', !on);
  }
}
document.addEventListener('change', (e) => { if (e.target && e.target.type === 'checkbox') depSync(); });
function bindSeg(id, fn) { $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; setSegValue(id, b.dataset.v); fn(b.dataset.v); }); }
/* ---- files: a world saved and loaded, My molecules and saved isotopes exported and imported, as JSON. Saving goes
   through the artifact page's `downloads` capability where the page has one (claude.ai asks the viewer to confirm), and
   through an ordinary download link elsewhere (the desktop app, a saved copy). Loading is a file picker everywhere, so a
   world or a library made on one can be dropped into the other. */
const FILES = { downloads: undefined }; // (undefined: not asked yet; null: none)
async function fileSave(name, text, type) {
  if (FILES.downloads === undefined) {
    FILES.downloads = null;
    const c = typeof window !== 'undefined' ? window.claude : null;
    if (c && typeof c.use === 'function') { try { FILES.downloads = (await c.use('downloads')) || null; } catch (e) { FILES.downloads = null; } }
  }
  if (FILES.downloads) {
    try { await FILES.downloads.save({ filename: name, data: text }); return true; }
    catch (e) { if (e && e.code === 'declined') return false; log('tool', `Could not save ${name} here (${(e && e.code) || e}); trying the browser's own download`); }
  }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type: type || 'application/json' })); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return true;
  } catch (e) { log('tool', `Could not save ${name}: ${e.message || e}`); return false; }
}
function filePick(accept, cb) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept; inp.style.display = 'none'; document.body.appendChild(inp);
  inp.onchange = () => { const f = inp.files && inp.files[0]; inp.remove(); if (!f) return; const r = new FileReader(); r.onload = () => cb(String(r.result || ''), f.name); r.onerror = () => log('tool', `Could not read ${f.name}`); r.readAsText(f); };
  inp.click();
}
const SAVE_KINDS = new Set([NUC, ELEC, POS]);
/* The world as data: the box, bath, fields and pace, every nucleus, atom, ion and free lepton with its velocity (one in
   radiation flight with its energy and direction: a tenth entry), the bonds among them and the magnets, the energy books,
   the beam sources and (rebuilt from the setup) its apparatus, 1.30. Not kept: light, beam particles in flight, and chips'
   circuits (their atoms are saved as atoms). */
const xmOf = (ps) => { const xm = []; ps.forEach((p, i) => { const B = p.muB; if (B && B.zx) xm.push([i, B.Eb, B.zx, B.n0 || 0, B.aug || 0, B.lines || [], B.from || '', B.sp || 'mu-', muList(B).map(u => [u.Eb, u.n, u.n0 || 0])]); }); return xm.length ? { xm } : {}; }; // (exotic atoms of the realistic-particle switch, 1.27: older readers open them as 0.51's muonic atoms)
const musOf = (ps) => { const m = []; ps.forEach((p, i) => { if (p.mu && Array.isArray(p.spin)) m.push([i, ...p.spin, p.eSpin || 0]); }); return m.length ? { mus: m } : {}; }; // (muons' spins of the Muonium-as-hydrogen switch, 1.27: older readers ignore them; only a muonium atom's: a free electron as a wave packet has a spin too, ±1, 1.28.1 bug)
const isoOf = (ps) => { const iso = []; ps.forEach((p, i) => { if (p.iso) iso.push([i, p.iso.lev, p.iso.t12]); }); return iso.length ? { iso } : {}; }; // (isomers of Realistic particles 6, 1.27: their level and half-life; older readers open the ground state)
/* (1.30, bug B5) What a saved world lost: its energy books (every ledger started again at 0 on loading, so the total
   jumped: annihilation 1.69 GeV → 0.26 GeV), its beam sources (a cloud chamber, a linac, a collider opened empty and stayed
   empty) and the setup's apparatus (a collider's rings, magnets and cavities). Now the books are kept; a plain beam source
   (the Fire tool's, a setup's) is kept as data; and a world saved from a setup with apparatus says so (rig), and opening it
   builds that setup's apparatus again, as the setup starts, round the saved particles. Beam particles in flight are still
   not kept (the sources make more). */
const srcPlain = (q) => q && !q.beam && typeof q.kick !== 'function' && q.spec && typeof q.spec === 'object';
const SRC_KEYS = ['x', 'y', 'z', 'ux', 'uy', 'uz', 'KE', 'rate', 'acc', 'count', 'jitter', 'delay'];
function worldExtrasJSON() {
  const ledger = {}; for (const k in W.ledger) if (Number.isFinite(W.ledger[k])) ledger[k] = W.ledger[k];
  const srcs = W.sources.filter(srcPlain).map(q => { const o = { spec: JSON.parse(JSON.stringify(q.spec)) }; for (const k of SRC_KEYS) if (Number.isFinite(q[k])) o[k] = q[k]; if (q.track) o.track = true; return o; });
  const rig = !!(W.collider || (W.zones && W.zones.length) || W.sources.some(q => !srcPlain(q)));
  return { ledger, ...(srcs.length ? { srcs } : {}), ...(rig ? { rig: true } : {}), ...(W.d3 && Object.keys(VIEWS3).length ? { views3: { ...VIEWS3 } } : {}), ...(FW.n ? { fwPts: FW.list.map(w => { fwMeasure(w); const sh = fwShape(w); return [w.pos ? 1 : 0, sh.x, sh.y, w.vx, w.vy]; }) } : {}) }; // (full waves kept as points at their mean place and velocity, 1.32 item 76) // (3-D camera views, 1.32 item 83)
}
/* Opening: the setup's apparatus first (when the save says it had one), then, after the particles, the books and the
   plain sources. */
const RIG_KEYS = ['zones', 'collider', 'sources', 'lasers', 'ramp', 'cloud', 'kc', 'pB'];
function rigBuild(d) {
  const P = d.rig && typeof d.preset === 'string' && PRESETS[d.preset];
  if (!P || typeof P.build !== 'function' || REW.restoring) return null;
  try { P.build(); } catch (e) { clearWorld(); return null; }
  const keep = {}; for (const k of RIG_KEYS) keep[k] = Array.isArray(W[k]) ? W[k].slice() : W[k];
  keep.sources = (keep.sources || []).filter(q => !srcPlain(q)); // (its plain sources come back from the file, as they were)
  clearWorld();
  return keep;
}
function rigRestore(keep, d) {
  if (keep) for (const k of RIG_KEYS) { if (Array.isArray(W[k]) && Array.isArray(keep[k])) { W[k].length = 0; W[k].push(...keep[k]); } else if (keep[k] !== undefined) W[k] = keep[k]; }
  if (Array.isArray(d.srcs)) for (const q of d.srcs.slice(0, RIG_SAVED_MAX)) {
    if (!q || typeof q !== 'object' || !q.spec || typeof q.spec !== 'object' || !SRC_KEYS.slice(0, 2).every(k => Number.isFinite(q[k]))) continue;
    const o = { spec: q.spec, acc: 0 }; for (const k of SRC_KEYS) if (Number.isFinite(q[k])) o[k] = q[k]; if (q.track) o.track = true;
    if (!Number.isFinite(o.ux) || !Number.isFinite(o.uy) || !(o.KE > 0) || !(o.rate > 0)) continue;
    W.sources.push(o);
  }
  if (d.views3 && typeof d.views3 === 'object' && W.d3) views3Put(d.views3);
  if (Array.isArray(d.fwPts)) for (const q of d.fwPts.slice(0, 16)) if (Array.isArray(q) && q.length === 5 && q.every(Number.isFinite)) { const hw = W.box.w / 2 - 0.1, hh = W.box.h / 2 - 0.1; addLepton(q[0] ? POS : ELEC, clamp(q[1], -hw, hw), clamp(q[2], -hh, hh), q[3], q[4]); }
  if (d.ledger && typeof d.ledger === 'object') for (const k in W.ledger) if (Number.isFinite(d.ledger[k])) W.ledger[k] = d.ledger[k];
}
function worldToJSON() {
  const ps = W.parts.filter(p => !p.dead && SAVE_KINDS.has(p.k) && !p.beam && !p.caught);
  const ix = new Map(ps.map((p, i) => [p, i])), r6 = (v) => Math.round(v * 1e6) / 1e6;
  const parts = ps.map(p => { const a = [p.k, p.Z, p.N, p.ne, (p.anti ? 1 : 0) | (p.mu ? 2 : 0) | (p.muB ? 4 : 0), r6(p.x), r6(p.y), r6(p.vx), r6(p.vy)]; if (p.rad) a.push(p.KE); return a; });
  const bonds = [];
  for (const p of ps) for (const bd of p.bonds) { if (bd.a !== p) continue; const j = ix.get(bd.b); if (j !== undefined) bonds.push([ix.get(p), j, bd.order]); }
  if (BO.any) for (const [a, b, o] of boWhole()) { const i = ix.get(a), j = ix.get(b); if (i !== undefined && j !== undefined) bonds.push([i, j, o]); } // (continuous bond orders: kept as whole bonds, so the world opens either way)
  // a 3-D world (version 2): its depth, and each particle's z and vz beside the flat fields (to 1e-10: a reload puts each
  // atom back within 1e-9 of where it was in depth); a reader before 1.23 ignores them and opens the world flat
  const r10 = (v) => Math.round(v * 1e10) / 1e10, d3 = W.d3 ? { depth: W.box.td || W.box.d, cd: W.box.d, Ez: W.Ez || 0, Bax: W.Bax3 || 'z', z: ps.map(p => r10(p.z)), vz: ps.map(p => r10(p.vz)) } : null;
  return { app: 'Atom Forge', v: d3 ? 2 : 1, title: document.title, saved: new Date().toISOString(), preset: UI.preset, box: { w: W.box.tw, h: W.box.th, cw: W.box.w, ch: W.box.h }, wall: W.wall, nWall: W.nWall, T: W.T, gamma: UI.calm ? UI.calm.g : W.gamma, Bz: W.Bz, Ex: W.Ex, Ey: W.Ey, ...(d3 ? { d3 } : {}),
    spf: W.slowSet ? W.userSpf : W.simPerFrame, bspf: W.baseSpf || UI.baseSpf || W.simPerFrame, warp: W.preUltra ? W.preUltra.warp : W.warp, minShow: (W.preUltra ? W.preUltra.minShow : W.minShow) | 0, decayOn: W.decayOn, slowmo: W.slowmo, glow: !!W.glow, parts, bonds, ...xmOf(ps), ...musOf(ps), ...isoOf(ps), xa: W.exo.filter(o => !o.dead && !o.xb).map(o => [o.sp, r6(o.x), r6(o.y), r6(o.z || 0), o.KE, r6(o.ux), r6(o.uy), r6(o.uz || 0), o.cyc || 0, o.m !== XP[o.sp].m ? o.m : 0, o.stop ? 1 : 0, ...(o.spin ? [o.spin.slice()] : [])]), /* (a μ⁺'s spin, 1.27) */ /* (every unstable particle, not only muonic hydrogen and (μα)⁺: a placed muon, kaon, hyperon or hypernucleus was lost on saving, and an undo of something else took it away, 1.26; a collider's beams are not saved) */ magnets: W.magnets.map(m => (W.d3 ? { x: m.x, y: m.y, z: m.z || 0, R: m.R, B: m.B } : { x: m.x, y: m.y, R: m.R, B: m.B })), objs: W.objs.map(objToJSON), chips: W.chips.length, exp: expOn(), left: W.parts.filter(p => !p.dead).length - ps.length,
    ...worldExtrasJSON() }; // (the energy books, beam sources and the setup's apparatus, 1.30 bug B5)
}
/* (1.46) The strongest field a saved world opens with: the Lab's own limit (100,000 T, typed or on the slider) does not
   bind a setup, and the mass spectrometer starts at 200,000 T, which a reload halved. Ten times the strongest setup. */
const B_SAVED_MAX = 2e6;
/* (1.46) How much placed equipment a world opens with: placing has no limit, so this is only a guard against a broken
   file, far past anything placed by hand (it was 50 magnets, 50 sources and 200 objects, and the rest went silently). */
const RIG_SAVED_MAX = 10000;
function worldFromJSON(d) {
  if (!d || d.app !== 'Atom Forge' || !Array.isArray(d.parts) || !Array.isArray(d.bonds) || !d.box) return 'not an Atom Forge world file';
  if (d.parts.length > MAX_PARTS) return `${d.parts.length.toLocaleString('en-US')} particles: over the limit of ${MAX_PARTS.toLocaleString('en-US')} (Settings → Particle limit)`;
  const num = (v, lo, hi, dflt) => (Number.isFinite(v) ? clamp(v, lo, hi) : dflt);
  if (!REW.restoring) { rewClear(); grClear(); }
  setRunning(false); clearWorld(); const rig = rigBuild(d); UI.preset = typeof d.preset === 'string' ? d.preset : 'empty'; UI.calm = null;
  // (1.46: down to the Lab's own smallest box, 5 Å since 1.31; this still forced 20 Å, so a small box grew on every reload.
  // And the walls where they are now (cw, ch, cd) beside where they are going (w, h, depth): a box saved while it was
  // being squeezed goes on being squeezed. It used to open with its walls already at the end, every atom outside them
  // moved to the nearest wall, several onto the same spot.)
  W.box.tw = num(d.box.w, BOX_MIN, BOX_MAX, 200); W.box.th = num(d.box.h, BOX_MIN, BOX_MAX, 140); UI.aspect = W.box.th / W.box.tw;
  W.box.w = num(d.box.cw, BOX_MIN, BOX_MAX, W.box.tw); W.box.h = num(d.box.ch, BOX_MIN, BOX_MAX, W.box.th); W.box.uw = W.box.uh = 0;
  const d3 = d.d3 && typeof d.d3 === 'object' && Number.isFinite(d.d3.depth) && Array.isArray(d.d3.z) && Array.isArray(d.d3.vz) && d.d3.z.length === d.parts.length ? d.d3 : null; // (a 3-D world: version 2)
  if (d3) { world3d(clamp(d3.depth, BOX_MIN, BOX_MAX)); if (Number.isFinite(d3.cd)) W.box.d = clamp(d3.cd, BOX_MIN, BOX_MAX); } // (to 2 µm, as the box-size slider goes in 3-D, 1.24; from 5 Å and with the walls where they were, 1.46)
  const hd = W.d3 ? W.box.d / 2 : 0;
  W.wall = ['reflect', 'wrap', 'open'].includes(d.wall) ? d.wall : 'reflect'; W.nWall = ['reflect', 'absorb', 'pass', 'fast'].includes(d.nWall) ? d.nWall : 'reflect'; W.T = num(d.T, 1, 1e9, 300); W.gamma = num(d.gamma, 0, 1, 0.05); W.Bz = num(d.Bz, -B_SAVED_MAX, B_SAVED_MAX, 0); W.Ex = num(d.Ex, -50, 50, 0); W.Ey = num(d.Ey, -50, 50, 0);
  UI.E = Math.hypot(W.Ex, W.Ey); UI.Eang = UI.E ? Math.round(Math.atan2(W.Ey, W.Ex) * 180 / Math.PI) : (UI.Eang || 0); // (the Lab's field figure and direction, from the field)
  W.simPerFrame = num(d.spf, 1e-15, 1000, W.simPerFrame); W.baseSpf = UI.baseSpf = num(d.bspf, 1e-15, 1000, W.simPerFrame); W.warp = num(d.warp, 1e-6, 1e30, 1); W.minShow = [0, 1, 2].includes(d.minShow) ? d.minShow : 0; W.decayOn = d.decayOn !== false; if (typeof d.slowmo === 'boolean') W.slowmo = d.slowmo; W.glow = d.glow === true; // (the setup's own 1×, saved since 1.28.1: before, the speed it was saved at became 1×; a save from before still does)
  ultraHold(); // (the ultra-realistic mode: real decay rates, nothing held, whatever the save had)
  const made = [], hw = W.box.w / 2, hh = W.box.h / 2;
  for (const q of d.parts) {
    if (!Array.isArray(q) || q.length < 9) { made.push(null); continue; }
    const [k, Z, N, ne, anti, x, y, vx, vy] = q;
    if (![x, y, vx, vy].every(Number.isFinite)) { made.push(null); continue; }
    const px = clamp(x, -hw, hw), py = clamp(y, -hh, hh), j3 = made.length, pz = d3 && Number.isFinite(d3.z[j3]) ? clamp(d3.z[j3], -hd, hd) : 0, vz = d3 && Number.isFinite(d3.vz[j3]) ? d3.vz[j3] : 0;
    let p = null;
    if (k === NUC) { if (!Number.isInteger(Z) || Z < 0 || Z > Z_MAX || !Number.isInteger(N) || N < 0 || N > 400 || !Number.isInteger(ne) || ne < 0 || ne > Z + 3) { made.push(null); continue; } p = (anti & 2) && Z === 1 && N === 0 ? addMuonium(px, py, 0, 1, 0, ne) : addNuc(Z, N, ne, px, py, vx, vy, (anti & 1) === 1, pz); if (anti & 2) { p.vx = vx; p.vy = vy; updateFast(p); } if ((anti & 4) && Z >= 2) { const Eb = MU_EB(Z) * MEV; p.muB = { m: MU_M * MEV - Eb, Eb }; p.m = atomMass(p); p.im = 1 / p.m; W.muBound.push(p); } } // (field 5: 1 antimatter, 2 muonium, 1.12; 4 a muonic atom, whose muon was lost on saving and on undo, 1.26 bug fix)
    else if (k === ELEC || k === POS) p = addLepton(k, px, py, vx, vy, pz, vz);
    if (p && W.d3) { p.vz = vz; if (pz && !p.z) { p.z = pz; p.oz = pz; } updateFast(p); }
    const KE = q[9], v = Math.hypot(vx, vy);
    if (p && Number.isFinite(KE) && KE > 0 && v > 0) setMotion(p, KE, vx / v, vy / v); // (in radiation flight: its energy, as saved)
    made.push(p);
  }
  if (Array.isArray(d.xm)) for (const q of d.xm) { // (an exotic atom of the realistic-particle switch: its binding, its electrons seeing Z − 1, its cascade, 1.27)
    if (!Array.isArray(q)) continue; const p = made[q[0]];
    if (!p || !p.muB || !Number.isFinite(q[1]) || !(q[1] > 0) || !Number.isInteger(q[2]) || q[2] < 1 || q[2] > Math.max(1, p.Z - 1)) continue;
    const sp = q[7] === 'mu+' ? 'mu+' : 'mu-', k = q[2]; // (1.40.1: the antiatoms' μ⁺, and several muons each with its own binding)
    let mus = Array.isArray(q[8]) && q[8].length === k && q[8].every(u => Array.isArray(u) && u.length === 3 && u.every(Number.isFinite) && u[0] > 0) ? q[8].map(u => ({ Eb: u[0], n: Math.max(1, Math.round(u[1])), n0: u[2] })) : null;
    if (!mus) mus = k === 1 ? [{ Eb: q[1], n: 1, n0: +q[3] || 0 }] : Array.from({ length: k }, (_, j) => ({ Eb: j ? muLevelK('mu-', p.Z, p.N, j) : xaLevel('mu-', p.Z, p.N, 1), n: MU_SH(j), n0: +q[3] || 0 }));
    p.muB = muSum({ sp, n0: +q[3] || 0, aug: +q[4] || 0, lines: Array.isArray(q[5]) ? q[5].filter(l => Array.isArray(l) && l.length === 3 && l.every(Number.isFinite)) : null, from: typeof q[6] === 'string' ? q[6].slice(0, 8) : '' }, mus);
    p.m = atomMass(p); p.im = 1 / p.m; refresh(p);
  }
  if (Array.isArray(d.mus)) for (const q of d.mus) { const p = Array.isArray(q) ? made[q[0]] : null; if (p && p.mu && q.length === 5 && q.every(Number.isFinite)) { p.spin = q.slice(1, 4); p.eSpin = q[4] > 0 ? 1 : q[4] < 0 ? -1 : 0; } } // (muonium's muon spin and electron spin, 1.27)
  if (Array.isArray(d.iso)) for (const q of d.iso) { const p = Array.isArray(q) ? made[q[0]] : null; if (p && p.k === NUC && Number.isFinite(q[1]) && q[1] > 0 && Number.isFinite(q[2]) && q[2] > 0) p.iso = { lev: q[1], t12: q[2], Z: p.Z, N: p.N }; } // (1.27)
  let nb = 0;
  for (const b of d.bonds) { if (!Array.isArray(b)) continue; const [i, j, o] = b; const a = made[i], c = made[j]; if (a && c && a !== c && [1, 2, 3].includes(o)) { addBond(a, c, o); nb++; } }
  if (Array.isArray(d.xa)) for (const q of d.xa.slice(0, MAX_EXO)) { // (unstable particles: muonic hydrogen and (μα)⁺ since the 1.26 bug fixes, every one since the exotic-particle sweep)
    if (!Array.isArray(q) || typeof q[0] !== 'string' || ![q[1], q[2], q[3], q[4], q[5], q[6], q[7]].every(Number.isFinite)) continue;
    const hy = /^hy(\d+)_(\d+)$/.exec(q[0]); if (hy && !XP[q[0]]) hypSpecies(+hy[1], +hy[2]); // (a hypernucleus's entry is made when first needed)
    if (!XP[q[0]] || q[0] === 'Mu') continue;
    const m = Number.isFinite(q[9]) && q[9] > 0 ? q[9] : undefined; // (a resonance's own mass, drawn from its width)
    const o = addExo(q[0], clamp(q[1], -hw, hw), clamp(q[2], -hh, hh), Math.max(0, q[4]), q[5], q[6], m, W.d3 ? clamp(q[3], -hd, hd) : 0, W.d3 ? q[7] : 0); o.cyc = q[8] | 0; if (q[10] & 1) o.stop = true; if (Array.isArray(q[11]) && q[11].length === 3 && q[11].every(Number.isFinite)) o.spin = q[11].slice(); // (its spin, 1.27)
  }
  if (Array.isArray(d.magnets)) for (const m of d.magnets.slice(0, RIG_SAVED_MAX)) if (m && Number.isFinite(m.x) && Number.isFinite(m.y) && Number.isFinite(m.B)) { const mm = { x: m.x, y: m.y, R: num(m.R, 1, 1000, 10), B: clamp(m.B, -1e9, 1e9) }; if (W.d3) mm.z = num(m.z, -1e4, 1e4, 0); W.magnets.push(mm); } // (3-D: balls with a depth, 1.24)
  if (W.d3) { W.Ez = num(d3.Ez, -50, 50, 0); W.Bax3 = ['x', 'y', 'z'].includes(d3.Bax) ? d3.Bax : 'z'; } // (3-D fields, 1.24)
  if (Array.isArray(d.objs) && !W.d3) for (const o of d.objs.slice(0, RIG_SAVED_MAX)) { const ob = objFromJSON(o); if (ob) W.objs.push(ob); }
  R.objSel = null;
  rigRestore(rig, d);
  W.dirty++; W.spawned++; W.topo++; W.hist = { t: [], T: [], bath: [] }; R.sel = null; R.msel.clear(); R.oSel.clear();
  mode3dSync(); syncLab(); fitView(); renderInspect(); buildToolOpts();
  const n = made.filter(Boolean).length;
  // (made with Experimental physics that is not on now, e.g. after a restart put it back to normal: the world is saved in
  // normal physics' terms, whole bonds and points, so it opens in the physics set now, and says so, 1.23.1)
  const was = d.exp && typeof d.exp === 'object' ? Object.keys(d.exp).filter(k => SET_EXP.includes(k) && d.exp[k] !== SET[k]) : [];
  const over = ['magnets', 'objs', 'srcs'].filter(k => Array.isArray(d[k]) && d[k].length > RIG_SAVED_MAX); // (1.46: said, not left out silently)
  if (over.length) log('tool', `Opened the first ${RIG_SAVED_MAX.toLocaleString('en-US')} of each: the file holds more ${over.map(k => ({ magnets: 'magnets', objs: 'placed objects', srcs: 'sources' })[k]).join(' and ')} than that`);
  if (was.length) log('tool', `Saved with Experimental settings that are not on now (${was.map(k => EXP_NAME[k]).join(', ')}): opened with the physics as set (Settings → Experimental to turn them on again)`);
  return { n, nb, skipped: d.parts.length - n };
}
function saveWorld() {
  const d = worldToJSON(), name = `atom-forge-world-${(UI.preset || 'world').replace(/[^a-z0-9-]/gi, '')}.json`;
  fileSave(name, JSON.stringify(d)).then((ok) => { if (ok) log('tool', `World saved: ${d.parts.length.toLocaleString('en-US')} particles, ${d.bonds.length.toLocaleString('en-US')} bonds${d.chips ? `; ${d.chips} chip${d.chips === 1 ? '' : 's'} saved as plain atoms` : ''}${d.left ? `; ${d.left} particle${d.left === 1 ? '' : 's'} in flight left out` : ''}`); });
}
/* A world opened by the player (a file, a share code, an experiment, the autosave): at the setup's normal speed, as a
   setup starts (1.28.1: it kept the speed it was saved at, and called that 1×). Undo and rewind keep the speed. */
function speedNormal() { if (W.simPerFrame !== W.baseSpf || W.slowSet || W.slowHold) setSpeed(W.baseSpf); }
function loadWorld() {
  filePick('.json,application/json', (text, name) => {
    let d; try { d = JSON.parse(text); } catch (e) { log('tool', `${name}: not a JSON file`); return; }
    const r = worldFromJSON(d);
    if (typeof r === 'string') { log('tool', `${name}: ${r}`); return; }
    speedNormal();
    log('tool', `World loaded from ${name}: ${r.n.toLocaleString('en-US')} particles, ${r.nb.toLocaleString('en-US')} bonds${r.skipped ? ` (${r.skipped} entries could not be read)` : ''}`);
  });
}
/* Share codes: the saved world (worldToJSON) squeezed (deflate) into one line of text, "AF1:" and base64url, to paste
   into a message; whoever gets it pastes it into Share code… → Open. A page opened with #AF1:… after its address loads
   that world. */
const SHARE_PREFIX = 'AF1:', SHARE_MAX = 30e6;
const b64u = { to: (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  from: (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } };
async function shareEncode(d) {
  const o = Object.assign({}, d); delete o.title; delete o.saved;
  const z = await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
  return SHARE_PREFIX + b64u.to(new Uint8Array(z));
}
async function shareDecode(code) {
  const s = String(code || '').replace(/\s+/g, '').replace(/^#/, '');
  if (!s.startsWith(SHARE_PREFIX)) return 'not a share code (they start with AF1:)';
  if (s.length > SHARE_MAX) return 'too long to be a share code';
  let text;
  try {
    const st = new Blob([b64u.from(s.slice(SHARE_PREFIX.length))]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const rd = st.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > 200e6) { rd.cancel(); return 'too large'; } parts.push(value); }
    text = new TextDecoder().decode(await new Blob(parts).arrayBuffer());
  } catch (e) { return 'the code is damaged or cut short (copy all of it)'; }
  let d; try { d = JSON.parse(text); } catch (e) { return 'the code is damaged'; }
  return d;
}
async function shareOpen(code) {
  const d = await shareDecode(code);
  if (typeof d === 'string') return d;
  const r = worldFromJSON(d);
  if (typeof r === 'string') return r;
  speedNormal();
  log('tool', `World opened from a share code: ${r.n.toLocaleString('en-US')} particles, ${r.nb.toLocaleString('en-US')} bonds${r.skipped ? ` (${r.skipped} entries could not be read)` : ''}`);
  return null;
}
function shareInit() {
  const ok = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  $('bShare').hidden = !ok; if (!ok) return;
  $('bShare').onclick = async () => {
    $('shareOut').value = ''; $('shareCopy').disabled = true; $('shareCopied').textContent = ''; $('shareErr').textContent = ''; $('shareIn').value = '';
    $('shareInfo').textContent = 'Making the code …'; showModal('shareModal');
    const d = worldToJSON(), code = await shareEncode(d), kb = code.length / 1024;
    $('shareOut').value = code; $('shareCopy').disabled = false;
    $('shareInfo').textContent = `${d.parts.length.toLocaleString('en-US')} particles and ${d.bonds.length.toLocaleString('en-US')} bonds in ${kb < 1000 ? Math.ceil(kb) + ' KB' : (kb / 1024).toFixed(1) + ' MB'} of text.` +
      (kb > 900 ? ' That is a lot to paste into a message: Save world… makes a file instead.' : ' Send it to someone with Atom Forge; they paste it below.') + (W.chips.length ? ' Chips go as plain atoms (as in a saved file).' : '');
    $('shareOut').focus(); $('shareOut').select();
  };
  $('shareClose').onclick = () => hideModal('shareModal');
  $('shareCopy').onclick = async () => {
    const t = $('shareOut'); t.focus(); t.select(); let ok2;
    try { await navigator.clipboard.writeText(t.value); ok2 = true; } catch (e) { try { ok2 = document.execCommand('copy'); } catch (e2) { ok2 = false; } }
    $('shareCopied').textContent = ok2 ? 'Copied.' : 'Select the text and copy it (Ctrl+C / ⌘C).';
  };
  $('shareOpen').onclick = async () => {
    $('shareErr').textContent = '';
    const err = await shareOpen($('shareIn').value);
    if (err) { $('shareErr').textContent = err[0].toUpperCase() + err.slice(1) + '.'; return; }
    hideModal('shareModal');
  };
  let h = ''; try { h = decodeURIComponent(location.hash || ''); } catch (e) { h = ''; }
  if (h.startsWith('#' + SHARE_PREFIX)) setTimeout(() => shareOpen(h).then((e) => { if (e) log('tool', `The link's world could not be opened: ${e}`); }), 0);
}
/* The chamber's canvas layers (under the WebGL layer, the WebGL layer, the overlay) drawn into a w × h picture: each
   layer's part over the chamber, as it is seen (1.26 sweep: the WebGL layer reaches 64 px past the chamber on each side,
   and drawn whole it was shrunk toward the middle, its atoms off their labels and bonds by up to 40 px at the edges, in
   gallery pictures). Call it right after render(): the WebGL layer keeps no copy of its frame. */
function layersInto(ctx, w, h) {
  const base = $('cv').getBoundingClientRect();
  for (const id of ['cvbg', 'cvgl', 'cv']) { const c = $(id); if (c && c.width && !c.hidden && c.style.display !== 'none') try { const r = c.getBoundingClientRect(), kx = c.width / Math.max(1, r.width), ky = c.height / Math.max(1, r.height); ctx.drawImage(c, (base.left - r.left) * kx, (base.top - r.top) * ky, base.width * kx, base.height * ky, 0, 0, w, h); } catch (e) { /* (a canvas that cannot be read) */ } }
}
/* Screenshot (1.32 item 81): the chamber as a PNG at the screen's full resolution (its canvases' own pixels), with or
   without the labels and captions (the choice beside the camera button, kept in this browser); F2 takes one. */
function shotBare() { return store('shotBare') === '1'; }
async function shotSave(bare = shotBare()) {
  const c = $('cv'), w = c.width, h = c.height; if (!w || !h) return null;
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  const ctx = t.getContext('2d'); ctx.fillStyle = '#05080c'; ctx.fillRect(0, 0, w, h);
  const lb = R.view.labels; if (bare) { R.view.labels = false; R.bare = true; }
  try { render(W.rt || 0); } catch (e) { /* (what was last drawn) */ }
  layersInto(ctx, w, h); R.view.labels = lb; R.bare = false;
  const blob = await new Promise(res => { try { t.toBlob(res, 'image/png'); } catch (e) { res(null); } });
  if (!blob) { log('tool', 'Could not make the picture'); return null; }
  const d = new Date(), z = (v) => String(v).padStart(2, '0'), name = `atom-forge-${(UI.preset || 'chamber').replace(/[^\w-]+/g, '-')}-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`;
  UI.lastShot = { name, w, h, bare, size: blob.size };
  if (await fileSave(name, blob, 'image/png')) log('tool', `Picture saved: ${name} (${w} × ${h}${bare ? ', no labels' : ''})`);
  return UI.lastShot;
}
function shotMenu(b) {
  let m = $('shotPop'); if (m) { m.remove(); return; }
  m = document.createElement('div'); m.id = 'shotPop'; m.className = 'shotpop'; m.setAttribute('role', 'menu');
  const bare = shotBare();
  m.innerHTML = `<button role="menuitemradio" data-bare="0" aria-checked="${!bare}">With labels and captions</button><button role="menuitemradio" data-bare="1" aria-checked="${bare}">Picture only</button><div class="shotk">F2 takes one the same way</div>`;
  const r = b.getBoundingClientRect(); m.style.left = Math.round(r.left + r.width / 2) + 'px'; m.style.top = Math.round(r.bottom + 6) + 'px';
  document.body.appendChild(m);
  m.onclick = (e) => { const x = e.target.closest('[data-bare]'); if (!x) return; store('shotBare', x.dataset.bare); m.remove(); shotSave(x.dataset.bare === '1'); };
  setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!m.contains(e.target) && e.target !== b) { m.remove(); } document.removeEventListener('pointerdown', off, true); }, true), 0);
}
/* Gallery: worlds kept in this browser (localStorage: an index, and each world as its share code with a 240 px picture).
   A convenience for one viewer, so storage that may be missing or full is said so plainly. */
const GAL_MAX = 40;
function galIndex() { try { const a = JSON.parse(store('gallery') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function galPut(k, v) { try { localStorage.setItem('atomforge.' + k, v); return true; } catch (e) { return false; } }
function galGet(k) { try { return localStorage.getItem('atomforge.' + k); } catch (e) { return null; } }
function galDel(k) { try { localStorage.removeItem('atomforge.' + k); } catch (e) { /* (no storage) */ } }
function galThumb() {
  const c = $('cv'), w = 240, h = Math.max(1, Math.round(240 * c.height / Math.max(1, c.width))), t = document.createElement('canvas'); t.width = w; t.height = h;
  const ctx = t.getContext('2d'); ctx.fillStyle = '#05080c'; ctx.fillRect(0, 0, w, h);
  try { render(W.rt || 0); } catch (e) { /* (a picture of what was last drawn) */ } layersInto(ctx, w, h); // (drawn now: the WebGL layer's frame is gone once the browser has shown it, so the picture had no atoms where it drew them, 1.26 sweep)
  try { return t.toDataURL('image/jpeg', 0.75); } catch (e) { return ''; }
}
function galRender() {
  const list = galIndex(), box = $('galList');
  box.innerHTML = list.length ? list.map(g => `<div class="gcard" data-g="${esc(g.id)}"><img alt="${esc(g.name)}" src="${g.img && /^data:image\/jpeg;base64,/.test(g.img) ? g.img : ''}" data-act="open" title="Open ${esc(g.name)}"><div class="gmeta"><b>${esc(g.name)}</b><span class="note">${esc(new Date(g.t).toLocaleDateString())} · ${Number(g.n || 0).toLocaleString('en-US')} particles</span></div><div class="grow"><button class="btn small" data-act="open">Open</button><button class="btn small" data-act="del">Delete</button></div></div>`).join('')
    : '<p class="note">Nothing kept yet.</p>';
}
async function galSave() {
  const say = (t) => { $('galMsg').textContent = t; };
  const list = galIndex();
  if (list.length >= GAL_MAX) { say(`The gallery holds ${GAL_MAX} worlds: delete one first.`); return; }
  const d = worldToJSON(), code = await shareEncode(d), id = 'g' + Date.now().toString(36);
  const P = PRESETS[UI.preset], name = ($('galName').value || '').trim().slice(0, 50) || (P ? P.name.replace(/^✓ /, '') : 'My world');
  if (!galPut('g.' + id, code)) { say('There is no room left in this browser\'s storage (or it is switched off): delete a world, or use Save world… for a file.'); return; }
  const entry = { id, name, t: Date.now(), n: d.parts.length, img: galThumb() };
  list.unshift(entry);
  if (!galPut('gallery', JSON.stringify(list))) { entry.img = ''; if (!galPut('gallery', JSON.stringify(list))) { galDel('g.' + id); say('There is no room left in this browser\'s storage.'); return; } }
  $('galName').value = ''; say(`Kept “${name}”.`); galRender();
}
function galInit() {
  $('bGallery').hidden = typeof CompressionStream !== 'function';
  $('bGallery').onclick = () => { $('galMsg').textContent = ''; galRender(); showModal('galModal'); };
  $('bBec').onclick = () => openBec();
  $('galClose').onclick = () => hideModal('galModal');
  $('galSave').onclick = () => galSave();
  $('galName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); galSave(); } e.stopPropagation(); });
  $('galList').onclick = async (e) => {
    const a = e.target.closest('[data-act]'), card = e.target.closest('[data-g]'); if (!a || !card) return;
    const id = card.dataset.g, list = galIndex(), g = list.find(x => x.id === id); if (!g) return;
    if (a.dataset.act === 'del') { galDel('g.' + id); galPut('gallery', JSON.stringify(list.filter(x => x.id !== id))); galRender(); return; }
    const code = galGet('g.' + id); if (!code) { $('galMsg').textContent = 'That world is missing from this browser\'s storage.'; return; }
    undoMark('Open from the gallery'); const err = await shareOpen(code); if (err) { $('galMsg').textContent = err; return; }
    hideModal('galModal'); hideMainMenu(); setRunning(true); log('tool', `Opened “${g.name}” from the gallery`);
  };
}
/* Explain: Claude (on claude.ai, or with an API key in Settings) explains what the chamber is doing, from a digest of what
   the panels show; without Claude, the setup's own description and the latest events. */
const EXPLAIN = { busy: false, ctl: null };
function tblText(el, max) {
  if (!el) return '';
  const rows = el.querySelectorAll('tr'); let s = '';
  if (rows.length) for (const r of rows) s += [...r.children].map(c => c.textContent.trim()).filter(Boolean).join(' | ') + '\n';
  else { const t = [...el.children].map(c => c.textContent.replace(/\s+/g, ' ').trim()); if (el.classList.contains('kv')) { for (let i = 0; i + 1 < t.length; i += 2) if (t[i + 1] && t[i + 1] !== '0') s += `${t[i]}: ${t[i + 1]}\n`; } else s = t.filter(Boolean).join('\n'); }
  return s.slice(0, max);
}
function explainDigest() {
  const P = PRESETS[UI.preset], m = measure(), out = [];
  const strip = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  out.push(`Setup: ${P ? P.name + ' — ' + strip(P.hint) : 'built by the viewer'}`);
  out.push(`Box ${fmtNum(W.box.w, 3)} × ${fmtNum(W.box.h, 3)} Å, walls ${W.wall}; heat bath ${fmtT(W.T)} (coupling ${W.gamma}); electric field ${fmtNum(Math.hypot(W.Ex, W.Ey), 3)} V/Å; magnetic field ${fmtNum(W.Bz, 3)} T; motion: ${motionText()}; ${UI.running ? 'running' : 'paused'}${W.slow ? ', in slow motion for an event' : ''}.`);
  out.push(`Measured: temperature ${fmtT(m.T)}${m.Te ? `, electrons ${fmtT(m.Te)}` : ''}; ${m.atoms} nuclei/atoms, ${Math.round(m.ionFrac * 100)} % ionized; ${W.nE} free electrons.`);
  const sp = tblText($('dSpecies'), 1500); if (sp) out.push('What is in the box:\n' + sp);
  const mk = !$('dMadeSec').hidden ? ($('dMadeSum').textContent + '\n' + tblText((() => { const t = document.createElement('table'); t.innerHTML = UI.madeBuild ? UI.madeBuild() : $('dMade').innerHTML; return t; })(), 1000)) : ''; if (mk.trim()) out.push('Made here so far:\n' + mk); // (the whole list, not the panel's share, 1.31)
  const ct = tblText($('dCounts'), 800); if (ct) out.push('Counts:\n' + ct);
  if (!$('dSpecSec').hidden) out.push('Spectrum: ' + $('dSpecNote').textContent);
  if (W.chips.length) out.push('Chips:\n' + $('chipPanel').textContent.replace(/\s+/g, ' ').slice(0, 800));
  const ev = W.log.slice(-15).map(e => `[${e.cls}] ${e.text}${e.n > 1 ? ` (×${e.n})` : ''}`).join('\n'); if (ev) out.push('Latest events, oldest first:\n' + ev);
  const p = R.sel && !R.sel.dead ? R.sel : null;
  if (p) out.push('The viewer has selected one particle; what the inspector shows about it:\n' + $('tp-inspect').textContent.replace(/\s+/g, ' ').slice(0, 1200));
  return out.join('\n\n');
}
function explainLocal() {
  const P = PRESETS[UI.preset], ev = W.log.slice(-5).map(e => '• ' + e.text + (e.n > 1 ? ` (×${e.n})` : ''));
  const strip = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return (P ? strip(P.hint) : 'A world of your own making.') + (ev.length ? '\n\nLately:\n' + ev.join('\n') : '') +
    '\n\n(For an explanation written for what is on screen now, open this on claude.ai, or add a Claude API key in Settings.)';
}
function explainSync() {
  const b = $('bExplain'), sel = R.sel && !R.sel.dead;
  b.textContent = EXPLAIN.busy ? 'Stop' : sel ? 'Explain this (and what is selected)' : 'Explain what\'s happening';
  b.classList.toggle('go', !EXPLAIN.busy);
  $('dExplainWho').textContent = AI.sample ? '' : '(the setup\'s own notes: Claude is not connected here)';
}
async function explainRun() {
  const out = $('dExplain');
  if (EXPLAIN.busy) { if (EXPLAIN.ctl) EXPLAIN.ctl.abort(); return; }
  out.hidden = false; out.classList.remove('bad');
  if (!AI.sample || typeof AI.sample !== 'function') { out.textContent = explainLocal(); return; }
  EXPLAIN.busy = true; EXPLAIN.ctl = new AbortController(); explainSync();
  out.textContent = 'Claude is looking at the chamber …';
  const prompt = 'You are explaining a live, two-dimensional atom-and-particle simulator (Atom Forge) to a curious viewer who is looking at it right now. ' +
    'From the state below, explain in plain language what is happening and the real physics or chemistry behind it, in at most 160 words. ' +
    'If a particle is selected, start with it. Finish with one short suggestion of something to try next in the simulator (heat it, add an element, change a field …). ' +
    'Where the 2-D model simplifies reality, you may say so briefly. Write plain text in short paragraphs: no Markdown, no headings, no bullet symbols.\n\n--- State of the chamber ---\n' + explainDigest();
  try {
    const r = await AI.sample(prompt, { modelTier: 'default', signal: EXPLAIN.ctl.signal, cache: false, onText: (u) => { out.textContent = String(u && u.text != null ? u.text : u).replace(/\*\*/g, ''); } });
    out.textContent = r.text.replace(/\*\*/g, '') + (r.truncated ? ' …' : '');
  } catch (e) {
    const code = (e && e.code) || 'upstream_error';
    if (code === 'cancelled') out.textContent = (e.text || '') + (e.text ? ' …' : 'Stopped.');
    else if (AI_HIDE.includes(code) && !(AI.sample && AI.sample.api)) { AI.sample = null; aiSync(); out.textContent = explainLocal(); }
    else { out.textContent = (e.text ? e.text + '\n\n' : '') + aiErrorText(code); out.classList.add('bad'); }
  } finally { EXPLAIN.busy = false; EXPLAIN.ctl = null; explainSync(); }
}
function explainInit() {
  $('bExplain').onclick = () => explainRun(); explainSync();
  $('chkNarr').checked = !!SET.narr; $('chkNarr').onchange = (e) => { setSetting('narr', e.target.checked); NARR.seq = W.logSeq; if (!e.target.checked) $('narr').hidden = true; };
}
/* The narrator: notable events from the log, each with a caption saying what happened and why, one at a time (the most
   important first: nuclear, then light and charge, then chemistry), each shown at least 5 s; the same kind not again
   within 12 s. */
const NARR = { seq: 0, until: 0, last: new Map(), cur: '', pend: null };
const NARR_RULES = [
  [/^Muon-catalysed fusion: (\S+) → .*fusion no\. (\d+)/, 'mucf', 10, (m) => `<b>Muon-catalysed fusion</b> (this muon’s no. ${m[2]}). In the molecule ${m[1]} the heavy muon holds the two nuclei about 200 times closer than electrons could, close enough to fuse at room temperature or colder: ⁴He + n + 17.6 MeV. The muon usually comes free to do it again.`],
  [/^Muonic atom: μ⁻ caught by (\S+)/, 'muatom', 8, (m) => `<b>A muonic atom.</b> A slowed negative muon was caught by ${m[1]} and fell to an orbit 207 times closer than an electron’s (it is 207 times heavier), giving off X-rays.`],
  [/^Muon transfer/, 'mutr', 6, () => '<b>Muon transfer.</b> The muon hopped to a heavier hydrogen isotope, whose nucleus holds it a little deeper: the first step towards catalysed fusion.'],
  [/^Muon capture by the nucleus/, 'mucap', 8, () => '<b>Muon capture.</b> In a heavy atom the muon’s orbit overlaps the nucleus, and a proton there swallowed it: μ⁻ + p → n + ν. The nucleus, one charge down and hot, boils off neutrons.'],
  [/quark–gluon plasma: (\d+) nucleons melted at √s_NN = ([^,]+), froze out into ([\d,]+) hadrons/, 'qgp', 10, (m) => `<b>Quark–gluon plasma.</b> ${m[1]} protons and neutrons overlapped so hard (${m[2]} per nucleon pair) that they melted into free quarks and gluons: the state the whole universe was in for its first few microseconds. The drop expanded and cooled in about 10⁻²³ s, and at 1.8 trillion K froze back into ${m[3]} hadrons, mostly pions.`],
  [/strings along the beams/, 'strings', 9, () => '<b>Strings.</b> The protons’ quarks flew apart joined by strings of the strong force, which broke again and again into quark–antiquark pairs: each piece became a hadron, so they stream out along the beams.'],
  [/^Annihilation in flight: e⁻ \+ e⁺ → [^(]*[πK][^(]*\(√s = ([\d.]+) GeV/, 'jets', 9, (m) => +m[1] >= 2.5 ? `<b>Two jets.</b> The electron and positron became a quark and an antiquark flying apart; the colour string between them broke into ${'pions and kaons'}, two sprays back to back along the quarks’ paths.` : '<b>Hadrons from light.</b> The electron and positron annihilated into a quark–antiquark pair, which came out as mesons.'],
  [/^Fission: (\S+) \+ n → (\S+) \+ (\S+) \+ (\d)n/, 'fission', 9, (m) => `<b>Fission.</b> A neutron made ${m[1]} split into ${m[2]} and ${m[3]}, freeing ${m[4]} more neutrons that can split other nuclei: a chain reaction. The pieces weigh less than what went in; the missing mass became about 200 MeV of energy (E = mc²), millions of times what a chemical bond releases.`],
  [/^Spontaneous fission/, 'sfission', 8, () => '<b>Spontaneous fission.</b> A heavy nucleus split by itself, with no neutron to start it: quantum tunnelling through the barrier that usually holds it together.'],
  [/^Fusion: (.+?) → (.+?) \(/, 'fusion', 9, (m) => `<b>Fusion.</b> ${m[1]} → ${m[2]}. Two nuclei came close enough, despite their electric repulsion, for the strong force to join them; the product weighs less than the parts, and the difference is released as energy. This is what powers the Sun.`],
  [/^Neutron capture: (\S+) \+ n → (\S+)/, 'ncap', 6, (m) => `<b>Neutron capture.</b> ${m[1]} absorbed a neutron and became ${m[2]}, a heavier isotope of the same element (same protons, one more neutron), giving off the binding energy as a γ ray.`],
  [/^(α|Alpha)[^:]*decay|→ .*\+ (α|⁴He)/, 'alpha', 7, () => '<b>Alpha decay.</b> An unstable nucleus threw out an α particle (two protons and two neutrons), becoming a different element two places down the periodic table.'],
  [/^β⁻|^Beta-minus|β⁻ decay/, 'betam', 7, () => '<b>Beta decay.</b> Inside the nucleus a neutron turned into a proton, sending out an electron and an antineutrino: the weak force at work. The atom moves one place up the periodic table.'],
  [/^β⁺|^Beta-plus|β⁺ decay/, 'betap', 7, () => '<b>Positron emission.</b> A proton in the nucleus turned into a neutron, sending out a positron (antimatter) and a neutrino. The atom moves one place down the periodic table.'],
  [/Electron capture:/, 'ec', 6, () => '<b>Electron capture.</b> The nucleus swallowed one of its own inner electrons, turning a proton into a neutron.'],
  [/^Pair production/, 'pair', 8, () => '<b>Pair production.</b> A γ ray with more than 1.022 MeV turned into an electron and a positron near a nucleus: energy becoming matter and antimatter (E = mc² backwards).'],
  [/^Annihilation.*e[⁺⁻] .*→ 2γ|^Annihilation: e⁺|Annihilation in flight: e⁻ \+ e⁺/, 'annihe', 8, () => '<b>Annihilation.</b> An electron met its antiparticle, a positron: both vanished into two γ rays of 511 keV each, flying apart in opposite directions. This is what a PET scanner detects.'],
  [/^Antimatter annihilation|^Annihilation/, 'annih', 8, () => '<b>Annihilation.</b> Matter met antimatter and both turned into energy: pions and γ rays, carrying away their whole mass.'],
  [/^Decay in flight/, 'flight', 6, () => '<b>Decay in flight.</b> An unstable particle decayed while moving; moving near the speed of light, its clock ran slow (time dilation), so it lived longer than at rest.'],
  [/^Photoelectric effect/, 'photo', 5, () => '<b>Photoelectric effect.</b> A photon with enough energy knocked an electron clean out of an atom. Einstein’s Nobel prize: light comes in packets (photons), and only a big enough packet can free an electron, however bright the light.'],
  [/^Impact ionization/, 'impact', 4, () => '<b>Impact ionization.</b> A fast electron hit an atom hard enough to knock another electron out: now there are two, and in a field they both speed up and do it again. An avalanche, as in a neon sign or a lightning bolt.'],
  [/^Thermal ionization/, 'thermion', 4, () => '<b>Thermal ionization.</b> The atoms are so hot that collisions alone strip electrons off: matter turning into plasma.'],
  [/^Field ionization/, 'fieldion', 5, () => '<b>Field ionization.</b> The electric field is strong enough to pull an electron straight out of an atom.'],
  [/(Electron|Positron) captured:/, 'recomb', 3, () => '<b>Recombination.</b> A free electron was caught by an ion and fell into an orbital, giving off the energy as light, at wavelengths that fingerprint the element.'],
  [/^Ionic bond/, 'ionic', 5, () => '<b>Ionic bond.</b> One atom handed an electron to another: now a positive and a negative ion hold together by electric attraction. That is how salt (Na⁺Cl⁻) is held together.'],
  [/^Charge transfer/, 'xfer', 3, () => '<b>Charge transfer.</b> An electron moved from one atom or molecule to another, the one that holds it more tightly.'],
  [/^Reaction: (.+?) → (.+?)\s+\(ΔH ([+-]?[\d.]+)/, 'react', 4, (m) => `<b>Chemical reaction.</b> ${m[1]} → ${m[2]}: bonds broke and new ones formed. ${Math.abs(+m[3]) < 5 ? 'The new bonds hold about as tightly as the old ones (the heat is under 5 kJ/mol, 0.05 eV, either way): it is thermoneutral.' : +m[3] < 0 ? 'The new bonds hold more tightly, so energy is released as heat (exothermic).' : 'The new bonds are weaker, so heat is taken in (endothermic).'}`], // (1.27 bug 16: a near-zero heat is neither)
  [/^Bond formed: .*→ (\S+)(?: \((.+)\))?/, 'bond', 2, (m) => `<b>A bond formed</b>${m[2] ? `: ${m[2]}` : ''}. Two atoms now share electrons, lowering their energy; the energy released heats their surroundings.`],
  [/^Bond broke/, 'break', 2, () => '<b>A bond broke.</b> A collision delivered more energy than the bond holds (its dissociation energy), and the atoms flew apart.'],
  [/^Photodissociation/, 'photodis', 5, () => '<b>Photodissociation.</b> A photon carried enough energy to break a bond on its own: light doing chemistry, as in the ozone layer.'],
  [/^Bit flipped/, 'seu', 8, () => '<b>A bit flipped.</b> A fast particle freed so many electrons in the transistor that the stored 1 or 0 changed: a single-event upset, the reason spacecraft use radiation-hardened memory.'],
];
function narrTick() {
  const now = UI.vis, box = $('narr');
  // what has been logged since the last look, every frame (also while a caption is up): the most important waits its
  // turn, so that a fission is not lost under the chemistry its fragments start while the caption before it is read
  // (it was looked for only among the last 120 lines once the caption was done, 0.92)
  for (let i = W.log.length - 1; i >= 0; i--) {
    const e = W.log[i]; if (e.seq <= NARR.seq) break;
    for (const [re, kind, pri, fn] of NARR_RULES) {
      const m = re.exec(e.text); if (!m) continue;
      if (now - (NARR.last.get(kind) || -1e9) < 12) break;
      if (!NARR.pend || pri > NARR.pend.pri || now - NARR.pend.t > 8) NARR.pend = { pri, kind, html: fn(m), t: now };
      break;
    }
  }
  NARR.seq = W.logSeq;
  if (now < NARR.until) return;
  const best = NARR.pend && now - NARR.pend.t <= 8 ? NARR.pend : null; NARR.pend = null;
  if (!best) { if (!box.hidden && now > NARR.until + 3) { box.classList.add('fade'); if (now > NARR.until + 4) box.hidden = true; } return; }
  NARR.last.set(best.kind, now); NARR.until = now + 5; NARR.cur = best.kind;
  box.innerHTML = best.html; box.hidden = false; box.classList.remove('fade');
}
/* My molecules and saved isotopes, out and in (merged: what is there stays; a molecule already known by key or name is
   not added twice). */
function libraryToJSON() {
  const mols = myMolsList();
  return { app: 'Atom Forge', v: 1, kind: 'library', saved: new Date().toISOString(), mymols: mols, myisos: MYISO.map(s => [s.Z, s.A, s.charge || 0, s.bare ? 1 : 0, s.anti ? 1 : 0]) };
}
function libraryFromJSON(d) {
  if (!d || d.app !== 'Atom Forge' || d.kind !== 'library') return 'not an Atom Forge library file';
  let nm = 0, ni = 0;
  if (Array.isArray(d.mymols)) for (const m of d.mymols) {
    if (!myMolValid(m) || Object.values(MOLECULES).some(x => x.name.toLowerCase() === String(m.n).toLowerCase())) continue;
    myMolAdd({ k: m.k, n: String(m.n).slice(0, 40), r: m.r, a: m.a, b: m.b, d: String(m.d || '').slice(0, 500), c: m.c, m: m.m, z: m.z }); nm++;
  }
  if (nm) myMolsSave();
  if (Array.isArray(d.myisos)) for (const r of d.myisos) {
    if (!Array.isArray(r) || MYISO.length >= MYISO_MAX) break;
    const [Z, A, q, bare, anti] = r;
    if (!Number.isInteger(Z) || Z < 1 || Z > 118 || !ELEMENTS[Z] || !Number.isInteger(A) || A < Z || A - Z > Math.max(4, 2 * Z + 10) || !Number.isInteger(q) || Math.abs(q) > 8) continue;
    const sp = isoSpec(Z, A, q, bare === 1, anti === 1);
    if (!isoSaved(sp)) { MYISO.push(sp); ni++; }
  }
  if (ni) myIsoStore();
  if (nm || ni) { buildToolOpts(); if (!$('molModal').hidden) renderMolList(); }
  return { nm, ni };
}
function exportLibrary() { const d = libraryToJSON(); fileSave('atom-forge-library.json', JSON.stringify(d)).then((ok) => { if (ok) log('tool', `Library exported: ${d.mymols.length} molecule${d.mymols.length === 1 ? '' : 's'}, ${d.myisos.length} isotope${d.myisos.length === 1 ? '' : 's'}`); }); }
function importLibrary() {
  filePick('.json,application/json', (text, name) => {
    let d; try { d = JSON.parse(text); } catch (e) { log('tool', `${name}: not a JSON file`); return; }
    const r = libraryFromJSON(d);
    if (typeof r === 'string') { log('tool', `${name}: ${r}`); return; }
    log('tool', `Library imported from ${name}: ${r.nm} new molecule${r.nm === 1 ? '' : 's'}, ${r.ni} new isotope${r.ni === 1 ? '' : 's'}`); syncSettings();
  });
}
/* ---- typed values: the figure beside a slider is clicked and typed over, with a unit chosen from a dropdown beside
   it (Enter sets it, Escape leaves it). Each entry: the units it can be typed in (to/from the base unit), the current
   value in the base unit, and what to do with a typed one (brought to the slider's range). */
const lin = (u, k) => ({ u, to: (v) => v * k, from: (v) => v / k });
// (each list runs smallest to largest: unitFor picks the first that puts a value between 1 and 1000)
const U_TEMP = [lin('µK', 1e-6), lin('mK', 1e-3), lin('K', 1), lin('kK', 1e3), lin('MK', 1e6), lin('GK', 1e9), { u: '°C', to: (v) => v + 273.15, from: (v) => v - 273.15 }, { u: '°F', to: (v) => (v - 32) / 1.8 + 273.15, from: (v) => (v - 273.15) * 1.8 + 32 }];
const U_B = [lin('µT', 1e-6), lin('mT', 1e-3), lin('T', 1), lin('kT', 1e3), lin('MT', 1e6), lin('G', 1e-4), lin('kG', 0.1)];
const U_E = [lin('V/m', 1e-10), lin('kV/m', 1e-7), lin('V/µm', 1e-4), lin('MV/m', 1e-4), lin('kV/cm', 1e-5), lin('V/nm', 0.1), lin('V/Å', 1), lin('GV/m', 0.1)];
const U_LEN = [lin('fm', 1e-5), lin('pm', 0.01), lin('Å', 1), lin('nm', 10), lin('µm', 1e4), lin('mm', 1e7)];
const U_TIME = [lin('ys', 1e-24 / PHYS.TU_S), lin('zs', 1e-21 / PHYS.TU_S), lin('as', 1e-18 / PHYS.TU_S), lin('fs', 1e-15 / PHYS.TU_S), lin('ps', 1e-12 / PHYS.TU_S), lin('ns', 1e-9 / PHYS.TU_S), lin('µs', 1e-6 / PHYS.TU_S), lin('ms', 1e-3 / PHYS.TU_S), lin('s', 1 / PHYS.TU_S)]; // (base: the engine's time unit)
const U_ENERGY = [lin('meV', 1e-3), lin('eV', 1), lin('keV', 1e3), lin('MeV', 1e6), lin('GeV', 1e9), lin('TeV', 1e12), lin('PeV', 1e15)];
const TYPED = {
  tVal: { units: U_TEMP, pick: tPick, get: () => W.T, apply: (T) => { setBathT(T); syncLab(); }, why: 'the bath runs from 1 K to a billion K' },
  bVal: { units: U_B, get: () => W.Bz, apply: (B) => { W.Bz = Math.abs(B) < 1e-9 ? 0 : clamp(B, -1e5, 1e5); syncLab(); }, why: 'fields up to 100,000 T (a magnetar’s)' },
  eVal: { units: U_E, get: () => UI.E, apply: (E) => { UI.E = clamp(Math.abs(E), 0, 50); applyE(); syncLab(); }, why: 'fields up to 50 V/Å: past that every atom is torn apart at once' },
  boxW: { units: U_LEN, get: () => W.box.tw, apply: (w) => { if (W.d3) { const k = clamp(w, BOX_MIN, BOX_MAX) / W.box.tw; W.box.tw *= k; W.box.th = clamp(W.box.th * k, BOX_MIN, BOX_MAX); W.box.td = clamp((W.box.td || W.box.d) * k, BOX_MIN, BOX_MAX); } else { W.box.tw = clamp(w, BOX_MIN, BOX_MAX); UI.aspect = W.box.th / W.box.tw; } boxWrapOk(); syncLab(); }, why: 'the box is 5 Å to 2 µm across' }, // (3-D: the whole box scaled, 1.24)
  boxH: { units: U_LEN, get: () => W.box.th, apply: (h) => { W.box.th = clamp(h, BOX_MIN, BOX_MAX); UI.aspect = W.box.th / W.box.tw; boxWrapOk(); syncLab(); }, why: 'the box is 5 Å to 2 µm across' }, // (3-D: the height alone since 1.25.0; it set the depth too, shown as one figure "h × d" that typing replaced)
  boxD: { units: U_LEN, get: () => W.box.td || W.box.d, apply: (d) => { W.box.td = clamp(d, BOX_MIN, BOX_MAX); UI.aspectD = W.box.td / W.box.tw; boxWrapOk(); syncLab(); }, why: 'the box is 5 Å to 2 µm across' }, // (3-D: the depth, its own figure, 1.25.0)
  spdVal: { units: U_TIME, get: () => W.simPerFrame, apply: (tu) => { W.simPerFrame = clamp(tu, DT_MIN, 1000); syncLab(); syncSpeed(); }, why: `from one shortest time step (${fmtTime(DT_MIN * PHYS.TU_S)}) to ${fmtTime(1000 * PHYS.TU_S)} per 1/60 s` },
  cEVal: { units: U_ENERGY, get: () => (W.collider ? W.collider.E : cEFromS(+$('cESlider').value)), apply: (E) => { if (!W.collider) return; setColliderEnergy(clamp(E, cEFromS(0), cEFromS(1000))); syncCollider(); } },
  cE2Val: { units: U_ENERGY, get: () => (W.collider && W.collider.E2 !== null && W.collider.E2 !== undefined ? W.collider.E2 : cEFromS(+$('cE2Slider').value)), apply: (E) => { const C = W.collider; if (!C) return; setColliderEnergy(C.E, clamp(E, cEFromS(0), cEFromS(1000))); syncCollider(); } },
  cNVal: { units: null, int: true, get: () => (W.collider ? W.collider.bunch : +$('cNSlider').value), apply: (n) => { n = clamp(Math.round(n), 1, 30); $('cNSlider').value = n; $('cNVal').textContent = String(n); if (W.collider) W.collider.bunch = n; } },
};
/* Temperatures in the scale chosen in Settings; in kelvin, with the prefix that suits the value. */
function tPick(T) { if (T_UNIT === 'C') return '°C'; if (T_UNIT === 'F') return '°F'; for (const u of ['mK', 'K', 'kK', 'MK', 'GK']) { const a = Math.abs(U_TEMP.find(x => x.u === u).from(T)); if (a >= 1 && a < 1000) return u; } return 'K'; }
/* A typed value the setting cannot take is set to the nearest it can, and a note says so (and why) under the figure. */
function typedNote(el, text) {
  const n = document.createElement('div'); n.className = 'typedNote'; n.setAttribute('role', 'status'); n.textContent = text;
  document.body.appendChild(n);
  const r = el.getBoundingClientRect(); n.style.left = Math.max(8, Math.min(innerWidth - 280, r.left)) + 'px'; n.style.top = (r.bottom + 6) + 'px';
  setTimeout(() => n.remove(), 4000);
  log('tool', text);
}
/* The unit a value is best shown in: the one that puts it between 1 and 1000 (the first of the list otherwise), or the
   entry's own choice. */
function unitFor(T, base) {
  if (T.pick) return T.pick(base);
  if (!T.units) return null;
  for (const u of T.units) { const a = Math.abs(u.from(base)); if (a >= 1 && a < 1000) return u.u; }
  return T.units[0].u;
}
const fmtTyped = (v) => { if (!Number.isFinite(v)) return ''; const a = Math.abs(v); const s = a >= 1e6 || (a > 0 && a < 1e-3) ? v.toExponential(3) : a >= 100 ? v.toFixed(a >= 1e4 ? 0 : 1) : v.toPrecision(4); return String(+s); };
function parseTyped(str) { const m = /^\s*([-+]?(?:\d[\d,]*\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*$/i.exec(str); if (!m) return null; const v = parseFloat(m[1].replace(/,/g, '')); return Number.isFinite(v) ? v : null; }
const typedOpen = (id) => { const el = $(id); return !!(el && el.querySelector('input')); }; // (a label being edited is left alone by the periodic refreshes)
function setTxt(id, text) { const el = $(id); if (el && !el.querySelector('input') && el.textContent !== text) el.textContent = text; }
function attachTyped(el, T) {
  if (!el || el.dataset.typed) return;
  el.dataset.typed = '1'; el.classList.add('typed'); el.title = 'Click to type a value'; el.tabIndex = 0; el.setAttribute('role', 'button');
  const open = () => {
    if (el.querySelector('input')) return;
    const was = el.textContent, base = T.get();
    // the unit the figure is shown in (the first number's unit: "16.4 as per 1/60 s" → as), else the best fit
    const shown = /[-+]?\d[\d,]*(?:\.\d+)?(?:e[-+]?\d+)?\s*([^\s\d,.]+)/i.exec(was);
    let unit = T.units ? (shown && T.units.find(u => u.u === shown[1])) || T.units.find(u => u.u === unitFor(T, base)) || T.units[0] : null;
    const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'typedIn'; inp.setAttribute('aria-label', 'Type a value'); inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.value = fmtTyped(unit ? unit.from(base) : base);
    let sel = null;
    if (unit) { sel = document.createElement('select'); sel.className = 'typedU'; sel.setAttribute('aria-label', 'Unit'); for (const u of T.units) { const o = document.createElement('option'); o.value = u.u; o.textContent = u.u; sel.appendChild(o); } sel.value = unit.u; }
    el.textContent = ''; el.appendChild(inp); if (sel) el.appendChild(sel);
    inp.focus(); inp.select();
    let done = false;
    const close = (commit) => {
      if (done) return; done = true;
      const v = commit ? parseTyped(inp.value) : null;
      el.textContent = was;
      if (v !== null) {
        const want = unit ? unit.to(v) : v; T.apply(want);
        const got = T.get();
        if (!T.int && Number.isFinite(got) && Math.abs(got - want) > 1e-6 * Math.max(Math.abs(want), Math.abs(got), 1e-300)) {
          const gu = unit || null;
          typedNote(el, `Set to ${fmtTyped(gu ? gu.from(got) : got)}${gu ? ' ' + gu.u : ''}, not ${fmtTyped(v)}${gu ? ' ' + gu.u : ''}: ${T.why || 'the nearest this setting can take'}`);
        }
      }
    };
    const stop = (e) => e.stopPropagation();
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close(true); } else if (e.key === 'Escape') { e.preventDefault(); close(false); } e.stopPropagation(); });
    inp.addEventListener('keyup', stop); inp.addEventListener('keypress', stop);
    // leaving the box commits, unless the focus went to the unit dropdown beside it
    inp.addEventListener('blur', () => setTimeout(() => { if (!done && document.activeElement !== sel) close(true); }, 0));
    if (sel) {
      sel.addEventListener('change', () => { // the number is converted into the new unit, so the value itself does not change
        const v = parseTyped(inp.value), nu = T.units.find(u => u.u === sel.value) || unit;
        if (v !== null) inp.value = fmtTyped(nu.from(unit.to(v)));
        unit = nu; inp.focus();
      });
      sel.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close(true); } else if (e.key === 'Escape') { e.preventDefault(); close(false); } e.stopPropagation(); });
      sel.addEventListener('blur', () => setTimeout(() => { if (!done && document.activeElement !== inp) close(true); }, 0));
      sel.addEventListener('mousedown', stop); sel.addEventListener('click', stop);
    }
    inp.addEventListener('click', stop);
  };
  el.addEventListener('click', (e) => { if (e.target === el || !el.querySelector('input')) open(); });
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); open(); } });
}
function bindTyped() { for (const id of Object.keys(TYPED)) attachTyped($(id), TYPED[id]); }
/* The tool options' figures (radius, energy, temperature, field, wavelength, rate): the same editors, made each time the
   bar is built. A typed value sets the tool's slider position (clamped to its range) and the bar is drawn again. */
const U_LIGHT = [lin('fm', 1e-6), lin('pm', 1e-3), lin('Å', 0.1), lin('nm', 1), lin('µm', 1e3), lin('mm', 1e6)].map(u => ({ u: u.u, to: (v) => 1239.84198 / u.to(v), from: (E) => u.from(1239.84198 / E) })).concat(U_ENERGY); // (wavelength ↔ photon energy in eV)
const logS = (v, off, lo, hi) => clamp(100 * (Math.log10(Math.max(1e-12, v)) + off), lo, hi); // (not rounded to the slider's steps: the typed value is kept as typed)
function toolTyped(t, o) {
  const again = () => buildToolOpts();
  const M = {
    oRV: { units: U_LEN, get: () => o.R, apply: (R) => { o.R = clamp(R, RAD_MIN[t], RAD_MAX); again(); } },
    oSV: { units: U_ENERGY, get: () => pullU(), apply: (U) => { o.s = logS(U, 2, -100, 800); again(); }, why: 'the push and pull go from 1 meV to 1 MeV' },
    oKEV: { units: U_ENERGY, get: () => fireKE(), apply: (E) => { o.s = logS(E, 2, -100, 1700); again(); }, why: 'particles are fired with 1 meV to 1 PeV' },
    oTV: { units: U_TEMP, pick: tPick, get: () => heatT(), apply: (T) => { o.s = logS(T, 0, 0, 900); again(); }, why: 'the heat tool runs from 1 K to a billion K' },
    oEV: { units: U_ENERGY, get: () => sparkE(), apply: (E) => { o.s = logS(E, 0, -100, 1200); again(); }, why: 'sparks of 0.1 eV to 1 TeV' },
    oBV: { units: U_B, get: () => Math.abs(magB()), apply: (B) => { o.s = logS(Math.abs(B), 0, 0, 900); again(); }, why: 'magnets of 1 T to a billion T' },
    oLV: { units: U_LIGHT, pick: (E) => { const lam = 1239.84198 / E; return lam >= 1e4 ? 'µm' : lam >= 1 ? 'nm' : lam >= 1e-3 ? 'pm' : 'fm'; }, get: () => lightE(), apply: (E) => { o.s = logS(E, 1, -100, 1100); again(); }, why: 'light from 0.01 eV (124 µm) to 10 GeV' },
    oRateV: { units: null, int: true, get: () => o.rate, apply: (r) => { o.rate = clamp(Math.round(r), 5, 400); again(); } },
  };
  for (const id of Object.keys(M)) attachTyped($(id), M[id]);
}
function bindLab() {
  bindTyped();
  $('tMarks').innerHTML = T_MARKS.map(([T, n]) => `<button class="mark" data-t="${T}" title="${fmtT(T)}">${esc(n)}</button>`).join('');
  $('tMarks').onclick = (e) => { const b = e.target.closest('.mark'); if (b) { setBathT(+b.dataset.t); syncLab(); } };
  $('tSlider').oninput = (e) => { W.ramp = null; rampSync(); setBathT(Math.pow(10, +e.target.value / 100)); syncLabText(); };
  $('bRamp').onclick = () => {
    if (W.ramp) { W.ramp = null; rampSync(); return; }
    const to = +$('rampTo').value, dur = +$('rampDur').value;
    W.ramp = { from: Math.max(1, W.T), to, dur, t: 0 }; if (!W.gamma) setSegValue('segBath', W.gamma = 0.05); rampSync();
    log('tool', `Bath going from ${fmtT(W.ramp.from)} to ${fmtT(to)} over ${fmtNum(dur, 3)} s of running`);
  };
  bindSeg('segBath', (v) => { W.gamma = +v; syncLabText(); });
  $('bSlider').oninput = (e) => { W.Bz = bFromS(+e.target.value); syncLabText(); };
  $('eSlider').oninput = (e) => { UI.E = +e.target.value / 100; applyE(); syncLabText(); };
  bindSeg('segEdir', (v) => { UI.Eang = v === 'z' || v === '-z' ? v : +v; applyE(); }); // (3-D: ±z too, 1.24)
  bindSeg('segBdir', (v) => { W.Bax3 = v; log('tool', `Magnetic field along ${v} (3-D)`); });
  $('bMagClear').onclick = () => { W.magnets.length = 0; syncLabText(); };
  bindSeg('segWall', (v) => { W.wall = v; syncNWall(); boxWrapOk(); }); // (wrapping chosen in a box too small for it: solid again, said why, 1.31)
  bindSeg('segNWall', (v) => { W.nWall = v; syncNWall(); log('tool', `Neutrons at the walls: ${{ reflect: 'bounce back (a reflector)', absorb: 'absorbed, the slow ones most (the 1/v law)', pass: 'pass through', fast: 'fast ones (over 0.1 MeV) leave, slower ones bounce back' }[v]}`); });
  $('chkGlow').onchange = (e) => { W.glow = e.target.checked; };
  $('boxSlider').oninput = (e) => { const w = boxFromS(+e.target.value); W.box.tw = w; W.box.th = w * UI.aspect; if (W.d3) W.box.td = w * (UI.aspectD || 1); boxWrapOk(); syncLabText(); }; // (3-D: the depth with them, 1.24; too small to wrap: solid walls, 1.31)
  $('spdSlider').oninput = (e) => { W.simPerFrame = spdFromS(+e.target.value); syncLabText(); syncSpeed(); };
  bindSeg('segMinShow', (v) => { if (!W.ultra) W.minShow = +v; syncLabText(); });
  $('warpSlider').oninput = (e) => { if (W.ultra) return; W.warp = Math.pow(10, +e.target.value); syncLabText(); if (UI.tool === 'place' || UI.tool === 'fire') buildToolOpts(); };
  $('chkDecay').onchange = (e) => { W.decayOn = e.target.checked; log('tool', W.decayOn ? 'Radioactive decay resumed' : 'Radioactive decay paused'); syncLabText(); if (UI.tool === 'place' || UI.tool === 'fire') buildToolOpts(); };
  $('chkSlowmo').onchange = (e) => { W.slowmo = e.target.checked; store('slowmo', e.target.checked ? '1' : '0'); };
  bindSeg('segBohr', (v) => { setAtomView(v); });
  bindSeg('segColor', (v) => { R.view.color = v; });
  try { const vf = JSON.parse(store('viewflags') || 'null'); if (vf && typeof vf === 'object') for (const k of ['labels', 'tracks', 'rays', 'hbonds', 'ionic', 'grid', 'decayCards']) if (typeof vf[k] === 'boolean') R.view[k] = vf[k]; } catch (e) { /* (defaults) */ }
  for (const c of document.querySelectorAll('[data-view]')) c.onchange = () => { R.view[c.dataset.view] = c.checked; store('viewflags', JSON.stringify(R.view)); };
  $('bIdentify').onclick = () => { identifyMolecules(); };
  $('bSaveWorld').onclick = () => saveWorld(); $('bLoadWorld').onclick = () => loadWorld();
  shareInit(); explainInit(); askInit(); galInit();
  { const ib = $('tp-inspect'); // the quark view: drag a quark, pick a nucleon, put it back
    ib.addEventListener('pointerdown', (e) => { if (e.target.id === 'insQuarks') { qPointer(e, 'down'); if (QV.drag) e.target.setPointerCapture(e.pointerId); } });
    ib.addEventListener('pointermove', (e) => { if (QV.drag) qPointer(e, 'move'); });
    ib.addEventListener('pointerup', (e) => { if (QV.drag) qPointer(e, 'up'); });
    ib.addEventListener('pointercancel', (e) => { if (QV.drag) qPointer(e, 'up'); });
    ib.addEventListener('click', (e) => { const b = e.target.closest('[data-q]'), v = e.target.closest('button[data-v]');
      // ("Put it back" removed, 1.39.2, the owner: "remove the put it back button from the inspect panel": the picture follows what is left after a pull, and resets with the next particle chosen)
      if (b && b.dataset.q === 'pick' && v) { QV.pick = v.dataset.v; QV.key = ''; renderInspect(); } }); }
  $('bClear').onclick = () => { undoMark('Empty the chamber'); clearWorld(); W.hist = { t: [], T: [], bath: [] }; R.sel = null; log('tool', 'Chamber emptied'); renderInspect(); };
  $('bSrcClear').onclick = () => { W.sources.length = 0; W.lasers.length = 0; };
  $('bClearProd').onclick = () => { const n = clearProducts(); if (R.sel && R.sel.dead) R.sel = null; if (R.selX && R.selX.o && R.selX.o.dead) R.selX = null; R.msel.clear(); log('tool', n ? `Chamber cleared: ${n.toLocaleString('en-US')} product${n === 1 ? '' : 's'} removed; the collider and its beams stay` : 'Chamber cleared: nothing to remove'); W.dirty++; renderInspect(); }; // (1.39.6)
}
function setBathT(T) { W.T = clamp(T, 1, 1e9); }
function applyE() {
  if (W.d3) { W.Ez = UI.Eang === 'z' ? UI.E : UI.Eang === '-z' ? -UI.E : 0; if (W.Ez) { W.Ex = 0; W.Ey = 0; return; } } // (3-D: along ±z, 1.24)
  const a = (typeof UI.Eang === 'number' ? UI.Eang : 0) * Math.PI / 180; // (±z, a 3-D choice, is none in the plane)
  W.Ex = UI.E * Math.cos(a); W.Ey = UI.E * Math.sin(a);
  if (Math.abs(W.Ex) < 1e-12) W.Ex = 0; if (Math.abs(W.Ey) < 1e-12) W.Ey = 0;
}
function syncLab() {
  $('tSlider').value = Math.round(100 * Math.log10(Math.max(1, W.T)));
  setSegValue('segBath', W.gamma);
  $('bSlider').value = sFromB(W.Bz);
  UI.E = Math.hypot(W.Ex, W.Ey);
  if (UI.E) UI.Eang = Math.round(((Math.atan2(W.Ey, W.Ex) * 180 / Math.PI) + 360) % 360);
  else if (W.d3 && W.Ez) { UI.E = Math.abs(W.Ez); UI.Eang = W.Ez > 0 ? 'z' : '-z'; } // (3-D: along z, 1.24)
  else if (UI.Eang === 'z' || UI.Eang === '-z') { if (!W.d3) UI.Eang = 0; }
  $('eSlider').value = Math.round(UI.E * 100); setSegValue('segEdir', UI.Eang || 0); setSegValue('segBdir', W.Bax3 || 'z');
  setSegValue('segWall', W.wall); syncNWall(); $('chkGlow').checked = !!W.glow; rampSync();
  UI.aspect = W.box.th / W.box.tw; if (W.d3) UI.aspectD = (W.box.td || W.box.d) / W.box.tw; // (3-D: the depth's share, kept as the slider scales the box, 1.24)
  $('boxSlider').value = sFromBox(W.box.tw);
  $('spdSlider').value = sFromSpd(W.simPerFrame);
  $('warpSlider').value = Math.round(Math.log10(W.warp)); setSegValue('segMinShow', W.minShow | 0);
  $('chkDecay').checked = W.decayOn; $('chkSlowmo').checked = W.slowmo;
  setSegValue('segBohr', R.view.bohr); setSegValue('segColor', R.view.color);
  for (const c of document.querySelectorAll('[data-view]')) c.checked = !!R.view[c.dataset.view];
  syncLabText();
}
function syncLabText() {
  setTxt('tVal', fmtT(W.T));
  $('bathNote').textContent = W.gamma === 0 ? 'Insulated: total energy is conserved, so reactions heat or cool the sample by themselves.'
    : `Every particle trades energy with a ${fmtT(W.T)} bath (Langevin thermostat), relaxing over about ${fmtTime(PHYS.TU_S / W.gamma)}.` + (UI.calm ? ` Strong while the setup settles: back to its own after the first ${fmtTime(UI.calm.until * PHYS.TU_S)}.` : '');
  setTxt('bVal', W.Bz ? (W.Bz > 0 ? '+' : '−') + fmtTesla(Math.abs(W.Bz)) : '0 T');
  setTxt('eVal', UI.E ? `${UI.E.toFixed(2)} V/Å` : '0 V/Å');
  $('magCount').textContent = W.magnets.length ? `${W.magnets.length} magnet${W.magnets.length > 1 ? 's' : ''} placed` : 'No magnets placed';
  setTxt('boxW', W.box.tw.toFixed(0)); setTxt('boxH', W.box.th.toFixed(0)); if (W.d3) setTxt('boxD', (W.box.td || W.box.d).toFixed(0)); // (3-D: the depth its own figure, 1.25.0)
  setTxt('spdVal', motionText());
  $('warpVal').textContent = !W.decayOn ? 'paused' : warpWords() === 'real' ? 'real rate' : warpWords();
  $('warpNote').textContent = !W.decayOn ? 'Paused: no nucleus decays until it is switched back on.'
    : `Nuclei and unstable particles age ${fmtTime(decayPerSecond()).replace(/ as$/, ' attoseconds')} per second you watch${warpWords() === 'real' ? ', the same as everything else' : W.warp < 1 ? `, slower than everything else: they live ${fmtFactor(1 / W.warp)} longer than they really do, so they fly that much further` : ''}.` + (W.minShow ? ' The shortest-lived (resonances, π⁰, Σ⁰ …) are held until they have flown a few ångströms or a moment has passed: the same decays, only further along.' : '');
  $('warpSlider').disabled = !W.decayOn || !!W.ultra;
  for (const b of $('segMinShow').querySelectorAll('button')) b.disabled = !!W.ultra;
  if (W.ultra) $('warpNote').textContent += ' The ultra-realistic mode keeps decays at their real rates (Settings → Experimental).';
}

/* The Motion readout: the set speed, and while slow motion holds time back, how far it has slowed it. */
function motionText() { // the motion the simulation actually gets through each frame (less than it is set to in slow motion, or at the computer's limit)
  const slow = UI.slow && UI.adv > 0 && UI.adv < 0.9 * W.simPerFrame; // (light in flight holding time back; slow motion itself is the speed shown, 1.14)
  if (!(UI.adv > 0) || (!UI.running && !slow)) return `${fmtTime(W.simPerFrame * PHYS.TU_S)} per 1/60 s`; // (paused in slow motion: still shows the slow motion it was in)
  return `${slow ? 'slow motion: ' : ''}${fmtTime(Math.min(UI.adv, W.simPerFrame) * PHYS.TU_S)} per 1/60 s${!slow && UI.capped ? ' (as fast as this computer goes)' : ''}`; // (per sixtieth of a second, whatever the frame rate: simFrame keeps to real time)
}
/* ------------------------------------------------------------------ speed (simulated time per frame) */
const SPEED_MIN = -9, SPEED_MAX = 4; // 1/512× … 16× the setup's normal speed
/* A speed as a multiple of the setup's own (1.10: one way of writing every speed, the slowest included): 2×, 1/512×,
   1/9,200×, 1/9.2·10¹¹× … and, beside it in the speed menu and its tooltip, the simulated time each second shows. */
const SUPD = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function speedText(m) {
  if (m >= 0.95) return (m >= 9.5 ? Math.round(m) : Math.round(m * 10) / 10) + '×';
  const inv = 1 / m;
  if (inv < 1e6) { const r = inv < 1000 && Math.abs(inv - Math.round(inv)) < 0.08 ? Math.round(inv) : +inv.toPrecision(2); return '1/' + r.toLocaleString('en-US') + '×'; }
  const e = Math.floor(Math.log10(inv)), c = +(inv / Math.pow(10, e)).toPrecision(2);
  return '1/' + (c === 1 ? '' : c + '·') + '10' + String(e).replace(/\d/g, (d) => SUPD[d]) + '×';
}
function rateText(spf) { return fmtTime(spfRate(spf)).replace(/\.0+ /, ' ').replace(/(\.\d*?)0+ /, '$1 ') + '/s'; }
/* Every speed the buttons and the menu offer, fastest first: 16× down to 1/512× in halvings, then whole decades of
   simulated time per second down to 1 ys a second. */
function speedLadder() { return speedLadderW(); } // (engine.js: slow motion picks its speeds from the same ladder)
function setSpeed(spf) { // (a speed chosen by hand: slow motion, on demand or automatic, lets go, 1.14)
  if (W.slowSet || W.slowHold) { W.slowSet = 0; W.slowHold = false; W.slow = null; W.hold = null; syncSlowmo(); }
  W.simPerFrame = spf; W.userSpf = spf; UI.ach = 1; UI.capped = false;
  syncSpeed(); $('spdSlider').value = sFromSpd(W.simPerFrame); syncLabText();
}
function speedIndex(L) { let best = 0, bd = Infinity; for (let i = 0; i < L.length; i++) { const d = Math.abs(Math.log(L[i] / W.simPerFrame)); if (d < bd) { bd = d; best = i; } } return best; }
function openSpeedMenu() {
  const m = $('speedMenu'); if (!m.hidden) { closeSpeedMenu(); return; }
  const L = speedLadder(), cur = speedIndex(L);
  m.innerHTML = L.map((spf, i) => `<button class="spm-i${i === cur ? ' on' : ''}${i === SPEED_MAX - SPEED_MIN + 1 ? ' sep' : ''}" data-i="${i}" role="menuitemradio" aria-checked="${i === cur}"><span class="m">${speedText(spf / UI.baseSpf)}</span><span class="r">${rateText(spf)}</span></button>`).join('');
  const b = $('speedBtn').getBoundingClientRect(); m.style.left = Math.round(b.left + b.width / 2) + 'px'; m.style.top = Math.round(b.bottom + 6) + 'px';
  m.hidden = false; m.classList.remove('shut'); void m.offsetWidth; m.classList.add('open');
  $('speedBtn').setAttribute('aria-expanded', 'true');
  const on = m.querySelector('.on'); if (on) on.scrollIntoView({ block: 'center' });
  m.onclick = (e) => { const it = e.target.closest('[data-i]'); if (!it) return; setSpeed(L[+it.dataset.i]); closeSpeedMenu(); };
}
function closeSpeedMenu() { const m = $('speedMenu'); if (m.hidden) return; m.classList.remove('open'); m.hidden = true; $('speedBtn').setAttribute('aria-expanded', 'false'); }
/* The slowest speeds, below 1/512×: a tenth at a click, in simulated time per second, from 1 fs a second down to
   1 ys (10⁻²⁴ s) a second (1.03 in the ultra-realistic mode, 1.04 in every mode). */
const ULTRA_SLOWEST = 1e-24; // s of simulated time per second
const spfRate = (spf) => spf * PHYS.TU_S * 60; // s a second at 60 fps
function ultraSlow() { return deepSlow(); } // (in every mode since 1.04)
function stepSpeed(dir) { // (the − and + buttons, [ and ]: the next speed down or up the ladder the menu lists)
  const L = speedLadder(), i = clamp(speedIndex(L) - dir, 0, L.length - 1);
  setSpeed(L[i]);
}
function syncSpeed() {
  const m = W.simPerFrame / UI.baseSpf, v = $('speedVal');
  // the speed actually reached: at the computer's limit (amber) less than asked, as each frame's physics time is used up
  v.textContent = speedText(UI.capped && !W.slowSet ? m * clamp(UI.ach || 1, 1e-4, 1) : m); // (1.14: always a speed from the menu; slow motion sets one) // (the speed setting shows in automatic slow motion too, 0.91)
  // (1.37.1, item 101a; the owner: "just remove the icon and number color changing": the number kept one colour. 1.39.4,
  // the owner: "the speed should still turn orange when the game needs to slow down": orange again, at the computer's
  // limit and in automatic slow motion alike, not when the player chose a slow speed)
  v.classList.toggle('cap', (!!UI.capped || !!UI.slow) && !W.slowSet);
  const k = Math.round(Math.log2(m));
  $('bSlower').disabled = spfRate(W.simPerFrame) <= ULTRA_SLOWEST * 1.01; $('bFaster').disabled = k >= SPEED_MAX;
  const rate = W.simPerFrame * PHYS.TU_S * 60 * Math.min(1, UI.ach || 1);
  { const rv = $('speedRate'); if (rv) rv.textContent = rateText(W.simPerFrame * Math.min(1, UI.ach || 1)); }
  v.parentElement.title = `About ${fmtTime(rate)} of motion per second (click for every speed)` + (UI.capped ? ' (as fast as this computer can go with this many particles: fewer of them, or more physics time per frame in Settings, make it faster)' : '') + (W.warp > 1.0001 ? `; radioactive decay sped up ${fmtFactor(W.warp)}` : '');
}

/* ------------------------------------------------------------------ particle accelerators */
/* What a beam can be: leptons, (anti)protons and bare nuclei (fully stripped ions), light to heavy, and the actinides
   that heavy-ion beams are fired at to make superheavy elements (oganesson was made from calcium-48 on californium-249). */
const BEAM_SPECIES = (() => {
  const supN = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  const S = { pos: { lab: 'e⁺', name: 'positrons', g: 'Leptons' }, e: { lab: 'e⁻', name: 'electrons', g: 'Leptons' } };
  const ion = (k, Z, A, name, g, lab) => { S[k] = { lab: lab || supN(A) + ELEMENTS[Z].sym, name, g, Z, A }; };
  const LN = 'Nucleons and light nuclei', HI = 'Heavy ions', AC = 'Actinides (targets for superheavy elements)';
  ion('p', 1, 1, 'protons', LN, 'p'); ion('d', 1, 2, 'deuterons (²H)', LN, 'd'); ion('t', 1, 3, 'tritons (³H)', LN, 't');
  ion('he3', 2, 3, 'helium-3', LN); ion('a', 2, 4, 'α particles (⁴He)', LN, 'α'); ion('li6', 3, 6, 'lithium-6', LN); ion('li7', 3, 7, 'lithium-7', LN);
  ion('be9', 4, 9, 'beryllium-9', LN); ion('b11', 5, 11, 'boron-11', LN);
  for (const [k, Z, A, n] of [['c12', 6, 12, 'carbon-12'], ['n14', 7, 14, 'nitrogen-14'], ['o16', 8, 16, 'oxygen-16'], ['ne20', 10, 20, 'neon-20'],
    ['mg24', 12, 24, 'magnesium-24'], ['si28', 14, 28, 'silicon-28'], ['ar40', 18, 40, 'argon-40'], ['ca40', 20, 40, 'calcium-40'],
    ['ca48', 20, 48, 'calcium-48'], ['ti50', 22, 50, 'titanium-50'], ['cr54', 24, 54, 'chromium-54'], ['fe56', 26, 56, 'iron-56'],
    ['ni58', 28, 58, 'nickel-58'], ['cu63', 29, 63, 'copper-63'], ['ni64', 28, 64, 'nickel-64'], ['zn70', 30, 70, 'zinc-70'],
    ['kr84', 36, 84, 'krypton-84'], ['zr96', 40, 96, 'zirconium-96'], ['ru96', 44, 96, 'ruthenium-96'], ['xe129', 54, 129, 'xenon-129'],
    ['au197', 79, 197, 'gold-197'], ['pb208', 82, 208, 'lead-208'], ['bi209', 83, 209, 'bismuth-209'], ['u238', 92, 238, 'uranium-238']]) ion(k, Z, A, n, HI);
  for (const [k, Z, A, n] of [['th232', 90, 232, 'thorium-232'], ['pu244', 94, 244, 'plutonium-244'], ['am243', 95, 243, 'americium-243'],
    ['cm248', 96, 248, 'curium-248'], ['bk249', 97, 249, 'berkelium-249'], ['cf249', 98, 249, 'californium-249']]) ion(k, Z, A, n, AC);
  S.pbar = { lab: 'p̄', name: 'antiprotons', g: 'Antimatter', Z: 1, A: 1, anti: true };
  S.dbar = { lab: 'd̄', name: 'antideuterons', g: 'Antimatter', Z: 1, A: 2, anti: true };
  S.abar = { lab: 'ᾱ', name: 'anti-α particles', g: 'Antimatter', Z: 2, A: 4, anti: true };
  // unstable particles (1.15): every charged one that lives long enough to steer, and its antiparticle (marked anti, so
  // a particle and its antiparticle share one ring)
  const UL = 'Unstable leptons', UH = 'Unstable hadrons';
  for (const [k, name, g, anti] of [['mu-', 'muons', UL], ['mu+', 'antimuons', UL, 1], ['tau-', 'τ leptons', UL], ['tau+', 'anti-τ leptons', UL, 1],
    ['pi+', 'positive pions', UH], ['pi-', 'negative pions', UH, 1], ['K+', 'positive kaons', UH], ['K-', 'negative kaons', UH, 1],
    ['Sig+', 'Σ⁺ hyperons', UH], ['Sigb-', 'anti-Σ⁺ hyperons', UH, 1], ['Sig-', 'Σ⁻ hyperons', UH], ['Sigb+', 'anti-Σ⁻ hyperons', UH, 1],
    ['Xi-', 'Ξ⁻ hyperons', UH], ['Xib+', 'anti-Ξ⁻ hyperons', UH, 1], ['Omg-', 'Ω⁻ hyperons', UH], ['Omgb+', 'anti-Ω⁻ hyperons', UH, 1],
    ['Dc+', 'D⁺ mesons (charm)', UH], ['Dc-', 'D⁻ mesons (anticharm)', UH, 1], ['Ds+', 'D⁺s mesons (charm, strange)', UH], ['Ds-', 'D⁻s mesons', UH, 1],
    ['B+', 'B⁺ mesons (bottom)', UH], ['B-', 'B⁻ mesons', UH, 1]]) S['x' + k] = { lab: XP[k].lab, name, g, exo: k, anti: !!anti };
  return S;
})();
const BEAM_PAIRS = { ee: ['pos', 'e'], pp: ['p', 'pbar'], dt: ['d', 't'], aa: ['au197', 'au197'] };
/* A species' mass (u), charge (e) and how to make one. */
function beamInfo(k) {
  const s = BEAM_SPECIES[k] ? BEAM_SPECIES[k] : BEAM_SPECIES.e;
  if (s.info) return s.info;
  let i;
  if (s.exo) i = { m: XP[s.exo].m / PHYS.AMU_MEV, q: XP[s.exo].q, lep: false, srad: true, anti: !!s.anti, spec: { kind: 'exo', sp: s.exo }, exo: s.exo }; // (srad: radiates in the ring, as charges do)
  else if (!s.Z) i = { m: PHYS.ME, q: k === 'pos' ? 1 : -1, lep: true, anti: k === 'pos', spec: { kind: k === 'pos' ? 'pos' : 'e' } };
  else {
    const N = s.A - s.Z;
    i = { m: s.Z * PHYS.MP + N * PHYS.MN - bindingE(s.Z, N) / PHYS.AMU_MEV, q: (s.anti ? -1 : 1) * s.Z, lep: false, anti: !!s.anti,
      spec: k === 'p' ? SPEC_P : k === 'pbar' ? SPEC_PBAR : { kind: 'atom', Z: s.Z, A: s.A, bare: true, anti: !!s.anti } };
  }
  i.key = k; i.lab = s.lab; i.name = s.name; i.Z = s.Z || 0; i.A = s.A || 0;
  return (s.info = i);
}
const isAntiPair = (A, B) => A.anti !== B.anti && A.q === -B.q && Math.abs(A.m / B.m - 1) < 1e-6; // a particle and its antiparticle
/* Injection energy for a ring of beam energy E: the injector supplies a twentieth of it (at least 200 keV, at most
   a quarter), so the ramp takes some ten turns at any energy. Electrons and positrons go in above transition
   (γ = 1/√αc ≈ 2.1, 0.57 MeV), as in real electron rings: at 1.5 MeV, or at full energy below that. */
function ringParams(E, lep) {
  return { inj: lep ? (E <= 1.5e6 ? E : Math.max(1.5e6, E / 20)) : Math.min(Math.max(2e5, E / 20), 0.25 * E) };
}
const speedOf = (m, KE) => { const g = 1 + KE / (m * AMU_EV); return PHYS.C * Math.sqrt(1 - 1 / (g * g)); }; // Å/tu
/* Electrons bent with radius ρ level off where synchrotron light carries off each turn what the cavities can give
   (ΔE = (4π/3)(ke²/ρ)γ⁴β³ against a gain of 12% of the energy at most 60° from the crest). Nuclei: no limit here. */
function ringTopE(I, E, rho) {
  if (!I.lep && !I.srad) return Infinity;
  let lo = 1e4, hi = E; // (the gain per turn is programmed as 12% of the energy, so solve 0.12E·sin60°/sin30° = U₀)
  for (let k = 0; k < 60; k++) { const m = Math.sqrt(lo * hi), g = 1 + m / (I.m * AMU_EV), b = Math.sqrt(1 - 1 / (g * g)); if (4 * Math.PI / 3 * PHYS.KE / rho * g ** 4 * b ** 3 > 0.12 * m * RF_SMAX / RF_S0) hi = m; else lo = m; }
  return lo;
}
/* Electrons and positrons are sped up only to 85% of that limit, where the RF still holds a bunch comfortably. */
const ringCap = (I, E) => (I.lep || I.srad ? Math.min(E, 0.85 * ringTopE(I, 1e12, LAT.rho)) : E);
/* ---- accelerator lattices
   A ring is laid out element by element along its design orbit, bending clockwise: bending magnets (sectors of
   uniform field, 45° each) with focusing (QF) and defocusing (QD) quadrupoles between them, the alternating-
   gradient pattern of every modern ring, and straight sections for RF cavities, separators, kickers and detectors.
   (ALPHA_C, the momentum compaction, and the separators' kick were measured by tracking particles round these
   lattices: they set where transition comes and how far apart the separated orbits run.) */
const LAT = { rho: 24, lq: 4, d: 1.5, w: 8, kq: 0.0139, Ls: 12, h: 4, kick: 4 };
function marchLattice(x, y, h, elems, tag) {
  const w = LAT.w, zones = [], marks = {}, segs = [];
  let s = 0;
  for (const e of elems) {
    if (e.t === 'B') { // a bending magnet: centre of curvature to the right of the path
      const cx = x + e.rho * Math.sin(h), cy = y - e.rho * Math.cos(h), a0 = Math.atan2(y - cy, x - cx), a1 = a0 - e.ang;
      zones.push({ kind: 'dipole', ring: true, cx, cy, r0: e.rho - w, r1: e.rho + w, R0: e.rho, n: 0, amid: (a0 + a1) / 2, ahalf: e.ang / 2, B: 0, beam: tag });
      segs.push({ arc: true, cx, cy, r: e.rho, a0, a1 });
      s += e.rho * e.ang; h -= e.ang; x = cx + e.rho * Math.cos(a1); y = cy + e.rho * Math.sin(a1);
      continue;
    }
    const L = e.L || 0, ux = Math.cos(h), uy = Math.sin(h), mx = x + ux * L / 2, my = y + uy * L / 2;
    if (e.t === 'Q') zones.push({ kind: 'quad', cx: mx, cy: my, w: L, h: 2 * w, ang: h, G: 0, K: e.K, beam: tag });
    else if (e.t === 'RF') zones.push({ kind: 'cavity', cx: mx, cy: my, w: L, h: 2 * w, ang: h, E: 0, rfS: s + L / 2, beam: tag, label: 'RF cavity' });
    else if (e.t === 'SEP') zones.push({ kind: 'sep', cx: mx, cy: my, w: L, h: 2 * w, ang: h, Es: 0, sepSign: e.sign, label: 'separator' });
    if (e.mark) marks[e.mark] = { s: s + L / 2, s0: s, L, x: mx, y: my, h };
    if (L) segs.push({ arc: false, x0: x, y0: y, x1: x + ux * L, y1: y + uy * L });
    s += L; x += ux * L; y += uy * L;
  }
  return { zones, marks, segs, circ: s };
}
const latCell = () => [{ t: 'Q', L: LAT.lq, K: LAT.kq }, { t: 'D', L: LAT.d }, { t: 'B', ang: Math.PI / 4, rho: LAT.rho }, { t: 'D', L: LAT.d }, { t: 'Q', L: LAT.lq, K: -LAT.kq }, { t: 'D', L: LAT.d }];
/* The injector: a small linac that brings a train of particles up to the injection energy along a line coming in
   from inside the ring (where there is room for it clear of the magnets), and a kicker magnet, fired as the train
   passes, that turns it onto the ring's orbit.
   mk: the kicker's place on the orbit; sigma: +1 if this beam goes round the way the lattice was laid out; co: where
   the ring's closed orbit runs there while the beams are kept apart (offset outward, Å, and angle, for a clockwise
   beam), so the train goes in on it; Lt: the train's length, 20° of the RF wave, so the RF captures it whole. */
function addInjector(C, I, tag, mk, sigma, inj, co = [0, 0], Lt = 14) {
  const ox = -Math.sin(mk.h), oy = Math.cos(mk.h); // outside the ring (left of the clockwise orbit)
  let ux = sigma * Math.cos(mk.h) + co[1] * ox, uy = sigma * Math.sin(mk.h) + co[1] * oy; const un = Math.hypot(ux, uy); ux /= un; uy /= un;
  const ex = mk.x + sigma * Math.cos(mk.h) * mk.L / 2 + sigma * co[0] * ox, ey = mk.y + sigma * Math.sin(mk.h) * mk.L / 2 + sigma * co[0] * oy; // leaving the kicker
  const sRot = (ox * -uy + oy * ux) > 0 ? -1 : 1; // coming in from inside the ring, it turns outward onto the orbit (+1: anticlockwise)
  const al = 40 * Math.PI / 180, rk = mk.L / (2 * Math.sin(al / 2));
  const rot = (vx, vy, a) => [vx * Math.cos(a) - vy * Math.sin(a), vx * Math.sin(a) + vy * Math.cos(a)];
  const nx = sRot > 0 ? -uy : uy, ny = sRot > 0 ? ux : -ux, kx = ex + rk * nx, ky = ey + rk * ny; // centre of its turn
  const [rx, ry] = rot(ex - kx, ey - ky, -sRot * al), enx = kx + rx, eny = ky + ry; // entering the kicker
  const [ix, iy] = rot(ux, uy, -sRot * al); // its direction coming in
  const hx = (enx + ex) / 2 - kx, hy = (eny + ey) / 2 - ky; // (the middle of the chord)
  const pinj = pcOf(I.m, inj) / PHYS.C;
  const kick = { kind: 'kicker', cx: kx + hx, cy: ky + hy, w: 2 * rk * Math.sin(al / 2), h: 2 * (rk * (1 - Math.cos(al / 2)) + 0.6), ang: Math.atan2(uy, ux) - sRot * al / 2, B: -sRot * Math.sign(I.q) * pinj / (Math.abs(I.q) * PHYS.LOR * rk), beam: tag, label: 'kicker' };
  const D1 = 11, Ll = 28, E0 = Math.max(5e3, inj / 2); // (the linac ends well clear of the ring's orbit)
  W.zones.push(kick, { kind: 'cavity', cx: enx - ix * (D1 + Ll / 2), cy: eny - iy * (D1 + Ll / 2), w: Ll, h: 6, ang: Math.atan2(iy, ix), E: (inj - E0) / (I.q * Ll), dir: 1, beam: tag, label: 'injector' });
  const sx = enx - ix * (D1 + Ll + 3), sy = eny - iy * (D1 + Ll + 3);
  W.sources.push({ x: sx, y: sy, ux: ix, uy: iy, spec: I.spec, KE: E0, rate: speedOf(I.m, inj) * Math.max(1, C.bunch - 1) / Lt, acc: 0.99, count: C.bunch, jitter: 0.1, beam: tag, kick, trainL: Lt, vInj: speedOf(I.m, inj) });
  C.injLines.push([sx, sy, enx, eny, ex, ey]);
  return kick;
}
/* The ring descriptor the engine ramps: its magnets follow a synchronous particle that the RF speeds up. */
function ringDesc(C, I, tag, lat, kick, sExit, inj, E, alphaC, extra) {
  return Object.assign({ beam: tag, dip: lat.zones.filter(z => z.kind === 'dipole'), quads: lat.zones.filter(z => z.kind === 'quad'),
    cavs: lat.zones.filter(z => z.kind === 'cavity'), seps: lat.zones.filter(z => z.kind === 'sep'), kick, sExit, circ: lat.circ,
    sign: Math.sign(I.q), qs: I.q, aq: Math.abs(I.q), m: I.m, lep: I.lep, srad: !!I.srad, rho: LAT.rho, h: LAT.h, alphaC, inj, Emax: E,
    gainCap: (E - inj) / 10, sepB: 0, sepTheta: 0, sepL: 0, nCav: 0, running: false, ramping: false, Es: inj, ss: 0, qV: 0, sep: 1, cnt: 0, N: C.bunch }, extra);
}
function centreLayout(segs) { // the box around the beam pipes and injection lines, and the shift that centres it
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  for (const g of segs) { if (g.arc) for (let k = 0; k <= 8; k++) { const a = g.a0 + (g.a1 - g.a0) * k / 8; add(g.cx + g.r * Math.cos(a), g.cy + g.r * Math.sin(a)); } else { add(g.x0, g.y0); add(g.x1, g.y1); } }
  return [x0, x1, y0, y1];
}
function shiftCollider(C, dx, dy) {
  for (const z of W.zones) { z.cx += dx; z.cy += dy; }
  for (const s of W.sources) { s.x += dx; s.y += dy; }
  for (const g of C.pipes) { if (g.arc) { g.cx += dx; g.cy += dy; } else { g.x0 += dx; g.y0 += dy; g.x1 += dx; g.y1 += dy; } }
  for (const l of C.injLines) for (let k = 0; k < l.length; k += 2) { l[k] += dx; l[k + 1] += dy; }
  for (const d of C.dets) { if (d.box) { d.box[0] += dx; d.box[1] += dx; d.box[2] += dy; d.box[3] += dy; } else { d.x += dx; d.y += dy; } }
  for (const q of [C.ext, C.target]) if (q) { q.x += dx; q.y += dy; } // (a fixed-target machine's extraction point and target, 1.36)
}
function fitCollider(C) {
  const segs = C.pipes.slice();
  for (const l of C.injLines) segs.push({ arc: false, x0: l[0], y0: l[1], x1: l[2], y1: l[3] });
  const [x0, x1, y0, y1] = centreLayout(segs);
  shiftCollider(C, -(x0 + x1) / 2, -(y0 + y1) / 2);
  setBox(Math.ceil(x1 - x0 + 2 * LAT.w + 14), Math.ceil(y1 - y0 + 2 * LAT.w + 14));
}
/* A particle and its antiparticle share one ring, going round opposite ways in the same magnets (the positive one
   clockwise). Eight cells of QF, bending magnet, QD; eight straights: detectors at the top and bottom, where the
   bunches cross, RF cavities left and right and (beside the separators) at the upper corners, and the two injectors at the lower corners. Electrostatic separators
   at all four corners push the beams apart, outward at the upper corners and inward at the lower ones, so the
   beams pass each other apart at both detectors while each orbit keeps its length (which one RF system serving
   both beams needs: an even harmonic, so both meet it at the same phase). */
const ALPHA_C1 = 0.222, SEP_THETA1 = 0.06, SEP_L1 = 0.0008, CO1 = { P: [0.159, -0.0438], N: [-0.250, 0.0523] };
function ringLayout(C, A, B, E) {
  E = ringCap(A, E);
  const P = ringParams(E, A.lep), Ls = LAT.Ls, h2 = Ls / 2;
  const pos = A.q > 0 ? A : B, neg = A.q > 0 ? B : A, tp = A.q > 0 ? 'a' : 'b', tn = A.q > 0 ? 'b' : 'a';
  const st = {
    ip: (m) => [{ t: 'D', L: h2 }, { t: 'D', L: 0, mark: m }, { t: 'D', L: h2 }], rf: () => [{ t: 'D', L: 1 }, { t: 'RF', L: Ls - 2 }, { t: 'D', L: 1 }],
    sep: (sg) => [{ t: 'D', L: 1 }, { t: 'SEP', L: Ls - 2, sign: sg }, { t: 'D', L: 1 }],
    sepRf: (sg) => [{ t: 'D', L: 1 }, { t: 'SEP', L: 5, sign: sg }, { t: 'D', L: 1 }, { t: 'RF', L: Ls - 8 }, { t: 'D', L: 1 }], // (the upper corners: a separator and a cavity)
  };
  const cell = latCell, K = LAT.kick, ks = [{ t: 'D', L: 1 }, { t: 'SEP', L: Ls - K - 2, sign: -1 }, { t: 'D', L: 1 }]; // (the kicker straights' separators share them with the kickers)
  const elems = [{ t: 'D', L: 0, mark: 'ip2' }, { t: 'D', L: h2 }, ...cell(), { t: 'D', L: K, mark: 'kickN' }, ...ks, ...cell(), ...st.rf(), ...cell(), ...st.sepRf(1),
    ...cell(), ...st.ip('ip1'), ...cell(), ...st.sepRf(1).slice().reverse(), ...cell(), ...st.rf(), ...cell(), ...ks, { t: 'D', L: K, mark: 'kickP' }, ...cell(), { t: 'D', L: h2 }];
  const lat = marchLattice(0, 0, Math.PI, elems, undefined);
  W.zones.push(...lat.zones);
  C.layout = 'single'; C.pipes = lat.segs; C.injLines = []; C.dets = [];
  for (const m of ['ip1', 'ip2']) C.dets.push({ x: lat.marks[m].x, y: lat.marks[m].y, r: 6 });
  const Lt = lat.circ / LAT.h / 18, kp = addInjector(C, pos, tp, lat.marks.kickP, 1, P.inj, CO1.P, Lt), kn = addInjector(C, neg, tn, lat.marks.kickN, -1, P.inj, CO1.N, Lt);
  C.rings.push(ringDesc(C, pos, null, lat, kp, lat.marks.kickP.s0 + K, P.inj, E, ALPHA_C1, { nCav: 4, sepTheta: SEP_THETA1, sepL: SEP_L1, kickOther: kn, sepDist: 3.5 }));
  C.EA = C.EB = C.E;
  C.R = LAT.rho; C.circ = lat.circ;
  fitCollider(C);
}
/* Any other pair needs a ring for each beam (like the LHC): two rings of the same eight cells side by side, sharing
   one straight, where the detector sits; each has its own magnets (two-in-one magnets: only its beam goes through
   them), its RF cavities and its injector at a corner. Both beams go round clockwise, so they meet
   head-on in the shared straight; they fly at the same speed (the same γ: each one's energy in proportion to its
   mass, E being the lighter one's), so the bunches take the same time per turn and meet in the detector every
   turn. While they are sped up the bending magnets are set a little strong, which pulls both orbits in, away from
   the shared straight (and shortens them, which the RF follows). Each ring has four RF cavities, in opposite pairs. */
const SEP_B2 = 0.15, SEP_L2 = -0.0303, CO2 = [-2.358, -0.0515];
function twoRingLayout(C, A, B, E, E2) {
  let EA, EB, Ea, Eb, injA, injB; // set energies, and what each ring reaches (an electron's limit) and injects at
  if (E2 === null) { // the same speed for both: the lighter one's energy sets γ, and an electron's limit holds both back
    const k = Math.max(A.m, B.m) / Math.min(A.m, B.m); EA = A.m <= B.m ? E : E * k; EB = B.m < A.m ? E : E * k;
    const L = A.m <= B.m ? A : B, Ec = ringCap(L, E), f = Ec / E, P = ringParams(Ec, L.lep);
    Ea = EA * f; Eb = EB * f; injA = P.inj * EA / E; injB = P.inj * EB / E;
  } else { // each beam its own energy: different speeds unless both are near light speed
    EA = E; EB = E2; Ea = ringCap(A, EA); Eb = ringCap(B, EB); injA = ringParams(Ea, A.lep).inj; injB = ringParams(Eb, B.lep).inj;
  }
  const Ls = LAT.Ls, h2 = Ls / 2, S = () => [{ t: 'D', L: Ls }], cell = latCell;
  // (four RF cavities, in the straights after the second, third, sixth and seventh cell — opposite pairs: a quarter of the
  // kick each, which keeps the energy swings small; see RF_HOLD_BK in engine.js)
  const RF = () => [{ t: 'D', L: 1 }, { t: 'RF', L: Ls - 2 }, { t: 'D', L: 1 }];
  const elems = [{ t: 'D', L: 0, mark: 'ip' }, { t: 'D', L: h2 }, ...cell(), ...S(), ...cell(), ...RF(), ...cell(), ...RF(), ...cell(),
    ...S(), ...cell(), { t: 'D', L: Ls - LAT.kick }, { t: 'D', L: LAT.kick, mark: 'kick' }, ...cell(), ...RF(), ...cell(), ...RF(), ...cell(), { t: 'D', L: h2 }];
  C.layout = 'double'; C.pipes = []; C.injLines = []; C.dets = [{ box: [-LAT.w, LAT.w, -h2, h2] }]; C.EA = EA; C.EB = EB;
  for (const [I, tag, h0, Eb1, inj] of [[A, 'a', -Math.PI / 2, Ea, injA], [B, 'b', Math.PI / 2, Eb, injB]]) {
    const lat = marchLattice(0, 0, h0, elems, tag);
    W.zones.push(...lat.zones); C.pipes.push(...lat.segs);
    const kk = addInjector(C, I, tag, lat.marks.kick, 1, inj, CO2, lat.circ / LAT.h / 18);
    C.rings.push(ringDesc(C, I, tag, lat, kk, lat.marks.kick.s0 + LAT.kick, inj, Eb1, ALPHA_C1, { nCav: 4, sepB: SEP_B2, sepL: SEP_L2, sepDist: 3.96 }));
  }
  C.R = LAT.rho; C.circ = C.rings[0].circ;
  fitCollider(C);
}
/* A fixed-target synchrotron (1.36; the owner, 2026-11-18: "in some real colliders they bombard a sheet instead of both
   targets moving", with a drawing: a ring, its injector, and a line out of it to a block of atoms at rest). One ring of
   the same eight cells as twoRingLayout's, its injector at a corner; at full energy the beam is extracted at the
   straight where the lattice starts (C.ext): a particle passing it leaves the beam, and with it the ring's magnets, which
   act only on their own beam (two-in-one magnets, as a real extraction septum keeps the extracted beam out of the ring's
   field), so it flies on along the straight, out of the ring, down the extraction line into the target, a block of
   tungsten atoms at rest (C.target). What it does there is the game's fixed-target physics (nuclear reactions,
   spallation, ionization along the way: moveRad). When every particle has gone out, the next bunch is injected. */
function fixedLayout(C, A, E) {
  const Ea = ringCap(A, E), P = ringParams(Ea, A.lep), inj = P.inj;
  const Ls = LAT.Ls, h2 = Ls / 2, S = () => [{ t: 'D', L: Ls }], cell = latCell, RF = () => [{ t: 'D', L: 1 }, { t: 'RF', L: Ls - 2 }, { t: 'D', L: 1 }];
  const elems = [{ t: 'D', L: 0, mark: 'ext' }, { t: 'D', L: h2 }, ...cell(), ...S(), ...cell(), ...RF(), ...cell(), ...RF(), ...cell(),
    ...S(), ...cell(), { t: 'D', L: Ls - LAT.kick }, { t: 'D', L: LAT.kick, mark: 'kick' }, ...cell(), ...RF(), ...cell(), ...RF(), ...cell(), { t: 'D', L: h2 }];
  const h0 = -Math.PI / 2, lat = marchLattice(0, 0, h0, elems, 'a');
  W.zones.push(...lat.zones);
  C.layout = 'fixed'; C.pipes = lat.segs.slice(); C.injLines = []; C.dets = []; C.EA = C.EB = Ea;
  const kk = addInjector(C, A, 'a', lat.marks.kick, 1, inj, [0, 0], lat.circ / LAT.h / 18);
  C.rings.push(ringDesc(C, A, 'a', lat, kk, lat.marks.kick.s0 + LAT.kick, inj, Ea, ALPHA_C1, { nCav: 4, sepDist: 0 }));
  // the extraction line: straight on from the extraction point until clear of the ring's magnets, then the target
  const ux = Math.cos(h0), uy = Math.sin(h0), clear = (x, y) => lat.segs.every(g => (g.arc ? Math.abs(Math.hypot(x - g.cx, y - g.cy) - g.r) : segDist(x, y, g)) > LAT.w + 4);
  let t = Ls; while (t < 400 && !clear(ux * t, uy * t)) t += 2;
  const el = C.tgtEl || 'W', anti = !!C.tgtAnti, nAt = C.tgtN || 3, a0 = targetSpacing(el), half = 11, depth = (nAt - 1) * a0, dMax = (nAt - 1) * 4.5, t0 = t + 24;
  C.ext = { x: 0, y: 0, ux, uy, L: Ls };
  C.target = { x: ux * (t0 + dMax / 2), y: uy * (t0 + dMax / 2), ux, uy, depth, half, el, anti, a0, n: nAt, A: tgtA(el, C.tgtA) }; // (its middle where the thickest block's would be: the same box whatever the element)
  const room = 50, side = half + 30; // (room past the target to watch what it sends out: the owner, 2026-11-18, "add a bit more space after the collision zone so you can see the products")
  C.pipes.push({ arc: false, x0: 0, y0: 0, x1: ux * t0, y1: uy * t0, ext: true }, { arc: false, x0: ux * (t0 + depth + room) - uy * side, y0: uy * (t0 + depth + room) + ux * side, x1: ux * (t0 + depth + room) + uy * side, y1: uy * (t0 + depth + room) - ux * side, ext: true, hide: true }); // (the second, not drawn: room in the box for the target and past it)
  C.R = LAT.rho; C.circ = lat.circ;
  fitCollider(C);
  targetBox(C);
  placeTarget(C);
}
/* The target block's spacing: about the element's covalent diameter (tungsten 2.75 Å, its nearest-neighbour distance in
   the metal; carbon 1.5 Å, as in graphite's layers), within 1.5–4.5 Å. */
/* (1.36.2, the owner: "make it able to choose isotope on syncrotron") The target's isotope: the one picked if it is
   one of that element's (beamIsotopes: every one that holds together), else the element's most common. */
const TGT_NMAX = 12; // (the thickest target block, layers of atoms)
function tgtA(el, A) { const Z = SYM2Z[el]; return A && beamIsotopes(Z).includes(A) ? A : COMMON_A[Z]; }
function targetSpacing(el) { const E = ELEMENTS[SYM2Z[el]]; return clamp(2 * (E ? E.rc : 1.4) * 0.85, 1.5, 4.5); }
function targetBox(C) {
  const T = C.target, nx = -T.uy, ny = T.ux;
  C.dets = [{ box: [T.x - Math.abs(T.ux) * T.depth / 2 - Math.abs(nx) * T.half - 1, T.x + Math.abs(T.ux) * T.depth / 2 + Math.abs(nx) * T.half + 1, T.y - Math.abs(T.uy) * T.depth / 2 - Math.abs(ny) * T.half - 1, T.y + Math.abs(T.uy) * T.depth / 2 + Math.abs(ny) * T.half + 1], lab: T.anti ? 'antimatter target' : 'target' }];
}
/* (1.36, the owner: "do that for every element and anti element") Lab → Collider → Target: the block's element, matter
   or antimatter; the old block goes (its energy leaving the books as carried away) and a fresh one of the new kind is set
   at rest in its place. */
function setTarget(C, el, anti, A) {
  if (!C || !C.fixed || !C.target || !SYM2Z[el]) return;
  if (el !== C.target.el && A === undefined) A = null; // (a new element: its most common isotope)
  C.tgtEl = el; C.tgtAnti = !!anti; C.tgtA = tgtA(el, A === undefined ? C.target.A : A);
  const T = C.target; T.el = el; T.anti = !!anti; T.A = C.tgtA; T.a0 = targetSpacing(el); T.depth = (T.n - 1) * T.a0;
  targetBox(C); clearTarget(C); placeTarget(C); W.spawned++;
  log('tool', `Target: a block of ${anti ? 'anti' : ''}${ELEMENTS[SYM2Z[el]].name.toLowerCase()}-${T.A} at rest`);
}
function targetIn(C, p) { const T = C.target; return Math.abs((p.x - T.x) * T.ux + (p.y - T.y) * T.uy) < T.depth / 2 + 1.5 && Math.abs(-(p.x - T.x) * T.uy + (p.y - T.y) * T.ux) < T.half + 1.5 && (!W.d3 || Math.abs(p.z) < 7); }
function clearTarget(C) { for (const p of W.parts) if (!p.dead && !p.beam && (p.tgt || (p.k === NUC && !p.rad && targetIn(C, p)))) { W.ledger.escaped += keOf(p) + internalE(p); chargeTo(p.q); kill(p); } }
/* The target: a block of atoms at rest, nAt layers deep across the line (in 3-D five layers in depth too). A few
   GeV protons knock its nuclei apart and leave what is left of so small a block hot and scattered (a real one is
   centimetres thick and cooled); so each new bunch finds a fresh block (refillTarget), as a real rotating target
   wheel turns a cool part into the beam: what is left of the old one leaves the books as energy carried away. */
function placeTarget(C) {
  const T = C.target, nx = -T.uy, ny = T.ux, rows = Math.round(2 * T.half / T.a0), lay = W.d3 ? 5 : 1; T.n0 = 0;
  for (let i = 0; i < T.n; i++) for (let j = 0; j <= rows; j++) for (let k = 0; k < lay; k++) {
    const along = -T.depth / 2 + i * T.a0, across = -T.half + j * T.a0 + (i % 2) * T.a0 / 2, z = W.d3 ? (k - (lay - 1) / 2) * T.a0 + (i % 2) * T.a0 / 2 : 0;
    if (Math.abs(across) > T.half) continue;
    const p = addAtom(T.el, T.x + T.ux * along + nx * across, T.y + T.uy * along + ny * across, W.d3 ? { z, anti: T.anti, A: T.A } : { anti: T.anti, A: T.A }); p.vx = p.vy = 0; if (W.d3) p.vz = 0; p.tgt = true; T.n0++; // (at rest)
  }
}
function refillTarget(C) {
  const T = C.target; if (!T) return;
  let ok = 0; for (const p of W.parts) if (!p.dead && p.tgt && p.Z === SYM2Z[T.el] && p.Z + p.N === T.A && !!p.anti === !!T.anti && targetIn(C, p) && keOf(p) < 1) ok++;
  if (ok >= 0.8 * T.n0) return; // (still whole and cool)
  clearTarget(C); // (the old block and what is left of it there)
  placeTarget(C); W.spawned++;
  log('tool', 'A fresh piece of target turned into the beam (as a rotating target wheel does)');
}
function segDist(x, y, g) { const dx = g.x1 - g.x0, dy = g.y1 - g.y0, L2 = dx * dx + dy * dy, t = L2 > 0 ? clamp(((x - g.x0) * dx + (y - g.y0) * dy) / L2, 0, 1) : 0; return Math.hypot(x - g.x0 - t * dx, y - g.y0 - t * dy); }
/* Builds (or rebuilds) a collider: a ring (one shared ring for a particle and its antiparticle, otherwise a ring
   for each beam) or two linear accelerators; beam species a and b (keys of BEAM_SPECIES, or a pair key such as
   'ee' in place of both), each particle with kinetic energy E (eV) at collision, or beam 1 with E and beam 2 with E2
   (a particle and its antiparticle at different energies then need a ring each). */
function setupCollider(kind, a, b, E, E2) {
  if (typeof b === 'number' || b === undefined) { E2 = undefined; E = b; [a, b] = BEAM_PAIRS[a] || BEAM_PAIRS.ee; }
  if (!BEAM_SPECIES[a]) a = 'pos'; if (!BEAM_SPECIES[b]) b = 'e';
  E = clamp(E || 2e6, 2e4, 1e15);
  E2 = E2 === undefined || E2 === null ? null : clamp(E2, 2e4, 1e15); // beam 2's own energy (null: matched to beam 1)
  const A = beamInfo(a), B = beamInfo(b);
  for (const p of W.parts) if (!p.dead) kill(p);
  for (const o of W.exo) o.dead = true; W.exo.length = 0; // (and any unstable particles, beams among them)
  W.zones.length = 0; W.sources.length = 0;
  const old = W.collider;
  const C = W.collider = { kind, a, b, E, E2, tgtEl: old && old.tgtEl, tgtAnti: old && old.tgtAnti, tgtA: old && old.tgtA, tgtN: old && old.tgtN, spread: old ? old.spread || 0 : 0, auto: old ? old.auto : true, bunch: old ? old.bunch : 10, sepMode: old && old.sepMode || 'auto', hits: 0, last: '', rings: [], colliding: false, colTurns: 0, pipes: [], injLines: [], dets: [] };
  if (kind === 'fixed') { C.kind = 'ring'; C.fixed = true; C.b = C.a; C.E2 = null; fixedLayout(C, A, E); } // (a fixed-target synchrotron: the ring's own logic, one beam, extracted onto a target, 1.36)
  else if (kind !== 'ring') linacLayout(C, A, B, E, E2 === null ? E : E2);
  else if (isAntiPair(A, B) && (E2 === null || Math.abs(E2 / E - 1) < 1e-9)) ringLayout(C, A, B, E);
  else twoRingLayout(C, A, B, E, E2);
  C.bbN = beamBeamN(A, C.EA || E, B, C.EB || E);
  const pvTop = (tag, I, E0) => { const g = C.rings.find(r => r.beam === tag) || C.rings[0], Et = g ? g.Emax : E0; return pcOf(I.m, Et) / PHYS.C * speedOf(I.m, Et); };
  C.pvF = { a: pvTop('a', A, C.EA || E), b: pvTop('b', B, C.EB || E) }; // (the beam–beam pull is held at its full-energy strength)
  W.slowHold = true; W.hold = null; W.holdFrac = 0.08; // follow the beams in slow motion
}
function setBox(w, h) { W.box.w = W.box.tw = w; W.box.h = W.box.th = h; }
/* Two linear accelerators facing each other: each pushes its beam through the set voltage, and a quadrupole just
   before the collision point focuses it. */
function linacLayout(C, A, B, EA, EB) {
  const L = 80, f = 13, wq = 8, injA = Math.min(2e5, 0.25 * EA), injB = Math.min(2e5, 0.25 * EB);
  C.layout = 'linear'; C.EA = EA; C.EB = EB; setBox(230, 120); // (120 Å across, 1.36: room either side of the collision point to see what it makes fly out; it was 60)
  // cavities push a to the right and b to the left; each focusing magnet faces its incoming beam
  // (1.37, item 100e) each linac's RF works on its own bunches only: they arrive in step with its phase and gain energy;
  // anything else in it (what the collisions send back down the line) meets the field at every phase and gains
  // nothing on average. Before, a product flying back into a 1 TeV linac met its whole 12.5 GV/Å as a steady push: a
  // negative one going the beam's way was stopped and thrown back out (the bounce the owner saw).
  W.zones.push({ kind: 'cavity', cx: -62, cy: 0, w: L, h: 10, ang: 0, E: Math.max(0, EA - injA) / L / A.q, dir: 1, beam: 'a', label: 'linac' }); // (beam: 1.37, see below)
  W.zones.push({ kind: 'cavity', cx: 62, cy: 0, w: L, h: 10, ang: 0, E: -Math.max(0, EB - injB) / L / B.q, dir: -1, beam: 'b', label: 'linac' });
  // a lens of focal length f; for electrons a weaker one, as the field that bends them radiates (synchrotron light,
  // (2/3)k·γ⁴·y²/(w·f²) for a particle y off the axis): kept under 0.2% of the energy 0.6 Å off the axis
  const fOf = (I, E) => { if (!I.lep && !I.srad) return f; // (srad: unstable beams radiate too, 1.37.2: a 20 TeV Σ⁺ lost 17 TeV in the full-strength lens)
    const g = 1 + E / (I.m * AMU_EV); return Math.max(f, Math.sqrt(2 / 3 * PHYS.KE * g ** 4 * 0.36 / (wq * 0.002 * E))); };
  const G = (I, E) => pcOf(I.m, E) / PHYS.C / (Math.abs(I.q) * wq * fOf(I, E) * PHYS.LOR) * Math.sign(I.q);
  W.zones.push({ kind: 'quad', cx: -13, cy: 0, w: wq, h: 12, ang: 0, G: G(A, EA) });
  W.zones.push({ kind: 'quad', cx: 13, cy: 0, w: wq, h: 12, ang: 0, G: -G(B, EB) });
  // (a bunch goes in short, so that stretched out by the linac, where its leaders speed away from the rest, it is still only
  // about 1.5 Å long per particle at full energy, and the two bunches meet in the detector)
  // the faster beam goes in later, so the two bunches meet in the detector: time from the source to the collision point,
  // 10 Å at the injection energy, through the linac as it gains energy evenly, then 22 Å at full energy
  const tOf = (I, inj, E) => { let t = 10 / speedOf(I.m, inj) + 22 / speedOf(I.m, E); for (let k = 0; k < 200; k++) t += 0.4 / speedOf(I.m, inj + (E - inj) * (k + 0.5) / 200); return t; };
  const tA = tOf(A, injA, EA), tB = tOf(B, injB, EB);
  W.sources.push({ x: -112, y: 0, ux: 1, uy: 0, spec: A.spec, KE: injA, rate: speedOf(A.m, EA) / 1.5, acc: 0.99, count: C.bunch, jitter: 1.2, beam: 'a', delay: Math.max(0, tB - tA) });
  W.sources.push({ x: 112, y: 0, ux: -1, uy: 0, spec: B.spec, KE: injB, rate: speedOf(B.m, EB) / 1.5, acc: 0.99, count: C.bunch, jitter: 1.2, beam: 'b', delay: Math.max(0, tA - tB) });
  for (const s of W.sources.slice(-2)) s.acc = 0.99 - s.rate * s.delay;
  C.dets = [{ x: 0, y: 0, r: 8 }];
}
/* A new beam energy (or pair, or bunch size): the collider is rebuilt and starts a new cycle. */
function setColliderEnergy(E, E2) {
  const C = W.collider; if (!C) return;
  setupCollider(C.fixed ? 'fixed' : C.kind, C.a, C.b, E, E2 === undefined ? C.E2 : E2);
  fitView();
}
const cEFromS = (s) => Math.pow(10, 4.3 + 10.7 * s / 1000), sFromCE = (E) => Math.round(1000 * (Math.log10(E) - 4.3) / 10.7); // 20 keV … 1 PeV (a beam particle's whole kinetic energy: a lead ion at the LHC carries 574 TeV)
/* Any element and any isotope of it can be a beam (bare nuclei): each beam's first menu picks a lepton, an antiparticle,
   one of the popular nuclei or any element, and the second one of that element's isotopes, every one that holds
   together (the isotope builder's range; half-lives as measured, or estimated where they never have been). An
   isotope with no entry in BEAM_SPECIES gets one when picked. */
function beamKey(Z, A) {
  for (const k in BEAM_SPECIES) { const s = BEAM_SPECIES[k]; if (s.Z === Z && s.A === A && !s.anti) return k; }
  const k = `z${Z}a${A}`;
  BEAM_SPECIES[k] = { lab: sup(A) + ELEMENTS[Z].sym, name: `${ELEMENTS[Z].name.toLowerCase()}-${A}`, g: 'Any', Z, A };
  return k;
}
function beamIsotopes(Z) { // mass numbers of the isotopes that hold together
  const out = [];
  for (let N = 0; N <= nbMaxN(Z); N++) if (!nuclideInfo(Z, N).unbound) out.push(Z + N);
  return out;
}
function defaultBeamA(Z) { // a popular beam of that element, else its usual isotope, else its longest-lived one
  for (const k in BEAM_SPECIES) { const s = BEAM_SPECIES[k]; if (s.Z === Z && !s.anti && s.g !== 'Any') return s.A; }
  const As = beamIsotopes(Z);
  if (As.includes(COMMON_A[Z])) return COMMON_A[Z];
  let best = As[0], bt = -1;
  for (const A of As) { const n = nuclideInfo(Z, A - Z), t = n.stable ? Infinity : n.t12; if (t > bt) { bt = t; best = A; } }
  return best;
}
let BEAM_SUGG = [];
function buildBeamSelects() {
  const opt = (v, t) => `<option value="${v}">${t}</option>`, grp = (g, o) => `<optgroup label="${g}">${o}</optgroup>`;
  const sp = Object.entries(BEAM_SPECIES).filter(([, s]) => s.g !== 'Any');
  const html = grp('Leptons', sp.filter(([, s]) => !s.Z && !s.exo).map(([k, s]) => opt(k, `${s.lab} ${s.name}`)).join('')) +
    grp('Antimatter', sp.filter(([, s]) => s.anti && !s.exo).map(([k, s]) => opt(k, `${s.lab} ${s.name}`)).join('')) +
    ['Unstable leptons', 'Unstable hadrons'].map(g => grp(g, sp.filter(([, s]) => s.g === g).map(([k, s]) => opt(k, `${s.lab} ${s.name}`)).join(''))).join('') +
    grp('Popular nuclei', sp.filter(([, s]) => s.Z && !s.anti).map(([k, s]) => opt(k, `${s.lab} ${s.name}`)).join('')) +
    grp('Any element (then pick the isotope)', ELEMENTS.slice(1, Z_TABLE + 1).map(E => opt('Z' + E.Z, `${E.sym} ${E.name} (${E.Z})`)).join(''));
  $('cBeamA').innerHTML = html; $('cBeamB').innerHTML = html;
  // the search boxes suggest the same entries, by what the menus show
  BEAM_FIND.clear();
  const sugg = sp.map(([k, s]) => [`${s.lab} ${s.name}`, k]).concat(ELEMENTS.slice(1, Z_TABLE + 1).map(E => [`${E.sym} ${E.name} (${E.Z})`, 'Z' + E.Z]));
  for (const [t, v] of sugg) BEAM_FIND.set(t.toLowerCase(), v);
  BEAM_SUGG = sugg; // (the search boxes' suggestion list: ddSuggest)
}
/* (1.37, item 100f; the owner: "make particle selection much more robust, with its own window when you click 'select
   particles' in collider menu. There should be every particle in the game, with different categories.") Lab → Collider →
   Select particles: every particle the game has, by kind, and every element with its isotopes, for beam 1 or beam 2.
   What an accelerator can take is a button; what none can (neutral ones, which no magnet or accelerating field acts on,
   and those that live too short a time to be sped up) is shown greyed, saying why. */
const BP = { which: 'a', q: '', el: 0 };
function bpWhy(sp) {
  const d = XP[sp];
  if (d.hypo) return 'hypothetical: not found, so not made into a beam'; // (1.39)
  if (!d.q) return 'neutral: no magnet or accelerating field acts on it';
  if (d.res || d.tau < 1e-13) return `lives ${fmtTime(d.tau)}: gone long before it could be sped up`;
  return 'not made into a beam here';
}
function bpCats() {
  const ex = (sp) => { const k = 'x' + sp; return { lab: XP[sp].lab, name: specName({ kind: 'exo', sp }), key: BEAM_SPECIES[k] ? k : null, why: BEAM_SPECIES[k] ? '' : bpWhy(sp) }; };
  const bs = (k) => ({ lab: BEAM_SPECIES[k].lab, name: BEAM_SPECIES[k].name, key: k, why: '' });
  const no = (lab, name, why) => ({ lab, name, key: null, why });
  const qc = (sp) => (typeof Q_CONTENT !== 'undefined' && Q_CONTENT[sp]) || '';
  const xs = Object.keys(XP), used = new Set(['mu-', 'mu+', 'tau-', 'tau+', 'W+', 'W-', 'Z0', 'H0', ...xs.filter(sp => XP[sp].hypo)]);
  const by = (f) => xs.filter(sp => !used.has(sp) && f(sp)).map(sp => { used.add(sp); return ex(sp); });
  const neutral = 'neutral: no magnet or accelerating field acts on it';
  return [
    ['Leptons', '', [bs('e'), bs('pos'), ...['mu-', 'mu+', 'tau-', 'tau+'].map(ex)]],
    ['Neutrinos', '', ['e', 'mu', 'tau'].flatMap(fl => [false, true].map(anti => no(nuLab(anti, fl), specName({ kind: 'nu', fl, anti }), 'neutral and almost never interacting: nothing can steer it')))],
    ['Bosons', '', [no('γ', 'photon', 'neutral (photon colliders make theirs from electron beams)'), ...['W+', 'W-', 'Z0', 'H0'].map(ex)]],
    ['Mesons', '', by(sp => qc(sp).length === 2)],
    ['Baryons', '', [bs('p'), bs('pbar'), no('n', 'neutron', neutral), no('n̄', 'antineutron', neutral), ...by(sp => qc(sp).length === 3)]],
    ['Multiquarks', '', by(sp => qc(sp).length > 3)],
    ['Light nuclei and antinuclei', '', Object.keys(BEAM_SPECIES).filter(k => BEAM_SPECIES[k].g === 'Nucleons and light nuclei' && k !== 'p' || k === 'dbar' || k === 'abar').map(bs)],
    ['Heavy ions', '', Object.keys(BEAM_SPECIES).filter(k => BEAM_SPECIES[k].g === 'Heavy ions').map(bs)],
    ['Actinides', 'targets for superheavy elements', Object.keys(BEAM_SPECIES).filter(k => BEAM_SPECIES[k].g === 'Actinides (targets for superheavy elements)').map(bs)],
    ['Exotic atoms and nuclei', '', by(() => true)],
    ['Hypothetical', 'not found yet', xs.filter(sp => XP[sp].hypo).map(ex)],
  ];
}
function openBeamPicker(which) {
  const C = W.collider; if (!C) return;
  BP.which = C.fixed ? 'a' : which || BP.which; BP.el = 0;
  showModal('bpModal'); renderBeamPicker();
  if (window.matchMedia('(pointer: fine)').matches) { const f = $('bpFind'); f.focus(); f.select(); }
}
function renderBeamPicker() {
  const C = W.collider; if (!C || $('bpModal').hidden) return;
  $('bpWhich').hidden = !!C.fixed;
  for (const b of $('bpWhich').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.w === BP.which ? 'true' : 'false');
  const cur = BP.which === 'a' ? C.a : C.b, cs = BEAM_SPECIES[cur];
  setTxt('bpNow', C.fixed ? `Beam: ${cs ? cs.lab : cur}` : `Beam 1: ${BEAM_SPECIES[C.a] ? BEAM_SPECIES[C.a].lab : C.a} · Beam 2: ${BEAM_SPECIES[C.b] ? BEAM_SPECIES[C.b].lab : C.b}`);
  const q = BP.q.trim().toLowerCase(), words = q ? q.split(/\s+/) : [], hit = (e) => !words.length || words.every(w => `${e.lab} ${e.name}`.toLowerCase().includes(w));
  const btn = (e) => `<button type="button" class="bpp" ${e.key ? `data-k="${esc(e.key)}"` : 'disabled'} aria-pressed="${e.key && e.key === cur ? 'true' : 'false'}" title="${esc(e.why ? `${e.name}: ${e.why}` : e.name)}"><b>${esc(e.lab)}</b><span>${esc(e.name)}</span></button>`;
  let h = '';
  const f = q ? beamFind(BP.q) : null; // (typed an isotope or an element: offer it first)
  if (f && /^Z\d+$/.test(f.v || '')) { const Z = +f.v.slice(1), A = f.A || defaultBeamA(Z); h += `<div class="bpcat"><h3>Best match</h3><div class="bplist"><button type="button" class="bpp" data-z="${Z}" data-a="${A}"><b>${sup(A)}${ELEMENTS[Z].sym}</b><span>${esc(ELEMENTS[Z].name.toLowerCase())}-${A}</span></button></div></div>`; }
  for (const [name, note, list] of bpCats()) {
    const L = list.filter(hit); if (!L.length) continue;
    const n = L.filter(e => e.key).length;
    h += `<div class="bpcat"><h3>${esc(name)}<span class="note">${note ? esc(note) + ' · ' : ''}${n} of ${L.length} can be a beam</span></h3><div class="bplist">${L.map(btn).join('')}</div></div>`;
  }
  const els = ELEMENTS.slice(1, Z_TABLE + 1).filter(E => !words.length || words.every(w => `${E.sym} ${E.name} ${E.Z}`.toLowerCase().includes(w)));
  if (els.length) {
    h += `<div class="bpcat"><h3>Every element<span class="note">bare nuclei; pick one, then its isotope</span></h3><div class="bplist">${els.map(E => `<button type="button" class="bpp bpel" data-el="${E.Z}" aria-pressed="${cs && cs.Z === E.Z && !cs.anti ? 'true' : 'false'}" title="${esc(E.name)}"><b>${E.sym}</b><span>${E.Z}</span></button>`).join('')}</div>`;
    if (BP.el) {
      const Z = BP.el;
      h += `<div class="bpiso"><b>${esc(ELEMENTS[Z].name)}</b> <span class="note">its isotopes that hold together, with their half-lives</span><div class="bplist" style="margin-top:6px">${beamIsotopes(Z).map(A => { const n = nuclideInfo(Z, A - Z); return `<button type="button" class="bpp" data-z="${Z}" data-a="${A}" aria-pressed="${cs && cs.Z === Z && cs.A === A && !cs.anti ? 'true' : 'false'}"><b>${sup(A)}${ELEMENTS[Z].sym}</b><span>${n.stable ? 'stable' : `t½ ${fmtTime(n.t12)}${n.estimated ? ' (est.)' : ''}`}</span></button>`; }).join('')}</div></div>`;
    }
    h += '</div>';
  }
  $('bpBody').innerHTML = h || '<p class="note">Nothing matches.</p>';
}
/* What a typed beam means: an entry of the menus, an element by name, symbol or atomic number, an isotope of one
   (calcium-48, Ca-48, 48Ca, ⁴⁸Ca, ca 48) or a particle by its everyday name. → { v, A } as the menus give them ('Z<n>'
   for an element, with a mass number if one was typed), { bad: why } when nothing fits, null for nothing typed. */
const BEAM_FIND = new Map();
const BEAM_WORDS = { electron: 'e', electrons: 'e', 'e-': 'e', 'e−': 'e', positron: 'pos', positrons: 'pos', 'e+': 'pos', antielectron: 'pos',
  proton: 'p', protons: 'p', p: 'p', 'p+': 'p', antiproton: 'pbar', antiprotons: 'pbar', pbar: 'pbar', 'p-': 'pbar', 'p̄': 'pbar',
  deuteron: 'd', deuterons: 'd', d: 'd', triton: 't', tritons: 't', t: 't', alpha: 'a', alphas: 'a', 'α': 'a', 'alpha particle': 'a', helion: 'he3',
  antideuteron: 'dbar', antialpha: 'abar', 'anti-alpha': 'abar',
  muon: 'xmu-', muons: 'xmu-', 'mu-': 'xmu-', 'μ-': 'xmu-', 'μ⁻': 'xmu-', antimuon: 'xmu+', antimuons: 'xmu+', 'mu+': 'xmu+', 'μ+': 'xmu+', 'μ⁺': 'xmu+',
  tau: 'xtau-', 'tau-': 'xtau-', 'τ': 'xtau-', 'τ-': 'xtau-', 'tau+': 'xtau+', 'τ+': 'xtau+', antitau: 'xtau+',
  pion: 'xpi+', pions: 'xpi+', 'pi+': 'xpi+', 'π+': 'xpi+', 'π⁺': 'xpi+', 'pi-': 'xpi-', 'π-': 'xpi-', 'π⁻': 'xpi-',
  kaon: 'xK+', kaons: 'xK+', 'k+': 'xK+', 'k-': 'xK-', 'k⁺': 'xK+', 'k⁻': 'xK-', sigma: 'xSig+', xi: 'xXi-', 'ξ': 'xXi-', 'ξ-': 'xXi-', omega: 'xOmg-', 'ω': 'xOmg-', 'ω-': 'xOmg-',
  'd meson': 'xDc+', 'd+': 'xDc+', 'd-': 'xDc-', 'ds+': 'xDs+', 'ds-': 'xDs-', 'b meson': 'xB+', 'b+': 'xB+', 'b-': 'xB-' };
const EL_ALIASES = { aluminum: 13, sulphur: 16, cesium: 55 };
function elementZ(w) { // a symbol, a name, or the only name that starts so
  if (EL_ALIASES[w]) return EL_ALIASES[w];
  for (let Z = 1; Z <= Z_TABLE; Z++) { const E = ELEMENTS[Z]; if (E.sym.toLowerCase() === w || E.name.toLowerCase() === w) return Z; }
  if (w.length >= 3) { const c = []; for (let Z = 1; Z <= Z_TABLE; Z++) if (ELEMENTS[Z].name.toLowerCase().startsWith(w)) c.push(Z); if (c.length === 1) return c[0]; }
  return 0;
}
function beamFind(text) {
  const raw = String(text == null ? '' : text).trim().toLowerCase();
  if (!raw) return null;
  if (BEAM_FIND.has(raw)) return { v: BEAM_FIND.get(raw) };
  const t = raw.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).replace(/\s+/g, ' ');
  if (BEAM_WORDS[t]) return { v: BEAM_WORDS[t] };
  let m, el, A;
  if ((m = /^(\d{1,3}) ?-? ?([a-z]+)$/.exec(t))) { el = m[2]; A = +m[1]; }
  else if ((m = /^([a-z]+) ?-? ?(\d{1,3})$/.exec(t))) { el = m[1]; A = +m[2]; }
  else if (/^\d{1,3}$/.test(t)) { const Z = +t; return Z >= 1 && Z <= Z_TABLE ? { v: 'Z' + Z } : { bad: `There is no element number ${t}.` }; }
  else el = t;
  const Z = elementZ(el);
  if (!Z) {
    const some = el.length >= 2 ? ELEMENTS.slice(1, Z_TABLE + 1).filter(E => E.name.toLowerCase().startsWith(el)).map(E => E.name.toLowerCase()) : [];
    return { bad: some.length > 1 ? `“${String(text).trim()}” could be ${some.slice(0, 4).join(', ')}${some.length > 4 ? ' …' : ''}: type more, or pick from the list.` : `“${String(text).trim()}” is not an element or a beam particle.` };
  }
  if (A === undefined) return { v: 'Z' + Z };
  if (!beamIsotopes(Z).includes(A)) return { bad: `${sup(A)}${ELEMENTS[Z].sym} does not hold together: ${ELEMENTS[Z].name.toLowerCase()} has isotopes from ${sup(beamIsotopes(Z)[0])}${ELEMENTS[Z].sym} to ${sup(beamIsotopes(Z).slice(-1)[0])}${ELEMENTS[Z].sym}.` };
  return { v: 'Z' + Z, A };
}
/* A beam's two menus showing its species: element and isotope for a nucleus, the species itself otherwise. */
function showBeamPick(k, selId, isoId) {
  const s = BEAM_SPECIES[k], el = $(selId), iso = $(isoId);
  if (!s || !s.Z || s.anti) { el.value = k; iso.hidden = true; return; }
  el.value = 'Z' + s.Z; iso.hidden = false;
  if (iso.dataset.z !== String(s.Z)) {
    iso.innerHTML = beamIsotopes(s.Z).map(A => { const n = nuclideInfo(s.Z, A - s.Z); return `<option value="${A}">${sup(A)}${ELEMENTS[s.Z].sym} · ${n.stable ? 'stable' : `t½ ${fmtTime(n.t12)}${n.estimated ? ' (est.)' : ''}`}</option>`; }).join('');
    iso.dataset.z = String(s.Z);
  }
  iso.value = String(s.A);
}
function syncCollider() {
  const C = W.collider, g = $('gCollider');
  g.hidden = !C;
  if (!C) return;
  if (!$('cBeamA').options.length) buildBeamSelects();
  showBeamPick(C.a, 'cBeamA', 'cIsoA'); showBeamPick(C.b, 'cBeamB', 'cIsoB');
  const pk = Object.keys(BEAM_PAIRS).find(k => BEAM_PAIRS[k][0] === C.a && BEAM_PAIRS[k][1] === C.b) || '';
  setSegValue('segBeams', pk);
  const A = beamInfo(C.a), B = beamInfo(C.b), each = C.E2 !== null && C.E2 !== undefined;
  $('cESlider').value = sFromCE(C.E);
  $('chkEach').checked = each; $('cE2Wrap').hidden = !each;
  $('cELabel').textContent = each ? `Beam 1 energy (${A.lab})` : 'Beam energy';
  if (each) { setTxt('cEVal', fmtE(C.E)); $('cE2Slider').value = sFromCE(C.E2); setTxt('cE2Val', `${fmtE(C.E2)} (${B.lab})`); }
  else setTxt('cEVal', C.EA && Math.abs(C.EB / C.EA - 1) > 1e-6 ? `${A.lab} ${fmtE(C.EA)} · ${B.lab} ${fmtE(C.EB)}` : fmtE(C.E) + ' each');
  $('cNSlider').value = C.bunch; $('cNVal').textContent = String(C.bunch);
  $('chkRefill').checked = C.auto;
  $('cSepWrap').hidden = C.kind !== 'ring';
  setSegValue('segSep', C.sepMode || 'auto');
  $('cSepVal').textContent = C.fixed ? { auto: 'out at full energy', apart: 'kept in the ring', together: 'out at once' }[C.sepMode || 'auto'] : { auto: 'apart until full energy', apart: 'kept apart', together: 'brought together' }[C.sepMode || 'auto'];
  $('cFieldK').textContent = C.kind === 'ring' ? 'Bending field' : 'Linac push';
  // (a fixed-target machine, 1.36: one beam; the separation setting is when it is extracted; its count, what went to the target)
  $('segBeams').hidden = !!C.fixed; $('cFindB').closest('.bp').hidden = !!C.fixed; $('chkEach').closest('label').hidden = !!C.fixed;
  $('cSepWrap').querySelector('.row span').textContent = C.fixed ? 'Extraction' : 'Beams';
  $('cSep').parentElement.querySelector('.k').textContent = C.fixed ? 'Beam' : 'Beams';
  $('cTgtWrap').hidden = !(C.fixed && C.target); // (the fixed target's element, matter or antimatter, 1.36)
  if (C.fixed && C.target) {
    const sel = $('cTgt'); if (!sel.options.length) { let h = ''; for (let z = 1; z <= Z_TABLE; z++) h += `<option value="${ELEMENTS[z].sym}">${z} ${ELEMENTS[z].sym} \u2014 ${ELEMENTS[z].name}</option>`; sel.innerHTML = h; }
    sel.value = C.target.el; $('chkTgtAnti').checked = !!C.target.anti;
    const T = C.target, Z = SYM2Z[T.el], iso = $('cTgtIso'); // (1.36.2: its isotope, its thickness, the beam's spread on it)
    if (iso.dataset.z !== String(Z)) { iso.innerHTML = beamIsotopes(Z).map(A => { const n = nuclideInfo(Z, A - Z); return `<option value="${A}">${sup(A)}${ELEMENTS[Z].sym} · ${n.stable ? 'stable' : `t½ ${fmtTime(n.t12)}${n.estimated ? ' (est.)' : ''}`}</option>`; }).join(''); iso.dataset.z = String(Z); }
    iso.value = String(T.A);
    const nm = ELEMENTS[Z].name.toLowerCase(); setTxt('cTgtVal', `${T.anti ? 'anti' : ''}${nm}-${T.A}, ${T.n0 || 0} atoms`);
    $('cTgtN').value = T.n; setTxt('cTgtNVal', `${T.n} layer${T.n > 1 ? 's' : ''} (${twoFig(T.depth)} Å)`);
    $('cSpread').value = Math.round(C.spread || 0); setTxt('cSpreadVal', C.spread ? `${C.spread} Å wide (the target ${2 * T.half} Å)` : 'a pencil beam, down the middle');
  }
  { const L = C.fixed ? { auto: 'Auto', apart: 'Keep in ring', together: 'Extract now' } : { auto: 'Auto', apart: 'Keep apart', together: 'Collide now' }; for (const b of $('segSep').querySelectorAll('button[data-v]')) b.textContent = L[b.dataset.v]; }
  $('cHits').parentElement.querySelector('.k').textContent = C.fixed ? 'Sent to the target' : 'Collisions';
  let note = '';
  if (C.fixed) note = `A synchrotron with a fixed target: one beam is injected, sped up round the ring by its RF cavities, and at full energy steered out at the extraction point (the ring\u2019s magnets act only on the beam they hold, as an extraction septum shields what leaves) down a straight line into a block of ${C.target ? (C.target.anti ? 'anti' : '') + ELEMENTS[SYM2Z[C.target.el]].name.toLowerCase() : ''} atoms at rest${C.target && C.target.anti ? ' (antimatter: each particle that reaches a nucleus annihilates with it)' : ''}. There each particle meets the nuclei and electrons of the target: it ionizes atoms along its way, scatters, and above a few hundred MeV knocks nuclei apart (spallation: neutrons, protons, light nuclei and, at higher energies, pions). That is how real machines make secondary beams (neutrons at ISIS and the SNS, rare isotopes at ISOLDE, pions, kaons and neutrinos at CERN\u2019s and Fermilab\u2019s fixed-target lines).`;
  else if (C.kind === 'ring') {
    const anti = isAntiPair(A, B);
    if (C.layout === 'single') note = 'A particle and its antiparticle share one ring, going round opposite ways through the same magnets: bending magnets with focusing and defocusing quadrupoles between them. Injector linacs at the lower corners bring in a train of each, and kicker magnets turn it onto the orbit. The RF cavities’ oscillating field gathers each train into a bunch and speeds it up while the magnets ramp; particles that land outside the RF bucket fall behind and are lost. Electrostatic separators keep the two beams apart where they cross, and when they are brought together they collide at both detectors. ';
    else {
      const why = anti ? 'A particle and its antiparticle at different energies need different fields to bend them, so each' : A.name === B.name ? 'Beams of the same charge would go round the same way in a shared ring, so each beam' : 'Two different beams can’t share one ring’s magnets, so each';
      note = `${why} has a ring of its own, with its own injector, kicker and four RF cavities; the two rings share one straight, where the detector sits. The RF gathers each injected train into a bunch and speeds it up while the magnets ramp; particles outside the RF bucket are lost. To keep the beams apart the bending magnets are set a little strong, which pulls both beams in off the shared straight; let back, they collide head-on there. `;
      const va = speedOf(A.m, C.rings[0].Emax), vb = speedOf(B.m, C.rings[1].Emax);
      if (!each && A.m !== B.m) note += 'The two fly at the same speed (each one’s energy in proportion to its mass), so both take the same time per turn and their bunches meet in the detector every turn. ';
      else if (each && Math.abs(va / vb - 1) < 0.01) note += `Both fly at nearly the same speed (${fmtBeta(va / PHYS.C)} and ${fmtBeta(vb / PHYS.C)}), so their bunches take about the same time per turn and meet in the detector nearly every turn. `;
      else if (each) note += `At these energies they fly at different speeds (${fmtBeta(va / PHYS.C)} and ${fmtBeta(vb / PHYS.C)}), so their bunches take different times per turn and meet in the detector only when their timings line up. `;
    }
    for (const L of [A, B].filter(I => I.lep).slice(0, 1)) {
      const EL = L === A ? (C.EA || C.E) : (C.EB || C.E), cap = ringCap(L, EL);
      note += cap < EL ? `Electrons bent this tightly radiate synchrotron light (the γ rays leaving along the ring), more the faster they go: near ${fmtE(ringTopE(L, 1e12, LAT.rho))} they would radiate each turn all that the RF can give, so they are sped up only to ${fmtE(cap)}, short of the ${fmtE(EL)} asked for${A.lep && B.lep || each ? '' : ' (and the other beam to the same speed)'}.` : 'Electrons bent this tightly radiate synchrotron light (the γ rays leaving along the ring), which the RF makes up each turn.';
    }
  } else note = 'Each linac pushes its beam through the stated voltage, so a beam reaches the collision point with this energy. The beams are squeezed toward the axis by the focusing magnets just before they meet.';
  const mk = C.fixed ? { text: '' } : makeNote(C, A, B); // (a fixed target: no colliding beams' √s to list)
  note += ' ' + mk.text;
  if (W.d3) note += ' In 3-D the machine lies in the box\u2019s middle plane (its magnets act within 6 \u00c5 of it), the beams fly round in that plane, and what their collisions make flies out in every direction, at its true speed: turn the view to see the spray in depth.'; // (1.36)
  $('cNote').innerHTML = esc(note) + (mk.go ? ` <button class="btn small" id="cGo" title="Set both beams to this energy">Go to ${esc(fmtE(mk.go))} each</button>` : '');
  if (zscanCan(C, A, B)) { const b = document.createElement('button'); b.className = 'btn small'; b.id = 'cScan'; b.textContent = W.zscan && W.zscan.run ? 'Stop the scan' : 'Scan the Z peak'; b.title = 'Step the beams from 44.5 to 47.5 GeV each (√s about 88 to 94 GeV), 30 collisions at each, and draw the measured cross section against √s in the Data tab'; $('cNote').append(' ', b); b.onclick = () => { if (W.zscan && W.zscan.run) { W.zscan.run = false; log('tool', 'Z scan stopped'); } else zscanStart(); syncCollider(); }; } // (1.27 item 31)
  if (mk.go) $('cGo').onclick = () => { const each = C.E2 !== null && C.E2 !== undefined; setColliderEnergy(mk.go, each ? mk.go : null); syncCollider(); log('tool', `Collider beams: ${fmtE(mk.go)} each`); };
  $('cScale').textContent = scaleNote(C);
  updateCollider();
}
/* What these beams can make at this energy: the collision energy in their own frame, √s, against the thresholds
   (the same physics as hep.js), and the next threshold up. */
function makeNote(C, A, B) {
  const R = C.kind === 'ring' && C.rings && C.rings.length ? C.rings : null;
  const EA = R ? (R.find(g => g.beam === 'a') || R[0]).Emax : C.EA || C.E, EB = R ? (R.find(g => g.beam === 'b') || R[0]).Emax : C.EB || C.E;
  const ma = A.m * PHYS.AMU_MEV, mb = B.m * PHYS.AMU_MEV;
  const rsOf = (ea, eb) => { const Ea = ea / 1e6 + ma, Eb = eb / 1e6 + mb; return Math.sqrt((Ea + Eb) ** 2 - (Math.sqrt(Ea * Ea - ma * ma) - Math.sqrt(Eb * Eb - mb * mb)) ** 2); }; // head-on (MeV)
  const rs = rsOf(EA, EB), sym = Math.abs(ma / mb - 1) < 1e-6;
  const at = `In their own frame they meet with √s = ${fmtE(rs * 1e6)}`;
  let go = 0; // (a beam energy to offer: the next threshold, or a resonance's peak)
  const next = (thr, what, target) => { if (!(sym && rs < thr)) return ''; go = target || (thr / 2 - ma) * 1.04e6; return ` Next: ${what} from ${fmtE((thr / 2 - ma) * 1e6)} each.`; };
  const out = (text) => ({ text, go: go >= 2e4 && go <= 1e15 ? go : 0 });
  const list = (xs) => xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0];
  if (A.exo || B.exo) return out(exoNote(A, B, EA, EB, rs, at, R, list));
  if (A.lep && B.lep) {
    if (A.anti === B.anti) return out(`${at}: like charges only scatter.`);
    const T = [[211.3, 'muon pairs'], [279.1, 'pion pairs (the ρ at 775 MeV)', 387.1e6], [987.4, 'kaon pairs (the φ at 1.02 GeV)', 509.22e6], [1876.5, 'proton–antiproton pairs'], [3553.7, 'τ pairs'], [66200, 'Z bosons (the Z peak at 91.19 GeV, 2.5 GeV wide)', 45.6e9], [160740, 'W⁺W⁻ pairs'], [182380, 'Z pairs'], [216390, 'a Z with a Higgs boson (Z H, 0.24 pb at 250 GeV)', 125e9]]; // (W and Z, 1.27; Z H: the Higgs boson, feature 25)
    const can = ['two γ rays'].concat(T.filter(t => rs > t[0]).map(t => t[1])), nx = T.find(t => rs <= t[0]);
    const atPhi = Math.abs(rs - 1019.46) < 4 ? ' At the φ resonance, kaon pairs outnumber everything else.' : Math.abs(rs - 91187.6) < 5000 ? ' Near the Z peak nearly every collision makes a Z⁰, which decays at once: two jets (70%), a lepton pair (10%) or two unseen neutrinos (20%).' : ''; // (the Z, 1.27)
    const belowPhi = sym && rs > 987.4 && rs < 1015.4; // (past the kaon threshold but short of the φ itself)
    if (belowPhi) go = 509.22e6;
    return out(`${at}: an electron and a positron can annihilate into ${list(can)}, in proportion to their cross sections.${rs > 2500 ? ' Hadrons come out as two jets, back to back: a quark and an antiquark fly apart and the colour string between them breaks into pions and kaons.' : ''}${atPhi}${belowPhi ? ' The φ resonance, where kaon pairs lead, is just above.' : nx ? next(nx[0], nx[1], nx[2]) : ''}`);
  }
  if (A.lep || B.lep) return out(`${at}: electrons only scatter off nuclei here (Mott scattering); exciting the nucleus takes a pass about ten thousand times closer, too rare to see.`);
  if (A.anti !== B.anti) return out(`${at}: matter and antimatter annihilate into mesons, about five pions (now and then kaons) for each nucleon pair${rs > 2 * 939.57 ? ', and a proton and an antiproton now and then trade charge (p p̄ → n n̄)' : ''}.`);
  if (A.A === 1 && B.A === 1) {
    const T = [[2011.5, 'pions (p p → d π⁺, p p π⁰, p n π⁺)', 70e6], [2547.6, 'kaons with a Λ (strangeness)', 345e6], [3752.0, 'antiprotons (p p → p p p p̄)', 1.2e9]];
    const can = T.filter(t => rs > t[0]).map(t => t[1]), nx = T.find(t => rs <= t[0]);
    return out(`${at}: ${can.length ? `close passes can make ${list(can)}` : 'below the pion threshold they only scatter (and, very rarely, fuse: p + p → d + e⁺ + ν)'}.${rs > 5000 ? ' At this energy the hadrons come out along the beams, as colour strings stretched between the protons break up (the string model).' : ''}${nx ? next(nx[0], nx[1], nx[2]) : ''}`);
  }
  const Ecm = rs - ma - mb, VB = 1.44 * A.Z * B.Z / (1.2 * (Math.cbrt(A.A) + Math.cbrt(B.A)) + 1.6), eps = Ecm * (A.A + B.A) / (A.A * B.A);
  if (Ecm <= VB) { if (sym) go = VB / 2 * 1.3e6; return out(`${at.replace('√s = ' + fmtE(rs * 1e6), fmtE(Ecm * 1e6) + ' of motion')}, below their ${fmtE(VB * 1e6)} Coulomb barrier: their charges keep them apart and they scatter${A.A + B.A <= 16 ? ', and now and then tunnel through and fuse' : ''}.${sym ? ` Over the barrier from ${fmtE(VB / 2 * 1e6)} each.` : ''}`); }
  const cn = nucSymA(A.Z + B.Z, A.A + B.A - A.Z - B.Z, A.anti);
  const rsN = () => { const m1 = ma / A.A, m2 = mb / B.A, E1 = EA / A.A / 1e6 + m1, E2 = EB / B.A / 1e6 + m2; return Math.sqrt((E1 + E2) ** 2 - (Math.sqrt(E1 * E1 - m1 * m1) - Math.sqrt(E2 * E2 - m2 * m2)) ** 2); }; // (per nucleon pair, MeV)
  const pion = rsN() - (ma / A.A + mb / B.A) > 140;
  const how = A.A + B.A <= 16 ? 'the touching nuclei break up into nucleons and light nuclei' : eps < 15 ? `touching nuclei fuse into ${cn}*, which cools by boiling off neutrons, protons and α particles (heavy ones fission instead)${A.Z * B.Z > 1200 ? '; a pair this heavy mostly parts again before it fuses (quasi-fission)' : ''}, and glancing ones trade nucleons` : eps < 40 ? `touching nuclei fuse (${cn}*) or break apart` : 'touching nuclei tear through each other: the overlap bursts into nucleons and light nuclei, and the rest of each flies on and boils off nucleons (fragmentation)';
  const sNN = rsN(), qgpAt = 2 * (QGP.eps + 938.9), big = Math.min(A.A, B.A) >= 16;
  let plasma = '';
  if (big && sNN >= qgpAt) plasma = ` At √s_NN = ${fmtE(sNN * 1e6)} per nucleon pair, a head-on overlap melts into a quark–gluon plasma (above about ${fmtE(qgpAt * 1e6)}), which freezes out into hundreds or thousands of hadrons.`;
  else if (big) { if (sym) go = A.A * (qgpAt / 2 - 938.9) * 1.06e6; plasma = ` A quark–gluon plasma needs √s_NN above about ${fmtE(qgpAt * 1e6)} per nucleon pair (now ${fmtE(sNN * 1e6)}): about ${fmtE(A.A * (qgpAt / 2 - 938.9) * 1e6)} a beam${A.A > 1 ? ` (${fmtE((qgpAt / 2 - 938.9) * 1e6)} per nucleon)` : ''}.`; }
  return out(`${at.replace('√s = ' + fmtE(rs * 1e6), fmtE(Ecm * 1e6) + ' of motion')} (${fmtE(eps * 1e6)} per nucleon), over their ${fmtE(VB * 1e6)} Coulomb barrier: ${how}${pion ? ', with pions' : ''}; the new nuclei then decay as usual.${plasma}`);
}
/* makeNote for beams of unstable particles (1.15): what they do when they meet (hep.js xbHit), and how long they live. */
function exoNote(A, B, EA, EB, rs, at, R, list) {
  const tok = (I) => (I.exo ? I.exo : I.key === 'e' ? 'e-' : I.key === 'pos' ? 'e+' : I.key === 'p' ? 'p' : I.key === 'pbar' ? 'pbar' : null);
  const lepOf = (I) => (I.exo ? !Q_CONTENT[I.exo] : I.lep), ta = tok(A), tb = tok(B), ma = A.m * PHYS.AMU_MEV, mb = B.m * PHYS.AMU_MEV;
  let t;
  if (ta && tb && conjTok(ta) === tb && lepOf(A)) {
    const T = [[1.022, 'electron pairs'], [211.3, 'muon pairs'], [279.1, 'pion pairs'], [987.4, 'kaon pairs'], [3553.7, 'τ pairs'], [3750, 'charm mesons']];
    t = `${at}: ${A.lab} and ${B.lab} annihilate as an electron and a positron do, into ${list(['two γ rays'].concat(T.filter(x => rs > x[0]).map(x => x[1])))}, in proportion to their cross sections${rs > 2500 ? '; hadrons as two jets, back to back' : ''}.`;
  } else if (ta && tb && conjTok(ta) === tb) t = `${at}: a hadron and its antihadron annihilate, each quark meeting its antiquark, into mesons (pions, now and then kaons or η)${rs > 5000 ? ', as two jets along the beams' : ''}.`;
  else if (lepOf(A) || lepOf(B)) t = `${at}: ${lepOf(A) && lepOf(B) ? 'these leptons' : 'a lepton and a hadron'} only scatter off each other’s charge here, mostly by less than a degree at this energy (only turns of a degree or more count as collisions).`;
  else {
    const nuc = A.exo ? (B.exo ? null : B) : A, o = A.exo ? A : B;
    if (nuc && !nuc.anti && strongExo(o.exo)) t = `${at}: close passes hit the ${nuc.A > 1 ? 'nucleus' : 'proton'} as in matter: ${o.lab} knocks nucleons out${/^(K-|Sig|Xi|Omg)/.test(o.exo) ? ', trades strangeness (K̄N → Λπ, Σ N → Λ N)' : ''} or makes new hadrons; the rest scatter off its charge.`;
    else if (!ta || !tb) t = `${at}: ${o.lab} only scatters off the nucleus’s charge here (charm and bottom hadrons meeting nuclei are left out).`;
    else {
      const Ex = rs - ma - mb;
      t = Ex > 160 ? `${at}: about four in five close passes are inelastic (as for protons at the same energy above their masses): both come through, with new hadrons made between them${rs > 5000 ? ' along strings stretched between the two' : ''}; the rest scatter.` : `${at}: ${fmtE(Ex * 1e6)} above their masses, short of making a pion: they only scatter.`;
    }
  }
  const big = (n) => (n < 1e5 ? String(Math.max(0, Math.round(n))) : `${(n / 10 ** Math.floor(Math.log10(n))).toFixed(1)}×10${sup(Math.floor(Math.log10(n)))}`);
  for (const [I, E] of [[A, EA], [B, EB]]) {
    if (!I.exo || (I === B && A.exo && XP[A.exo].tau === XP[B.exo].tau && Math.abs(EA / EB - 1) < 1e-6)) continue; // (a particle and its antiparticle: one sentence)
    const g = 1 + E / (I.m * AMU_EV), tl = XP[I.exo].tau * g, turn = R ? R[0].circ / speedOf(I.m, E) * PHYS.TU_S : 0;
    const both = I === A && B.exo && XP[A.exo].tau === XP[B.exo].tau && Math.abs(EA / EB - 1) < 1e-6 && A.exo !== B.exo;
    t += ` ${both ? `${A.lab} and ${B.lab} live` : `${I.lab} lives`} ${fmtTime(XP[I.exo].tau)}, ${fmtTime(tl)} at this speed (γ = ${fmtNum(g, 3)})${turn ? `: about ${big(tl / turn)} turns` : ''}${W.decayOn ? '' : ' (decay is off in Time)'}.`;
  }
  return t;
}
/* A speed as a fraction of light's: 0.065 c, 0.942 c, 0.99943 c (enough 9s to tell it from c). */
function fmtBeta(b) {
  if (!(b > 0)) return '0';
  if (b < 0.1) return b.toPrecision(2) + ' c';
  if (b < 0.995) return b.toFixed(3) + ' c';
  return Math.min(1 - 1e-9, b).toFixed(Math.min(7, Math.ceil(-Math.log10(1 - b)) + 1)) + ' c';
}
const twoFig = (v) => String(Number(v.toPrecision(2))); // (two figures, never as 1.5e+2, 1.26)
const fmtLen = (m) => (m >= 1000 ? fmtNum(m / 1000, 2) + ' km' : m >= 1 ? twoFig(m) + ' m' : m >= 0.01 ? twoFig(m * 100) + ' cm' : m >= 1e-3 ? twoFig(m * 1e3) + ' mm' : m >= 1e-6 ? twoFig(m * 1e6) + ' µm' : m >= 1e-9 ? twoFig(m * 1e9) + ' nm' : m >= 1e-12 ? twoFig(m * 1e12) + ' pm' : m >= 1e-18 ? twoFig(m * 1e15) + ' fm' : fmtSci(m * 1e15, 2) + ' fm'); // (below 0.001 fm, a power of ten: a Z′'s read "5.7e-7 fm", 1.39.2) // (a mean distance of 150 nm read "1.5e+2 nm", a ρ's 1.3 fm "0.0000013 nm", 1.26)
/* Real-world scale: the same beams in real magnets, and this machine's fields. */
function scaleNote(C) {
  const A = beamInfo(C.a), B = beamInfo(C.b), R = C.kind === 'ring' && C.rings && C.rings.length ? C.rings : null; // (a ring's own top energy: electrons are held back by radiation)
  const EA = R ? R[0].Emax : C.EA || C.E, EB = R ? (R[1] || R[0]).Emax : C.EB || C.E; // (one ring: both beams alike)
  const pq = Math.max(pcOf(A.m, EA) / Math.abs(A.q), pcOf(B.m, EB) / Math.abs(B.q)); // the stiffer beam: momentum per charge (eV)
  if (C.kind !== 'ring') {
    const inj = Math.min(2e5, 0.25 * C.E), grad = (C.E - inj) / 80e-10; // volts over the 8 nm linac
    return `Real-world scale: this linac gives ${fmtVolt(C.E - inj)} over 8 nm, ${fmtSI(grad, 'V/m', 2)}; real linacs manage 20–100 MV per metre, so a real one would be ${fmtLen((C.E - inj) / 5e7)} long for this energy.`;
  }
  const rho = LAT.rho * 1e-10, Bhere = pq / (2.998e8 * rho), Rlhc = pq / (2.998e8 * 8.33);
  const g = C.rings[0], gam = 1 + EA / (A.m * AMU_EV), v = 2.998e8 * Math.sqrt(1 - 1 / (gam * gam)), frf = LAT.h * v / (g.circ * 1e-10);
  return `Real-world scale: at the LHC\u2019s 8.3 T, bending these beams round would take a circle ${fmtLen(2 * Rlhc)} across. Here the magnets bend them on a circle ${fmtLen(2 * rho)} across, so they need ${fmtTesla(Bhere)}, and the RF runs at ${fmtSI(frf, 'Hz', 2)} (real rings: a few hundred megahertz).`;
}
/* The bunches' population for the beam–beam forces: what gives the harder-kicked beam a 0.04 rad kick passing 1.5 Å
   from the other bunch's centre, the order of a real collider's beam–beam strength (each beam particle here then
   stands for C.bbN / bunch real ones; real bunches hold ~10¹¹, spread far wider). */
function beamBeamN(A, EA, B, EB) {
  const va = speedOf(A.m, EA), vb = speedOf(B.m, EB), k = 2 * PHYS.KE * Math.abs(A.q * B.q) * (1 + va * vb / (PHYS.C * PHYS.C)) * bbG(1.5) / (va + vb);
  return 0.04 / Math.max(k / (pcOf(A.m, EA) / PHYS.C), k / (pcOf(B.m, EB) / PHYS.C));
}
function updateCollider() {
  const C = W.collider; if (!C || UI.tab !== 'lab') return;
  const st = { a: [0, 0, 0], b: [0, 0, 0] }; // per beam: count, kinetic energy, speed
  for (const p of W.parts) if (!p.dead && p.beam && st[p.beam]) { const t = st[p.beam]; t[0]++; t[1] += keOf(p); t[2] += p.rad ? p.sp : Math.hypot(p.vx, p.vy); }
  for (const o of W.exo) if (!o.dead && o.xb && o.beam && st[o.beam]) { const t = st[o.beam]; t[0]++; t[1] += o.KE; t[2] += o.v; } // (unstable particles in a beam, 1.15)
  const two = (fa, fb, same) => (st.a[0] && st.b[0] ? (same ? fa : `${fa} · ${fb}`) : st.a[0] ? fa : st.b[0] ? fb : '—');
  const ea = st.a[1] / (st.a[0] || 1), eb = st.b[1] / (st.b[0] || 1), va = st.a[2] / (st.a[0] || 1) / PHYS.C, vb = st.b[2] / (st.b[0] || 1) / PHYS.C;
  const tile = (id, txt) => { const e = $(id); e.textContent = txt; e.classList.toggle('two', txt.includes('·')); };
  tile('cBeamE', two(fmtE(ea), fmtE(eb), Math.abs(ea / eb - 1) < 0.005));
  tile('cSpeed', two(fmtBeta(va), fmtBeta(vb), C.layout === 'single' || fmtBeta(va) === fmtBeta(vb))); // (one ring: one speed)
  $('cSpeed').parentElement.title = [['a', va], ['b', vb]].filter(([k]) => st[k][0]).map(([k, v]) => `${beamInfo(k === 'a' ? C.a : C.b).lab}: ${fmtSI(v * 2.998e8, 'm/s', 3)}, γ = ${fmtNum(1 / Math.sqrt(Math.max(1e-12, 1 - v * v)), 4)}`).join(' · ');
  $('cCount').textContent = String(st.a[0] + st.b[0]);
  $('cHits').textContent = String((C.fixed ? C.sent : C.hits) || 0);
  if (C.kind === 'ring') tile('cField', (C.rings || []).map(g => fmtTesla(Math.abs(g.dip[0].B))).join(' · ') || '—');
  else tile('cField', W.zones.filter(z => z.kind === 'cavity').map(z => fmtVolt(Math.abs(z.E) * z.w)).filter((t, i, a) => a.indexOf(t) === i).join(' · ') || '—'); // (each linac's voltage)
  if (C.fixed) { const r = C.rings[0]; $('cSep').textContent = !r.running ? 'injecting' : r.ramping ? 'speeding up' : C.colliding ? 'going out' : 'held in the ring'; } // (a fixed-target machine, 1.36)
  else if (C.kind === 'ring' && C.rings && C.rings.length) { // how far apart the beams run where they cross
    const r = C.rings[0], d = r.sepDist * r.sep;
    $('cSep').textContent = r.sep >= 0.98 ? (r.running ? `apart ${fmtA(r.sepDist)}` : 'apart') : r.sep <= 0.02 ? 'together' : `${C.colliding ? 'merging' : 'parting'} ${d.toFixed(1)} Å`;
  } else $('cSep').textContent = 'head-on';
  const g = C.kind === 'ring' && C.rings && C.rings[0];
  let phase = ''; // where the ring is in its cycle
  if (g) {
    const ramp = g.ramping && g.phiS !== undefined ? `the RF holds each beam in a bunch, its synchronous phase ${Math.round(g.phiS * 180 / Math.PI)}°${g.eta > 0 ? ' (above transition)' : ''}; ${fmtE(g.Es)} of ${fmtE(g.Emax)}` : '';
    if (!g.running) phase = 'Injecting: each injector linac sends in a train, and a kicker magnet turns it onto the orbit.';
    else if (ramp && C.colliding) { // brought together early: close passes scatter more, ∝ 1/(p·v)
      const pv = (E) => pcOf(g.m, E) * speedOf(g.m, E), k = pv(g.Emax) / pv(g.Es);
      phase = `Colliding while still speeding up, at ${fmtE(g.Es)} of ${fmtE(g.Emax)}${k > 1.5 ? `: close passes turn the particles ${k < 10 ? k.toFixed(1) : Math.round(k)} times more sharply than at full energy (Rutherford's law, ∝ 1/(p·v)), so more are knocked out of the ring` : ''}.`;
    } else if (ramp) phase = `Speeding up: ${ramp}.`;
    else if (C.fixed) phase = C.colliding ? 'At full energy: each particle is steered out as it comes round, down the extraction line to the target.' : 'At full energy, held in the ring.';
    else if (!C.colliding) phase = C.sepMode === 'apart' ? 'At full energy, kept apart: the beams go round without colliding.' : 'At full energy: bringing the beams together.';
  }
  $('cLast').innerHTML = (phase ? esc(phase) + (C.last ? '<br>' : '') : '') + (C.last ? `<b>Last collision:</b> ${esc(C.last)}` : phase ? '' : 'No collisions yet.');
  const made = C.made ? Object.entries(C.made).sort((p, q) => q[1] - p[1]) : []; // new particles and nuclei, so far
  // (1.37, item 100c: every kind made, by group; the top 16 alone left out a few W and Z bosons behind hundreds of pions.
  // Nuclei, which a fission or fragmentation makes by the hundred kinds, show their 12 commonest.)
  const K = C.madeK || {}, by = {}; for (const [l, n] of made) (by[K[l] || 'Nuclei'] = by[K[l] || 'Nuclei'] || []).push([l, n]);
  const rows = MADE_KINDS.filter(g => by[g]).map(g => { const L = by[g], cut = g === 'Nuclei' ? 12 : 60; return `<div class="madeRow"><span class="k">${g}</span> ${L.slice(0, cut).map(([l, n]) => `${esc(l)}&#8202;×${n}`).join(' · ')}${L.length > cut ? ` and ${L.length - cut} more kinds` : ''}</div>`; });
  $('cMade').innerHTML = made.length ? `<b>Made so far:</b>${rows.join('')}` : '';
}
/* New bunches. A ring can't take them while it holds a beam at full energy (its magnets are set for that beam):
   what is left is dumped first and the magnets go back to the injection field, as at the start of a cycle. */
function injectBeams() {
  const C = W.collider; if (!C) return;
  if (C.kind === 'ring') { dumpBeams(); resetRings(C); }
  refillSources(C);
}
/* Slow motion comes on demand (W.slowHold, the \ key) or is started by a nuclear event (W.slow).
   Turned on while the automatic kind runs, it takes over (slow motion stays on, now held until pressed again); pressed while
   on, it turns both off. */
function autoSlowOn() { return !!(W.slow && W.slow.on); }
function syncSlowmo() { // (what the frame loop compares to notice a change; the hourglass that showed it went in 1.37.1, item 101a)
  UI.smShown = (W.slowHold ? 2 : 0) + (autoSlowOn() && !W.slowHold ? 1 : 0);
}
function toggleSlowmo() {
  if (W.slowHold) { W.slowHold = false; W.slow = null; if (W.slowSet) { W.simPerFrame = W.userSpf; W.slowSet = 0; } } // off: the automatic kind too; back to the speed chosen
  else { W.slowHold = true; if (autoSlowOn()) W.slow = null; } // on (taking over from the automatic kind): the next frame sets the speed
  W.hold = null; syncSlowmo(); syncSpeed(); $('spdSlider').value = sFromSpd(W.simPerFrame); syncLabText();
}

/* ------------------------------------------------------------------ presets */
function rp(w, h, m) { return [(rnd() - 0.5) * (w - 2 * m), (rnd() - 0.5) * (h - 2 * m)]; }
function scatter(n, w, h, fn, minD = 2.2) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, ok = false;
    for (let k = 0; k < 40 && !ok; k++) { [x, y] = rp(w, h, 3); ok = pts.every(([a, b]) => Math.hypot(a - x, b - y) > minD); }
    pts.push([x, y]); fn(x, y, i);
  }
}
function baseWorld(w, h, T, gamma) {
  clearWorld();
  W.box.w = W.box.tw = w; W.box.h = W.box.th = h;
  W.T = T; W.gamma = gamma; W.Bz = 0; W.Ex = 0; W.Ey = 0; W.wall = 'reflect'; W.nWall = 'reflect'; W.warp = 1; W.simPerFrame = 1.5; W.decayOn = true;
  W.magnets.length = 0; W.objs.length = 0; R.objSel = null; W.sources.length = 0; W.zones.length = 0; W.collider = null; W.slowHold = false; W.hold = null; W.holdFrac = 0;
  UI.E = 0; UI.Eang = 0;
}
const G3D = '3-D lab (preview)'; // (the group of the 3-D mode's setups)
/* A cube of side L split into n³ cells: fn at each cell's centre (with its indices). */
function lattice3(L, n, fn) { const a = L / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let l = 0; l < n; l++) fn(-L / 2 + a * (i + 0.5), -L / 2 + a * (j + 0.5), -L / 2 + a * (l + 0.5), i, j, l); }
/* n points at random in a cube of side L, at least minD apart (as scatter does in the flat world). */
function scatter3(n, L, fn, minD = 2.2) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, z = 0, ok = false;
    for (let k = 0; k < 40 && !ok; k++) { x = (rnd() - 0.5) * L; y = (rnd() - 0.5) * L; z = (rnd() - 0.5) * L; ok = pts.every(([a, b, c]) => (a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2 > minD * minD); }
    pts.push([x, y, z]); fn(x, y, z, i);
  }
}
const D_SPEC = { kind: 'atom', Z: 1, A: 2, bare: true }, T_SPEC = { kind: 'atom', Z: 1, A: 3, bare: true };
const PRESETS = {
  soup: { group: 'Building blocks', name: 'Primordial soup', tool: 'place', spec: SPEC_P,
    hint: '<b>Protons, neutrons and electrons at 3,000 K.</b> Electrons fall into protons (red flashes: Balmer lines), hydrogen pairs into H₂, and free neutrons β-decay (sped up ×6×10¹³: 10 minutes in 11 s). Heat past 30,000 K to strip the electrons again.',
    build() { baseWorld(60, 42, 3000, 0.05); W.warp = 6e13;
      scatter(24, 60, 42, (x, y) => spawnSpec(SPEC_P, x, y), 3);
      scatter(24, 60, 42, (x, y) => spawnSpec({ kind: 'e' }, x, y), 0);
      scatter(8, 60, 42, (x, y) => spawnSpec({ kind: 'n' }, x, y), 0); } },
  empty: { group: 'Building blocks', name: 'Empty chamber', tool: 'place', spec: SPEC_P,
    hint: '<b>An empty chamber at room temperature.</b> Pick a particle above and click to place it, or any element, isotope or ion from <b>Elements…</b>',
    build() { baseWorld(40, 28, 300, 0.05); } },
  /* ---- the 3-D lab (a mode of its own, chosen in the main menu: these setups are listed only while in it, and the flat
     setups only outside it). Box sizes keep each to about 1,000 atoms or fewer: the 3-D kernel (JavaScript, one thread)
     costs about three times the flat one per atom at liquid density. */
  d3empty: { group: G3D, d3: true, name: 'Empty 3-D box', tool: 'place', spec: { kind: 'mol', mol: 'H2O' },
    hint: '<b>An empty 30 Å cube at room temperature.</b> Pick an atom or molecule and click to place it. Right-drag (Alt+drag, arrow keys) turns the view, Shift+right-drag pans, the wheel zooms, <b>0</b> fits the box.',
    build() { baseWorld(30, 30, 300, 0.05); world3d(30); } },
  mol3d: { group: G3D, d3: true, name: 'Molecules in space', tool: 'inspect', spec: { kind: 'mol', mol: 'H2O' },
    hint: '<b>Water, methane, ammonia, CO₂ and benzene at 300 K in a 30 Å cube.</b> Methane is a tetrahedron, ammonia a pyramid, water bent, CO₂ straight, benzene a flat ring: measure them with Measure (K). Right-drag turns the view, <b>0</b> fits the box.',
    build() { baseWorld(30, 30, 300, 0.05); world3d(30);
      const keys = ['benzene', 'CH4', 'H2O', 'NH3', 'CO2', 'CH4', 'H2O', 'NH3', 'CO2', 'benzene', 'H2O', 'CH4', 'NH3', 'CO2', 'H2O'];
      keys.forEach((k, n) => addMolecule(k, -9 + (n % 3) * 9 + (rnd() - 0.5), -9 + (Math.floor(n / 3) % 3) * 9 + (rnd() - 0.5), rnd() * 6, 300, n < 9 ? -6.5 : 6.5)); } },
  water3d: { group: G3D, d3: true, name: 'Liquid water', tool: 'heat', spec: { kind: 'mol', mol: 'H2O' },
    hint: '<b>343 water molecules at 300 K in a 22 Å cube, at real water’s density.</b> Each makes up to four hydrogen bonds (dotted) in three directions. Heat a spot and watch molecules boil off.',
    calm: 20, build() { baseWorld(22, 22, 300, 0.05); world3d(22); W.wall = 'wrap'; W.simPerFrame = 0.25; lattice3(22, 7, (x, y, z) => addMolecule('H2O', x, y, rnd() * 6, 300, z)); } },
  combustion3d: { group: G3D, d3: true, name: 'Hydrogen + oxygen', tool: 'spark', spec: { kind: 'mol', mol: 'H2' },
    hint: '<b>H₂ and O₂ (2:1) at 600 K in a 36 Å cube.</b> Nothing happens until a bond breaks: click with Spark and the radicals (H, O, OH) start chain reactions that make water and heat.',
    build() { baseWorld(36, 36, 600, 0.005); world3d(36); let k = 0; lattice3(36, 6, (x, y, z) => addMolecule(k++ % 3 === 0 ? 'O2' : 'H2', x + (rnd() - 0.5), y + (rnd() - 0.5), rnd() * 6, 600, z + (rnd() - 0.5))); } },
  hydrogen3d: { group: G3D, d3: true, name: 'Hot hydrogen atoms pairing up', tool: 'inspect', spec: { kind: 'atom', Z: 1, A: 1 },
    hint: '<b>200 hydrogen atoms at 1,500 K in a 30 Å cube.</b> Two atoms pair into H₂ only if a third atom or the heat bath takes the 4.5 eV the bond releases. Watch H₂ climb in the Data tab.',
    build() { baseWorld(30, 30, 1500, 0.05); world3d(30); scatter3(200, 28, (x, y, z) => addAtom('H', x, y, { z })); } },
  brine3d: { group: G3D, d3: true, name: 'Salt in water', tool: 'heat', spec: { kind: 'mol', mol: 'H2O' },
    hint: '<b>8 Na⁺ and 8 Cl⁻ among 327 waters at 300 K (22 Å periodic cube).</b> Water turns its oxygen to Na⁺ (about six around each, as in real brine) and its hydrogens to Cl⁻. Lab → View → ionic draws the ion contacts.',
    calm: 20, build() { baseWorld(22, 22, 300, 0.05); world3d(22); W.wall = 'wrap'; W.simPerFrame = 0.25; const on = (v, set) => set.includes(v);
      lattice3(22, 7, (x, y, z, i, j, l) => { // (Na⁺ on the cells {1, 4}³, Cl⁻ on {3, 6}³: eight of each, apart; water everywhere else)
        if ([i, j, l].every(v => on(v, [1, 4]))) addAtom('Na', x, y, { charge: 1, z }); else if ([i, j, l].every(v => on(v, [3, 6]))) addAtom('Cl', x, y, { charge: -1, z });
        else addMolecule('H2O', x, y, rnd() * 6, 300, z); }); } },
  ring3d: { group: G3D, d3: true, name: 'Ring collider', tool: 'inspect', tab: 'lab', spec: { kind: 'pos' },
    hint: '<b>A 3-D collider ring:</b> positrons and electrons circle in opposite directions and meet in the detector. Red: bending magnets; gold: RF cavities; violet: focusing magnets. Beams and energy: Lab tab.',
    build() { baseWorld(150, 130, 300, 0); world3d(80); W.wall = 'open'; setupCollider('ring', 'ee', 2e6); } },
  linac3d: { group: G3D, d3: true, name: 'Linear collider', tool: 'inspect', tab: 'lab', spec: { kind: 'e' },
    hint: '<b>Two 3-D linacs fire electrons and positrons head-on.</b> Gold cavities speed each beam up, violet magnets focus it, and they meet at the collision point.',
    build() { baseWorld(230, 60, 300, 0); world3d(80); W.wall = 'open'; setupCollider('linear', 'ee', 1e6); } },
  rhic3d: { group: G3D, d3: true, name: 'Gold on gold', tool: 'inspect', tab: 'lab', spec: { kind: 'atom', Z: 79, A: 197, bare: true },
    hint: '<b>Gold on gold at 100 GeV per nucleon, as at RHIC, in 3-D.</b> Glancing hits knock nucleons off; full overlaps melt into a quark–gluon plasma that freezes into a spray of hadrons in every direction.',
    build() { baseWorld(150, 130, 300, 0); world3d(80); W.wall = 'open'; setupCollider('ring', 'au197', 'au197', 197 * 100e9); } },
  lep3d: { group: G3D, d3: true, name: 'CERN LEP: the Z factory', tool: 'inspect', tab: 'lab', spec: { kind: 'e' },
    hint: '<b>LEP tuned to the Z boson, in 3-D.</b> Electrons and positrons at 45.6 GeV meet at 91 GeV, the Z’s mass; each Z decays at once into two jets, a lepton pair or unseen neutrinos.',
    build() { baseWorld(230, 60, 300, 0); world3d(80); W.wall = 'open'; setupCollider('linear', 'ee', 45.6e9); } },
  dafne3d: { group: G3D, d3: true, name: 'Frascati DAΦNE: the φ factory', tool: 'inspect', tab: 'lab', spec: { kind: 'e' },
    hint: '<b>DAΦNE (Frascati) tuned to the φ meson, in 3-D.</b> 510 MeV electrons and positrons meet at 1.02 GeV, the φ’s mass; each φ splits into two kaons flying back to back.',
    build() { baseWorld(230, 60, 300, 0); world3d(80); W.wall = 'open'; setupCollider('linear', 'ee', 5.1e8); } },
  fixed3d: { group: G3D, d3: true, name: 'Fixed-target synchrotron', tool: 'inspect', tab: 'lab', spec: SPEC_P,
    hint: '<b>A 3-D synchrotron firing at a target.</b> Protons are sped up to 1.4 GeV, extracted and sent into a tungsten block, where they smash nuclei apart (spallation).',
    build() { baseWorld(150, 130, 300, 0); world3d(80); W.wall = 'open'; setupCollider('fixed', 'p', 'p', 1.4e9); } },
  combustion: { group: 'Chemistry', name: 'Hydrogen + oxygen', tool: 'spark', spec: { kind: 'mol', mol: 'H2' },
    hint: '<b>H₂ and O₂ (2:1) at 600 K.</b> Nothing happens until a bond breaks: Spark or heat a spot, and radicals (H, O, OH) start chain reactions that make water and heat.',
    build() { baseWorld(64, 44, 600, 0.005); let k = 0;
      for (let i = 0; i < 10; i++) for (let j = 0; j < 7; j++) addMolecule(k++ % 3 === 0 ? 'O2' : 'H2', -28.8 + i * 6.4 + (rnd() - 0.5), -19 + j * 6.3 + (rnd() - 0.5), rnd() * 6, 600); } },
  water: { group: 'Chemistry', name: 'Liquid water', tool: 'heat', spec: { kind: 'mol', mol: 'H2O' },
    hint: '<b>80 water molecules at 300 K.</b> Partial charges on O (−) and H (+) make hydrogen bonds (dotted). Heat a spot to evaporate some.',
    build() { baseWorld(40, 30, 300, 0.05); for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) addMolecule('H2O', -15.5 + i * 3.4, -12 + j * 3.4, rnd() * 6, 300); } },
  gallery: { group: 'Chemistry', name: 'Molecule gallery', tool: 'inspect', spec: { kind: 'mol', mol: 'caffeine' },
    hint: '<b>Two dozen molecules from the library.</b> Inspect one to read about it, or open <b>Molecules…</b> for the whole searchable library. The world is flat, so a tetrahedral carbon becomes a cross.',
    build() { baseWorld(86, 56, 300, 0.05);
      const rows = [['H2O', 'CO2', 'NH3', 'CH4', 'O3', 'SF6'], ['ethanol', 'acetic', 'benzene', 'caffeine', 'aspirin', 'glucose'],
        ['coronene', 'adenine', 'thymine', 'glycine', 'urea', 'vitaminC'], ['dopamine', 'serotonin', 'paracetamol', 'nicotine', 'XeF4', 'H2SO4']];
      rows.forEach((r, j) => r.forEach((k, i) => addMolecule(k, -35 + i * 14, 20.5 - j * 13.7, 0, 300))); } },
  salt: { group: 'Chemistry', name: 'Salt crystal', tool: 'heat', spec: { kind: 'atom', Z: 11, A: 23 },
    hint: '<b>A Na⁺Cl⁻ lattice.</b> Coulomb attraction holds it; Born repulsion keeps it from collapsing. Heat it to melt it, or add neutral Na and Cl: an electron jumps from Na to Cl (ionic bonding).',
    build() { baseWorld(50, 36, 300, 0.05); const a = 2.76;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) addAtom((i + j) % 2 ? 'Cl' : 'Na', (i - 3.5) * a, (j - 2.5) * a, { charge: (i + j) % 2 ? -1 : 1 }); } },
  brine: { group: 'Chemistry', name: 'Salt dissolving in water', tool: 'heat', spec: { kind: 'mol', mol: 'H2O' },
    hint: '<b>A salt crystal dropped into water at 300 K.</b> Water pulls ions off the corners and edges one by one, each leaving in a shell of water. Heat speeds it up. (A flat ion has half the water around it, so the ion–water pull is doubled: Physics tab.)',
    build() { baseWorld(52, 52, 300, 0.05); W.wall = 'wrap'; const a = 2.82;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) addAtom((i + j) % 2 ? 'Cl' : 'Na', (i - 2.5) * a, (j - 2.5) * a, { charge: (i + j) % 2 ? -1 : 1 });
      let w = 0; for (let t = 0; t < 20000 && w < 230; t++) { const x = (rnd() - 0.5) * 50, y = (rnd() - 0.5) * 50; if (Math.abs(x) < 10.5 && Math.abs(y) < 10.5) continue; if (spawnClear({ kind: 'mol', mol: 'H2O' }, x, y, 300).length) w++; } } },
  argon: { group: 'Chemistry', name: 'Argon crystal', tool: 'heat', spec: { kind: 'atom', Z: 18, A: 40 },
    hint: '<b>Argon at 40 K.</b> Only weak van der Waals forces hold it, enough to freeze into a close-packed crystal. Real argon melts at 84 K and boils at 87 K.',
    build() { baseWorld(50, 40, 40, 0.05); for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) addAtom('Ar', -17 + i * 3.8 + (j % 2) * 1.9, -11.5 + j * 3.3); } },
  cloud: { group: 'Real labs', name: 'Cloud chamber', tool: 'fire', spec: { kind: 'e' },
    hint: '<b>A cloud chamber.</b> 5.5 MeV α particles (thick, straight) come from the left; 60 keV electrons (bottom) and positrons (top) curl opposite ways in the field. The field is 100,000 T because the chamber is 24 nm across (a real one: 1 T over centimetres). Fire your own with the Fire tool.',
    build() { baseWorld(240, 160, 300, 0); W.wall = 'open'; W.Bz = 1e5; W.cloud = true; W.decayOn = false;
      W.simPerFrame = 4e-4; // (4 attoseconds a frame: an electron near half the speed of light crosses the chamber in about a second)
      W.sources.push({ x: -118, y: 0, ux: 1, uy: 0, spec: { kind: 'atom', Z: 2, A: 4, bare: true }, KE: 5.5e6, rate: 40, acc: 0.5, track: true, jitter: 120 });
      W.sources.push({ x: 0, y: -78, ux: 0, uy: 1, spec: { kind: 'e' }, KE: 6e4, rate: 60, acc: 0.2, track: true, jitter: 160 });
      W.sources.push({ x: 0, y: 78, ux: 0, uy: -1, spec: { kind: 'pos' }, KE: 6e4, rate: 40, acc: 0.7, track: true, jitter: 160 }); } },
  mucf: { group: 'Nuclear', name: 'Muon-catalysed fusion', tool: 'fire', spec: D_SPEC,
    hint: '<b>Muon-catalysed fusion: D₂ and T₂ at 30 K and a slow μ⁻.</b> The muon makes muonic hydrogen, 200× smaller than an atom, pulls d and t so close in dμt that they fuse (⁴He + n + 17.6 MeV), and is usually freed to do it again, until it decays or sticks to the α. Decay sped up ×30,000. It costs more energy to make a muon than it catalyses.',
    build() { baseWorld(56, 40, 30, 0.3); W.warp = 3e4;
      const pair = (A, x, y) => { const th = rnd() * Math.PI, a = addAtom('H', x - 0.37 * Math.cos(th), y - 0.37 * Math.sin(th), { A }), b = addAtom('H', x + 0.37 * Math.cos(th), y + 0.37 * Math.sin(th), { A }); addBond(a, b, 1); };
      scatter(70, 56, 40, (x, y, i) => pair(i % 2 ? 3 : 2, x, y), 3.1);
      OPT.fire.proj = 'mu'; OPT.fire.s = Math.round(100 * (Math.log10(1500) + 2));
      addExo('mu-', -20, 0.2, 1500, 1, 0.01); } },
  grow: { group: 'Chemistry', name: 'Growing a crystal', tool: 'heat', spec: { kind: 'atom', Z: 18, A: 40 },
    hint: '<b>Argon at 160 K, cooling to 40 K over a minute</b> (periodic box). It melts at once; then ordered patches appear, merge and grow until the box is one hexagonal crystal with a few defects.',
    build() { baseWorld(44, 38.1, 160, 0.05); W.wall = 'wrap'; W.simPerFrame = 6;
      for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) if ((i * 11 + j) % 9) addAtom('Ar', -22 + (i + 0.5) * 4 + (j % 2) * 2 + (rnd() - 0.5) * 0.8, -19.05 + (j + 0.5) * 3.464 + (rnd() - 0.5) * 0.8); // (a loose lattice with gaps, already melting at 160 K: no atoms overlap)
      W.ramp = { from: 160, to: 40, dur: 60, t: 0 }; } },
  prism: { group: 'Electrons & light', name: 'Hydrogen light through a prism', tool: 'objects', spec: { kind: 'gamma' },
    hint: '<b>Hydrogen’s four visible lines through a glass prism.</b> Lasers at 656, 486, 434 and 410 nm enter flint glass, which slows violet more than red, so each colour lands at its own place on the screen. Right-click the prism to turn it.',
    build() { baseWorld(120, 90, 300, 0.05);
      objAdd('prism', -7.31, -4.75, 7.31, -11.25); objAdd('screen', 21.48, -45.19, 45.63, -24.20).view = 'where';
      for (const nm of [656.3, 486.1, 434.0, 410.2]) W.lasers.push({ x0: -55, y0: 0, ux: 1, uy: 0, E: PHYS.HC / nm, rate: 6, acc: rnd() }); } },
  flame: { group: 'Electrons & light', name: 'Flame colours', tool: 'heat', spec: { kind: 'atom', Z: 11, A: 23 },
    hint: '<b>Li, Na, K and Cu vapour at 6,000 K.</b> Each emits its own lines: Li crimson 671 nm, Na yellow 589 nm, K lilac 766/404 nm, Cu green 510–522 nm.',
    build() { baseWorld(70, 50, 6000, 0.05); const pts = []; for (const s of ['Li', 'Na', 'K', 'Cu']) for (let i = 0; i < 12; i++) pts.push(s);
      scatter(pts.length, 70, 50, (x, y, i) => addAtom(pts[i], x, y), 4.5); } },
  neon: { group: 'Electrons & light', name: 'Neon discharge', tool: 'place', spec: { kind: 'e' },
    hint: '<b>Neon in a 0.15 V/Å field (periodic walls).</b> Electrons speed up, then excite neon (red-orange flashes) or ionize it: an avalanche, as in a neon sign.',
    build() { baseWorld(120, 40, 300, 0.3); W.wall = 'wrap'; W.Ex = 0.15; UI.E = 0.15;
      scatter(40, 120, 40, (x, y) => addAtom('Ne', x, y), 3.4); scatter(12, 120, 40, (x, y) => spawnSpec({ kind: 'e' }, x, y), 0); } },
  oven: { group: 'Electrons & light', name: 'Glowing oven (black-body light)', tool: 'place', spec: { kind: 'atom', Z: 11, A: 23 },
    hint: '<b>Walls at the Sun’s 5,800 K, glowing.</b> Data → Spectrum follows Planck’s curve (dashed). Turn the bath to 3,000 K and they go orange; to 20,000 K, blue-white (Wien’s law).',
    build() { baseWorld(90, 56, 5800, 0.05); W.glow = true; scatter(10, 90, 56, (x, y) => addAtom('Na', x, y), 6); } },
  emtube: { group: 'Fields', name: 'Thomson\'s e/m tube', tool: 'objects', spec: { kind: 'e' },
    hint: '<b>Thomson’s 1897 experiment.</b> 1 keV electrons are bent between plates 60 V apart; the screen shows where they land. Right-click the plates to change the voltage; add a magnet to straighten them again and get the electron’s charge over mass.',
    build() { baseWorld(150, 80, 300, 0.05); W.wall = 'open';
      objAdd('plates', -20, -5, 20, -5, { V: 60, gap: 10 }); objAdd('screen', 65, -35, 65, 35).view = 'where';
      W.sources.push({ x: -70, y: 0, ux: 1, uy: 0, spec: { kind: 'e' }, KE: 1000, rate: 0.6, acc: 0.9, track: true, jitter: 1 }); } },
  magnet: { group: 'Fields', name: 'Magnetic matter', tool: 'magnet', spec: { kind: 'atom', Z: 26, A: 56 },
    hint: '<b>Iron, oxygen and water beside a 5,000 T magnet.</b> Iron is pulled in hard until past its Curie point (1043 K), O₂ (paramagnetic) less, and water (diamagnetic) is feebly pushed away. Drag the magnet around.',
    build() { baseWorld(70, 46, 300, 0.05);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) addAtom('Fe', -1 + i * 2.6 + (j % 2) * 1.3, -12 + j * 2.25);
      scatter(10, 34, 40, (x, y) => addMolecule('O2', x - 14, y, rnd() * 6), 4);
      scatter(10, 34, 40, (x, y) => addMolecule('H2O', x - 14, y, rnd() * 6), 4);
      W.magnets.push({ x: 24, y: 2, R: 10, B: 5e3 }); } },
  massspec: { group: 'Fields', name: 'Mass spectrometer', tool: 'inspect', spec: SPEC_P,
    hint: '<b>A mass spectrometer:</b> ions through 40 V into a 200,000 T field circle with radius √(2mV/q)/B, sorting by mass over charge. p⁺ lands nearest, ³He²⁺ next; d⁺ and α (both m/q = 2) land together.',
    build() { baseWorld(200, 150, 1, 0); W.Bz = 2e5; W.wall = 'open'; W.simPerFrame = 0.6;
      const src = (spec, KE, ph) => W.sources.push({ x: -85, y: -72, ux: 0, uy: 1, spec, KE, rate: 0.035, acc: ph, track: true });
      src(SPEC_P, 40, 0.9); src(D_SPEC, 40, 0.65); src(SPEC_ALPHA, 80, 0.4); src({ kind: 'atom', Z: 2, A: 3, bare: true }, 80, 0.15); } },
  rhic: { group: 'Accelerators', name: 'Gold on gold: quark–gluon plasma', tool: 'inspect', tab: 'lab', spec: { kind: 'atom', Z: 79, A: 197, bare: true },
    hint: '<b>Gold on gold at 100 GeV per nucleon, as at RHIC.</b> Glancing hits knock nucleons off; overlaps melt into a quark–gluon plasma (shown slowed: it lasts 10⁻²³ s) that freezes into hundreds of hadrons. Lower the energy in the Lab tab to find where the plasma stops forming (about 3 GeV per nucleon).',
    build() { baseWorld(150, 130, 300, 0); W.wall = 'open'; setupCollider('ring', 'au197', 'au197', 197 * 100e9); } },
  ring: { group: 'Accelerators', name: 'Ring collider', tool: 'inspect', spec: { kind: 'pos' },
    hint: '<b>A collider ring.</b> A particle and its antiparticle share one ring going opposite ways; any other pair gets a ring each. Red bending magnets, RF cavities that speed the beams up, and a field that rises with them (a synchrotron). Beams, energy and bunch size: Lab tab.',
    build() { baseWorld(150, 130, 300, 0); W.wall = 'open'; setupCollider('ring', 'ee', 2e6); } },
  fixedt: { group: 'Accelerators', name: 'Fixed-target synchrotron', tool: 'inspect', tab: 'lab', spec: SPEC_P,
    hint: '<b>A synchrotron firing at a target.</b> Protons are sped up to 1.4 GeV (as at CERN’s PS Booster), extracted and sent into a tungsten block, where they smash nuclei apart (spallation).',
    build() { baseWorld(150, 130, 300, 0); W.wall = 'open'; setupCollider('fixed', 'p', 'p', 1.4e9); } },
  linac: { group: 'Accelerators', name: 'Linear collider', tool: 'inspect', spec: { kind: 'e' },
    hint: '<b>Two linacs fire beams head-on.</b> Gold cavities speed them up, violet magnets focus them, and they meet in the middle: e⁺e⁻ annihilate (into new particles above 106 MeV each), p and p̄ burst into pions, D and T fuse. Beams and energy: Lab tab.',
    build() { baseWorld(230, 60, 300, 0); W.wall = 'open'; setupCollider('linear', 'ee', 1e6); } },
  fusion: { group: 'Nuclear', name: 'D–T fusion plasma', tool: 'inspect', spec: D_SPEC,
    hint: '<b>Deuterium and tritium at 150 million K.</b> They tunnel through their repulsion and fuse: a 3.5 MeV α and a 14.1 MeV neutron (dashed), 17.6 MeV in all.',
    build() { baseWorld(60, 40, 1.5e8, 0.05);
      scatter(50, 60, 40, (x, y) => spawnSpec(D_SPEC, x, y), 0); scatter(50, 60, 40, (x, y) => spawnSpec(T_SPEC, x, y), 0);
      scatter(100, 60, 40, (x, y) => spawnSpec({ kind: 'e' }, x, y), 0); } },
  chain: { group: 'Nuclear', name: 'Uranium-235 fission', tool: 'fire', spec: { kind: 'n' },
    hint: '<b>A speck of uranium-235 and a slow neutron.</b> ²³⁵U splits when it absorbs one: about 200 MeV, two fragments and 2–3 neutrons. A speck this small loses nearly every neutron, so no chain reaction. Fire more with the Fire tool.',
    build() { baseWorld(90, 64, 300, 0.05);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) addAtom('U', -12.4 + i * 3.1 + (j % 2) * 1.55, -9.45 + j * 2.7, { A: 235 });
      const n = spawnSpec({ kind: 'n' }, -40, 1.35, 0)[0]; setMotion(n, 0.025, 1, 0);
      OPT.fire.proj = 'n'; OPT.fire.s = Math.round(100 * (Math.log10(0.025) + 2)); } },
  pet: { group: 'Nuclear', name: 'PET tracer (oxygen-15)', tool: 'inspect', spec: { kind: 'mol', mol: 'H2O' },
    hint: '<b>Water labelled with oxygen-15, as for a PET scan.</b> Each β⁺ positron annihilates with an electron into two 511 keV γ rays flying back to back. Decay sped up ×2×10¹³ (2 minutes in 7 s).',
    build() { baseWorld(60, 40, 310, 0.05); W.warp = 2e13; const ox = [];
      for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) { const m = addMolecule('H2O', -24 + i * 5.3, -14 + j * 5.6, rnd() * 6, 310); const o = m.find(a => a.Z === 8); if (o) ox.push(o); }
      for (let k = 0; k < 8 && ox.length; k++) { const o = ox.splice(Math.floor(rnd() * ox.length), 1)[0]; o.N = 7; refresh(o); } } },
  pionbeam: { group: 'Nuclear', name: 'Pion beam into carbon', tool: 'inspect', spec: { kind: 'exo', sp: 'pi-' },
    hint: '<b>200 MeV π⁻ into coronene (flakes of graphite).</b> Most pass through ionizing; some scatter off carbon nuclei, are absorbed, or make more pions; a slowed π⁻ is caught by an atom and breaks its nucleus.',
    build() { baseWorld(70, 40, 300, 0.05); W.wall = 'open'; W.decayOn = true;
      for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) addMolecule('coronene', 2 + i * 13, -12 + j * 12, 0, 300);
      W.sources.push({ x: -34, y: 0, ux: 1, uy: 0, spec: { kind: 'exo', sp: 'pi-' }, KE: 2e8, rate: 0.3, acc: 0.6, jitter: 30 }); } },
  photonuc: { group: 'Nuclear', name: 'γ rays knocking out neutrons', tool: 'inspect', spec: { kind: 'gamma' },
    hint: '<b>13.5 MeV γ rays into lead</b>, at its giant dipole resonance. Most make e⁺e⁻ pairs; about 1 in 100 is absorbed by a nucleus that boils off a neutron: ²⁰⁸Pb(γ,n)²⁰⁷Pb.',
    build() { baseWorld(60, 40, 300, 0.05);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) addAtom('Pb', -6 + i * 3.5 + (j % 2) * 1.75, -14 + j * 3.5, { A: 208 });
      W.sources.push({ x: -29, y: 0, ux: 1, uy: 0, spec: { kind: 'gamma' }, KE: 1.35e7, rate: 2, acc: 0.5, jitter: 26 }); } },
  rutherford: { group: 'Nuclear', name: 'Rutherford\'s gold foil', tool: 'objects', spec: { kind: 'atom', Z: 2, A: 4, bare: true },
    hint: '<b>Geiger and Marsden’s 1909 experiment: 5 MeV α through gold foil.</b> Almost all pass; about 1 in a few thousand bounces back, so the atom’s charge and mass sit in a tiny nucleus. Right-click a screen for its count, the foil to thicken it.',
    build() { baseWorld(170, 120, 300, 0.05);
      objAdd('foil', 0, -25, 0, 25, { Z: 79, layers: 40 });
      objAdd('screen', 75, -55, 75, 55).view = 'where'; objAdd('screen', -70, 55, 70, 55).view = 'where'; objAdd('screen', 70, -55, -70, -55).view = 'where';
      objAdd('screen', -60, 8, -60, 50).view = 'where'; objAdd('screen', -60, -50, -60, -8).view = 'where';
      W.sources.push({ x: -80, y: 0, ux: 1, uy: 0, spec: { kind: 'atom', Z: 2, A: 4, bare: true }, KE: 5e6, rate: 3, acc: 0.9, track: true, jitter: 12 }); } },
  muonium: { group: 'Nuclear', name: 'Muonium in argon', tool: 'inspect', spec: { kind: 'exo', sp: 'mu+' },
    hint: '<b>Slow μ⁺ stopping in argon.</b> About 60% grab an electron and make muonium, hydrogen with a muon for its proton. Each muon decays (2.2 µs, sped up) into a positron and two neutrinos.',
    build() { baseWorld(60, 40, 120, 0.05); W.warp = 1e5;
      scatter(70, 56, 36, (x, y) => addAtom('Ar', x, y), 3.6);
      W.sources.push({ x: -29, y: 0, ux: 1, uy: 0, spec: { kind: 'exo', sp: 'mu+' }, KE: 1500, rate: 0.05, acc: 0.9, jitter: 20 }); } },
  hyperfactory: { group: 'Nuclear', name: 'Hypernucleus factory', tool: 'inspect', spec: { kind: 'exo', sp: 'K-' },
    hint: '<b>Slow K⁻ stopping in carbon (coronene).</b> A captured K⁻ is absorbed by a nucleon (K⁻p → Λπ⁰, K⁻n → Λπ⁻); a few times in a hundred the Λ stays inside: a hypernucleus (¹¹ΛB, ¹¹ΛC …). Particle view (V) shows it.',
    build() { baseWorld(60, 40, 300, 0.05); W.warp = 1e3;
      for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) addMolecule('coronene', 0 + i * 13, -12 + j * 12, 0, 300);
      W.sources.push({ x: -29, y: 0, ux: 1, uy: 0, spec: { kind: 'exo', sp: 'K-' }, KE: 1500, rate: 0.03, acc: 0.9, jitter: 30 }); } },
  antihydrogen: { group: 'Antimatter', name: 'Antihydrogen trap', tool: 'place', spec: SPEC_PBAR,
    hint: '<b>Antiprotons (violet) and positrons (pink) at 300 K, periodic box.</b> A positron caught by an antiproton makes antihydrogen, glowing with hydrogen’s Balmer light, as CERN’s ALPHA compares. Drop in ordinary matter and watch it annihilate.',
    build() { baseWorld(46, 32, 300, 0.05); W.wall = 'wrap';
      scatter(14, 46, 32, (x, y) => spawnSpec(SPEC_PBAR, x, y), 3.5);
      scatter(14, 46, 32, (x, y) => spawnSpec({ kind: 'pos' }, x, y), 0); } },
  annihilation: { group: 'Antimatter', name: 'Antiprotons meet water', tool: 'fire', spec: SPEC_PBAR,
    hint: '<b>A water droplet and a slow antiproton.</b> Captured by an atom, it annihilates in the nucleus: 1.9 GeV leaves as pions and γ rays, nucleons are knocked out, the molecule torn apart. Fire more with the Fire tool.',
    build() { baseWorld(56, 40, 300, 0.05);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) addMolecule('H2O', -6 + i * 3.4, -8.5 + j * 3.4, rnd() * 6, 300);
      const pb = spawnSpec(SPEC_PBAR, -24, 0.4, 0)[0]; setMotion(pb, 4, 1, 0);
      OPT.fire.proj = 'pbar'; OPT.fire.s = 300; } },
  /* (1.39.3 items 113, 114) A dark-matter detector and an axion helioscope. */
  lz: { group: 'Real labs', name: 'LZ: a dark-matter detector', tool: 'inspect', spec: { kind: 'exo', sp: 'wimp' },
    hint: '<b>LZ, a mile under South Dakota: liquid xenon at 165 K, and the "WIMP wind" through it.</b> The Sun carries the Earth through the galaxy’s dark matter at 230 km/s, so hypothetical 40 GeV WIMPs (χ, unseen) stream in from the left. Now and then one knocks a xenon nucleus (a flash, a recoil of a few keV), as often as LZ’s limit on the cross section allows shown 10²³ times more often; the Data tab counts the recoils against what the cross section expects. The few ⁸⁵Kr atoms (sped-up decays) are the background: their β electrons are electron recoils, which the real detector tells apart from nuclear ones by the ratio of light to charge.',
    build() { baseWorld(150, 84, 165, 0.02); W.wall = 'open'; W.decayOn = true; W.warp = 5e19; W.simPerFrame = 0.1;
      let k = 0;
      for (let i = 0; i < 25; i++) for (let j = 0; j < 16; j++) { const x = -50 + i * 4.4 + (j % 2) * 2.2 + (rnd() - 0.5) * 0.6, y = -33 + j * 4.4 + (rnd() - 0.5) * 0.6; if (k++ % 80 === 37) addAtom('Kr', x, y, { A: 85 }); else addAtom('Xe', x, y, { A: 131 }); }
      for (const [x0, y0, x1, y1] of [[-54, -37, 62, -37], [62, -37, 62, 37], [62, 37, -54, 37], [-54, 37, -54, -37]]) objAdd('wall', x0, y0, x1, y1); // (the tank: the xenon stays in, the WIMPs pass through its walls)
      W.dark = { kind: 'wimp', kr0: W.parts.filter(p => p.Z === 36).length };
      W.sources.push({ x: -72, y: 0, ux: 1, uy: 0, spec: { kind: 'exo', sp: 'wimp' }, KE: 0.5 * XP.wimp.m / PHYS.AMU_MEV * (2.3e5 * 1e10 * PHYS.TU_S) ** 2, rate: 0.35, acc: 0.5, jitter: 70 }); } },
  cast: { group: 'Real labs', name: 'CERN CAST: axions from the Sun', tool: 'inspect', spec: { kind: 'exo', sp: 'axion' },
    hint: '<b>CAST, an LHC test magnet aimed at the Sun: 9 T over its length.</b> Hypothetical axions (a, unseen) made in the Sun’s core stream in from the left at a few keV; in the field each can turn into an X-ray photon of the same energy (the Primakoff effect), with a chance sin²(gBL/2) that grows along the magnet. The screen at the end catches the photons; the Data tab counts them against that chance. The coupling g is shown 10¹⁷ times CAST’s limit, so the 200 Å magnet does what a real one would need far more than the Sun’s distance for.',
    build() { baseWorld(240, 70, 300, 0); W.wall = 'open'; W.decayOn = false; W.Bz = 9; W.simPerFrame = 4e-5;
      objAdd('screen', 100, -30, 100, 30).view = 'where';
      W.dark = { kind: 'axion', B: 9, L: 200 };
      W.sources.push({ x: -100, y: 0, ux: 1, uy: 0, spec: { kind: 'exo', sp: 'axion' }, KE: 4.2e3, rate: 2000, acc: 0.5, jitter: 40 }); } },
  isolde: { group: 'Real labs', name: 'CERN ISOLDE: rare isotopes', tool: 'inspect', spec: SPEC_P,
    hint: '<b>ISOLDE, CERN’s isotope factory: 1.4 GeV protons into uranium at 2,000 °C.</b> Each hit shatters a nucleus (spallation, fragmentation, fission) into rare isotopes, listed in the Data tab. Hits are made far more frequent here than in real uranium, so you can watch them.',
    build() { baseWorld(130, 64, 2273, 0.05);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) addAtom('U', 22 + (i - 3) * 2.9 + (j % 2) * 1.45, (j - 4) * 2.52, { A: 238 });
      W.sources.push({ x: -62, y: 0, ux: 1, uy: 0, spec: SPEC_P, KE: 1.4e9, rate: 0.04, acc: 0.8, track: true, jitter: 26 }); } },
  sns: { group: 'Real labs', name: 'Oak Ridge SNS: spallation neutrons', tool: 'inspect', spec: { kind: 'n' },
    hint: '<b>The Spallation Neutron Source: 1 GeV protons into liquid mercury.</b> Each hit knocks a spray of neutrons (dashed) out of a nucleus; the real target frees about 20 a proton, for instruments that see light atoms and magnetism. Hits are made far more frequent here.',
    build() { baseWorld(130, 64, 330, 0.05);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) addAtom('Hg', 20 + (i - 3.5) * 3.0 + (j % 2) * 1.5, (j - 4) * 2.6, { A: 202 });
      W.sources.push({ x: -62, y: 0, ux: 1, uy: 0, spec: SPEC_P, KE: 1e9, rate: 0.04, acc: 0.8, track: true, jitter: 22 }); } },
  nif: { group: 'Real labs', name: 'Livermore NIF: fusion ignition', tool: 'inspect', spec: D_SPEC,
    hint: '<b>The National Ignition Facility’s capsule imploding.</b> X-rays blast off the diamond skin, driving D–T fuel inward at 400 km/s onto a 100 million K core; each fusion gives a 3.5 MeV α and a 14.1 MeV neutron. Shown 75× slower than other setups: press + to speed it up.',
    build() { baseWorld(76, 60, 1e8, 0); W.simPerFrame = 0.02; // (slow motion: the implosion is over in a few femtoseconds)
      const ring = (n, r0, r1, fn) => { for (let k = 0; k < n; k++) { const r = r0 + (r1 - r0) * rnd(), t = 2 * Math.PI * (k + rnd() * 0.6) / n; fn(r * Math.cos(t), r * Math.sin(t), -Math.cos(t), -Math.sin(t)); } };
      const v = 4e5 / 2.998e8, inward = (p, ux, uy) => { if (p) setMotion(p, 0.5 * p.m * AMU_EV * v * v, ux, uy); }; // 400 km/s, as a fraction of c
      ring(22, 0.5, 5, (x, y) => spawnSpec(D_SPEC, x, y, 1e8)); ring(22, 0.5, 5, (x, y) => spawnSpec(T_SPEC, x, y, 1e8)); // the hot spot
      ring(44, 0.5, 5.5, (x, y) => spawnSpec({ kind: 'e' }, x, y, 1e8));
      ring(26, 7.5, 10.5, (x, y, ux, uy) => inward(spawnSpec(D_SPEC, x, y, 3e5)[0], ux, uy)); ring(26, 7.5, 10.5, (x, y, ux, uy) => inward(spawnSpec(T_SPEC, x, y, 3e5)[0], ux, uy)); // the dense fuel
      ring(52, 7, 11, (x, y) => spawnSpec({ kind: 'e' }, x, y, 3e5));
      ring(28, 12.5, 14.5, (x, y, ux, uy) => inward(addAtom('C', x, y, { T: 300 }), ux, uy)); } }, // what is left of the diamond skin
  dafne: { group: 'Real labs', name: 'Frascati DAΦNE: the φ factory', tool: 'inspect', spec: { kind: 'e' },
    hint: '<b>DAΦNE (Frascati), tuned to the φ meson.</b> 510 MeV electrons and positrons meet at 1.02 GeV, the φ’s mass; each φ splits into K⁺K⁻ (49%), K⁰ʟK⁰s (34%) or three pions. Two linacs stand in for its 98 m rings.',
    build() { baseWorld(230, 60, 300, 0); W.wall = 'open'; setupCollider('linear', 'ee', 5.1e8); } },
  lep: { group: 'Real labs', name: 'CERN LEP: the Z factory', tool: 'inspect', spec: { kind: 'e' }, // (W and Z bosons, 1.27)
    hint: '<b>LEP (CERN, 1989–2000), tuned to the Z boson.</b> 45.6 GeV electrons and positrons meet at 91 GeV; each Z decays at once into two jets (70%), a lepton pair, or unseen neutrinos (20%), which is how LEP counted three neutrino kinds. Scan the Z peak from the Lab tab; above 80.4 GeV each, W⁺W⁻ pairs appear. Two linacs stand in for its 27 km ring.',
    build() { baseWorld(230, 60, 300, 0); W.wall = 'open'; setupCollider('linear', 'ee', 45.6e9); } },
  useries: { group: 'Nuclear', name: 'Uranium-238 decay chain', tool: 'inspect', spec: { kind: 'atom', Z: 92, A: 238 },
    hint: '<b>Six uranium-238 atoms, decay sped up ×3×10²⁸.</b> ²³⁸U runs through 14 α and β⁻ decays to stable lead-206; the Log lists each step. Lower the speed-up (Lab › Time) to catch the short-lived ones.',
    build() { baseWorld(60, 40, 300, 0.05); W.warp = 3e28; scatter(6, 60, 40, (x, y) => addAtom('U', x, y, { A: 238 }), 8); } },
  flashbyte: { group: 'Electronics', name: 'Flash memory: one byte', tool: 'inspect', tab: 'lab', spec: { kind: 'mol', mol: 'flashcell' },
    hint: '<b>One byte of flash memory.</b> Type a character under Lab › Chips and press Write: each cell is erased to 1, then 15 V pushes electrons through 7 nm of oxide onto the floating gates of the 0 bits, where they stay with the power off. Click a bit to flip it.',
    build() { baseWorld(250, 96, 300, 0.5); for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) addMolecule('flashcell', -90 + 60 * c, 21 - 42 * r, 0, 300); } },
  ringosc: { group: 'Electronics', name: 'Ring oscillator: a clock from 3 NOT gates', tool: 'inspect', tab: 'lab', spec: { kind: 'mol', mol: 'inverter' },
    hint: '<b>A ring oscillator: three NOT gates in a loop.</b> An odd loop never settles, so it ticks on its own, a few picoseconds a gate (frequency in the Lab tab). Heat it and the clock slows.',
    build() { baseWorld(280, 110, 300, 0.5); const g = [-85, 0, 85].map(x => { addMolecule('inverter', x, -8, 0, 300); return W.chips[W.chips.length - 1]; }); g.forEach((c, i) => { c.label = `Gate ${i + 1}`; c.inFrom = g[(i + 2) % 3]; }); } },
  notchain: { group: 'Electronics', name: 'NOT-gate chain: a signal on its way', tool: 'inspect', tab: 'lab', spec: { kind: 'mol', mol: 'inverter' },
    hint: '<b>Four NOT gates in a row.</b> Flip gate 1’s input in the Lab tab and watch the change ripple down, a couple of picoseconds a gate: the delay that limits a chip’s speed.',
    build() { baseWorld(340, 100, 300, 0.5); const g = [-120, -40, 40, 120].map(x => { addMolecule('inverter', x, -8, 0, 300); return W.chips[W.chips.length - 1]; }); g.forEach((c, i) => { c.label = `Gate ${i + 1}`; if (i) c.inFrom = g[i - 1]; }); } },
  seu: { group: 'Electronics', name: 'Cosmic rays vs memory: bit flips', tool: 'fire', tab: 'lab', spec: { kind: 'atom', Z: 26, A: 56, bare: true },
    hint: '<b>An SRAM cell holding 1 under cosmic rays.</b> Each fast nucleus frees one electron–hole pair per 3.6 eV it loses. A proton frees too few to matter; an oxygen nucleus can flip the bit (a single-event upset). Write it back from the Lab tab, or fire your own.',
    build() { baseWorld(260, 140, 300, 2); W.wall = 'open'; // (open walls: what the rain knocks loose leaves)
      addMolecule('sramcell', 0, -12, 0, 300); const c = W.chips[W.chips.length - 1]; c.v.q = CHIP.VDD; c.v.qb = 0;
      W.sources.push({ x: 0, y: 66, ux: 0, uy: -1, spec: SPEC_P, KE: 2e6, rate: 0.006, acc: 0.5, track: true, jitter: 200 }); // (2 MeV: below silicon's Coulomb barrier, so no nuclear reactions)
      W.sources.push({ x: 0, y: 66, ux: 0, uy: -1, spec: { kind: 'atom', Z: 8, A: 16, bare: true }, KE: 3.2e7, rate: 0.002, acc: 0.6, track: true, jitter: 190 });
      OPT.fire.proj = 'sel'; OPT.fire.s = 1000; } },
  crt: { group: 'Electronics', name: 'Electron gun: an old TV screen', tool: 'magnet', spec: { kind: 'e' },
    hint: '<b>A cathode-ray tube.</b> 1 keV electrons hit a zinc screen that glows blue where they land. Drag or flip the magnet to steer the spot (the Lorentz force).',
    build() { baseWorld(220, 110, 300, 0.2); W.wall = 'open';
      for (let i = 0; i < 3; i++) for (let j = 0; j < 32; j++) addAtom('Zn', 90 + i * 2.3, (j - 15.5) * 2.65 + (i % 2) * 1.33);
      W.magnets.push({ x: -25, y: 0, R: 30, B: 2500 });
      W.sources.push({ x: -105, y: 0, ux: 1, uy: 0, spec: { kind: 'e' }, KE: 1000, rate: 0.3, acc: 0.5, track: true, jitter: 1 }); } },
  hotchip: { group: 'Electronics', name: 'Hot chip: leaks, fails, melts', tool: 'heat', tab: 'lab', spec: { kind: 'mol', mol: 'inverter' },
    hint: '<b>A NOT gate and the Heat tool.</b> Heat the gate and watch the Lab tab: the off transistor leaks, the supply current climbs a thousandfold by 600 K and the output sags; past 1,687 K the silicon melts.',
    build() { baseWorld(160, 80, 300, 0.3); addMolecule('inverter', 0, -4, 0, 300); OPT.heat.mode = 'heat'; OPT.heat.s = 300; OPT.heat.R = 50; } },
};
/* Challenges: a goal, a starting world and a hint at how; each is a setup in the "Challenges" group, checked as the panels
   refresh. Done ones are remembered in this browser (✓ in the list). */
function chNamed(name) { let n = 0; for (const [, e] of speciesCounts()) if (e.name === name) n += e.n; return n; }
const CHALLENGES = [
  { id: 'water', name: 'Make water', tool: 'spark', goal: 'Turn hydrogen and oxygen into at least 3 water molecules.', how: 'Nothing happens until a bond breaks: click with the Spark tool (or heat a spot). The radicals it makes (H, O, OH) start the chain reactions.',
    build() { PRESETS.combustion.build(); }, done: () => chNamed('Water') >= 3 },
  { id: 'salt', name: 'Make salt', tool: 'heat', goal: 'Get at least 4 sodium ions (Na⁺) and 4 chloride ions (Cl⁻).', how: 'Sodium gives its outer electron to chlorine readily, once the Cl₂ molecules are broken and the atoms meet. Warm them up.',
    build() { baseWorld(46, 34, 300, 0.05); scatter(8, 46, 34, (x, y) => addAtom('Na', x, y), 4); scatter(4, 46, 34, (x, y) => addMolecule('Cl2', x, y, rnd() * 6), 4); },
    done: () => { let a = 0, b = 0; for (const p of W.parts) if (!p.dead && p.k === NUC) { if (p.Z === 11 && p.q >= 0.5) a++; else if (p.Z === 17 && p.q <= -0.5) b++; } return a >= 4 && b >= 4; } },
  { id: 'plasma', name: 'Make a plasma', tool: 'light', goal: 'Ionize at least half of the neon atoms.', how: 'Neon holds its electrons tightly (21.6 eV for the first). Heat it to tens of thousands of kelvin, shine hard ultraviolet with the Light tool, or add a few electrons and an electric field.',
    build() { baseWorld(80, 40, 300, 0.05); scatter(30, 80, 40, (x, y) => addAtom('Ne', x, y), 3.5); }, done: () => measure().ionFrac >= 0.5 },
  { id: 'fuse', name: 'Fuse deuterium', tool: 'fire', goal: 'Make two deuterium nuclei fuse.', how: 'They repel each other until they nearly touch. Heat the gas to around 10⁸ K, or fire deuterons at it with the Fire tool at tens of keV.',
    build() { baseWorld(40, 30, 300, 0.05); scatter(16, 40, 30, (x, y) => addAtom('H', x, y, { A: 2 }), 3); OPT.fire.proj = 'sel'; OPT.fire.s = 650; }, spec: { kind: 'atom', Z: 1, A: 2, bare: true }, done: () => W.count.fusion >= 1 },
  { id: 'split', name: 'Split uranium', tool: 'fire', goal: 'Make a uranium-235 nucleus split in two.', how: 'Fire a neutron (Fire tool) at a uranium atom. A slow one — a fraction of an eV — is far likelier to be captured than a fast one.',
    build() { baseWorld(60, 40, 300, 0.05); scatter(6, 50, 30, (x, y) => addAtom('U', x, y, { A: 235 }), 8); OPT.fire.proj = 'n'; OPT.fire.s = Math.round(100 * (Math.log10(0.025) + 2)); }, done: () => W.count.fission >= 1 },
  { id: 'antiH', name: 'Make antihydrogen', tool: 'place', goal: 'Get a positron to bind to an antiproton: one atom of antihydrogen.', how: 'The antiprotons are in the box; the positrons are yours to bring. With the Place tool (e⁺ is chosen), put one close to an antiproton and let it be caught.',
    // (it began with the positrons in the box too, and they were caught in the first step, so it was done before the player
    // did anything, bug B12, 1.30: in this game a slow lepton near an ion is caught far sooner than radiative capture in nature)
    build() { baseWorld(40, 30, 2000, 0.005); W.wall = 'wrap'; scatter(6, 40, 30, (x, y) => spawnSpec(SPEC_PBAR, x, y), 4); },
    spec: { kind: 'pos' },
    done: () => W.parts.some(p => !p.dead && p.anti && p.k === NUC && p.Z === 1 && p.ne >= 1) },
  { id: 'uv', name: 'Ultraviolet glow', tool: 'place', goal: 'Make the glowing walls give off most of their light in the ultraviolet.', how: 'Wien’s law: the peak of a black body’s light is at 2.9 mm·K ÷ T. Turn the heat bath up until it passes 380 nm, and watch Data → Spectrum.',
    build() { baseWorld(80, 56, 1500, 0.05); W.glow = true; }, done: () => W.glow && W.wall === 'reflect' && 2.8977719e6 / W.T < 380 },
  { id: 'ring', name: 'Build a clock', tool: 'inspect', tab: 'lab', goal: 'Make the three NOT gates tick: an oscillator.', how: 'In the Lab tab, wire each gate’s input to the output of the one before it, round in a loop. An odd number of NOT gates in a loop can never settle.',
    build() { baseWorld(300, 110, 300, 0.5); [-90, 0, 90].forEach(x => addMolecule('inverter', x, -8, 0, 300)); }, done: () => W.chips.some(c => c.key === 'inverter' && c.per > 0) },
  { id: 'flip', name: 'Flip a bit', tool: 'fire', tab: 'lab', goal: 'Flip the bit an SRAM cell holds with a single particle.', how: 'Fire heavy, slow-ish nuclei through the cell (Fire tool: an α particle or heavier, a few MeV). The charge they free along their track must outweigh the node’s.',
    build() { baseWorld(200, 120, 300, 2); W.wall = 'open'; addMolecule('sramcell', 0, -12, 0, 300); const c = W.chips[W.chips.length - 1]; c.v.q = CHIP.VDD; c.v.qb = 0; OPT.fire.proj = 'a'; OPT.fire.s = 870; },
    done: () => W.chips.some(c => c.key === 'sramcell' && c.flips > 0) },
  { id: 'letter', name: 'Write a letter', tool: 'inspect', tab: 'lab', goal: 'Store the letter A in the flash byte.', how: 'In the Lab tab, type into the flash memory panel, or flip the bits one by one: A is 01000001.',
    build() { PRESETS.flashbyte.build(); }, done: () => { const M = flashMemory(); if (M.cells.length < 8 || memBusy()) return false; const d = memDecode(M.cells.map(c => (c.broken ? null : flashStored(c)))); return !!d[0] && d[0].ch === 'A'; } },
  { id: 'melt', name: 'Melt a chip', tool: 'heat', tab: 'lab', goal: 'Heat a NOT gate until it stops working because it melted.', how: 'Silicon melts at 1,687 K. Watch the gate leak first, then fail. Hold the Heat tool on it.',
    build() { PRESETS.hotchip.build(); }, done: () => W.chips.some(c => c.broken && /melted/.test(c.msg)) },
  // (1.29 item 63: three on the new physics; each turns on the Realistic-particles switch it needs, and says so)
  { id: 'pn', name: 'Make protonium', tool: 'fire', goal: 'Catch an antiproton in hydrogen, so that the antiproton and a proton go round each other.', how: 'This challenge turns on Settings → Experimental → Realistic particles → Exotic atoms. An antiproton is caught only once it has slowed below about 2 keV: fire one (Fire tool, p̄) slowly into the hydrogen, a few hundred eV.',
    build() { chSwitch('rpExo', 'exo'); baseWorld(50, 34, 300, 0.05); scatter(14, 50, 34, (x, y) => addMolecule('H2', x, y, rnd() * 6), 4); OPT.fire.proj = 'pbar'; OPT.fire.s = Math.round(100 * (Math.log10(300) + 2)); }, done: () => (W.count.pn || 0) >= 1 },
  { id: 'eaq', name: 'Dissolve an electron', tool: 'fire', goal: 'Make a hydrated electron: a free electron held by the water round it, e⁻(aq).', how: 'This challenge turns on Settings → Experimental → Realistic particles → Hydrated electrons. Fire electrons (Fire tool, e⁻) into the water at a few tens of eV: one that slows down among water molecules, away from the ions it made, settles in.',
    build() { chSwitch('rpAq', 'aq'); PRESETS.water.build(); OPT.fire.proj = 'e'; OPT.fire.s = Math.round(100 * (Math.log10(30) + 2)); }, done: () => W.exo.some(o => !o.dead && o.sp === 'eaq') },
  { id: 'dstar', name: 'Make a hexaquark', tool: 'fire', goal: 'Make the d*(2380): six quarks in one particle, for a moment.', how: 'It shows up when a neutron hits a proton with about 2,380 MeV between them in their own frame: fire neutrons (Fire tool, n) at about 1.14 GeV along a row of the protons. About one collision in fifteen makes one: keep firing (and load the challenge again if the protons run out).',
    build() { baseWorld(60, 40, 300, 0.05); W.decayOn = true; for (let i = 0; i < 80; i++) addNuc(1, 0, 0, -27 + (i % 10) * 6, -21 + Math.floor(i / 10) * 6); OPT.fire.proj = 'n'; OPT.fire.s = Math.round(100 * (Math.log10(1.14e9) + 2)); }, done: () => (W.count.dstar || 0) >= 1 },
];
/* A challenge's switch turned on: through Settings in the page (kept, shown), straight on RP where there is no page. */
function chSwitch(k, rp) { try { setSetting(k, true); } catch (e) { SET[k] = true; RP[rp] = true; } }
const CH = { done: new Set(String(store('challenges') || '').split(',').filter(Boolean)), cur: null, won: false };
for (const c of CHALLENGES) {
  PRESETS['ch_' + c.id] = { group: 'Challenges', get name() { return (CH.done.has(c.id) ? '✓ ' : '') + c.name; }, tool: c.tool, tab: c.tab, spec: c.spec || SPEC_P,
    get hint() { return `<b>Challenge ${CHALLENGES.indexOf(c) + 1} of ${CHALLENGES.length}: ${esc(c.goal)}</b> ${esc(c.how)}${CH.done.has(c.id) ? ' <i>(done before)</i>' : ''}`; },
    build() { c.build(); CH.cur = c; CH.won = false; } };
}
function challengeTick() {
  const c = CH.cur;
  if (!c || UI.preset !== 'ch_' + c.id || CH.won) return;
  let ok; try { ok = !!c.done(); } catch (e) { ok = false; }
  if (!ok) return;
  CH.won = true; CH.done.add(c.id); store('challenges', [...CH.done].join(','));
  const n = CH.done.size;
  log('tool', `Challenge complete: ${c.name}! (${n} of ${CHALLENGES.length} done)`);
  $('hintText').innerHTML = `<b>✓ Challenge complete: ${esc(c.name)}!</b> ${n < CHALLENGES.length ? `${n} of ${CHALLENGES.length} done; the next ones are in the setup list under Challenges.` : 'That was the last one: all done.'}`;
  $('hint').hidden = false; $('hint').classList.add('won');
  const v = $('preset').value; buildPresetSelect(); $('preset').value = v;
}
function buildPresetSelect() {
  const groups = {};
  for (const [k, p] of Object.entries(PRESETS)) if (!!p.d3 === !!W.d3) (groups[p.group] = groups[p.group] || []).push([k, p.name]); // (the 3-D lab's setups only in 3-D, the flat ones only outside it)
  $('preset').innerHTML = `<optgroup label="Mine"><option value="__mine">My experiments…</option></optgroup>` + Object.entries(groups).map(([g, items]) => `<optgroup label="${esc(g)}">${items.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</optgroup>`).join('');
  $('preset').onchange = (e) => { if (e.target.value === '__mine') { syncPresetSelect(); e.target.blur(); openMine(); return; } undoMark('Load a setup'); loadPreset(e.target.value); e.target.blur(); };
}
/* ------------------------------------------------------------------ the 3-D lab (stage 3)
   A mode of its own, chosen in the main menu (3-D lab): its setups are those marked d3 (the group G3D), and while a
   3-D world is open the setup list shows only them, with a 3-D Preview label beside it; the main menu (2-D) goes back
   to the flat game (the Leave button went in 1.23.2, asked for by the owner). What does not work in 3-D yet is hidden or disabled with a note: the Objects tool,
   antimatter in the particle menus, Ask Claude for a setup. Since 1.24 the Magnet and Light tools, fields, the box's size, light, neutrinos, positrons, unstable
   particles and the rest of the Experimental tab work in 3-D; since 1.25 the unstable particles' captures and hits on
   nuclei too (muonic atoms, muonium and hypernuclei in the particle menus), and nuclear reactions (decay, neutrons in
   the menus, fission, fusion, fast nuclei, the giant dipole resonance). The mode follows the world (W.d3): a setup or a
   saved world sets it. Continuous bond orders work in 3-D since 1.25. */
const NOT_3D = 'Not in 3-D yet';
const not3d = () => 'not in 3-D yet'; // (in a sentence: NOT_3D.toLowerCase() gave "not in 3-d yet", 1.26 sweep)
const TOOLS_NO3D = new Set(['objects']); // (the Magnet and Light tools work in 3-D since 1.24)
const MODE3 = { on: null, last2d: null };
function is3dPreset(k) { return !!(PRESETS[k] && PRESETS[k].d3); }
/* What can be put in a 3-D world: atoms and ions (antimatter too since 1.29 item 57), molecules of the 3-D library (molFits: not the flat
   tiny objects; the 3-D ones, 1.23.2), and free electrons. */
function spec3dOK(s) {
  if (!s) return false;
  if (s.kind === 'mol') return molFits(MOLECULES[s.mol], true);
  if (s.kind === 'atom') return true;
  if (s.kind === 'exo') return !!XP[s.sp]; // (unstable particles since 1.24; muonic atoms, muonium and hypernuclei since 1.25)
  return s.kind === 'e' || s.kind === 'pos' || s.kind === 'gamma' || s.kind === 'nu' || s.kind === 'n' || s.kind === 'pbar' || s.kind === 'nbar'; // (p̄ and n̄ since 1.29 item 57; light since 1.24; positrons and neutrinos since 1.24; neutrons since 1.25)
}
const NO3D_CTL = ['bAskSetup']; // (single controls; the box-size slider, fields, magnets and the ultra-realistic mode work in 3-D since 1.24)
const NO3D_BTN = []; // (single choices off in 3-D: none since 1.25, when continuous bond orders from the positions came to 3-D; the rest of the Experimental tab works in 3-D since 1.24)
function mode3dSync() {
  const on = !!W.d3, changed = on !== MODE3.on;
  MODE3.on = on;
  document.body.classList.toggle('d3', on);
  if (changed && $('preset')) buildPresetSelect();
  if ($('preset')) syncPresetSelect();
  for (const b of document.querySelectorAll('#tools .tool')) {
    const t = TOOLS.find(x => x.id === b.dataset.tool), off = on && TOOLS_NO3D.has(t.id);
    b.classList.toggle('no3d', off); b.setAttribute('aria-disabled', off ? 'true' : 'false');
    b.title = off ? `${t.name}: ${NOT_3D}` : `${t.name} (${toolKey(t)}) — ${t.help}`;
    const kb = b.querySelector('kbd'); if (kb) kb.textContent = toolKey(t); // (3-D: Spark and Erase on Z and X, their letters fly the camera, 1.23.2)
  }
  for (const id of NO3D_CTL) { const el = $(id); if (!el) continue; if (el.dataset.t0 === undefined) el.dataset.t0 = el.title || ''; el.disabled = on; el.title = on ? NOT_3D : el.dataset.t0; }
  for (const sel of NO3D_BTN) for (const b of document.querySelectorAll(sel)) { if (b.dataset.t0 === undefined) b.dataset.t0 = b.title || ''; b.disabled = on; b.title = on ? NOT_3D : b.dataset.t0; }
  if (changed && typeof SET !== 'undefined' && UI.started) boSet(SET.bo); // (the bond orders' setting applied to the new world, 1.24; in 3-D too since 1.25)
  for (const id of ['fields3dNote', 'box3dNote', 'set3dNote']) { const el = $(id); if (el) el.hidden = !on; }
  if (changed && typeof setModeSync === 'function') setModeSync(); // (Settings follows the mode: its costs, words and pictures, 1.25)
  const lv = $('tag3d'); if (lv) lv.hidden = !on; // (the Preview label; the Leave button went in 1.23.2: the main menu leads out)
  if (on && TOOLS_NO3D.has(UI.tool)) setTool('inspect');
  if (changed && $('palette')) buildPalette();
}
/* A setup that starts far from settled (liquids put down on a lattice, whose molecules then find their hydrogen bonds
   and give off their energy as heat) starts with a strong bath (relaxing in 10 fs), back to its own after P.calm tu. */
function calmTick() {
  const c = UI.calm; if (!c) return;
  if (W.gamma !== c.set) { UI.calm = null; return; } // (the bath changed by hand: that is the bath now)
  if (W.t >= c.until) { W.gamma = c.g; UI.calm = null; syncLab(); }
}
/* On a small chamber (a phone, a short window) the setup's note shows its first two lines; a tap opens the rest (0.69). */
function hintFit() { const st = document.querySelector('.stage'), h = $('hint'); if (!st || !h) return; h.classList.toggle('short', st.clientHeight < 460 || st.clientWidth < 520); h.classList.remove('open'); }
function loadPreset(key) {
  if (!REW.restoring) { rewClear(); grClear(); if (R.measure) R.measure.length = 0; for (const k in PAIRS.h) { PAIRS.h[k].fill(0); PAIRS.ls[k].fill(0); } PAIRS.n = 0; PAIRS.ev.clear(); } // (a new world: its own past)
  NARR.pend = null; // (nothing from the world before is told about this one)
  { const ex = $('dExplain'); if (ex) { if (EXPLAIN.busy && EXPLAIN.ctl) EXPLAIN.ctl.abort(); ex.textContent = ''; ex.hidden = true; ex.classList.remove('bad'); } // (Explain what's happening: the last world's explanation goes with it, 1.33.2, the owner)
    NARR.cur = ''; NARR.until = 0; NARR.last.clear(); const nb = $('narr'); if (nb) nb.hidden = true; } // (and the narrator's caption)
  const P = PRESETS[key] || PRESETS.soup;
  UI.preset = key in PRESETS ? key : 'soup';
  $('preset').value = UI.preset;
  presetRecent(UI.preset); // (1.32 item 79)
  R.sel = null; R.selX = null; R.hover = null; R.follow = null; UI.drag = null; W.grab = null; R.msel.clear(); R.oSel.clear();
  P.build(); ultraHold();
  if (!P.d3) MODE3.last2d = UI.preset;
  UI.calm = null; if (P.calm) { UI.calm = { g: W.gamma, set: 1, until: W.t + P.calm }; W.gamma = 1; } // (a strong bath while it settles: calmTick)
  mode3dSync();
  settleOverlaps();
  UI.baseSpf = W.baseSpf = W.simPerFrame; UI.ach = 1; UI.capped = false;
  W.hist = { t: [], T: [], bath: [] };
  syncCollider(); syncSlowmo();
  UI.spec = P.spec;
  if (!QUICK.some(q => q !== 'sep' && sameSpec(q.spec, P.spec))) UI.customSpec = P.spec;
  buildPalette();
  setTool(P.tool);
  fitView();
  syncLab(); syncSpeed();
  if (P.tab) showTab(P.tab);
  $('hintText').innerHTML = P.hint; $('hint').classList.remove('won'); if (!key.startsWith('ch_')) CH.cur = null;
  $('hint').hidden = !SET.tips; hintFit();
  store('preset', UI.preset);
  if (SET.startPaused && !UI.menu && !REW.restoring && UI.started && !window.AF_NO_PAUSE) { setRunning(false); UI.readyStart = true; } // (0.67: a setup waits at its start, so what happens first is seen)
  pausedText();
  log('tool', `Setup loaded: ${P.name}`);
  renderInspect();
  UI.lastLogSeq = -1;
}

/* ------------------------------------------------------------------ readouts & periodic panel refresh */
/* ------------------------------------------------------------------ chips (chips.js): their controls, in the Lab tab */
const CHIP_UI = { sig: '', text: 'A', err: '' };
function chipName(c) { return c.label || `${CHIP_NAMES[c.key].split(' (')[0]} ${W.chips.filter(x => x.key === c.key).indexOf(c) + 1}`; }
function chipPanelHTML(ch) {
  let h = `<div class="chipbox" data-chip="${ch.id}"><div class="row"><b>${esc(ch.label ? `${ch.label}: ${CHIP_NAMES[ch.key]}` : CHIP_NAMES[ch.key])}</b><span class="val" data-r="T"></span></div>`;
  if (ch.broken) return h + `<p class="note bad">${esc(ch.msg)}</p></div>`;
  if (ch.key === 'transistor') {
    h += `<div class="row"><span>Gate voltage</span><span class="val" data-r="g"></span></div><input type="range" data-k="g" min="0" max="100" value="${Math.round(ch.v.g * 100)}" aria-label="Gate voltage">`;
    h += `<div class="row"><span>Drain voltage</span><span class="val" data-r="d"></span></div><input type="range" data-k="d" min="0" max="100" value="${Math.round(ch.v.d * 100)}" aria-label="Drain voltage">`;
  } else if (ch.key === 'inverter') {
    const others = W.chips.filter(c => c.key === 'inverter' && !c.broken);
    h += ch.inFrom ? `<p class="note">Its input is wired to ${esc(ch.inFrom.label || 'another gate')}’s output.</p>` : `<div class="seg" data-k="in" role="group" aria-label="Input"><button data-v="0">Input 0</button><button data-v="1">Input 1</button></div>`;
    if (others.length > 1 || ch.inFrom) h += `<div class="row"><span>Input wired to</span><select class="select" data-k="wire" aria-label="Wire this gate's input to a gate's output"><option value="">nothing (set by hand)</option>${others.map(c => `<option value="${c.id}"${ch.inFrom === c ? ' selected' : ''}>${esc(chipName(c))}’s output${c === ch ? ' (its own)' : ''}</option>`).join('')}</select></div>`;
  }
  else if (ch.key === 'sramcell') {
    h += `<div class="chipbtns"><button class="btn small" data-op="write" data-arg="0">Write 0</button><button class="btn small" data-op="write" data-arg="1">Write 1</button><button class="btn small" data-op="read">Read</button></div>`;
    h += `<div class="seg" data-k="power" role="group" aria-label="Power"><button data-v="1">Power on</button><button data-v="0">Power off</button></div>`;
  } else if (ch.key === 'flashcell') h += `<div class="chipbtns"><button class="btn small" data-op="program">Program (store 0)</button><button class="btn small" data-op="erase">Erase (store 1)</button><button class="btn small" data-op="read">Read</button></div>`;
  return h + '<p class="note" data-r="st"></p><p class="note" data-r="msg"></p></div>';
}
/* Two or more flash cells make one memory panel: the cells as a row of bits in reading order (click one to flip it),
   and, with eight or more, a character a byte written and read back (chips.js: flashMemory, memWrite, memRead). */
function memPanelHTML(M) {
  const n = M.cells.length;
  let h = `<div class="chipbox" data-mem="1"><div class="row"><b>Flash memory</b><span class="val" data-r="T"></span></div>`;
  h += `<p class="note">${n} flash cells${M.bytes ? ` = ${M.bytes} byte${M.bytes > 1 ? 's' : ''}` : ''}, read top row first, left to right. Click a bit to flip it.</p><div class="membits">`;
  M.cells.forEach((c, i) => { h += `${i && i % 8 === 0 ? '<span class="mgap"></span>' : ''}<button class="mbit" data-cell="${c.id}"><b></b><small></small></button>`; });
  h += '</div>';
  h += M.bytes ? `<div class="memtext"><input type="text" id="memText" maxlength="${M.bytes}" value="${esc(CHIP_UI.text.slice(0, M.bytes))}" aria-label="Character${M.bytes > 1 ? 's' : ''} to store" autocomplete="off" spellcheck="false"><button class="btn small" data-mem="write">Write</button><button class="btn small" data-mem="read">Read</button></div>`
    : `<p class="note">Eight cells make a byte: place ${8 - n} more to store a character.</p>`;
  return h + '<p class="note" data-r="st"></p><p class="note" data-r="msg"></p></div>';
}
function memByteText(b) {
  if (b.code === null) return `${b.bin} (a cell could not be read)`;
  return `${b.bin} = 0x${b.code.toString(16).toUpperCase().padStart(2, '0')} = ${b.ch !== null ? `“${b.ch}”` : b.code === 255 ? 'erased (no character)' : 'no printable character'}`;
}
function updateMem(box, M) {
  const r = (k, t) => { const e = box.querySelector(`[data-r="${k}"]`); if (e) e.textContent = t; };
  const busy = memBusy();
  let T = 0; for (const c of M.cells) T += c.T;
  r('T', fmtT(T / M.cells.length));
  M.cells.forEach((c, i) => {
    const b = box.querySelector(`[data-cell="${c.id}"]`); if (!b) return;
    const v = c.broken ? '×' : flashStored(c), pos = i < 8 * M.bytes ? `Bit ${7 - (i % 8)}${M.bytes > 1 ? ` of byte ${(i >> 3) + 1}` : ''}` : `Cell ${i + 1} (not in a byte)`;
    b.firstChild.textContent = v; b.lastChild.textContent = c.broken ? 'broken' : `${c.nfg} e⁻`;
    b.dataset.v = v; b.classList.toggle('busy', !!c.op); b.disabled = c.broken || busy || !!c.op;
    b.title = c.broken ? `${pos}: broken` : `${pos}: stores ${v} (${c.nfg} electron${c.nfg === 1 ? '' : 's'} on its floating gate). Click to ${v ? 'program it (store 0)' : 'erase it (store 1)'}.`;
  });
  for (const e of box.querySelectorAll('button[data-mem]')) e.disabled = busy;
  const bits = M.cells.map(c => (c.broken ? null : flashStored(c))), bytes = memDecode(bits);
  r('st', bytes.length ? `Stores ${bytes.map(memByteText).join('; ')}. The electrons stay put with the power off.` : `Stores ${bits.map(v => (v === null ? '×' : v)).join('')}.`);
  r('msg', CHIP_UI.err || (W.mem ? W.mem.msg : ''));
}
function updateChips() {
  const g = $('gChips'), M = flashMemory(), multi = M.cells.length > 1;
  const list = W.chips.filter(c => !(multi && c.key === 'flashcell')).slice(0, 12);
  g.hidden = !list.length && !multi;
  if (g.hidden) { CHIP_UI.sig = ''; return; }
  const sig = (multi ? 'm' + M.cells.map(c => c.id + (c.broken ? 'b' : '')).join('.') + '|' : '') + list.map(c => c.id + (c.broken ? 'b' : '') + (c.inFrom ? '<' + c.inFrom.id : '') + (c.label ? ':' + c.label : '')).join();
  if (sig !== CHIP_UI.sig) { CHIP_UI.sig = sig; $('chipPanel').innerHTML = (multi ? memPanelHTML(M) : '') + list.map(chipPanelHTML).join(''); }
  if (multi) { const box = $('chipPanel').querySelector('[data-mem]'); if (box) updateMem(box, M); }
  for (const ch of list) {
    const box = $('chipPanel').querySelector(`[data-chip="${ch.id}"]`); if (!box || ch.broken) continue;
    const r = (k, t) => { const e = box.querySelector(`[data-r="${k}"]`); if (e) e.textContent = t; };
    const v = ch.v, bit = (x) => (x > 0.6 * CHIP.VDD ? 1 : x < 0.4 * CHIP.VDD ? 0 : '½');
    r('T', fmtT(ch.T));
    if (ch.key === 'transistor') {
      const I = Math.abs(ch.devs[0].I);
      r('g', v.g.toFixed(2) + ' V'); r('d', v.d.toFixed(2) + ' V');
      r('st', `Current ${fmtCurrent(I)}: ${I < 1e-9 ? 'off, all but a leak' : I < 5e-6 ? 'partly on' : 'on'}, about ${fmtNum(I / 1.602e-19 * 1e-12, 2)} electrons a picosecond from source to drain.`);
    } else if (ch.key === 'inverter') {
      for (const b of box.querySelectorAll('[data-k="in"] button')) b.setAttribute('aria-pressed', String(b.dataset.v === String(bit(v.in))));
      r('st', `Output ${bit(v.out)} (${v.out.toFixed(2)} V): NOT ${bit(v.in)}. From the supply: ${fmtCurrent(ch.devs[1].I)}, next to nothing once it has switched (that is CMOS).` + (ch.per ? ` It flips every ${(ch.per * 5e11).toFixed(1)} ps: a ${fmtNum(1e-9 / ch.per, 3)} GHz clock.` : ''));
      r('msg', ch.hitMsg || '');
    } else if (ch.key === 'sramcell') {
      for (const b of box.querySelectorAll('[data-k="power"] button')) b.setAttribute('aria-pressed', String(b.dataset.v === (v.vdd > 0.3 ? '1' : '0')));
      r('st', (v.vdd < 0.3 ? `Power off: Q ${v.q.toFixed(2)} V, ¬Q ${v.qb.toFixed(2)} V; the bit is draining away.` : `Holds ${Math.abs(v.q - v.qb) > 0.3 ? (v.q > v.qb ? 1 : 0) : '?'} (Q ${v.q.toFixed(2)} V, ¬Q ${v.qb.toFixed(2)} V)${ch.read !== null && ch.read !== undefined ? `; last read: ${ch.read}` : ''}.`) + (ch.flips ? ` Flipped by radiation ${ch.flips === 1 ? 'once' : ch.flips + ' times'}.` : ''));
      r('msg', ch.msg);
    } else if (ch.key === 'flashcell') {
      const vt = flashVth(ch, Math.max(0.02, CHIP.VTH - 8e-4 * (ch.T - 300)));
      r('st', `Floating gate: ${ch.nfg} electron${ch.nfg === 1 ? '' : 's'}, so the threshold is ${vt.toFixed(2)} V: it stores ${vt > CHIP.V_READ ? 0 : 1}${ch.read !== null && ch.read !== undefined ? `; last read: ${ch.read}` : ''}. The electrons stay with the power off. Place eight to store a character.`);
      r('msg', ch.msg);
    }
  }
}
/* The logic analyser: every chip's signals (chips.js: scopeSample) against chip time, one lane each, as voltages or as
   logic levels (1 above 60 % of the supply, 0 below 40 %, and in between drawn as undecided), with each ring's period. */
const SCOPE_UI = { win: 50e-12, view: 'a', hold: false, at: 0 };
function drawScope() {
  const g = $('gScope'), lanes = [];
  for (const ch of W.chips) {
    const sig = SCOPE_SIG[ch.key]; if (!sig || !ch.scope || ch.broken) continue;
    sig.forEach((s, i) => { if (!(s === 'IN' && ch.inFrom && W.chips.includes(ch.inFrom))) lanes.push({ ch, i, name: `${ch.label || CHIP_NAMES[ch.key].split(' ')[0]} ${s}` }); }); // (an input wired to another gate's output is that output's lane)
  }
  g.hidden = !lanes.length; if (g.hidden) return;
  const show = lanes.slice(0, 12), cv = chartCv('chScope'), LH = 24, want = show.length * LH + 18 + 'px';
  chartH(cv, want);
  const r = chartCtx(cv); if (!r) return; const [ctx, w, h] = r;
  if (!SCOPE_UI.hold) SCOPE_UI.at = W.chipT;
  const t1 = SCOPE_UI.at, t0 = t1 - SCOPE_UI.win, x0 = 80, xs = (t) => x0 + (t - t0) / (t1 - t0) * (w - x0 - 6);
  const fg = cssVar('--fg'), mut = cssVar('--muted'), acc = cssVar('--accent'), warn = cssVar('--warn') || '#d9a400', line = cssVar('--line');
  ctx.font = '10px ' + cssVar('--font-data'); ctx.textBaseline = 'middle';
  // time grid: a line every 10 ps (every 50 ps on the 200 ps view)
  const step = SCOPE_UI.win > 1e-10 ? 5e-11 : SCOPE_UI.win > 3e-11 ? 1e-11 : 5e-12;
  ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.fillStyle = mut;
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) { const x = Math.round(xs(t)) + 0.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h - 14); ctx.stroke(); }
  ctx.fillText(`−${Math.round(SCOPE_UI.win * 1e12)} ps`, x0, h - 6); const nowT = SCOPE_UI.hold ? 'held' : 'now'; ctx.fillText(nowT, w - 6 - ctx.measureText(nowT).width, h - 6);
  show.forEach((L, li) => {
    const sc = L.ch.scope, top = li * LH + 3, bot = top + LH - 6, vdd = CHIP.VDD, y = (v) => bot - clamp(v / vdd, -0.05, 1.05) * (bot - top);
    ctx.fillStyle = fg; ctx.fillText(L.name, 4, (top + bot) / 2, x0 - 8);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, w - x0, h); ctx.clip();
    const n = Math.min(sc.n, SCOPE_N), a = SCOPE_UI.view === 'd';
    ctx.beginPath(); let started = false, prevLvl = null;
    for (let j = n - 1; j >= 0; j--) { // oldest to newest
      const k = (sc.n - 1 - j) % SCOPE_N, t = sc.t[k]; if (t < t0 - 2e-12 || t > t1) continue;
      const v = sc.v[L.i][k], x = xs(t);
      if (a) {
        const lvl = v > 0.6 * vdd ? 1 : v < 0.4 * vdd ? 0 : 0.5, yy = y(lvl * vdd * 0.9 + vdd * 0.05);
        if (!started) { ctx.moveTo(x, yy); started = true; } else { if (lvl !== prevLvl) ctx.lineTo(x, y(prevLvl * vdd * 0.9 + vdd * 0.05)); ctx.lineTo(x, yy); }
        if (lvl === 0.5) { ctx.save(); ctx.fillStyle = warn; ctx.globalAlpha = 0.35; ctx.fillRect(x - 1, top, 2, bot - top); ctx.restore(); }
        prevLvl = lvl;
      } else if (!started) { ctx.moveTo(x, y(v)); started = true; } else ctx.lineTo(x, y(v));
    }
    ctx.strokeStyle = acc; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, bot + 2.5); ctx.lineTo(w - 6, bot + 2.5); ctx.stroke();
  });
  ctx.textBaseline = 'alphabetic';
  const rings = W.chips.filter(c => c.key === 'inverter' && c.per > 0 && !c.broken);
  const hz = (p) => { const f = 1 / p; return f >= 1e12 ? fmtNum(f / 1e12, 2) + ' THz' : fmtNum(f / 1e9, 3) + ' GHz'; };
  $('dScopeNote').textContent = (lanes.length > show.length ? `Showing the first ${show.length} of ${lanes.length} signals. ` : '') +
    (rings.length ? `Clock: ${rings.slice(0, 3).map(c => `${c.label || 'gate'} repeats every ${fmtNum(c.per * 1e12, 3)} ps (${hz(c.per)})`).join('; ')}. ` : '') +
    'Time is chip time, which runs 20 times the atoms\' time.';
  chartHov(cv, (x, y) => { // (the signal pointed at: its voltage at that moment of chip time)
    const li = Math.floor((y - 3) / LH); if (li < 0 || li >= show.length || x < x0) return null;
    const L = show[li], sc = L.ch.scope, n = Math.min(sc.n, SCOPE_N), t = t0 + (x - x0) / (w - x0 - 6) * (t1 - t0); let best = -1, bd = Infinity;
    for (let j = 0; j < n; j++) { const k = (sc.n - 1 - j) % SCOPE_N, d = Math.abs(sc.t[k] - t); if (d < bd) { bd = d; best = k; } }
    if (best < 0) return null; const v = sc.v[L.i][best], top = li * LH + 3, bot = top + LH - 6;
    return { x: xs(sc.t[best]), y: bot - clamp(v / CHIP.VDD, -0.05, 1.05) * (bot - top), lines: [`${L.name}: ${v.toFixed(2)} V (${v > 0.6 * CHIP.VDD ? '1' : v < 0.4 * CHIP.VDD ? '0' : 'between'})`, `${fmtNum((sc.t[best] - t1) * 1e12, 3)} ps`] };
  });
}
function chipsInit() {
  bindSeg('segScopeWin', (v) => { SCOPE_UI.win = +v * 1e-12; drawScope(); });
  bindSeg('segScopeView', (v) => { SCOPE_UI.view = v; drawScope(); });
  $('bScopeHold').onclick = (e) => { SCOPE_UI.hold = !SCOPE_UI.hold; e.currentTarget.setAttribute('aria-pressed', String(SCOPE_UI.hold)); e.currentTarget.textContent = SCOPE_UI.hold ? 'Resume' : 'Hold'; drawScope(); };
  for (const k in CHIP_LAYOUT) if (MOLECULES[k]) MOLECULES[k].note += ' Put it in the chamber and it works: its controls are in the Lab tab.';
  if (MOLECULES.flashcell) MOLECULES.flashcell.note += ' Eight of them make a byte: write a character into them there.';
  const panel = $('chipPanel'), byId = (id) => W.chips.find(c => c.id === +id);
  const chipOf = (e) => { const b = e.target.closest('[data-chip]'); return b ? byId(b.dataset.chip) : null; };
  const memGo = (what) => { CHIP_UI.err = (what === 'write' ? memWrite(CHIP_UI.text) : memRead()) || ''; updateChips(); };
  panel.addEventListener('change', (e) => { // wiring: a gate's input to a gate's output (an odd ring of them oscillates)
    if (e.target.dataset.k !== 'wire') return;
    const ch = chipOf(e); if (!ch) return;
    const src = e.target.value ? byId(e.target.value) : null;
    if (src) { let n = 0; for (const c of W.chips) if (c.key === 'inverter') { n++; if (!c.label) c.label = `Gate ${n}`; } }
    ch.inFrom = src || null; if (!src) ch.v.in = ch.v.in > CHIP.VDD / 2 ? CHIP.VDD : 0;
    ch.per = 0; ch.rise = 0;
    log('tool', src ? `${chipName(ch)}’s input wired to ${chipName(src)}’s output` : `${chipName(ch)}’s input unwired`);
    CHIP_UI.sig = ''; updateChips();
  });
  panel.addEventListener('input', (e) => {
    if (e.target.id === 'memText') { CHIP_UI.text = e.target.value; CHIP_UI.err = ''; return; }
    if (e.target.dataset.k === 'wire') return;
    const ch = chipOf(e), k = e.target.dataset.k; if (!ch || !k || ch.broken) return; ch.v[k] = +e.target.value / 100; updateChips();
  });
  panel.addEventListener('keydown', (e) => { if (e.target.id === 'memText' && e.key === 'Enter') { e.preventDefault(); memGo('write'); } });
  panel.addEventListener('click', (e) => {
    const cell = e.target.closest('[data-cell]');
    if (cell) { CHIP_UI.err = ''; memFlip(byId(cell.dataset.cell)); updateChips(); return; }
    const mb = e.target.closest('button[data-mem]');
    if (mb) { memGo(mb.dataset.mem); return; }
    const ch = chipOf(e); if (!ch || ch.broken) return;
    const op = e.target.closest('[data-op]');
    if (op) { chipOp(ch, op.dataset.op, op.dataset.arg === undefined ? undefined : +op.dataset.arg); updateChips(); return; }
    const b = e.target.closest('.seg button'), k = b && b.closest('.seg').dataset.k;
    if (k === 'in') ch.v.in = b.dataset.v === '1' ? CHIP.VDD : 0;
    else if (k === 'power') chipOp(ch, 'power', +b.dataset.v);
    updateChips();
  });
}
function updateReadouts() {
  const m = measure();
  const n = W.parts.reduce((s, p) => s + (p.dead ? 0 : 1), 0) + W.exo.reduce((s, o) => s + (o.dead ? 0 : 1), 0); // (1.27 bug 16: the unstable particles too, muons, pions, positronium …; light and neutrinos in flight are not counted, as the tooltip says)
  $('roT').innerHTML = `${esc(m.atoms || m.n ? fmtT(m.T) : '—')} <span class="set">${W.gamma ? '→ ' + esc(fmtT(W.T)) : 'insulated'}</span>`;
  $('roTime').textContent = fmtTime(W.t * PHYS.TU_S);
  $('roN').textContent = String(n);
  $('roNuc').textContent = !W.decayOn ? 'paused' : warpWords();
  $('pausedBadge').hidden = UI.running;
  if (UI.tab === 'lab') { $('magCount').textContent = W.magnets.length ? `${W.magnets.length} magnet${W.magnets.length > 1 ? 's' : ''} placed` : 'No magnets placed'; setTxt('spdVal', motionText()); }
  updateCollider();
  if (W.chips.length || CHIP_UI.sig) updateChips();
  if (UI.tab === 'lab') drawScope();
  if (CH.cur) challengeTick();
  if (SET.narr) narrTick(); else if (!$('narr').hidden) $('narr').hidden = true;
  if (UI.capped) syncSpeed(); // (the speed reached at the computer's limit changes as it goes)
}
function updatePanel() {
  if (UI.tab === 'inspect') { if (R.sel && R.sel.dead) R.sel = null; renderInspect(); }
  else if (UI.tab === 'data') renderData();
  else if (UI.tab === 'log') renderLog();
}
function histTick(now) {
  if (now - UI.lastHist < 250) return;
  UI.lastHist = now;
  const H = W.hist.bath ? W.hist : (W.hist = { t: [], T: [], bath: [] });
  const m = measure();
  if (!m.atoms && !m.n) return;
  H.t.push(W.t); H.T.push(Math.max(m.T, 0.01)); H.bath.push(W.gamma ? W.T : 0);
  if (H.t.length > 300) { H.t.shift(); H.T.shift(); H.bath.shift(); }
}

/* ------------------------------------------------------------------ main loop */
const FRAME_AIM_MS = 1000 / 60 - 0.4; // a frame's worth at 60 fps: the simulation gets what the drawing and panels leave of it
/* Settings' priority, smooth ↔ fast: the frame rate the budget aims for. Above the smooth end, a frame may run longer —
   down to this rate — while the simulation is behind the speed it is set to; once it keeps up, frames stay short. */
const PRIO_FPS = [60, 50, 40, 30, 20], PRIO_NAME = ['smooth: aims for 60 fps', 'leaning smooth: frames down to 50 fps', 'balanced: frames down to 40 fps', 'leaning fast: frames down to 30 fps', 'fast: frames down to 20 fps to keep the set speed'];
/* Auto priority (0.66): every two seconds, how much physics each position of the slider would fit into a second (ms
   of simulation per second), from how long drawing and the panels take a frame (paid once a frame, so fewer frames
   leave more of each second to the physics): at the smooth end min(budget, aim − drawing) a frame at up to 60 frames
   a second; past it, all the frame the aim leaves. Against what the simulation needs: what it used, when it keeps up
   at the set speed; what this position gave over the share of the speed it reached, when it is behind. It takes the
   smoothest position that fits that, or, when none does, the smoothest that gets 80% of what the fast end would add,
   if that is 20% or more; a change needs the same answer twice running (no flapping). */
function prioCap(L, D, B) {
  const T = 1000 / PRIO_FPS[L], sim = L === 0 ? Math.max(0.5, Math.min(B, T - 0.4 - D)) : Math.max(B, T - 0.4 - D);
  return sim * 1000 / Math.max(T, sim + D);
}
function prioAutoTick(now) {
  if (!SET.prioAuto || now - (UI.prioT || 0) < 2000) return;
  UI.prioT = now;
  const FP = UI.fp; if (!FP || !UI.running) return;
  const D = Math.max(0.1, (FP.drawAvg || 0) + (FP.uiAvg || 0)), B = UI.budget || 10, cur = UI.prioAuto || 0, ach = Math.max(0.01, UI.ach || 1);
  const cap = PRIO_FPS.map((_, L) => prioCap(L, D, B));
  const need = ach < 0.97 ? cap[cur] / ach : (FP.simAvg || 0) * (UI.fpsNow || 60);
  let want = cap.findIndex(c => c >= need * 1.05);
  if (want < 0) { const mx = Math.max(...cap); want = mx >= 1.2 * cap[0] ? cap.findIndex(c => c >= cap[0] + 0.8 * (mx - cap[0])) : 0; }
  if (want !== cur && want === UI.prioWant) { UI.prioAuto = want; syncPrio(); }
  UI.prioWant = want;
}
function syncPrio() {
  const auto = !!SET.prioAuto, L = prioNow();
  $('setPrio').value = String(L); $('setPrio').disabled = auto; $('setPrioAuto').checked = auto;
  $('setPrioV').textContent = auto ? `Automatic: now ${PRIO_NAME[L]}. It leans fast only when that makes the simulation clearly faster.` : PRIO_NAME[L];
}
/* Particle trails: how long they last (Settings), and by which clock (render.js drawTracks). */
function trailWindow() { const s = SET.trail || 0.5; return SET.trailClock === 'sim' ? s * 60 * (UI.baseSpf || W.simPerFrame) : s; }
function trailSim() { return SET.trailClock === 'sim'; }
function prioNow() { return SET.prioAuto ? (UI.prioAuto || 0) : (SET.prio || 0); }
function frameAim() { return 1000 / PRIO_FPS[prioNow()] - 0.4; }
function frameCap(room) { return prioNow() > 0 ? Math.max(UI.budget, room) : UI.budget; } // (past the smooth end the physics may take the room the aim leaves, beyond Physics per frame)
function frame(now) {
  if (SET.fpsCap > 0) { // Settings → Graphics: a frame-rate cap (frames skipped, the time between them still counted)
    const iv = 1000 / SET.fpsCap;
    if (now < (UI.nextDue || 0) - 0.75) { requestAnimationFrame(frame); return; }
    UI.nextDue = Math.max(now, (UI.nextDue || 0) + iv);
  }
  crashMarkOn(); // (inside a frame: cleared at its end, so a mark found at the next start means the page died in one, 1.23.1)
  try { // (always the next frame, 1.23.1: an error past the simulation's own catch, in the readouts or panels, ended the loop for good, and the crash dialog's Keep going could not start it again)
    const realDt = Math.min(0.1, Math.max(0, (now - UI.last) / 1000));
    if (UI.menu) mmTick(realDt);
    else { spin3Tick(realDt); fly3Tick(realDt); }
    viewTick(realDt);
    UI.last = now; UI.vis += realDt; UI.fps = UI.fps ? 0.95 * UI.fps + 0.05 / Math.max(1e-3, realDt) : 60;
    UI.fpsN = (UI.fpsN || 0) + 1; // (the frame-rate counter: frames counted over half a second)
    // the frame's phases are timed; the worst frame of each badge period is shown with where its time went (a stutter's trail)
    const FP = UI.fp || (UI.fp = { sim: 0, draw: 0, ui: 0, worst: 0, worstTxt: '', shown: '' });
    if (now - (UI.fpsT || 0) >= 500) {
      if (UI.fpsT) {
        UI.fpsNow = UI.fpsN * 1000 / (now - UI.fpsT);
        FP.shown = FP.worst > 40 ? ` · worst ${FP.worst.toFixed(0)} ms (${FP.worstTxt})` : '';
        if (SET.fps) $('fpsBadge').textContent = Math.round(UI.fpsNow) + ' fps' + (TH.used > 1 ? ` · ${TH.used} threads` : '') + (UI.running ? ` · sim ${(FP.simAvg || 0).toFixed(1)} draw ${(FP.drawAvg || 0).toFixed(1)} ms` : '') + FP.shown;
        FP.worst = 0;
      }
      UI.fpsT = now; UI.fpsN = 0;
    }
    const tf0 = performance.now(); let tf1 = tf0, tf2 = tf0;
    try {
      if (UI.running || UI.stepOnce) {
        // the simulation's budget for this frame: Settings' figure at most, less when the drawing and the panels of the last
        // frames would not leave a 60 fps frame otherwise (the step that overshoots the budget is allowed for too)
        const room = frameAim() - (FP.drawAvg || 0) - (FP.uiAvg || 0) - (FP.stepAvg || 0);
        const sped = W.simPerFrame > UI.baseSpf * 1.01, cap = sped ? Math.max(14, frameCap(room)) : frameCap(room); // (sped up: at least 14 ms, never less than Settings gives)
        const budget = Math.max(3, Math.min(cap, room));
        FP.budget = budget;
        const r = simFrame(UI.running ? realDt : 1 / 60, budget);
        if (r.steps > 0) FP.stepAvg = 0.8 * (FP.stepAvg || 0) + 0.2 * ((performance.now() - tf0) / r.steps);
        if (UI.running) {
          UI.ach = 0.92 * (UI.ach || 1) + 0.08 * Math.min(1, r.simAdv / Math.max(1e-12, r.target));
          const adv60 = r.simAdv / (r.fr || 1); // (per sixtieth of a second: what the Motion setting means, whatever the frame rate)
          UI.adv = UI.adv > 0 ? Math.exp(0.85 * Math.log(UI.adv) + 0.15 * Math.log(Math.max(1e-12, adv60))) : adv60; // (smoothed, for the Motion readout)
          const capped = UI.ach < 0.8, slow = r.slow < 0.6;
          if (capped !== !!UI.capped || slow !== !!UI.slow) { UI.capped = capped; UI.slow = slow; syncSpeed(); }
          if (W.simPerFrame !== UI.shownSpf) { UI.shownSpf = W.simPerFrame; syncSpeed(); $('spdSlider').value = sFromSpd(W.simPerFrame); syncLabText(); } // (slow motion set a speed, 1.14)
          if ((W.slowHold ? 2 : 0) + (autoSlowOn() && !W.slowHold ? 1 : 0) !== (UI.smShown || 0)) syncSlowmo(); // (the hourglass follows the automatic slow motion)
        }
        UI.stepOnce = false;
        toolTick(realDt);
        zscanTick(); // (the LEP energy scan, 1.27 item 31)
        histTick(now);
        if (now - (UI.lastAuto || 0) > 20000) { UI.lastAuto = now; autosave(); }
        rewTick(now); grTick(now); prioAutoTick(now); calmTick();
      }
      tf1 = performance.now();
      if (R.follow) { if (R.follow.dead) R.follow = null; else if (W.d3) cam3Follow(R.follow); else { R.cx = R.follow.x; R.cy = R.follow.y; } } // (Follow, from the quick menu)
      if (!BENCH.own) render(W.rt); // (the benchmark's zoom check draws its own frames, 1.39.1)
      tf2 = performance.now();
    } catch (err) { console.error(err); crashError(err, 'frame'); }
    if (UI.started) crashTick(now, performance.now() - tf0);
    if (now - UI.lastUI > (W.parts.length > 100000 ? Math.max(250, 20 * (UI.roCost || 0)) : 250)) { UI.lastUI = now; const t0 = performance.now(); updateReadouts(); measureBar(); ddSync(); if (!$('setModal').hidden) settingsStats(); UI.roCost = performance.now() - t0; } // (four times a second; past 100,000 particles less often where they take long, a twentieth of the time at most: 55 ms at 250,000 atoms, item 127)
    if (now - UI.lastPanel > 450) { UI.lastPanel = now; updatePanel(); }
    else if (UI.tab === 'inspect' && UI.running) drawInspectBohr();
    if (UI.tab === 'inspect') qDraw(realDt);
    const tf3 = performance.now(), total = tf3 - tf0, gap = tf0 - (UI.lastFrameEnd || tf0); // (gap: time between frames not spent here — the browser, or a stall elsewhere)
    UI.lastFrameEnd = tf3;
    FP.sim = tf1 - tf0; FP.draw = tf2 - tf1; FP.ui = tf3 - tf2;
    FP.drawAvg = 0.9 * (FP.drawAvg || FP.draw) + 0.1 * FP.draw; FP.uiAvg = 0.9 * (FP.uiAvg || FP.ui) + 0.1 * FP.ui; FP.simAvg = 0.9 * (FP.simAvg || FP.sim) + 0.1 * FP.sim; // (smoothed: what the next frame's budget allows for)
    const worstNow = Math.max(total, gap);
    const heap = performance.memory ? performance.memory.usedJSHeapSize : 0, freed = (FP.heap || 0) - heap; FP.heap = heap; // (Chromium: a heap that shrank by megabytes marks a garbage collection)
    if (worstNow > FP.worst) { FP.worst = worstNow; FP.worstTxt = (gap > total ? `${gap.toFixed(0)} ms between frames` : `sim ${FP.sim.toFixed(0)}, draw ${FP.draw.toFixed(0)}, panels ${FP.ui.toFixed(0)}`) + (freed > 2e6 ? `, memory cleanup freed ${(freed / 1e6).toFixed(0)} MB` : ''); }
  } finally { crashMarkOff(); requestAnimationFrame(frame); }
}
function pausedText() { const b = $('pausedBadge'); if (b) b.textContent = UI.readyStart ? 'READY · press Space or ▶ to start' : 'PAUSED'; }
function setRunning(r) {
  UI.running = r;
  $('icoPause').style.display = r ? '' : 'none';
  $('icoPlay').style.display = r ? 'none' : '';
  $('bPlay').setAttribute('aria-label', r ? 'Pause' : 'Play');
  $('bPlay').title = r ? 'Pause (Space)' : 'Play (Space)';
  $('pausedBadge').hidden = r;
  if (r) UI.readyStart = false;
  pausedText();
}

/* ------------------------------------------------------------------ display mode */
/* As in a game's display settings (Settings → Display), three things chosen apart:
   - the window: windowed, or borderless full screen (F11). The desktop app's window goes borderless over its monitor
     (Tauri setFullscreen, a borderless window as games make it, not exclusive: Alt+Tab, the Windows key and other
     monitors work as usual); a browser uses its full screen, which a frame may refuse;
   - chamber only (B; Esc leaves it): the chamber alone, edge to edge, no toolbar or panels;
   - the cursor hidden while the mouse rests over the chamber: never, in chamber only, or always.
   Every key and tool works as before. */
const DM = { on: false, timer: 0, fs: false, win: 'windowed' };
const tauriWin = () => { const tw = window.__TAURI__ && window.__TAURI__.window; return tw && tw.getCurrentWindow ? tw.getCurrentWindow() : null; };
function setChamberOnly(on) {
  on = !!on;
  if (DM.on === on) return;
  DM.on = on;
  document.body.classList.toggle('display', on);
  $('bDisplay').setAttribute('aria-pressed', String(on));
  if ($('setChamber')) $('setChamber').checked = on;
  if (on) closeQuickMenu();
  dmPoke();
  log('tool', on ? 'Chamber only: B or Esc to bring the panels back' : 'Panels back');
}
const setDisplayMode = setChamberOnly; // (the name the 0.52 tests know)
/* The window: 'windowed' or 'borderless'. Called from a click or a key (a browser grants full screen only then), and
   at start in the desktop app if it was left borderless. */
function setWindowMode(mode) {
  const full = mode === 'borderless';
  DM.win = full ? 'borderless' : 'windowed';
  const w = tauriWin();
  try {
    if (w) Promise.resolve(w.setFullscreen(full)).catch(() => {});
    else if (full) { const el = document.documentElement; if (!document.fullscreenElement && document.fullscreenEnabled && el.requestFullscreen) el.requestFullscreen().then(() => { DM.fs = true; }, () => { DM.win = 'windowed'; syncWinSeg(); }); else if (!document.fullscreenElement) DM.win = 'windowed'; }
    else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  } catch (err) { DM.win = 'windowed'; }
  if (!full) DM.fs = false;
  if (w && SET.win !== DM.win) { SET.win = DM.win; store('settings', JSON.stringify(SET)); } // (kept for the next start in the desktop app; a browser cannot start in full screen)
  syncWinSeg();
}
function syncWinSeg() { if ($('segWin')) setSegValue('segWin', DM.win); }
const cursorHides = () => SET.cursor === 'always' || (SET.cursor === 'chamber' && DM.on);
function dmPoke() {
  document.body.classList.remove('idle'); clearTimeout(DM.timer);
  if (cursorHides()) DM.timer = setTimeout(() => { if (!cursorHides()) return; if (UI.drag) dmPoke(); else document.body.classList.add('idle'); }, 2000);
}
function bindDisplayMode() {
  $('bDisplay').onclick = () => setChamberOnly(!DM.on);
  $('bDisplayExit').onclick = () => setChamberOnly(false);
  for (const ev of ['pointermove', 'pointerdown', 'wheel']) window.addEventListener(ev, () => dmPoke(), { passive: true });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && DM.fs) { DM.fs = false; DM.win = 'windowed'; syncWinSeg(); } }); // (the browser's own Esc)
  if (tauriWin() && SET.win === 'borderless') setWindowMode('borderless');
  dmPoke();
}

/* ------------------------------------------------------------------ measure, views, long press */
/* Measure (K): the distance between two atoms, the angle at the middle of three (render.js drawMeasure draws them). */
/* A photon or neutrino in flight to measure to: where it is drawn now, and gone once it has landed or left. */
function measurePt(kind, o) {
  const at = () => (kind === 'flight' ? W.flights.includes(o) : W.rays.includes(o) && !o.landed) ? lightHead(o, kind) : null;
  return { _o: o, get x() { const h = at(); return h ? h[0] : 0; }, get y() { const h = at(); return h ? h[1] : 0; }, get dead() { return !at(); } };
}
function measureDist(a, b) {
  if (W.d3) { let [dx, dy, dz] = [b.x - a.x, b.y - a.y, (b.z || 0) - (a.z || 0)]; if (W.wall === 'wrap') [dx, dy, dz] = minImg(dx, dy, dz); return Math.hypot(dx, dy, dz); } // (3-D: the distance in space)
  let dx = b.x - a.x, dy = b.y - a.y; if (W.wall === 'wrap') [dx, dy] = minImg(dx, dy); return Math.hypot(dx, dy);
}
function measureAngle(a, b, c) {
  if (W.d3) { let u = [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)], v = [c.x - b.x, c.y - b.y, (c.z || 0) - (b.z || 0)]; if (W.wall === 'wrap') { u = minImg(...u).slice(0, 3); v = minImg(...v).slice(0, 3); } return Math.acos(clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1), -1, 1)) * 180 / Math.PI; }
  let ax = a.x - b.x, ay = a.y - b.y, cx = c.x - b.x, cy = c.y - b.y; if (W.wall === 'wrap') { [ax, ay] = minImg(ax, ay); [cx, cy] = minImg(cx, cy); } return Math.acos(clamp((ax * cx + ay * cy) / (Math.hypot(ax, ay) * Math.hypot(cx, cy) || 1), -1, 1)) * 180 / Math.PI;
}
/* (1.46) The bottom bar's distance and angle follow the particles, four times a second, as the label in the picture does
   every frame: they were written once, on the click, and stayed. */
function measureBar() {
  if (UI.tool !== 'measure') return; const el = $('oMeasT'); if (!el) return;
  const t = measureText(); if (t && el.textContent !== t) el.textContent = t;
}
function measureText() {
  const m = (R.measure || []).filter(p => !p.dead); if (m.length < 2) return '';
  let t = `${fmtA(measureDist(m[0], m[1]))}`;
  if (m.length >= 3) t += ` and ${fmtA(measureDist(m[1], m[2]))}; angle ${measureAngle(m[0], m[1], m[2]).toFixed(1)}°`;
  return t;
}
/* Camera views: Shift+1 … 9 keeps where the view is, 1 … 9 goes back there (kept in this browser). */
function viewsGet() { try { const v = JSON.parse(store('views') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
/* In the 3-D lab (1.32 item 83) the same keys keep and fly back to the camera (target, distance, yaw, pitch); those views
   are kept in this browser and with the setup's save (worldToJSON's views3). */
const CAM3_KEYS = ['tx', 'ty', 'tz', 'dist', 'yaw', 'pitch'];
let VIEWS3 = (() => { try { const v = JSON.parse(store('views3') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
function views3Put(v) { const o = {}; if (v && typeof v === 'object') for (const n in v) if (/^[1-9]$/.test(n) && v[n] && CAM3_KEYS.every(k => Number.isFinite(v[n][k]))) o[n] = Object.fromEntries(CAM3_KEYS.map(k => [k, v[n][k]])); VIEWS3 = o; store('views3', JSON.stringify(o)); }
const VIEWGO3 = { from: null, to: null, t: 1 };
function viewSave(n) {
  if (W.d3) { VIEWS3[n] = Object.fromEntries(CAM3_KEYS.map(k => [k, R.cam3[k]])); store('views3', JSON.stringify(VIEWS3)); log('tool', `Camera view ${n} kept (press ${n} to fly back to it)`); return; }
  const v = viewsGet(); v[n] = [R.s, R.cx, R.cy]; store('views', JSON.stringify(v)); log('tool', `View ${n} kept (press ${n} to come back to it)`); }
function viewGo(n) {
  if (W.d3) { const c = VIEWS3[n]; if (!c) { log('tool', `No camera view ${n} yet: Shift+${n} keeps the one you see`); return; }
    const f = Object.fromEntries(CAM3_KEYS.map(k => [k, R.cam3[k]])), dy = Math.atan2(Math.sin(c.yaw - f.yaw), Math.cos(c.yaw - f.yaw)); // (the short way round)
    VIEWGO3.from = f; VIEWGO3.to = { ...c, yaw: f.yaw + dy }; VIEWGO3.t = 0; return; }
  const c = viewsGet()[n]; if (!Array.isArray(c) || !c.every(Number.isFinite)) { log('tool', `No view ${n} yet: Shift+${n} keeps the one you see`); return; }
  R.follow = null; VIEWGO.from = [R.s, R.cx, R.cy]; VIEWGO.to = c; VIEWGO.t = 0; // (a short glide there)
}
const VIEWGO = { from: null, to: null, t: 1 };
/* Settings → 3-D → Turntable: the 3-D view turns slowly about the vertical (degrees a second), running or paused,
   except while the view is being turned, panned or pinched by hand. */
/* Flying the 3-D camera (asked for by the owner, 1.23.2): W and S move it forward and back along the line of sight, A
   and D to the sides, E and Q up and down (the world's vertical); while one of those is held, Space and Shift also go
   up and down (Space alone still plays and pauses). The camera's target moves with it, so turning the view afterwards
   orbits the new place. The speed follows the zoom: about three quarters of the distance to the target a second
   (1.5 Å/s at the least, three box diagonals' worth at the most), so it is as useful a few Å from a molecule as across
   the box; it eases in and out over about a tenth of a second and is worked out from the frame's own time. Only in
   3-D, never while a text field has the keys or a menu or dialog is open; the keys are let go when the window loses
   the focus. In 3-D, S and E fly, so Spark and Erase take Z and X there (toolKey). */
const FLY3 = { keys: new Set(), v: [0, 0, 0] };
const FLY3_MOVE = { KeyW: 1, KeyS: 1, KeyA: 1, KeyD: 1, KeyQ: 1, KeyE: 1 };
function fly3Typing() { const a = document.activeElement, tg = a && a.tagName; return tg === 'TEXTAREA' || tg === 'SELECT' || (tg === 'INPUT' && a.type !== 'range' && a.type !== 'checkbox') || !!(a && a.isContentEditable); }
function fly3Down(e) {
  const c = e.code || '';
  if (e.ctrlKey || e.metaKey || e.altKey || fly3Typing()) return false;
  if (FLY3_MOVE[c]) { FLY3.keys.add(c); return true; }
  const flying = [...FLY3.keys].some(q => FLY3_MOVE[q]);
  if (flying && (c === 'Space' || c === 'ShiftLeft' || c === 'ShiftRight')) { FLY3.keys.add(c === 'Space' ? 'Space' : 'Shift'); return true; }
  return false;
}
function fly3Up(e) { const c = e.code || ''; FLY3.keys.delete(c === 'ShiftLeft' || c === 'ShiftRight' ? 'Shift' : c); if (!e.shiftKey) FLY3.keys.delete('Shift'); }
function fly3Tick(dt) {
  const v = FLY3.v;
  if (!W.d3 || UI.menu || fly3Typing() || document.querySelector('.modal:not([hidden])')) { FLY3.keys.clear(); v[0] = v[1] = v[2] = 0; return; }
  if (!FLY3.keys.size && !v[0] && !v[1] && !v[2]) return;
  const K = FLY3.keys, c = R.cam3, ax = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0), az = (K.has('KeyW') ? 1 : 0) - (K.has('KeyS') ? 1 : 0);
  const ay = (K.has('KeyE') || K.has('Space') ? 1 : 0) - (K.has('KeyQ') || K.has('Shift') ? 1 : 0);
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw); // (the view's forward and right, as cam3Update makes them)
  const diag = Math.hypot(W.box.w, W.box.h, W.box.d || W.box.h), sp0 = clamp(0.75 * c.dist, W.ultra ? 3e-5 : 1.5, 3 * Math.max(diag, 10)); // (ultra-realistic: from a few fm, slow enough to fly among nuclei, 1.26 sweep)
  const n = Math.hypot(ax, ay, az) || 1, want = [(ax * cy - az * cp * sy) / n * sp0, (ay - az * sp) / n * sp0, (-ax * sy - az * cp * cy) / n * sp0];
  const kk = 1 - Math.exp(-dt / 0.06); // (eases in and out over about a tenth of a second)
  for (let i = 0; i < 3; i++) { v[i] += (want[i] - v[i]) * kk; if (!K.size && Math.abs(v[i]) < 1e-3 * sp0) v[i] = 0; }
  if (v[0] || v[1] || v[2]) { R.follow = null; c.tx += v[0] * dt; c.ty += v[1] * dt; c.tz += v[2] * dt; }
}
function spin3Tick(dt) {
  if (!W.d3 || !SET.spin3) return;
  const d = UI.drag; if (d && (d.kind === 'orbit' || d.kind === 'pan' || d.kind === 'pinch')) return;
  R.cam3.yaw += SET.spin3 * Math.PI / 180 * dt;
}
/* Settings → 3-D: how far a drag turns the view (Orbit speed), and which way (Invert). */
function orbitK() { return (SET.orbit3 || 1) * (SET.orbitInv ? -1 : 1); }
function viewTick(dt) {
  if (VIEWGO3.t < 1 && VIEWGO3.to && W.d3) {
    VIEWGO3.t = Math.min(1, VIEWGO3.t + dt / 0.6); const k = VIEWGO3.t < 0.5 ? 4 * VIEWGO3.t ** 3 : 1 - Math.pow(-2 * VIEWGO3.t + 2, 3) / 2, a = VIEWGO3.from, b = VIEWGO3.to; // (eased in and out)
    for (const q of ['tx', 'ty', 'tz', 'yaw', 'pitch']) R.cam3[q] = a[q] + (b[q] - a[q]) * k;
    R.cam3.dist = Math.exp(Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * k); cam3Update();
  }
  if (VIEWGO.t >= 1 || !VIEWGO.to) return;
  VIEWGO.t = Math.min(1, VIEWGO.t + dt / 0.35); const k = 1 - Math.pow(1 - VIEWGO.t, 3), [s0, x0, y0] = VIEWGO.from, [s1, x1, y1] = VIEWGO.to;
  R.s = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * k); R.cx = x0 + (x1 - x0) * k; R.cy = y0 + (y1 - y0) * k;
}
/* Touch and pen: a long press (half a second, held still) opens the quick menu there, as a right-click does; if the
   press had already changed the world (placed an atom …), that is taken back first. */
const LP = { t: 0, id: -1, x: 0, y: 0, undo: -1 };
function lpStart(e, px, py) {
  clearTimeout(LP.t); if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
  LP.id = e.pointerId; LP.x = px; LP.y = py; LP.undo = UNDO.serial || 0;
  LP.t = setTimeout(() => {
    if (UI.pointers.size !== 1) return;
    endToolAction();
    if (UNDO_TOOLS.has(UI.tool) && UNDO.back.length > 0 && (UNDO.serial || 0) === LP.undo + 1) { const sn = UNDO.back.pop(); UNDO.size -= sn.n; undoRestore(sn); } // (the press's own change, taken back: 0.69, it was never taken back)
    UI.drag = { kind: 'none' }; openQuickMenu(LP.x, LP.y); QM.lpOpen = true;
  }, 520);
}
function lpMove(e, px, py) { if (e.pointerId === LP.id && Math.hypot(px - LP.x, py - LP.y) > 10) clearTimeout(LP.t); }
function lpEnd() { clearTimeout(LP.t); if (QM.lpOpen) { QM.lpOpen = false; QM.noClickTill = performance.now() + 400; } } // (lifting the finger that opened the menu is no click on what is under it: 0.69)

/* ------------------------------------------------------------------ rewind */
/* Rewind (, or the ⟲ button; Settings → General): while it runs, the world is kept every so often (rewEvery seconds of
   watching) as a compact copy (typed arrays of what a saved world holds: the particles, their motion, the bonds, the
   conditions), as far back as set and within a memory limit. The timeline drags back through them, the simulation
   paused; Play from here carries on from that moment (what came after is dropped, and Ctrl+Z goes back to before the
   rewind); Back to now puts it as it was. Light and unstable particles in flight are not kept, and a setup with chips,
   beams, lasers or a ramp keeps none (undoOK). */
const REW = { snaps: [], bytes: 0, last: 0, open: false, i: 0, now: null, wasRun: false, restoring: false, pend: -1 };
function rewPack() {
  const d = worldToJSON(), n = d.parts.length, I = new Int16Array(n * 5), F = new Float64Array(n * 4), K = [];
  for (let j = 0; j < n; j++) { const q = d.parts[j]; I.set([q[0], q[1], q[2], q[3], q[4]], j * 5); F.set([q[5], q[6], q[7], q[8]], j * 4); if (q.length > 9) K.push(j, q[9]); }
  const B = new Int32Array(d.bonds.length * 3); d.bonds.forEach((b, j) => B.set(b, j * 3));
  const meta = Object.assign({}, d); delete meta.parts; delete meta.bonds;
  return { t: W.t, rt: performance.now(), meta, I, F, K: Float64Array.from(K), B, bytes: I.byteLength + F.byteLength + B.byteLength + K.length * 8 + 600 + (d.d3 ? n * 16 : 0) }; // (3-D: z and vz ride in meta.d3)
}
function rewUnpack(sn) {
  const d = Object.assign({}, sn.meta), n = sn.I.length / 5, parts = new Array(n), ke = new Map();
  for (let j = 0; j < sn.K.length; j += 2) ke.set(sn.K[j], sn.K[j + 1]);
  for (let j = 0; j < n; j++) { const a = [sn.I[j * 5], sn.I[j * 5 + 1], sn.I[j * 5 + 2], sn.I[j * 5 + 3], sn.I[j * 5 + 4], sn.F[j * 4], sn.F[j * 4 + 1], sn.F[j * 4 + 2], sn.F[j * 4 + 3]]; if (ke.has(j)) a.push(ke.get(j)); parts[j] = a; }
  const bonds = []; for (let j = 0; j < sn.B.length; j += 3) bonds.push([sn.B[j], sn.B[j + 1], sn.B[j + 2]]);
  d.parts = parts; d.bonds = bonds; return d;
}
function rewRestore(sn) {
  const cam = [R.s, R.cx, R.cy], c3 = cam3Get(), sel = R.measure, hist = W.hist; REW.restoring = true;
  try { const r = worldFromJSON(rewUnpack(sn)); if (typeof r === 'string') log('tool', 'Rewind: ' + r); } finally { REW.restoring = false; }
  W.t = sn.t; [R.s, R.cx, R.cy] = cam; cam3Put(c3); if (sel) sel.length = 0; W.hist = hist; updateReadouts(); // (the view, and the temperature history, stay)
}
function rewClear() { REW.snaps.length = 0; REW.bytes = 0; if (REW.open) rewClose(false); }
function rewTrim() {
  const keep = Math.max(2, Math.round(SET.rewSpan / SET.rewEvery)), cap = SET.rewMem * 1048576;
  while (REW.snaps.length > keep || (REW.bytes > cap && REW.snaps.length > 1)) REW.bytes -= REW.snaps.shift().bytes;
}
function rewTick(now) {
  if (!SET.rewOn || UI.menu || REW.open || !UI.running || now - REW.last < (W.parts.length > 100000 ? Math.max(SET.rewEvery * 1000, 20 * (REW.cost || 0)) : SET.rewEvery * 1000)) return; // (past 100,000 particles a world is kept less often: a twentieth of the time at most; 0.2 s a keeping at 250,000 atoms, item 127)
  REW.last = now;
  if (!undoOK()) { if (REW.snaps.length) rewClear(); return; }
  const t0 = performance.now(), sn = rewPack(); REW.cost = performance.now() - t0; REW.snaps.push(sn); REW.bytes += sn.bytes; rewTrim();
}
function rewNote() {
  const n = REW.snaps.length, span = n > 1 ? (REW.snaps[n - 1].rt - REW.snaps[0].rt) / 1000 : 0;
  return !SET.rewOn ? 'Off: nothing is kept.' : !undoOK() ? 'This setup keeps none: its chips, beams, lasers or ramp cannot be put back.' : `Now: ${n} snapshots, ${span.toFixed(0)} s back, ${(REW.bytes / 1048576).toFixed(1)} MB.`;
}
function rewOpen() {
  if (REW.open) return;
  if (!SET.rewOn) { log('tool', 'Rewind is off (Settings → General)'); return; }
  if (!undoOK()) { log('tool', 'Rewind keeps nothing in this setup: its chips, beams, lasers or ramp cannot be put back'); return; }
  if (!REW.snaps.length) { log('tool', 'Nothing kept yet to rewind to: it keeps the world while it runs'); return; }
  REW.wasRun = UI.running; setRunning(false); REW.now = rewPack(); REW.open = true; REW.i = REW.snaps.length;
  const sl = $('rewSlider'); sl.max = String(REW.snaps.length); sl.value = String(REW.i);
  $('rewBar').hidden = false; $('stage').classList.add('rewinding'); rewLabel();
}
function rewGo(i) {
  if (!REW.open) return;
  i = clamp(Math.round(i), 0, REW.snaps.length); if (i === REW.i) return;
  REW.i = i; $('rewSlider').value = String(i); rewRestore(i === REW.snaps.length ? REW.now : REW.snaps[i]); rewLabel();
}
function rewStep(d) { if (REW.open) rewGo(REW.i + d); }
/* The event browser (Log tab): back to the last snapshot before simulated time t, in slow motion, ready to play on. */
function rewToEvent(t) {
  if (!REW.snaps.length || REW.snaps[0].t >= t) { log('tool', 'That event is further back than the rewind keeps (Settings → General → Rewind)'); return; }
  rewOpen(); if (!REW.open) return;
  let i = 0; for (let k = 0; k < REW.snaps.length; k++) if (REW.snaps[k].t < t) i = k;
  rewGo(i);
  if (!W.slowHold) toggleSlowmo();
  log('tool', `Rewound to ${fmtTime((t - REW.snaps[i].t) * PHYS.TU_S)} before the event: Play from here to watch it again, in slow motion`);
}
function rewLabel() {
  const i = REW.i, sn = i === REW.snaps.length ? REW.now : REW.snaps[i], ago = (REW.now.rt - sn.rt) / 1000;
  $('rewT').textContent = i === REW.snaps.length ? 'now' : `−${ago.toFixed(ago < 10 ? 1 : 0)} s · ${fmtTime(sn.t * PHYS.TU_S)}`;
  $('rewBack').disabled = i <= 0; $('rewFwd').disabled = i >= REW.snaps.length; $('rewPlay').disabled = i === REW.snaps.length;
}
function rewClose(restoreNow) {
  if (!REW.open) return;
  if (restoreNow && REW.i !== REW.snaps.length) rewRestore(REW.now);
  REW.open = false; $('rewBar').hidden = true; $('stage').classList.remove('rewinding');
}
function rewLive() { const run = REW.wasRun; rewClose(true); setRunning(run); }
function rewCommit(resume = true) { // carry on from the moment shown
  if (!REW.open) return;
  if (REW.i < REW.snaps.length) {
    const d = rewUnpack(REW.now), sn = { d, t: REW.now.t, cam: [R.s, R.cx, R.cy], label: 'Rewind', n: d.parts.length * 60 + 200 }; // (Ctrl+Z: back to before it)
    UNDO.back.push(sn); UNDO.size += sn.n; UNDO.fwd.length = 0;
    for (let j = REW.i + 1; j < REW.snaps.length; j++) REW.bytes -= REW.snaps[j].bytes;
    REW.snaps.length = REW.i + 1; log('tool', `Rewound ${$('rewT').textContent.split(' ·')[0].replace('−', '')} and carried on from there`);
  }
  REW.open = false; $('rewBar').hidden = true; $('stage').classList.remove('rewinding'); REW.last = performance.now();
  { let k = GR.t.length; while (k > 0 && GR.t[k - 1] > W.t) k--; const cut = GR.t.length - k; if (cut > 0) { GR.t.length = k; GR.rt.length = k; for (const c in GR.cols) GR.cols[c].length = k; for (const [, o] of GR.sp) o.v.length = k; } } // (the graph, from there too)
  if (W.hist && W.hist.t) { const H = W.hist; let k = H.t.length; while (k > 0 && H.t[k - 1] > W.t) k--; H.t.length = k; H.T.length = k; H.bath.length = k; }
  if (resume) setRunning(true);
}
function rewInit() {
  $('bRewind').onclick = () => (REW.open ? rewLive() : rewOpen());
  $('rewSlider').addEventListener('input', (e) => { REW.pend = +e.target.value; requestAnimationFrame(() => { if (REW.pend >= 0) { const v = REW.pend; REW.pend = -1; rewGo(v); } }); });
  $('rewBack').onclick = () => rewStep(-1); $('rewFwd').onclick = () => rewStep(1);
  $('rewPlay').onclick = () => rewCommit(); $('rewLive').onclick = () => rewLive();
}

/* ------------------------------------------------------------------ the Data tab's graph */
/* Every half second of watching while it runs: the temperatures, the counts, the pressure, the energy ledger and
   how many there are of each species; the quantities chosen are drawn as strips, and all of it exports as CSV. */
const GR = { t: [], rt: [], cols: {}, sp: new Map(), last: 0, max: 2400 };
const GR_FIX = [['T', 'Temperature', (v) => fmtT(v)], ['Te', 'Electron temperature', (v) => fmtT(v)], ['n', 'Particles', (v) => Math.round(v).toLocaleString('en-US')],
  ['freeE', 'Free electrons', (v) => Math.round(v).toLocaleString('en-US')], ['ion', 'Ionized atoms', (v) => (100 * v).toFixed(1) + '%'], ['P', 'Wall pressure', (v) => fmtSI(v, pUnit(), 2)],
  ['chem', 'Chemical heat released', (v) => fmtE(v)], ['nuc', 'Nuclear energy released', (v) => fmtE(v)], ['esc', 'Energy escaped', (v) => fmtE(v)],
  ['pv', 'Graphed particle: speed', (v) => fmtSpeed(v)], ['pk', 'Graphed particle: kinetic energy', (v) => fmtE(v)], ['pd', 'Graphed particle: distance from where it started', (v) => fmtA(v)]];
/* One particle to follow on the graph (right-click it → Graph it): its speed, energy and how far it has gone. */
function grFollow(p) {
  GR.track = p; GR.track0 = [p.x, p.y];
  const sel = grSel(); for (const c of ['pv', 'pk']) if (!sel.includes(c)) sel.push(c);
  try { store('graphSel', JSON.stringify(sel)); } catch (e) { /* (kept for this visit only) */ }
  log('tool', `Graphing ${speciesLabel(p)}: its speed and energy every half second (Data tab)`);
  showTab('data', true);
}
function grClear() { GR.t.length = 0; GR.rt.length = 0; GR.cols = {}; GR.sp = new Map(); GR.track = null; }
function grSel() { try { const a = JSON.parse(store('graphSel') || 'null'); return Array.isArray(a) ? a : ['T', 'n']; } catch (e) { return ['T', 'n']; } }
function grTick(now) {
  if (!UI.running || UI.menu || now - GR.last < 500) return;
  GR.last = now;
  const m = measure(), sp = speciesCounts(false), L = W.ledger; let mols = 0; for (const [, e] of sp) mols += e.n;
  let P = NaN; try { const pr = wallPressure(mols, m.T); if (pr && pr.ok) P = pr.P; } catch (e) { /* (no walls) */ }
  const q = GR.track && !GR.track.dead ? GR.track : null, qv = q ? (q.rad ? q.sp : Math.hypot(q.vx, q.vy)) : NaN;
  const row = { pv: qv, pk: q ? keOf(q) : NaN, pd: q ? Math.hypot(q.x - GR.track0[0], q.y - GR.track0[1]) : NaN, T: m.T, Te: m.Te, n: W.parts.reduce((a, p) => a + (p.dead ? 0 : 1), 0), freeE: m.freeE || 0, ion: m.ionFrac, P, chem: L.chem, nuc: L.nuc, esc: L.escaped };
  const k = GR.t.length; GR.t.push(W.t); GR.rt.push(now / 1000);
  for (const [c] of GR_FIX) (GR.cols[c] || (GR.cols[c] = new Array(k).fill(NaN))).push(row[c]);
  for (const [key, e] of sp.slice(0, 16)) if (!GR.sp.has(key)) GR.sp.set(key, { name: e.name, col: e.col, v: new Array(k).fill(0) });
  const now2 = new Map(sp.map(([key, e]) => [key, e.n]));
  for (const [key, o] of GR.sp) o.v.push(now2.get(key) || 0);
  if (GR.t.length > GR.max) { const cut = GR.t.length - GR.max; GR.t.splice(0, cut); GR.rt.splice(0, cut); for (const c in GR.cols) GR.cols[c].splice(0, cut); for (const [, o] of GR.sp) o.v.splice(0, cut); }
}
function grSeries() { // [id, label, values, fmt, colour]
  const out = GR_FIX.filter(([c]) => GR.cols[c] && GR.cols[c].some(Number.isFinite)).map(([c, l, f]) => [c, l, GR.cols[c], f, null]);
  for (const [key, o] of [...GR.sp].sort((a, b) => b[1].v[b[1].v.length - 1] - a[1].v[a[1].v.length - 1]).slice(0, 10)) out.push(['sp:' + key, key + (o.name ? ' (' + o.name + ')' : ''), o.v, (v) => Math.round(v).toLocaleString('en-US'), o.col]);
  return out;
}
function drawGraph() {
  const all = grSeries(), sel = grSel(), chosen = all.filter(s => sel.includes(s[0]));
  const box = $('gSel'), sig = all.map(s => s[0]).join('|') + '#' + sel.join('|');
  if (box.dataset.sig !== sig) { box.dataset.sig = sig; box.innerHTML = all.map(([id, l]) => `<button data-g="${esc(id)}" aria-pressed="${sel.includes(id)}">${esc(l)}</button>`).join(''); }
  const cv = chartCv('chG'), rows = Math.max(1, chosen.length); chartH(cv, (rows * 64 + 6) + 'px');
  const r = chartCtx(cv); if (!r) return; const [ctx, w, h] = r, n = GR.t.length;
  $('gNote').textContent = n ? `${n.toLocaleString('en-US')} points over ${fmtTime((GR.t[n - 1] - GR.t[0]) * PHYS.TU_S)}` : '';
  if (n < 2 || !chosen.length) { ctx.fillStyle = cssVar('--muted'); ctx.font = '12px ' + cssVar('--font-ui'); ctx.fillText(n < 2 ? 'Collecting while it runs …' : 'Pick something to plot', 10, 20); return; }
  const rh = (h - 6) / rows, fx = (i) => 6 + i / (n - 1) * (w - 12), pal = ['--hot', '--accent', '--good', '--warn'], rowsY = [];
  chosen.forEach(([id, label, v, fmt, col], k) => {
    const y0 = 3 + k * rh; let lo = Infinity, hi = -Infinity; for (const x of v) if (Number.isFinite(x)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    if (!Number.isFinite(lo)) return; const lo0 = lo, hi0 = hi, flat = hi - lo < 1e-12 * Math.max(1, Math.abs(hi)); if (flat) { lo -= 1; hi += 1; } // (lo0, hi0: the range told; a steady value is drawn across the middle, 0.94)
    const fy = (x) => y0 + rh - 6 - (x - lo) / (hi - lo) * (rh - 22);
    ctx.strokeStyle = cssVar('--line'); ctx.lineWidth = 1; if (k) { ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(w, y0); ctx.stroke(); }
    ctx.strokeStyle = col || cssVar(pal[k % pal.length]); ctx.lineWidth = 1.6; ctx.beginPath(); let on = false;
    for (let i = 0; i < n; i++) { if (!Number.isFinite(v[i])) { on = false; continue; } const x = fx(i), y = fy(v[i]); if (on) ctx.lineTo(x, y); else { ctx.moveTo(x, y); on = true; } }
    ctx.stroke();
    ctx.fillStyle = cssVar('--fg'); ctx.font = '600 11px ' + cssVar('--font-ui'); ctx.textAlign = 'left'; ctx.fillText(label, 8, y0 + 13);
    const lw = ctx.measureText(label).width;
    ctx.fillStyle = cssVar('--muted'); ctx.font = '11px ' + cssVar('--font-data'); ctx.textAlign = 'right';
    const last = [...v].reverse().find(Number.isFinite), full = `${fmt(last)}   ${flat ? '(steady)' : `(${fmt(lo0)} – ${fmt(hi0)})`}`;
    ctx.fillText(lw + 16 + ctx.measureText(full).width <= w - 8 ? full : fmt(last), w - 8, y0 + 13); ctx.textAlign = 'left'; // (narrow: the value alone, clear of the name)
    rowsY[k] = { y0, fy, v, fmt, label, col: col || cssVar(pal[k % pal.length]) };
  });
  chartHov(cv, (x, y) => { // (the row pointed at: its value at that moment)
    const k = clamp(Math.floor((y - 3) / rh), 0, rows - 1), R0 = rowsY[k]; if (!R0) return null;
    const i = chartNearI(x, n, fx); if (i < 0) return null; const v = R0.v[i];
    return { x: fx(i), y: Number.isFinite(v) ? R0.fy(v) : NaN, col: R0.col, lines: [`${R0.label}: ${Number.isFinite(v) ? R0.fmt(v) : '—'}`, `at ${fmtTime(GR.t[i] * PHYS.TU_S)} (${fmtNum(GR.rt[i] - GR.rt[0], 3)} s of watching)`] };
  });
}
function grCsv() {
  const n = GR.t.length; if (!n) { log('tool', 'Nothing recorded yet for the graph'); return; }
  const fix = GR_FIX.filter(([c]) => GR.cols[c]), sp = [...GR.sp];
  const q = (x) => '"' + String(x).replace(/"/g, '""') + '"';
  const head = ['simulated time (s)', 'watching time (s)', ...fix.map(([, l]) => l + ({ T: ' (K)', Te: ' (K)', P: ` (${pUnit()})`, chem: ' (eV)', nuc: ' (eV)', esc: ' (eV)', ion: ' (fraction)' }[fix.find(f => f[1] === l)[0]] || '')), ...sp.map(([k, o]) => k + (o.name ? ' ' + o.name : ''))].map(q).join(',');
  const lines = [head];
  for (let i = 0; i < n; i++) lines.push([(GR.t[i] * PHYS.TU_S).toExponential(6), (GR.rt[i] - GR.rt[0]).toFixed(2), ...fix.map(([c]) => (Number.isFinite(GR.cols[c][i]) ? +GR.cols[c][i].toPrecision(7) : '')), ...sp.map(([, o]) => o.v[i])].join(','));
  fileSave(`atom-forge-${(UI.preset || 'world').replace(/[^a-z0-9-]/gi, '')}-graph.csv`, lines.join('\n') + '\n', 'text/csv').then((ok) => { if (ok) log('tool', `Graph exported: ${n} rows, ${lines[0].split(',').length} columns`); });
}
function grInit() {
  $('gSel').onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; const id = b.dataset.g, sel = grSel(), i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else sel.push(id); store('graphSel', JSON.stringify(sel.slice(-6))); drawGraph(); };
  bindSeg('segPair', (v) => { UI.pairKey = v; UI.pairKeySet = true; drawPairs(); });
  $('feyPrev').onclick = () => { FEY.follow = false; FEY.i = Math.max(0, FEY.i - 1); drawFey(); }; // (1.39.3)
  $('feyNext').onclick = () => { const n = (W.fey || []).length; FEY.i = Math.min(n - 1, FEY.i + 1); FEY.follow = FEY.i >= n - 1 ? true : false; drawFey(); };
  bindSeg('segDet', (v) => { UI.detMode = v; drawDet(); });
  $('detPick').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { UI.detSel = +b.dataset.v; drawDet(); } };
  $('detClr').onclick = () => { const scr = W.objs.filter(o => o.kind === 'screen'), ob = scr[UI.detSel || 0]; if (ob) objClearHits(ob); drawDet(); };
  $('pairSub').onchange = (e) => { UI.pairSub = e.target.checked; drawPairs(); };
  $('pairClr').onclick = () => { for (const k in PAIRS.h) { PAIRS.h[k].fill(0); PAIRS.ls[k].fill(0); } PAIRS.n = 0; PAIRS.ev.clear(); drawPairs(); };
  $('gCsv').onclick = () => grCsv(); $('gClr').onclick = () => { grClear(); drawGraph(); };
}

/* Detector screens (1.02): what each caught, as a histogram in the Data tab: where along it the hits landed (light and
   particles apart, from its first end) or their energies (a log scale, 0.01 eV to 10 GeV). */
function drawDet() {
  const sec = $('dDetSec'), scr = W.objs.filter(o => o.kind === 'screen'); sec.hidden = !scr.length; if (sec.hidden) return;
  UI.detSel = clamp(UI.detSel || 0, 0, scr.length - 1); const ob = scr[UI.detSel], H = ob.hits || (objClearHits(ob), ob.hits), mode = UI.detMode || 'where';
  const pick = $('detPick'), sig = scr.length + ':' + UI.detSel;
  if (pick.dataset.sig !== sig) { pick.dataset.sig = sig; pick.innerHTML = scr.length > 1 ? scr.map((o, i) => `<button data-v="${i}" aria-pressed="${i === UI.detSel}">Screen ${i + 1}</button>`).join('') : ''; pick.hidden = scr.length < 2; }
  setSegValue('segDet', mode);
  const r = chartCtx(chartCv('chDet')); if (!r) return; const [ctx, w, h] = r, L = objLen(ob);
  $('detNote').textContent = `${H.n.toLocaleString('en-US')} hits: ${H.parts.toLocaleString('en-US')} particles, ${H.light.toLocaleString('en-US')} photons; ${fmtE(H.E)} in all · ${Math.round(L)} Å long`;
  if (!H.n) { ctx.fillStyle = cssVar('--muted'); ctx.font = '12px ' + cssVar('--font-ui'); ctx.fillText('No hits yet', 10, 20); return; }
  const where = mode === 'where', nb = where ? POS_BINS : OBJ_BINS, A = where ? (H.posP || []) : H.bins, B = where ? (H.posL || []) : null;
  let top = 1; for (let i = 0; i < nb; i++) top = Math.max(top, (A[i] || 0) + (B ? B[i] || 0 : 0));
  const x0 = 6, pw = w - 12, bh = h - 28, bw = pw / nb;
  for (let i = 0; i < nb; i++) {
    const a = (A[i] || 0) / top * bh, b = B ? (B[i] || 0) / top * bh : 0;
    ctx.fillStyle = cssVar('--good'); if (a) ctx.fillRect(x0 + i * bw, 12 + bh - a, Math.max(1, bw - 1), a);
    if (b) { ctx.fillStyle = '#a787ff'; ctx.fillRect(x0 + i * bw, 12 + bh - a - b, Math.max(1, bw - 1), b); }
  }
  ctx.font = '10.5px ' + cssVar('--font-data'); ctx.fillStyle = cssVar('--muted'); ctx.textAlign = 'left';
  ctx.fillText(top.toLocaleString('en-US') + ' max', x0, 10);
  if (where) { ctx.fillText('0', x0, h - 2); ctx.textAlign = 'center'; ctx.fillText(`${Math.round(L / 2)} Å`, x0 + pw / 2, h - 2); ctx.textAlign = 'right'; ctx.fillText(`${Math.round(L)} Å along it`, x0 + pw, h - 2); }
  else { ctx.fillText('0.01 eV', x0, h - 2); ctx.textAlign = 'center'; ctx.fillText('1 keV', x0 + pw * 10 / 24, h - 2); ctx.fillText('1 MeV', x0 + pw * 16 / 24, h - 2); ctx.textAlign = 'right'; ctx.fillText('10 GeV', x0 + pw, h - 2); }
  ctx.textAlign = 'left';
  chartHov(chartCv('chDet'), (x) => {
    const i = Math.floor((x - x0) / bw); if (i < 0 || i >= nb) return null;
    const a = A[i] || 0, b = B ? B[i] || 0 : 0, yy = 12 + bh - (a + b) / top * bh;
    if (where) return { x: x0 + (i + 0.5) * bw, y: yy, lines: [`${fmtNum(i * L / nb, 3)}–${fmtNum((i + 1) * L / nb, 3)} Å along it`, `${a.toLocaleString('en-US')} particle${a === 1 ? '' : 's'}, ${b.toLocaleString('en-US')} photon${b === 1 ? '' : 's'}`] };
    return { x: x0 + (i + 0.5) * bw, y: yy, lines: [`${fmtE(Math.pow(10, OBJ_LO + i / 2))} – ${fmtE(Math.pow(10, OBJ_LO + (i + 1) / 2))}`, `${a.toLocaleString('en-US')} hit${a === 1 ? '' : 's'}`] };
  });
}
/* (1.27, item 31) The Z line-shape scan, as LEP did it in 1990–95: the beams stepped from 44.5 to 47.5 GeV each (√s about
   88–94 GeV: the linac's beams arrive 1–5% below their setting, so each collision's own √s is what is binned), ZSCAN.per
   collisions at each; every e⁺e⁻ collision above 10 GeV is recorded (eeEvent: its √s, its total cross section, whether
   it made a Z, and from the Z's decay whether hadrons). The measured cross section in a 1 GeV bin is the share of its
   collisions that made Z → hadrons times the total cross section there: what LEP's event count over its luminosity is
   (the luminosity measured from the total). The line is the model's: Born, or with the beams' own radiation when
   Resonance widths and heavy flavour is on (item 29). */
const ZSCAN = { pts: [44.5, 45, 45.5, 46, 46.5, 47, 47.5], per: 30, lo: 86, hi: 96 };
function zscanCan(C, A, B) { return !!C && C.kind !== 'ring' && A.lep && B.lep && A.anti !== B.anti && !A.exo && !B.exo && C.E > 3e10 && C.E < 6e10; }
function zscanStart() {
  const C = W.collider; if (!C) return;
  W.zscan = { run: true, i: 0, at: 0, rec: [], tot: 0, last: null, a: C.a, b: C.b };
  setColliderEnergy(ZSCAN.pts[0] * 1e9, null); W.zscan.a = W.collider.a; W.zscan.b = W.collider.b;
  log('tool', `Z scan: ${ZSCAN.pts.length} beam energies from ${ZSCAN.pts[0]} to ${ZSCAN.pts[ZSCAN.pts.length - 1]} GeV each, ${ZSCAN.per} collisions at each; the Data tab draws it`);
}
function zscanTick() {
  const Z = W.zscan; if (!Z || !Z.run) return;
  const C = W.collider; if (!C || C.a !== Z.a || C.b !== Z.b) { Z.run = false; return; } // (the collider changed: the scan ends)
  if (Z.rec.length - Z.at < ZSCAN.per) return;
  Z.i++; Z.at = Z.rec.length;
  if (Z.i >= ZSCAN.pts.length) { Z.run = false; log('tool', `Z scan done: ${Z.rec.length} collisions`); if (UI.tab === 'lab' && $('gCollider')) syncCollider(); return; }
  setColliderEnergy(ZSCAN.pts[Z.i] * 1e9, null); if (UI.tab === 'lab' && $('gCollider')) syncCollider();
}
/* The scan's points: [√s (GeV, the bin's mean), σ (nb), its error, collisions] in 1 GeV bins. */
function zscanPoints(Z) {
  const B = [];
  for (const r of Z.rec) { if (r.rs < ZSCAN.lo || r.rs >= ZSCAN.hi) continue; const i = Math.floor(r.rs - ZSCAN.lo), b = B[i] || (B[i] = { n: 0, h: 0, x: 0, t: 0 }); b.n++; b.x += r.rs; b.t += r.tot; if (r.had) b.h++; }
  return B.map(b => b && b.n >= 3 ? [b.x / b.n, b.h / b.n * b.t / b.n, b.h ? b.h / b.n * b.t / b.n / Math.sqrt(b.h) : b.t / b.n / b.n, b.n] : null).filter(Boolean);
}
const zscanModel = (g) => 0.69911 * (RP.res ? eeISR(g * g).Z : ewEE(g * g).Z); // (σ(e⁺e⁻ → Z → hadrons), nb)
function drawZScan() {
  const sec = $('dZsSec'), Z = W.zscan; sec.hidden = !Z || !Z.rec.length; if (sec.hidden) return;
  const r = chartCtx(chartCv('chZs')); if (!r) return; const [ctx, w, h] = r, pts = zscanPoints(Z);
  const x0 = 34, x1 = w - 8, y0 = h - 18, y1 = 10, top = 45, X = (g) => x0 + (g - ZSCAN.lo) / (ZSCAN.hi - ZSCAN.lo) * (x1 - x0), Y = (v) => y0 - Math.min(top, v) / top * (y0 - y1);
  ctx.strokeStyle = cssVar('--muted'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
  ctx.font = '10.5px ' + cssVar('--font-data'); ctx.fillStyle = cssVar('--muted');
  for (let g = ZSCAN.lo; g <= ZSCAN.hi; g += 2) { ctx.textAlign = 'center'; ctx.fillText(String(g), X(g), h - 4); }
  ctx.textAlign = 'right'; for (const v of [0, 10, 20, 30, 40]) ctx.fillText(String(v), x0 - 4, Y(v) + 3);
  ctx.strokeStyle = cssVar('--accent'); ctx.lineWidth = 1.5; ctx.beginPath();
  for (let g = ZSCAN.lo; g <= ZSCAN.hi + 1e-9; g += 0.05) { const v = zscanModel(g); if (g === ZSCAN.lo) ctx.moveTo(X(g), Y(v)); else ctx.lineTo(X(g), Y(v)); }
  ctx.stroke();
  ctx.fillStyle = cssVar('--hot'); ctx.strokeStyle = cssVar('--hot'); ctx.lineWidth = 1;
  for (const [g, s, e] of pts) { ctx.beginPath(); ctx.moveTo(X(g), Y(s - e)); ctx.lineTo(X(g), Y(s + e)); ctx.stroke(); ctx.beginPath(); ctx.arc(X(g), Y(s), 3, 0, 2 * Math.PI); ctx.fill(); }
  ctx.textAlign = 'left'; ctx.fillStyle = cssVar('--muted'); ctx.fillText('σ (nb)', x0 + 4, y1 + 2); ctx.textAlign = 'right'; ctx.fillText('√s (GeV)', x1, y0 - 4); ctx.textAlign = 'left';
  chartHov(chartCv('chZs'), (x, y) => { // (a measured point near, else the model's line at that √s)
    let best = null, bd = 12; for (const p of pts) { const dd = Math.hypot(X(p[0]) - x, Y(p[1]) - y); if (dd < bd) { bd = dd; best = p; } }
    if (best) return { x: X(best[0]), y: Y(best[1]), col: cssVar('--hot'), lines: [`√s ${best[0].toFixed(2)} GeV: σ ${best[1].toFixed(2)} ± ${best[2].toFixed(2)} nb`, `measured, ${best[3].toLocaleString('en-US')} collisions`, `the model: ${zscanModel(best[0]).toFixed(2)} nb`] };
    const g = ZSCAN.lo + (x - x0) / (x1 - x0) * (ZSCAN.hi - ZSCAN.lo); if (g < ZSCAN.lo || g > ZSCAN.hi) return null;
    const v = zscanModel(g); return { x, y: Y(v), col: cssVar('--accent'), lines: [`√s ${g.toFixed(2)} GeV`, `the model: σ ${v.toFixed(2)} nb`] };
  });
  const pk = pts.reduce((m, p) => (p[1] > m[1] ? p : m), [0, 0, 0]);
  $('dZsNote').textContent = `${Z.rec.length.toLocaleString('en-US')} collisions${Z.run ? `, scanning: beams at ${ZSCAN.pts[Z.i]} GeV each (${Z.i + 1} of ${ZSCAN.pts.length})` : ''}. Dots: σ(e⁺e⁻ → Z → hadrons) measured in each 1 GeV bin of the collisions' own √s, the share of collisions that made it times the total cross section there (LEP's events over its luminosity), with its statistical error; ${pk[1] ? `highest ${fmtNum(pk[1], 3)} nb at ${fmtNum(pk[0], 3)} GeV. ` : ''}Line: the model, ${RP.res ? 'with the beams\u2019 own radiation (Resonance widths and heavy flavour on): the peak 30.6 nb at 91.2 GeV, measured at LEP 30.5' : 'Born: the peak 41.5 nb at 91.19 GeV (with the beams\u2019 own radiation, which Resonance widths and heavy flavour turns on, 30.6; measured at LEP 30.5)'}. The Z's width, 2.50 GeV, is what three kinds of light neutrino give.`;
}
/* (1.39.3 item 117; the owner: "Feynman diagrams of events") A schematic Feynman diagram of each event the chamber
   captions (W.fey, kept by nucEvent: the last 40 with an arrow in their text), drawn from what went in and came out
   (parsed from the caption, "a + b → c + d") and the force, judged from them: neutrinos or a lepton changing kind, the
   weak force (a W, a Z when nothing changes charge); only leptons and photons, or hadrons giving off photons, the
   electromagnetic (a photon); hadrons and nuclei only, the strong (a gluon); a W, Z, Higgs or Z′ decaying, the boson
   itself at one vertex. Topology: a decay, the particle in, a vertex, the one that carries on (its baryon number) out
   and the force's carrier to a second vertex with the rest; a particle and its antiparticle, the s-channel (both into
   one vertex, the carrier, the products from the other); two that both come through, the t-channel (the carrier
   exchanged between them). It is drawn at the level of the particles, not their quarks, and at tree level: a loop
   (π⁰ → γγ, through a quark triangle) is a shaded blob. Many products are one band ("n hadrons"). */
const FEY = { i: -1 };
function feyTok(t) { // ("2π⁰" → two π⁰; "13 hadrons" → one band; "u ū" → two quarks)
  t = t.trim().replace(/\s*\(.*$/, '').replace(/ in .*$/, ''); if (!t || t === '…') return [];
  if (/^\S{1,2} \S{1,2}$/.test(t)) return t.split(' '); // (a quark pair: "u ū")
  const m = /^(\d+)\s*(.+)$/.exec(t); if (!m) return [t];
  const n = +m[1], l = m[2]; return n <= 3 && !/hadron|jet|pion|meson|particle/.test(l) ? Array(n).fill(l) : [`${n} ${l}`];
}
function feyParse(text) {
  text = text.replace(/e⁺ hits the wall/, 'e⁺ + e⁻');
  const a = text.indexOf('→'); if (a < 0) return null;
  let L = text.slice(0, a), Rt = text.slice(a + 1); const c = L.lastIndexOf(': '); if (c >= 0) L = L.slice(c + 2);
  Rt = Rt.replace(/\s*\(.*$/, '').replace(/[:;,].*$/, '');
  const ins = L.split(' + ').flatMap(feyTok), outs = Rt.split(' + ').flatMap(feyTok);
  return ins.length && outs.length && ins.length <= 2 ? { ins, outs } : null;
}
const FEY_LEP = /^(e|μ|τ)[⁺⁻]$/, FEY_NU = /^ν/, FEY_BOS = /^(W[⁺⁻]|Z⁰|H⁰|Z′)$/, FEY_Q = /^[udscbt]̄?$/;
const feyNuc = (l) => /^[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(l) || /^(α|d|t|h|[A-Z][a-z]?[₀-₉⁺⁻]*)$/.test(l) && !/^(H⁰|W|Z)/.test(l) || /[₀-₉]/.test(l);
const feyBar = (l) => feyNuc(l) || /^(p|n|Λ|Σ|Ξ|Ω|Δ|N|P|d\*)/.test(l) || /^(p̄|n̄|Λ̄|Σ̄|Ξ̄|Ω̄)/.test(l);
const FEY_QK = { p: 1, 'p̄': -1, n: 0, 'n̄': 0, d: 1, t: 1, h: 2, 'α': 2, 'Λ': 0, 'Λ̄': 0, 'γ': 0 };
function feyQ(l) { // (a label's charge: its signs, or a known particle's, or a bare nucleus's Z from its symbol)
  const sg = (l.match(/⁺/g) || []).length - (l.match(/⁻/g) || []).length; if (sg || /⁰/.test(l)) return sg;
  if (l in FEY_QK) return FEY_QK[l];
  const m = /^[⁰¹²³⁴⁵⁶⁷⁸⁹]+([A-Z][a-z]?)$/.exec(l); if (m) { const Z = ELEMENTS.findIndex(e => e && e.sym === m[1]); if (Z > 0) return Z; }
  return 0;
}
function feyAnti(a, b) { const sw = (s) => s.replace(/⁺/g, '\u0001').replace(/⁻/g, '⁺').replace(/\u0001/g, '⁻'); return a !== b && (sw(a) === b || a.replace('̄', '') === b.replace('̄', '') && a.includes('̄') !== b.includes('̄')); }
let _feyTau = null;
function feyTau(l) { // (a particle's mean life from its label, for telling a weak decay from a strong one)
  if (!_feyTau) { _feyTau = new Map(); for (const d of Object.values(XP)) if (d && d.lab && !_feyTau.has(d.lab)) _feyTau.set(d.lab, d.tau); }
  return _feyTau.get(l);
}
function feyPlan(f) {
  const I = f.ins, O = f.outs, all = I.concat(O), nu = all.some(l => FEY_NU.test(l)), lepOut = O.some(l => FEY_LEP.test(l)), dark = all.some(l => l === 'χ' || l === 'a');
  const elastic = I.length === 2 && O.length === 2 && I.slice().sort().join() === O.slice().sort().join();
  if (I.length === 1) {
    const x = I[0];
    if (FEY_BOS.test(x)) return { force: x[0] === 'H' ? 'the Higgs boson’s couplings' : x === 'Z′' ? 'a hypothetical force' : 'weak', med: null, topo: 'emit0' };
    if (x === 'γ') return { force: 'electromagnetic (in a nucleus’s field)', med: null, topo: 'emit0' };
    if (FEY_LEP.test(x)) { const k = O.findIndex(l => FEY_NU.test(l) && l.includes(x[0])); return k >= 0 ? { force: 'weak', med: feyQ(x) > 0 ? 'W⁺' : 'W⁻', topo: 'decay', carry: k } : { force: 'weak', med: 'W', topo: 'emit0' }; }
    const tau = feyTau(x), k = feyBar(x) ? O.findIndex(feyBar) : -1, carryQ = k >= 0 ? feyQ(O[k]) : 0, w = feyQ(x) - carryQ;
    if (O.every(l => l === 'γ')) return { force: 'electromagnetic', med: null, topo: 'loop' };
    if (!nu && O.length >= 2 && O.filter(l => FEY_LEP.test(l)).length === 2 && !feyQ(x) && O.filter(l => FEY_LEP.test(l)).every(l => l[0] === O.find(q => FEY_LEP.test(q))[0])) return { force: 'electromagnetic', med: 'γ', topo: O.length === 2 ? 'annih1' : 'emit', carry: -1 }; // (J/ψ → e⁺e⁻: through a virtual photon)
    if (nu || lepOut || (tau > 1e-15 && !O.includes('γ'))) return k >= 0 ? { force: 'weak', med: w > 0 ? 'W⁺' : w < 0 ? 'W⁻' : 'Z⁰', topo: 'decay', carry: k } : { force: 'weak', med: feyQ(x) > 0 ? 'W⁺' : feyQ(x) < 0 ? 'W⁻' : 'W', topo: 'annih1' };
    if (O.includes('γ')) return { force: 'electromagnetic', med: null, topo: 'emit', carry: k };
    return { force: feyNuc(x) ? 'strong (nuclear)' : 'strong', med: null, topo: 'emit', carry: k };
  }
  if (dark) return { force: 'unknown (hypothetical)', med: '?', topo: 't' };
  if (elastic) { const neutral = I.some(l => !feyQ(l) && !/^[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(l) && !/^(α|d|t|h|p)$/.test(l)); return neutral ? { force: 'strong (nuclear)', med: 'g', topo: 't' } : { force: 'electromagnetic (Coulomb)', med: 'γ', topo: 't' }; }
  const lp = I.every(l => FEY_LEP.test(l)) && feyQ(I[0]) === -feyQ(I[1]);
  if (lp) {
    if (O.length === 1) return { force: FEY_BOS.test(O[0]) ? 'weak (electroweak)' : 'electromagnetic', med: null, topo: 'merge' };
    if (O.every(l => l === 'γ')) return { force: 'electromagnetic', med: I[0][0], topo: 'tt' };
    return { force: 'electromagnetic (a Z near 91 GeV)', med: 'γ', topo: 's' };
  }
  if (nu) return { force: 'weak', med: 'W', topo: 't' };
  if (O.length === 1) return { force: feyNuc(O[0]) ? 'strong (nuclear)' : 'strong', med: null, topo: 'merge' };
  return { force: I.some(feyNuc) ? 'strong (nuclear): many nucleons at once' : 'strong', med: null, topo: 'blob' };
}
function drawFey() {
  const F = W.fey || [], sec = $('dFeySec'); sec.hidden = !F.length; if (sec.hidden) return;
  if (FEY.i < 0 || FEY.i >= F.length || FEY.follow !== false) FEY.i = F.length - 1;
  const e = F[FEY.i], f = feyParse(e.text);
  $('feyWhich').textContent = `${FEY.i + 1} of ${F.length}${FEY.i === F.length - 1 ? ' (the latest)' : ''}`;
  $('feyPrev').disabled = FEY.i <= 0; $('feyNext').disabled = FEY.i >= F.length - 1;
  const r = chartCtx(chartCv('chFey')); if (!r) return; const [ctx, w, h] = r;
  if (!f) { ctx.fillStyle = cssVar('--muted'); ctx.font = '12px ' + cssVar('--font-ui'); ctx.fillText('No diagram for this one', 10, 20); $('feyNote').textContent = e.text; return; }
  const P = feyPlan(f), col = cssVar('--text') || '#ccc', acc = cssVar('--accent'), hot = cssVar('--hot');
  ctx.lineWidth = 1.6; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.font = '12px ' + cssVar('--font-data'); ctx.textBaseline = 'middle';
  const line = (x0, y0, x1, y1) => { ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  const band = (x0, y0, x1, y1) => { ctx.save(); ctx.strokeStyle = acc; ctx.lineWidth = 7; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore(); };
  const leg = (x0, y0, x1, y1, lab) => { if (/^\d+ /.test(lab)) band(x0, y0, x1, y1); else if (lab === 'γ') feyWave(ctx, x0, y0, x1, y1, col); else line(x0, y0, x1, y1); };
  const lab = (x, y, t, al) => { ctx.fillStyle = col; ctx.textAlign = al; ctx.fillText(t, x, y); };
  const dot = (x, y) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3, 0, 2 * Math.PI); ctx.fill(); };
  const prop = (x0, y0, x1, y1) => { if (P.med === 'g') feyGluon(ctx, x0, y0, x1, y1, hot); else if (P.med === '?' ) { ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = hot; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore(); } else feyWave(ctx, x0, y0, x1, y1, hot);
    ctx.fillStyle = hot; ctx.textAlign = 'left'; ctx.fillText(P.med, (x0 + x1) / 2 + 8, (y0 + y1) / 2 - 8); };
  const fan = (vx, vy, outs, xR, top, bot) => { const n = outs.length; outs.forEach((o, i) => { const y = n === 1 ? (top + bot) / 2 : top + (bot - top) * i / (n - 1); leg(vx, vy, xR, y, o); lab(xR + 6, y, o, 'left'); }); };
  const xL = 70, xR = w - 96, yT = 22, yB = h - 22, ym = h / 2, T = P.topo;
  const blob = (x, y) => { ctx.save(); ctx.fillStyle = acc; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(x, y, 13, 0, 2 * Math.PI); ctx.fill(); ctx.restore(); };
  const ins2 = (vx, vy) => { leg(xL, yT + 8, vx, vy, f.ins[0]); leg(xL, yB - 8, vx, vy, f.ins[1]); lab(xL - 6, yT + 8, f.ins[0], 'right'); lab(xL - 6, yB - 8, f.ins[1], 'right'); };
  if (T === 'emit0' || T === 'loop' || T === 'emit') { // (one vertex: the particle in, its products out; a loop, a shaded blob)
    const vx = w * 0.42; leg(xL, ym, vx, ym, f.ins[0]); lab(xL - 6, ym, f.ins[0], 'right');
    if (T === 'loop') blob(vx, ym); else dot(vx, ym);
    if (T === 'emit' && P.carry >= 0) { const c = f.outs[P.carry]; leg(vx, ym, xR, yT + 10, c); lab(xR + 6, yT + 10, c, 'left'); fan(vx, ym, f.outs.filter((_, i) => i !== P.carry), xR, ym + 10, yB); }
    else fan(vx, ym, f.outs, xR, yT, yB);
  } else if (T === 'decay') {
    const carry = f.outs[P.carry], rest = f.outs.filter((_, i) => i !== P.carry), v1x = w * 0.38, v2x = w * 0.62, v2y = ym + (yB - ym) * 0.55;
    leg(xL, ym, v1x, ym, f.ins[0]); lab(xL - 6, ym, f.ins[0], 'right'); dot(v1x, ym);
    leg(v1x, ym, xR, yT + 10, carry); lab(xR + 6, yT + 10, carry, 'left');
    prop(v1x, ym, v2x, v2y); dot(v2x, v2y); fan(v2x, v2y, rest, xR, ym + 8, yB);
  } else if (T === 's' || T === 'annih1') {
    const v1x = w * 0.34, v2x = w * 0.6;
    if (T === 's') ins2(v1x, ym); else { leg(xL, ym, v1x, ym, f.ins[0]); lab(xL - 6, ym, f.ins[0], 'right'); }
    dot(v1x, ym); prop(v1x, ym, v2x, ym); dot(v2x, ym); fan(v2x, ym, f.outs, xR, yT + 8, yB - 8);
  } else if (T === 'merge' || T === 'blob') {
    const vx = w * 0.45; ins2(vx, ym); if (T === 'blob') blob(vx, ym); else dot(vx, ym); fan(vx, ym, f.outs, xR, yT + 8, yB - 8);
  } else if (T === 'tt') { // (a pair annihilating into two photons: the lepton exchanged between the two vertices)
    const vx = w * 0.45, vt = yT + 22, vb = yB - 22;
    leg(xL, yT + 8, vx, vt, f.ins[0]); lab(xL - 6, yT + 8, f.ins[0], 'right'); leg(xL, yB - 8, vx, vb, f.ins[1]); lab(xL - 6, yB - 8, f.ins[1], 'right');
    dot(vx, vt); dot(vx, vb); line(vx, vt, vx, vb); ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.fillText(f.ins[0].replace(/[⁺⁻]/, ''), vx + 8, ym);
    leg(vx, vt, xR, yT + 8, f.outs[0]); lab(xR + 6, yT + 8, f.outs[0], 'left'); leg(vx, vb, xR, yB - 8, f.outs[1] || 'γ'); lab(xR + 6, yB - 8, f.outs[1] || 'γ', 'left');
  } else { // (t-channel: the first in carries on along the top, the second along the bottom, the carrier between)
    const vx = w * 0.45, vt = yT + 22, vb = yB - 22, outs = f.outs.slice(), i1 = outs.indexOf(f.ins[0]); const top = i1 >= 0 ? outs.splice(i1, 1)[0] : outs.shift();
    leg(xL, yT + 8, vx, vt, f.ins[0]); lab(xL - 6, yT + 8, f.ins[0], 'right'); dot(vx, vt); leg(vx, vt, xR, yT + 8, top); lab(xR + 6, yT + 8, top, 'left');
    leg(xL, yB - 8, vx, vb, f.ins[1] || ''); lab(xL - 6, yB - 8, f.ins[1] || '', 'right'); dot(vx, vb);
    prop(vx, vt, vx, vb); fan(vx, vb, outs.length ? outs : [''], xR, ym + 14, yB - 8);
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  $('feyNote').textContent = `${e.text}. Force: ${P.force}${P.topo === 'tt' ? `, the ${P.med === 'μ' ? 'muon' : P.med === 'τ' ? 'τ' : 'electron'} passed between the two photons` : P.med && P.med !== '?' ? `, carried by ${P.med === 'g' ? 'gluons' : P.med === 'γ' ? 'a photon' : `a ${P.med} boson`}` : ''}. A schematic diagram, drawn at the level of the particles (not their quarks), time running left to right${P.topo === 'loop' ? '; the shaded blob is a loop of quarks' : P.topo === 'blob' ? '; the shaded blob: many particles and forces at once, which no single diagram shows' : ''}.`;
}
function feyWave(ctx, x0, y0, x1, y1, c) { const L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, n = Math.max(3, Math.round(L / 9)); ctx.strokeStyle = c; ctx.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, a = 4 * Math.sin(t * n * 2 * Math.PI); const x = x0 + ux * L * t - uy * a, y = y0 + uy * L * t + ux * a; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
function feyGluon(ctx, x0, y0, x1, y1, c) { const L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, n = Math.max(4, Math.round(L / 8)); ctx.strokeStyle = c; ctx.beginPath(); for (let i = 0; i <= n * 12; i++) { const t = i / (n * 12), ph = t * n * 2 * Math.PI, s = L * t + 3.5 * Math.cos(ph) - 3.5, a = 5 * Math.sin(ph); const x = x0 + ux * s - uy * a, y = y0 + uy * s + ux * a; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
/* Pair masses (hep.js PAIRS): the histogram, with the known resonances marked. */
const PAIR_MARK = { pipi: [['ρ', 775], ['K⁰s', 498]], Kpi: [['K*', 893]], KK: [['φ', 1019]], ee: [['ρ/ω', 775], ['J/ψ', 3097], ['Υ', 9460], ['Z', 91188], ['Z′', 6e6]], mm: [['φ', 1019], ['J/ψ', 3097], ['Υ', 9460], ['Z', 91188], ['Z′', 6e6]], gg: [['π⁰', 135], ['η', 548], ['H', 125200]] }; // (lepton and photon pairs: 1.39.3 item 116)
function drawPairs() {
  const sec = $('dPairSec'); sec.hidden = !PAIRS.n; if (sec.hidden) return;
  let key = UI.pairKey || 'pipi';
  if (!UI.pairKeySet && !PAIRS.h[key].some(v => v > 0)) { const k2 = Object.keys(PAIRS.h).find(k => PAIRS.h[k].some(v => v > 0)); if (k2) key = k2; } // (until one is chosen: the first kind that has pairs, 1.39.3)
  setSegValue('segPair', key);
  const lg = PAIRS.LOG.has(key);
  const r = chartCtx(chartCv('chPair')); if (!r) return; const [ctx, w, h] = r, sub = UI.pairSub !== false && key !== 'gg', H = sub ? PAIRS.h[key].map((v, b) => v - PAIRS.ls[key][b]) : PAIRS.h[key]; $('pairSub').checked = UI.pairSub !== false;
  let top = 0, tot = 0, hi = 0, lo = 199, bot = 0; for (let b = 0; b < 200; b++) { top = Math.max(top, H[b]); bot = Math.min(bot, H[b]); tot += PAIRS.h[key][b]; if (PAIRS.h[key][b]) { hi = b; lo = Math.min(lo, b); } }
  $('pairNote').textContent = `${tot.toLocaleString('en-US')} pairs`;
  if (!top) { ctx.fillStyle = cssVar('--muted'); ctx.font = '12px ' + cssVar('--font-ui'); ctx.fillText('None of these pairs yet', 10, 20); return; }
  // (linear in MeV for the hadron pairs; for the lepton and photon pairs the log scale, from a decade below the lowest to one above the highest)
  const b0 = lg ? Math.max(0, Math.floor((Math.floor(PAIRS.LO + lo / PAIRS.DEC) - PAIRS.LO) * PAIRS.DEC)) : 0, b1 = lg ? Math.min(200, Math.ceil((Math.ceil(PAIRS.LO + (hi + 1) / PAIRS.DEC) - PAIRS.LO) * PAIRS.DEC)) : Math.min(2000, Math.max(1200, (hi + 2) * PAIRS.BIN)) / PAIRS.BIN;
  const nb = b1 - b0, bw = (w - 12) / nb, fx = lg ? (m) => 6 + ((Math.log10(m) - PAIRS.LO) * PAIRS.DEC - b0) / nb * (w - 12) : (m) => 6 + m / (b1 * PAIRS.BIN) * (w - 12);
  ctx.fillStyle = cssVar('--accent-soft'); ctx.strokeStyle = cssVar('--accent');
  const span = top - bot || 1, y0 = 12 + (h - 26) * top / span; // (subtracted: the zero line, with dips below it)
  for (let b = b0; b < b1; b++) { const bh = H[b] / span * (h - 26); ctx.fillRect(6 + (b - b0) * bw, bh >= 0 ? y0 - bh : y0, Math.max(1, bw - 0.5), Math.abs(bh)); }
  if (bot < 0) { ctx.strokeStyle = cssVar('--line'); ctx.beginPath(); ctx.moveTo(6, y0); ctx.lineTo(w - 6, y0); ctx.stroke(); }
  ctx.font = '10.5px ' + cssVar('--font-data'); ctx.fillStyle = cssVar('--muted'); ctx.textAlign = 'center';
  const mLab = (m) => (m >= 1e6 ? `${+(m / 1e6).toPrecision(3)} TeV` : m >= 1000 ? `${+(m / 1000).toPrecision(3)} GeV` : `${+m.toPrecision(3)} MeV`);
  if (lg) { for (let d = Math.ceil(PAIRS.LO + b0 / PAIRS.DEC - 1e-9); d <= PAIRS.LO + b1 / PAIRS.DEC + 1e-9; d++) ctx.fillText(mLab(Math.pow(10, d)), clamp(fx(Math.pow(10, d)), 22, w - 26), h - 2); }
  else for (let m = 0; m <= b1 * PAIRS.BIN; m += w < 420 ? 500 : 250) ctx.fillText(m === 0 ? '0' : (m / 1000).toFixed(m % 1000 ? (m % 500 ? 2 : 1) : 0) + ' GeV', clamp(fx(m), 10, w - 22), h - 2);
  ctx.setLineDash([3, 3]); ctx.strokeStyle = cssVar('--hot'); ctx.fillStyle = cssVar('--hot');
  for (const [lab, m] of PAIR_MARK[key]) { const x = fx(m); if (x < 6 || x > w - 6) continue; ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, h - 14); ctx.stroke(); ctx.fillText(lab, x, 10); }
  ctx.setLineDash([]); ctx.textAlign = 'left';
  chartHov(chartCv('chPair'), (x) => {
    const b = b0 + Math.floor((x - 6) / bw); if (b < b0 || b >= b1) return null; const bh = H[b] / span * (h - 26);
    return { x: 6 + (b - b0 + 0.5) * bw, y: y0 - bh, lines: [lg ? `${mLab(pairBinLo(key, b))}–${mLab(pairBinLo(key, b + 1))}` : `${b * PAIRS.BIN}–${(b + 1) * PAIRS.BIN} MeV`, `${Math.round(H[b]).toLocaleString('en-US')} pair${Math.round(H[b]) === 1 ? '' : 's'}${sub ? ' (less the like-sign background)' : ''}`] };
  });
}
/* ------------------------------------------------------------------ the tour */
const TOUR = [
  ['#stage', 'The chamber', 'Atoms, electrons, nuclei and light, all following real physics. Scroll to zoom, right-drag to move around.',
    'Atoms, electrons, nuclei and light in a cube, all following real physics. Scroll to zoom, right-drag (Alt, arrow keys) to turn the view, Shift+right-drag to move it, W A S D to fly, 0 to fit the box.'],
  ['.tools-wrap', 'Tools', 'Place, grab, select, push and pull, fire, heat, spark, magnets, objects, light, erase, measure, inspect: the letter under each is its key. Right-click anything (or press and hold) for a quick menu.',
    'Place, grab, select, push and pull, fire, heat, spark, magnets, light, erase, measure, inspect: the letter under each is its key (Spark is Z, Erase X). Things go on the plane facing you (Shift + wheel moves it). Right-click anything for a quick menu.'],
  ['#paletteBar', 'What to place', 'A particle, element or molecule; Elements… and Molecules… have the rest, every isotope included.'],
  ['.transport', 'Time', 'Play and pause (Space; a setup waits until you start it), one frame (.), reload, slower and faster, slow motion, and ⟲ to rewind the last minute (,).'],
  ['#preset', 'Experiments', 'Ready-made setups, from water and salt to a chain reaction, colliders and challenges.', 'Ready-made 3-D setups: molecules, liquid water, salt water, reactions, colliders. The main menu (Esc) leads back to the flat game.'],
  ['.panel .tabs', 'The lab panel', 'Lab: conditions. Inspect: what you click. Data: graphs and counts. Log: what happened. Physics: how it works.'],
  ['#bSettings', 'Settings and help', 'Graphics, display, controls and a benchmark. Esc opens the menu with Help, the keys (?) and this tour; Ctrl+Z undoes.'],
];
const TS = { i: 0 };
function tourStart() { if (UI.menu) return; TS.i = 0; $('tour').hidden = false; tourShow(); }
function tourEnd() { $('tour').hidden = true; store('toured', '1'); }
function tourShow() {
  const [sel, title, t2, t3] = TOUR[TS.i], text = W.d3 && t3 ? t3 : t2, el = document.querySelector(sel); // (the 3-D lab's own words where they differ, 1.26 sweep)
  if (!el || !el.getBoundingClientRect().width) { if (TS.i < TOUR.length - 1) { TS.i++; tourShow(); } else tourEnd(); return; }
  const r = el.getBoundingClientRect(), pad = 6, hole = $('tourHole').style;
  hole.left = (r.left - pad) + 'px'; hole.top = (r.top - pad) + 'px'; hole.width = (r.width + 2 * pad) + 'px'; hole.height = (r.height + 2 * pad) + 'px';
  $('tourStep').textContent = `${TS.i + 1} of ${TOUR.length}`; $('tourTitle').textContent = title; $('tourText').textContent = text;
  $('tourBack').disabled = TS.i === 0; $('tourNext').textContent = TS.i === TOUR.length - 1 ? 'Done' : 'Next';
  const c = $('tourCard'), ui = SET.ui || 1, cw = c.offsetWidth * ui, ch = c.offsetHeight * ui, W0 = innerWidth, H0 = innerHeight;
  let x = r.right + 16, y = r.top; // (beside it if there is room, else below, else above, else inside)
  if (x + cw > W0 - 8) { x = r.left - cw - 16; } if (x < 8) { x = clamp(r.left, 8, W0 - cw - 8); y = r.bottom + 14; if (y + ch > H0 - 8) y = r.top - ch - 14; if (y < 8) y = clamp(r.top + 20, 8, H0 - ch - 8); }
  y = clamp(y, 8, H0 - ch - 8);
  c.style.left = (x / ui) + 'px'; c.style.top = (y / ui) + 'px';
  $('tourNext').focus();
}
function tourInit() {
  $('tourNext').onclick = () => { if (TS.i >= TOUR.length - 1) tourEnd(); else { TS.i++; tourShow(); } };
  $('tourBack').onclick = () => { if (TS.i > 0) { TS.i--; tourShow(); } };
  $('tourSkip').onclick = () => tourEnd();
  window.addEventListener('resize', () => { if (!$('tour').hidden) tourShow(); });
}

/* ------------------------------------------------------------------ lengths, undo, autosave, menus */
let L_UNIT = 'A'; // Settings → General: lengths in Å, nm or pm (fmtA)
/* (1.39.1 item 106; the owner: "add an option change what mass is (amu or mev/c^2)") Masses in u, in MeV/c² (GeV/c²,
   TeV/c² when large), or as each fits (u for atoms and nuclei, MeV/c² for particles: as before). 1 u = 931.494 MeV/c². */
let M_UNIT = 'auto';
function fmtMassMeV(m, d = 4) {
  if (M_UNIT === 'u') return fmtNum(m / PHYS.AMU_MEV, Math.max(d, 6)) + ' u';
  const a = Math.abs(m); return a >= 1e7 ? fmtNum(m / 1e6, d) + ' TeV/c²' : a >= 1e4 ? fmtNum(m / 1e3, d) + ' GeV/c²' : fmtNum(m, d) + ' MeV/c²';
}
function fmtMassU(u, d = 6) { return M_UNIT === 'MeV' ? fmtMassMeV(u * PHYS.AMU_MEV, d) : fmtNum(u, d) + ' u'; }
function massText(t) { return M_UNIT === 'u' ? String(t).replace(/(\d[\d,.]*) MeV\/c²/g, (w, n) => fmtMassMeV(+n.replace(/,/g, ''), 4)) : t; } // (the cards' written masses)
function fmtA(a, digits) { const [f, u] = L_UNIT === 'nm' ? [0.1, ' nm'] : L_UNIT === 'pm' ? [100, ' pm'] : [1, ' Å'], v = a * f; return (digits === undefined ? (Math.abs(v) >= 100 ? fmtNum(v, 4) : v.toPrecision(3)) : v.toFixed(digits)) + u; }
function syncNWall() {
  $('nWallRow').hidden = W.wall !== 'reflect'; setSegValue('segNWall', W.nWall || 'reflect');
  $('nWallNote').textContent = { reflect: 'They scatter back in, as off a reflector of graphite or beryllium: a chain reaction keeps its neutrons. Neutrons over 20 MeV (from collisions) stay in the wall, as in every wall: they break up its nuclei.', absorb: 'They are captured in the wall, as in boron or cadmium, by the 1/v law: the slower the neutron, the likelier (thermal ones almost always, 1 MeV ones about once in a thousand hits; the rest scatter back). The energy goes into the wall.', fast: 'Not a material: neutrons faster than 0.1 MeV (as fission and spallation neutrons are born) leave through the wall, and slower ones bounce back. For clearing a box of stray fast neutrons while keeping the slowed ones.', pass: 'They fly straight out, as through any thin wall (their energy leaves with them): only what they hit on the way in counts.' }[W.nWall || 'reflect'];
}
function viewFlagsSave() { store('viewflags', JSON.stringify(R.view)); }
/* Undo and redo (Ctrl+Z; Ctrl+Shift+Z or Ctrl+Y): before each change made by hand (a tool pressed on the chamber, a
   paste, a deletion, a setup loaded …) the world is kept as a saved world (worldToJSON) with its clock and view; undo
   puts it back as it was then. Light and unstable particles in flight are not kept. A setup with chips, beams, lasers
   or a temperature ramp cannot be saved that way, so there undo is off. */
const UNDO = { back: [], fwd: [], size: 0 };
const UNDO_MAX = 40, UNDO_CHARS = 60e6;
function undoOK() { return !W.chips.length && !W.collider && !(W.lasers && W.lasers.length) && !W.ramp && !UI.menu; } // (3-D worlds too: the save format carries z, 1.23)
/* (3-D) The orbiting camera, kept across an undo, a rewind or a reload (the flat view's is [R.s, R.cx, R.cy]). */
function cam3Get() { return W.d3 ? Object.assign({}, R.cam3) : undefined; }
function cam3Put(c) { if (W.d3 && c && ['yaw', 'pitch', 'dist', 'tx', 'ty', 'tz'].every(k => Number.isFinite(c[k]))) { Object.assign(R.cam3, c); cam3Update(); } }
function undoSnap(label) { const d = worldToJSON(); return { d, txt: null, t: W.t, cam: [R.s, R.cx, R.cy], cam3: cam3Get(), label, n: d.parts.length * (W.d3 ? 90 : 60) + 200 }; }
function undoMark(label) {
  if (!undoOK()) { UNDO.back.length = 0; UNDO.fwd.length = 0; UNDO.size = 0; return; }
  const sn = undoSnap(label); UNDO.back.push(sn); UNDO.size += sn.n; UNDO.fwd.length = 0; UNDO.serial = (UNDO.serial || 0) + 1;
  while (UNDO.back.length > UNDO_MAX || (UNDO.size > UNDO_CHARS && UNDO.back.length > 1)) UNDO.size -= UNDO.back.shift().n;
}
function undoRestore(sn) {
  const run = UI.running, sel = null;
  const r = worldFromJSON(sn.d); if (typeof r === 'string') { log('tool', 'Undo: ' + r); return false; }
  W.t = sn.t; [R.s, R.cx, R.cy] = sn.cam; cam3Put(sn.cam3); R.sel = sel; setRunning(run); updateReadouts();
  return true;
}
function undoStep(dir) {
  const from = dir < 0 ? UNDO.back : UNDO.fwd, to = dir < 0 ? UNDO.fwd : UNDO.back;
  if (!undoOK()) { log('tool', 'Undo is off in this setup: its chips, beams, lasers or ramp cannot be put back'); return; }
  const sn = from.pop(); if (!sn) { log('tool', dir < 0 ? 'Nothing to undo' : 'Nothing to redo'); return; }
  UNDO.size -= sn.n;
  const cur = undoSnap(sn.label); to.push(cur); UNDO.size += cur.n;
  if (undoRestore(sn)) log('tool', `${dir < 0 ? 'Undone' : 'Redone'}: ${sn.label}`);
}
/* Autosave (Settings → General): the chamber kept as it is every 20 s while it runs and whenever the page is left, for
   Continue in the main menu or Start with → Where I left off. A setup with chips or beams is kept as its name, to start
   afresh. */
/* (1.46) An autosave too big for the page's storage (its text over 4.5 million characters, or refused there) goes whole
   into the browser's database, where My experiments already keeps big setups, and the page's storage keeps a short note
   saying so (what it is, when, 2-D or 3-D) in place of the older autosave. Before, it was simply not written: Continue
   then opened the last one that had fitted, an older experiment, without a word. */
const AUTO = { id: '~autosave', max: 4.5e6, big: false, warned: false, seq: 0 };
function storeTry(k, v) { try { localStorage.setItem('atomforge.' + k, v); return true; } catch (e) { return false; } }
function autosave() {
  if (!SET.autosave || UI.menu || !UI.started) return;
  try {
    const d = undoOK() ? worldToJSON() : { app: 'Atom Forge', fresh: true, preset: UI.preset };
    d.t = W.t; d.cam = [R.s, R.cx, R.cy]; if (W.d3 && !d.fresh) d.cam3 = cam3Get(); d.preset = UI.preset; d.savedAt = Date.now();
    const txt = JSON.stringify(d);
    if (txt.length <= AUTO.max && storeTry('autosave', txt)) { if (AUTO.big) { AUTO.big = false; mineTx('readwrite', st => st.delete(AUTO.id)).catch(() => {}); } }
    else {
      storeTry('autosave', JSON.stringify({ app: 'Atom Forge', big: true, fresh: false, preset: d.preset, d3: !!d.d3, savedAt: d.savedAt, chars: txt.length }));
      AUTO.big = true; const seq = ++AUTO.seq;
      mineTx('readwrite', st => st.put(Object.assign({ id: AUTO.id }, d))).catch(() => {
        if (seq !== AUTO.seq || AUTO.warned) return; AUTO.warned = true;
        log('tool', 'This chamber is too big for the autosave, and the browser would not keep it in its database either: save it under My experiments or as a file before leaving');
      });
    }
  } catch (e) { /* (storage full or off) */ }
  optSave();
}
function autosaved() { try { const d = JSON.parse(store('autosave') || 'null'); return d && d.app === 'Atom Forge' ? d : null; } catch (e) { return null; } }
/* Put the autosave back; after(ok) is called when it is done (at once, or once a big one has been read from the database). */
function restoreAutosave(after) {
  const done = (ok) => { if (after) after(ok); return ok; };
  const d = autosaved(); if (!d) return done(false);
  if (!d.big) return done(autosaveApply(d));
  mineTx('readonly', st => st.get(AUTO.id)).then(b => {
    const ok = !!b && b.app === 'Atom Forge' && autosaveApply(b);
    if (ok && b.savedAt < d.savedAt) log('tool', `Carried on from the autosave of ${new Date(b.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: the newest one had not been written when the page closed`);
    done(ok);
  }, () => done(false));
  return true;
}
function autosaveApply(d) {
  if (d.fresh) { if (PRESETS[d.preset]) loadPreset(d.preset); return true; }
  const r = worldFromJSON(d); if (typeof r === 'string') return false;
  speedNormal();
  if (Number.isFinite(d.t)) W.t = d.t;
  if (Array.isArray(d.cam) && d.cam.every(Number.isFinite)) [R.s, R.cx, R.cy] = d.cam;
  cam3Put(d.cam3);
  UI.preset = typeof d.preset === 'string' ? d.preset : UI.preset; syncPresetSelect();
  setRunning(true); log('tool', 'Carried on where you left off');
  return true;
}
/* ---- Dropdowns (1.13, asked for by the user: rounded corners, a styled scroll bar and an animation on every one). Each
   <select> gets a button beside it that opens a list of its options (and groups) drawn by the page; the select itself
   stays, hidden, so everything that reads or sets it, or listens for its change, works as before. Buttons follow their
   select's choice, disabled and hidden state four times a second (and at once on change); selects made later (panels
   redrawn) are found the same way. A search box can have the same list as suggestions (ddSuggest: the collider's beam
   search, which had the browser's own square list). */
const DD = { open: null, n: 0 };
function ddEnhance() {
  for (const sel of document.querySelectorAll('select:not([data-dd])')) {
    sel.dataset.dd = '1';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ddbtn ' + sel.className; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false');
    const lab = sel.getAttribute('aria-label') || sel.title; if (lab) b.setAttribute('aria-label', lab);
    if (sel.id) b.id = sel.id + 'DD';
    sel.after(b); sel.classList.add('ddhide'); sel.tabIndex = -1; sel._dd = b;
    b.addEventListener('click', (e) => { e.stopPropagation(); if (DD.open && DD.open.sel === sel) ddClose(); else ddOpen(sel, b); });
    b.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); ddOpen(sel, b); } });
    sel.addEventListener('change', () => ddLabel(sel));
    ddLabel(sel);
  }
}
function ddLabel(sel) {
  const b = sel._dd; if (!b) return;
  const o = sel.options[sel.selectedIndex], t = o ? o.textContent : '';
  if (b.textContent !== t) b.textContent = t;
  if (b.disabled !== sel.disabled) b.disabled = sel.disabled;
  if (b.hidden !== sel.hidden) b.hidden = sel.hidden;
  if (sel.title && b.title !== sel.title) b.title = sel.title;
}
function ddSync() { ddEnhance(); for (const sel of document.querySelectorAll('select[data-dd]')) ddLabel(sel); }
/* the list: items [{t, i (option index) | g (group label), dis}], placed under (or over) the anchor */
function ddPop(anchor, items, cur, pick, opts = {}) {
  ddClose(true);
  const pop = document.createElement('div'); pop.className = 'ddpop'; pop.setAttribute('role', 'listbox'); pop.id = 'ddpop' + (++DD.n);
  pop.innerHTML = items.length ? items.map((it, k) => it.g !== undefined ? `<div class="ddg" role="presentation">${esc(it.g)}</div>`
    : `<div class="ddo${it.dis ? ' dis' : ''}${k === cur ? ' on hi' : ''}" role="option" id="${pop.id}-${k}" data-k="${k}" aria-selected="${k === cur}">${esc(it.t)}</div>`).join('')
    : `<div class="ddnone">${esc(opts.none || 'Nothing matches')}</div>`;
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect(), vh = window.innerHeight, vw = window.innerWidth;
  const below = vh - r.bottom - 8, above = r.top - 8, up = below < 180 && above > below;
  pop.style.minWidth = Math.max(r.width, opts.minW || 160) + 'px'; pop.style.maxWidth = Math.min(420, vw - 16) + 'px';
  pop.style.maxHeight = Math.min(360, Math.max(120, up ? above : below)) + 'px';
  const w = pop.offsetWidth; pop.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + 'px';
  if (up) { pop.classList.add('up'); pop.style.bottom = (vh - r.top + 4) + 'px'; } else pop.style.top = (r.bottom + 4) + 'px';
  const st = DD.open = { anchor, pop, items, hi: cur, pick, opts };
  anchor.setAttribute('aria-expanded', 'true'); anchor.setAttribute('aria-controls', pop.id);
  const el = cur >= 0 ? pop.querySelector(`[data-k="${cur}"]`) : null; if (el) pop.scrollTop = el.offsetTop - pop.clientHeight / 2 + el.offsetHeight / 2;
  pop.addEventListener('pointerdown', (e) => e.preventDefault()); // (keeps the focus where it is: a search box goes on taking keys)
  pop.addEventListener('click', (e) => { const o = e.target.closest('.ddo'); if (o && !o.classList.contains('dis')) ddChoose(+o.dataset.k); });
  pop.addEventListener('pointermove', (e) => { const o = e.target.closest('.ddo'); if (o && !o.classList.contains('dis')) ddHi(+o.dataset.k, false); });
  return st;
}
function ddHi(k, scroll = true) {
  const st = DD.open; if (!st) return;
  const old = st.pop.querySelector('.ddo.hi'); if (old) old.classList.remove('hi');
  st.hi = k; const el = st.pop.querySelector(`[data-k="${k}"]`); if (!el) return;
  el.classList.add('hi'); st.anchor.setAttribute('aria-activedescendant', el.id);
  if (scroll) { const top = el.offsetTop, bot = top + el.offsetHeight; if (top < st.pop.scrollTop) st.pop.scrollTop = top - 4; else if (bot > st.pop.scrollTop + st.pop.clientHeight) st.pop.scrollTop = bot - st.pop.clientHeight + 4; }
}
function ddMove(d) { // the next choosable item that way (wrapping)
  const st = DD.open; if (!st) return; const n = st.items.length; if (!n) return;
  let k = st.hi; for (let t = 0; t < n; t++) { k = (k + d + n) % n; const it = st.items[k]; if (it.g === undefined && !it.dis) { ddHi(k); return; } }
}
function ddChoose(k) { const st = DD.open; if (!st) return; const it = st.items[k]; if (!it || it.g !== undefined || it.dis) return; ddClose(); st.pick(it); }
function ddClose(now) {
  const st = DD.open; if (!st) return; DD.open = null;
  st.anchor.setAttribute('aria-expanded', 'false'); st.anchor.removeAttribute('aria-activedescendant');
  const pop = st.pop;
  if (!now && document.body.classList.contains('mo')) { pop.classList.add('out'); setTimeout(() => pop.remove(), 110); } else pop.remove();
}
function ddOpen(sel, b) {
  if (sel.disabled) return;
  const items = []; let cur = -1;
  for (const ch of sel.children) {
    if (ch.tagName === 'OPTGROUP') { items.push({ g: ch.label }); for (const o of ch.children) { if (o.index === sel.selectedIndex) cur = items.length; items.push({ t: o.textContent, i: o.index, dis: o.disabled }); } }
    else if (ch.tagName === 'OPTION') { if (ch.index === sel.selectedIndex) cur = items.length; items.push({ t: ch.textContent, i: ch.index, dis: ch.disabled }); }
  }
  const pick = (it) => {
    if (sel.selectedIndex !== it.i) { sel.selectedIndex = it.i; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); }
    ddLabel(sel); b.focus();
  };
  if (sel.id === 'preset') { presetPop(sel, b, items, cur, pick); return; }
  ddPop(b, items, cur, pick).sel = sel;
}
/* (1.32, item 79) The setups menu: a search box at its top (name, group and the setup's description; Enter opens the
   first match) and the last few setups opened listed first, under "Recent". */
const PRESET_RECENT_N = 5;
function presetRecent(key) {
  if (!key || /^ch_/.test(key)) return;
  let L = []; try { L = JSON.parse(store('recentSetups') || '[]'); } catch (e) {}
  L = [key, ...L.filter(k => k !== key && PRESETS[k])].slice(0, PRESET_RECENT_N); store('recentSetups', JSON.stringify(L));
}
function presetPop(sel, b, all, cur, pick) {
  const text = (it) => { const v = sel.options[it.i] && sel.options[it.i].value, P = PRESETS[v]; return (it.t + ' ' + (P ? (P.group || '') + ' ' + String(P.hint || '').replace(/<[^>]+>/g, ' ') : '')).toLowerCase(); };
  let rec = []; try { rec = JSON.parse(store('recentSetups') || '[]'); } catch (e) {}
  const recentItems = () => { const out = []; for (const k of rec) { const o = [...sel.options].find(o => o.value === k); if (o && k !== sel.value) out.push({ t: o.textContent, i: o.index }); } return out.length ? [{ g: 'Recent' }, ...out] : []; };
  const listFor = (q) => {
    q = q.trim().toLowerCase(); if (!q) return [...recentItems(), ...all];
    const words = q.split(/\s+/), name = [], desc = [];
    for (const it of all) { if (it.g !== undefined) continue; if (words.every(w => it.t.toLowerCase().includes(w))) name.push(it); else if (words.every(w => text(it).includes(w))) desc.push(it); }
    return [...name, ...(desc.length ? [{ g: name.length ? 'Also mentions it' : 'Mentions it' }, ...desc] : [])]; // (names first, then the setups whose description has it)
  };
  let items = listFor(''), c = items.findIndex(it => it.i === sel.selectedIndex);
  const st = ddPop(b, items, c, pick, { minW: 300 }); st.sel = sel;
  const box = document.createElement('input'); box.type = 'search'; box.className = 'ddsearch'; box.placeholder = 'Search setups'; box.setAttribute('aria-label', 'Search setups'); box.autocomplete = 'off'; box.spellcheck = false;
  st.pop.prepend(box); st.box = true;
  const redraw = () => {
    items = listFor(box.value); st.items = items;
    for (const el of [...st.pop.children]) if (el !== box) el.remove();
    const id = st.pop.id;
    st.pop.insertAdjacentHTML('beforeend', items.length ? items.map((it, k) => it.g !== undefined ? `<div class="ddg" role="presentation">${esc(it.g)}</div>` : `<div class="ddo${it.i === sel.selectedIndex ? ' on' : ''}" role="option" id="${id}-${k}" data-k="${k}">${esc(it.t)}</div>`).join('') : '<div class="ddnone">No setup matches</div>');
    st.hi = -1; const k0 = box.value.trim() ? items.findIndex(it => it.g === undefined) : -1; if (k0 >= 0) ddHi(k0);
  };
  box.addEventListener('input', redraw);
  box.addEventListener('pointerdown', (e) => e.stopPropagation(), true);
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); ddMove(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (st.hi >= 0) ddChoose(st.hi); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ddClose(); b.focus(); }
    else e.stopPropagation(); // (letters typed here are not the game's keys)
  });
  redraw(); { const k = items.findIndex(it => it.i === sel.selectedIndex); if (k >= 0) { ddHi(k); } }
  setTimeout(() => box.focus(), 0);
}
/* a search box with suggestions in the same kind of list: list() gives [{t, …}] for the text; pick(it) takes one */
function ddSuggest(box, list, pick) {
  const show = () => { const items = list(box.value); if (!box.value.trim() || !items.length) { if (DD.open && DD.open.anchor === box) ddClose(true); return; } ddPop(box, items, -1, (it) => pick(it), { minW: 240 }).box = true; };
  box.addEventListener('input', show);
  box.addEventListener('focus', () => { if (box.value.trim()) show(); });
  box.addEventListener('blur', () => { if (DD.open && DD.open.anchor === box) ddClose(); });
  box.addEventListener('keydown', (e) => {
    const st = DD.open; if (!st || st.anchor !== box) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); ddMove(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter' && st.hi >= 0) { e.preventDefault(); e.stopImmediatePropagation(); ddChoose(st.hi); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ddClose(); }
  }, true);
}
function ddInit() {
  ddEnhance();
  // the open list's keys (a select's list: the focus is on its button), outside clicks, and anything moving the page
  document.addEventListener('keydown', (e) => {
    const st = DD.open; if (!st || st.box) return;
    const k = e.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') ddMove(k === 'ArrowDown' ? 1 : -1);
    else if (k === 'Home' || k === 'End') { ddHi(k === 'Home' ? -1 : st.items.length); ddMove(k === 'Home' ? 1 : -1); }
    else if (k === 'PageDown' || k === 'PageUp') { for (let t = 0; t < 8; t++) ddMove(k === 'PageDown' ? 1 : -1); }
    else if (k === 'Enter' || k === ' ') { if (st.hi >= 0) ddChoose(st.hi); }
    else if (k === 'Escape' || k === 'Tab') { ddClose(); if (k === 'Tab') return; st.anchor.focus(); }
    else if (k.length === 1 && /\S/.test(k)) { // typing jumps to the next entry starting with what was typed
      const now = performance.now(); DD.typed = (now - (DD.typedAt || 0) < 700 ? DD.typed || '' : '') + k.toLowerCase(); DD.typedAt = now;
      const n = st.items.length, from = DD.typed.length > 1 ? Math.max(0, st.hi) : st.hi + 1;
      for (let t = 0; t < n; t++) { const j = ((from + t) % n + n) % n, it = st.items[j]; if (it.g === undefined && !it.dis && it.t.toLowerCase().startsWith(DD.typed)) { ddHi(j); break; } }
    } else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  document.addEventListener('pointerdown', (e) => { const st = DD.open; if (st && !st.pop.contains(e.target) && e.target !== st.anchor) ddClose(); }, true);
  window.addEventListener('resize', () => ddClose(true));
  document.addEventListener('scroll', (e) => { const st = DD.open; if (st && !st.pop.contains(e.target)) ddClose(true); }, true);
}
/* ---- The crash handler (1.13). An error in a frame, particles whose numbers broke (NaN or infinite), or memory
   nearly full pauses the game and says so, with what can be done and a report to copy. A heartbeat in browser storage
   (every 2 s, and after any frame over half a second) is cleared when the page is left normally; found on the next start,
   it means the last session froze or crashed, and that start offers the autosave back instead of carrying on into it. */
const CRASH = { open: false, n: 0, beatAt: 0, worst: 0, chkAt: 0, memWarned: false, report: '' };
function crashState() {
  let n = 0; for (const p of W.parts) if (!p.dead) n++;
  const m = performance.memory;
  return { ver: (/\d+\.\d+\.\d+/.exec(document.title) || ['?'])[0], preset: UI.preset, n, t: W.t, spf: W.simPerFrame, base: UI.baseSpf, running: !!UI.running, menu: !!UI.menu,
    heap: m ? Math.round(m.usedJSHeapSize / 1e6) : 0, limit: m ? Math.round(m.jsHeapSizeLimit / 1e6) : 0, desktop: !!tauriWin(), at: Date.now() };
}
/* what was going on, for the mid-frame mark (1.23.1): the Experimental settings, what the chamber held, the step */
function crashScene() {
  const c = { atoms: 0, ions: 0, e: 0, pos: 0, n: 0, bo: 0 };
  for (const p of W.parts) { if (p.dead) continue; if (p.k === NUC) { if (p.Z === 0) c.n++; else { c.atoms++; if (p.q) c.ions++; if (p.bom) c.bo++; } } else if (p.k === ELEC) c.e++; else if (p.k === POS) c.pos++; }
  return { exp: expOn(), ultra: !!SET.ultra, d3: !!W.d3, c, exo: W.exo.length, light: W.flights.length, beads: PI.on ? PI.P : 0, waves: WAVE.n || 0, xq: BO.qm ? XQ.fails : undefined, dt: +(W.dt || 0).toPrecision(3), threads: TH.used || 1, worstTxt: UI.fp ? UI.fp.worstTxt : '' };
}
function crashReport(head, st, extra) {
  const pr = PRESETS[st.preset], set = {};
  for (const k in SET) if (!/key|token/i.test(k)) set[k] = SET[k]; // (never an API key)
  const L = [`Atom Forge ${st.ver} (${st.desktop ? 'desktop app' : 'browser'}): ${head}`, `When: ${new Date(st.at || Date.now()).toString()}`,
    `Setup: ${pr ? pr.name : st.preset} (${st.preset}); ${st.n} particles; simulated time ${fmtTime((st.t || 0) * PHYS.TU_S)}; ${st.running ? 'running' : 'paused'}${st.menu ? ', in the main menu' : ''}; steps per frame ${st.spf} (1× is ${st.base})`,
    `Memory: ${st.heap ? `${st.heap} of ${st.limit} MB` : 'not reported by this browser'}${st.worst ? `; slowest recent frame ${st.worst} ms` : ''}`,
    `Browser: ${navigator.userAgent}`];
  if (extra) L.push('', extra);
  L.push('', 'Settings: ' + JSON.stringify(set));
  return L.join('\n');
}
function crashShow(o) {
  CRASH.open = true; CRASH.wasRun = CRASH.wasRun || UI.running; setRunning(false);
  $('crashTitle').textContent = o.title; $('crashText').textContent = o.text; $('crashNote').textContent = '';
  $('crashReport').value = CRASH.report = o.report; $('crashDet').open = false;
  $('crashBtns').innerHTML = o.actions.map(([a, t], i) => `<button class="btn${i ? '' : ' primary'}" data-crash="${a}">${esc(t)}</button>`).join('') + '<button class="btn" data-crash="copy">Copy report</button>';
  showModal('crashModal');
}
function crashClose(run) { CRASH.open = false; hideModal('crashModal'); if (run) setRunning(true); CRASH.wasRun = false; }
function crashActions(extra) {
  const a = extra.slice();
  if (!UI.menu && undoOK() && UNDO.back.length) a.push(['undo', `Undo: ${UNDO.back[UNDO.back.length - 1].label}`]);
  if (!UI.menu && PRESETS[UI.preset]) a.push(['restart', 'Start this setup again']);
  return a;
}
function crashError(err, where) {
  CRASH.n++;
  if (CRASH.open || !UI.started) return; // (counted: the dialog is already up)
  const msg = (err && err.message) || String(err);
  crashShow({ title: 'Something went wrong', text: `The game hit an error${where === 'frame' ? '' : ' outside the simulation'} and paused: “${msg}”. You can keep going (it may happen again), or go back to a safe point.`,
    report: crashReport('an error: ' + msg, crashState(), (err && err.stack) || ''), actions: crashActions([['go', 'Keep going']]) });
}
function crashBad() { const bad = []; for (const p of W.parts) if (!p.dead && !(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.vx) && Number.isFinite(p.vy))) bad.push(p); return bad; }
/* every half second while the game runs: broken numbers, memory, the heartbeat */
function crashTick(now, frameMs) {
  CRASH.worst = Math.max(CRASH.worst, frameMs);
  if (!CRASH.markTxt || now - CRASH.markAt >= 1000) crashMarkText(now);
  if (now - CRASH.beatAt >= 2000 || frameMs > 500) { // the heartbeat
    CRASH.beatAt = now; const st = crashState(); st.worst = Math.round(CRASH.worst); CRASH.worst = 0; st.win = CRASH.mk; // (whose heartbeat: 1.35.1)
    store('beat', JSON.stringify(st));
  }
  if (CRASH.open || now - CRASH.chkAt < 500) return;
  CRASH.chkAt = now;
  if (UI.running && !UI.menu) {
    const bad = crashBad();
    if (bad.length) {
      const desc = bad.slice(0, 6).map(p => `${p.k}${p.Z !== undefined ? ' Z' + p.Z : ''}${p.N !== undefined ? ' N' + p.N : ''} at (${p.x}, ${p.y}) v (${p.vx}, ${p.vy})`).join('\n');
      crashShow({ title: 'Broken numbers in the chamber', text: `${bad.length} particle${bad.length > 1 ? 's' : ''} got positions or speeds that are not numbers (NaN or infinite): a bug in the physics, and left alone it spreads to everything near ${bad.length > 1 ? 'them' : 'it'}. The game is paused.`,
        report: crashReport(`${bad.length} particles with NaN or infinite numbers`, crashState(), 'First of them (kind, Z, N, position, velocity):\n' + desc), actions: crashActions([['fix', `Remove ${bad.length > 1 ? 'them' : 'it'} and keep going`]]) });
      return;
    }
  }
  const m = performance.memory;
  if (m && m.jsHeapSizeLimit) {
    const f = m.usedJSHeapSize / m.jsHeapSizeLimit;
    if (f > 0.85 && !CRASH.memWarned) {
      CRASH.memWarned = true;
      crashShow({ title: 'Memory nearly full', text: `The page is using ${Math.round(m.usedJSHeapSize / 1e6)} MB of the ${Math.round(m.jsHeapSizeLimit / 1e6)} MB the browser allows it. Paused, before the tab runs out and crashes: remove some particles, or start the setup again.`,
        report: crashReport('memory nearly full', crashState(), ''), actions: crashActions([['go', 'Keep going anyway']]) });
    } else if (f < 0.6) CRASH.memWarned = false;
  }
}
function crashBye() { store('beat', ''); store('bye', CRASH.mk || ''); CRASH.beatAt = 0; } // (the page left normally: no heartbeat to find next time)
/* The mid-frame mark (1.23.1). The heartbeat cannot tell a freeze from a desktop window closed without a word to the
   page; this can: each frame writes a mark into browser storage as it starts and removes it as it ends. A window is
   never closed in the middle of a frame (the page's script runs one thing at a time), so a mark found at the next start
   means the page died inside one: froze (and was closed, or reloaded by the desktop app's watchdog) or crashed. The
   mark holds what was going on (crashState, crashScene), brought up to date once a second; each window has its own key.
   Cost: two storage calls a frame (measured in PERF-NOTES). The desktop app also gets a heartbeat a second (its
   watchdog, desktop/src-tauri). */
CRASH.mk = 'atomforge.frame.' + Date.now().toString(36) + '.' + Math.floor(performance.now() * 1000).toString(36);
function crashMarkOn() { if (CRASH.markTxt) try { localStorage.setItem(CRASH.mk, '{"f":' + Date.now() + ',' + CRASH.markTxt); } catch (e) { /* (storage off) */ } }
function crashMarkOff() { if (CRASH.markTxt) try { localStorage.removeItem(CRASH.mk); } catch (e) { /* (storage off) */ } }
function crashMarkText(now) { // (once a second: what the mark says)
  CRASH.markAt = now;
  try { CRASH.markTxt = JSON.stringify(Object.assign(crashState(), crashScene())).slice(1); } catch (e) { CRASH.markTxt = '"err":1}'; }
  const T = window.__TAURI__; // (the desktop app's watchdog: a heartbeat a second from the frames, 1.23.1)
  if (T && T.core && T.core.invoke && !CRASH.noBeat) T.core.invoke('heartbeat').catch(() => { CRASH.noBeat = true; }); // (an older shell without the command: stop asking)
}
/* marks left by windows that died inside a frame (not this one, nor one in a frame right now): the newest, all removed */
function crashMidFrame() {
  let mid = null;
  try {
    const keys = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('atomforge.frame.') && k !== CRASH.mk) keys.push(k); }
    for (const k of keys) {
      let m = null; try { m = JSON.parse(localStorage.getItem(k)); } catch (e) { m = null; }
      if (m && Date.now() - m.f < 2000) continue; // (another window, inside a frame just now)
      localStorage.removeItem(k);
      if (m && m.f && (!mid || m.f > mid.f)) mid = m;
    }
  } catch (e) { /* (storage off) */ }
  if (!mid || Date.now() - mid.f > 14 * 864e5) return null;
  mid.at = mid.f; mid.midFrame = true; mid.n = mid.n || 0;
  return mid;
}
/* the last session's heartbeat, if it never left normally; in the desktop app, whose window may close without telling
   the page, only one that was struggling (frames over a second, or memory past 70%) counts */
function crashPrev() {
  let st = null; try { st = JSON.parse(store('beat') || 'null'); } catch (e) { st = null; }
  store('beat', '');
  const mid = crashMidFrame(); if (mid) return mid; // (died inside a frame: in the desktop app too, 1.23.1)
  if (!st || !st.at || Date.now() - st.at > 14 * 864e5) return null;
  const strained = (st.worst || 0) > 1000 || (st.limit && st.heap / st.limit > 0.7);
  return st.desktop && !strained ? null : st;
}
function crashRecover(st) {
  const d = autosaved(), pr = PRESETS[st.preset], mem = st.limit && st.heap / st.limit > 0.7;
  const was = `${pr ? pr.name : 'a setup'} with ${st.n.toLocaleString('en-US')} particles${st.heap ? `, using ${st.heap} of ${st.limit} MB of memory` : ''}${st.worst > 1000 ? `, its frames taking ${(st.worst / 1000).toFixed(1)} s` : ''}`;
  const when = d && d.savedAt ? new Date(d.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  const exp = st.exp && Object.keys(st.exp).length ? Object.keys(st.exp).map(k => EXP_NAME[k] || k) : [];
  const how = st.midFrame ? 'stopped in the middle of a frame: it froze (or crashed) while working out a step' : `probably ${mem ? 'ran out of memory' : 'froze or crashed'}`;
  crashShow({ title: 'Atom Forge stopped unexpectedly last time', text: `It was running ${was}${exp.length ? `, with Experimental ${exp.join(', ')} on` : ''}. It ${how}.` + (d ? ` The autosave from ${when} can be put back${d.fresh ? ' (this setup is kept as its name: it starts afresh)' : ''}${exp.length ? ' with normal physics' : ''}; if the same thing happens again, start fresh instead.` : ''),
    report: crashReport(st.midFrame ? 'froze or crashed in the middle of a frame' : 'stopped unexpectedly (froze or crashed)', st, st.midFrame ? crashSceneText(st) : ''), actions: (d ? [['restore', `Carry on from the autosave${when ? ' (' + when + ')' : ''}`]] : []).concat([['fresh', UI.menu ? 'Close' : 'Start fresh']]) });
}
function crashSceneText(st) {
  const c = st.c || {};
  return [`Experimental: ${st.exp && Object.keys(st.exp).length ? Object.entries(st.exp).map(([k, v]) => `${EXP_NAME[k] || k}${typeof v === 'boolean' ? '' : ` (${k === 'bo' ? (v === 2 ? 'quantum' : 'from the positions') : v})`}`).join(', ') : 'all normal'}${st.ultra ? '; ultra-realistic on' : ''}${st.d3 ? '; 3-D' : ''}`,
    `In the chamber: ${c.atoms || 0} atoms (${c.ions || 0} ions, ${c.bo || 0} with bond orders), ${c.e || 0} electrons, ${c.pos || 0} positrons, ${c.n || 0} neutrons, ${st.exo || 0} unstable particles, ${st.light || 0} light in flight${st.beads ? `; ${st.beads} beads` : ''}${st.waves ? `; ${st.waves} electron waves` : ''}${st.xq !== undefined ? `; quantum bonds unsettled ${st.xq} times` : ''}`,
    `Step ${st.dt} tu; ${st.threads} thread${st.threads > 1 ? 's' : ''}${st.worstTxt ? `; slowest recent frame: ${st.worstTxt}` : ''}; the frame began ${new Date(st.f).toLocaleTimeString()}`].join('\n');
}
function crashAction(a) {
  if (a === 'copy') {
    const ta = $('crashReport'), done = () => { $('crashNote').textContent = 'Copied.'; };
    $('crashDet').open = true;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(CRASH.report).then(done, () => { ta.select(); $('crashNote').textContent = 'Select all and copy the report below.'; });
    else { ta.select(); try { document.execCommand('copy'); done(); } catch (e) { /* (left selected) */ } }
    return;
  }
  const run = CRASH.wasRun;
  if (a === 'go') crashClose(true);
  else if (a === 'fix') {
    const bad = crashBad(); for (const p of bad) kill(p);
    try { forcesNoEvents(); } catch (e) { /* (the next step recomputes them) */ }
    log('tool', `Removed ${bad.length} particle${bad.length > 1 ? 's' : ''} with broken numbers`); crashClose(true);
  } else if (a === 'undo') { crashClose(false); undoStep(-1); setRunning(true); }
  else if (a === 'restart') { crashClose(false); loadPreset(UI.preset); }
  else if (a === 'restore') { crashClose(false); if (UI.menu) hideMainMenu(); restoreAutosave(ok => { if (!ok) log('tool', 'The autosave could not be put back'); }); }
  else if (a === 'fresh') crashClose(run && !UI.menu);
}
/* ---- My experiments: named saves, kept in the browser's database (IndexedDB: room for big setups, where the
   autosave's storage holds a few megabytes). A setup that cannot be put back (chips, beams, lasers, a ramp) is kept
   as which setup it is. */
const MINE = { db: null };
function mineDB() {
  if (MINE.db) return Promise.resolve(MINE.db);
  return new Promise((ok, no) => { try { const r = indexedDB.open('atomforge', 1); r.onupgradeneeded = () => r.result.createObjectStore('saves', { keyPath: 'id' }); r.onsuccess = () => { MINE.db = r.result; ok(MINE.db); }; r.onerror = () => no(r.error); } catch (e) { no(e); } });
}
function mineTx(mode, fn) { return mineDB().then(db => new Promise((ok, no) => { const tx = db.transaction('saves', mode), st = tx.objectStore('saves'), r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); })); }
function mineSay(t) { const m = $('mineMsg'); if (m) m.textContent = t; }
function mineRender() {
  mineTx('readonly', st => st.getAll()).then(list => {
    list = (list || []).filter(d => d.id !== AUTO.id).sort((a, b) => b.savedAt - a.savedAt); // (1.46: the big autosave's own entry is not one of them)
    $('mineList').innerHTML = list.length ? list.map(d => `<div class="minerow"><button class="btn small" data-load="${esc(d.id)}">Load</button><span><b>${esc(d.name)}</b><br><span class="note">${esc(new Date(d.savedAt).toLocaleString())} · ${d.fresh ? 'the setup as it starts' : (d.n || 0).toLocaleString('en-US') + ' particles'}${d.preset && PRESETS[d.preset] ? ' · from ' + esc(PRESETS[d.preset].name) : ''}</span></span><button class="btn small danger" data-del="${esc(d.id)}" title="Delete it (a second press)">Delete</button></div>`).join('')
      : '<p class="note">None yet: name the setup in the chamber now and save it.</p>';
  }, () => { $('mineList').innerHTML = '<p class="note">This browser keeps no database here (private window?): saves cannot be kept.</p>'; });
}
function openMine() {
  if (!MINE.bound) {
    MINE.bound = true;
    $('mineClose').onclick = () => hideModal('mineModal');
    const save = () => {
      const name = String($('mineName').value || '').trim().slice(0, 60) || (PRESETS[UI.preset] ? PRESETS[UI.preset].name : 'Experiment') + ' ' + new Date().toLocaleTimeString();
      let d; try { d = undoOK() ? worldToJSON() : { app: 'Atom Forge', fresh: true }; } catch (e) { mineSay('Could not save this one: ' + (e.message || e)); return; }
      Object.assign(d, { id: 'x' + Date.now().toString(36), name, savedAt: Date.now(), t: W.t, cam: [R.s, R.cx, R.cy], cam3: d.fresh ? undefined : cam3Get(), preset: UI.preset, n: W.parts.reduce((a, p) => a + (p.dead ? 0 : 1), 0) });
      mineTx('readwrite', st => st.put(d)).then(() => { mineSay(`Saved “${name}”${d.fresh ? ' (as the setup it is: its chips or beams cannot be put back mid-run)' : ''}.`); $('mineName').value = ''; mineRender(); }, (e) => mineSay('Could not save: ' + ((e && e.message) || 'the browser refused')));
    };
    $('mineSave').onclick = save;
    $('mineName').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } };
    $('mineList').onclick = (e) => {
      const l = e.target.closest('[data-load]'), dl = e.target.closest('[data-del]');
      if (l) mineTx('readonly', st => st.get(l.dataset.load)).then(d => {
        if (!d) return;
        undoMark('Load an experiment');
        if (d.fresh) { if (PRESETS[d.preset]) loadPreset(d.preset); }
        else { if (!REW.restoring) { rewClear(); grClear(); } const r = worldFromJSON(d); if (typeof r === 'string') { mineSay('Could not load it: ' + r); return; } speedNormal(); if (Number.isFinite(d.t)) W.t = d.t; if (Array.isArray(d.cam) && d.cam.every(Number.isFinite)) [R.s, R.cx, R.cy] = d.cam; cam3Put(d.cam3); UI.preset = typeof d.preset === 'string' ? d.preset : UI.preset; syncPresetSelect(); }
        hideModal('mineModal'); log('tool', `Loaded “${d.name}”`);
      });
      if (dl) { if (!dl.classList.contains('armed')) { dl.classList.add('armed'); dl.textContent = 'Sure?'; return; } mineTx('readwrite', st => st.delete(dl.dataset.del)).then(mineRender); }
    };
  }
  mineSay('Kept in this browser, as many as you like: everything in the chamber, the fields, the view.');
  mineRender(); showModal('mineModal'); $('mineName').focus();
}
function syncPresetSelect() { const sel = $('preset'); if (sel && [...sel.options].some(o => o.value === UI.preset)) sel.value = UI.preset; }
/* Tools remember their settings (Settings → Controls). */
function optSave() { if (SET.keepOpt) store('opt', JSON.stringify(OPT)); }
function optLoad() {
  if (!SET.keepOpt) return;
  let o = null; try { o = JSON.parse(store('opt') || 'null'); } catch (e) { o = null; }
  if (!o || typeof o !== 'object') return;
  for (const t in OPT) if (o[t] && typeof o[t] === 'object') for (const k in OPT[t]) if (typeof o[t][k] === typeof OPT[t][k] && (typeof o[t][k] !== 'number' || Number.isFinite(o[t][k]))) OPT[t][k] = o[t][k];
}
/* Pause when the window is not in front (Settings → Controls), and carry on when it is. */
function blurPause(away) {
  if (!SET.pauseBlur) return;
  if (away && UI.running && !UI.menu) { UI.blurPaused = true; setRunning(false); }
  else if (!away && UI.blurPaused) { UI.blurPaused = false; setRunning(true); }
}
/* Keep the screen awake while the simulation runs (Settings → Controls), as games do: a screen wake lock held while it
   runs in front, let go when it is paused, behind the main menu or hidden, so the computer's own sleep timer still
   works then. (The browser drops the lock itself when the page is hidden; it is asked for again on return.) */
const WAKE = { lock: null, asking: false };
function wakeTick() {
  const want = !!SET.wake && UI.running && !UI.menu && document.visibilityState === 'visible';
  if (want && !WAKE.lock && !WAKE.asking && navigator.wakeLock) {
    WAKE.asking = true;
    navigator.wakeLock.request('screen').then((l) => { WAKE.asking = false; WAKE.lock = l; l.addEventListener('release', () => { if (WAKE.lock === l) WAKE.lock = null; }); }, () => { WAKE.asking = false; });
  } else if (!want && WAKE.lock) { const l = WAKE.lock; WAKE.lock = null; l.release().catch(() => {}); }
}
/* Keyboard shortcuts (?) */
const KEYS = [['Simulation', [['Space', 'Play / pause'], ['.', 'One frame'], ['R', 'Reload the setup'], ['[ / ]', 'Slower / faster'], ['\\', 'Slow motion'], [',', 'Rewind: back a step'], ['Ctrl+Z', 'Undo'], ['Ctrl+Shift+Z, Ctrl+Y', 'Redo']]],
  ['View', [['+ / −, wheel', 'Zoom'], ['0', 'Fit the box'], ['1 … 9', 'Go to a kept view'], ['Shift+1 … 9', 'Keep this view'], ['V', 'Particle view'], ['O', 'Orbitals'], ['B', 'Chamber only'], ['F2', 'Save a picture of the chamber (PNG)'], ['F11', 'Borderless full screen'], ['Esc', 'Menu (or leave chamber only, drop the selection)']]],
  ['3-D lab', [['W / S', 'Fly forward / back'], ['A / D', 'Fly left / right'], ['E / Q', 'Fly up / down'], ['Space / Shift', 'Up / down while flying (Space alone plays and pauses)'], ['Arrows', 'Turn the view'], ['1 … 9', 'Fly to a kept camera view'], ['Shift+1 … 9', 'Keep this camera view (kept with a save too)'], ['Z / X', 'Spark / Erase (S and E fly in 3-D)'], ['Shift + wheel', 'Move the placing plane farther / nearer'], ['Click with Fire', 'Fire from the camera at the pointer (straight at an atom under it)']]],
  ['Particles', [['/', 'Find a particle by typing']]],
  ['Selection', [['Ctrl+C / Ctrl+V', 'Copy / paste'], ['Ctrl+A', 'Select all'], ['Delete', 'Delete the selected particle']]],
  ['Help', [['?', 'This list'], ['Shift+F10, menu key', 'Quick menu at the mouse'], ['Long press', 'Quick menu (touch, pen)']]]];
/* Help (0.70): getting started, moving around, keeping, and what the simulation does and does not do. */
/* Help → Other people's work → Download the source (1.44.1): the source of the LGPL parts is in the page itself
   (AF_LGPL_ZIP_B64, tools/lgplzip.js), so it can be had wherever the page is, with no site to depend on. */
function lgplSource() { if (typeof AF_LGPL_ZIP_B64 !== 'string') return null; const b = atob(AF_LGPL_ZIP_B64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const a = e.target && e.target.closest && e.target.closest('#lgplZip'); if (!a) return; e.preventDefault(); const u = lgplSource(); if (!u) { log('tool', 'This copy of the page was built without the source archive'); return; } fileSave('atom-forge-lgpl-parts-source.zip', new Blob([u], { type: 'application/zip' }), 'application/zip'); });
/* Where the game is shown inside another site's page (Patch), that site decides what the game may do, and a download or a
   new tab may be among what it does not allow. The archive is also a file beside the page there (licenses/, as
   tools/stage-app.js lays it), so Help gives that file's address to copy: asked for once, and shown only where the file
   answers (a web address; not the desktop app, not a page saved alone). */
let _lgplAsked = false;
function lgplAddress() {
  if (_lgplAsked || typeof location === 'undefined' || !/^https?:$/.test(location.protocol) || (typeof window !== 'undefined' && window.__TAURI__)) return; _lgplAsked = true;
  let url; try { url = new URL('licenses/atom-forge-lgpl-parts-source.zip', location.href.split(/[?#]/)[0]).href; } catch (e) { return; }
  fetch(url, { method: 'HEAD' }).then((r) => { if (!r.ok) return; $('lgplUrl').textContent = url; $('lgplAt').hidden = false; }).catch(() => {});
}
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { if (!(e.target && e.target.id === 'lgplCopy')) return; const url = $('lgplUrl').textContent, b = e.target, done = (ok) => { b.textContent = ok ? 'Copied' : 'Select it and copy'; setTimeout(() => { b.textContent = 'Copy address'; }, 2500); };
  const sel = () => { const r = document.createRange(); r.selectNodeContents($('lgplUrl')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* the address stays selected */ } done(ok); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(() => done(true), sel); else sel(); });
function openHelp() { $('helpVer').textContent = `Atom Forge ${document.title.replace(/^Atom Forge /, '')}.`; const lt = $('licText'); if (lt && !lt.textContent && typeof AF_NOTICES === 'string') lt.textContent = AF_NOTICES; const ls = $('lgplSize'); if (ls && !ls.textContent && typeof AF_LGPL_ZIP_B64 === 'string') ls.textContent = `(a zip archive, ${(AF_LGPL_ZIP_B64.length * 0.75 / 1e6).toFixed(1)} MB)`; lgplAddress(); showModal('helpModal'); } // (1.39.6: the notices and licence texts of other people's work, embedded by build.js)
function openKeys() {
  const tools = TOOLS.filter(t => t.key && t.key.length === 1).map(t => [t.key3 ? `${t.key} (3-D: ${t.key3})` : t.key, t.name]);
  $('keysList').innerHTML = [['Tools', tools], ...KEYS].map(([h, rows]) => `<h4>${esc(h)}</h4>` + rows.map(([k, d]) => `<div><span>${esc(d)}</span><kbd>${esc(k)}</kbd></div>`).join('')).join('');
  showModal('keysModal');
}
/* Quit: the desktop app closes (the chamber is kept first, for Continue); a browser tab can only be closed by hand. */
function quitApp() {
  autosave(); crashBye();
  const w = tauriWin();
  if (w) { Promise.resolve(w.close()).catch(() => {}); return; }
  const n = UI.menu ? $('mmNote') : $('escNote'); if (n) n.textContent = 'In a browser, close the tab to quit: the chamber is kept for next time.';
}
/* The Esc menu: the game paused while it is open. */
function openEscMenu() {
  UI.escRun = UI.running; setRunning(false);
  $('escQuit').hidden = !tauriWin(); $('escNote').textContent = '';
  showModal('escModal');
}
function closeEscMenu(resume = true) { hideModal('escModal'); if (resume && UI.escRun) setRunning(true); UI.escRun = false; }
function escAction(a) {
  if (a === 'resume') closeEscMenu();
  else if (a === 'settings') { closeEscMenu(); openSettings(); }
  else if (a === 'keys') { closeEscMenu(); openKeys(); }
  else if (a === 'help') { closeEscMenu(); openHelp(); }
  else if (a === 'tour') { closeEscMenu(); tourStart(); }
  else if (a === 'gallery') { closeEscMenu(); $('bGallery').click(); }
  else if (a === 'share') { closeEscMenu(); $('bShare').click(); }
  else if (a === 'menu') { closeEscMenu(false); showMainMenu(); }
  else if (a === 'quit') quitApp();
}
/* The main menu: at start (Settings → General) and from the Esc menu. A setup runs behind it, the chamber alone.
   It opens on a choice of 2-D or 3-D (asked for by the user: "an extra main menu where you select 2d and 3d"), with
   Continue above it when a chamber was kept; 2-D leads to the flat game's menu, 3-D to the 3-D lab's (its setups, over
   a 3-D world turning slowly), and each has a way back to the choice. */
const MM_BG = ['neon', 'combustion', 'oven', 'water', 'soup'];
const MM_BG3 = 'mol3d';
const MMV = { v: 'choose' };
/* Whether a kept chamber (autosave) is a 3-D one, and its setup's name, for the Continue buttons. */
function autosave3d(d) { return !!d && (d.fresh ? is3dPreset(d.preset) : !!d.d3); }
function mmBg(d3) {
  const keep = store('preset'), bg = MM_BG.filter(k => PRESETS[k]);
  loadPreset(d3 ? MM_BG3 : bg[Math.floor(Math.random() * bg.length)] || 'empty');
  if (keep) store('preset', keep); // (the setup behind the menu is not the one to start with next time)
  $('hint').hidden = true; $('narr').hidden = true; W.slowmo = false; setRunning(true); fitView();
  if (!d3 && R.w > 700) { R.s *= 0.85; R.cx -= Math.min(0.26 * R.w, 360) / R.s; } // (the setup off to the right of the menu)
  MMP.base = [R.s, R.cx, R.cy]; MMP.base3 = d3 ? { yaw: R.cam3.yaw, pitch: R.cam3.pitch, dist: R.cam3.dist * (R.w > 700 ? 1.3 : 1.1) } : null;
  W.slowmo = store('slowmo') !== '0';
}
/* The menu's view: 'choose' (2-D or 3-D), '2d' or '3d'; the parts come in again as at the start. */
function mmView(v) {
  MMV.v = v; const m = $('mainMenu'); m.dataset.v = v;
  const kept = autosaved(), k3 = autosave3d(kept);
  $('mmChoose').hidden = v !== 'choose'; $('mmBtns').hidden = v !== '2d'; $('mmBtns3').hidden = v !== '3d'; $('mmSetups').hidden = true;
  $('mmCont0').hidden = !kept; $('mmContinue').hidden = !kept || k3; $('mmContinue3').hidden = !kept || !k3;
  if (kept) { const p = PRESETS[kept.preset]; $('mmContWhere').textContent = (p ? p.name : '') + (k3 ? ' (3-D)' : ''); }
  $('mmTag').innerHTML = v === '3d' ? '3-D lab <span class="pv">Preview</span>' : v === '2d' ? 'the 2-D game' : 'particles, atoms and molecules from real physics';
  $('mmNote').textContent = '';
  if (!MMP.still) { m.classList.remove('in'); void m.offsetWidth; m.classList.add('in'); }
  const panel = v === 'choose' ? $('mmChoose') : v === '2d' ? $('mmBtns') : $('mmBtns3');
  let i = 0; for (const b of panel.querySelectorAll('.btn:not(.mm-back), .mm-mode')) b.style.setProperty('--i', i++);
  const f = panel.querySelector(v === 'choose' ? (kept ? '#mmCont0' : '#mmMode2d') : '.btn:not([hidden]):not(.mm-back)'); if (f) f.focus();
}
function showMainMenu() {
  if (!UI.menu) autosave();
  UI.menu = true; R.menu = true; document.body.classList.add('menu'); closeQuickMenu();
  for (const id of ['setModal', 'escModal', 'keysModal', 'galModal', 'shareModal']) if (!$(id).hidden) hideModal(id);
  mmBg(false);
  MMP.t = 0; $('mainMenu').classList.remove('out');
  $('mmQuit').hidden = $('mmQuit0').hidden = !tauriWin();
  $('mainMenu').hidden = false;
  mmView('choose');
}
function hideMainMenu() {
  if (!UI.menu) return;
  UI.menu = false; R.menu = false; document.body.classList.remove('menu'); UNDO.back.length = 0; UNDO.fwd.length = 0; UNDO.size = 0;
  if (!store('toured') && !window.AF_NO_MENU) setTimeout(tourStart, 700); // (the first time: a short tour)
  const m = $('mainMenu'); // (it fades and falls back into the chamber; the panels are there at once)
  if (MMP.still) { m.hidden = true; return; }
  m.classList.remove('in'); m.classList.add('out'); clearTimeout(MMP.outT); MMP.outT = setTimeout(() => { if (!UI.menu) { m.hidden = true; m.classList.remove('out'); } }, 260);
}
/* The main menu's depth: three layers — the chamber far behind, a glow between, the title and buttons in front — that
   the camera looks at slightly from where the mouse is (the chamber shifts least, the buttons most, and the card tilts
   toward it); with no mouse it sways slowly on its own. Off with Reduce motion (the system setting). Behind the 3-D
   menu the 3-D world turns slowly (a full turn in about a minute), off to the right of the card, and leans toward the
   mouse a little. */
const MMP = { mx: 0, my: 0, x: 0, y: 0, t: 0, last: 0, base: null, base3: null, still: false, down: false, over: false }; // (down: a pointer pressed on the menu; over: the pointer on a button, where it does not sway by itself, 1.23.2)
function mmTick(dt) {
  if (!UI.menu || !MMP.base) return;
  MMP.t += dt;
  if (MMP.down) return; // (held still while a button is pressed, so the press and the release land on the same button, 1.23.2)
  const idle = performance.now() - MMP.last > 2500 && !MMP.over, tx = idle ? 0.35 * Math.sin(MMP.t * 0.37) : MMP.mx, ty = idle ? 0.25 * Math.sin(MMP.t * 0.29 + 1) : MMP.my;
  const k = 1 - Math.exp(-dt * (idle ? 1.2 : 5));
  MMP.x += (tx - MMP.x) * k; MMP.y += (ty - MMP.y) * k;
  if (W.d3 && MMP.base3) { // (the 3-D world behind the 3-D menu: a turntable, the box to the right of the card)
    const c = R.cam3, b = MMP.base3, still = MMP.still;
    c.yaw = b.yaw + (still ? 0 : MMP.t * 0.1 + MMP.x * 0.12); c.pitch = b.pitch + (still ? 0 : MMP.y * 0.08); c.dist = b.dist;
    const sh = R.w > 700 ? Math.min(0.2 * R.w, 260) : 0, kk = sh * (R.cam3.dist / Math.max(1, (R.h / 2) / Math.tan(c.fov / 2)));
    c.tx = -kk * Math.cos(c.yaw); c.ty = 0; c.tz = kk * Math.sin(c.yaw); // (the target to the left along the view's right: the box shows right of centre)
    if (still) return;
  } else {
    if (MMP.still) return;
    const [s0, cx0, cy0] = MMP.base, z = 1 + 0.025 * (Math.abs(MMP.x) + Math.abs(MMP.y)) / 2;
    R.s = s0 * z; R.cx = cx0 + MMP.x * 0.035 * R.w / R.s; R.cy = cy0 - MMP.y * 0.035 * R.h / R.s; // (far away: it moves a little)
  }
  const st = $('mainMenu').style;
  st.setProperty('--mx', MMP.x.toFixed(4)); st.setProperty('--my', MMP.y.toFixed(4));
}
function mmSetups(d3 = false) { // (d3: the 3-D lab's setups; otherwise the flat game's)
  const groups = new Map();
  for (const [k, p] of Object.entries(PRESETS)) { if (!p.name || k === 'ai' || !!p.d3 !== d3) continue; const g = p.group || 'Other'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push([k, p.name]); }
  let i = 0; $('mmList').innerHTML = (d3 ? `<p class="mm-note3d">The 3-D mode is a preview: atoms, molecules, liquids and gases in a cube you can turn (right-drag or Alt+drag, the wheel to zoom, W A S D to fly, E and Q up and down, 0 to fit). Fields, magnets, light and unstable particles work in 3-D too, with their captures and hits on nuclei (muonic atoms, nuclear stars, muonium), and nuclear reactions: decay, neutrons, fission, fusion; antimatter too (antiatoms, antihydrogen, protonium, annihilation); the collider, placed objects and chips stay in the flat game for now.</p>` : '') +
    [...groups].map(([g, list]) => `<h4>${esc(g)}</h4>` + list.map(([k, n]) => `<button data-mmp="${esc(k)}" style="--i:${Math.min(i++, 14)}">${esc(n)}</button>`).join('')).join('');
  $('mmChoose').hidden = true; $('mmBtns').hidden = true; $('mmBtns3').hidden = true; $('mmSetups').hidden = false; $('mmList').scrollTop = 0;
}
/* The 3-D menu's setups: the six marked d3, as the menu's own buttons. */
function mmList3() { $('mmList3').innerHTML = Object.entries(PRESETS).filter(([, p]) => p.d3 && p.name).map(([k, p]) => `<button class="btn" data-mmp="${esc(k)}">${esc(p.name)}</button>`).join(''); }
function mmAction(a) {
  if (a === 'continue') { hideMainMenu(); restoreAutosave(ok => { if (!ok) loadPreset('empty'); }); }
  else if (a === 'empty') { hideMainMenu(); loadPreset('empty'); syncPresetSelect(); setRunning(true); }
  else if (a === 'setups') mmSetups();
  else if (a === 'lab3d' || a === 'mode3d') { if (!W.d3) mmBg(true); mmView('3d'); }
  else if (a === 'mode2d') { if (W.d3) mmBg(false); mmView('2d'); }
  else if (a === 'choose') { if (W.d3) mmBg(false); mmView('choose'); }
  else if (a === 'back') mmView(MMV.v);
  else if (a === 'gallery') $('bGallery').click();
  else if (a === 'bec') { hideMainMenu(); restoreAutosave(ok => { if (!ok) loadPreset('empty'); openBec(); }); }
  else if (a === 'settings') openSettings();
  else if (a === 'settings3') openSettings('d3');
  else if (a === 'help') openHelp();
  else if (a === 'quit') quitApp();
}
function menusInit() {
  document.addEventListener('pointerdown', (e) => { if (!$('pmenu').hidden && !e.target.closest('#pmenu, #palette .cat')) pmenuClose(); }, true);
  MMP.still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('mainMenu').addEventListener('pointermove', (e) => { MMP.mx = clamp(2 * e.clientX / innerWidth - 1, -1, 1); MMP.my = clamp(2 * e.clientY / innerHeight - 1, -1, 1); MMP.last = performance.now(); });
  $('mainMenu').addEventListener('pointerleave', () => { MMP.mx = 0; MMP.my = 0; MMP.over = false; MMP.down = false; });
  $('mainMenu').addEventListener('pointerover', (e) => { MMP.over = !!e.target.closest('button'); });
  $('mainMenu').addEventListener('pointerdown', () => { MMP.down = true; });
  window.addEventListener('pointerup', () => { MMP.down = false; }); window.addEventListener('pointercancel', () => { MMP.down = false; });
  mmList3();
  for (const [k, img] of [['menu2d', $('mmShot2d')], ['menu3d', $('mmShot3d')]]) { if (SETSHOTS[k]) img.src = SETSHOTS[k]; else img.parentElement.hidden = true; }
  $('mmVer').textContent = (/\d+\.\d+\.\d+/.exec(document.title) || [''])[0];
  $('mainMenu').addEventListener('click', (e) => {
    const p = e.target.closest('[data-mmp]'); if (p) { hideMainMenu(); loadPreset(p.dataset.mmp); syncPresetSelect(); if (!SET.startPaused) setRunning(true); return; }
    const b = e.target.closest('[data-mm]'); if (b) mmAction(b.dataset.mm);
  });
  $('escModal').addEventListener('click', (e) => { if (e.target.id === 'escModal') { closeEscMenu(); return; } const b = e.target.closest('[data-esc]'); if (b) escAction(b.dataset.esc); });
  $('keysClose').onclick = () => hideModal('keysModal');
  $('helpClose').onclick = () => hideModal('helpModal');
  $('keysModal').addEventListener('click', (e) => { if (e.target.id === 'keysModal') hideModal('keysModal'); });
  window.addEventListener('blur', () => blurPause(true)); window.addEventListener('focus', () => blurPause(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { autosave(); crashBye(); blurPause(true); } else blurPause(false); });
  window.addEventListener('pagehide', () => { autosave(); crashBye(); });
  $('crashModal').addEventListener('click', (e) => { const b = e.target.closest('[data-crash]'); if (b) crashAction(b.dataset.crash); });
  window.addEventListener('error', (e) => { if (e.error || (e.message && e.message !== 'Script error.')) crashError(e.error || new Error(e.message), 'event'); });
  $('toolopts').addEventListener('change', () => optSave());
  $('toolopts').addEventListener('input', (e) => { if (e.target.type === 'range') rangeFill(e.target); }); // (the slider's filled part, 1.39.2)
  // the panel's inner edge: drag to make it wider or narrower (Settings → Display)
  const sp = document.createElement('div'); sp.className = 'psplit'; sp.title = 'Drag to resize the panel'; $('panel').appendChild(sp);
  sp.addEventListener('pointerdown', (e) => {
    e.preventDefault(); sp.setPointerCapture(e.pointerId); sp.classList.add('on');
    const main = document.querySelector('.main').getBoundingClientRect(), ui = SET.ui || 1, gap = 10;
    const move = (ev) => {
      const w = SET.side === 'left' ? (ev.clientX - main.left) / ui : (main.right - ev.clientX) / ui;
      SET.pw = clamp(Math.round(w - gap / 2), 280, 760); document.documentElement.style.setProperty('--pw', SET.pw + 'px');
    };
    const up = () => { sp.classList.remove('on'); sp.removeEventListener('pointermove', move); sp.removeEventListener('pointerup', up); store('settings', JSON.stringify(SET)); syncSettings(); };
    sp.addEventListener('pointermove', move); sp.addEventListener('pointerup', up);
  });
}

/* ------------------------------------------------------------------ keyboard */
function onKey(e) {
  const tag = (e.target && e.target.tagName) || '';
  if (CRASH.open) { if (e.key === 'Escape') { e.preventDefault(); crashClose(false); } return; } // (the crash dialog: Esc closes it, still paused)
  if (QM.open) {
    if (e.key === 'Escape') { e.preventDefault(); closeQuickMenu(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); qmMove(e.key === 'ArrowDown' ? 1 : -1); return; }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab' || e.key === 'Shift') return; // (the focused item's own keys)
    closeQuickMenu();
  }
  if (e.key === 'F11') { e.preventDefault(); setWindowMode(DM.win === 'borderless' ? 'windowed' : 'borderless'); return; }
  if (UI.big && !$('chartModal').hidden && (e.key === '+' || e.key === '=' || e.key === '-')) { e.preventDefault(); const r = $('chartBody').getBoundingClientRect(); chartZoom(e.key === '-' ? 0.8 : 1.25, r.width / 2, r.height / 2); return; } // (1.31 item 72)
  if (SHOT.open) { if (e.key === 'Escape') { e.preventDefault(); shotClose(); } else if (e.key === '+' || e.key === '=') shotZoom(1.25, innerWidth / 2, innerHeight / 2); else if (e.key === '-') shotZoom(0.8, innerWidth / 2, innerHeight / 2); return; } // (the enlarged Settings picture has the keys while open, 1.23.2)
  if (e.key === 'Escape') {
    if (!$('pmenu').hidden) { pmenuClose(); return; }
    if (!$('escModal').hidden) { e.preventDefault(); closeEscMenu(); return; }
    if (!$('chartModal').hidden) { chartClose(); return; } // (1.31 item 72)
    if (BEC.open) { becClose(); return; } // (1.35)
    for (const id of ['bpModal', 'madeModal', 'ptModal', 'molModal', 'bldModal', 'nucModal', 'setModal', 'shareModal', 'askModal', 'galModal', 'keysModal']) if (!$(id).hidden) { hideModal(id); return; }
    if (UI.menu) { if (!$('mmSetups').hidden) mmAction('back'); else if (MMV.v !== 'choose') mmAction('choose'); return; }
    if (!$('tour').hidden) { tourEnd(); return; }
    if (REW.open) { rewLive(); return; }
    if (DM.on) { e.preventDefault(); setChamberOnly(false); return; }
    if (UI.pasting) { cancelPaste(); return; }
    if (UI.drag) { if (W.tool) W.tool.active = false; W.grab = null; UI.drag = null; R.overlay = null; return; }
    if (R.sel || R.selX || R.msel.size) { R.sel = null; R.selX = null; R.follow = null; renderInspect(); if (R.msel.size) clearSelection(); return; }
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { e.target.blur(); return; } // (Esc in a field leaves the field)
    e.preventDefault(); openEscMenu(); return; // (nothing else to let go of: the Esc menu)
  }
  if (UI.menu || ['chartModal', 'madeModal', 'ptModal', 'molModal', 'bldModal', 'nucModal', 'setModal', 'shareModal', 'askModal', 'galModal', 'escModal', 'keysModal'].some(id => !$(id).hidden)) return;
  if (tag === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  if (tag === 'SELECT' || tag === 'TEXTAREA') return;
  if ((e.ctrlKey || e.metaKey) && !e.altKey) { // copy, paste, select all: the selection (or the inspected particle)
    const kk = e.key.toLowerCase();
    if (kk === 'c' && tag !== 'INPUT') { e.preventDefault(); copySelection(); return; }
    if (kk === 'v' && tag !== 'INPUT') { e.preventDefault(); armPaste(); return; }
    if (kk === 'a' && tag !== 'INPUT') { e.preventDefault(); selectAll(); return; }
    if (kk === 'z' && tag !== 'INPUT') { e.preventDefault(); undoStep(e.shiftKey ? 1 : -1); return; }
    if (kk === 'y' && tag !== 'INPUT') { e.preventDefault(); undoStep(1); return; }
    return;
  }
  if (e.altKey) return;
  const k = e.key;
  if (k === 'ContextMenu' || (k === 'F10' && e.shiftKey)) { // the keyboard's menu key: the quick menu at the pointer
    e.preventDefault();
    const m = UI.mouse, inside = m && m[0] >= 0 && m[1] >= 0 && m[0] <= R.w && m[1] <= R.h;
    openQuickMenu(inside ? m[0] : R.w / 2, inside ? m[1] : R.h / 2); return;
  }
  if (W.d3 && fly3Down(e)) { e.preventDefault(); return; } // (3-D: W A S D, Q E, and Space / Shift while flying move the camera, 1.23.2)
  if (k === ' ') { if (tag === 'BUTTON') return; e.preventDefault(); if (e.repeat) return; UI.spaceDown = true; UI.spacePan = false; if (REW.open) { rewCommit(); return; } setRunning(!UI.running); return; } // (held, a drag pans: Help's "Space held"; bug fix after 1.25: nothing set spaceDown, and a held Space toggled play over and over)
  if (k === '.') { UI.stepOnce = true; return; }
  if (k === '[') { stepSpeed(-1); return; }
  if (k === ']') { stepSpeed(1); return; }
  if (k === '\\') { toggleSlowmo(); return; }
  if (k === '+' || k === '=') { zoomAt(R.w / 2, R.h / 2, 1.25); return; }
  if (k === '-' || k === '_') { zoomAt(R.w / 2, R.h / 2, 0.8); return; }
  if (k === '0') { fitView(); return; }
  if ((k === 'Delete' || k === 'Backspace') && R.msel.size) { deleteSelection(); return; }
  if ((k === 'Delete' || k === 'Backspace') && R.sel) { undoMark('Delete'); kill(R.sel); R.sel = null; renderInspect(); return; }
  if (tag === 'INPUT') return; // range sliders keep their arrow keys and letters stay safe
  if (W.d3 && /^Arrow(Left|Right|Up|Down)$/.test(k) && tag !== 'BUTTON') { e.preventDefault(); const st = e.shiftKey ? 45 : 12; cam3Orbit(k === 'ArrowLeft' ? -st : k === 'ArrowRight' ? st : 0, k === 'ArrowUp' ? -st : k === 'ArrowDown' ? st : 0); return; } // (3-D: the arrow keys turn the view)
  if (k === '/') { e.preventDefault(); const fb = document.querySelector('#palette [data-find]'); if (fb) pfindOpen(fb); return; }
  if (k === 'F2') { e.preventDefault(); shotSave(); return; }
  if (k === 'v' || k === 'V') { toggleParticleView(); return; }
  if (k === 'b' || k === 'B') { setChamberOnly(!DM.on); return; }
  if (k === '?') { e.preventDefault(); openKeys(); return; }
  if (/^Digit[1-9]$/.test(e.code || '')) { const n = e.code.slice(5); e.preventDefault(); if (e.shiftKey) viewSave(n); else viewGo(n); return; }
  if (k === ',') { e.preventDefault(); rewOpen(); rewStep(-1); return; }
  if (k === 'o' || k === 'O') { toggleOrbitalView(); return; }
  const up = k.toUpperCase();
  if (up === 'R') { loadPreset(UI.preset); return; }
  const t = TOOLS.find(t => toolKey(t) === up);
  if (t) setTool(t.id);
}
/* A tool's letter: in 3-D, Spark and Erase move to Z and X (S and E fly the camera there, 1.23.2). */
function toolKey(t) { return W.d3 && t.key3 ? t.key3 : t.key; }

/* ------------------------------------------------------------------ settings
   Kept in this browser. (Performance mode, which set the particle limit, resolution and glows together, is gone, 1.23.2:
   the owner found it obsolete; the settings it set stay, each on its own, and a stored prePerf or perf is ignored.) */
const SET_DEF = { wave: 0, bo: 0, pi: 0, piRpc: 1, qeq: 0, rc: 6, motion: true, inc: false, dtMax: 0.04, resBig: false, ultra: false, maxParts: 4000, res: 'sharp', budget: 10, effects: true, theme: 'system', tunit: 'K', munit: 'auto', tips: true, fps: true, threads: 'auto', gl: 'gl', apiKey: '', apiModel: '', prio: 0, prioAuto: false, startPaused: true, trail: 0.5, trailClock: 'real', narr: false, win: 'windowed', cursor: 'chamber',
  fpsCap: 0, atomScale: 1, labels: 'always', badges: 'always', caps: 'on', lightSlow: false, flashLow: false, cvd: false, ui: 1, side: 'right', pw: 356, wheel: 1, zoomTo: 'cursor', keepOpt: true, pauseBlur: false, wake: true, start: 'menu', autosave: true, eunit: 'eV', lunit: 'A', rewOn: true, rewSpan: 60, rewEvery: 0.5, rewMem: 250,
  fov3: 40, proj3: 'persp', fog3: 'normal', box3: 'grid', axes3: true, dist3: true, lbl3: 'front', orbit3: 1, orbitInv: false, spin3: 0 }; // (the last row: Settings → 3-D, display and camera only)
const SET_OK = { bo: [0, 1, 2], pi: [0, 8, 16, 32], piRpc: [0, 1], qeq: [0, 10, 1], rc: [6, 9, 12], dtMax: [0.04, 0.02, 0.01], maxParts: [2000, 4000, 8000, 12000, 20000, 35000, 50000, 75000, 100000].concat(AF_BIG ? [250000, 500000, 1000000, 2000000] : []), // (the desktop app: to two million, item 127)
  res: ['sharp', 'standard', 'fast'], budget: [6, 10, 16, 24], theme: ['system', 'light', 'dark'], munit: ['auto', 'u', 'MeV'], tunit: ['K', 'C', 'F'], threads: ['auto', '1', '2', '4', '8', '16', '32'], gl: ['gl', '2d'], prio: [0, 1, 2, 3, 4], trail: [0.5, 1.5, 4], trailClock: ['real', 'sim'] , win: ['windowed', 'borderless'], cursor: ['never', 'chamber', 'always'] , fpsCap: [0, 30, 60, 120, 144], atomScale: [1, 0.7, 0.45], labels: ['always', 'hover', 'never'], badges: ['always', 'hover', 'never'], ui: [0.9, 1, 1.1, 1.25, 1.5], side: ['right', 'left'], wheel: [0.5, 1, 2], zoomTo: ['cursor', 'centre'], start: ['menu', 'last', 'setup'], eunit: ['eV', 'kJ', 'kcal'], lunit: ['A', 'nm', 'pm'] , rewSpan: [30, 60, 120, 300], rewEvery: [0.25, 0.5, 1, 2], rewMem: [100, 250, 500, 1000],
  fov3: [30, 40, 55, 70], proj3: ['persp', 'ortho'], fog3: ['off', 'low', 'normal', 'high'], box3: ['grid', 'edges', 'off'], lbl3: ['front', 'all'], orbit3: [0.5, 1, 2], spin3: [0, 6, 18] };
const FOG3 = { off: 0, low: 0.3, normal: 0.55, high: 0.8 }; // (how far the farthest atoms fade toward the background)
Object.assign(SET_DEF, { metal: 0 }); SET_OK.metal = [0, 1]; // (Experimental: bond orders for metals, 1.25)
Object.assign(SET_DEF, { xq: 1 }); SET_OK.xq = [1, 2, 5, 6]; // (5: exact, full CI, 1.39.6; 6: g-xTB, item 122)
 // (Experimental: the quantum bonds' method, GFN1-xTB or GFN2-xTB, 1.26)
Object.assign(SET_DEF, { xqs: 1 }); SET_OK.xqs = [0, 1]; // (Experimental: the quantum bonds' spins, paired or polarized, 1.26; Polarized normal since the spin-branch books were fixed: the owner, 2026-11-05)
Object.assign(SET_DEF, { lps: 0, sigh: 0, pis: 0 }); SET_OK.lps = [0, 1]; SET_OK.sigh = [0, 1]; SET_OK.pis = [0, 1]; SET_DEF.pold = 0; SET_OK.pold = [0, 1]; // (Experimental: directional forces, 1.26: sites.js)
Object.assign(SET_DEF, { rpExo: false }); // (Experimental → Realistic particles: exotic atoms as real atoms, 1.27: hep.js RP)
Object.assign(SET_DEF, { rpPs: false, rpMu: false }); // (Experimental → Realistic particles: positronium; muonium as hydrogen and μSR, 1.27: hep.js RP)
Object.assign(SET_DEF, { rpRes: false, rpNuc: false }); // (Realistic particles 5 and 6, 1.27: hep.js RP.res, RP.nuc)
SET_DEF.rpCpm = false; // (Experimental → Realistic particles: charged particles in matter, 1.27: hep.js RP.cpm)
SET_DEF.waveF = 'eff'; SET_OK.waveF = ['eff', 'full']; // (Electrons as waves → as blobs (eFF) or full waves, fwave.js, 1.32 item 76)
SET_DEF.cpmX = 1; SET_OK.cpmX = [1, 1000, 1000000]; // (Realistic particles → Matter depth: its rare processes sped up, hep.js RP.cpmX, 1.27 item 26)
Object.assign(SET_DEF, { rpPol: false }); // (Realistic particles 7, 1.27: photon polarization and Klein–Nishina, hep.js RP.pol)
Object.assign(SET_DEF, { rpRay: false, rpBsm: false }); // (rpBsm: hypothetical particles in colliders, 1.39.3 item 112)
Object.assign(SET_DEF, { rpRay: false }); // (Realistic particles, 1.27 feature 22: Rayleigh scattering, pold.js RP.ray)
Object.assign(SET_DEF, { rpExm: false }); // (Realistic particles, 1.27 feature 24: unstable particles meet each other, hep.js RP.exm)
Object.assign(SET_DEF, { rpPwave: false }); // (Realistic particles, 1.27 feature 19: photons as waves, RP.pwave)
Object.assign(SET_DEF, { rpAq: false }); // (Realistic particles, 1.29 item 59: hydrated electrons, RP.aq)
Object.assign(SET_DEF, { xgrav: 0, xgk: 0, xrad: false, xbi: false, xspin: 0, xnu: 0, xlrq: false, xdisp: false, xnucl: false }); // (Experimental → More forces, 1.34: xforces.js)
/* (1.39.3 item 120; the owner: "make every settings switch that doesnt impact performance, is realistic and doesnt change
   the game too much on by default") On from the start: each measured ×1 in both modes and tagged realistic; kept as the
   player leaves them (expFree). */
const SET_ON = ['rpPs', 'rpMu', 'rpExo', 'rpRes', 'rpNuc', 'rpExm', 'rpAq', 'xbi', 'xrad'];
for (const k of SET_ON) SET_DEF[k] = true;
SET_DEF.real = false; // (Experimental → Maximum realism, 1.39.6 item 121)
Object.assign(SET_OK, { xgrav: [0, 1, 2], xgk: [0, 24, 30, 33, 36], xspin: [0, 1, 2], xnu: [0, 1, 16, 18, 20] });
const SET = Object.assign({}, SET_DEF);
const SET_EXP = ['dtMax', 'resBig', 'inc', 'rc', 'qeq', 'pi', 'piRpc', 'bo', 'wave', 'ultra']; // (the Experimental tab: back to normal at every start, not read from storage, 1.23.1)
SET_EXP.push('metal'); // (1.25)
SET_EXP.push('xq'); // (1.26)
SET_EXP.push('xqs'); // (1.26)
const EXP_NAME = { dtMax: 'shorter longest step', resBig: 'resonance in large rings', inc: 'detailed nuclear collisions', rc: 'longer force reach', qeq: 'induced charges', pi: 'quantum nuclei', piRpc: 'exact bead forces', bo: 'bond orders', wave: 'electrons as waves', ultra: 'the ultra-realistic mode' }; // (ultra: in the Experimental tab since 1.23.2)
EXP_NAME.metal = 'many-body metals'; // (1.25)
EXP_NAME.xq = 'GFN2-xTB'; // (1.26)
EXP_NAME.xqs = 'paired spins'; // (1.26: only Paired is away from normal, Polarized being normal)
SET_EXP.push('lps', 'sigh', 'pis'); // (1.26)
SET_EXP.push('pold'); EXP_NAME.pold = 'polarizability by direction'; // (Experimental: induced dipoles, 1.27: pold.js; its default with the others' before SET)
EXP_NAME.lps = 'lone pairs'; EXP_NAME.sigh = 'halogen σ-holes'; EXP_NAME.pis = 'π-stacking'; // (1.26)
SET_EXP.push('rpExo'); EXP_NAME.rpExo = 'exotic atoms'; // (1.27)
SET_EXP.push('rpPs', 'rpMu'); EXP_NAME.rpPs = 'positronium'; EXP_NAME.rpMu = 'muonium as hydrogen'; // (1.27)
SET_EXP.push('rpRes', 'rpNuc'); EXP_NAME.rpRes = 'resonance widths and heavy flavour'; EXP_NAME.rpNuc = 'nuclear spin, γ lines and neutron cross sections'; // (1.27)
SET_EXP.push('rpCpm'); EXP_NAME.rpCpm = 'charged particles in matter'; // (1.27)
SET_EXP.push('waveF'); EXP_NAME.waveF = 'electrons as full waves'; // (1.32 item 76)
SET_EXP.push('cpmX'); EXP_NAME.cpmX = 'matter depth'; // (1.27 item 26)
SET_EXP.push('rpPol'); EXP_NAME.rpPol = 'photon polarization'; // (1.27)
SET_EXP.push('rpRay'); EXP_NAME.rpRay = 'Rayleigh scattering'; // (1.27)
SET_EXP.push('rpBsm'); EXP_NAME.rpBsm = 'hypothetical particles in colliders'; // (1.39.3)
SET_EXP.push('rpExm'); EXP_NAME.rpExm = 'unstable particles meeting'; // (1.27)
SET_EXP.push('rpPwave'); EXP_NAME.rpPwave = 'photons as waves'; // (1.27)
SET_EXP.push('rpAq'); EXP_NAME.rpAq = 'hydrated electrons'; // (1.29)
SET_EXP.push('xgrav', 'xgk', 'xrad', 'xbi', 'xspin', 'xnu', 'xlrq', 'xdisp', 'xnucl'); Object.assign(EXP_NAME, { xgrav: 'gravity', xgk: 'gravity\u2019s strength', xrad: 'radiation from accelerating charges', xbi: 'magnetic fields of moving charges', xspin: 'atomic magnets', xnu: 'neutrinos meeting matter', xlrq: 'full-range partial charges', xdisp: 'three-body dispersion', xnucl: 'nucleons inside nuclei' }); // (1.34)
SET_EXP.push('real'); EXP_NAME.real = 'maximum realism'; // (1.39.6)
/* Maximum realism (Settings → Experimental, 1.39.6, item 121; the owner: "add a full realism mode that solves the wave function
   for every particle and does everything that was avoided due to performance"). One switch that sets every Experimental
   approximation to its most realistic choice at once: quantum bonds by the exact method (full CI for up to 10 electrons
   of H to Ne, fci.js; above, g-xTB: boQmPast, the owner's "yes" of 2026-11-28; GFN2-xTB before, and still where there
   is no WebAssembly), electrons as full waves (flat; blobs in 3-D, where full waves are not built),
   32 beads with every bead's force, induced charges every step, the many-body metals, lone pairs, σ-holes, π-stacking,
   polarizability by direction, full-range partial charges, three-body dispersion, nucleons inside nuclei, atomic
   magnets with exchange, real neutrinos, gravity with the Earth's pull, charged particles in matter, detailed nuclear
   collisions, resonance in large rings, photon polarization, Rayleigh scattering, photons as waves, every free
   Realistic particles switch, the ultra-realistic mode, the longest reach and the shortest longest step. What each
   was is kept (storage 'realPrev') and put back when it is turned off; like the rest of the tab, off at each start
   (and what it changed among the settings kept from start to start put back then too). Hypothetical particles stay as
   they are (not real physics), and so do the matter depth (×1 is the real one) and the spins (Polarized, the normal one,
   is the more realistic). */
const REAL_MAX = () => Object.assign(Object.fromEntries(SET_ON.map(k => [k, true])), { ultra: true, bo: 2, xq: 5, wave: 1, waveF: W.d3 ? 'eff' : 'full', pi: 32, piRpc: 0, qeq: 1, metal: 1, lps: 1, sigh: 1, pis: 1, pold: 1,
  xlrq: true, xdisp: true, xnucl: true, xspin: 2, xnu: 1, xgrav: 2, xgk: 0, rpCpm: true, inc: true, resBig: true, rpPol: true, rpRay: true, rpPwave: true, rc: 12, dtMax: 0.01 });
function realPrev() { try { const o = JSON.parse(store('realPrev') || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
function realSet(on) {
  on = !!on; if (on === !!SET.real) return;
  if (on) { const t = REAL_MAX(), prev = {}; for (const k in t) if (k in SET_DEF && setOk(k, t[k])) { prev[k] = SET[k]; SET[k] = t[k]; } store('realPrev', JSON.stringify(prev)); }
  else { const prev = realPrev(); if (prev) for (const k in prev) if (k in SET_DEF && setOk(k, prev[k])) SET[k] = prev[k]; store('realPrev', ''); }
  SET.real = on; store('settings', JSON.stringify(SET));
  applySettings(); syncSettings(); buildToolOpts(); syncLab(); updateReadouts();
}
/* Settings → Experimental → Reset to normal: every Experimental setting back to normal at once (the owner, 1.27.1). */
function expResetAll() {
  for (const k of SET_EXP) SET[k] = SET_DEF[k];
  store('realPrev', ''); // (maximum realism off with the rest, 1.39.6)
  store('settings', JSON.stringify(SET));
  applySettings(); syncSettings(); buildToolOpts(); syncLab(); updateReadouts();
}
function expOn() { const o = {}; for (const k of SET_EXP) if (SET[k] !== SET_DEF[k]) o[k] = SET[k]; return o; } // (the Experimental settings not at normal)
/* A Realistic-particles switch that costs nothing (×1 in the flat game and in 3-D) is kept from one start to the next like an
   ordinary setting; the rest of the Experimental tab still starts at normal (the owner, 2026-11-08; 1.30 item 67). */
/* (1.31, item 75, the owner: "add an enable and disable all to the particle section of experimental") All on / All off
   for the Realistic particles' switches shown in this mode (not the ultra-realistic mode, which changes everything):
   each set as a click would set it (its own change handler), and beside the buttons what turning them all on costs. */
function rpAllRows() { return [...document.querySelectorAll('#setModal input[id^="setRp"].sw')].filter(i => { const r = i.closest('label, .srow'); return !(r && r.classList.contains('smode-hide')); }); }
function rpAllSync() {
  const el = $('rpAllCost'); if (!el) return;
  const C = W.d3 ? COSTS3 : COSTS, dear = [];
  for (const i of rpAllRows()) { const f = C[i.id] || COSTS[i.id]; let c = null; try { c = f && f(); } catch (e) {} const t = c && c.on && c.on[0]; if (t && t !== '×1') { const r = i.closest('label'), n = r && r.querySelector('.rpn'); dear.push(`${n ? n.textContent.trim() : i.id} ${t}`); } }
  el.textContent = dear.length ? `All on costs: ${dear.join(', ')}; the rest ×1` : 'All on costs nothing (all ×1)';
}
function rpAllSet(on) { for (const i of rpAllRows()) if (i.checked !== on) { i.checked = on; i.dispatchEvent(new Event('change', { bubbles: true })); } rpAllSync(); }
function expFree(k) {
  if (SET_ON.includes(k)) return true; // (1.39.3)
  if (!/^rp/.test(k)) return false;
  const id = Object.keys(EXP_SET).find(i => EXP_SET[i] === k); if (!id) return false;
  const c = [COSTS[id], COSTS3[id]].filter(Boolean).map(f => { try { return f(); } catch (e) { return null; } });
  return c.length > 0 && c.every(x => x && x.on && x.on[0] === '×1');
}
const setOk = (k, v) => typeof v === typeof SET_DEF[k] && (!SET_OK[k] || SET_OK[k].includes(v));
function settingsLoad() {
  let o = null;
  try { o = JSON.parse(store('settings') || 'null'); } catch (e) { o = null; }
  if (o && typeof o === 'object') {
    for (const k in SET_DEF) if (setOk(k, o[k]) && (!SET_EXP.includes(k) || expFree(k))) SET[k] = o[k]; // (the Experimental tab starts at normal each time: asked for by the owner, 1.23.1)
    if (o.real === true) { const pv = realPrev(); if (pv) for (const k in pv) if (expFree(k) && setOk(k, pv[k])) SET[k] = pv[k]; store('realPrev', ''); store('settings', JSON.stringify(SET)); } // (maximum realism was on: what it changed among the kept settings back as it was, 1.39.6)
    if ('prePerf' in o || 'perf' in o) store('settings', JSON.stringify(SET)); // (Performance mode's memory dropped, 1.23.2; the values it set are kept above)
  }
}
/* The ultra-realistic mode (Settings → Experimental since 1.23.2, so back to normal at each start; General before; 1.03): true nuclear sizes and cross sections (hep.js ultraReach,
   engine.js tryFusion), decays at their real rates with nothing held to be seen, zoom down to nuclear sizes and
   slow motion down to a yoctosecond a second. The setup's own decay speed and "let the shortest-lived show" are put
   aside while it is on (W.preUltra) and come back when it is turned off. */
function ultraHold() { W.preUltra = W.ultra ? { warp: W.warp, minShow: W.minShow } : null; if (W.ultra) { W.warp = 1; W.minShow = 0; } }
function ultraApply() {
  const on = !!SET.ultra; if (on === !!W.ultra) return;
  if (!on && W.preUltra) { W.warp = W.preUltra.warp; W.minShow = W.preUltra.minShow; }
  W.ultra = on; ultraHold();
  if (!on) { R.s = Math.min(R.s, ZOOM_MAX); if (R.cam3 && R.cam3.dist < 0.5) R.cam3.dist = 0.5; } // (back inside the normal zoom; the 3-D camera too, 1.26 sweep)
  if (typeof syncSpeed === 'function' && $('speedVal')) syncSpeed();
  $('ultraBadge').hidden = !on;
}
/* Interface motion (1.10; the styles in shell.html): a pill under the chosen button of each segmented control and tab
   row slides to the new choice, and each slider's track fills to its thumb. Kept in step by watching aria-pressed and
   aria-selected, and every 0.4 s for controls just shown or set from code. */
const MO = { on: false, timer: 0, obs: null, raf: 0 };
function motionSync() {
  MO.raf = 0;
  if (!MO.on) return;
  for (const c of document.querySelectorAll('.seg, .tabs, .stabs')) {
    if (!c.offsetParent) continue;
    let pill = c.querySelector(':scope > .mo-pill');
    if (!pill) { pill = document.createElement('span'); pill.className = 'mo-pill'; c.prepend(pill); }
    const sel = c.querySelector(':scope > [aria-pressed="true"], :scope > [aria-selected="true"]');
    if (!sel || !sel.offsetWidth) { pill.style.opacity = '0'; continue; }
    const first = !pill.dataset.ok; if (first) pill.style.transition = 'none';
    pill.style.left = sel.offsetLeft + 'px'; pill.style.top = sel.offsetTop + 'px'; pill.style.width = sel.offsetWidth + 'px'; pill.style.height = sel.offsetHeight + 'px'; pill.style.opacity = '1';
    if (first) { pill.dataset.ok = '1'; void pill.offsetWidth; pill.style.transition = ''; }
  }
  for (const r of document.querySelectorAll('input[type=range]')) if (r.offsetParent) moFill(r);
}
function moFill(r) { const lo = +r.min || 0, hi = r.max === '' ? 100 : +r.max, v = +r.value; r.style.setProperty('--fill', (hi > lo ? 100 * (v - lo) / (hi - lo) : 0) + '%'); }
function motionQueue() { if (!MO.raf) MO.raf = requestAnimationFrame(motionSync); }
function motionApply() {
  let reduce = false; try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* (no media queries) */ }
  MO.on = !!SET.motion && !reduce;
  document.body.classList.toggle('mo', MO.on); document.body.classList.toggle('nomo', !MO.on);
  if (MO.on && !MO.obs && typeof MutationObserver !== 'undefined') {
    MO.obs = new MutationObserver(motionQueue);
    MO.obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-selected', 'hidden'] });
    document.addEventListener('input', (e) => { if (MO.on && e.target && e.target.type === 'range') moFill(e.target); }, true);
    window.addEventListener('resize', motionQueue);
    MO.timer = setInterval(motionQueue, 400);
  }
  if (MO.on) motionQueue();
  else for (const p of document.querySelectorAll('.mo-pill')) p.remove();
}
function applySettings() {
  setMaxParts(SET.maxParts);
  if (document.body) motionApply();
  DT_MAX = SET.dtMax; RES_BIG = !!SET.resBig; INC_ON = !!SET.inc; // (Experimental: the longest step; resonance in large ring systems)
  ultraApply();
  if (MAX_PARTS < 8000 && OPT.place.count > 20) OPT.place.count = 20; // (100 at a click only with room for them)
  const dm = SET.res === 'sharp' ? 2 : SET.res === 'standard' ? 1 : 0.75;
  if (R.dprMax !== dm) { R.dprMax = dm; if (R.w) rResize(R.w, R.h); }
  R.lite = !SET.effects;
  GL.on = SET.gl !== '2d'; // (the WebGL layer for atoms and bonds; Canvas 2D for everything when off or unavailable)
  UI.budget = SET.budget;
  if (SET.theme === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = SET.theme;
  T_UNIT = SET.tunit;
  if (!SET.tips) $('hint').hidden = true;
  $('fpsBadge').hidden = !SET.fps;
  threadsSet(SET.threads === 'auto' ? threadsDefault() : +SET.threads - 1); // (workers besides the main thread)
  PI.rpc = SET.piRpc !== 0; piSet(SET.pi); // (Experimental: quantum nuclei; contracted bead forces, 1.21)
  boQmMethod(SET.xq); // (Experimental: the quantum bonds' method, 1.26; before boSet, so members join under it)
  boQmPast(SET.real ? 6 : 2); // (Maximum realism: past the exact method's limit g-xTB, not GFN2-xTB, 1.40.1)
  boQmSpin(SET.xqs); // (and their spins, 1.26)
  boSet(SET.bo); // (Experimental: continuous bond orders, 1.13; 2: quantum bonds, 1.22)
  mbSet(SET.metal); // (Experimental: bond orders for metals, 1.25)
  sitesSet('lp', SET.lps); sitesSet('sh', SET.sigh); sitesSet('pi', SET.pis); // (Experimental: directional forces, 1.26)
  waveSet(!!SET.wave && SET.waveF !== 'full'); fwSet(!!SET.wave && SET.waveF === 'full'); // (Experimental: electrons as waves, 1.15; as full waves, the flat game, 1.32 item 76)
  RP.exo = !!SET.rpExo; // (Experimental → Realistic particles: exotic atoms, 1.27)
  RP.ps = !!SET.rpPs; rpMuSet(!!SET.rpMu); // (positronium; muonium as hydrogen, its binding's change booked to the bath, 1.27)
  RP.res = !!SET.rpRes; RP.nuc = !!SET.rpNuc; // (Realistic particles 5 and 6, 1.27)
  RP.cpm = !!SET.rpCpm; // (charged particles in matter, 1.27)
  RP.cpmX = SET.cpmX; // (its rare processes sped up: Matter depth, 1.27 item 26)
  RP.pol = !!SET.rpPol; // (Realistic particles 7, 1.27)
  RP.ray = !!SET.rpRay; // (Rayleigh scattering, 1.27)
  RP.bsm = !!SET.rpBsm; // (hypothetical particles in colliders, 1.39.3 item 112)
  RP.exm = !!SET.rpExm; // (unstable particles meet each other, 1.27)
  RP.pwave = !!SET.rpPwave; // (photons as waves, 1.27)
  RP.aq = !!SET.rpAq; // (hydrated electrons, 1.29)
  xfSet({ grav: +SET.xgrav, gk: +SET.xgk, rad: !!SET.xrad, bi: !!SET.xbi, spin: +SET.xspin > 0, exch: +SET.xspin === 2, nu: +SET.xnu, lrq: !!SET.xlrq, disp: !!SET.xdisp, nucl: !!SET.xnucl }); // (Experimental → More forces, 1.34: xforces.js; a change in what is counted booked, as the long-range switch's)
  QEQ.every = SET.qeq; if (!SET.qeq) qeqClear(); // (Experimental: charges that respond to their surroundings)
  pdOn(SET.qeq && SET.pold ? 1 : 0); // (polarizability by direction: induced dipoles in place of the charge flow, with induced charges on, 1.27)
  setCutoff(SET.rc); // (Experimental: the force reach; after the pool is sized, which it restarts when the reach changes)
  R.as = SET.atomScale; R.lblMode = SET.labels === 'hover' ? 'hover' : 'always'; R.badges = SET.badges; R.noCaps = SET.caps === 'off'; LIGHTFLY.slow = !!SET.lightSlow; R.flashK = SET.flashLow ? 0.3 : 1;
  if (R.cvd !== SET.cvd) { R.cvd = SET.cvd; elColorsReset(); }
  const rs = document.documentElement.style; rs.setProperty('--ui', String(SET.ui)); rs.setProperty('--pw', clamp(Math.round(SET.pw) || 356, 280, 760) + 'px');
  document.body.classList.toggle('panel-left', SET.side === 'left');
  E_UNIT = SET.eunit; L_UNIT = SET.lunit; M_UNIT = SET.munit;
  Object.assign(V3, { fov: SET.fov3, ortho: SET.proj3 === 'ortho', fog: FOG3[SET.fog3], box: SET.box3, axes: !!SET.axes3, lbl: SET.lbl3 }); // (Settings → 3-D: view3d.js)
}
/* What the threads row says: whether this page can use workers at all, and how many are in use. */
function threadsNote() {
  const nwk = TH.wasmOn.filter(Boolean).length, workers = TH.n ? ` (${nwk === TH.n ? 'all' : nwk + ' of ' + TH.n} workers too)` : '';
  const kernel = (WK.ready ? (WK.use ? ` Force kernel: WebAssembly${workers}.` : ' Force kernel: JavaScript (WebAssembly off).') : WK.on ? ` Force kernel: JavaScript (WebAssembly ${WK.note}).` : ' Force kernel: JavaScript.') + ` Drawing: ${GL.ok && GL.on ? 'WebGL 2 for the atoms and bonds' : GL.note || 'Canvas 2D'}.`;
  if (!threadsAvailable()) return 'One thread: this page is not cross-origin isolated, so the browser allows no shared memory. The desktop app runs the pair forces on all your processor\u2019s threads.' + kernel;
  const c = navigator.hardwareConcurrency || '?';
  if (!TH.n) return `One thread (this computer has ${c}).` + kernel;
  const more = typeof SET !== 'undefined' && SET.threads === 'auto' && c > 16 ? ' Auto stops at 16, one a core; 32 adds each core\u2019s second thread, and on a 16-core Ryzen it was 1.8 times slower (20,000 waters: 1.16 ms a step against 0.65), the threads waiting on each other.' : '';
  return `${TH.n + 1} threads of ${c}${TH.state === 'starting' ? ', starting up' : TH.used ? ', in use: the forces, the heat bath, the integration and the neighbour list' : ' (used once a world is big enough: the small ones run on one thread)'}.` + more + kernel;
}
/* The benchmark: seven reference worlds (four to 1.39.0; a crowd of collision products and free electrons, flat and in
   3-D, and water in 3-D since 1.39.1; three of them end with the zoom check, benchZoom), each built and stepped here under the settings as they are (the water worlds
   hold as many atoms as Settings → Max particles allows, the drawing runs at the set resolution and effects, the physics
   on the set budget and threads), with the time of a step and where it goes, then a second of real frames (the adaptive
   budget, the drawing) and what that allows. Replaces the current setup (it is reloaded afterwards). */
const BENCH = { busy: false, rows: [], own: false, want: '', paused: false, resume: null, t0: 0, held: 0, heldAt: 0, tick: 0, text: '', stopped: false };
function benchStart() {
  if (BENCH.busy) return;
  BENCH.busy = true; BENCH.rows = [];
  const out = $('setBenchOut'), wasRunning = UI.running, preset = UI.preset;
  setRunning(false);
  benchMode(true); // (1.39.1: the chamber alone, with the benchmark's own bar)
  const NW = Math.min(MAX_PARTS, 20000), asp = 560 / 360, bw = Math.round(Math.sqrt(16.8 * NW * asp)), bh = Math.round(bw / asp); // (the 12,000-atom world's density, 560 × 360 Å)
  const nk = (n) => n.toLocaleString('en-US');
  const nLep = Math.max(200, Math.min(3000, MAX_PARTS - 1500)), n3 = Math.max(4, Math.min(12, Math.floor(Math.cbrt(MAX_PARTS / 3)))), L3 = n3 * 22 / 7; // (the 3-D water at the Liquid water setup's density, 5,184 atoms when the limit allows)
  const seeded = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const scen = [
    [`${nk(NW)} atoms of water, ${bw} × ${bh} Å`, () => { baseWorld(bw, bh, 300, 0.05); const nx = Math.round(Math.sqrt(NW / 3 * asp)), ny = Math.ceil(NW / 3 / nx), dx = bw / nx, dy = bh / ny;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { if (W.parts.length + 3 > NW) break; addMolecule('H2O', -bw / 2 + (i + 0.5) * dx + (Math.random() - 0.5) * 0.4, -bh / 2 + (j + 0.5) * dy + (Math.random() - 0.5) * 0.4, Math.random() * 6, 300); } settleOverlaps(); }],
    [`${nk(NW)} atoms of water put down with the Place tool, ${bw} × ${bh} Å`, () => { // (100 molecules a click at random places, as the tool does it)
      baseWorld(bw, bh, 300, 0.05);
      const spec = { kind: 'mol', mol: 'H2O' };
      for (let k = 0; k < 600 && W.parts.length + 3 <= NW; k++) { placeSpec(spec, (Math.random() - 0.5) * (bw - 20), (Math.random() - 0.5) * (bh - 20), 100); if (k % 20 === 19) { W.dt = chooseDt(); step(W.dt); } } }],
    ['Liquid water, 40 molecules ionized', () => { PRESETS.water.build(); settleOverlaps(); const Os = W.parts.filter(p => p.Z === 8); for (let i = 0; i < 40; i++) userIonize(Os[i]); }],
    ['Flash memory: one byte', () => { PRESETS.flashbyte.build(); settleOverlaps(); }],
    // 1.39.1: worlds the Rust kernels hardly touch. A crowd of collision products and free electrons, flat and in 3-D
    // (what a collider's debris or a heavily ionized gas leaves: nearly all of its step is the free leptons' inner steps,
    // their pair forces and the unstable particles' flight, on one thread), and matter in 3-D (the 3-D kernel).
    [`Collision products and free electrons, flat: ${nk(1620)} pions, kaons and muons, ${nk(nLep)} e⁻ and e⁺, 481 atoms with 250 ionized, 700 × 450 Å`, () => benchDebris(false, nLep), { settle: 20, n: 15, zoom: true }],
    [`Collision products and free electrons in 3-D: the same in a 360 × 240 × 240 Å box`, () => benchDebris(true, nLep), { settle: 20, n: 15, zoom: true }],
    [`${nk(3 * n3 ** 3)} atoms of water in 3-D, a ${L3.toFixed(1)} Å cube`, () => { baseWorld(L3, L3, 300, 0.05); world3d(L3); W.wall = 'wrap'; W.simPerFrame = 0.25; lattice3(L3, n3, (x, y, z) => addMolecule('H2O', x, y, rnd() * 6, 300, z)); }, { settle: 80, n: 20, calm: true }],
  ];
  scen[0][2] = { zoom: true };
  const realRandom = Math.random; let realRnd = null;
  const short = ['Water', 'Placed water', 'Ionized water', 'Flash memory', 'Crowd, flat', 'Crowd in 3-D', 'Water in 3-D'];
  const show = (busy) => { benchSay(busy, k, scen.length, short[k - 1]); out.textContent = `Settings: up to ${nk(MAX_PARTS)} particles, ${SET.res} drawing${SET.effects ? ' with effects' : ''}, ${SET.budget} ms of physics a frame, priority ${PRIO_FPS[prioNow()]} fps${SET.prioAuto ? ' (auto)' : ''}, ${GL.ok && GL.on ? 'WebGL' : 'Canvas 2D'}, threads ${SET.threads}${WK.ready && WK.use ? ', WebAssembly kernel' : ''}. ${expSummary()}. ` + BENCH.rows.join(' · ') + (busy ? (BENCH.rows.length ? ' · ' : '') + busy : ''); };
  let k = 0;
  // the end, or Stop: the lab back as it was (once the layout has its panels again, so the setup is fitted to the
  // chamber's real size), the result under the button in Settings and in a window of its own with a Copy button
  const finish = (stopped) => {
    Math.random = realRandom; if (realRnd) rndUse(realRnd);
    BENCH.stopped = stopped; show(stopped ? `stopped after ${k} of ${scen.length} worlds` : ''); BENCH.text = out.textContent;
    benchMode(false);
    setTimeout(() => {
      loadPreset(preset); setRunning(wasRunning); BENCH.busy = false;
      $('setThreads').textContent = threadsNote();
      benchResults();
    }, 80);
  };
  const next = () => {
    if (k >= scen.length) { finish(false); return; }
    const [name, build, opt = {}] = scen[k++];
    show(`building ${name}…`);
    setTimeout(() => {
      Math.random = seeded(12); { const was = rndUse(Math.random); if (!realRnd) realRnd = was; } // (the engine's random numbers too: the same world in every run, 1.39.1)
      R.sel = null; R.hover = null; W.grab = null; R.msel.clear();
      benchIds(); build(); W.decayOn = false; fitView();
      // the same world in every run (1.39.1): the bath's seed (clearWorld moves it on with every world made since the page
      // loaded), the step size and its maxima left by the world before, the clock's carry; and the threads bound to the
      // new world's arrays before the first step, so no early pass runs on one thread (its sums round differently)
      W.bathSeed = 0x5eed1234; W.dt = 0; W.vmax = 0; W.amax = 0; W.tc = 0;
      if (typeof TH !== 'undefined' && TH.n) { forcesNoEvents(); W.fSpawn = W.spawned; const tb = performance.now(); while (!threadsReady() && performance.now() - tb < 1500) { /* (the workers acknowledge on shared memory) */ } }
      const steps = (n) => { let adv = 0; for (let i = 0; i < n; i++) { if (W.fSpawn !== W.spawned) { forcesNoEvents(); W.fSpawn = W.spawned; } const tc = performance.now(); W.dt = chooseDt(); if (PROF.on) PROF.dt += performance.now() - tc; adv += step(W.dt); } return adv; };
      const g0 = W.gamma; if (opt.calm) W.gamma = 1; // (a lattice just laid out: a strong bath while it settles, as the 3-D setups' own calm does, or it is at 600 K when the timing starts)
      steps(opt.settle || (k <= 2 ? 200 : 40)); // (the water worlds settle first: freshly laid out, their atoms move fast and the lists are rebuilt every other step, 0.90)
      W.gamma = g0;
      let best = Infinity, adv = 0; const N = opt.n || 60; // (the heavy worlds: fewer steps, 1.39.1)
      PROF.on = true; profReset(); VL.builds = 0;
      const flB0 = FL.builds;
      for (let r = 0; r < 3; r++) { const t0 = performance.now(); adv += steps(N); best = Math.min(best, (performance.now() - t0) / N); }
      PROF.on = false; const flB = FL.builds - flB0, builds = VL.builds; // (the timed steps' rebuilds: the second of real frames below adds its own)
      const dt = adv / (3 * N), spf = 10 / best, speed = Math.min(100, 100 * spf * dt / W.simPerFrame), ns = PROF.steps || 1;
      const f = (v) => (v / ns).toFixed(2);
      let fast = 0, alive = 0; for (const p of W.parts) if (!p.dead) { alive++; if (p.fast) fast++; }
      const m = measure();
      // real frames: the adaptive budget, the step and the drawing as the page does them, for about a second
      const FP = UI.fp || (UI.fp = {}); FP.drawAvg = 0; FP.uiAvg = 0; FP.stepAvg = best;
      let frames = 0, simMs = 0, drawMs = 0, stepsRun = 0, budgetSum = 0; const tStart = performance.now();
      while (performance.now() - tStart < 1200) {
        const room = frameAim() - FP.drawAvg - FP.stepAvg, budget = Math.max(3, Math.min(frameCap(room), room));
        const a = performance.now(); const r = simFrame(1 / 60, budget); const b = performance.now(); render(W.rt); const c = performance.now();
        simMs += b - a; drawMs += c - b; frames++; stepsRun += r.steps; budgetSum += budget;
        if (r.steps > 0) FP.stepAvg = 0.8 * FP.stepAvg + 0.2 * (b - a) / r.steps;
        FP.drawAvg = 0.9 * (FP.drawAvg || (c - b)) + 0.1 * (c - b);
      }
      const fSim = simMs / frames, fDraw = drawMs / frames, fAll = fSim + fDraw, fpsAllow = 1000 / Math.max(fAll, 1e-3);
      const rowAt = BENCH.rows.length;
      BENCH.rows.push(`${name}: ${best.toFixed(2)} ms a step on ${TH.used || 1} thread${(TH.used || 1) > 1 ? 's' : ''}, ${speed.toFixed(0)}% of full speed within 10 ms` +
        ` [forces ${f(PROF.forces)} of which kernels ${f(PROF.kernels)}${TH.used > 1 ? ', waiting for threads ' + f(PROF.wait) : ''}, bookkeeping ${f(PROF.cls)}, grid ${f(PROF.grid)}, lists ${f(PROF.lists)} (checks ${f(PROF.valid)}), after ${f(PROF.after)}; bath ${f(PROF.bath)}; integration ${f(PROF.integ)}; timestep ${f(PROF.dt)}; rest ${f(PROF.total - PROF.forces - PROF.bath - PROF.integ)} (${RP_NAMES.map((nm, i) => [nm, PROF.rp[i]]).filter(([, v]) => v / ns >= 0.005).sort((a, b) => b[1] - a[1]).map(([nm, v]) => nm + ' ' + f(v)).join(', ')}); ${PROF.exo / ns >= 0.005 ? `of 'walls', the unstable particles' flight ${f(PROF.exo)}; ` : ''}${(PROF.passes / ns).toFixed(2)} force passes and ${(builds / (3 * N)).toFixed(2)} list rebuilds a step${flB ? `, ${(flB / (3 * N)).toFixed(2)} rebuilds of the free electrons' pair list` : ''}; ${alive.toLocaleString('en-US')} particles, ${fast} fast, ${m.T.toFixed(0)} K${TH.used > 1 ? '; threaded phases (main share / wait) ' + Object.entries(TH_PH).filter(([, a]) => a[2]).map(([k, a]) => `${k} ${f(a[0])}/${f(a[1])}`).join(', ') + '; per thread, µs a call (own: the main thread\'s share; work and start after the order: fastest/middle/slowest thread; then each worker\'s work and each worker\'s start) ' + thPerThread() : ''}]` +
        ` frames: sim ${fSim.toFixed(1)} + draw ${fDraw.toFixed(1)} = ${fAll.toFixed(1)} ms (${(stepsRun / frames).toFixed(1)} steps a frame on a ${(budgetSum / frames).toFixed(0)} ms budget), room for ${fpsAllow.toFixed(0)} fps${GL.ok && GL.on ? '' : ' (Canvas 2D)'}`);
      if (k === 1) { // the goal (0.68): 20,000 atoms at room temperature at 1× speed, 45 frames a second or more
        const per = W.simPerFrame / Math.max(1e-9, dt), ms1 = per * best + fDraw, fps1 = 1000 / ms1;
        BENCH.rows.push(NW < 20000 ? `The 20,000-atom goal: set Particle limit to 20,000 and run this again to test it (this ran ${nk(NW)}).`
          : `The 20,000-atom goal (room temperature, 1× speed, 45 fps or more): ${fps1 >= 45 ? 'met' : 'not yet'} — at 1× a frame takes ${per.toFixed(1)} steps × ${best.toFixed(2)} ms + ${fDraw.toFixed(1)} ms drawing = ${ms1.toFixed(1)} ms, ${fps1.toFixed(0)} fps.`);
      }
      const on = () => benchGate(next, () => finish(true), 30);
      if (opt.zoom) benchGate(() => { show(`${name}: real frames at the full view and zoomed in…`); benchZoom((txt) => { BENCH.rows[rowAt] += txt; show(''); on(); }); }, () => finish(true), 0);
      else { show(''); on(); }
    }, 30);
  };
  show('starting…');
  benchGate(next, () => finish(true), 150); // (the chamber has its new size by then)
}
/* The benchmark's own mode (1.39.1; the owner: "make the benchmark take you into a special mode so the settings menu and
   lab panels aren't there and there's a bit of ui with a timer and a stop and pause button also make the results have
   a copy button"). While it runs: Settings closed, the toolbar and panels away as in chamber only (body.bench), a bar
   over the chamber with which world it is on, a clock, Pause and Stop, and a veil over the chamber so that nothing
   else gets the mouse; keys do nothing but Esc (Stop) and the bar's own buttons. The measured chunks run in one go,
   so Pause and Stop take hold at the next break: after a world's steps, before and after its zoom check, between
   worlds (a few seconds at most). The clock counts the time not paused. At the end the lab comes back and the result
   opens in a window with Copy; it is also under the button in Settings, with a Copy of its own. */
function benchMode(on) {
  document.body.classList.toggle('bench', on);
  $('benchBar').hidden = !on; $('benchVeil').hidden = !on;
  clearInterval(BENCH.tick);
  if (on) {
    if (!$('setModal').hidden) hideModal('setModal');
    closeQuickMenu();
    BENCH.want = ''; BENCH.paused = false; BENCH.resume = null; BENCH.stopped = false; BENCH.t0 = performance.now(); BENCH.held = 0;
    BENCH.tick = setInterval(benchClock, 250); benchClock(); benchBtns();
    $('benchPause').focus();
  }
}
function benchTime() { return ((BENCH.paused ? BENCH.heldAt : performance.now()) - BENCH.t0 - BENCH.held) / 1000; }
function benchClock() { const t = Math.max(0, Math.floor(benchTime())); $('benchClock').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
function benchSay(busy, k, n, label) {
  $('benchStep').textContent = k ? `${Math.min(k, n)} of ${n}` : '';
  const phase = !busy ? '' : /^building/.test(busy) ? 'measuring' : /real frames/.test(busy) ? 'zoom check' : busy.replace(/…$/, '');
  $('benchWhat').textContent = BENCH.paused ? 'paused' : label && k ? label + (phase ? ': ' + phase : '') : phase || 'starting';
  $('benchWhat').title = busy || '';
}
function benchBtns() {
  $('benchPause').textContent = BENCH.paused ? 'Resume' : BENCH.want === 'pause' ? 'Pausing…' : 'Pause';
  $('benchPause').disabled = BENCH.want === 'stop';
  $('benchStop').textContent = BENCH.want === 'stop' ? 'Stopping…' : 'Stop'; $('benchStop').disabled = BENCH.want === 'stop';
}
/* A break in the benchmark: go on (after ms), or hold here if Pause was pressed, or end if Stop was. */
function benchGate(go, stop, ms) {
  setTimeout(() => {
    if (BENCH.want === 'stop') { stop(); return; }
    if (BENCH.want === 'pause') { BENCH.paused = true; BENCH.heldAt = performance.now(); BENCH.resume = () => benchGate(go, stop, 0); $('benchWhat').textContent = 'paused'; benchClock(); benchBtns(); return; }
    go();
  }, ms);
}
function benchAsk(what) {
  if (!BENCH.busy || BENCH.want === 'stop') return;
  if (what === 'stop') { BENCH.want = 'stop'; }
  else if (BENCH.paused) { BENCH.want = ''; } // Resume
  else BENCH.want = BENCH.want === 'pause' ? '' : 'pause'; // (pressed again before it took hold: not after all)
  if (BENCH.paused && BENCH.resume) { const f = BENCH.resume; BENCH.resume = null; BENCH.paused = false; BENCH.held += performance.now() - BENCH.heldAt; f(); }
  benchBtns();
}
/* While the benchmark runs nothing but its bar takes input; Esc stops it. */
function benchGuard(e) {
  if (!BENCH.busy || document.body.classList.contains('bench') === false) return;
  if (e.target && e.target.closest && e.target.closest('#benchBar')) return;
  if (e.type === 'keydown' && e.key === 'Escape') benchAsk('stop');
  e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
}
function benchResults() {
  const t = Math.round(benchTime()), took = `${Math.floor(t / 60)} min ${t % 60} s`;
  $('benchTitle').textContent = BENCH.stopped ? 'Benchmark stopped' : 'Benchmark results';
  $('benchTook').textContent = BENCH.stopped ? `stopped after ${took}` : `took ${took}`;
  $('benchText').value = benchLines(); $('benchNote').textContent = '';
  $('setBenchCopy').hidden = !BENCH.rows.length; $('setBenchNote').textContent = '';
  showModal('benchModal'); $('benchCopy').focus();
}
/* The result as it is copied: the settings line, then a world to a paragraph. */
function benchLines() { const k = BENCH.text.indexOf('. ' + (BENCH.rows[0] || '\u0000')); return BENCH.rows.length && k > 0 ? BENCH.text.slice(0, k + 1) + '\n\n' + BENCH.rows.join('\n\n') + (BENCH.stopped ? '\n\n(' + BENCH.text.slice(BENCH.text.lastIndexOf(' · ') + 3) + ')' : '') : BENCH.text; }
function benchCopy(note) {
  const text = benchLines(), ta = $('benchText'), done = () => { $(note).textContent = 'Copied.'; }, byHand = () => { if (!$('benchModal').hidden) { ta.focus(); ta.select(); } $(note).textContent = !$('benchModal').hidden ? 'Could not copy: the text is selected, press Ctrl+C.' : 'Could not copy from here.'; };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { try { ta.value = text; ta.focus(); ta.select(); if (document.execCommand('copy')) done(); else byHand(); } catch (e) { byHand(); } });
  else { try { ta.value = text; ta.focus(); ta.select(); if (document.execCommand('copy')) done(); else byHand(); } catch (e) { byHand(); } }
}
/* The same ids in every run of a benchmark world (1.39.1). Ids are never given twice, so a world's ids start where the
   page's count stands, and the engine reads an id's number in two places: a pair is looked at for a proton transfer
   on the steps where (step + id + id) % 8 is 0 (% 3 for the other kind), and, with electrons as waves, a packet's
   left-over energy leaves along id % 360 and its spin is id & 1. So the same world built after another setup went
   differently wherever charges are about: the flat crowd took 35 ms a step after one setup and 42 after another
   (the count at 1, 361 or 1,001 gives one world; at 2, 3 or 100 three others). The count moves up to the next 360
   and one: every id is still new, and every one of those remainders is as it would be on a fresh page. */
function benchIds() { W.nextId = Math.ceil(W.nextId / 360) * 360 + 1; }
/* The benchmark's crowd of collision products and free electrons (1.39.1): 1,500 pions, kaons and muons of 50–2,050 eV
   through the box and 120 more in a crowd at the middle, 481 atoms (81 of them in that crowd, 2.5 Å apart) of which the
   250 nearest the middle are ionized, and free electrons and positrons (one in eleven), a third of them in the middle 24 Å.
   Flat, or in 3-D. The benchmark has seeded rnd() and turns decays off, so it is the same world in every run. */
function benchDebris(d3, nLep) {
  if (d3) { baseWorld(360, 240, 300, 0.05); world3d(240); } else baseWorld(700, 450, 300, 0.05);
  const bw = W.box.w, bh = W.box.h, bd = d3 ? W.box.d : 0, sps = ['pi+', 'pi-', 'K+', 'K-', 'mu+', 'mu-', 'pi+', 'pi-'], syms = ['O', 'N', 'Ar', 'C'];
  const exo = (i, span, zs, ke) => { const th = rnd() * 6.283, x = (rnd() - 0.5) * (span || bw * 0.8), y = (rnd() - 0.5) * (span || bh * 0.8), KE = 50 + rnd() * ke;
    if (d3) addExo(sps[i % 8], x, y, KE, Math.cos(th), Math.sin(th), undefined, (rnd() - 0.5) * zs, rnd() - 0.5); else addExo(sps[i % 8], x, y, KE, Math.cos(th), Math.sin(th)); };
  for (let i = 0; i < 1500; i++) exo(i, 0, bd * 0.8, 2000);
  for (let i = 0; i < 400; i++) { const o = { T: 300 }; if (d3) o.z = (rnd() - 0.5) * bd * 0.7; addAtom(syms[i % 4], (rnd() - 0.5) * bw * 0.7, (rnd() - 0.5) * bh * 0.7, o); }
  for (let i = 0; i < 81; i++) { const o = { T: 300 }; if (d3) o.z = ((i * 7) % 9 - 4) * 2.5; addAtom(syms[i % 4], ((i % 9) - 4) * 2.5, (((i / 9) | 0) - 4) * 2.5, o); }
  for (let i = 0; i < 120; i++) exo(i, 20, 20, 500);
  const nuc = W.parts.filter((p) => p.k === NUC).sort((p, q) => Math.hypot(p.x, p.y, p.z || 0) - Math.hypot(q.x, q.y, q.z || 0));
  for (let i = 0; i < 250 && i < nuc.length; i++) userIonize(nuc[i]);
  for (let i = 0; i < nLep; i++) { const mid = i % 3 === 0, x = (rnd() - 0.5) * (mid ? 24 : bw * 0.8), y = (rnd() - 0.5) * (mid ? 24 : bh * 0.8), th = rnd() * 6.283, v = 0.5 + rnd();
    if (d3) addLepton(i % 11 ? ELEC : POS, x, y, v * Math.cos(th), v * Math.sin(th), (rnd() - 0.5) * (mid ? 24 : bd * 0.8), 0); else addLepton(i % 11 ? ELEC : POS, x, y, v * Math.cos(th), v * Math.sin(th)); }
}
/* The benchmark's zoom check (1.39.1): the world as it stands, not stepping, drawn in real frames at the full view and
   zoomed in on its middle (flat: 60 px/Å; 3-D: the camera at 6% of its distance). The step benchmark's frames are run in
   one go, so they never see the graphics card's work or the browser's; here each frame waits for the next one the screen
   gives. Per view: the time between frames (never under the screen's own interval), the drawing script, and the wait for
   the graphics card to finish the WebGL layer's commands (a one-pixel read-back, which cannot return before they are
   done; the 2-D canvas layers' share is only in the time between frames). The page's own frame loop does not draw meanwhile. */
function benchZoom(done) {
  const d3 = W.d3, s0 = R.s, cx0 = R.cx, cy0 = R.cy, dist0 = d3 && R.cam3 ? R.cam3.dist : 0, gl = GL.ok && GL.on && GL.gl ? GL.gl : null, px = new Uint8Array(4);
  const views = [['full view', () => { fitView(); }], [d3 ? 'zoomed in (camera at 6% of its distance)' : 'zoomed in (60 px/Å)', () => { if (d3) { if (R.cam3) { R.cam3.dist = dist0 * 0.06; if (typeof cam3Update === 'function') cam3Update(); } } else { R.s = 60; R.cx = 0; R.cy = 0; } }]];
  const parts = []; let v = 0, n = 0, last = 0, gap = [], js = 0, gpu = 0, over = false;
  const WARM = 4, N = 24;
  const finish = (note) => { if (over) return; over = true; clearTimeout(guard); BENCH.own = false; if (d3) { if (R.cam3) R.cam3.dist = dist0; } else { R.s = s0; R.cx = cx0; R.cy = cy0; } fitView(); done(note); };
  let guard = 0; const watch = () => { clearTimeout(guard); guard = setTimeout(() => finish(' view: no frame came for 4 s (the page is hidden?)'), 4000); }; // (a hidden page gets no frames: the benchmark goes on without them)
  watch(); BENCH.own = true;
  const fr = (now) => {
    if (over) return;
    watch();
    if (n === 0) views[v][1]();
    const t0 = performance.now(); render(W.rt || 0); const t1 = performance.now();
    if (gl) { gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    const t2 = performance.now();
    if (n >= WARM) { gap.push(now - last); js += t1 - t0; gpu += t2 - t1; }
    last = now; n++;
    if (n === WARM + N + 1) {
      gap.sort((a, b) => a - b); const m = gap.length; // (the first counted gap spans a warm-up frame's end: N + 1 frames, N whole gaps after it)
      parts.push(`${views[v][0]} ${gap[m >> 1].toFixed(1)} ms between frames (slowest ${gap[m - 1].toFixed(0)}), drawing script ${(js / m).toFixed(1)}${gl ? ', graphics card ' + (gpu / m).toFixed(1) : ''}`);
      v++; n = 0; gap = []; js = 0; gpu = 0;
      if (v === views.length) { finish(` view, drawing only: ${parts.join('; ')}`); return; }
    }
    requestAnimationFrame(fr);
  };
  requestAnimationFrame(fr);
}
function setSetting(k, v) {
  if (!(k in SET_DEF)) return; // (only real settings: the old 'perf' and the like are gone, 1.23.2)
  SET[k] = v;
  store('settings', JSON.stringify(SET));
  applySettings(); syncSettings();
  buildToolOpts(); syncLab(); updateReadouts();
}
function syncSettings() {
  if ($('setModal').hidden) return;
  setSegValue('segMax', SET.maxParts); setSegValue('segRes', SET.res); setSegValue('segBudget', SET.budget); setSegValue('segThreads', String(SET.threads)); setSegValue('segGl', SET.gl); setSegValue('segTrail', String(SET.trail)); setSegValue('segTrailClock', SET.trailClock);
  syncPrio();
  if (document.activeElement !== $('setApiKey')) $('setApiKey').value = SET.apiKey || ''; if (document.activeElement !== $('setApiModel')) $('setApiModel').value = SET.apiModel || '';
  { const own = typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function'; const n = $('setApiNote');
    n.textContent = (AI.sample && !AI.sample.api ? 'This page has its own Claude access: Ask Claude and Identify molecules use your Claude account directly, and the key below is not needed here. ' : own ? '' : 'This page has no Claude access of its own. ') +
      'Paste an API key from console.anthropic.com to ask Claude from here: it stays in this browser\'s storage, is sent only to api.anthropic.com, and each request is billed to that account (a fraction of a cent). The model can be left blank for the default (' + AI_API.model + ').'; }
  try { $('setThreads').textContent = threadsNote(); } catch (e) { $('setThreads').textContent = 'Threads: ' + e.message; }
  setSegValue('segFpsCap', SET.fpsCap); setSegValue('segAtom', SET.atomScale); setSegValue('segLabels', R.view.labels ? (SET.labels === 'hover' ? 'hover' : 'always') : 'never'); setSegValue('segCaps', SET.caps === 'off' ? 'off' : 'on'); $('setLightSlow').checked = !!SET.lightSlow; setSegValue('segBadges', SET.badges);
  $('setFlash').checked = SET.flashLow; $('setCvd').checked = SET.cvd; setSegValue('segUi', SET.ui); setSegValue('segSide', SET.side); $('setPw').textContent = Math.round(clamp(SET.pw, 280, 760)) + ' px';
  $('setWinNote').hidden = !tauriWin(); setSegValue('segWheel', SET.wheel); setSegValue('segZoomTo', SET.zoomTo); $('setKeepOpt').checked = SET.keepOpt; $('setStartPaused').checked = SET.startPaused; $('setPauseBlur').checked = SET.pauseBlur; $('setWake').checked = SET.wake;
  $('setRew').checked = SET.rewOn; setSegValue('segRewSpan', SET.rewSpan); setSegValue('segRewEvery', SET.rewEvery); setSegValue('segRewMem', SET.rewMem); $('setRewNote').textContent = rewNote();
  setSegValue('segStart', SET.start); $('setAutosave').checked = SET.autosave; setSegValue('segEUnit', SET.eunit); setSegValue('segLUnit', SET.lunit); setSegValue('segMUnit', SET.munit);
  setSegValue('segTheme', SET.theme); setSegValue('segTUnit', SET.tunit); syncWinSeg(); setSegValue('segCursor', SET.cursor); $('setChamber').checked = DM.on;
  $('setFx').checked = SET.effects; $('setMotion').checked = SET.motion; $('setTips').checked = SET.tips; $('setFps').checked = SET.fps; $('setSlow').checked = W.slowmo; $('setUltra').checked = SET.ultra;
  setSegValue('segDtMax', SET.dtMax); setSegValue('segRc', String(SET.rc)); setSegValue('segQeq', String(SET.qeq)); setSegValue('segPi', String(SET.pi)); setSegValue('segPiRpc', String(SET.piRpc)); setSegValue('segBo', String(SET.bo)); $('setWave').checked = !!SET.wave; $('setResBig').checked = SET.resBig; $('setInc').checked = SET.inc; syncCosts(); // (electrons as waves: a switch since 1.27.1)
  setSegValue('segMetal', String(SET.metal)); // (1.25)
  setSegValue('segXq', String(SET.xq)); // (1.26)
  setSegValue('segXqs', String(SET.xqs)); // (1.26)
  setSegValue('segLps', String(SET.lps)); setSegValue('segSigh', String(SET.sigh)); setSegValue('segPis', String(SET.pis)); // (1.26)
  setSegValue('segPold', String(SET.pold)); // (1.27)
  $('setRpExo').checked = SET.rpExo; // (1.27)
  $('setRpPs').checked = SET.rpPs; $('setRpMu').checked = SET.rpMu; $('setRpCpm').checked = SET.rpCpm; setSegValue('segCpmX', String(SET.cpmX)); setSegValue('segWaveF', SET.waveF); // (1.27; Matter depth, item 26)
  $('setRpRes').checked = SET.rpRes; $('setRpNuc').checked = SET.rpNuc; // (1.27)
  $('setRpPol').checked = SET.rpPol; // (1.27)
  $('setRpRay').checked = SET.rpRay; // (1.27)
  $('setRpBsm').checked = SET.rpBsm; // (1.39.3)
  $('setRpExm').checked = SET.rpExm; // (1.27)
  $('setRpPwave').checked = SET.rpPwave; // (1.27)
  $('setRpAq').checked = SET.rpAq; // (1.29)
  setSegValue('segXgrav', String(SET.xgrav)); setSegValue('segXgk', String(SET.xgk)); setSegValue('segXspin', String(SET.xspin)); setSegValue('segXnu', String(SET.xnu)); for (const k of ['xrad', 'xbi', 'xlrq', 'xdisp', 'xnucl']) $('set' + k[0].toUpperCase() + k.slice(1)).checked = !!SET[k]; // (1.34)
  setSegValue('segFov3', SET.fov3); setSegValue('segProj3', SET.proj3); setSegValue('segFog3', SET.fog3); setSegValue('segBox3', SET.box3); $('setAxes3').checked = SET.axes3; $('setDist3').checked = !!SET.dist3; setSegValue('segLbl3', !R.view.labels ? 'off' : SET.labels === 'hover' ? 'hover' : SET.lbl3); setSegValue('segOrbit3', SET.orbit3); $('setOrbitInv').checked = SET.orbitInv; setSegValue('segSpin3', SET.spin3); // (segLbl3: Off and On hover are Graphics → Labels' Never and On hover, 1.25)
  const nm = Object.values(MOLECULES).filter(m => m.mine).length;
  $('setMols').textContent = `Your saved molecules: ${nm} (My molecules and those Claude added to the library)`; $('setIsos').textContent = `Saved isotopes: ${MYISO.length}`;
  $('setDelMols').disabled = !nm; $('setDelIsos').disabled = !MYISO.length;
  settingsStats();
  depSync(); // (sub-options shown only with their option on, 1.27.1)
  $('setReal').checked = !!SET.real; // (1.39.6)
  $('realCost').textContent = W.d3 ? 'Measured in 3-D on one thread (1.39.6): two H\u2082 molecules 0.24 s a step (32 beads, each solved exactly; steps a quarter as long); liquid water, too many atoms for quantum bonds, 4.6 s against 3.9 ms, the same moment ×4800. For a few atoms.' : 'Measured on one thread (1.39.6): two H\u2082 molecules 0.28 s a step, one water 1.4 s (32 beads, each solved exactly; steps a quarter as long); liquid water, too many atoms for quantum bonds, 0.11 s against 0.31 ms, the same moment ×1400. For a few atoms.';
  $('setExpReset').disabled = !Object.keys(expOn()).length; // (Experimental → Reset to normal: nothing to reset when all is normal, 1.27.1)
}
/* Cost tags (1.07; predictive since 1.10): what each choice would cost, before it is chosen. Every setting that changes
   how fast the game runs names what it costs in a grey tag (physics, drawing or memory); each choice of a row of
   buttons carries its own tag, and a checkbox the cost of turning it on. One wording throughout: ×N is the time against
   the usual choice (×1), from the measurements (tools/accbench, PERF-NOTES); "up to" where it depends on how full the
   box is; slight / some / heavy where it was not measured; less (blue) where a choice saves work. Coloured from green
   (little or nothing) to red (a lot). Each entry: { k: what it costs, o: { choice: [amount, explanation] } } for a row
   of buttons, { k, on: [amount, explanation] } for a checkbox. */
const COST_WORD = { less: 'f', slight: 1, some: 2, heavy: 3 };
function costLevel(a) {
  if (a in COST_WORD) return COST_WORD[a];
  const m = String(a).match(/×\s*([0-9.]+)(?:\s*–\s*([0-9.]+))?/); if (!m) return 1;
  const v = +(m[2] || m[1]);
  return v < 0.999 ? 'f' : v <= 1.001 ? (/\+/.test(a) ? 1 : 0) : v <= 1.15 ? 1 : v <= 2 ? 2 : v <= 3.5 ? 3 : 4;
}
const COST_K = { physics: 'Time to work out the physics', drawing: 'Time to draw each frame', memory: 'Memory it takes' };
function costX(v) { return '×' + (v >= 10 ? Math.round(v) : v >= 0.995 ? +v.toFixed(1) : +v.toFixed(2)); }
const FWF_COST = 'Measured (1.32, one core here): nothing while no electron is a wave; a wave in free flight about 4 ms a step (two 128 × 128 FFTs), near an ion up to 35 short steps inside each step (about 60 ms); the primordial soup with full waves ran 13× slower';
const COSTS = {
  segBo: () => ({ k: 'physics', o: { 0: ['×1', 'Stored bonds: the classic chemistry'], 1: ['×6–15', 'Measured on one thread on a quiet machine (after 1.25): liquid water ×7.5–9.2, salt water ×5.9–7.4; 1.20: hydrogen + oxygen ×9, the molecule gallery ×15 (every pair worked out every step, steps 2.6 times shorter)'], 2: ['×1000+', 'Measured on one thread (1.22): a hydronium and five waters (19 atoms) 6.6 ms a step, 40 atoms 50 ms, against 0.006–0.02 with stored bonds, the steps half as long: a small world runs in slow motion, about 1/30 of normal speed at 19 atoms, 1/200 at 40'] } }),
  segMetal: () => ({ k: 'physics', o: { 0: ['×1', 'Metal atoms hold each other by pairs'], 1: ['×1–2', 'Measured on one thread (1.25): nothing without metal atoms; a flat aluminium patch of 769 atoms ×1.9 (its own pass 0.22 ms a step); a flat copper patch ×0.6 and a 3-D copper ball ×0.9 (most of the electron-transfer trials between metal atoms are skipped). The body-centred metals\u2019 angles (1.26): a flat tungsten patch of 967 atoms ×1.1 over 1.25\u2019s many-body (its pass 0.95 → 2.3 ms)'] } }), // (1.25; 1.26)
  segLps: () => ({ k: 'physics', o: { 0: ['×1', 'Charges at the nuclei'], 1: ['×1', 'The 3-D lab only: nothing changes in the flat game'] } }), // (1.26)
  segSigh: () => ({ k: 'physics', o: { 0: ['×1', 'Halogens charged at their nuclei'], 1: ['×1–2', 'Measured on one thread (1.26): nothing without bonded chlorine, bromine or iodine; a flat box of 48 halomethanes and Br₂ (204 atoms) ×1.7–2.0 (a JavaScript pass after the WebAssembly kernel)'] } }), // (1.26)
  segPold: () => ({ k: 'physics', o: { 0: ['×1', 'Induced charges flow along the bonds'], 1: [SET.qeq ? '×1.8–2.9' : '×1', SET.qeq ? 'On top of the induced charges\' own, measured on one thread (1.27): liquid water ×2.9 at every 10th step, ×2.1 at every step; brine ×1.8, ×2.1' : 'Nothing while Induced charges is off'] } }), // (1.27)
  segPis: () => ({ k: 'physics', o: { 0: ['×1', 'Rings charged at their nuclei'], 1: ['×1', 'The 3-D lab only: nothing changes in the flat game'] } }), // (1.26)
  setWave: () => ({ k: 'physics', on: ['×1–7', 'Measured on one thread: nothing without free electrons; liquid water with 40 free electrons ×6.5 (their inner steps 13 times shorter, for the packets\' breathing)'] }),
  segPi: () => SET.piRpc !== 0 ? { k: 'physics', o: { 0: ['×1', 'Every nucleus a point'], 8: ['×1.4', 'Measured on liquid water (1.21): the bonds and bends worked out on 8 beads, everything else once'], 16: ['×3', 'Measured on liquid water: 16 beads, the rest once'], 32: ['×6', 'Measured on liquid water: 32 beads, the rest once'] } }
    : { k: 'physics', o: { 0: ['×1', 'Every nucleus a point'], 8: ['×3.3', 'Measured on liquid water (1.21): the force field worked out 8 times a step'], 16: ['×7', 'Measured on liquid water: 16 times a step'], 32: ['×16', 'Measured on liquid water: 32 times a step'] } },
  segPiRpc: () => ({ k: 'physics', o: { 1: ['×1', 'Bonds and bends on every bead (where the spread matters), the pairs between atoms at the rings\u2019 centres: ring-polymer contraction'], 0: ['×2.3–2.7', 'The whole force field on every bead: exact, 2.3 times the work at 8 beads, 2.7 at 32'] } }),
  segQeq: () => ({ k: 'physics', o: { 0: ['×1', 'Each molecule keeps its bonds\' own charges'], 10: ['×1.4–1.8', 'Measured: water 4,000 ×1.4, brine ×1.6, liquid water ×1.8'], 1: ['×2.7–4.6', 'Measured: brine ×2.7, liquid water ×2.8, 4,000 waters ×4.6'] } }),
  segRc: () => ({ k: 'physics', o: { 6: ['×1', 'The usual reach, on the WebAssembly kernel'], 9: ['×1–1.3', 'Measured (1.28, on the WebAssembly kernel, as 6 Å): liquid water ×1.3, salt water about ×1 (its time goes to the ions’ events)'], 12: ['×1–1.7', 'Measured (1.28, on the WebAssembly kernel): liquid water ×1.7, salt water about ×1'] } }),
  segDtMax: () => ({ k: 'physics', o: { 0.04: ['×1', 'The usual longest step'], 0.02: ['×1.7', 'Measured ×1.6–1.8 where steps are at their longest; nothing where they are already short'], 0.01: ['×2.8', 'Measured ×2.6–2.9 where steps are at their longest; nothing where they are already short'] } }),
  setResBig: () => ({ k: 'physics', on: ['×1 + pauses', 'Nothing while bonds stay put; a pause of 12 ms (200 ring atoms) to 0.2 s (1,000) when a large ring system reacts'] }),
  setInc: () => ({ k: 'physics', on: ['×1–1.05', 'About 3 ms a nuclear hit instead of 1: a few percent in the nuclear setups, nothing elsewhere'] }),
  setUltra: () => ({ k: 'physics', on: ['×1', 'True sizes and rates cost nothing'] }),
  setRpPs: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): nothing where there is no positronium; each one about 10 µs a step (it flies as an unstable particle and looks round itself for electrons and O\u2082 once an ångström): 20 in liquid water (240 atoms) 0.35 → 0.58 ms a step'] }),
  setRpMu: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): a muon\u2019s spin turned each step costs nothing measurable (20 muons in liquid water, 0.66 against 0.67 ms a step); muonium costs what a hydrogen atom does'] }),
  segWaveF: () => !SET.wave ? { k: 'physics', o: { eff: ['×1', 'Only with Electrons as waves on'], full: ['×1', 'Only with Electrons as waves on'] } } : { k: 'physics', o: { eff: ['×1–7', 'The packets (eFF), as above'], full: ['×1–15', FWF_COST] } }, // (1.32 item 76)
  segCpmX: () => !SET.rpCpm ? { k: 'physics', o: { 1: ['×1', 'Only with Charged particles in matter on'], 1000: ['×1', 'Only with Charged particles in matter on'], 1000000: ['×1', 'Only with Charged particles in matter on'] } } : { k: 'physics', o: { 1: ['×1', 'Nature\u2019s rates'], 1000: ['×1–1.1', CPMX_COST], 1000000: ['×1–1.2', CPMX_COST] } }, // (1.27 item 26)
  setRpCpm: () => ({ k: 'physics', on: ['×1–1.3', 'Measured on one thread (1.27): nothing where no fast charged particle crosses matter and no γ ray meets an atom; a fast particle\u2019s pass through liquid water costs ×0.8–1.4 (a 5 MeV α 50 → 69 µs an ångström, its δ-rays set free), the radiation setups ×1.0–1.3 a step (pion beam 7.2 → 8.7 ms, linac 0.40 → 0.51, photonuclear 7.3 → 8.4)'] }),
  setRpExo: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): nothing where no slow μ⁻, π⁻, K⁻ or antiproton stops (a pion beam into carbon ×1.0); a capture is one event of 1.2–2.3 ms (its cascade\u2019s electrons and X-rays), and a muonic atom costs what an atom does. Where slow ones stop, the last keV each spends ionizing the matter it slows in makes a small plasma to follow: muon-catalysed fusion ×3, the hypernucleus factory ×4 while it lasts'] }),
  setRpRes: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): nothing a step. A resonance\u2019s mass is one draw, and a charm or bottom pair a few more particles in the collisions that make one (the pion beam 9.4 against 10.0 ms a step, the RHIC collider 2.1 against 2.0: the noise of a shared machine)'] }),
  setRpNuc: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): nothing a step (the chain reaction 0.70 against 0.68 ms a step). A decay or capture with measured lines sends a few photons instead of one; after an NMR pulse the spins turn each step, 0.04 ms for liquid water\u2019s 160 protons (×1.1 at most)'] }),
  setRpPol: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): nothing a step. A Compton event takes 0.2–0.3 ms either way (its Klein–Nishina angles about 1 µs of it), a photon through a prism 15–45 µs either way. Where γ rays scatter in matter their electrons come out slower, as in nature, and ionize a little more: liquid water with five γ rays a step 42–49 against 44–52 ms a step (the noise of a shared machine)'] }),
  setRpBsm: () => ({ k: 'physics', on: ['×1', 'Nothing a step (1.39.3): one more number drawn in a TeV proton collision, or two more channels in an e⁺e⁻ one'] }),
  setRpRay: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): nothing a step. A visible photon crossing liquid water takes 31–36 µs against 15–24 (each molecule it passes asked once)'] }),
  setRpExm: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): nothing without unstable particles in flight; their paths checked in pairs each step (500 pions from a lead–lead collision: see the notes)'] }),
  setRpPwave: () => ({ k: 'physics', on: ['×1', 'Measured on one thread (1.27): nothing a step. A photon through slits takes about 0.1 ms more; an X-ray that tries to scatter in a crystal 2–5 ms (the structure factor over 1,024 directions)'] }),
  setRpAq: () => ({ k: 'physics', on: ['×1', 'Nothing where there are no slow free electrons in water; each e⁻(aq) a look round itself a step (about 20 µs among 1,000 atoms)'] }),
  segXgrav: () => ({ k: 'physics', o: { 0: ['×1', 'No gravity'], 1: ['×1.5–3.5', 'Every pair of atoms, in the WebAssembly module and split over the worker threads (1.34.3): measured on one thread, flat liquid water (240 atoms) ×1.7, 3-D liquid water (1,029 atoms) ×3.5 (in JavaScript, 1.34.0: ×2.9 and ×7); it grows as the square of the number of atoms, and shrinks with more threads'], 2: ['×1.5–3.5', 'As Between masses; the Earth\u2019s pull itself costs nothing'] } }),
  segXgk: () => ({ k: 'physics', o: { 0: ['×1', 'Real G'], 33: ['×1', 'Boosted: costs nothing more'], 24: ['×1', 'Boosted: costs nothing more'], 30: ['×1', 'Boosted: costs nothing more'], 36: ['×1', 'Boosted: costs nothing more'] } }),
  setXrad: () => ({ k: 'physics', on: ['×1', 'A look at each charged particle a step: nothing measurable (1.34, liquid water)'] }),
  setXbi: () => ({ k: 'physics', on: ['×1', 'Every pair of charged particles a step: nothing measurable in liquid water (1.34); a dense plasma of thousands of charges more'] }),
  segXspin: () => ({ k: 'physics', o: { 0: ['×1', 'Magnetic matter by the fitted pull'], 1: ['×1–1.3', 'Nothing without atoms that carry a moment; their pairs within 10 Å and their own turning a step (1.34: 3-D liquid water, whose few radicals carry one, ×1.2)'], 2: ['×1–1.3', 'As Moments; the exchange is in the same pairs'] } }),
  segXnu: () => ({ k: 'physics', o: { 0: ['×1', 'Neutrinos pass through everything'], 1: ['×1', 'A look along each neutrino\u2019s path when it is made'], 16: ['×1', 'Boosted: costs nothing more'], 18: ['×1', 'Boosted: costs nothing more'], 20: ['×1', 'Boosted: costs nothing more'] } }),
  setXlrq: () => ({ k: 'physics', on: ['×1.4–3.5', 'Every pair of charged atoms, in the WebAssembly module and split over the worker threads (1.34.3): measured on one thread, flat liquid water (240 atoms) ×1.4, 3-D liquid water (1,029 atoms) ×3.4 (in JavaScript, 1.34.0: ×4 and ×9); it grows as the square of the number of atoms, and shrinks with more threads'] }),
  setXdisp: () => ({ k: 'physics', on: ['×3–14', 'Every three atoms within 5 Å, in the WebAssembly module and split over the worker threads (1.34.3): measured on one thread, flat liquid water ×3, 3-D liquid water (1,029 atoms) ×13 (in JavaScript, 1.34.0: ×10 and ×30); less with more threads'] }),
  setXnucl: () => ({ k: 'physics', on: ['×1 + pauses', 'Nothing a step; when two light nuclei collide above their barrier, a pause of about 20 ms for that collision (its nucleons\u2019 steps in the WebAssembly module, 1.34.3: 25–30 ms before), the first time a kind of nucleus is met about 10 ms more (its lowest arrangement, then kept)'] }),
  segMax: () => ({ k: 'physics', o: { 2000: ['up to ×0.5', ''], 4000: ['×1', ''], 8000: ['up to ×2', ''], 12000: ['up to ×3', ''], 20000: ['up to ×5', ''], 35000: ['up to ×9', ''], 50000: ['up to ×13', ''], 75000: ['up to ×19', ''], 100000: ['up to ×25', ''], 250000: ['up to ×63', ''], 500000: ['up to ×125', ''], 1000000: ['up to ×250', 'Measured with flat copper on one thread (item 127): 1.2 to 1.6 s a step, 1.5 GB in the kernel\u2019s memory'], 2000000: ['up to ×500', 'Measured with flat copper on one thread (item 127): 2.7 to 3.2 s a step, 2.9 GB in the kernel\u2019s memory'] }, t: 'The limit itself costs nothing; a box filled to it takes this much longer than one filled to 4,000' }), // (35k to 100k: 1.39.2)
  segRes: () => { // (pixels drawn against Sharp, the usual: on this screen)
    const d = Math.max(1, Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1)), px = (m) => Math.min(d, m) ** 2 / (d * d);
    return { k: 'drawing', o: { sharp: ['×1', 'Full screen resolution'], standard: [costX(px(1)), d > 1 ? 'One drawn pixel per screen point: ' + Math.round(100 * px(1)) + '% of the pixels on this screen' : 'The same pixels as Sharp on this screen'], fast: [costX(px(0.75)), 'Three quarters resolution: ' + Math.round(100 * px(0.75)) + '% of the pixels'] } };
  },
  segBudget: () => ({ k: 'physics', o: { 6: ['×0.6', 'Least physics a frame: the smoothest frames, slower simulation'], 10: ['×1', 'The usual share of each frame'], 16: ['×1.6', 'More physics a frame: faster simulation, fewer frames a second when busy'], 24: ['×2.4', 'The most physics a frame: fastest simulation, fewest frames a second when busy'] }, t: 'Physics time each frame may take' }),
  segThreads: () => {
    const auto = threadsAvailable() ? threadsDefault() + 1 : 1, o = { auto: ['×1', auto > 1 ? auto + ' threads on this computer' : 'One thread: this page cannot share work between threads here'] };
    const hw = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || auto;
    for (const n of [1, 2, 4, 8, 16, 32]) o[n] = n > hw ? ['×1', 'More threads than this computer has gain nothing'] : n > auto ? ['×1.8', 'Past Auto: the second thread on each core (hyper-threading). Measured on a 16-core Ryzen 7950X3D: 20,000 waters 1.16 ms a step on 32 threads against 0.65 on 16, the threads waiting on each other'] : n === auto ? ['×1', 'What Auto chooses here'] : ['up to ' + costX(auto / n), 'In a crowded box (small boxes run on one thread anyway)'];
    return { k: 'physics', o };
  },
  segGl: () => ({ k: 'drawing', o: { gl: ['×1', 'Atoms and bonds drawn by the graphics card'], '2d': ['heavy', 'Canvas 2D draws every atom on the processor: much slower for thousands of atoms'] } }),
  segFpsCap: () => {
    const hz = UI.hz || 60, o = { 0: ['×1', 'As often as the monitor refreshes (' + Math.round(hz) + ' Hz measured)'] };
    for (const c of [30, 60, 120, 144]) o[c] = [costX(Math.min(c, hz) / hz), c >= hz ? 'At or above the monitor\'s rate: the same frames' : 'Fewer frames leave more time for physics'];
    return { k: 'drawing', o };
  },
  segLabels: () => ({ k: 'drawing', o: { always: ['×1', 'A label on every atom: a little drawing in a crowded view'], hover: ['less', 'One or two labels'], never: ['less', 'No labels'] } }),
  setFx: () => ({ k: 'drawing', on: ['slight', 'Glows, halos and flashes'] }),
  segTrail: () => ({ k: 'drawing', o: { 0.5: ['×1', 'The shortest trails'], 1.5: ['slight', 'Three times as much trail: more drawing with many fast particles'], 4: ['some', 'Eight times as much trail: the most drawing with many fast particles'] } }),
  setRew: () => ({ k: 'memory', on: ['up to ' + SET.rewMem + ' MB', 'A snapshot of the box every ' + SET.rewEvery + ' s, kept for ' + SET.rewSpan + ' s, at most ' + SET.rewMem + ' MB; copying it takes a little time'] }),
};
/* The 3-D lab's own costs (1.25, Settings by mode; the owner: "since the numbers for 3d are very different, the settings
   menu should change based on which mode you're in"): measured in the 3-D lab the same way as the flat ones (one thread,
   tools/accbench/bench-mode.js: liquid water, 1,029 atoms, unless it says otherwise), shown while the world is 3-D
   (costOf). A setting missing here costs the same in both. */
const COSTS3 = {
  segBo: () => ({ k: 'physics', o: { 0: ['×1', 'Stored bonds: the classic chemistry (in 3-D with single bonds’ twist barriers since 1.25: +30% a step in a box of organic molecules, nothing in water)'], 1: ['×7–14', 'Measured in 3-D on one thread (1.26, the WebAssembly pass): liquid water ×7–8, the molecules in space ×8, a box of organic molecules ×14 (every pair worked out every step, the 3-D angles and twists with them, steps 2.6 times shorter; 1.25’s JavaScript pass ×18–23)'], 2: ['×1000+', 'Measured in 3-D on one thread (1.25): a hydronium and five waters (19 atoms) 5.7 ms a step (the flat game 7.7), steps half as long: a small world runs in slow motion'] } }),
  segMetal: () => ({ k: 'physics', o: { 0: ['×1', 'Metal atoms hold each other by pairs'], 1: ['×1–3', 'Measured in 3-D on one thread (1.25): nothing without metal atoms; an aluminium ball of 959 atoms ×1.8 (its own pass about 0.7 µs an atom a step); a copper ball ×0.8–1.0 (its steps go to electron-transfer estimates either way). The body-centred metals\u2019 angles (1.26): a tungsten crystal of 1,024 atoms ×1.04 over 1.25\u2019s many-body (its pass 2.5 → 8.2 ms; the step\u2019s electron-transfer estimates take the rest). The close-packed metals\u2019 band shape (1.27): a copper crystal of 864 atoms ×1.7 a step over 1.25\u2019s many-body (its pass 1.0 → 5.9 ms, in JavaScript), flat ×1.1'] } }),
  segLps: () => ({ k: 'physics', o: { 0: ['×1', 'Charges at the nuclei'], 1: ['×2–2.6', 'Measured in 3-D on one thread (1.26): liquid water (1,029 atoms) ×2.1–2.6, every oxygen with two lone pairs (a JavaScript pass over the pairs with an O or N in them); nothing without such atoms'] } }), // (1.26)
  segSigh: () => ({ k: 'physics', o: { 0: ['×1', 'Halogens charged at their nuclei'], 1: ['×1–2.7', 'Measured in 3-D on one thread (1.26): nothing without bonded chlorine, bromine or iodine; a box of 125 chloromethanes and Br₂ (515 atoms) ×2.0–2.7'] } }), // (1.26)
  segPold: () => ({ k: 'physics', o: { 0: ['×1', 'Induced charges flow along the bonds'], 1: [SET.qeq ? '×1.2–4.2' : '×1', SET.qeq ? 'On top of the induced charges\' own, measured in 3-D on one thread (1.27): liquid water ×2.0 at every 10th step, ×4.2 at every step; brine ×1.2, ×1.7' : 'Nothing while Induced charges is off'] } }), // (1.27)
  segPis: () => ({ k: 'physics', o: { 0: ['×1', 'Rings charged at their nuclei'], 1: ['×1–10', 'Measured in 3-D on one thread (1.26): nothing without aromatic rings; a box of 125 benzenes (1,500 atoms, every atom a ring atom) ×5.5–9.5 (the rings\' own dispersion and π points in JavaScript)'] } }), // (1.26)
  setWave: () => ({ k: 'physics', on: ['×1–3', 'Measured in 3-D on one thread (1.25): nothing without free electrons; 40 free electrons among neon atoms ×2.2 (the flat game ×2.4), six Na⁺ among twelve ×3.2 (1.24); in ionized liquid water ×1.5–2.2, its electrons caught again within a few dozen steps in 3-D'] }),
  segPi: () => SET.piRpc !== 0 ? { k: 'physics', o: { 0: ['×1', 'Every nucleus a point'], 8: ['×1.6', 'Measured on liquid water in 3-D (1.25): the bonds and bends worked out on 8 beads, everything else once'], 16: ['×2.7', 'Measured on liquid water in 3-D: 16 beads, the rest once'], 32: ['×6', 'Measured on liquid water in 3-D: 32 beads, the rest once'] } }
    : { k: 'physics', o: { 0: ['×1', 'Every nucleus a point'], 8: ['×8', 'Measured on liquid water in 3-D (after 1.25): the force field worked out 8 times a step'], 16: ['×17', 'Measured on liquid water in 3-D: 16 times a step'], 32: ['×29', 'Measured on liquid water in 3-D: 32 times a step'] } },
  segPiRpc: () => ({ k: 'physics', o: { 1: ['×1', 'Bonds and bends on every bead (where the spread matters), the pairs between atoms at the rings’ centres: ring-polymer contraction'], 0: ['×5–6', 'The whole force field on every bead: exact; in 3-D (liquid water, after 1.25) 5 times the work at 8 and 32 beads, 6 at 16 (1.25: 10 and 7.5)'] } }),
  segQeq: () => ({ k: 'physics', o: { 0: ['×1', 'Each molecule keeps its bonds\' own charges'], 10: ['×1.4–2.4', 'Measured in 3-D (1.25–1.26): liquid water ×1.4–1.9, salt water ×2.4'], 1: ['×2.5–3.2', 'Measured in 3-D (1.26, the pairs found in WebAssembly): liquid water ×2.6, salt water about ×2.5 (1.25: ×3.2–4.2)'] } }),
  segRc: () => ({ k: 'physics', o: { 6: ['×1', 'The usual reach, on the WebAssembly kernel'], 9: ['×2.2–2.5', 'Measured in 3-D (1.28, on the WebAssembly kernel, as 6 Å): salt water ×2.2, liquid water ×2.5 (in space the partners within reach grow as the cube of the reach)'], 12: ['×3.7–4.5', 'Measured in 3-D (1.28, on the WebAssembly kernel): salt water ×3.7, liquid water ×4.5'] } }),
  segDtMax: () => ({ k: 'physics', o: { 0.04: ['×1', 'The usual longest step'], 0.02: ['×2', 'Measured in 3-D (1.25): liquid water and salt water ×2.0–2.2 where steps are at their longest (a 3-D step costs about the same whatever its length); nothing where they are already short'], 0.01: ['×3.5', 'Measured in 3-D (1.25): liquid water ×3.4–3.5, salt water ×3.3–4.1 where steps are at their longest; nothing where they are already short'] } }),
  setInc: () => ({ k: 'physics', on: ['×1', 'Nothing in the 3-D lab: nucleons do not strike nuclei there yet (the flat game only)'] }),
  setUltra: () => ({ k: 'physics', on: ['×1', 'True rates cost nothing (measured in 3-D: liquid water 3.33 against 3.38 ms a step, 1.24); the true sizes are drawn without the WebGL layer (liquid water: 7 → 25 ms a frame, headless, 1.26)'] }),
  setRpPs: () => ({ k: 'physics', on: ['×1', 'Measured in 3-D on one thread (1.27): nothing where there is no positronium; each one about 35 µs a step (its look round itself, 25 µs, once an ångström): 20 in liquid water (1,029 atoms) 2.3 → 3.0–4.1 ms a step'] }),
  setRpMu: () => ({ k: 'physics', on: ['×1', 'Measured in 3-D on one thread (1.27): a muon\u2019s spin turned each step costs nothing measurable (20 muons in liquid water, within the timing noise of 4–5 ms a step); muonium costs what a hydrogen atom does'] }),
  segCpmX: () => !SET.rpCpm ? { k: 'physics', o: { 1: ['×1', 'Only with Charged particles in matter on'], 1000: ['×1', 'Only with Charged particles in matter on'], 1000000: ['×1', 'Only with Charged particles in matter on'] } } : { k: 'physics', o: { 1: ['×1', 'Nature\u2019s rates'], 1000: ['×1–1.1', CPMX_COST3], 1000000: ['×1–1.2', CPMX_COST3] } }, // (1.27 item 26)
  setRpCpm: () => ({ k: 'physics', on: ['×1–1.5', 'Measured in 3-D on one thread (1.27): nothing where no fast charged particle crosses matter; a fast particle\u2019s pass through liquid water costs ×1.3–1.5 (a 1 MeV electron 75 → 96 µs an ångström, a 5 MeV α 76 → 112: the electrons it sets free), water3d and the single-event-upset setup ×1.0'] }),
  setRpExo: () => ({ k: 'physics', on: ['×1', 'Measured in 3-D on one thread (1.27): nothing where no slow μ⁻, π⁻ or K⁻ stops; a capture is one event of 1.4–1.5 ms, and a muonic atom costs what an atom does. Where slow ones stop, the last keV each spends ionizing the matter it slows in costs more while it lasts'] }),
  setRpRes: () => ({ k: 'physics', on: ['×1', 'Measured in 3-D on one thread (1.27): nothing a step; the same draws as the flat game'] }),
  setRpNuc: () => ({ k: 'physics', on: ['×1', 'Measured in 3-D on one thread (1.27): nothing a step (40 thermal neutrons in liquid water 44.5 against 44.6 ms a step); after an NMR pulse 0.05 ms a step for 686 protons (×1.01)'] }),
  setRpPol: () => ({ k: 'physics', on: ['×1–2', 'Measured in 3-D on one thread (1.27): nothing where no γ ray scatters. Where γ rays scatter in matter, Klein–Nishina sends them forward and their electrons come out slower, as in nature, so these stop in the box and set more electrons free (liquid water with five γ rays a step: 66 ionizations against 27 in 100 steps, 81–97 against 138–206 ms a step)'] }),
  setRpBsm: () => ({ k: 'physics', on: ['×1', 'Nothing a step (1.39.3), as in the flat game'] }),
  setRpRay: () => ({ k: 'physics', on: ['×1', 'Measured in 3-D on one thread (1.27): nothing a step. A visible photon crossing liquid water takes 34–41 µs against 21–22'] }),
  setRpExm: () => ({ k: 'physics', on: ['×1', 'Measured in 3-D on one thread (1.27): nothing without unstable particles in flight; their paths checked in pairs each step'] }),
  setRpPwave: () => ({ k: 'physics', on: ['×1', 'The flat game only so far: in the 3-D lab it changes nothing'] }),
  setRpAq: () => ({ k: 'physics', on: ['×1', 'As in the flat game: nothing where there are no slow free electrons in water; each e⁻(aq) a look round itself a step'] }),
};
/* the quantum bonds' method (1.26): against GFN1, measured with quantum bonds on; nothing while they are off */
const XQ_COST = (d3) => () => SET.bo !== 2 ? { k: 'physics', o: { 1: ['×1', 'Only with quantum bonds on'], 2: ['×1', 'Only with quantum bonds on'], 5: ['×1', 'Only with quantum bonds on'], 6: ['×1', 'Only with quantum bonds on'] } }
  : { k: 'physics', o: { 1: ['×1', 'GFN1-xTB, the normal method'], 6: d3 ? ['×1.3–1.5', 'Measured in 3-D on one thread against GFN1 (1.39.6): a hydronium and five waters (19 atoms) 13.2 against 9.0 ms a step, with eleven (37 atoms) 59 against 46; while a cluster has unpaired or parted electrons, two sets of orbitals, about twice that'] : ['×1–1.9', 'Measured on one thread against GFN1 (1.39.6): a hydronium and five waters (19 atoms) 14.9 against 7.7 ms a step, with eleven (37 atoms) 63 against 63; while a cluster has unpaired or parted electrons, two sets of orbitals, about twice that (eight hot molecules with two O\u2082: 34 against 20 ms)'], 2: ['×0.8–1.4', d3 ? 'Measured in 3-D on one thread against GFN1 (1.26): a hydronium and five waters (19 atoms) ×0.9–1.7, with eleven (37 atoms) ×0.5–1.4: hydrogen has one orbital instead of two, but the dipoles, quadrupoles and D4 dispersion add work; same steps' : 'Measured on one thread against GFN1 (1.26): a hydronium and five waters (19 atoms) ×1.1–1.4, with eleven (37 atoms) ×0.8–1.2: hydrogen has one orbital instead of two, but the dipoles, quadrupoles and D4 dispersion add work; same steps'], 5: d3 ? ['×20–80', 'Measured in 3-D on one thread against GFN2 (1.39.6): two H\u2082 (36 arrangements of their electrons) 12–15 against 0.6 ms a step, one water (441) 66 against 0.8 ms; past 10 electrons, or heavier than neon, GFN2-xTB itself'] : ['×15–70', 'Measured on one thread against GFN2 (1.39.6): two H\u2082 (36 arrangements of their electrons) 8–11 against 0.7 ms a step, one water (441) 48–53 against 0.8 ms; past 10 electrons, or heavier than neon, GFN2-xTB itself'] } };
COSTS.segXq = XQ_COST(false); COSTS3.segXq = XQ_COST(true);
/* the spins (1.26): two sets of orbitals, measured on one thread with quantum bonds on (Node, flat; 3-D alike) */
COSTS.segXqs = COSTS3.segXqs = () => SET.bo !== 2 ? { k: 'physics', o: { 0: ['×1', 'Only with quantum bonds on'], 1: ['×1', 'Only with quantum bonds on'] } }
  : { k: 'physics', o: { 0: ['×1', 'Paired, as GFN-xTB was made'], 1: ['×1.2–2.3', 'Measured (1.26): a hydronium and five waters, every electron paired, GFN1 ×1.6, GFN2 ×1.2 (each spin\u2019s orbitals worked out); O\u2083, NO, O\u2082, H\u2082O\u2082 and H\u2082 at 1,500 K GFN1 ×2.3, GFN2 ×1.6'] } };
const CPMX_COST = 'Measured on one thread (1.27): the radiation setups unchanged (linac, pion beam, photonuclear); 1 GeV electrons fired through liquid water 0.62 → 0.71 ms a step (the photons they now give off)', CPMX_COST3 = 'Measured in 3-D on one thread (1.27): 1 GeV electrons fired through liquid water 4.3 → 4.5 ms a step at ×10⁶; water3d unchanged'; // (Matter depth, 1.27 item 26)
function costOf(id) { return (W.d3 && COSTS3[id] ? COSTS3[id] : COSTS[id])(); } // (this mode's costs, 1.25)
function costTag(el, cls, text, tip) {
  let t = el.querySelector(':scope > .' + cls.split(' ')[0]);
  if (!text) { if (t) t.remove(); return; }
  if (!t) { t = document.createElement(el.tagName === 'BUTTON' ? 'small' : 'span'); el.appendChild(t); }
  t.className = cls; t.textContent = text; t.title = tip || '';
}
/* Realism tags (1.12, asked for by the user): on each setting that changes how true to nature the game is, the choice
   closest to nature (for a checkbox: on) carries a "realistic" tag. [choice, why] */
const REAL = {
  setReal: [true, 'Every approximation at its most realistic at once; a few light atoms\u2019 electrons solved exactly (1.39.6)'],
  segRc: ['12', 'Real forces reach on without a cutoff: the longest reach is the closest'],
  segDtMax: ['0.01', 'The shortest step follows the motion most exactly'],
  segQeq: ['1', 'Real molecules polarize all the time: every step is the closest'],
  segPold: ['1', 'A real molecule polarizes across its bonds as well as along them'], // (1.27)
  segPi: ['32', 'The more beads, the closer to the quantum particle'],
  segPiRpc: ['0', 'Every force worked out on every bead, as the path integral has it'],
  segBo: ['2', 'Bonds from the electrons themselves (quantum chemistry), not from a stored table'],
  setWave: [true, 'An electron is a wave with a size and a spin, not a point'],
  segMetal: ['1', 'In a real metal an atom\u2019s bonding depends on how many neighbours it has, not on a sum of pairs'], // (1.25)
  segXq: ['1', 'Closer to measured barriers (H + H\u2082, HCN to HNC, a shared proton) and to hexazine falling apart; GFN2 binds H\u2083 and holds hexazine below three N\u2082 (1.26)'],
  segXqs: ['1', 'Unpaired electrons line up as in nature: free atoms and radicals get their spin energy (breaking molecules into atoms 2.7 eV off on average with GFN1, paired 6.6), O\u2082 is a triplet (1.26)'],
  segLps: ['1', 'An oxygen\u2019s or nitrogen\u2019s lone pairs point in set directions, so hydrogen bonds do too'], segSigh: ['1', 'A bonded halogen is positive on the tip of its bond'], segPis: ['1', 'A ring\u2019s π electrons sit above and below it'], // (1.26)
  segAtom: ['1', 'Atoms as big as they are'],
  setResBig: [true, 'Every ring system gets its resonance worked out exactly'],
  setInc: [true, 'A nucleon followed through the nucleus collision by collision, as in nature'],
  setUltra: [true, 'True sizes and rates, nothing made easier to see'],
  setRpExo: [true, 'A slow negative particle is caught into an orbit and cascades down, giving off its X-ray lines, as in nature (1.27)'],
  setRpPs: [true, 'A slow positron and an electron bind into positronium, which lives and annihilates as measured (1.27)'],
  setRpMu: [true, 'Muonium is the lightest isotope of hydrogen, and its muon\u2019s spin precesses in a field (μSR), as in nature (1.27)'],
  setRpRes: [true, 'A resonance\u2019s mass spread over its measured width, and charm and bottom made in hadron collisions at their measured share (1.27)'],
  setRpNuc: [true, 'Nuclei with their spins and magnetic moments, measured γ lines, and neutrons caught at their measured cross sections (1.27)'],
  segWaveF: ['eff', 'Blobs: round packets whose size changes (eFF, since 1.15)'],
  segCpmX: ['1', 'Nature\u2019s rates: bremsstrahlung and Cherenkov light as rare as a nanometre of matter makes them (1.27)'],
  setRpCpm: [true, 'Fast charged particles lose their energy collision by collision, knock out δ-rays, give off bremsstrahlung and Cherenkov light, and γ rays make pairs, at the measured rates (1.27)'],
  setRpPol: [true, 'Photons carry their polarization, and Compton scattering follows Klein–Nishina, as in nature (1.27)'],
  setRpRay: [true, 'Light is scattered by molecules, blue most, as in nature (1.27)'],
  setRpExm: [true, 'Unstable particles collide with each other as with anything else, as in nature (1.27)'],
  setRpPwave: [true, 'Light is a wave: it diffracts and interferes, as in nature (1.27)'],
  setRpAq: [true, 'A slow electron in water settles into a cavity as the hydrated electron, e⁻(aq), and lives as measured (1.29)'],
  segXgk: ['0', 'Gravity as it is (1.34)'], setXrad: [true, 'A charge that is accelerated radiates (1.34)'], setXbi: [true, 'Moving charges make magnetic fields (1.34)'], segXspin: ['2', 'Atoms carry magnetic moments, and in iron, cobalt and nickel they line up (1.34)'], segXnu: ['1', 'Neutrinos do meet matter, very rarely (1.34)'], setXlrq: [true, 'Charges are felt at every distance (1.34)'], setXdisp: [true, 'Dispersion is not a sum of pairs (1.34)'],
};
function syncReal() {
  for (const id in REAL) {
    const el = $(id); if (!el) continue; const [v, why] = REAL[id];
    if (el.classList.contains('seg')) for (const b of el.querySelectorAll('button')) costTag(b, 'rl', b.dataset.v === v ? 'realistic' : '', why);
    else { const row = el.closest('label'); if (row) costTag(row, 'rlb', 'realistic when on', why); }
  }
}
/* The Experimental tab's total (1.13, asked for by the user): the chosen settings' measured costs multiplied together,
   against everything at normal. A product is a fair guide (each one multiplies the work of a step) but not a
   measurement of that combination: the ranges are the setups the costs were measured on. */
const EXP_SET = { setWave: 'wave', segBo: 'bo', segDtMax: 'dtMax', segRc: 'rc', segQeq: 'qeq', segPi: 'pi', setResBig: 'resBig', setInc: 'inc', setUltra: 'ultra' };
EXP_SET.segMetal = 'metal'; // (1.25)
EXP_SET.segXq = 'xq'; // (1.26)
EXP_SET.segXqs = 'xqs'; // (1.26)
EXP_SET.segLps = 'lps'; EXP_SET.segSigh = 'sigh'; EXP_SET.segPis = 'pis'; // (1.26)
EXP_SET.segPold = 'pold'; // (1.27)
EXP_SET.setRpExo = 'rpExo'; // (1.27)
EXP_SET.setRpPs = 'rpPs'; EXP_SET.setRpMu = 'rpMu'; EXP_SET.setRpCpm = 'rpCpm'; EXP_SET.segCpmX = 'cpmX'; EXP_SET.segWaveF = 'waveF'; // (1.27; Matter depth, item 26)
EXP_SET.setRpRes = 'rpRes'; EXP_SET.setRpNuc = 'rpNuc'; // (1.27)
EXP_SET.setRpPol = 'rpPol'; // (1.27)
EXP_SET.setRpRay = 'rpRay'; // (1.27)
EXP_SET.setRpBsm = 'rpBsm'; // (1.39.3)
EXP_SET.setRpExm = 'rpExm'; // (1.27)
EXP_SET.setRpPwave = 'rpPwave'; // (1.27)
EXP_SET.setRpAq = 'rpAq'; // (1.29)
Object.assign(EXP_SET, { segXgrav: 'xgrav', segXgk: 'xgk', setXrad: 'xrad', setXbi: 'xbi', segXspin: 'xspin', segXnu: 'xnu', setXlrq: 'xlrq', setXdisp: 'xdisp', setXnucl: 'xnucl' }); // (1.34)
function expTotal() {
  let lo = 1, hi = 1, extra = '';
  const on = [];
  for (const id in EXP_SET) {
    const c = costOf(id), v = SET[EXP_SET[id]], a = c.o ? c.o[String(v)] : v ? c.on : null;
    if (!a) continue;
    const m = String(a[0]).match(/×\s*([0-9.]+)(?:\s*–\s*([0-9.]+))?/); if (!m) continue;
    const l = +m[1], h = +(m[2] || m[1]); lo *= l; hi *= h;
    if (/pauses/.test(a[0])) extra = ', with pauses when a large ring system reacts';
    if (h > 1.001 || /\+/.test(a[0])) on.push(id);
  }
  return { lo, hi, on, extra };
}
/* The Experimental choices in words, for the Speed test's settings line (1.14) */
function expSummary() {
  const on = [];
  if (SET.dtMax !== 0.04) on.push(`longest step ${SET.dtMax * 10} fs`);
  if (SET.rc !== 6) on.push(`force reach ${SET.rc} Å`);
  if (SET.qeq) on.push(`induced charges ${SET.qeq === 1 ? 'every step' : 'every ' + SET.qeq + 'th step'}`);
  if (SET.pi) on.push(`quantum nuclei ${SET.pi} beads`);
  if (SET.bo) on.push(SET.bo === 2 ? (SET.xq === 6 ? 'quantum bonds (g-xTB)' : SET.xq === 5 ? `quantum bonds (exact: full CI, ${XQ.past === 6 ? 'g-xTB' : 'GFN2-xTB'} past 10 electrons)` : `quantum bonds (GFN${SET.xq === 2 ? 2 : 1}-xTB${SET.xqs ? ', polarized spins' : ', paired spins'})`) : 'continuous bond orders'); // (exact, 1.39.6) // (the method chosen, 1.26; its spins, 1.26)
  if (SET.wave) on.push(SET.waveF === 'full' && !W.d3 ? 'electrons as full waves' : 'electrons as waves');
  if (SET.metal) on.push('many-body metals'); // (1.25)
  if (SET.lps) on.push('lone pairs'); if (SET.sigh) on.push('halogen σ-holes'); if (SET.pis) on.push('π-stacking'); // (1.26)
  if (SET.pold && SET.qeq) on.push('polarizability by direction'); // (1.27)
  if (SET.resBig) on.push('large ring resonance');
  if (SET.inc) on.push('detailed nuclear collisions');
  if (SET.ultra) on.push('ultra-realistic');
  if (!SET.rpExo) on.push('no exotic atoms'); // (1.27; on from the start since 1.39.3: listed when off)
  if (!SET.rpPs) on.push('no positronium'); if (!SET.rpMu) on.push('no muonium as hydrogen'); // (1.27)
  if (!SET.rpRes) on.push('no resonance widths'); if (!SET.rpNuc) on.push('no nuclear spin and γ lines'); // (1.27)
  if (SET.rpCpm) on.push('charged particles in matter'); // (1.27)
  if (SET.cpmX !== 1) on.push(`matter depth ×${SET.cpmX.toLocaleString('en-US')}`); // (1.27 item 26)
  if (SET.rpPol) on.push('photon polarization'); // (1.27)
  if (SET.rpRay) on.push('Rayleigh scattering'); // (1.27)
  if (SET.rpBsm) on.push('hypothetical particles in colliders'); // (1.39.3)
  if (!SET.rpExm) on.push('no unstable particles meeting'); // (1.27)
  if (SET.rpPwave) on.push('photons as waves'); // (1.27)
  if (!SET.rpAq) on.push('no hydrated electrons'); // (1.29)
  if (+SET.xgrav) on.push('gravity' + (+SET.xgk ? ` ×10^${SET.xgk}` : '')); if (!SET.xrad) on.push('no radiation from accelerating charges'); if (!SET.xbi) on.push('no fields of moving charges'); if (+SET.xspin) on.push(+SET.xspin === 2 ? 'atomic moments and exchange' : 'atomic moments'); if (+SET.xnu) on.push('neutrinos meeting matter' + (+SET.xnu > 1 ? ` ×10^${SET.xnu}` : '')); if (SET.xlrq) on.push('full-range partial charges'); if (SET.xdisp) on.push('three-body dispersion'); if (SET.xnucl) on.push('nucleons inside nuclei'); // (1.34)
  if (!on.length) return 'Experimental: all normal';
  const t = expTotal(), x = t.hi - t.lo < 0.05 * t.lo ? costX(t.lo) : costX(t.lo) + '–' + costX(t.hi).slice(1);
  return `Experimental: ${on.join(', ')} (${x} the normal work)`;
}
function syncExpTotal() {
  const el = $('expTotal'); if (!el) return;
  const t = expTotal(), txt = t.hi - t.lo < 0.05 * t.lo ? costX(t.lo) : costX(t.lo) + '–' + costX(t.hi).slice(1);
  const names = { segDtMax: 'shorter steps', segRc: 'longer reach', segQeq: 'induced charges', segPi: 'quantum nuclei', segBo: 'continuous bond orders', setWave: 'electrons as waves', setResBig: 'large ring resonance', setInc: 'detailed nuclear collisions' };
  names.segMetal = 'many-body metals'; // (1.25)
  names.segXq = SET.xq === 6 ? 'g-xTB' : SET.xq === 5 ? 'the exact method' : 'GFN2-xTB'; // (1.26; exact, 1.39.6)
  names.segXqs = 'polarized spins'; // (1.26)
  names.segLps = 'lone pairs'; names.segSigh = 'halogen σ-holes'; names.segPis = 'π-stacking'; // (1.26)
  names.segPold = 'polarizability by direction'; // (1.27)
  names.setRpExo = 'exotic atoms'; // (1.27)
  names.setRpPs = 'positronium'; names.setRpMu = 'muonium as hydrogen'; names.setRpCpm = 'charged particles in matter'; names.segCpmX = 'matter depth'; names.segWaveF = 'full waves'; // (1.27; item 26)
  names.setRpRes = 'resonance widths and heavy flavour'; names.setRpNuc = 'nuclear spin, γ lines and neutron cross sections'; // (1.27)
  names.setRpPol = 'photon polarization'; // (1.27)
  names.setRpRay = 'Rayleigh scattering'; // (1.27)
  names.setRpBsm = 'hypothetical particles in colliders'; // (1.39.3)
  names.setRpExm = 'unstable particles meeting'; // (1.27)
  names.setRpPwave = 'photons as waves'; // (1.27)
  names.setRpAq = 'hydrated electrons'; // (1.29)
  Object.assign(names, { segXgrav: 'gravity', segXgk: 'gravity boosted', setXrad: 'radiation from accelerating charges', setXbi: 'fields of moving charges', segXspin: 'atomic magnets', segXnu: 'neutrinos meeting matter', setXlrq: 'full-range partial charges', setXdisp: 'three-body dispersion', setXnucl: 'nucleons inside nuclei' }); // (1.34)
  el.innerHTML = `<span class="big c${costLevel(txt)}">${txt}</span><p><b>All together, against normal</b>: ${t.on.length ? `the same moment takes ${txt.slice(1)} times as long to work out${t.extra}, from ${t.on.map(id => names[id]).join(', ')}. The costs below multiplied together, a guide rather than a measurement of this combination.` : 'everything here is at normal: no extra cost.'}</p>`;
}
function syncCosts() {
  if (typeof rpAllSync === 'function') rpAllSync(); // (1.31 item 75)
  for (const id in COSTS) {
    const el = $(id); if (!el) continue;
    const row = el.closest('.srow') ? el.closest('.srow').firstElementChild : el.closest('label');
    if (!row) continue;
    const c = costOf(id);
    costTag(row, 'cost-k', c.k, (COST_K[c.k] || '') + (c.t ? ': ' + c.t : ''));
    if (c.o) for (const b of el.querySelectorAll('button')) { const a = c.o[b.dataset.v]; costTag(b, 'oc c' + (a ? costLevel(a[0]) : 0), a ? a[0] : '', a ? a[1] : ''); }
    else { costTag(row, 'cost c' + costLevel(c.on[0]), 'on ' + c.on[0], 'Turned on: ' + c.on[1]); row.querySelector(':scope > .cost').classList.toggle('dim', !el.checked); }
  }
  syncExpTotal();
  syncReal(); // (after the cost tags: the realistic tag sits under them)
  if (!UI.hz && !UI.hzBusy && typeof requestAnimationFrame === 'function') { // (the monitor's rate, for the frame-rate cap: the median of 20 frames)
    UI.hzBusy = true; const ts = [];
    const tick = (t) => { ts.push(t); if (ts.length < 21) requestAnimationFrame(tick); else { const d = ts.slice(1).map((x, k) => x - ts[k]).sort((a, b) => a - b)[10]; UI.hz = d > 2 ? 1000 / d : 60; UI.hzBusy = false; syncCosts(); } };
    requestAnimationFrame(tick);
  }
}
function settingsStats() {
  const n = W.parts.filter(p => !p.dead).length;
  $('setStats').textContent = `Now: ${n.toLocaleString('en-US')} particles of ${MAX_PARTS.toLocaleString('en-US')}, about ${Math.round(UI.fpsNow || UI.fps || 60)} frames a second.` + (UI.lastError ? ` Last script error: ${UI.lastError}` : '');
  if (!BENCH.busy) $('setThreads').textContent = threadsNote();
}
window.addEventListener('error', (e) => { UI.lastError = `${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`; });
/* The settings' preview pane (asked for by the user: "when you hover the mouse over a specific setting it displays an
   image that exemplifies what the setting does (if applicable) and displays a description under the image"). Each
   setting row (a row of buttons, a checkbox, a slider or a button) is keyed by its control's id; the pane shows its
   picture (SETSHOTS, generated by tools/setshots.js from the game itself; a choice's own picture, key "id:value", while
   the pointer is on that choice), a short description (SDESC), the tooltips of its choices, the notes printed under it,
   and its cost tags. Pointer over, keyboard focus or a tap on a row shows it; between rows the last one stays; a new
   tab shows that tab's overview. */
const STAB_DESC = {
  perf: ['Performance', 'How many particles the chamber can hold, how sharply it is drawn, and how each frame is shared between the physics and the drawing. The grey tag beside a setting says what it costs (physics, drawing or memory); the coloured tag on each choice says how much.'],
  gfx: ['Graphics', 'How atoms, labels, glows and trails look in the chamber. Point at a setting to see what it changes.'],
  disp: ['Display', 'The window, the size and layout of the controls, animations and the light or dark theme.'],
  ctl: ['Controls', 'How the mouse wheel zooms, what the tools remember, and when the game pauses by itself.'],
  gen: ['General', 'What opens at start, the units the readouts use, rewind, the tour, and what this browser keeps.'],
  d3: ['3-D', 'How the 3-D lab looks and turns: the camera’s lens and projection, fog with depth, the box, the axis marker, labels and a slow turntable; and the keys that fly the camera (W A S D, E and Q). They apply in the 3-D mode only.'],
  ai: ['Claude', 'Access to Claude for Ask Claude and Identify molecules, where this page has none of its own.'],
  exp: ['Experimental', 'More accurate physics, at a price in speed, and the ultra-realistic mode; all back to normal each time the game starts, except the Realistic particles that cost nothing (×1), which are kept. Every cost was measured in this game (one thread, liquid water unless it says otherwise; tools/accbench in the source): ×2 means the same moment takes twice as long to work out. The coloured tags beside settings in every tab show what each choice costs, green for little or nothing to red for a lot; the box at the top multiplies the chosen costs together.'],
};
const SDESC = {
  setReal: ['Maximum realism', 'Every Experimental setting at its most realistic at once, the electrons of up to 10 electrons\u2019 worth of light atoms solved exactly. Very slow: for a few atoms. Turned off, each setting goes back to what it was; off again each time the game starts.'],
  // Performance
  segMax: ['Particle limit', 'The most particles the chamber holds, 2,000 to 100,000. The limit itself costs nothing; a box filled to it takes longer to work out each step (100,000 atoms: about 40 ms a step on one core). The Place tool offers 100 at a click once the limit is 8,000 or more. The desktop app goes on to 2,000,000 (the note under the row says what that takes).'],
  segRes: ['Drawing resolution', 'How many pixels the chamber is drawn with. Sharp uses the screen’s full resolution; Standard and Fast draw fewer pixels, quicker on big or high-density screens.'],
  setPrio: ['Priority', 'Smooth keeps the frame rate up; Fast lets the physics take more of each frame, so the simulation runs faster but the picture may stutter. Auto picks the position from how this setup runs.'],
  segBudget: ['Physics per frame', 'The time each frame may spend on physics. More runs the simulation faster when the box is busy, at the cost of fewer frames a second.'],
  segThreads: ['Threads', 'How many processor threads share the forces. Auto uses one a core; small worlds run on one thread anyway.'],
  segGl: ['Drawing engine', 'WebGL draws the atoms and bonds on the graphics card. Canvas 2D draws everything on the processor, slower with thousands of atoms; use it only if WebGL misbehaves.'],
  setBench: ['Speed test', 'Builds seven reference worlds (water, ionized water, a memory chip, crowds of collision products and free electrons, and 3-D), times a step of each and a second of real frames under the settings as they are, and says where the time goes. Three of them are also drawn at the full view and zoomed in, to show what zooming costs. It takes about a minute. While it runs the panels are put away and a bar at the top has a clock, Pause and Stop (Esc); your setup comes back afterwards, and the results open with a Copy button.'],
  // Graphics
  segFpsCap: ['Frame-rate cap', 'At most this many frames a second. Fewer frames leave more of each second for the physics in a crowded box, and run the graphics card cooler. A browser cannot draw faster than the monitor refreshes.'],
  segAtom: ['Atom size', 'True size draws atoms as big as they are, touching in a liquid or solid. Smaller and Small shrink the balls so you can see past them into a crowded box.'],
  segLabels: ['Labels', 'The element symbol on each atom: on every atom, only on the one under the mouse and the one inspected, or never.'],
  setLightSlow: ['Slow down for light in flight', 'Light from the Light tool flies at the speed of light and lands when it has covered the distance. On, time slows while it flies so you can watch it go (it crosses about 1.5% of the box a frame); off (as normal since 1.33.3), it is across within a frame and time runs on.'],
  segCaps: ['Event captions', 'The boxes that name an event where it happens (a decay, a fission, an annihilation and its energy): shown, or hidden. The Log and the narrator still tell them.'],
  segBadges: ['Charge badges', 'The small + or − badge on each ion: always, only on hover, or never.'],
  setFx: ['Glows, halos and flashes', 'Hot atoms glow with their black-body colour, free electrons and bare nuclei carry halos, and events flash. Off draws plain balls, a little quicker.'],
  setFlash: ['Fewer flashes', 'Nuclear events, sparks and light are marked with a gentle ring instead of a bright flash: kinder to eyes sensitive to flashing.'],
  setCvd: ['Colour-blind friendly colours', 'Elements and charges in a palette that people with red–green colour blindness can tell apart (the Okabe–Ito colours): oxygen orange-red, nitrogen blue, positive and negative charges orange and sky blue.'],
  segTrail: ['Particle trails', 'How long the paths of fast particles stay on screen: the last half second, 1.5 s or 4 s.'],
  segTrailClock: ['Trails timed by', 'Real time keeps trails the same length whatever the speed. Simulated time makes them grow when the simulation is sped up and shrink in slow motion.'],
  setFps: ['Frame rate', 'Frames a second in the chamber’s corner, with the time spent on physics and drawing while it runs.'],
  // Display
  segWin: ['Window', 'Borderless full screen covers the whole monitor as games do; Alt+Tab and other monitors still work as usual (F11).'],
  setChamber: ['Chamber only', 'Hides the toolbar, tools and panels so the chamber fills the window (B; Esc to leave).'],
  segCursor: ['Hide the resting cursor', 'Hides the mouse pointer when it rests over the chamber: never, only in chamber-only view, or always.'],
  segUi: ['Interface size', 'The size of buttons, panels and text. The chamber itself is not zoomed.'],
  segSide: ['Lab panel', 'Which side of the chamber the Lab, Inspect, Data, Log and Physics panel sits on.'],
  setPwReset: ['Panel width', 'How wide the side panel is. Drag the panel’s inner edge to change it; Reset puts it back to 356 px.'],
  setMotion: ['Interface animations', 'Buttons, sliders, tabs and menus that move: a pill that slides to the chosen button, tracks that fill. Off is still, and so is the system’s Reduce motion.'],
  segTheme: ['Theme', 'Light or dark panels and controls, or whichever the system uses. The chamber is dark in both.'],
  // Controls
  segWheel: ['Wheel zoom', 'How far each notch of the mouse wheel zooms.'],
  segZoomTo: ['Zoom toward', 'The wheel zooms toward the point under the mouse, or toward the middle of the view.'],
  setKeepOpt: ['Tools remember', 'Each tool keeps its strength, count, energy and other options between visits.'],
  setPauseBlur: ['Pause when not in front', 'Pauses the simulation when you switch to another window or tab, and carries on when you come back.'],
  setStartPaused: ['Start paused', 'A setup waits at its first moment, so you see what happens first. Space or ▶ starts it.'],
  setWake: ['Keep the screen awake', 'Stops the screen from sleeping while the simulation runs. When paused, the computer’s own sleep timer works again.'],
  setKeys: ['Keyboard shortcuts', 'Every key in one list (also ? anywhere in the game).'],
  rowUndo: ['Undo', 'Ctrl+Z takes back the last change; Ctrl+Shift+Z or Ctrl+Y does it again.'],
  // General
  segStart: ['Start with', 'What opens when the game starts: the main menu, the chamber exactly as you left it, or the last setup from its start.'],
  setAutosave: ['Keep the chamber', 'The chamber is kept as it is when you leave, for Continue in the main menu.'],
  segTUnit: ['Temperatures in', 'Kelvin, degrees Celsius or degrees Fahrenheit, everywhere a temperature is shown.'],
  segEUnit: ['Energies in', 'Electronvolts, or kJ/mol and kcal/mol for chemistry. Energies of 1 keV and up stay in eV.'],
  segLUnit: ['Lengths in', 'Ångströms, nanometres or picometres, everywhere a length is shown.'],
  segMUnit: ['Masses in', 'Atomic mass units (u), MeV/c², or each as it fits: u for atoms and nuclei, MeV/c² for particles.'],
  setTips: ['Setup tips', 'A short note about each setup in the chamber’s corner: what is in it and what to try.'],
  setSlow: ['Slow motion for nuclear events', 'The game slows down by itself when a nuclear event happens, so you can watch it, then speeds up again.'],
  setUltra: ['Ultra-realistic mode', 'True sizes and rates with nothing made easier to see: nuclei 1/100,000 the size of their atom, decays at their real rates. Experimental: off again each time the game starts.'],
  setRew: ['Rewind', 'Keeps snapshots of the box while it runs, so you can drag back through the last minute or so (, or the ⟲ button).'],
  segRewSpan: ['How far back', 'How much of the past rewind keeps.'],
  segRewEvery: ['A snapshot every', 'How often rewind takes a snapshot: more often is smoother to scrub through, and takes more memory.'],
  segRewMem: ['Rewind memory', 'The most memory rewind’s snapshots may take. When full, the oldest go first.'],
  setTour: ['Tour', 'A short walk through the controls, one step at a time.'],
  setExport: ['Your molecules and isotopes', 'Save your own molecules and isotopes to a file, or add them from one: to move them to another computer or the desktop app.'],
  setDelMols: ['Delete your molecules', 'Removes every molecule you saved or Claude added to the library. Press twice to confirm.'],
  setDelIsos: ['Delete saved isotopes', 'Removes every isotope you saved. Press twice to confirm.'],
  setExpReset: ['Reset to normal', 'Every Experimental setting back to normal at once, as when the game starts: the world is worked out with the ordinary physics again. Settings in the other tabs stay.'],
  setReset: ['Back to defaults', 'Every setting back to how the game first came. Your molecules, saves and isotopes stay.'],
  // 3-D
  segFov3: ['Field of view', 'How wide the 3-D camera’s lens is. Narrow looks flatter and closer, like a long lens; wide shows strong perspective, with near atoms looming larger than far ones. 0 refits the box.'],
  segProj3: ['Projection', 'Perspective draws far things smaller, as the eye sees them. Orthographic draws everything at its true size whatever its depth, so the box’s parallel edges stay parallel: good for measuring and comparing shapes.'],
  segFog3: ['Depth fog', 'How much far atoms and bonds fade toward the background, a cue for which is in front. Off draws every atom in full colour.'],
  segBox3: ['Box', 'How the walls are drawn: the twelve edges with a faint grid on the far faces (when the grid is on in Lab → View), the edges alone, or nothing. The walls work the same either way.'],
  setDist3: ['Distance on hover', 'With the pointer over a particle, its label also tells how far it is from the camera, in ångströms (1.33.1).'],
  setAxes3: ['Axis marker', 'The small x, y and z arrows in the corner that show which way the world’s axes point from where you look.'],
  segLbl3: ['Labels in 3-D', 'Off draws no element symbols; On hover only on the atom under the mouse and the one inspected. Front atoms only puts symbols on atoms no nearer atom covers, which keeps a liquid readable; All atoms labels every atom big enough to carry one, hidden ones too. The same switch as Graphics → Labels and Lab → View → Labels (Off is Never there). Charge badges, the + or − on ions, follow Graphics → Charge badges.'],
  segOrbit3: ['Orbit speed', 'How far the view turns for a drag (right-drag, Alt+drag or two fingers).'],
  setOrbitInv: ['Invert orbit', 'Turns the view the other way for the same drag: as if you moved the camera rather than the box.'],
  segSpin3: ['Turntable', 'The view turns slowly about the vertical by itself, running or paused: one turn a minute, or one in 20 seconds. It holds still while you turn the view by hand.'],
  // Claude
  setApiKey: ['API key', 'A Claude API key from console.anthropic.com, for Ask Claude and Identify molecules where this page has no Claude access of its own. It stays in this browser and is sent only to api.anthropic.com.'],
  setApiModel: ['Model', 'Which Claude model answers. Leave it blank for the default.'],
  // Experimental
  segDtMax: ['Longest time step', 'Calm matter moves on in steps of 0.4 fs. Shorter steps keep the energy books a little more exact, at a cost where the steps are at their longest.'],
  setResBig: ['Resonance in large ring systems', 'Bond orders of large flat ring systems (graphene flakes, big polycyclic molecules) worked out exactly, instead of 1.5 for every six-membered ring past 40 atoms.'],
  setInc: ['Detailed nuclear collisions', 'A nucleon that strikes a nucleus is followed through it collision by collision (an intranuclear cascade), instead of the statistical model.'],
  segRc: ['Force reach', 'How far van der Waals and partial-charge forces reach. Longer keeps more of the pull between molecules, at a price.'],
  segQeq: ['Induced charges', 'Each molecule’s charges shift with the electric field around it, so water turns its dipole toward an ion or a field (charge equilibration).'],
  segPold: ['Polarizability by direction', 'With Induced charges on: each atom carries an induced dipole that follows the field with the polarizability its bonds have along and across them, instead of charge flowing along the bonds, so a molecule polarizes across its bonds too, as much as real ones do (benzene in its plane and out of it, N₂, CO₂).'], // (1.27)
  segPi: ['Quantum nuclei', 'Every atom becomes a ring of beads (path-integral molecular dynamics) that shows its zero-point spread, small dots over each atom when zoomed in. Light atoms spread most, and can tunnel.'],
  segPiRpc: ['Bead forces', 'Contracted works out the bonds and bends on every bead and the rest once at each ring’s centre (fast); Every bead works out the whole force field on every bead (exact).'],
  segBo: ['Bond orders', 'Stored keeps whole-number bonds that form and break as events. From the positions works out every bond’s order each step, drawn as thinner or thicker bonds that stretch and break smoothly. Quantum works out the electrons themselves (GFN1-xTB, or GFN2-xTB below): a proton shared between two waters shows half-bonds to both.'],
  segMetal: ['Metals', 'Pairs holds metal atoms together by a sum of pair bonds. Many-body gives each atom a bonding that grows as the square root of its neighbours (a tight-binding model fitted to each metal), so a lone pair is short and strong, an atom at a surface holds harder to each neighbour, and a vacancy costs less than the bonds it breaks. Oxygen and hydrogen atoms bond to it in the same model (1.26), fitted to measured oxides and hydrides, so a surface oxidizes in O₂; an ion near it feels its image; strongly bound alloys (Ni–Al, Cu–Au …) have constants fitted to their compounds. The body-centred metals (W, Mo, Cr, V, Nb, Ta, Fe, Na) bond with direction (1.26): how the neighbours are arranged around an atom counts too, so tungsten, molybdenum and chromium sheets take the rectangular pattern of a body-centred crystal\u2019s densest face.'], // (1.25; oxides, hydrides, ions and alloys 1.26; directional bonding 1.26)
  segXq: ['Quantum method', 'Which tight-binding quantum chemistry works out the electrons when Bond orders is Quantum. GFN1-xTB (normal) is closer to measured reaction barriers and lets hexazine fall apart; GFN2-xTB adds atomic dipoles and quadrupoles and the D4 dispersion, and is closer for breaking molecules into atoms. Both match the reference program to 10⁻¹¹ eV. g-xTB (2025, through the free program axtb in WebAssembly) is a newer method of the kind, far closer for breaking molecules into atoms (0.16 eV off on average, GFN2 1.76) and for barriers (0.27, GFN2 0.81), a little weak for water clusters, and keeps the electrons’ spins itself.'], // (1.26; g-xTB, 1.39.6)
  segXqs: ['Spins', 'Paired puts two electrons, one of each spin, in every orbital, as GFN-xTB was made. Polarized (normal since 1.26, once its books were exact) gives each spin its own orbitals (spin-polarized GFN-xTB): free atoms and radicals get the energy of their unpaired electrons, O₂ is a triplet, and a bond pulled apart ends as two radicals. Breaking molecules into atoms comes out 2.7 eV off on average with GFN1 (paired 6.6), 1.6 with GFN2 (4.6).'], // (1.26)
  segLps: ['Lone pairs', 'The 3-D lab only. There an oxygen with two single bonds or a nitrogen with three carries its partial charge on lone pairs pointing out at the tetrahedral directions, so hydrogen bonds form where they point and water makes a tetrahedral network. A flat world has no room for the directions out of its plane.'], // (1.26)
  segSigh: ['Halogen σ-holes', 'A chlorine, bromine or iodine bonded to carbon is positive on the far tip of its bond: a lone pair binds there, straight along the bond (a halogen bond). On puts a small positive point on each such halogen\u2019s axis.'], // (1.26)
  segPis: ['π-stacking', 'The 3-D lab only. There an aromatic ring carries its π electrons as charge above and below it, and two rings meet with a dispersion fitted to the benzene dimer, so they stack offset or edge to face. A flat world has no above or below.'], // (1.26)
  setWave: ['Electrons as waves', 'Each free electron becomes a wave packet with a size and a spin, drawn as a faint cloud (the electron force field, eFF), instead of a point.'],
  setRpPs: ['Positronium', 'A slow positron takes an electron and becomes positronium (Ps: an electron and a positron round each other, bound by 6.8 eV, twice hydrogen\u2019s size): from an atom when its energy is in the Ore gap (between the electron\u2019s binding less 6.8 eV and the binding), from a free electron when the two are slow. One in four is para-Ps, which lives 125 ps and gives two 511 keV γ rays back to back; three in four ortho-Ps, which would live 142 ns in vacuum and gives three γ rays sharing 1,022 keV, but in matter its positron meets a neighbour\u2019s electron within nanoseconds (pick-off: 1.8 ns in water), and O\u2082 turns its spin. Inspect shows its state and its expected life there. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept.'], // (1.27)
  setRpMu: ['Muonium as hydrogen', 'Muonium (a muon with an electron) is the lightest isotope of hydrogen: a ninth of its mass, bound by 13.54 eV (hydrogen 13.60), bonding by hydrogen\u2019s rules, so its isotope effects are large (Mu–Cl vibrates 2.9 times faster than H–Cl). The muon\u2019s spin precesses in a magnetic field, 135.5 MHz a tesla for a bare or bonded muon, 1.39 MHz a gauss for muonium; the positron of its decay comes out along the spin (1 + cos θ / 3 on average), so detectors round a sample see the precession (μSR). Inspect shows the spin; the particle view draws it. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept.'], // (1.27)
  setRpCpm: ['Charged particles in matter', 'A fast charged particle crossing matter loses its energy collision by collision, as in nature: mostly in small knocks, now and then in a hard one that sends an electron flying with up to the most a collision can give (a δ-ray, which ionizes in turn; 2.7 keV from a 5 MeV α, half its energy from an electron), so the loss over a thin layer has Landau\u2019s long tail instead of a fixed amount. On average it is Bethe\u2019s formula with each element\u2019s measured excitation energy: fast particles lose more than they did before (the relativistic rise the game\u2019s form lacked: in the flat game\u2019s water a 5 MeV α 1.6 times, its measured 89 keV a micrometre; slow ions as before). Electrons and positrons give off bremsstrahlung (photons with a 1/k spectrum) at the rate set by each material\u2019s radiation length (lead 5.6 mm, water 36 cm), so it overtakes the collisions above the critical energy (water 79 MeV, lead 8 MeV). γ rays above 1.022 MeV make an electron and a positron near a nucleus (or two electrons and a positron in an electron\u2019s field) at the measured cross sections, against Compton scattering at the Klein–Nishina rate: the pair flies forward and shares the energy unequally. In water or glass a particle faster than light there (c/n) gives off Cherenkov light on a cone: 41° in water, 47° in silica glass, 334 photons a centimetre in 300–600 nm, which screens see. What a nanometre box can\u2019t make real: a radiation length is centimetres, so at nature\u2019s rates a fast electron almost never radiates in the box, Cherenkov light is one photon in thousands of crossings, a shower (centimetres long) can\u2019t develop, and a minimum-ionizing particle mostly loses far less than its average (the rare hard collisions carry most of it); what is made leaves the box. γ rays meet atoms as often as the game\u2019s light always has (about 10⁷ times nature\u2019s). Off: as before (a smooth loss, bremsstrahlung by a rule of thumb, pairs back to back sharing evenly). Experimental: off again each time the game starts.'], // (1.27)
  segWaveF: ['Electrons as waves: blobs or full waves', 'Blobs: each packet a round Gaussian whose size changes (eFF). Full waves (the flat game): each free electron or positron with 0.15–300 eV, up to six, has its own wave function on a 128 × 128 grid (0.2 Å a cell), stepped in the atoms\u2019 field, so it spreads, bends round atoms, interferes with itself and tunnels; where it is found (an atom\u2019s core, a wall) it becomes a point there with the wave\u2019s energy.'],
  segCpmX: ['Matter depth', 'With Charged particles in matter on: its rare processes, bremsstrahlung and Cherenkov light, sped up by the factor chosen, as if the box were that much deeper, so that fast electrons radiate, their γ rays make pairs and a shower can start, and Cherenkov cones show in a box nanometres across. It speeds up only those rare processes: collisions, δ-rays and the energy loss stay at nature\u2019s rates, so a scaled shower is not nature\u2019s in its details: its critical energy (where radiating overtakes the collisions, water 79 MeV, lead 8 MeV) comes out lower by about the same factor, and its radiation length shorter. ×1 is nature. Experimental: back to ×1 each time the game starts.'], // (1.27 item 26)
  setRpExo: ['Exotic atoms', 'A slow μ⁻, π⁻, K⁻ or antiproton is caught by an atom into an orbit and cascades down, setting Auger electrons free and giving off the exotic atom\u2019s X-ray lines (muonic carbon 75 keV, muonic lead 5.9 MeV); then the muon decays or is captured at the rate measured for the element, a pion or kaon is absorbed by the nucleus (a star), an antiproton annihilates. A muonic atom is a real atom of the box, its electrons seeing one charge less (muonic carbon bonds as boron does); muonic hydrogen passes through atoms and hands its muon to a heavier one. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept. Since 1.27 a stopped K⁻ makes Σπ twice as often as Λπ, the Σ often turning into a Λ on a second nucleon, and hydrogen bound in water, methane and other hydrocarbons catches the particle at the measured, far smaller share than its Z gives.'], // (1.27)
  setRpRes: ['Resonance widths and heavy flavour', 'A resonance (ρ, ω, φ, K*, Δ, J/ψ, Υ) gets its own mass, drawn from the relativistic Breit–Wigner of its measured width (a ρ⁰ anywhere from 280 MeV up, 775 MeV at the peak, about 150 MeV wide at half height), and decays from that mass. A hadron collision above the charm threshold makes charm (D⁰, D⁺, D⁺s, Λc⁺) and bottom (B, B⁰s, Λb⁰), now and then a J/ψ or an Υ, at the measured share of the collisions (about 1 in 70 at 200 GeV, 1 in 9 at 7 TeV for charm). They live 0.2–1.6 ps: at their speed they fly micrometres to millimetres, far out of the box, unless decay is sped up. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept. Since 1.27 nucleus–nucleus collisions make charm and bottom by their nucleon–nucleon collisions, and e⁺e⁻ near the Z feels the beams\u2019 own radiation (the Z peak 30.5 nb, as measured, not 41.5) and makes W pairs with the W⁻ forward along the electron.'],
  setRpNuc: ['Nuclear spin, γ lines and neutron cross sections', 'Each nucleus has its measured spin and magnetic moment (¹H ½ and 2.79 μN): Inspect shows them, and in a magnetic field the spin precesses at the Larmor frequency (42.58 MHz per tesla for ¹H; Inspect\u2019s NMR pulse measures it). Nuclei left excited after a decay, capture or reaction give off their measured γ lines (⁶⁰Co: 1,173 and 1,332 keV; ¹³⁷Cs: 662 keV from ¹³⁷ᵐBa; capture on hydrogen 2,224 keV), with conversion electrons where large and isomers that wait their half-lives (⁹⁹ᵐTc 6 h). Neutrons react at their measured cross sections (1/v below about 1 eV, the big resonances): at true size (Ultra-realistic) the rates themselves, in the normal view what a hit does. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept.'],
  setRpPol: ['Photon polarization', 'Every photon carries its polarization, the direction its electric field swings across its path. In the flat game that is in the plane, across it (out of the screen), or between. The Light tool and lasers give polarized light (choose in the plane, across it, or unpolarized); lamps, atoms, hot walls and nuclei give unpolarized light; the two 511 keV γ rays of an electron and positron annihilating are polarized at right angles to each other. Compton scattering follows the Klein–Nishina formula: at low energies forward and back as much as sideways (1 + cos²θ), at MeV energies mostly forward, the scattered photon with E′ = E/(1 + (E/511 keV)(1 − cos θ)), and least along its polarization (none at 90° for light polarized in the plane, at low energies). Mirrors keep the polarization; a prism\u2019s faces reflect a few percent of the light by Fresnel\u2019s laws, and at Brewster\u2019s angle (58° for its glass) only light polarized across the plane; the Objects tool gets a polarizer (Malus\u2019s law, cos²). Inspect shows a photon\u2019s polarization. Not carried: circular polarization; the pair\u2019s quantum entanglement (each pair is a definite perpendicular pair here, which gives a weaker correlation between them than nature\u2019s). Experimental: off again each time the game starts. Since 1.27 the two photons of π⁰ → γγ and η → γγ are polarized at right angles too, and ⁶⁰Co\u2019s two γ rays (1,173 and 1,332 keV, with Nuclear spin, γ lines on) leave with their measured angular correlation, 1.17 times as likely back to back as at right angles.'], // (1.27)
  setRpRay: ['Rayleigh scattering', 'Light that cannot ionize is scattered by molecules and atoms, as their electrons swing with its field: blue light (400 nm) 9.4 times as often as red (700 nm), the reason the sky is blue. A molecule scatters as much as the square of its polarizability (benzene about 35 times nitrogen), forward and back twice as much as sideways, and light scattered at right angles comes out polarized. Shown made visible, about 1 photon in 100 a nitrogen molecule passed at 450 nm; with ultra-realistic mode the true rate, which in a box this small is almost never (a photon crosses about 80 km of air before it scatters).'], // (1.27)
  setRpBsm: ['Hypothetical particles in colliders', 'Proton beams above a few TeV can make a Z′ (6 TeV), leptoquarks (2 TeV, in pairs or one with a positron and the proton’s remnant) and microscopic black holes (12 TeV), from their predicted cross sections scaled to the beams’ energy. At their real rates (the ultra-realistic mode) that is about one collision in 10¹⁵: none in a session, as at the LHC, where none has been found. Otherwise they are made 10¹² times more often, and each is labelled so. An electron–positron collider makes a Z′ at its real rate when tuned to its mass (it would stand out), and leptoquark pairs above 4 TeV. Off: none, and nothing else changes.'],
  setRpExm: ['Unstable particles meet each other', 'Pions, kaons, muons, τ leptons, hyperons and the other unstable particles collide with each other in flight, not only with atoms and nuclei: a particle and its antiparticle annihilate (μ⁺μ⁻ as e⁺e⁻ does, π⁺π⁻ into mesons), two other hadrons above the threshold make new hadrons between them, and two charges turn each other. Within 0.35 Å of each other, as the game’s fast nuclei meet (true sizes with ultra-realistic mode: almost never). Two products of one collision never meet: they fly apart.'], // (1.27)
  setRpPwave: ['Photons as waves', 'Light is a wave as well as a stream of photons: each photon goes where the wave says, so the pattern builds up photon by photon. Through slits (a new object, offered with this on) it spreads in fringes, bright where the paths from the openings differ by whole wavelengths; an X-ray meeting a crystal is scattered where the waves from its atoms add up (Bragg’s law), a liquid into rings. At these sizes X-rays of a few keV show it; visible light’s wavelength (4,000–7,000 Å) is far larger than anything in the box, so it spreads from small openings without fringes, as it really would. The flat game only so far.'], // (1.27)
  setRpAq: ['Hydrated electrons', 'A free electron slowed below 1 eV in liquid water settles into a cavity the water molecules make round it: the hydrated electron, e⁻(aq), bound by about 1.7 eV, the blue of irradiated water (its band peaks at 720 nm). It moves by diffusion, drawn toward the ions near it as water screens their pull, and meets a cation (H₃O⁺, a metal ion) at 2.5 Å, where it is handed back and captured. Light near 720 nm is absorbed by it and warms the water; above 3.6 eV it sets the electron free.'],
  segXgrav: ['Gravity', 'Newton\u2019s attraction between every pair of masses with the real G, and the Earth\u2019s pull down the screen as a choice: 10⁻³⁶ of the Coulomb force between protons, nothing to see at its real strength.'],
  segXgk: ['Gravity\u2019s strength', 'Gravity boosted ×10²⁴ to ×10³⁶ so that it can be seen to work (marked as boosted).'],
  setXrad: ['Radiation from accelerating charges', 'A pushed or turned charge radiates (Larmor, Liénard): cyclotron and synchrotron light, an electron spiralling in a magnetic field, the energy taken from its motion and given off as photons.'],
  setXbi: ['Magnetic fields of moving charges', 'Each moving charge makes a magnetic field (Biot–Savart) felt by the others: parallel beams pull together. The flat game.'],
  segXspin: ['Atomic magnets', 'Atoms with unpaired electrons carry magnetic moments that precess and line up in fields, push and pull on each other, and (with exchange) make iron, cobalt and nickel magnetize themselves.'],
  segXnu: ['Neutrinos meet matter', 'Neutrinos scatter off electrons by their measured cross sections, boosted if you like so that it happens in a small box.'],
  setXlrq: ['Full-range partial charges', 'Partial charges felt at every distance, not only within the force reach.'],
  setXdisp: ['Three-body dispersion', 'The many-body part of the van der Waals attraction (Axilrod–Teller–Muto, from D3) added to the force field\u2019s pairs.'],
  setXnucl: ['Nucleons inside nuclei', 'Collisions of light nuclei worked out proton by proton and neutron by neutron, with an inset showing them.'],
};
/* Settings by mode (1.25, the owner: "since the numbers for 3d are very different, the settings menu should change based
   on which mode you're in ... There should also be 3d pictures in 3d mode"). While the world is 3-D (W.d3) the pane takes
   the 3-D lab's descriptions (SDESC3, STAB_DESC3) and costs (COSTS3), and its pictures ("key@3d", "key:value@3d" in
   SETSHOTS; where there is none, the flat picture marked "Picture from the flat game"); in the flat game only the flat ones (and the
   3-D tab's own pictures, as before). Notes under a row marked data-m="2d" or "3d" show in that mode only. A row that
   works in the flat game only (SMODE_ONLY) is not shown in the 3-D lab and carries a "2-D exclusive" tag in the flat game
   (1.31, item 71; it was dimmed there with a "2-D only" tag). A 3-D-only row (SMODE_ONLY '3d', and the 3-D tab with all its rows) is not shown in the flat game at all,
   and in the 3-D lab a 3-D-only row outside the 3-D tab carries a "3-D exclusive" tag (1.27.1). setModeSync switches it all when the mode changes (mode3dSync) and when
   Settings opens. */
const STAB_DESC3 = {
  gfx: ['Graphics', 'How atoms, labels, glows and trails look, in the 3-D lab as in the flat game; the 3-D tab has what is the 3-D view’s own (fog, the box, labels on the front atoms only). Point at a setting to see what it changes.'],
  ctl: ['Controls', 'In the 3-D lab the wheel moves the camera nearer or farther (Shift + wheel moves the placing plane), right-drag or Alt+drag turns the view, and W A S D, E and Q fly the camera: the 3-D tab sets how it turns. Zoom toward is for the flat game.'],
  exp: ['Experimental', 'More accurate physics, at a price in speed, and the ultra-realistic mode; all back to normal each time the game starts, except the Realistic particles that cost nothing (×1), which are kept. The costs shown here are the 3-D lab’s, measured in it (one thread, liquid water of 1,029 atoms unless it says otherwise; tools/accbench/bench-mode.js in the source): in space each atom has more neighbours, so some settings cost much more than in the flat game. Detailed nuclear collisions are for the flat game only. Always on in 3-D (no setting): single bonds resist twisting with their measured barriers (ethane 0.126 eV), +30% a step in a box of organic molecules.'],
};
const STAB_DESC2 = {
  d3: ['3-D', 'How the 3-D lab looks and turns: the camera’s lens and projection, fog with depth, the box, the axis marker, labels and a slow turntable; and the keys that fly the camera (W A S D, E and Q). They apply in the 3-D lab only (main menu → 3-D): set here, they are ready for it.'],
};
const SDESC3 = {
  segAtom: ['Atom size', 'True size draws atoms as big as they are, touching in a liquid. Smaller and Small shrink the balls so you can see into the box, past the near atoms to the far ones.'],
  segLabels: ['Labels', 'The element symbol on each atom: on every atom, only on the one under the mouse and the one inspected, or never. Which atoms carry one in depth (the front ones only, or all) is in the 3-D tab.'],
  segTrail: ['Particle trails', 'How long the paths of fast particles stay on screen: the last half second, 1.5 s or 4 s. In 3-D a trail keeps each point’s depth and fades with distance.'],
  segGl: ['Drawing engine', 'WebGL draws the atoms and bonds on the graphics card, lit as balls and rods, with a depth buffer. Canvas 2D draws everything on the processor, sorted far to near: much slower with thousands of atoms; use it only if WebGL misbehaves.'],
  segWheel: ['Wheel zoom', 'How far each notch of the mouse wheel moves the camera nearer or farther. Shift + wheel moves the plane things are placed on.'],
  segZoomTo: ['Zoom toward', 'The flat game only: there the wheel zooms toward the point under the mouse or the middle of the view. In the 3-D lab it moves the camera toward what it looks at.'],
  setInc: ['Detailed nuclear collisions', 'The flat game only: in the 3-D lab nucleons do not strike nuclei yet, so this changes nothing there. In the flat game a nucleon that strikes a nucleus is followed through it collision by collision (an intranuclear cascade).'],
  segDtMax: ['Longest time step', 'Calm matter moves on in steps of 0.4 fs. Shorter steps keep the energy books a little more exact; in the 3-D lab a step costs about the same whatever its length, so the cost follows the number of steps.'],
  segRc: ['Force reach', 'How far van der Waals and partial-charge forces reach. Longer keeps more of the pull between molecules; in space the partners within reach grow as the cube of the reach, so it costs much more than in the flat game.'],
  segQeq: ['Induced charges', 'Each molecule’s charges shift with the electric field around it, in all three directions, so water turns its dipole toward an ion or a field (charge equilibration).'],
  segPold: ['Polarizability by direction', 'With Induced charges on: each atom carries an induced dipole that follows the field with the polarizability its bonds have along and across them, instead of charge flowing along the bonds, so a molecule polarizes across its bonds too, as much as real ones do (benzene in its plane and out of it, N₂, CO₂).'], // (1.27)
  segPi: ['Quantum nuclei', 'Every atom becomes a ring of beads (path-integral molecular dynamics) spread in all three directions by its zero-point motion; in the 3-D lab the rings are drawn in depth round each atom when you are close enough (an ångström 30 pixels or more).'],
  segBo: ['Bond orders', 'Stored keeps whole-number bonds that form and break as events. From the positions works out every bond’s order each step, with the 3-D angles and the twist of double, aromatic and single bonds, drawn as thinner or thicker bonds. Quantum works out the electrons themselves (GFN1-xTB, or GFN2-xTB below) with the atoms free in all three directions.'],
  segMetal: ['Metals', 'Pairs holds metal atoms together by a sum of pair bonds. Many-body gives each atom a bonding that grows as the square root of its neighbours, fitted on a close-packed crystal: in the 3-D lab a crystal has its measured cohesive energy, spacing, stiffness and vacancy energy exactly (copper 3.49 eV, 2.56 Å, 137 GPa, 1.28 eV). O and H atoms bond to it in the same model (1.26): a fitted oxide or hydride crystal (Cu₂O, Al₂O₃, FeO, NaH …) has its measured heat of formation at its measured spacing; an ion near it feels its image; strongly bound alloys have constants fitted to a compound (NiAl, Cu₃Au …: Ni₃Al and CuAu then within 3%). The body-centred metals (W, Mo, Cr, V, Nb, Ta, Fe, Na) bond with direction (1.26), fitted on their body-centred cubic crystal: measured spacing and cohesive energy exactly, fcc and hcp above it (tungsten +0.47 and +0.57 eV an atom, iron +0.09 and +0.11), so they crystallize body-centred. The close-packed metals (Cu, Al, Ni, Ti, Mg … 25 with data) add a term in the band\u2019s shape (1.27: its fourth moment, from walks of four hops): their crystal keeps every value above, bcc lies its measured energy above it (copper +0.04 eV an atom, nickel +0.08; before, most lay up to 0.13 below), and the liquid stays where it was, so they still melt where they did.'],
  segXq: ['Quantum method', 'Which tight-binding quantum chemistry works out the electrons when Bond orders is Quantum, with the atoms free in all three directions. GFN1-xTB (normal) is closer to measured reaction barriers and lets hexazine fall apart; GFN2-xTB adds atomic dipoles and quadrupoles and the D4 dispersion, and puts puckered hexazine 1.7 eV below three N₂. g-xTB (2025, through the free program axtb in WebAssembly) is a newer method of the kind, far closer for breaking molecules into atoms (0.16 eV off on average, GFN2 1.76) and for barriers (0.27, GFN2 0.81), a little weak for water clusters, and keeps the electrons’ spins itself.'], // (1.26; g-xTB, 1.39.6)
  segXqs: ['Spins', 'Paired puts two electrons, one of each spin, in every orbital, as GFN-xTB was made. Polarized (normal since 1.26, once its books were exact) gives each spin its own orbitals (spin-polarized GFN-xTB), with the atoms free in all three directions: free atoms and radicals get the energy of their unpaired electrons, O₂ is a triplet, and a bond pulled apart ends as two radicals.'], // (1.26)
  segLps: ['Lone pairs', 'An oxygen with two single bonds (water, alcohols, ethers) or a nitrogen with three (ammonia, amines) carries its partial charge on lone pairs at the tetrahedral directions, as the TIP5P water model does: hydrogen bonds form where the lone pairs point, and water\u2019s neighbours sit at the corners of a tetrahedron.'], // (1.26)
  segSigh: ['Halogen σ-holes', 'A chlorine, bromine or iodine bonded to carbon is positive on the far tip of its bond: a lone pair binds there, straight along the bond (a halogen bond, C–X···N at 180°). On puts a small positive point on each such halogen\u2019s axis.'], // (1.26)
  segPis: ['π-stacking', 'An aromatic ring carries its π electrons as charge on points above and below it, and ring atoms of two aromatic molecules meet with a dispersion fitted to the benzene dimer: rings stack offset or edge to face, as benzene does, rather than face to face.'], // (1.26)
  setWave: ['Electrons as waves', 'Each free electron becomes a wave packet with a size and a spin (the electron force field, eFF), in three directions as eFF is made. In the 3-D lab the packets are drawn as points (their size is not drawn yet): the picture is the flat game’s.'],
  setRpPs: ['Positronium', 'A slow positron takes an electron and becomes positronium (Ps: an electron and a positron round each other, bound by 6.8 eV, twice hydrogen\u2019s size): from an atom when its energy is in the Ore gap (between the electron\u2019s binding less 6.8 eV and the binding), from a free electron when the two are slow. One in four is para-Ps, which lives 125 ps and gives two 511 keV γ rays back to back; three in four ortho-Ps, which would live 142 ns in vacuum and gives three γ rays sharing 1,022 keV, but in matter its positron meets a neighbour\u2019s electron within nanoseconds (pick-off: 1.8 ns in water), and O\u2082 turns its spin. Inspect shows its state and its expected life there. In all three directions (the three γ rays of ortho-Ps in a plane at any angle). On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept.'], // (1.27)
  setRpMu: ['Muonium as hydrogen', 'Muonium (a muon with an electron) is the lightest isotope of hydrogen: a ninth of its mass, bound by 13.54 eV (hydrogen 13.60), bonding by hydrogen\u2019s rules, so its isotope effects are large (Mu–Cl vibrates 2.9 times faster than H–Cl). The muon\u2019s spin precesses in a magnetic field, 135.5 MHz a tesla for a bare or bonded muon, 1.39 MHz a gauss for muonium; the positron of its decay comes out along the spin (1 + cos θ / 3 on average), so detectors round a sample see the precession (μSR). Inspect shows the spin; the particle view draws it. In 3-D the spin turns about the field\u2019s axis. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept.'], // (1.27)
  setRpCpm: ['Charged particles in matter', 'A fast charged particle crossing matter loses its energy collision by collision, as in nature: mostly in small knocks, now and then in a hard one that sends an electron flying with up to the most a collision can give (a δ-ray, which ionizes in turn; 2.7 keV from a 5 MeV α, half its energy from an electron), so the loss over a thin layer has Landau\u2019s long tail instead of a fixed amount. On average it is Bethe\u2019s formula with each element\u2019s measured excitation energy: fast particles lose more than they did before (the relativistic rise the game\u2019s form lacked: in 3-D water a 5 MeV α 3.3 times, a 1 MeV electron 8 times: the 3-D game\u2019s loss was 2–12 times low; slow ions as before). Electrons and positrons give off bremsstrahlung (photons with a 1/k spectrum) at the rate set by each material\u2019s radiation length (lead 5.6 mm, water 36 cm), so it overtakes the collisions above the critical energy (water 79 MeV, lead 8 MeV). γ rays above 1.022 MeV make an electron and a positron near a nucleus (or two electrons and a positron in an electron\u2019s field) at the measured cross sections, against Compton scattering at the Klein–Nishina rate: the pair flies forward and shares the energy unequally. In water or glass a particle faster than light there (c/n) gives off Cherenkov light on a cone: 41° in water, 47° in silica glass, 334 photons a centimetre in 300–600 nm, which detectors see. What a nanometre box can\u2019t make real: a radiation length is centimetres, so at nature\u2019s rates a fast electron almost never radiates in the box, Cherenkov light is one photon in thousands of crossings, a shower (centimetres long) can\u2019t develop, and a minimum-ionizing particle mostly loses far less than its average (the rare hard collisions carry most of it); what is made leaves the box. γ rays meet atoms as often as the game\u2019s light always has (about 10⁷ times nature\u2019s). In 3-D the same in all three directions (the cone around the particle\u2019s way). Off: as before (a smooth loss, no bremsstrahlung for fast electrons in 3-D, pairs back to back sharing evenly). Experimental: off again each time the game starts.'], // (1.27)
  segCpmX: ['Matter depth', 'As in the flat game, in all three directions: with Charged particles in matter on, bremsstrahlung and Cherenkov light sped up by the factor chosen, as if the box were that much deeper, so showers can start and Cherenkov cones show. Only those rare processes: collisions, δ-rays and the energy loss stay at nature\u2019s rates, so a scaled shower\u2019s details are off by the same factor (its critical energy that much lower, its radiation length that much shorter). ×1 is nature. Experimental: back to ×1 each time the game starts.'], // (1.27 item 26)
  setRpExo: ['Exotic atoms', 'A slow μ⁻, π⁻ or K⁻ is caught by an atom into an orbit and cascades down, in all three directions, setting Auger electrons free and giving off its X-ray lines; then the muon decays or is captured at the measured rate, a pion or kaon is absorbed by the nucleus. A muonic atom is a real atom of the box, its electrons seeing one charge less; muonic hydrogen passes through atoms and hands its muon to a heavier one. Antiprotons are caught too, by hydrogen as protonium, in both games. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept. Since 1.27 a stopped K⁻ makes Σπ twice as often as Λπ, the Σ often turning into a Λ on a second nucleon, and hydrogen bound in water, methane and other hydrocarbons catches the particle at the measured, far smaller share than its Z gives.'], // (1.27)
  setRpRes: ['Resonance widths and heavy flavour', 'As in the flat game, in all three directions: a resonance gets its own mass from its measured width, and hadron collisions above the charm threshold make charm and bottom hadrons at their measured share. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept. Since 1.27 nucleus–nucleus collisions make charm and bottom by their nucleon–nucleon collisions, and e⁺e⁻ near the Z feels the beams\u2019 own radiation (the Z peak 30.5 nb, as measured, not 41.5) and makes W pairs with the W⁻ forward along the electron.'],
  setRpNuc: ['Nuclear spin, γ lines and neutron cross sections', 'As in the flat game, in all three directions: nuclear spins and moments (Inspect, the Larmor precession in a field along the Lab\u2019s axis), measured γ lines and isomers, neutrons at their measured cross sections. On from the start since 1.39.3 (realistic, at no measurable cost); the choice is kept.'],
  setRpPol: ['Photon polarization', 'As in the flat game, in all three directions: photons carry a polarization at right angles to their path, the Light tool and lasers polarized (vertical, horizontal or unpolarized), the two γ rays of an e⁺e⁻ annihilation at right angles to each other, and Compton scattering by Klein–Nishina, the photon leaving least along its polarization. The placed optics (mirrors, prisms, the polarizer) are in the flat game only. Experimental: off again each time the game starts. Since 1.27 the two photons of π⁰ → γγ and η → γγ are polarized at right angles too, and ⁶⁰Co\u2019s two γ rays (1,173 and 1,332 keV, with Nuclear spin, γ lines on) leave with their measured angular correlation, 1.17 times as likely back to back as at right angles.'], // (1.27)
  setRpRay: ['Rayleigh scattering', 'As in the flat game, in all three directions: light that cannot ionize is scattered by molecules and atoms, blue 9.4 times as often as red, forward and back twice as much as sideways (1 + cos²θ), fully polarized at right angles. Each molecule scatters by its own polarizability tensor (polarizability by direction): a long or flat one (CO₂, benzene) depolarizes a little. Made visible; true with ultra-realistic mode (almost never).'], // (1.27)
  setRpBsm: ['Hypothetical particles in colliders', 'As in the flat game, in all three directions: a Z′, leptoquarks and microscopic black holes made in TeV proton collisions (10¹² times their real rate, labelled; real in the ultra-realistic mode) and the Z′ and leptoquark pairs in electron–positron collisions at their real rates.'],
  setRpExm: ['Unstable particles meet each other', 'As in the flat game, in all three directions: unstable particles in flight annihilate with their antiparticles and collide with other hadrons when their paths pass within 0.35 Å. Their charges do not turn each other in the 3-D lab yet (in the flat game they do).'], // (1.27)
  setRpPwave: ['Photons as waves', 'Built for the flat game so far: in the 3-D lab light stays a stream of photons (the slits are a flat-game object, and X-rays are not diffracted here yet).'], // (1.27)
  setRpAq: ['Hydrated electrons', 'As in the flat game, in all three directions.'],
  setUltra: ['Ultra-realistic mode', 'Decays at their real rates, unstable particles at their own lifetimes, and nuclei hit at their true size (a few femtometres: slow neutrons are still caught, fast particles almost never hit). Drawn at true sizes too: free electrons as points, a nucleus a dot inside its atom; zoom in on an atom and the camera goes in past its electron cloud to a few femtometres, where its nucleons and their quarks show. Experimental: off again each time the game starts.'],
};
const SMODE_ONLY = { segWaveF: '2d', setInc: '2d', segZoomTo: '2d', setRpPwave: '2d', segLps: '3d', segPis: '3d' }; // (Photons as waves: the flat game only, 1.31 item 71) // (and every row of the 3-D tab: '3d')
function setRowOnly(r) { const k = setRowKey(r), p = r.closest('.spane'); return SMODE_ONLY[k] || (p && p.dataset.stab === 'd3' ? '3d' : ''); }
/* The picture for a key (and a choice) in this mode: in 3-D its 3-D version first; in the flat game never a 3-D one. */
function setShotFor(key, opt) {
  const s = SETSHOTS, ks = (opt !== null && opt !== undefined ? [key + ':' + opt] : []).concat(key);
  const k = (W.d3 && ks.map(x => x + '@3d').find(x => s[x])) || ks.find(x => s[x]) || '';
  const row = document.querySelector(`#setModal [data-sk="${key}"]`), own3 = !!row && setRowOnly(row) === '3d';
  return { key: k, src: k ? s[k] : '', flat: !!k && !!W.d3 && !k.endsWith('@3d') && !own3 && !STAB_DESC[key] }; // (flat: a flat picture shown in the 3-D lab, marked)
}
function setModeSync() {
  const modal = $('setModal'); if (!modal) return;
  const d3 = !!W.d3, m = d3 ? '3d' : '2d';
  modal.classList.toggle('m3d', d3);
  const t = $('setMode'); if (t) { t.textContent = d3 ? '3-D lab' : '2-D game'; t.title = d3 ? 'Costs, descriptions and pictures for the 3-D lab' : 'Costs, descriptions and pictures for the flat game'; }
  for (const n of modal.querySelectorAll('[data-m]')) n.hidden = n.dataset.m !== m;
  for (const r of setRows()) {
    const only = setRowOnly(r), off = !!only && only !== m, host = r.matches('.srow') ? r.firstElementChild : r;
    // (1.31, item 71, the owner: "2d only settings should be 2-d exclusive and removed from 3d menu": a row for the other
    // mode is not shown at all, either way; a row for this mode only is tagged "2-D exclusive" or "3-D exclusive")
    const hide = off, p = r.closest('.spane'), excl = !!only && !off && !(p && p.dataset.stab === 'd3'); // (the 3-D tab's rows: the tab says it)
    r.classList.toggle('smode-hide', hide); // (the flat game does not show the 3-D lab's settings at all: the owner, 1.27.1)
    for (let n = r.nextElementSibling; n && n.matches('p.note:not(.sintro)'); n = n.nextElementSibling) n.classList.toggle('smode-hide', hide); // (and its notes)
    r.classList.toggle('smode-off', false);
    costTag(host, 'smo', excl ? (only === '2d' ? '2-D exclusive' : '3-D exclusive') : '', excl ? (only === '2d' ? 'Only in the flat game' : 'Only in the 3-D lab') : '');
  }
  const tb = modal.querySelector('.stabs [data-stab="d3"]'); if (tb) tb.hidden = !d3; // (the 3-D tab: in the 3-D lab only)
  if (!d3 && UI.stab === 'd3' && !modal.hidden && tb) setTabS('perf');
  syncCosts();
  const k = SPREV.key, o = SPREV.opt; SPREV.key = null; if (k) setPrevShow(k, o); // (the pane shown again in this mode)
}
const SPREV = { key: null, opt: null };
/* A row's key: its control's id (the first control with one), or "row" and its words for a row with no control. */
function setRowKey(row) {
  if (row.dataset.sk) return row.dataset.sk;
  const c = row.querySelector('.seg[id], input[id], button[id]') || row.querySelector('span[id]'); // (a control first: a row's own words may carry an id too)
  return (row.dataset.sk = c ? c.id : 'row' + row.textContent.trim().split(/\s+/)[0]);
}
function setRows() { return [...document.querySelectorAll('#setModal .spane > .srow, #setModal .spane > label.check')]; }
/* A button's own words (without its cost and realistic tags). */
const segLabel = (b) => (b.firstChild && b.firstChild.nodeType === 3 ? b.firstChild.textContent : b.textContent).trim();
function setPrevShow(key, opt) {
  if (SPREV.key === key && SPREV.opt === opt) return;
  SPREV.key = key; SPREV.opt = opt;
  for (const r of document.querySelectorAll('#setModal .sprev-on')) r.classList.remove('sprev-on');
  { const r = document.querySelector(`#setModal [data-sk="${key}"]`); if (r) r.classList.add('sprev-on'); }
  const img = $('setPrevImg'), ph = $('setPrevPh'), tab = (W.d3 ? STAB_DESC3[key] : STAB_DESC2[key]) || STAB_DESC[key], D = (W.d3 && SDESC3[key]) || SDESC[key] || null; // (this mode's words, 1.25)
  const shot = setShotFor(key, opt), src = shot.src;
  img.hidden = !src; ph.toggleAttribute('hidden', !!src); // (an SVG element has no hidden property: the attribute)
  if (src) { img.src = src; img.alt = 'What it looks like' + (shot.flat ? ' in the flat game: ' : ': ') + (D ? D[0] : key); } else img.removeAttribute('src');
  img.dataset.key = shot.key; // (which picture, for the checks)
  $('setPrevCap').hidden = !shot.flat;
  $('setPrev').classList.toggle('noimg', !src);
  if (tab) { $('setPrevT').textContent = tab[0]; $('setPrevD').innerHTML = `<p>${esc(tab[1])}</p>`; return; }
  const el = $(key), row = el ? el.closest('.srow, label.check') : document.querySelector(`#setModal [data-sk="${key}"]`);
  let h = `<p>${esc(D ? D[1] : '')}</p>`;
  if (el && el.classList.contains('seg')) { // the choices' own tooltips
    const tips = [...el.querySelectorAll('button')].filter(b => b.title && b.title !== NOT_3D).map(b => `<li><b>${esc(segLabel(b))}</b>: ${esc(b.title)}</li>`);
    if (tips.length) h += `<ul>${tips.join('')}</ul>`;
  }
  if (COSTS[key]) { // the cost tags, as the row shows them, with what each means
    const c = costOf(key), lab = (v) => { const b = el && el.querySelector(`[data-v="${v}"]`); return b ? segLabel(b) : String(v); };
    const items = c.o ? Object.entries(c.o).filter(([, a]) => a[0]).map(([v, a]) => `<li><span class="oc c${costLevel(a[0])}">${esc(a[0])}</span> <b>${esc(lab(v))}</b>${a[1] ? ': ' + esc(a[1]) : ''}</li>`)
      : [`<li><span class="oc c${costLevel(c.on[0])}">${esc('on ' + c.on[0])}</span> ${esc(c.on[1])}</li>`];
    h += `<h4>Cost: ${esc((COST_K[c.k] || c.k).toLowerCase())}${c.t ? ' (' + esc(c.t.toLowerCase()) + ')' : ''}</h4><ul class="sprev-cost">${items.join('')}</ul>`;
  }
  let nt = ''; // the row's description notes (.sdn): shown here only, beside the list; on a narrow screen they stay in the list and not here (1.25)
  for (let n = row && row.nextElementSibling; n && n.classList.contains('note'); n = n.nextElementSibling) if (n.classList.contains('sdn') && !n.hidden && n.textContent.trim()) nt += `<p class="note">${esc(n.textContent.trim())}</p>`;
  if (nt) h += `<div class="sprev-notes">${nt}</div>`;
  $('setPrevT').textContent = D ? D[0] : (row ? row.textContent.trim().slice(0, 40) : key);
  $('setPrevD').innerHTML = h; $('setPrevD').scrollTop = 0;
}
function setPrevFrom(t) {
  const row = t && t.closest && t.closest('#setModal .spane > .srow, #setModal .spane > label.check'); if (!row) return;
  const b = t.closest('.seg button');
  setPrevShow(setRowKey(row), b ? b.dataset.v : null);
}
function setPrevInit() {
  for (const r of setRows()) { // (a row's notes are descriptions (.sdn), shown in the preview pane only, but its live readouts (aria-live: priority, threads, the speed test, rewind's use) stay under it; the owner: "it repeats the description in the settings menu, but it's supposed to be in the sidebar only", 1.25)
    setRowKey(r);
    for (let n = r.nextElementSibling; n && n.classList.contains('note'); n = n.nextElementSibling) if (!n.hasAttribute('aria-live')) n.classList.add('sdn');
  }
  const box = document.querySelector('#setModal .sbox');
  box.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') setPrevFrom(e.target); });
  box.addEventListener('pointerdown', (e) => setPrevFrom(e.target)); // (a tap on touch)
  box.addEventListener('focusin', (e) => setPrevFrom(e.target));
}
function openSettings(tab) { $('setModal').hidden = false; setModeSync(); if (tab) setTabS(tab); else setPrevShow(UI.stab || 'perf', null); syncSettings(); showModal('setModal'); }
/* A Settings picture enlarged (asked for by the owner, 1.23.2): a click, a tap, Enter or Space on the preview opens it
   over the page, fitted to the window (aspect kept, 16 px clear), over a dark backdrop. It grows out of the preview:
   the picture is laid out at its large place and size and starts transformed back onto the thumbnail, then the
   transform eases away (0.22 s, ease-out) while the backdrop darkens; closing runs it back into the thumbnail. With
   Settings → Display → animations off or the system's reduced motion (MO.on false) it opens and closes at once. Once
   open: the wheel or a pinch zooms about the pointer (1–6×), a drag pans; a click without a drag, Esc or × closes,
   and the focus goes back to the preview. */
const SHOT = { open: false, base: null, z: 1, px: 0, py: 0, drag: null, pts: new Map(), pinch: null, t: 0 };
function shotRect(el) { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
function shotApply() {
  const b = SHOT.base, im = $('shotBoxImg'); if (!b) return;
  im.style.transform = `translate(${b.x + SHOT.px}px, ${b.y + SHOT.py}px) scale(${SHOT.z})`;
  $('shotBox').classList.toggle('zoomed', SHOT.z > 1.001);
}
function shotFrom(r) { // (the transform that lays the large picture over the rect r, the thumbnail's)
  const b = SHOT.base; return `translate(${r.x}px, ${r.y}px) scale(${r.w / b.w}, ${r.h / b.h})`;
}
function shotOpen() {
  const th = $('setPrevImg'); if (th.hidden || !th.src) return;
  const box = $('shotBox'), im = $('shotBoxImg'), anim = MO.on;
  const nw = th.naturalWidth || 1280, nh = th.naturalHeight || 720, vw = innerWidth, vh = innerHeight, m = vw < 520 ? 8 : 16;
  const k = Math.min((vw - 2 * m) / nw, (vh - 2 * m - 26) / nh), w = nw * k, h = nh * k; // (fit to the window, larger than its pixels if need be)
  SHOT.base = { x: (vw - w) / 2, y: (vh - h - 26) / 2, w, h }; SHOT.z = 1; SHOT.px = SHOT.py = 0; SHOT.open = true; SHOT.t = performance.now();
  im.src = th.src; im.alt = th.alt; im.style.width = w + 'px'; im.style.height = h + 'px';
  box.classList.remove('anim', 'on', 'zoomed'); box.hidden = false;
  if (anim) { im.style.transform = shotFrom(shotRect(th)); void im.offsetWidth; box.classList.add('anim'); }
  box.classList.add('on'); shotApply();
  $('shotBoxX').focus();
}
function shotClose() {
  if (!SHOT.open) return; SHOT.open = false;
  const box = $('shotBox'), im = $('shotBoxImg'), th = $('setPrevImg');
  const done = () => { if (!SHOT.open) { box.hidden = true; box.classList.remove('anim', 'on', 'zoomed', 'panning'); } };
  if (MO.on && !th.hidden && th.offsetWidth) { box.classList.add('anim'); box.classList.remove('on'); im.style.transform = shotFrom(shotRect(th)); setTimeout(done, 240); }
  else done();
  if (!th.hidden) th.focus();
}
function shotZoom(f, cx, cy) {
  const z0 = SHOT.z, z = clamp(z0 * f, 1, 6), b = SHOT.base; if (z === z0) return;
  const ox = b.x + SHOT.px, oy = b.y + SHOT.py; // (the point under (cx, cy) stays put)
  SHOT.px = cx - (cx - ox) * z / z0 - b.x; SHOT.py = cy - (cy - oy) * z / z0 - b.y; SHOT.z = z;
  if (z <= 1.001) { SHOT.z = 1; SHOT.px = SHOT.py = 0; }
  $('shotBox').classList.remove('anim'); shotApply();
}
function shotInit() {
  const box = $('shotBox'), th = $('setPrevImg');
  th.addEventListener('click', shotOpen);
  th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); shotOpen(); } });
  $('shotBoxX').addEventListener('click', (e) => { e.stopPropagation(); shotClose(); });
  box.addEventListener('wheel', (e) => { e.preventDefault(); shotZoom(Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY); }, { passive: false });
  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#shotBoxX')) return;
    SHOT.pts.set(e.pointerId, [e.clientX, e.clientY]); try { box.setPointerCapture(e.pointerId); } catch (err) { /* (not capturable) */ }
    if (SHOT.pts.size === 2) { const [a, c] = [...SHOT.pts.values()]; SHOT.pinch = { d: Math.hypot(a[0] - c[0], a[1] - c[1]) }; SHOT.drag = null; }
    else SHOT.drag = { x: e.clientX, y: e.clientY, px: SHOT.px, py: SHOT.py, moved: false };
  });
  box.addEventListener('pointermove', (e) => {
    if (!SHOT.pts.has(e.pointerId)) return; SHOT.pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (SHOT.pinch && SHOT.pts.size === 2) { const [a, c] = [...SHOT.pts.values()], d = Math.hypot(a[0] - c[0], a[1] - c[1]); shotZoom(d / Math.max(1, SHOT.pinch.d), (a[0] + c[0]) / 2, (a[1] + c[1]) / 2); SHOT.pinch.d = d; return; }
    const g = SHOT.drag; if (!g) return;
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 4) g.moved = true;
    if (g.moved && SHOT.z > 1) { SHOT.px = g.px + e.clientX - g.x; SHOT.py = g.py + e.clientY - g.y; box.classList.add('panning'); box.classList.remove('anim'); shotApply(); }
  });
  const up = (e) => {
    const was = SHOT.pts.has(e.pointerId); SHOT.pts.delete(e.pointerId); box.classList.remove('panning');
    if (SHOT.pinch) { if (!SHOT.pts.size) SHOT.pinch = null; SHOT.drag = null; return; }
    const g = SHOT.drag; SHOT.drag = null;
    if (was && g && !g.moved && e.type === 'pointerup' && performance.now() - SHOT.t > 120) shotClose(); // (a click without a drag closes)
  };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  window.addEventListener('resize', () => { if (SHOT.open) { const z = SHOT.z; SHOT.open = false; box.hidden = true; shotOpen(); if (z > 1) shotZoom(z, innerWidth / 2, innerHeight / 2); } });
}
/* (1.32, item 80, the owner: yes to "search in Settings") One box above the tabs: typed words show the matching rows
   from every tab (a row's name, its buttons, its notes and help text), each tab's matches under its name, the rest
   hidden; empty again (or Esc), the tabs come back as they were. A row the mode hides stays hidden. */
function setFindRun() {
  const q = $('setFind').value.trim().toLowerCase(), dlg = $('setModal').querySelector('.sdialog');
  for (const el of document.querySelectorAll('#setModal .sf-hide')) el.classList.remove('sf-hide');
  for (const el of document.querySelectorAll('#setModal .sf-tab')) el.remove();
  if (!q) { dlg.classList.remove('sfinding'); $('setFindN').textContent = ''; setTabS(UI.stab || 'perf'); return; }
  dlg.classList.add('sfinding');
  const words = q.split(/\s+/), tabs = {}; for (const b of document.querySelectorAll('.stabs [data-stab]')) tabs[b.dataset.stab] = b.textContent.trim();
  let n = 0;
  for (const pane of document.querySelectorAll('#setModal .spane')) {
    const kids = [...pane.querySelectorAll('.srow, label.check, .rp-all, p.note, h3, h4')].filter(el => !(el.parentElement.closest('.srow, label.check') && pane.contains(el.parentElement.closest('.srow, label.check')))); let hits = 0, lastShown = false;
    for (const el of kids) {
      if (el.classList.contains('smode-hide')) continue;
      const isNote = el.matches('p.note:not(.sintro)');
      if (isNote) { if (!lastShown) el.classList.add('sf-hide'); continue; } // (a note goes with its row)
      let t = (el.textContent + ' ' + [...el.querySelectorAll('[title],[aria-label]')].map(x => (x.title || '') + ' ' + (x.getAttribute('aria-label') || '')).join(' '));
      for (let nx = el.nextElementSibling; nx && nx.matches('p.note:not(.sintro)'); nx = nx.nextElementSibling) t += ' ' + nx.textContent;
      const sk = el.dataset.sk || (el.querySelector('[data-sk]') || { dataset: {} }).dataset.sk, D = sk && ((W.d3 && SDESC3[sk]) || SDESC[sk]); if (D) t += ' ' + (typeof D === 'string' ? D : JSON.stringify(D)).replace(/<[^>]+>/g, ' '); // (and its description in the preview pane)
      t = t.toLowerCase();
      lastShown = !el.matches('h3, h4, p.sintro') && words.every(w => t.includes(w));
      if (!lastShown) el.classList.add('sf-hide'); else hits++;
    }
    pane.hidden = !hits; n += hits;
    if (hits) { const h = document.createElement('div'); h.className = 'sf-tab'; h.textContent = tabs[pane.dataset.stab] || pane.dataset.stab; pane.prepend(h); }
  }
  $('setFindN').textContent = n ? `${n} setting${n === 1 ? '' : 's'}` : 'No setting matches';
}
/* Which settings each tab shows, found once by trying: each setting changed in turn, the tab whose controls then show
   something else is its tab (the controls are written from SET by syncSettings; nothing is applied meanwhile). */
const SDEF_SKIP = new Set(['apiKey', 'apiModel', 'win']), SDEF_TABS = ['perf', 'gfx', 'disp', 'ctl', 'gen', 'd3'];
function setTabKeys() {
  if (UI.setTabKeys) return UI.setTabKeys;
  const sig = (pane) => [...pane.querySelectorAll('input, select, .seg button')].map(e => e.type === 'checkbox' ? (e.checked ? 1 : 0) : e.tagName === 'BUTTON' ? e.getAttribute('aria-pressed') : e.value).join('|');
  const panes = SDEF_TABS.map(t => [t, document.querySelector(`#setModal .spane[data-stab="${t}"]`)]).filter(x => x[1]);
  const base = {}; syncSettings(); for (const [t, p] of panes) base[t] = sig(p);
  const out = {}; for (const [t] of panes) out[t] = [];
  const save = { ...SET };
  for (const k of Object.keys(SET_DEF)) {
    if (SDEF_SKIP.has(k) || SET_EXP.includes(k)) continue;
    const v = SET[k], alt = v !== SET_DEF[k] ? SET_DEF[k] : typeof v === 'boolean' ? !v : typeof v === 'number' ? v * 2 + 1 : v === 'x' ? 'y' : 'x';
    SET[k] = alt; try { syncSettings(); } catch (e) {}
    for (const [t, p] of panes) if (sig(p) !== base[t]) out[t].push(k);
    SET[k] = v;
  }
  Object.assign(SET, save); syncSettings();
  return (UI.setTabKeys = out);
}
/* (1.32, item 84) "Back to defaults" at the foot of each tab: that tab's settings only back as they start (SET_DEF),
   the others left; an undo for 8 s puts them back as they were. */
function setTabDefaults(tab) {
  const pane = document.querySelector(`#setModal .spane[data-stab="${tab}"]`); if (!pane) return;
  const keys = setTabKeys()[tab] || [];
  const before = {}; for (const k of keys) before[k] = SET[k];
  const put = (src) => { for (const k of keys) SET[k] = src[k]; store('settings', JSON.stringify(SET)); applySettings(); syncSettings(); buildToolOpts(); syncLab(); updateReadouts(); };
  put(SET_DEF);
  const b = pane.querySelector('.sdef button'); if (!b) return;
  const note = pane.querySelector('.sdef .sdefn'); note.innerHTML = `${keys.length} back to defaults. <button class="btn small" type="button">Undo</button>`;
  note.querySelector('button').onclick = () => { put(before); note.textContent = 'Put back as they were.'; };
  clearTimeout(UI.sdefT); UI.sdefT = setTimeout(() => { note.textContent = ''; }, 8000);
}
function setTabS(k) {
  UI.stab = k;
  for (const b of document.querySelectorAll('.stabs [data-stab]')) { b.setAttribute('aria-selected', String(b.dataset.stab === k)); if (b.dataset.stab === k && b.offsetParent) { const s = b.parentElement, l = b.offsetLeft, r = l + b.offsetWidth; if (l < s.scrollLeft || r > s.scrollLeft + s.clientWidth) s.scrollLeft = l - 30; } } // (the chosen tab in view, 1.33.2)
  for (const p of document.querySelectorAll('.spane')) p.hidden = p.dataset.stab !== k;
  setPrevShow(k, null); // (a new tab: its overview in the preview pane)
}
/* A button that does its work on a second press (within 3 s): for deleting what cannot be brought back. */
function twoPress(b, fn) {
  if (b.dataset.armed) { delete b.dataset.armed; b.textContent = b.dataset.label; fn(); return; }
  b.dataset.label = b.textContent; b.dataset.armed = '1'; b.textContent = 'Press again';
  setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; b.textContent = b.dataset.label; } }, 3000);
}
function settingsInit() {
  settingsLoad(); applySettings();
  $('bSettings').onclick = () => openSettings();
  $('bShot').onclick = (e) => shotMenu(e.currentTarget);
  $('setClose').onclick = () => hideModal('setModal');
  shotInit(); // (the preview picture enlarged on a click, 1.23.2)
  bindSeg('segMax', (v) => setSetting('maxParts', +v));
  if (AF_BIG) { for (const b of document.querySelectorAll('#segMax [data-big]')) b.hidden = false; $('bigNote').hidden = false; } // (item 127: the desktop app's larger limits)
  bindSeg('segRes', (v) => setSetting('res', v));
  bindSeg('segBudget', (v) => setSetting('budget', +v));
  $('setPrio').addEventListener('input', (e) => { $('setPrioV').textContent = PRIO_NAME[+e.target.value]; });
  $('setPrio').addEventListener('change', (e) => setSetting('prio', +e.target.value));
  $('setPrioAuto').addEventListener('change', (e) => { setSetting('prioAuto', !!e.target.checked); UI.prioAuto = SET.prio || 0; UI.prioWant = -1; syncPrio(); });
  bindSeg('segThreads', (v) => setSetting('threads', v));
  bindSeg('segGl', (v) => setSetting('gl', v));
  bindSeg('segSpec', (v) => { _specView = v; drawSpec(); });
  $('dMade').addEventListener('click', madeClick); bindSeg('segMap', (v) => { UI.mapView = v; UI.mapVer = -1; drawChainMap(); });
  $('chMap').addEventListener('mousemove', mapHover); $('chMap').addEventListener('mouseleave', () => { UI.mapHov = null; UI.mapVer = -1; drawChainMap(); });
  $('bSpecClear').onclick = (e) => { const on = !(_specFrom > -Infinity); _specFrom = on ? W.rt : -Infinity; e.currentTarget.textContent = on ? 'Last 10 s' : 'Clear'; e.currentTarget.title = on ? 'Back to the light of the last 10 seconds' : 'Start counting again, and keep counting'; drawSpec(); };
  bindSeg('segDtMax', (v) => setSetting('dtMax', +v)); bindSeg('segRc', (v) => setSetting('rc', +v)); bindSeg('segQeq', (v) => setSetting('qeq', +v)); bindSeg('segPi', (v) => setSetting('pi', +v)); bindSeg('segPiRpc', (v) => setSetting('piRpc', +v)); bindSeg('segBo', (v) => setSetting('bo', +v)); $('setWave').onchange = (e) => setSetting('wave', e.target.checked ? 1 : 0); $('setResBig').onchange = (e) => setSetting('resBig', e.target.checked); $('setInc').onchange = (e) => setSetting('inc', e.target.checked); // (electrons as waves: a switch since 1.27.1)
  bindSeg('segMetal', (v) => setSetting('metal', +v)); // (1.25)
  bindSeg('segXq', (v) => setSetting('xq', +v)); // (1.26)
  if (typeof WebAssembly === 'undefined' || typeof GXTB_WASM_B64 !== 'string' || !GXTB_WASM_B64) { const b = document.querySelector('#segXq [data-v="6"]'); if (b) { b.disabled = true; b.title = 'g-xTB needs WebAssembly, which this browser does not offer'; } } // (item 122)
  bindSeg('segXqs', (v) => setSetting('xqs', +v)); // (1.26)
  bindSeg('segLps', (v) => setSetting('lps', +v)); bindSeg('segSigh', (v) => setSetting('sigh', +v)); bindSeg('segPis', (v) => setSetting('pis', +v)); // (1.26)
  bindSeg('segPold', (v) => setSetting('pold', +v)); // (1.27)
  bindSeg('segTrail', (v) => setSetting('trail', +v)); bindSeg('segTrailClock', (v) => setSetting('trailClock', v));
  $('setBench').onclick = () => benchStart();
  $('benchPause').onclick = () => benchAsk('pause'); $('benchStop').onclick = () => benchAsk('stop');
  $('benchCopy').onclick = () => benchCopy('benchNote'); $('benchClose').onclick = () => hideModal('benchModal');
  $('setBenchCopy').onclick = () => benchCopy('setBenchNote');
  for (const ev of ['keydown', 'keyup', 'keypress', 'wheel', 'pointerdown', 'mousedown', 'dblclick', 'contextmenu', 'touchstart']) window.addEventListener(ev, benchGuard, { capture: true, passive: false });
  bindSeg('segTheme', (v) => setSetting('theme', v));
  bindSeg('segWin', (v) => setWindowMode(v));
  for (const b of document.querySelectorAll('.stabs [data-stab]')) b.onclick = () => setTabS(b.dataset.stab);
  bindSeg('segFpsCap', (v) => setSetting('fpsCap', +v));
  bindSeg('segAtom', (v) => setSetting('atomScale', +v));
  bindSeg('segLabels', (v) => { R.view.labels = v !== 'never'; viewFlagsSave(); if (v !== 'never') SET.labels = v; setSetting('labels', SET.labels); const c = document.querySelector('[data-view="labels"]'); if (c) c.checked = R.view.labels; });
  bindSeg('segBadges', (v) => setSetting('badges', v)); bindSeg('segCaps', (v) => setSetting('caps', v)); // (1.33.2)
  $('setLightSlow').onchange = (e) => setSetting('lightSlow', e.target.checked); // (1.33.3)
  $('setFlash').onchange = (e) => setSetting('flashLow', e.target.checked);
  $('setCvd').onchange = (e) => setSetting('cvd', e.target.checked);
  bindSeg('segUi', (v) => setSetting('ui', +v));
  bindSeg('segSide', (v) => setSetting('side', v));
  $('setPwReset').onclick = () => setSetting('pw', 356);
  bindSeg('segWheel', (v) => setSetting('wheel', +v));
  bindSeg('segZoomTo', (v) => setSetting('zoomTo', v));
  $('setKeepOpt').onchange = (e) => { setSetting('keepOpt', e.target.checked); optSave(); };
  $('setPauseBlur').onchange = (e) => setSetting('pauseBlur', e.target.checked);
  $('setWake').onchange = (e) => { setSetting('wake', e.target.checked); wakeTick(); };
  $('setStartPaused').onchange = (e) => setSetting('startPaused', e.target.checked);
  $('setKeys').onclick = () => openKeys();
  bindSeg('segStart', (v) => setSetting('start', v));
  $('setRew').onchange = (e) => { setSetting('rewOn', e.target.checked); if (!e.target.checked) rewClear(); };
  bindSeg('segRewSpan', (v) => { setSetting('rewSpan', +v); rewTrim(); });
  bindSeg('segRewEvery', (v) => setSetting('rewEvery', +v));
  bindSeg('segRewMem', (v) => { setSetting('rewMem', +v); rewTrim(); });
  $('setTour').onclick = () => { hideModal('setModal'); tourStart(); };
  $('setAutosave').onchange = (e) => { setSetting('autosave', e.target.checked); if (!e.target.checked) store('autosave', ''); };
  bindSeg('segEUnit', (v) => { setSetting('eunit', v); updatePanel(); });
  bindSeg('segLUnit', (v) => { setSetting('lunit', v); updatePanel(); });
  bindSeg('segMUnit', (v) => { setSetting('munit', v); M_UNIT = v; updatePanel(); renderInspect(); }); // (1.39.1 item 106)
  bindSeg('segCursor', (v) => { setSetting('cursor', v); dmPoke(); });
  $('setChamber').onchange = (e) => setChamberOnly(e.target.checked);
  bindSeg('segTUnit', (v) => setSetting('tunit', v));
  $('setFx').onchange = (e) => setSetting('effects', e.target.checked);
  $('setTips').onchange = (e) => { setSetting('tips', e.target.checked); if (e.target.checked && $('hintText').innerHTML && !UI.menu) { $('hint').hidden = false; hintFit(); } }; // (turned back on: this setup's tip shows again now, not at the next setup, 1.26 settings audit)
  $('setFps').onchange = (e) => setSetting('fps', e.target.checked);
  $('setUltra').onchange = (e) => setSetting('ultra', e.target.checked);
  $('setRpExo').onchange = (e) => setSetting('rpExo', e.target.checked); // (1.27)
  $('setRpPs').onchange = (e) => setSetting('rpPs', e.target.checked); $('setRpMu').onchange = (e) => setSetting('rpMu', e.target.checked); $('setRpCpm').onchange = (e) => setSetting('rpCpm', e.target.checked); // (1.27)
  bindSeg('segWaveF', (v) => setSetting('waveF', v)); // (1.32 item 76)
  bindSeg('segCpmX', (v) => setSetting('cpmX', +v)); // (Matter depth, 1.27 item 26)
  $('setRpRes').onchange = (e) => setSetting('rpRes', e.target.checked); $('setRpNuc').onchange = (e) => setSetting('rpNuc', e.target.checked); // (1.27)
  $('setRpPol').onchange = (e) => { setSetting('rpPol', e.target.checked); if (UI.tool === 'light' || UI.tool === 'objects') buildToolOpts(); }; // (1.27: the Light tool's polarization and the polarizer show with it)
  $('setRpRay').onchange = (e) => setSetting('rpRay', e.target.checked); // (1.27)
  $('setRpBsm').onchange = (e) => setSetting('rpBsm', e.target.checked); // (1.39.3)
  $('setRpExm').onchange = (e) => setSetting('rpExm', e.target.checked); // (1.27)
  $('setRpPwave').onchange = (e) => { setSetting('rpPwave', e.target.checked); if (UI.tool === 'objects') buildToolOpts(); }; // (1.27: the slits show with it)
  $('setRpAq').onchange = (e) => setSetting('rpAq', e.target.checked); // (1.29)
  bindSeg('segXgrav', (v) => setSetting('xgrav', +v)); bindSeg('segXgk', (v) => setSetting('xgk', +v)); bindSeg('segXspin', (v) => setSetting('xspin', +v)); bindSeg('segXnu', (v) => setSetting('xnu', +v)); // (1.34)
  for (const k of ['xrad', 'xbi', 'xlrq', 'xdisp', 'xnucl']) $('set' + k[0].toUpperCase() + k.slice(1)).onchange = (e) => setSetting(k, e.target.checked); // (1.34)
  $('rpAllOn').onclick = () => rpAllSet(true); $('rpAllOff').onclick = () => rpAllSet(false); // (1.31 item 75)
  $('setFind').addEventListener('input', setFindRun); // (1.32 item 80)
  $('setFind').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && $('setFind').value) { e.preventDefault(); $('setFind').value = ''; setFindRun(); } });
  for (const t of SDEF_TABS) { const pane = document.querySelector(`#setModal .spane[data-stab="${t}"]`); if (!pane || pane.querySelector('.sdef')) continue; // (1.32 item 84)
    const d = document.createElement('div'); d.className = 'srow sdef'; d.innerHTML = '<span>This tab</span><span><button class="btn small" type="button" title="Put only this tab\'s settings back as they start">Back to defaults</button> <span class="sdefn note" aria-live="polite"></span></span>';
    d.querySelector('button').onclick = () => setTabDefaults(t); pane.appendChild(d); }
  $('setMotion').onchange = (e) => setSetting('motion', e.target.checked);
  $('setSlow').onchange = (e) => { W.slowmo = e.target.checked; store('slowmo', W.slowmo ? '1' : '0'); syncLab(); };
  const keyIn = $('setApiKey'), modelIn = $('setApiModel');
  const apiChanged = () => { const k = keyIn.value.trim(), m = modelIn.value.trim(); if (k === (SET.apiKey || '') && m === (SET.apiModel || '')) return; SET.apiKey = k; SET.apiModel = m; store('settings', JSON.stringify(SET)); aiInit(); syncSettings(); log('tool', k ? 'Claude API key set: Ask Claude and Identify molecules can ask Claude here' : 'Claude API key removed'); };
  keyIn.addEventListener('change', apiChanged); modelIn.addEventListener('change', apiChanged);
  keyIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apiChanged(); } e.stopPropagation(); }); modelIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apiChanged(); } e.stopPropagation(); });
  $('setExport').onclick = () => exportLibrary(); $('setImport').onclick = () => importLibrary();
  $('setDelMols').onclick = (e) => twoPress(e.currentTarget, () => { for (const k of Object.keys(MOLECULES)) if (MOLECULES[k].mine) myMolRemove(k); log('tool', 'My molecules deleted'); syncSettings(); });
  $('setDelIsos').onclick = (e) => twoPress(e.currentTarget, () => { MYISO.length = 0; myIsoStore(); buildToolOpts(); log('tool', 'Saved isotopes deleted'); syncSettings(); });
  bindSeg('segFov3', (v) => setSetting('fov3', +v)); bindSeg('segProj3', (v) => setSetting('proj3', v)); bindSeg('segFog3', (v) => setSetting('fog3', v)); bindSeg('segBox3', (v) => setSetting('box3', v)); bindSeg('segLbl3', (v) => { // (Off and On hover too, kept with Graphics → Labels and the view menu's Labels; the owner: "add a setting to remove labels in 3d because ... 10 bajillion letters is overstimulating", 1.25)
    R.view.labels = v !== 'off'; viewFlagsSave(); if (v === 'front' || v === 'all') { SET.lbl3 = v; SET.labels = 'always'; } else if (v === 'hover') SET.labels = 'hover';
    setSetting('labels', SET.labels); const c = document.querySelector('[data-view="labels"]'); if (c) c.checked = R.view.labels; });
  bindSeg('segOrbit3', (v) => setSetting('orbit3', +v)); bindSeg('segSpin3', (v) => setSetting('spin3', +v)); $('setAxes3').onchange = (e) => setSetting('axes3', e.target.checked); $('setDist3').onchange = (e) => setSetting('dist3', e.target.checked); $('setOrbitInv').onchange = (e) => setSetting('orbitInv', e.target.checked);
  setPrevInit();
  $('setExpReset').onclick = () => expResetAll();
  $('setReal').onchange = (e) => realSet(e.target.checked); // (1.39.6)
  $('setReset').onclick = () => { Object.assign(SET, SET_DEF); store('settings', JSON.stringify(SET)); applySettings(); syncSettings(); buildToolOpts(); syncLab(); updateReadouts(); };
}

/* ------------------------------------------------------------------ quick menu
   A right-click in the chamber that does not drag (a right-drag still pans; Ctrl-click with a mouse, or the
   keyboard's menu key at the pointer, does the same) opens a menu of what can be done right there: to the particle
   under the pointer (inspect it, take or give an electron, save its isotope, place more like it, stop it, delete it
   or its molecule), to a magnet (flip it, remove it) or at an empty spot (place one of the picked, saved or palette
   particles there, a spark, a magnet), then the tools and the run and view controls. */
const QM = { open: false, acts: [], ranges: [] };
/* A slider in the quick menu, for editing what was right-clicked (a magnet's field, a beam source's energy): it
   changes the thing as it moves, and the menu stays open. */
function qmRange(label, min, max, val, text, fn, step = 1) {
  QM.ranges.push(fn);
  return `<label class="qmr"><span class="l">${esc(label)}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-qr="${QM.ranges.length - 1}" aria-label="${esc(label)}"><span class="num">${esc(text)}</span></label>`;
}
function qmBtn(label, fn, o = {}) {
  QM.acts.push(fn);
  return `<button type="button" role="menuitem" class="qmi${o.cls ? ' ' + o.cls : ''}" data-q="${QM.acts.length - 1}"${o.off ? ' disabled' : ''}` +
    `${o.title ? ` title="${esc(o.title)}"` : ''}${o.pressed !== undefined ? ` aria-pressed="${!!o.pressed}"` : ''}>` +
    `${o.html || `<span>${esc(label)}</span>`}${o.key ? `<kbd>${esc(o.key)}</kbd>` : ''}</button>`;
}
const qm2 = (a, b) => `<div class="qm2">${a}${b}</div>`;
function qmStop(list) { // what grabbing does to a particle: at rest where it is
  for (const a of list) { if (a.dead) continue; if (a.rad || a.fast) { a.rad = false; a.fast = false; a.KE = 0; } a.vx = 0; a.vy = 0; }
}
/* Its motion, set from the menu: the energy (the Fire tool's scale, 0.01 eV … 100 GeV) and the direction, for a
   particle or a whole molecule (which then moves as one, its own vibrations stilled). */
function qmMotion(list) {
  const live = () => list.filter(a => !a.dead), M = () => live().reduce((t, a) => t + a.m, 0);
  const vel = () => { let px = 0, py = 0; for (const a of live()) { const [vx, vy] = velOf(a); px += a.m * vx; py += a.m * vy; } const m = M() || 1; return [px / m, py / m]; };
  const ke = () => list.length === 1 && list[0].rad ? list[0].KE : (() => { const [vx, vy] = vel(); return 0.5 * M() * (vx * vx + vy * vy); })();
  const st = { K: Math.max(0.01, ke()), th: Math.atan2(vel()[1], vel()[0]) };
  const apply = () => {
    const ux = Math.cos(st.th), uy = Math.sin(st.th), L = live(); if (!L.length) return;
    if (L.length === 1) { setMotion(L[0], st.K, ux, uy); if (!L[0].trk && st.K > 50) startTrack(L[0]); return; }
    const v = Math.sqrt(2 * st.K / M()); for (const a of L) { if (a.rad || a.fast) { a.rad = false; a.fast = false; } a.vx = v * ux; a.vy = v * uy; updateFast(a); }
  };
  const deg = (t) => `${Math.round(((t * 180 / Math.PI) % 360 + 360) % 360)}°`;
  return qmRange('Energy', 0, 1700, Math.round(100 * (Math.log10(st.K) + 2)), fmtE(ke()), (v) => { undoMarkOnce('Set its motion'); st.K = Math.pow(10, v / 100 - 2); apply(); return fmtE(st.K); }) +
    qmRange('Direction', 0, 359, Math.round(((st.th * 180 / Math.PI) % 360 + 360) % 360), deg(st.th), (v) => { undoMarkOnce('Set its motion'); st.th = v * Math.PI / 180; apply(); return deg(st.th); });
}
let _umo = 0; // (one undo mark per menu: a slider's many steps are one change)
function undoMarkOnce(what) { if (_umo !== QM.serial) { _umo = QM.serial; undoMark(what); } }
function qmParticle(p) {
  const atom = p.k === NUC && p.Z > 0, mol = atom && linked(p) ? molecule(p) : null;
  const ke = W.d3 && !p.rad ? keOf(p) : p.rad ? p.KE : 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy); // (1.46: with the motion in depth, as the hover label) (the flat game as before)
  let t1, spec = null;
  if (p.k === ELEC || p.k === POS) { t1 = p.k === ELEC ? 'Free electron' : 'Positron'; spec = { kind: p.k === ELEC ? 'e' : 'pos' }; }
  else if (!atom) { t1 = p.anti ? 'Antineutron' : 'Neutron'; spec = p.anti ? SPEC_NBAR : { kind: 'n' }; }
  else {
    const nm = mol ? moleculeName(mol) : null, aq = p.anti ? -p.q : p.q;
    t1 = mol ? `${elemName(p)} in ${nm || isoFormula(mol)}` : p.ne === 0 ? `${speciesLabel(p)} nucleus` : `${elemName(p)} ${aq ? (aq > 0 ? 'cation' : 'anion') : 'atom'}`;
    spec = isoSpec(p.Z, p.Z + p.N, p.ne ? p.q : 0, p.ne === 0, p.anti);
  }
  const t2 = (atom ? `${mol ? isoFormula(mol) + ' · ' : ''}${nucSymA(p.Z, p.N, p.anti)} · ${lifeText(p.nuc, p)} · ` : '') + `KE ${fmtE(ke)}`;
  let h = `<div class="qmh"><div class="t1">${esc(t1)}</div><div class="t2">${esc(t2)}</div></div>`;
  h += qmBtn('Inspect', () => { if (p.dead) return; R.sel = p; showTab('inspect', true); renderInspect(); });
  if (atom) {
    const lep = p.anti ? 'positron' : 'electron', sf = saveBtnFace(spec);
    h += qm2(qmBtn(`Remove ${lep}`, () => { if (!p.dead) { undoMark('Remove an electron'); userIonize(p); }; renderInspect(); }, { off: p.ne <= 0 }),
      qmBtn(`Add ${lep}`, () => { if (!p.dead) { undoMark('Add an electron'); userAddElectron(p); }; renderInspect(); }, { off: p.ne >= p.Z + maxExtraElectrons(p.Z) }));
    h += qmBtn(sf.on ? '★ Saved: take it off' : '☆ Save this isotope', () => myIsoToggle(spec), { title: sf.title });
  }
  if (spec) h += qmBtn(`Place more: ${specLabel(spec)}`, () => selectSpec(spec), { title: `Pick ${specName(spec)} for the Place tool` });
  const lm = mol ? libMatch(mol) : null;
  if (lm) h += qmBtn(`Place more: ${lm.name}`, () => selectSpec({ kind: 'mol', mol: lm.key }), { title: `Pick ${lm.name} for the Place tool` });
  if (atom) h += qm2(qmBtn('Isotope builder…', () => openNucBuilder({ Z: p.Z, N: p.N, ne: p.ne, anti: p.anti })),
    qmBtn('Element…', () => openPT({ Z: p.Z, A: p.Z + p.N, q: p.ne ? p.q : 0, bare: p.ne === 0, anti: p.anti }), { title: 'This element and its isotopes in the periodic table' }));
  h += qm2(qmBtn(R.follow === p ? 'Following' : 'Follow it', () => { R.follow = R.follow === p ? null : p; }, { pressed: R.follow === p, cls: 'tick', title: 'Keep the view centred on it (pan, fit or Escape to stop)' }),
    qmBtn(mol ? 'Stop the molecule' : 'Stop it', () => qmStop(mol || [p]), { title: 'Bring it to rest where it is' }));
  h += qmMotion(mol || [p]);
  h += qmBtn('Graph it', () => grFollow(p), { title: 'Follow its speed and energy on the graph (Data tab)' });
  const gone = () => { if (R.sel && R.sel.dead) { R.sel = null; renderInspect(); } };
  h += mol ? qm2(qmBtn('Delete atom', () => { if (!p.dead) { undoMark('Delete'); kill(p); } gone(); }, { cls: 'danger' }), qmBtn(`Delete all ${mol.length}`, () => { undoMark('Delete a molecule'); for (const a of mol) if (!a.dead) kill(a); gone(); }, { cls: 'danger', title: 'Delete the whole molecule' }))
    : qmBtn('Delete', () => { if (!p.dead) { undoMark('Delete'); kill(p); } gone(); }, { cls: 'danger' });
  // every one of its kind in the box: free leptons of its kind, (anti)neutrons, bare nuclei of its isotope, atoms and
  // ions of its element; and, in a molecule, every molecule with its formula
  const k = kindOf(p), all = W.parts.filter(q => !q.dead && k.match(q));
  const rmAll = qmBtn(`Remove all ${k.what} (${all.length.toLocaleString('en-US')})`, () => { const n = removeAll(k.match); log('tool', `Removed all ${k.what}: ${n.toLocaleString('en-US')}`); gone(); }, { cls: 'danger', title: `Every ${k.what} in the box` });
  if (mol) {
    const f = isoFormula(mol), nm = moleculeName(mol) || f, mols = molsLike(f);
    h += qm2(rmAll, qmBtn(`Remove all ${nm} (${mols.length.toLocaleString('en-US')})`, () => { let n = 0; for (const m of molsLike(f)) { for (const a of m) if (!a.dead) kill(a); n++; } log('tool', `Removed all ${nm}: ${n.toLocaleString('en-US')} molecules`); gone(); }, { cls: 'danger', title: `Every ${nm} molecule in the box` }));
  } else h += rmAll;
  return h;
}
function kindOf(p) {
  if (p.k !== NUC) return { what: p.k === ELEC ? 'free electrons' : 'positrons', match: (q) => q.k === p.k };
  if (p.Z === 0) return { what: p.anti ? 'antineutrons' : 'neutrons', match: (q) => q.k === NUC && q.Z === 0 && !!q.anti === !!p.anti };
  if (p.ne === 0) return { what: speciesLabel(p), match: (q) => q.k === NUC && q.ne === 0 && q.Z === p.Z && q.N === p.N && !!q.anti === !!p.anti };
  return { what: p.anti ? barSym(p.el.sym) : p.el.sym, match: (q) => q.k === NUC && q.ne > 0 && q.Z === p.Z && !!q.anti === !!p.anti };
}
function removeAll(match) { let n = 0; for (const q of W.parts) if (!q.dead && match(q)) { kill(q); n++; } return n; }
function molsLike(f) { // every molecule in the box with this formula
  const seen = new Set(), out = [];
  for (const q of W.parts) {
    if (q.dead || q.k !== NUC || !linked(q) || seen.has(q)) continue;
    const m = molecule(q); for (const a of m) seen.add(a);
    if (isoFormula(m) === f) out.push(m);
  }
  return out;
}
function qmMagnet(m) {
  const sB = Math.round(100 * Math.log10(Math.max(10, Math.abs(m.B)))); // (the Magnet tool's own scale: 10 T … 1 GT)
  return `<div class="qmh"><div class="t1">Magnet pole</div><div class="t2" id="qmMagT">${m.B >= 0 ? 'N' : 'S'} · ${esc(fmtTesla(Math.abs(m.B)))}</div></div>` +
    qmRange('Field', 100, 900, sB, fmtTesla(Math.abs(m.B)), (v) => { undoMarkOnce('Change a magnet'); m.B = Math.sign(m.B || 1) * Math.pow(10, v / 100); const t = $('qmMagT'); if (t) t.textContent = `${m.B >= 0 ? 'N' : 'S'} · ${fmtTesla(Math.abs(m.B))}`; return fmtTesla(Math.abs(m.B)); }) +
    qmRange('Radius', 0, 200, radS('magnet', m.R), fmtA(m.R), (v) => { undoMarkOnce('Change a magnet'); m.R = radR('magnet', v); return fmtA(m.R); }) +
    qm2(qmBtn('Flip its pole', () => { m.B = -m.B; }), qmBtn('Remove it', () => { const i = W.magnets.indexOf(m); if (i >= 0) W.magnets.splice(i, 1); }, { cls: 'danger' }));
}
/* A placed object (props.js): turn it about its middle, its length, and what its kind has (focal length, voltage
   and gap, metal and thickness); a screen's count can be cleared. Each slider is one undo step. */
function qmObject(ob) {
  R.objSel = ob;
  const und = () => undoMarkOnce('Change an object'), mx = () => (ob.x0 + ob.x1) / 2, my = () => (ob.y0 + ob.y1) / 2;
  const ang = Math.round(Math.atan2(ob.y1 - ob.y0, ob.x1 - ob.x0) * 180 / Math.PI), L = objLen(ob);
  const setAL = (a, len) => { const cx = mx(), cy = my(), c = Math.cos(a * Math.PI / 180), s2 = Math.sin(a * Math.PI / 180); ob.x0 = cx - c * len / 2; ob.y0 = cy - s2 * len / 2; ob.x1 = cx + c * len / 2; ob.y1 = cy + s2 * len / 2; W.dirty++; };
  const title = () => { const t = $('qmObjT'); if (t) t.textContent = objText(ob); };
  let h = `<div class="qmh"><div class="t1">${esc(OBJ_NAME[ob.kind])}</div><div class="t2" id="qmObjT">${esc(objText(ob))}</div></div>` +
    qmRange('Angle', -180, 180, ang, `${ang}°`, (v) => { und(); setAL(v, objLen(ob)); return `${v}°`; }) +
    qmRange('Length', 1, 200, Math.round(L), `${Math.round(L)} Å`, (v) => { und(); setAL(Math.atan2(ob.y1 - ob.y0, ob.x1 - ob.x0) * 180 / Math.PI, v); return `${v} Å`; });
  if (ob.kind === 'lens') h += qmRange('Focal length', -100, 100, Math.round(ob.f), objFText(ob.f), (v) => { und(); ob.f = v || 1; title(); return objFText(ob.f); });
  if (ob.kind === 'plates') {
    h += qmRange('Voltage', 0, 500, Math.round(100 * Math.log10(Math.max(1, Math.abs(ob.V)))), objVText(ob.V), (v) => { und(); ob.V = Math.sign(ob.V || 1) * Math.pow(10, v / 100); title(); return objVText(ob.V); }) +
      qmRange('Gap', 2, 100, Math.round(ob.gap), `${Math.round(ob.gap)} Å`, (v) => { und(); ob.gap = v; W.dirty++; title(); return `${v} Å`; }) +
      qmBtn('Swap + and −', () => { undoMark('Change an object'); ob.V = -ob.V; });
  }
  if (ob.kind === OBJ_POL) h += qmRange('Axis', 0, 90, Math.round(ob.pa), objPaText(ob.pa), (v) => { und(); ob.pa = v; title(); return objPaText(v); }); // (from the plane: 0 in it, 90 across it, 1.27)
  if (ob.kind === OBJ_DET) h += qmBtn('Clear its record', () => detClear(ob), { off: !(ob.det && ob.det.n) }); // (1.39.3)
  if (ob.kind === 'foil') h += qmRange('Layers', 1, 100, ob.layers, String(ob.layers), (v) => { und(); ob.layers = v; title(); return String(v); });
  if (ob.kind === 'screen') h += qm2(qmBtn('Where hits land', () => { ob.view = 'where'; }, { pressed: ob.view === 'where', cls: 'tick', title: 'Its bars show how many hits landed on each part of it (1.02)' }),
    qmBtn('Their energies', () => { ob.view = 'energy'; }, { pressed: ob.view !== 'where', cls: 'tick', title: 'Its bars show the spectrum of the energies it caught, low at its first end' })) +
    qmBtn('Graph it (Data tab)', () => { UI.detSel = W.objs.filter(o => o.kind === 'screen').indexOf(ob); showTab('data', true); drawDet(); $('dDetSec').scrollIntoView({ block: 'nearest' }); }) +
    qmBtn('Clear its count', () => objClearHits(ob), { off: !(ob.hits && ob.hits.n) });
  if (ob.kind === 'mirror' || ob.kind === 'splitter') h += qmBtn(ob.kind === 'mirror' ? 'Make it a beam splitter' : 'Make it a full mirror', () => { undoMark('Change an object'); ob.kind = ob.kind === 'mirror' ? 'splitter' : 'mirror'; ob.R = ob.kind === 'mirror' ? 1 : 0.5; });
  return h + qmBtn('Remove it', () => { undoMark('Remove an object'); objRemove(ob); if (R.objSel === ob) R.objSel = null; }, { cls: 'danger' });
}
function qmSource(s) { // a beam source made with the Fire tool (a collider's injectors are left alone)
  const sE = Math.round(100 * (Math.log10(Math.max(0.01, s.KE)) + 2)); // (the Fire tool's scale: 0.01 eV … 100 GeV)
  return `<div class="qmh"><div class="t1">Beam source</div><div class="t2" id="qmSrcT">${esc(specLabel(s.spec))} · ${esc(fmtE(s.KE))}</div></div>` +
    qmRange('Energy', 0, 1700, sE, fmtE(s.KE), (v) => { s.KE = Math.pow(10, v / 100 - 2); const t = $('qmSrcT'); if (t) t.textContent = `${specLabel(s.spec)} · ${fmtE(s.KE)}`; return fmtE(s.KE); }) +
    qmRange('Rate', 1, 40, Math.round(s.rate * 10), `${+(s.rate * 10).toFixed(1)} per 100 fs`, (v) => { s.rate = v / 10; return `${v} per 100 fs`; }) +
    qmBtn('Remove it', () => { const i = W.sources.indexOf(s); if (i >= 0) W.sources.splice(i, 1); }, { cls: 'danger' });
}
function qmHere(wx, wy, wz = 0) {
  const sp = UI.spec || SPEC_P, list = [];
  const add = (s) => { if (s && !list.some(o => sameSpec(o, s)) && (!W.d3 || spec3dOK(s))) list.push(s); };
  add(sp); for (const m of MYISO) add(m); for (const q of QUICK) if (q !== 'sep') add(q.spec);
  return `<div class="qlbl">Place one here</div><div class="qchips">` + list.slice(0, 16).map(s => qmBtn(specLabel(s), () => placeSpec(s, wx, wy, 1, wz),
    { cls: 'qchip' + (sameSpec(s, sp) ? ' on' : ''), title: specName(s), html: `<span class="sw" style="background:${specColor(s)}"></span>${esc(specLabel(s))}` })).join('') + '</div>' +
    qm2(qmBtn('Spark here', () => spark(wx, wy, OPT.spark.R, sparkE(), wz), { title: `Dump ${fmtE(sparkE())} into the atoms here` }),
      qmBtn('Magnet here', () => { const nm = { x: wx, y: wy, R: OPT.magnet.R, B: magB() }; if (W.d3) nm.z = wz; W.magnets.push(nm); log('tool', `Magnet placed: ${nm.B >= 0 ? 'N' : 'S'} pole, ${fmtTesla(Math.abs(nm.B))}`); })); // (3-D: a ball at the point, as the Magnet tool's since 1.24; it was left greyed "Not in 3-D yet", 1.26 sweep)
}
function qmGlobal(px, py, wx, wy, wz = 0) {
  return '<div class="qsep"></div><div class="qtools" role="group" aria-label="Tools">' +
    TOOLS.map(t => qmBtn(t.name, () => setTool(t.id), { html: `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[t.id]}</svg><span>${esc(t.name)}</span>`, pressed: UI.tool === t.id, off: W.d3 && TOOLS_NO3D.has(t.id), title: W.d3 && TOOLS_NO3D.has(t.id) ? `${t.name}: ${NOT_3D}` : `${t.name} (${toolKey(t)}): ${t.help}` })).join('') +
    '</div><div class="qsep"></div>' +
    qm2(qmBtn(UI.running ? 'Pause' : 'Play', () => setRunning(!UI.running), { key: 'Space' }), qmBtn('Step', () => { if (UI.running) setRunning(false); UI.stepOnce = true; }, { key: '.' })) +
    qmBtn('Slow motion on demand', () => toggleSlowmo(), { key: '\\', pressed: !!W.slowHold, cls: 'tick' }) +
    (R.follow ? qmBtn('Stop following', () => { R.follow = null; }) : '') +
    qm2(qmBtn('Centre here', () => { R.follow = null; if (W.d3) { R.cam3.tx = wx; R.cam3.ty = wy; R.cam3.tz = wz; } else { R.cx = wx; R.cy = wy; } }), qmBtn('Zoom in here', () => zoomAt(px, py, 2))) +
    qm2(qmBtn('Fit the box', () => fitView(), { key: '0' }), qmBtn('Clear trails', () => { W.tracks.length = 0; }, { off: !W.tracks.length })) +
    qm2(qmBtn('Identify molecules', () => identifyMolecules(), { title: 'Name every molecule in the chamber (also in the Lab tab, Sample section)', off: !W.bonds.length }), qmBtn('Save world…', () => saveWorld(), { title: 'Save the chamber as a JSON file' })) +
    qm2(qmBtn(R.msel.size ? `Copy ${selCount().toLocaleString('en-US')} selected` : 'Copy', () => copySelection(), { key: 'Ctrl+C', off: !R.msel.size && !R.sel, title: 'Copy the selection (Select tool), or the inspected particle' }),
      qmBtn('Paste here', () => pasteClip(wx, wy, wz), { key: 'Ctrl+V', off: !UI.clip, title: UI.clip ? `${UI.clip.parts.length.toLocaleString('en-US')} particles` : 'Nothing copied yet' })) +
    qm2(qmBtn('Particle view', () => toggleParticleView(), { key: 'V', pressed: R.view.bohr === 'nuc', cls: 'tick' }), qmBtn('Orbitals', () => toggleOrbitalView(), { key: 'O', pressed: R.view.bohr === 'orb', cls: 'tick' })) +
    qm2(qmBtn('Settings…', () => openSettings()), qmBtn('Restart', () => loadPreset(UI.preset), { key: 'R', cls: 'danger', title: 'Restart this preset' }));
}
/* ---- What a palette chip is (1.01): right-click a chip in the top bar, an item of its menus or a Find result (or press
   and hold it) for a card about the particle, element or molecule: what it is, its charge, mass, lifetime or bonds, what
   it is made of, where it is found, and what can be done with it. Built in the quick menu, so it looks and behaves the
   same (Escape or a click elsewhere closes it). */
const SPEC_ABOUT = {
  e: ['−1 e', '0.511 MeV/c² (1/1836 of a proton)', 'stable', 'Around every nucleus in ordinary matter; free in plasmas, flames and metals, and as β⁻ rays and cathode rays.'],
  pos: ['+1 e', '0.511 MeV/c²', 'stable until it meets an electron (two 511 keV γ rays)', 'β⁺ decay (PET scans), pair production, cosmic rays.'],
  n: ['0', '939.57 MeV/c² (1.00866 u)', 'mean life 879 s when free (β⁻ decay); stable in most nuclei', 'Every nucleus but ordinary hydrogen; freed by fission, fusion and spallation.'],
  gamma: ['0', 'none: it always moves at the speed of light', 'stable', 'From atoms changing state, hot matter, excited nuclei and annihilation. Set its energy in the tool options.'],
  pbar: ['−1 e', '938.27 MeV/c²', 'stable until it meets matter (annihilates into about five pions)', 'Made in accelerators (CERN’s Antiproton Decelerator); a few in cosmic rays.'],
  nbar: ['0', '939.57 MeV/c²', 'as the neutron; annihilates with a nucleon into pions', 'Made in high-energy collisions.'],
  nu: ['0', 'less than 0.8 eV/c²', 'stable', 'β decay and the Sun’s fusion; almost all pass through the Earth.'],
};
const EXO_FOUND = { 'mu-': 'Cosmic-ray showers (about one a second through your hand); pion decays.', 'mu+': 'Cosmic-ray showers; π⁺ decays.', Mu: 'Made when a slow μ⁺ picks up an electron.',
  'pi+': 'High-energy collisions and cosmic rays.', 'pi-': 'High-energy collisions and cosmic rays.', pi0: 'High-energy collisions; decays at once into two γ rays.',
  'K+': 'Collisions above about 1 GeV, cosmic rays.', 'K-': 'Collisions above about 1 GeV.', K0S: 'Collisions above about 1 GeV.', K0L: 'Collisions above about 1 GeV.',
  Lam: 'Collisions above about 1.6 GeV; in a nucleus, a hypernucleus.', 'tau-': 'e⁺e⁻ collisions above 3.6 GeV.', 'tau+': 'e⁺e⁻ collisions above 3.6 GeV.',
  'W+': 'Proton–antiproton collisions at CERN, 1983 (UA1, UA2); W pairs at LEP above 161 GeV. Made only above about 80 GeV.', 'W-': 'Proton–antiproton collisions at CERN, 1983 (UA1, UA2); W pairs at LEP above 161 GeV. Made only above about 80 GeV.', Z0: 'CERN, 1983; 17 million at LEP (e⁺e⁻ at 91 GeV). Made only above about 90 GeV.', H0: 'CERN’s LHC, 2012 (ATLAS, CMS), seen as two photons and as four leptons (through Z Z*); predicted in 1964. Made only above about 125 GeV.' }; // (1.27; H0: feature 25)
const DEC_LAB = { g: 'γ', 'e-': 'e⁻', 'e+': 'e⁺', nu: 'νₑ', nub: 'ν̄ₑ', numu: 'νμ', numub: 'ν̄μ', nutau: 'ντ', nutaub: 'ν̄τ', p: 'p', n: 'n', pbar: 'p̄', nbar: 'n̄', d: 'd', t: 't', a: 'α' };
const CAT_NAME = { nm: 'a nonmetal', ng: 'a noble gas', am: 'an alkali metal', ae: 'an alkaline earth metal', tm: 'a transition metal', pt: 'a post-transition metal', ml: 'a metalloid', hl: 'a halogen', ln: 'a lanthanide', an: 'an actinide' };
function quarkText(con) { return [...con].map(c => c === c.toUpperCase() ? Q_BAR[c.toLowerCase()] : Q_SYM[c]).join(' '); }
function specAbout(s) { // { t1, t2, rows: [[label, text]], found }
  const rows = [], row = (l, t) => { if (t !== '' && t !== undefined && t !== null) rows.push([l, String(t)]); };
  let found = '';
  if (s.kind === 'exo') {
    const x = XP[s.sp], con = Q_CONTENT[s.sp];
    row('Charge', x.q ? (x.q > 0 ? '+' : '−') + Math.abs(x.q) + ' e' : '0');
    if (x.m) row('Mass', fmtMassMeV(x.m, 4));
    if (con) row('Quarks', quarkText(con));
    row('Lifetime', x.tau ? `mean life ${fmtTime(x.tau)}${x.res ? ` (${x.ew ? 'a boson' : 'a resonance'}, ${fmtNum(x.w, 3)} MeV wide)` : ''}` : 'stable');
    if (x.ew) row('Decays', ewDecList(s.sp).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([br, t]) => `${t} (${Math.round(br * 100)}%)`).join(', ')); // (W and Z, 1.27)
    else if (x.dec && x.dec.length) row('Decays', x.dec.slice().sort((a, b) => b[0] - a[0]).slice(0, 3).map(([br, d]) => `${d.map(k => DEC_LAB[k] || (XP[k] ? XP[k].lab : k)).join(' + ')} ${br >= 0.995 ? '' : br < 0.01 ? '(<1%)' : `(${Math.round(br * 100)}%)`}`.trim()).join(', '));
    found = EXO_FOUND[s.sp] || (x.hyp ? 'Made when a Λ or another hyperon is caught by a nucleus.' : 'Made in high-energy collisions.');
  } else if (s.kind === 'atom') {
    const el = ELEMENTS[s.Z], N = s.A - s.Z, nuc = nuclideInfo(s.Z, N), q = s.bare ? (s.anti ? -s.Z : s.Z) : (s.anti ? -(s.charge || 0) : s.charge || 0);
    row('Element', `${el.name} (${el.sym}), element ${s.Z}${CAT_NAME[el.cat] ? ', ' + CAT_NAME[el.cat] : ''}`);
    row('Nucleus', `${s.Z} proton${s.Z > 1 ? 's' : ''}, ${N} neutron${N === 1 ? '' : 's'}: ${nucSymA(s.Z, N, s.anti)}, ${lifeText(nuc, s.bare ? { ne: 0 } : null)}`);
    if (nuc && nuc.modes && nuc.modes.length && !nuc.stable) row('Decays', nuc.modes.map(m => `${({ a: 'α', 'b-': 'β⁻', 'b+': 'β⁺', ec: 'electron capture', sf: 'spontaneous fission', p: 'proton emission', '2p': 'two-proton emission', n: 'neutron emission', bn: 'β⁻ and a delayed neutron', '2n': 'two-neutron emission' })[m.mode] || m.mode}${m.br < 1 ? ' ' + Math.round(m.br * 100) + '%' : ''}`).join(', '));
    row('Charge', q ? (q > 0 ? '+' : '−') + Math.abs(q) + ' e' : '0 (neutral)');
    row('Electrons', s.bare ? 'none: a bare nucleus' : String(s.Z - (s.charge || 0)));
    row('Mass', fmtMassU(s.Z * PHYS.MP + N * PHYS.MN + (s.bare ? 0 : s.Z - (s.charge || 0)) * PHYS.ME - bindingE(s.Z, N) / PHYS.AMU_MEV, 5));
    if (!s.bare && el.ie1) row('Ionization', `${fmtE(el.ie1)} to take its first electron`);
    if (!s.bare && el.en) row('Electronegativity', fmtNum(el.en, 3));
    if (!s.bare && el.tm && el.tb) row('Melts, boils', `${Math.round(el.tm)} K, ${Math.round(el.tb)} K`);
    found = s.anti ? 'Antimatter: made one antinucleon at a time in accelerators; antihydrogen is held for minutes at CERN.' : nuc && nuc.stable ? '' : nuc && !nuc.unbound && nuc.t12 > 1e9 * 3.15e7 ? 'Long-lived enough to survive since the Earth formed.' : '';
  } else if (s.kind === 'mol') {
    const M = MOLECULES[s.mol], cat = (MOLECULE_CATS.find(c => c[0] === M.cat) || [])[1];
    let mass = 0, q = 0; for (const a of M.atoms) { mass += ELEMENTS[SYM2Z[a[0]]].mass; q += a[3] || 0; }
    row('Formula', specLabel(s));
    if (cat) row('Kind', cat);
    row('Atoms, bonds', `${M.atoms.length}, ${M.bonds.length}${M.bonds.some(b => b[2] === 2) ? ' (with double bonds)' : ''}${M.bonds.some(b => b[2] === 3) ? ' (with a triple bond)' : ''}`);
    row('Molar mass', fmtNum(mass, 4) + ' g/mol');
    if (q) row('Charge', (q > 0 ? '+' : '−') + Math.abs(q) + ' e');
    if (M.radical) row('Radical', 'yes: it has a free valence, so it reacts readily');
    found = M.note || '';
  } else {
    const a = SPEC_ABOUT[s.kind];
    if (a) { row('Charge', a[0]); row('Mass', massText(a[1])); row('Lifetime', a[2]); found = a[3]; }
    if (s.kind === 'n' || s.kind === 'pbar' || s.kind === 'nbar') row('Quarks', quarkText(Q_CONTENT[s.kind === 'n' ? 'n' : s.kind]));
  }
  return { t1: specName(s), t2: specLabel(s), rows, found };
}
function openSpecCard(s, px, py) {
  const m = $('qmenu'); if (!m || !s) return;
  hideTip(); pmenuClose(); QM.acts = []; QM.ranges = []; QM.serial = (QM.serial || 0) + 1;
  const a = specAbout(s);
  let h = `<div class="qmh"><div class="t1">${esc(a.t1)}</div><div class="t2">${esc(a.t2)}</div></div><div class="qcard">` +
    a.rows.map(([l, t]) => `<div class="qcr"><span class="l">${esc(l)}</span><span class="v">${esc(t)}</span></div>`).join('') +
    (a.found ? `<p class="qcf">${esc(a.found)}</p>` : '') + '</div>';
  h += qm2(qmBtn('Place', () => { selectSpec(s); setTool('place'); }, { title: `Pick ${a.t1} for the Place tool` }),
    qmBtn('Fire', () => { selectSpec(s); OPT.fire.proj = 'sel'; setTool('fire'); }, { off: s.kind === 'mol', title: 'Pick it for the Fire tool' }));
  if (s.kind === 'atom') h += qm2(qmBtn('Element…', () => openPT({ Z: s.Z, A: s.A, q: s.charge || 0, bare: !!s.bare, anti: !!s.anti }), { title: 'This element and its isotopes in the periodic table' }),
    qmBtn('Isotope builder…', () => openNucBuilder({ Z: s.Z, N: s.A - s.Z, ne: s.bare ? 0 : s.Z - (s.charge || 0), anti: !!s.anti })));
  if (s.kind === 'mol') { const M = MOLECULES[s.mol]; h += qmBtn(M.mine ? 'Edit in the builder' : 'Open a copy in the builder', () => mbLoadMol(s.mol, !!M.mine), { off: M.atoms.length > MB_MAX, title: M.atoms.length > MB_MAX ? `More atoms than the builder holds (${MB_MAX})` : 'Change it and save it as your own' }); }
  // how many there are in the box now, and a way to clear them
  const match = s.kind === 'e' ? (q) => q.k === ELEC : s.kind === 'pos' ? (q) => q.k === POS : s.kind === 'n' ? (q) => q.k === NUC && q.Z === 0 && !q.anti : s.kind === 'nbar' ? (q) => q.k === NUC && q.Z === 0 && q.anti
    : s.kind === 'atom' ? (q) => q.k === NUC && q.Z === s.Z && q.Z + q.N === s.A && !!q.anti === !!s.anti && (s.bare ? q.ne === 0 : q.ne > 0 && !q.bonds.length && q.q === (s.charge || 0)) : null;
  if (match) { const n = W.parts.reduce((t, q) => t + (!q.dead && match(q) ? 1 : 0), 0); h += qmBtn(`Remove all of these in the box (${n.toLocaleString('en-US')})`, () => { undoMark('Remove all'); const k = removeAll(match); log('tool', `Removed all ${a.t2}: ${k.toLocaleString('en-US')}`); }, { cls: 'danger', off: !n }); }
  if (s.kind === 'mol') { const f = specLabel(s), mols = molsLike(f); h += qmBtn(`Remove all of these in the box (${mols.length.toLocaleString('en-US')})`, () => { undoMark('Remove all'); for (const mm of molsLike(f)) for (const q of mm) if (!q.dead) kill(q); log('tool', `Removed all ${M_NAME(s)}`); }, { cls: 'danger', off: !mols.length }); }
  m.innerHTML = h; m.hidden = false; QM.open = true; m.scrollTop = 0;
  m.style.left = Math.max(4, Math.min(px + 2, R.w - m.offsetWidth - 4)) + 'px';
  m.style.top = Math.max(4, Math.min(py + 2, R.h - m.offsetHeight - 4)) + 'px';
  const f = m.querySelector('.qmi:not([disabled])'); if (f) f.focus({ preventScroll: true });
}
function M_NAME(s) { return MOLECULES[s.mol] ? MOLECULES[s.mol].name : specLabel(s); }
/* a right-click (or a long press) on a chip: the card, at the pointer in the chamber's frame */
function chipCard(e, s) { e.preventDefault(); const r = $('cv').getBoundingClientRect(), ui = SET.ui || 1; openSpecCard(s, (e.clientX - r.left) / ui, (e.clientY - r.top) / ui); }
function openQuickMenu(px, py) {
  const m = $('qmenu'); if (!m) return;
  hideTip(); QM.acts = []; QM.ranges = []; QM.serial = (QM.serial || 0) + 1;
  const forced = QM.forceObj; QM.forceObj = null;
  const [wx, wy, wz] = W.d3 ? ptr3(px, py) : s2w(px, py), p = forced ? null : ((c) => c ? c.p : pickNear(px, py, 14))(pickCycled(px, py, true)), mag = p || forced ? null : W.d3 ? magnetAt3(px, py) : magnetAt(wx, wy); // (3-D: the point in depth, as the tools take it)
  const src = p || mag || forced ? null : W.sources.find(s => { if (s.beam) return false; const [px, py] = srcPos(s); return Math.hypot(px - wx, py - wy) < Math.max(1.5, 12 / R.s); }); // (where it is drawn: srcPos keeps it inside the box)
  const ob = forced || (p || mag || src ? null : objAtPx(px, py)), under = p ? objAtPx(px, py) : null; // (an object under the particle: reachable from its menu, 0.70)
  m.innerHTML = (p ? qmParticle(p) + (under ? qmBtn(`The ${OBJ_NAME[under.kind].toLowerCase()} under it…`, () => { QM.forceObj = under; openQuickMenu(px, py); }) : '') : mag ? qmMagnet(mag) : src ? qmSource(src) : ob ? qmObject(ob) : qmHere(wx, wy, wz || 0)) + qmGlobal(px, py, wx, wy, wz || 0);
  m.hidden = false; QM.open = true; m.scrollTop = 0;
  m.style.left = Math.max(4, Math.min(px + 2, R.w - m.offsetWidth - 4)) + 'px';
  m.style.top = Math.max(4, Math.min(py + 2, R.h - m.offsetHeight - 4)) + 'px';
  const f = m.querySelector('.qmi:not([disabled])'); if (f) f.focus({ preventScroll: true });
}
function closeQuickMenu(refocus) {
  const m = $('qmenu'); if (!m || !QM.open) return;
  m.hidden = true; QM.open = false; QM.acts = [];
  if (refocus) try { R.cv.focus({ preventScroll: true }); } catch (e) { /* focus is a nicety */ }
}
function qmMove(d) {
  const items = [...$('qmenu').querySelectorAll('.qmi:not([disabled])')]; if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  items[i < 0 ? (d > 0 ? 0 : items.length - 1) : (i + d + items.length) % items.length].focus();
}
function qmInit() {
  const m = $('qmenu');
  m.addEventListener('click', (e) => {
    if (performance.now() < (QM.noClickTill || 0)) { e.preventDefault(); return; }
    const b = e.target.closest('[data-q]'); if (!b || b.disabled) return;
    const fn = QM.acts[+b.dataset.q];
    closeQuickMenu(true);
    if (fn) fn();
  });
  m.addEventListener('input', (e) => { // an edit slider: change the thing at once, keep the menu open
    const r = e.target.closest('[data-qr]'); if (!r) return;
    const fn = QM.ranges[+r.dataset.qr]; if (!fn) return;
    const t = fn(+r.value), num = r.parentElement.querySelector('.num'); if (num && typeof t === 'string') num.textContent = t;
  });
  m.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerdown', (e) => { if (QM.open && !m.contains(e.target) && e.target !== R.cv) closeQuickMenu(); }, true);
  window.addEventListener('resize', () => closeQuickMenu());
  window.addEventListener('blur', () => closeQuickMenu());
}

/* ------------------------------------------------------------------ init */
function init() {
  rInit($('cv'), $('cvbg'));
  { const st = document.querySelector('.stage'); if (st) st.addEventListener('scroll', () => { if (st.scrollLeft || st.scrollTop) { st.scrollLeft = 0; st.scrollTop = 0; } }); } // (the chamber never scrolls: where overflow: clip is not known, 1.23.2)
  ddInit(); // (the page's own dropdowns, 1.13)
  UI.budget = 10;
  const sv = store('bohr'); if (sv) setAtomView(sv);
  W.slowmo = store('slowmo') !== '0';
  buildTools(); buildLogFilters(); bindLab(); buildPresetSelect(); bindDisplayMode();
  for (const id of ['tp-inspect', 'tp-data', 'tp-log']) trackScroll(id);
  makeHScroll($('setTabsHs'), { lite: true }); // (Settings' tabs in its header, arrows as the top bar's, 1.33.2)
  makeHScroll($('paletteHS')); makeHScroll($('tooloptsHS')); makeHScroll($('toolsHS'), { lite: true }); makeHScroll($('ptHS'), { lite: true, wheel: false });
  $('bPT').onclick = () => openPT();
  $('bMol').onclick = () => openMol();
  const st = $('stage');
  const resize = () => { const r = st.getBoundingClientRect(); rResize(Math.max(50, r.width), Math.max(50, r.height)); if (!UI.fitted) { fitView(); UI.fitted = true; } placeHint(); };
  new ResizeObserver(resize).observe(st); resize();
  const cv = $('cv');
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('pointerleave', () => { if (!UI.drag) { hideTip(); if (!UI.drag) R.overlay = null; } });
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  { const v = /\d+\.\d+\.\d+|V\d+/.exec(document.title || ''); const tag = $('verTag'); if (tag) tag.textContent = v ? v[0] : ''; } // (the version, from the page's title: 0.40.0)
  qmInit(); settingsInit(); optLoad(); menusInit(); rewInit(); grInit(); tourInit(); aiInit(); chipsInit();
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', fly3Up); window.addEventListener('blur', () => { FLY3.keys.clear(); UI.spaceDown = false; });
  window.addEventListener('keyup', (e) => { if (e.key === ' ') UI.spaceDown = false; }); // (Space let go: no more panning) // (3-D flying: keys let go)
  $('zIn').onclick = () => zoomAt(R.w / 2, R.h / 2, 1.25);
  $('zOut').onclick = () => zoomAt(R.w / 2, R.h / 2, 0.8);
  $('zFit').onclick = () => fitView();
  $('zNuc').onclick = () => toggleParticleView();
  $('zOrb').onclick = () => toggleOrbitalView();
  $('bPlay').onclick = () => (REW.open ? rewCommit() : setRunning(!UI.running));
  $('bStep').onclick = () => { if (UI.running) setRunning(false); UI.stepOnce = true; };
  $('bReset').onclick = () => loadPreset(UI.preset);
  $('bSlower').onclick = () => stepSpeed(-1);
  $('speedBtn').onclick = (e) => { e.stopPropagation(); openSpeedMenu(); };
  document.addEventListener('pointerdown', (e) => { if (!$('speedMenu').hidden && !e.target.closest('#speedMenu, #speedBtn')) closeSpeedMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('speedMenu').hidden) { closeSpeedMenu(); e.stopPropagation(); } }, true);
  $('bFaster').onclick = () => stepSpeed(1);
  const newBeams = (a, b, E, E2) => {
    const C = W.collider; if (!C) return;
    setupCollider(C.fixed ? 'fixed' : C.kind, a, C.fixed ? a : b, E || C.E, E2 === undefined ? C.E2 : E2); fitView(); syncCollider();
    const N = W.collider;
    log('tool', `Collider beams: ${beamInfo(a).lab} + ${beamInfo(b).lab} at ${N.E2 !== null ? fmtE(N.E) + ' and ' + fmtE(N.E2) : fmtE(N.E) + ' each'}`);
  };
  $('segBeams').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]'); const C = W.collider; if (!b || b.disabled || !C) return;
    const [pa, pb] = BEAM_PAIRS[b.dataset.v];
    newBeams(pa, pb, b.dataset.v === 'dt' ? 6e4 : b.dataset.v === 'aa' ? 1e10 : C.E, null); // (D–T fuses most readily at ~100 keV in their own frame; a pair starts with matched beams)
  });
  const pickBeam = (which, v, A) => { // a menu's choice: a species key, or 'Z<n>' for an element (its isotope A, or a default)
    const C = W.collider; if (!C) return;
    let k = v;
    if (/^Z\d+$/.test(v)) {
      const Z = +v.slice(1), cur = BEAM_SPECIES[which === 'a' ? C.a : C.b];
      k = beamKey(Z, A || (cur && cur.Z === Z && !cur.anti ? cur.A : defaultBeamA(Z)));
    }
    if (which === 'a') newBeams(k, C.b); else newBeams(C.a, k);
  };
  UI.pickBeam = pickBeam; // (the particle window's picks, 1.37)
  $('cPickBtn').onclick = () => openBeamPicker('a');
  $('bpClose').onclick = () => hideModal('bpModal');
  $('bpModal').addEventListener('click', (e) => { if (e.target.id === 'bpModal') hideModal('bpModal'); });
  $('bpWhich').onclick = (e) => { const b = e.target.closest('button[data-w]'); if (b) { BP.which = b.dataset.w; renderBeamPicker(); } };
  $('bpFind').oninput = (e) => { BP.q = e.target.value; renderBeamPicker(); };
  $('bpBody').onclick = (e) => {
    const b = e.target.closest('button.bpp'); if (!b || b.disabled) return;
    if (b.dataset.el) { BP.el = +b.dataset.el === BP.el ? 0 : +b.dataset.el; renderBeamPicker(); return; }
    if (b.dataset.z) pickBeam(BP.which, 'Z' + b.dataset.z, +b.dataset.a); else if (b.dataset.k) pickBeam(BP.which, b.dataset.k);
    renderBeamPicker();
  };
  $('cBeamA').onchange = (e) => pickBeam('a', e.target.value);
  $('cTgt').onchange = (e) => { const C = W.collider; if (!C || !C.fixed) return; setTarget(C, e.target.value, $('chkTgtAnti').checked); syncCollider(); };
  $('chkTgtAnti').onchange = (e) => { const C = W.collider; if (!C || !C.fixed) return; setTarget(C, $('cTgt').value, e.target.checked); syncCollider(); };
  $('cTgtIso').onchange = (e) => { const C = W.collider; if (!C || !C.fixed) return; setTarget(C, $('cTgt').value, $('chkTgtAnti').checked, +e.target.value); syncCollider(); };
  $('cTgtN').onchange = (e) => { const C = W.collider; if (!C || !C.fixed) return; C.tgtN = clamp(+e.target.value | 0, 1, TGT_NMAX); setColliderEnergy(C.E); syncCollider(); }; // (a thicker block: the line rebuilt around it)
  $('cTgtN').oninput = (e) => setTxt('cTgtNVal', `${e.target.value} layer${+e.target.value > 1 ? 's' : ''}`);
  $('cSpread').oninput = (e) => { const C = W.collider; if (!C || !C.fixed) return; C.spread = +e.target.value; syncCollider(); };
  $('cBeamB').onchange = (e) => pickBeam('b', e.target.value);
  $('cIsoA').onchange = (e) => pickBeam('a', $('cBeamA').value, +e.target.value);
  $('cIsoB').onchange = (e) => pickBeam('b', $('cBeamB').value, +e.target.value);
  for (const [id, which] of [['cFindA', 'a'], ['cFindB', 'b']]) { // a suggestion picked takes at once; typed text on Enter
    const box = $(id);
    const go = (strict) => {
      const r = beamFind(box.value);
      if (!r || (strict && !BEAM_FIND.has(box.value.trim().toLowerCase()))) return;
      if (r.bad) { box.setCustomValidity(r.bad); box.reportValidity(); return; }
      box.setCustomValidity(''); pickBeam(which, r.v, r.A); box.value = ''; box.blur();
    };
    box.addEventListener('input', () => { box.setCustomValidity(''); go(true); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(false); } });
    box.addEventListener('change', () => go(false));
    ddSuggest(box, (t) => { const q = t.trim().toLowerCase(); if (!q) return []; const out = []; for (const [txt, v] of BEAM_SUGG) if (txt.toLowerCase().includes(q)) { out.push({ t: txt, v }); if (out.length >= 60) break; } return out; },
      (it) => { box.value = ''; box.setCustomValidity(''); pickBeam(which, it.v); box.blur(); });
  }
  $('cNSlider').oninput = (e) => { $('cNVal').textContent = e.target.value; if (W.collider) W.collider.bunch = +e.target.value; };
  $('cESlider').oninput = (e) => { const C = W.collider; $('cEVal').textContent = fmtE(cEFromS(+e.target.value)) + (C && C.E2 !== null ? '' : ' each'); };
  $('cESlider').onchange = (e) => { setColliderEnergy(cEFromS(+e.target.value)); syncCollider(); };
  $('cE2Slider').oninput = (e) => { $('cE2Val').textContent = fmtE(cEFromS(+e.target.value)); };
  $('cE2Slider').onchange = (e) => { const C = W.collider; if (!C) return; setColliderEnergy(C.E, cEFromS(+e.target.value)); syncCollider(); log('tool', `Beam 2 energy: ${fmtE(W.collider.E2)}`); };
  $('chkEach').onchange = (e) => { // each beam its own energy, starting from what beam 2 has now; or back to matched beams
    const C = W.collider; if (!C) return;
    setColliderEnergy(C.E, e.target.checked ? clamp(C.EB || C.E, 2e4, 1e15) : null); syncCollider();
  };
  bindSeg('segSep', (v) => { const C = W.collider; if (!C) return; C.sepMode = v; syncCollider(); log('tool', `Collider beams: ${{ auto: 'brought together at full energy', apart: 'kept apart', together: 'brought together now' }[v]}`); });
  $('bInject').onclick = () => injectBeams();
  $('chkRefill').onchange = (e) => { if (W.collider) W.collider.auto = e.target.checked; };
  $('hintX').onclick = () => { $('hint').hidden = true; };
  $('hintText').addEventListener('click', () => { if ($('hint').classList.contains('short')) $('hint').classList.toggle('open'); });
  window.addEventListener('resize', hintFit);
  for (const b of document.querySelectorAll('.tab')) b.onclick = () => showTab(b.dataset.tab);
  $('bPanel').onclick = () => $('panel').classList.toggle('open');
  $('bSheetClose').onclick = () => $('panel').classList.remove('open');
  $('ptClose').onclick = () => hideModal('ptModal');
  $('molClose').onclick = () => hideModal('molModal');
  chartWire(); // (1.31 items 72, 73)
  for (const id of ['ptModal', 'molModal', 'bldModal', 'nucModal']) $(id).addEventListener('click', (e) => { if (e.target.id === id) hideModal(id); });
  $('molBuild').onclick = () => openMolBuilder();
  builderInit();
  myMolsLoad();
  setInterval(wakeTick, 1000); document.addEventListener('visibilitychange', wakeTick); // (screen wake lock)
  myIsoLoad();
  let startPreset = 'soup';
  const hash = (location.hash || '').slice(1);
  if (hash && PRESETS[hash]) startPreset = hash;
  else { const sp = store('preset'); if (sp && PRESETS[sp]) startPreset = sp; }
  const tab = store('tab'); showTab(tab && ['lab', 'inspect', 'data', 'log', 'physics'].includes(tab) ? tab : 'lab');
  // the start (Settings → General): the main menu, where you left off, or the last setup afresh; a link to a setup or
  // a shared world opens that at once
  const direct = !!hash || window.AF_NO_MENU;
  loadPreset(startPreset); buildToolOpts();
  setRunning(true);
  let prev = crashPrev(); // (the last session froze or crashed: offer its autosave rather than carry on into it)
  // 1.35.1: a heartbeat only seconds old may be another window of the game, still running (the same file opened twice:
  // the owner's "stopped unexpectedly" on opening 1.35.0, the other window's oven beating every 2 s). Wait and see: if
  // that window beats again or says goodbye, it was alive; only if it stays silent is it reported.
  if (prev && !prev.midFrame && prev.win && Date.now() - prev.at < 8000) {
    const was = prev, t0 = Date.now(); prev = null;
    const look = setInterval(() => { // (every 250 ms for 5 s: this window beats into the same place too)
      let b; try { b = JSON.parse(store('beat') || 'null'); } catch (e) { b = null; }
      if ((b && b.win === was.win) || store('bye') === was.win || CRASH.open) { clearInterval(look); return; } // (alive, or left normally)
      if (Date.now() - t0 > 5000) { clearInterval(look); if (!window.AF_NO_MENU) crashRecover(was); }
    }, 250);
  }
  const menu = !direct && SET.start === 'menu';
  if (menu) showMainMenu(); // (before UI.started, so it keeps the last session's autosave: it saved the fresh start setup over it, and Continue and the crash dialog brought that back, 1.23.1)
  UI.started = true;
  if (!menu && !direct && SET.start === 'last' && !prev) restoreAutosave();
  if (prev && !window.AF_NO_MENU) crashRecover(prev);
  if (!direct && SET.start !== 'menu' && !store('toured')) setTimeout(tourStart, 600);
  UI.last = performance.now();
  requestAnimationFrame(frame);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
