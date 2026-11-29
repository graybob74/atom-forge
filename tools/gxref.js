#!/usr/bin/env node
/* tests/fixtures/gxtb-ref.json: g-xTB 2.0.1 energies, gradients and charges from the unchanged axtb program
   (github.com/atomsforhumanity/axtb at the commit gx/README.md names, built from its own source:
   `cargo build --profile dist -p axtb-cli`), which the game's module (gx/, with Atom Forge's changes) must reproduce.
   Usage: node tools/gxref.js /path/to/axtb > tests/fixtures/gxtb-ref.json
   Lengths in Å here, in bohr to the program (its own CODATA 2022 factor); energies Hartree, gradients Hartree/bohr. */
const { execFileSync } = require('child_process');
const AX = process.argv[2]; if (!AX) { console.error('usage: node tools/gxref.js /path/to/axtb'); process.exit(2); }
const BOHR = 0.529177210544;
const mols = {
  water: { Z: [8, 1, 1], xyz: [[0, 0, 0], [0.7572, 0.5865, 0], [-0.7572, 0.5865, 0]], q: 0 },
  ammonia: { Z: [7, 1, 1, 1], xyz: [[0, 0, 0.1173], [0, 0.9377, -0.2737], [0.8121, -0.4689, -0.2737], [-0.8121, -0.4689, -0.2737]], q: 0 },
  methane_bent: { Z: [6, 1, 1, 1, 1], xyz: [[0, 0, 0], [0.64, 0.64, 0.62], [-0.62, -0.63, 0.63], [-0.6, 0.66, -0.63], [0.7, -0.6, -0.6]], q: 0 },
  hydroxide: { Z: [8, 1], xyz: [[0, 0, 0], [0.97, 0.05, 0]], q: -1 },
  oh_radical: { Z: [8, 1], xyz: [[0, 0, 0], [0.97, 0, 0]], q: 0 },
  hydronium: { Z: [8, 1, 1, 1], xyz: [[0, 0, 0.08], [0.93, 0, -0.22], [-0.47, 0.81, -0.22], [-0.47, -0.8, -0.24]], q: 1 },
  co2_flat: { Z: [6, 8, 8], xyz: [[0, 0, 0], [1.17, 0.02, 0], [-1.15, 0.03, 0]], q: 0 },
  water_dimer: { Z: [8, 1, 1, 8, 1, 1], xyz: [[-1.551, -0.1145, 0], [-1.934, 0.7625, 0], [-0.5997, 0.0407, 0], [1.3506, 0.1115, 0], [1.6804, -0.3737, -0.7586], [1.6804, -0.3737, 0.7586]], q: 0 },
  hcl_nacl: { Z: [1, 17, 11, 17], xyz: [[0, 0, 0], [1.29, 0, 0], [3.6, 0.4, 0], [5.9, 0.9, 0.2]], q: 0 },
};
const out = { made: 'node tools/gxref.js: axtb --json, method gxtb-v2.0.1, its own settings', version: execFileSync(AX, ['--version']).toString().trim(), bohr: BOHR, mols: {} };
for (const [k, m] of Object.entries(mols)) {
  const req = { method: 'gxtb-v2.0.1', numbers: m.Z, positions: m.xyz.map((p) => p.map((x) => x / BOHR)), charge: m.q, gradient: true };
  const r = JSON.parse(execFileSync(AX, ['--json'], { input: JSON.stringify(req) }).toString());
  if (r.error) throw new Error(k + ': ' + r.error.message);
  out.mols[k] = { Z: m.Z, xyz: m.xyz, q: m.q, E: r.energy, grad: r.gradient, charges: r.charges };
}
console.log(JSON.stringify(out));
