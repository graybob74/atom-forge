# Atom Forge: other people's work inside it

This file covers the quantum-bonds code (Settings → Experimental → Bond orders → Quantum). The rest of the game
(the desktop shell's Rust crates, the data tables) has not been gone through for this file yet.

## Shipped in the page and the Windows app

The quantum-bonds methods are translations into JavaScript of published open-source Fortran programs. A translation
is a modified version of the original, so these files are distributed under the originals' licence, the GNU Lesser
General Public License, version 3 or (at your option) any later version (LGPL-3.0-or-later). Its text is in
`LICENSES/LGPL-3.0.txt`, and the GNU General Public License it builds on in `LICENSES/GPL-3.0.txt`.

| Original | Licence | What was taken | Where it is here |
| --- | --- | --- | --- |
| [tblite](https://github.com/tblite/tblite) (commit c6f66b9) | LGPL-3.0-or-later | GFN1-xTB and GFN2-xTB: parameters, Hamiltonian, integrals, electrostatics, repulsion, self-consistent charges, gradients; spin polarization | `tools/xtb/gfn1.js`, `gfn2.js`, `spin.js`, `gfn2-data.js`, `spin-data.js` |
| [simple-dftd3](https://github.com/dftd3/simple-dftd3) | LGPL-3.0-or-later | D3 dispersion with rational damping, its reference tables | `tools/xtb/d3.js`, `d3-data.js` |
| [dftd4](https://github.com/dftd4/dftd4) (commit 1107ea7) | LGPL-3.0-or-later | D4 dispersion as GFN2-xTB uses it, its reference tables | `tools/xtb/d4.js`, `d4-data.js` |
| [mctc-lib](https://github.com/grimme-lab/mctc-lib) (commit 73fc4ca) | Apache-2.0 (`LICENSES/Apache-2.0.txt`) | covalent and atomic radii, Pauling electronegativities, coordination-number functions | inside the files above |

`src/xtb.js` is those files joined by `node tools/xtb/mksrc.js`, and the page (`dist/atom-forge.html`) and the Windows
app contain it. What was changed against the originals: translated from Fortran to JavaScript, molecules only (no
periodic cells, no solvation), the game's own options added (an outside potential per atom, one Fermi level for both
spins and a stability probe, warm starts); the history is in `PERF-NOTES.md` (1.22, 1.26, 1.28.3) and in git.

The methods themselves: GFN1-xTB (Grimme, Bannwarth, Shushkov, J. Chem. Theory Comput. 13, 1989 (2017)); GFN2-xTB
(Bannwarth, Ehlert, Grimme, J. Chem. Theory Comput. 15, 1652 (2019)); spin-polarized GFN-xTB (Neugebauer, Bädorf,
Ehlert, Hansen, Grimme, J. Comput. Chem. 44, 2120 (2023)).

**Changing these parts yourself.** The LGPL gives everyone who receives the page or the app the right to change the
LGPL parts and run the game with their version. Everything needed comes with the game (Help → Other people's work →
Download the source of the LGPL parts: an archive with these files and a README that says how to put a changed
version into the page) and is in this repository, https://github.com/graybob74/atom-forge: edit the files in
`tools/xtb/`, run `node tools/xtb/mksrc.js`, then `node build.js` (and `desktop/` for the Windows app).

### g-xTB, through axtb (a WebAssembly module in the page)

The page and the Windows app also carry `src/wasm/gxtb.wasm`: g-xTB 2.0.1 (T. Froitzheim, M. Müller, A. Hansen,
S. Grimme, ChemRxiv 2025, doi:10.26434/chemrxiv-2025-bjxvt) as [axtb](https://github.com/atomsforhumanity/axtb)
computes it, compiled from Rust. It is the game's quantum method "g-xTB" (Settings → Experimental → Quantum method; PERF-NOTES, 1.39.6
and planned item 122).

- axtb (commit 65d0f64a9a8211f73b0738ff908b7a414975f50b) is under LGPL-3.0-or-later. Its `NOTICE` says whose work it
  carries (xtb, tblite, dftd4, mctc-lib, multicharge, g-xTB) and on what terms, among them the permission of g-xTB's
  authors to distribute its g-xTB parts and parameters under LGPL-3.0-or-later; it is kept whole in `gx/axtb/NOTICE`
  and shown with the licence texts in the game's Help.
- The source the module is built from is in this repository: `gx/axtb/` (axtb's crates `base`, `axtb`, `d4`,
  `solvation`, `gxtb`) with Atom Forge's changes, each marked in the source and listed in `gx/README.md` (an outside
  potential per atom, the orbital count, spin states the game chooses), and Atom Forge's wrapper `gx/src/lib.rs`, under the same licence.
- The other Rust crates compiled into the module (faer, rayon and the crates they need, the Rust standard library)
  are under the MIT licence or offer it; `gx/CRATES.md` lists them with their licence texts.

**Changing it yourself.** Edit the source in `gx/`, build it as `gx/README.md` says (`cargo build --release --lib
--target wasm32-wasip1`), copy the module to `src/wasm/gxtb.wasm` and run `node build.js`.

## Used for checking only, not shipped

- Reference energies and geometries from [GMTKN55](https://github.com/grimme-lab/GMTKN55) (W4-11, BH76, WATER27, S22
  and others), data under CC-BY-4.0: L. Goerigk, A. Hansen, C. Bauer, S. Ehrlich, A. Najibi, S. Grimme, Phys. Chem.
  Chem. Phys. 19, 32184 (2017). Numbers from it are quoted in `PERF-NOTES.md` and in `tests/`.
- tblite and xtb were run to produce reference values (`tools/xtb-ref/`), and the unchanged axtb program for g-xTB's
  (`tools/gxref.js`, `tests/fixtures/gxtb-ref.json`); none of these programs is in the repository or the game.
