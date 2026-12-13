'use strict';
/* 1.46: the outside review of 2026-12-12 (A1–A7) and the Measure tool's bar. In the page (dist/atom-forge.html):
   autosave  a chamber too big for the page's storage (95,001 atoms, over 4.5 million characters) is kept and comes back
             with Continue, not the older autosave (A1)
   squeeze   a box saved while its walls are moving in opens with them where they were and goes on squeezing (A2)
   smallbox  a 5 Å box (flat) and a 5 Å cube (3-D) open at 5 Å (A3)
   massspec  the mass spectrometer's 200,000 T field survives a reload (A4)
   ke3d      in 3-D the hover label and the right-click menu count motion in depth (A5)
   magnets   51 magnets saved, 51 back (A6)
   place     Cellulose in an empty 5,000 Å box is placed quickly, where it would have been (A7)
   measure   the bar's distance and angle follow the particles (1.46)
   Run by t_features or alone: node tests/f_146.js [part …] */
const PARTS = {};
const own = async (page) => { if (page) return { page, close: async () => {} }; const { openPage } = require('./browser'); const o = await openPage({ settle: 800 }); return { page: o.page, close: () => o.browser.close() }; };
const rt = 'JSON.parse(JSON.stringify(worldToJSON()))'; // (a save and a reload, as a file or the autosave makes it)

PARTS.autosave = async (page, check) => {
  const o = await own(page);
  const r = await o.page.evaluate(async () => {
    const wait = (ms) => new Promise(res => setTimeout(res, ms)), out = {};
    SET.autosave = true; UI.started = true; UI.menu = false;
    loadPreset('empty'); addAtom('Ar', 0, 0); autosave(); out.small = (autosaved() || {}).parts ? autosaved().parts.length : null;
    setMaxParts(100000); loadPreset('empty'); W.box.w = W.box.tw = 3000; W.box.h = W.box.th = 3000;
    for (let i = 0; i < 95001; i++) addAtom('Ar', -1450 + (i % 300) * 9.6 + Math.random() * 0.5, -1450 + Math.floor(i / 300) * 9.1 + Math.random() * 0.5);
    out.staged = W.parts.filter(p => !p.dead).length; out.chars = JSON.stringify(worldToJSON()).length;
    autosave(); await wait(2500);
    loadPreset('empty'); out.before = W.parts.filter(p => !p.dead).length;
    let cb = null; const r = restoreAutosave(ok => { cb = ok; }); for (let k = 0; k < 60 && cb === null; k++) await wait(200);
    out.ret = r; out.back = W.parts.filter(p => !p.dead).length;
    setMaxParts(4000); loadPreset('empty'); try { localStorage.removeItem('atomforge.autosave'); } catch (e) {}
    return out;
  });
  await o.close();
  check(r.small === 1 && r.chars > 4.5e6 && r.back === r.staged, `1.46 A1: a chamber of ${r.staged.toLocaleString('en-US')} atoms (${(r.chars / 1e6).toFixed(2)} million characters, past what the page's storage holds) is autosaved and Continue brings back all of them`,
    `1.46 A1 autosave: ${JSON.stringify(r)}`);
};
PARTS.squeeze = async (page, check) => {
  const o = await own(page);
  const r = await o.page.evaluate((rt) => {
    const out = {};
    for (const d3 of [false, true]) {
      loadPreset(d3 ? 'd3empty' : 'empty'); setRunning(false); for (const p of W.parts) p.dead = true; W.parts.length = 0;
      W.box.w = 90; W.box.tw = 40; W.box.h = W.box.th = 60; if (d3) { W.box.d = W.box.td = 60; }
      const ps = [31, 37, 43].map(x => { const a = addAtom('He', x, 0); a.vx = a.vy = 0; if (d3) a.vz = 0; return a; });
      const d = eval(rt); worldFromJSON(d);
      const xs = W.parts.filter(p => !p.dead).map(p => +p.x.toFixed(3));
      let dmin = Infinity; for (let s = 0; s < 400; s++) { step(0.05); }
      const L = W.parts.filter(p => !p.dead); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) dmin = Math.min(dmin, Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y, (L[i].z || 0) - (L[j].z || 0)));
      out[d3 ? 'd3' : 'flat'] = { xs, wAfterLoad: +d.box.w, walls: +W.box.w.toFixed(2), target: W.box.tw, closestAfter: +dmin.toFixed(2) };
    }
    return out;
  }, rt);
  await o.close();
  const ok = (q) => q.xs.join() === '31,37,43' && q.closestAfter > 1;
  check(ok(r.flat) && ok(r.d3), `1.46 A2: a box saved while its walls move from 90 to 40 Å opens with three helium atoms where they were (31, 37, 43 Å), flat and 3-D, and the walls go on in; afterwards the closest pair is ${r.flat.closestAfter} Å (flat), ${r.d3.closestAfter} Å (3-D)`,
    `1.46 A2 squeeze: ${JSON.stringify(r)}`);
};
PARTS.smallbox = async (page, check) => {
  const o = await own(page);
  const r = await o.page.evaluate((rt) => {
    loadPreset('empty'); W.box.w = W.box.tw = 5; W.box.h = W.box.th = 5; addAtom('H', 0, 0); worldFromJSON(eval(rt));
    const flat = [W.box.w, W.box.h, W.box.tw, W.box.th];
    loadPreset('d3empty'); for (const p of W.parts) p.dead = true; W.parts.length = 0; W.box.w = W.box.tw = W.box.h = W.box.th = W.box.d = W.box.td = 5; addAtom('H', 0, 0); worldFromJSON(eval(rt));
    return { flat, d3: [W.box.w, W.box.h, W.box.d] };
  }, rt);
  await o.close();
  check(r.flat.every(v => v === 5) && r.d3.every(v => v === 5), '1.46 A3: a 5 × 5 Å box and a 5 × 5 × 5 Å cube open at 5 Å', `1.46 A3 smallbox: ${JSON.stringify(r)}`);
};
PARTS.massspec = async (page, check) => {
  const o = await own(page);
  const r = await o.page.evaluate((rt) => { loadPreset('massspec'); const b0 = W.Bz; worldFromJSON(eval(rt)); return { before: b0, after: W.Bz, sources: W.sources.length }; }, rt);
  await o.close();
  check(r.before === 2e5 && r.after === 2e5 && r.sources === 4, `1.46 A4: the mass spectrometer reopens at ${r.after.toLocaleString('en-US')} T with its 4 sources`, `1.46 A4 massspec: ${JSON.stringify(r)}`);
};
PARTS.ke3d = async (page, check) => {
  const o = await own(page);
  const r = await o.page.evaluate(() => {
    loadPreset('d3empty'); setRunning(false); for (const p of W.parts) p.dead = true; W.parts.length = 0;
    const p = spawnSpec(SPEC_P, 0, 0)[0], q = spawnSpec(SPEC_P, 20, 0)[0]; for (const a of [p, q]) { a.vx = a.vy = a.vz = 0; }
    const v = Math.sqrt(2 * 1 / p.m); p.vz = v; q.vx = v;
    const read = (a) => { const pk = pickAt; pickAt = () => a; try { updateHover(0, 0); } finally { pickAt = pk; } const tip = $('tip').textContent.replace(/\s+/g, ' '), qm = qmParticle(a); return { tip: tip.slice(0, 120), engine: keOf(a).toFixed(2), hover: (/KE ([0-9.]+ [a-zµ]*eV)/.exec(tip) || [])[1], menu: (/KE ([0-9.]+ [a-zµ]*eV)/.exec(qm) || [])[1] }; };
    return { depth: read(p), sideways: read(q) };
  });
  await o.close();
  check(r.depth.hover === r.sideways.hover && r.depth.menu === r.sideways.menu && /^1\.0+ eV$/.test(r.depth.hover || ''), `1.46 A5: in 3-D a proton with 1 eV along the depth shows ${r.depth.hover} on hover and ${r.depth.menu} in the right-click menu, as one moving sideways (${r.sideways.hover})`,
    `1.46 A5 ke3d: ${JSON.stringify(r)}`);
};
PARTS.magnets = async (page, check) => {
  const o = await own(page);
  const r = await o.page.evaluate((rt) => { loadPreset('empty'); W.box.w = W.box.tw = 600; W.box.h = W.box.th = 600; for (let i = 0; i < 51; i++) W.magnets.push({ x: -250 + (i % 10) * 50, y: -250 + Math.floor(i / 10) * 50, R: 10, B: 1000 }); const d = eval(rt); worldFromJSON(d); return { saved: d.magnets.length, back: W.magnets.length }; }, rt);
  await o.close();
  check(r.saved === 51 && r.back === 51, '1.46 A6: 51 magnets saved, 51 back', `1.46 A6 magnets: ${JSON.stringify(r)}`);
};
PARTS.place = async (page, check) => {
  const o = await own(page);
  const r = await o.page.evaluate(() => {
    const out = {};
    for (const side of [300, 5000]) {
      const ms = [];
      for (let k = 0; k < 3; k++) { loadPreset('empty'); setRunning(false); W.box.w = W.box.tw = W.box.h = W.box.th = side; const t = performance.now(); const ps = placeObject({ kind: 'mol', mol: 'cellulose' }, 0, 0); ms.push(Math.round(performance.now() - t)); out['n' + side] = ps.length; }
      out['ms' + side] = ms;
    }
    // a click on a crowded spot: the object goes to the nearest clear one, as it always did
    loadPreset('empty'); setRunning(false); W.box.w = W.box.tw = W.box.h = W.box.th = 400; placeObject({ kind: 'mol', mol: 'cellulose' }, 0, 0);
    const t = performance.now(), ps = placeObject({ kind: 'mol', mol: 'cellulose' }, 0, 0); out.crowdedMs = Math.round(performance.now() - t);
    out.second = ps.length ? [ps.reduce((s, p) => s + p.x, 0) / ps.length, ps.reduce((s, p) => s + p.y, 0) / ps.length].map(v => +v.toFixed(6)) : null;
    return out;
  });
  await o.close();
  check(r.n5000 === 129 && Math.max(...r.ms5000) < 400, `1.46 A7: Cellulose (129 atoms) into an empty 5,000 Å box in ${r.ms5000.join(', ')} ms (a 300 Å box: ${r.ms300.join(', ')} ms); onto a crowded spot ${r.crowdedMs} ms, to the nearest clear spot (${r.second})`,
    `1.46 A7 place: ${JSON.stringify(r)}`);
};
PARTS.measure = async (page, check) => {
  const o = await own(page);
  const r = await o.page.evaluate(async () => {
    loadPreset('empty'); const ps = spawnSpec({ kind: 'mol', mol: 'H2O' }, 0, 0); setRunning(true);
    setTool('measure'); const h = ps.filter(p => p.Z === 1), ox = ps.find(p => p.Z === 8); R.measure = [h[0], ox, h[1]]; buildToolOpts();
    const bar = () => (document.querySelector('#toolopts .num') || {}).textContent;
    const a = bar(); h[0].x += 0.3; h[0].ox = h[0].x; await new Promise(res => setTimeout(res, 1200)); setRunning(false); await new Promise(res => setTimeout(res, 700)); const b = bar();
    const label = measureText(); setTool('place'); return { atClick: a, later: b, picture: label };
  });
  await o.close();
  check(r.atClick !== r.later && r.later === r.picture, `1.46 the Measure bar follows the atoms: "${r.atClick}" at the click, "${r.later}" a second later, as the label in the picture`,
    `1.46 measure: ${JSON.stringify(r)}`);
};
module.exports = async function f146(page, check, say, openPage, only) {
  for (const [k, f] of Object.entries(PARTS)) {
    if (only && only.length && !only.includes(k)) continue;
    try { await f(page, check); } catch (e) { check(false, '', `1.46 ${k}: ${e.message.split('\n')[0]}`); }
  }
};
if (require.main === module) (async () => {
  let fails = 0; const check = (ok, good, bad) => { if (ok) console.log('  ' + good); else { fails++; console.log('FAIL ' + bad); } };
  await module.exports(null, check, null, null, process.argv.slice(2));
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();
