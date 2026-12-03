// Bundles the sources into one self-contained page body for publishing.
const fs = require('fs');
const path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const strip = (s) => s.replace(/^'use strict';\s*/m, '').replace(/if \(typeof module !== 'undefined'\) module\.exports = [\s\S]*?;\s*$/m, '');
const FILES = ['molecules.gen.js', 'objects.gen.js', 'objects3.gen.js', 'lattice.gen.js', 'setshots.gen.js', 'data.js', 'info.js', 'atomic.js', 'solver.js', 'orbitals.js', 'wasm.js', 'engine.js', 'xtb.js', 'fci.js', 'gxtb.js', 'bo.js', 'bometal.js', 'sites.js', 'fwave.js', 'xforces.js', 'pold.js', 'bec.js', 'threads.js', 'hep.js', 'props.js', 'chips.js', 'render.js', 'gl.js', 'view3d.js', 'builder.js', 'design.js', 'ui.js'];
// the WebAssembly kernel (kernel/, built by GitHub Actions into src/wasm/kernel.wasm) is embedded first, for wasm.js
const wasmFile = path.join(__dirname, 'src', 'wasm', 'kernel.wasm'), plainFile = path.join(__dirname, 'src', 'wasm', 'kernel-plain.wasm');
const wasmConst = `/* ---- kernel.wasm ---- */\nconst KERNEL_WASM_B64 = ${fs.existsSync(wasmFile) ? JSON.stringify(fs.readFileSync(wasmFile).toString('base64')) : 'null'};\nconst KERNEL_PLAIN_WASM_B64 = ${fs.existsSync(plainFile) ? JSON.stringify(fs.readFileSync(plainFile).toString('base64')) : 'null'};`;
// and the g-xTB module (gx/, src/wasm/gxtb.wasm), for gxtb.js: compiled only when quantum method 6 is chosen
const gxFile = path.join(__dirname, 'src', 'wasm', 'gxtb.wasm');
const gxConst = `/* ---- gxtb.wasm ---- */\nconst GXTB_WASM_B64 = ${fs.existsSync(gxFile) ? JSON.stringify(fs.readFileSync(gxFile).toString('base64')) : 'null'};`;
// the pair kernel's text (engine.js, between the markers) is embedded for the worker threads (threads.js)
const eng = src('engine.js'), k0 = eng.indexOf('/* ======================================================================== PAIR KERNEL BEGIN'), k1 = eng.indexOf('/* ======================================================================== PAIR KERNEL END */');
if (k0 < 0 || k1 < 0) throw new Error('pair kernel markers not found in engine.js');
const kernel = `/* ---- pair kernel for the workers ---- */\nconst PAIR_KERNEL_SRC = ${JSON.stringify(eng.slice(k0, k1))};`;
// other people's work (1.39.6): THIRD-PARTY-NOTICES.md and the licence texts it names, shown in Help; a page handed on
// alone still carries them (the notices' paragraphs unwrapped: the Help box wraps them itself)
// (1.44.1: LICENSE.md first, the terms of the whole; the two GNU texts moved from the top folder into LICENSES/, where GitHub
// no longer takes them for the licence of everything here)
const NOTICE_FILES = [['LICENSE.md', 'Atom Forge: its licence'], ['THIRD-PARTY-NOTICES.md', 'Notices'], ['LICENSES/LGPL-3.0.txt', 'GNU Lesser General Public License, version 3'], ['LICENSES/GPL-3.0.txt', 'GNU General Public License, version 3'], ['LICENSES/Apache-2.0.txt', 'Apache License, version 2.0'], ['gx/axtb/NOTICE', 'axtb: upstream work (its own notice)'], ['gx/CRATES.md', 'Rust crates in the g-xTB module, their licences']];
const notices = `/* ---- notices and licence texts ---- */\nconst AF_NOTICES = ${JSON.stringify(NOTICE_FILES.map(([f, t]) => '=== ' + t + ' (' + f + ') ===\n\n' + (/\.md$/.test(f) && f !== 'gx/CRATES.md' ? fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/([^\n])\n[ \t]*(?=[^\n\-|# \t])/g, '$1 ') : fs.readFileSync(path.join(__dirname, f), 'utf8')).trim()).join('\n\n\n'))};`;
// the source of the LGPL parts (1.44.1; tools/lgplzip.js makes src/lgpl-source.zip): in the page, so that it goes wherever
// the page goes and Help can hand it over without any site
const lgplFile = path.join(__dirname, 'src', 'lgpl-source.zip');
const lgplConst = `/* ---- the source of the LGPL parts (a zip archive) ---- */\nconst AF_LGPL_ZIP_B64 = ${fs.existsSync(lgplFile) ? JSON.stringify(fs.readFileSync(lgplFile).toString('base64')) : 'null'};`;
const js = wasmConst + '\n' + gxConst + '\n' + notices + '\n' + lgplConst + '\n' + FILES.map(f => `/* ---- ${f} ---- */\n` + strip(src(f))).join('\n') + '\n' + kernel;
const out = src('shell.html') + '\n' + src('body.html') + '\n<script>\n\'use strict\';\n' + js + '\n</script>\n';
fs.writeFileSync(path.join(__dirname, 'dist', 'atom-forge.html'), out);
fs.writeFileSync(path.join(__dirname, 'dist', 'bundle-check.js'), '\'use strict\';\n' + js);
console.log('wrote', out.length, 'bytes');
