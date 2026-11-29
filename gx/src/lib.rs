// SPDX-License-Identifier: LGPL-3.0-or-later
//! Atom Forge's g-xTB module (PERF-NOTES item 122): axtb's g-xTB 2.0.1 behind a C interface, compiled to WebAssembly
//! (`wasm32-wasip1`; the page gives it the six WASI imports it names: a clock, an empty environment, exit) and
//! embedded in the page as `GXTB_WASM_B64` (src/gxtb.js is the JavaScript side). One calculator per cluster of
//! member atoms; each single point starts from the calculator's last converged state, as the game's warm start
//! does. Lengths in bohr, energies in Hartree, gradients in Hartree per bohr, potentials in Hartree per unit charge.
//! One thread, no random numbers: the same call gives the same bits.
use axtb::method::{Want, Wavefunction};
use axtb::Method;
use axtb_gxtb::{Calculator, Options, Version};

static mut CALCS: Vec<Option<Calculator>> = Vec::new();
static mut ERROR: String = String::new();

#[allow(static_mut_refs)]
unsafe fn fail(e: impl std::fmt::Display) {
    ERROR = e.to_string();
}

/// Room for `bytes` in the module's memory (8-aligned), kept until `gx_dealloc`.
#[no_mangle]
pub extern "C" fn gx_alloc(bytes: usize) -> *mut u8 {
    let mut v = Vec::<u64>::with_capacity(bytes.div_ceil(8).max(1));
    let p = v.as_mut_ptr() as *mut u8;
    std::mem::forget(v);
    p
}

/// Give back what `gx_alloc(bytes)` gave.
/// # Safety
/// `p` must come from `gx_alloc` with the same `bytes`.
#[no_mangle]
pub unsafe extern "C" fn gx_dealloc(p: *mut u8, bytes: usize) {
    drop(Vec::<u64>::from_raw_parts(p as *mut u64, 0, bytes.div_ceil(8).max(1)));
}

/// A calculator for `n` atoms (atomic numbers, positions in bohr, total charge, `uhf` unpaired electrons or -1 for
/// 0 or 1 by the electron count). `acc` multiplies the convergence thresholds, `etemp` is the electronic temperature
/// in K (< 0: g-xTB's own, 0 K), `max_iter` the SCF's iteration limit (<= 0: 250). Returns its handle (>= 0), or -1
/// (`gx_error` has the reason).
/// # Safety
/// `numbers` and `pos` must hold `n` and `3 n` values.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn gx_new(n: usize, numbers: *const i32, pos: *const f64, charge: f64, uhf: i32, acc: f64, etemp: f64, max_iter: i32) -> i32 {
    let z: Vec<usize> = (0..n).map(|i| *numbers.add(i) as usize).collect();
    let p: Vec<[f64; 3]> = (0..n).map(|i| [*pos.add(3 * i), *pos.add(3 * i + 1), *pos.add(3 * i + 2)]).collect();
    let mut o = Options::default();
    o.scf.accuracy = acc;
    if etemp >= 0.0 {
        o.scf.etemp = Some(etemp);
    }
    if max_iter > 0 {
        o.scf.max_iter = Some(max_iter as usize);
    }
    match Calculator::new(Version::V2_0_1, &z, &p, charge, if uhf < 0 { None } else { Some(uhf as usize) }, o) {
        Ok(c) => {
            let slot = CALCS.iter().position(|c| c.is_none());
            match slot {
                Some(k) => {
                    CALCS[k] = Some(c);
                    k as i32
                }
                None => {
                    CALCS.push(Some(c));
                    CALCS.len() as i32 - 1
                }
            }
        }
        Err(e) => {
            fail(e);
            -1
        }
    }
}

/// One single point of calculator `h` at `pos` (3 n, bohr). `vext`: null, or the outside potential at each atom.
/// `flags`: 1 the gradient (into `grad`, 3 n), 2 Mayer bond orders (into `bo`, n x n), 4 a measurement: the
/// calculator's own start is left as it was, so the next call starts where it would have without this one.
/// 8 a cold start: the SCF begins from g-xTB's own start, not the calculator's last state.
/// `q` takes the Mulliken charges (n); `out` four numbers: the energy (with the outside potential's sum q v), that
/// sum, the SCF's iterations, the orbitals. Returns 0, 1 when the SCF did not converge, 2 for any other failure
/// (`gx_error`), and then nothing is written.
/// # Safety
/// The pointers must hold what is listed; `grad` and `bo` are read only with their flags.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn gx_sp(h: i32, pos: *const f64, vext: *const f64, flags: i32, grad: *mut f64, q: *mut f64, bo: *mut f64, out: *mut f64) -> i32 {
    let Some(Some(c)) = CALCS.get_mut(h as usize) else {
        fail("no such calculator");
        return 2;
    };
    let n = c.molecule().numbers.len();
    let p: Vec<[f64; 3]> = (0..n).map(|i| [*pos.add(3 * i), *pos.add(3 * i + 1), *pos.add(3 * i + 2)]).collect();
    let v: Option<Vec<f64>> = if vext.is_null() { None } else { Some((0..n).map(|i| *vext.add(i)).collect()) };
    let want = Want { gradient: flags & 1 != 0, bond_orders: flags & 2 != 0, ..Want::ENERGY };
    let before: Option<Option<Wavefunction>> = (flags & 4 != 0).then(|| c.wavefunction());
    if flags & 8 != 0 {
        c.reset_wavefunction();
    }
    c.vext = v.clone();
    let r = c.singlepoint(&p, &want);
    if let Some(wf) = before {
        if let Err(e) = c.set_history(wf.as_ref()) {
            fail(e);
            return 2;
        }
    }
    let r = match r {
        Ok(r) => r,
        Err(e) => {
            let code = if matches!(e, axtb::Error::ScfNotConverged { .. }) { 1 } else { 2 };
            fail(e);
            return code;
        }
    };
    if let Some(g) = &r.gradient {
        for i in 0..n {
            for k in 0..3 {
                *grad.add(3 * i + k) = g[i][k];
            }
        }
    }
    let mut ext = 0.0;
    for i in 0..n {
        *q.add(i) = r.charges[i];
        if let Some(v) = &v {
            ext += v[i] * r.charges[i];
        }
    }
    if flags & 2 != 0 {
        if let Some(b) = r.electronic.as_ref().and_then(|e| e.bond_orders.as_ref()) {
            for (i, x) in b.iter().enumerate().take(n * n) {
                *bo.add(i) = *x;
            }
        }
    }
    *out = r.energy;
    *out.add(1) = ext;
    *out.add(2) = r.scf().map_or(0, |s| s.iterations) as f64;
    *out.add(3) = c.nao().unwrap_or(0) as f64;
    0
}

/// The orbitals of element `z` in g-xTB 2.0.1's basis (0 outside H to Lr): what a calculation's cost grows with.
#[no_mangle]
pub extern "C" fn gx_nao(z: i32) -> i32 {
    if !(1..=103).contains(&z) {
        return 0;
    }
    axtb_gxtb::model::element_shells(z as usize).iter().map(|s| 2 * s.l as i32 + 1).sum()
}

/// Forget calculator `h`'s wavefunction: its next SCF starts from g-xTB's own start.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn gx_reset(h: i32) {
    if let Some(Some(c)) = CALCS.get_mut(h as usize) {
        c.reset_wavefunction();
    }
}

/// Drop calculator `h` (its handle may be given out again).
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn gx_drop(h: i32) {
    if let Some(s) = CALCS.get_mut(h as usize) {
        *s = None;
    }
}

/// The last failure's text, UTF-8, at most `len` bytes into `buf`; returns the bytes written.
/// # Safety
/// `buf` must hold `len` bytes.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn gx_error(buf: *mut u8, len: usize) -> usize {
    let b = ERROR.as_bytes();
    let k = b.len().min(len);
    std::ptr::copy_nonoverlapping(b.as_ptr(), buf, k);
    k
}
