#!/usr/bin/env node
/* gx/CRATES.md: the Rust crates compiled into the g-xTB module (src/wasm/gxtb.wasm) besides axtb's own, each with its
   licence and its licence file's text (their MIT licences ask for the notice with every copy). From `cargo tree` (the
   module's target, without build-time and macro crates) and the crates' own files in cargo's registry.
   Usage (after a build in gx/): node tools/gxnotices.js > gx/CRATES.md */
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const gx = path.join(__dirname, '..', 'gx');
const tree = execFileSync('cargo', ['tree', '--target', 'wasm32-wasip1', '-e', 'normal', '--prefix', 'depth', '-f', ' {p}'], { cwd: gx }).toString().split('\n').filter(Boolean);
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1'], { cwd: gx, maxBuffer: 1 << 28 }).toString());
const pk = new Map(meta.packages.map((p) => [p.name + ' ' + p.version, p]));
const seen = new Map(); let skip = Infinity;
for (const l of tree) {
  const m = /^(\d+) (\S+) v(\S+)(.*)$/.exec(l); if (!m) continue; const d = +m[1];
  if (d > skip) continue; skip = Infinity;
  if (/\(proc-macro\)/.test(m[4])) { skip = d; continue; } // (a macro crate and what only it needs run at build time: not in the module)
  if (/\(\/.*\)/.test(m[4])) continue; // (axtb's crates and the wrapper: gx/axtb/NOTICE)
  seen.set(m[2] + ' ' + m[3], pk.get(m[2] + ' ' + m[3]));
}
const pick = (dir, lic) => { const fsn = fs.readdirSync(dir).filter((f) => /^(LICEN[SC]E|COPYING|UNLICENSE)/i.test(f)).sort();
  const want = /MIT/.test(lic) ? fsn.find((f) => /MIT/i.test(f)) || fsn.find((f) => !/APACHE|ZLIB|UNICODE/i.test(f)) : fsn[0]; return want || fsn[0] || null; };
const texts = new Map(), rows = [];
for (const [k, p] of [...seen].sort()) {
  if (!p) throw new Error('no metadata for ' + k);
  const dir = path.dirname(p.manifest_path), f = pick(dir, p.license || ''), used = /MIT/.test(p.license || '') ? 'MIT' : p.license;
  let t = f ? fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, '').trim() : null;
  if (!t) { if (used !== 'MIT') throw new Error('no licence file for ' + k); t = '(the crate carries no licence file; its Cargo.toml says: ' + p.license + ')'; }
  if (!texts.has(t)) texts.set(t, []); texts.get(t).push(k);
  rows.push(`| ${p.name} | ${p.version} | ${p.license} | ${used} | ${p.repository || ''} |`);
}
let out = '# Rust crates in the g-xTB module\n\nCompiled into `src/wasm/gxtb.wasm` besides axtb (whose own notice is `gx/axtb/NOTICE`). Made by `node tools/gxnotices.js`.\nWhere a crate offers a choice of licences, Atom Forge takes the one in the fourth column.\n\n| Crate | Version | Its licence | Taken under | Source |\n|---|---|---|---|---|\n' + rows.join('\n') + '\n';
out += '| Rust standard library (std, core, alloc) | the building compiler\'s | MIT OR Apache-2.0 | MIT | https://github.com/rust-lang/rust |\n\n## Licence texts\n';
for (const [t, ks] of texts) out += '\n### ' + ks.join(', ') + '\n\n```\n' + t + '\n```\n';
out += '\n### Rust standard library\n\n```\nCopyrights in the Rust project are retained by their contributors (rust-lang/rust, COPYRIGHT).\n\nPermission is hereby granted, free of charge, to any\nperson obtaining a copy of this software and associated\ndocumentation files (the "Software"), to deal in the\nSoftware without restriction, including without\nlimitation the rights to use, copy, modify, merge,\npublish, distribute, sublicense, and/or sell copies of\nthe Software, and to permit persons to whom the Software\nis furnished to do so, subject to the following\nconditions:\n\nThe above copyright notice and this permission notice\nshall be included in all copies or substantial portions\nof the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF\nANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED\nTO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A\nPARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT\nSHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY\nCLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION\nOF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR\nIN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER\nDEALINGS IN THE SOFTWARE.\n```\n';
process.stdout.write(out);
