# The source of the LGPL parts of Atom Forge

Atom Forge contains other people's work under the GNU Lesser General Public License, version 3 or later. This archive
comes with the game (Help → Other people's work → Download the source) and holds the source of those parts as Atom
Forge uses them, changes included, and what you need to run the game with versions of your own. The licence gives
that right to everyone who receives the game.

## What is here

- `tools/xtb/` — the quantum-bonds code: GFN1-xTB and GFN2-xTB with their D3 and D4 dispersion, translated into
  JavaScript from tblite, simple-dftd3 and dftd4 (some tables from mctc-lib, Apache License 2.0).
- `gx/` — the g-xTB module: the parts of axtb that g-xTB needs, with Atom Forge's changes (each marked with a comment
  beginning `(Atom Forge:`) and its wrapper, in Rust. `gx/README.md` lists the changes; `gx/CRATES.md` lists the other
  crates compiled in, with their licences.
- `.github/workflows/gxtb.yml` — the exact commands the module is built with.
- `LICENSES/` — the licence texts. `THIRD-PARTY-NOTICES.md` — what came from where. `LICENSE.md` — which terms cover
  what in the game as a whole (the game's own code is not under these licences).

## Running the game with your own version

The game is one page of plain text (`index.html`, or `atom-forge.html`; in the Windows app, the page beside the
program). Both parts sit in it as marked blocks, so a changed part goes in by replacing its block.

**The quantum-bonds code.** Change the files in `tools/xtb/`, then join them: `node tools/xtb/mksrc.js` writes
`src/xtb.js` (make the folder `src` first). In the page, replace everything from the line `/* ---- xtb.js ---- */` up
to the next line that begins `/* ---- ` with that line followed by your `src/xtb.js`.

**The g-xTB module.** Change the files in `gx/`, then build it with Rust: in `gx/`,
`cargo build --release --lib --target wasm32-wasip1 --locked`. The module is
`gx/target/wasm32-wasip1/release/atom_forge_gxtb.wasm`. In the page, the line that begins
`const GXTB_WASM_B64 = "` holds the module as base64 text between the quotation marks: replace that text with the
base64 of your module (`base64 -w0 atom_forge_gxtb.wasm`).

Open the changed page in a browser: it is the game with your version. In Settings → Experimental, Bond orders →
Quantum uses the first part and Quantum method → g-xTB the second.
