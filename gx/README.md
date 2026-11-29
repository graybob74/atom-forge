# gx — Atom Forge's g-xTB module

Quantum method 6 ("g-xTB", PERF-NOTES planned item 122) is g-xTB 2.0.1 as **axtb** computes it, compiled to
WebAssembly and embedded in the page.

- `axtb/` — the parts of axtb that g-xTB needs (the crates `base`, `axtb`, `d4`, `solvation`, `gxtb` and the g-xTB
  parameter tables), taken from https://github.com/atomsforhumanity/axtb at commit
  `65d0f64a9a8211f73b0738ff908b7a414975f50b` (2026-11-19). axtb is free software under the GNU Lesser General Public
  License, version 3 or later (`axtb/COPYING.LESSER`, `axtb/COPYING`); its `axtb/NOTICE` and each crate's `NOTICE` say
  whose work it carries and on what terms, and are part of it. Left out: the crates the module does not use (`gfnff`,
  `driver`, the command-line program, the Python package), the tests and their reference data, and `third_party/` (axtb's
  patched copies of two of faer's crates, a cache-size detection for its own program: the module uses crates.io's).
- `CRATES.md` — the other Rust crates compiled into the module and their licence texts (`node tools/gxnotices.js`).
- `src/lib.rs`, `Cargo.toml` — Atom Forge's wrapper: a C interface over one calculator per cluster of atoms
  (`gx_new`, `gx_sp`, `gx_take`, `gx_part`, `gx_nao`, `gx_reset`, `gx_drop`, `gx_error`, `gx_alloc`, `gx_dealloc`). Same licence as axtb.
- The JavaScript side is `src/gxtb.js`; the built module is `src/wasm/gxtb.wasm`.

## What Atom Forge changed in axtb

Every changed place carries a comment beginning `(Atom Forge:`. `git diff` against the upstream commit shows them all.

1. **An outside potential per atom** (`crates/gxtb/src/scf.rs`, `gradient.rs`, `calculator.rs`): the game's quantum
   atoms sit among charges that are not in the calculation. `Calculator::vext` (Hartree per unit charge, one value per
   atom, or `None`) adds `E_ext = Σ_A v_A q_A` (q the Mulliken charge) to the energy and `v_A` to the potential of
   every shell of atom A in the SCF and in the gradient's potential terms. With `None`, every number is upstream's.
   The analytic Hessian (`analytic.rs`) does not know of it; the game does not use it.
2. **`Calculator::nao()`** (`calculator.rs`): the number of orbitals, for the game's cost limits.
3. **Spins the game chooses** (`scf.rs`, `calculator.rs`; stage 2). axtb computes one spin state at a time, and with
   no unpaired electron a closed shell. Added: `Calculator::unrestricted` (two spin channels also with no unpaired
   electron), `Calculator::seed` / `Setup::seed_mag` (a magnetization per atom that a fresh start begins from and a
   start from a state is nudged by), and a start taken from a state with the other number of channels (one total
   density as two halves, two channels as their sum). With these off, every number is upstream's. The rest of the
   spin handling is the wrapper's and the game's: `gx_part` in `src/lib.rs` builds the start in which the two
   electrons of one orbital are parted (one spin's orbital turned toward the lowest empty one, the other's away),
   `gx_take` hands one calculator's state to another, and `gxSpin` in the game's `src/bo.js` decides which state a
   cluster is in.
4. **`Cargo.toml`**: the workspace cut to the five crates above.

## Building

```
rustup target add wasm32-wasip1
cd gx && cargo build --release --lib --target wasm32-wasip1
cp target/wasm32-wasip1/release/atom_forge_gxtb.wasm ../src/wasm/gxtb.wasm
cd .. && node build.js
```

`.github/workflows/gxtb.yml` does the same on a push that touches `gx/` and commits the module. The module imports six
WASI functions (`environ_get`, `environ_sizes_get`, `clock_time_get`, `fd_write`, `proc_exit`, `sched_yield`), which
`src/gxtb.js` supplies; it uses one thread and no random numbers.

To run Atom Forge with a changed axtb: change the source here, build as above, and open `dist/atom-forge.html`.
