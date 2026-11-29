// SPDX-License-Identifier: LGPL-3.0-or-later
//! Atom Forge's g-xTB module (PERF-NOTES item 122): axtb's g-xTB 2.0.1 behind a C interface, compiled to WebAssembly
//! (`wasm32-wasip1`; the page gives it the six WASI imports it names: a clock, an empty environment, exit) and
//! embedded in the page as `GXTB_WASM_B64` (src/gxtb.js is the JavaScript side). One calculator per cluster of
//! member atoms; each single point starts from the calculator's last converged state, as the game's warm start
//! does. Lengths in bohr, energies in Hartree, gradients in Hartree per bohr, potentials in Hartree per unit charge.
//! One thread, no random numbers: the same call gives the same bits.
use axtb::method::{ScfData, Want, Wavefunction, WavefunctionData};
use axtb::Method;
use axtb_gxtb::{Calculator, Options, Version};

static mut CALCS: Vec<Option<Calculator>> = Vec::new();
static mut ERROR: String = String::new();
/// The frontier pair of the last single point that asked for it: its calculator, the orbitals' count, the highest
/// occupied and the lowest empty orbital, the overlap, each orbital's shell and the shells' count.
#[allow(clippy::type_complexity)]
static mut PAIR: Option<(i32, usize, Vec<f64>, Vec<f64>, Vec<f64>, Vec<usize>, usize)> = None;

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
/// in K (< 0: g-xTB's own, 0 K), `max_iter` the SCF's iteration limit (<= 0: 250). `unrestricted` != 0: two spin
/// channels also with no unpaired electron (a seeded start can then find a broken-symmetry solution). Returns its
/// handle (>= 0), or -1 (`gx_error` has the reason).
/// # Safety
/// `numbers` and `pos` must hold `n` and `3 n` values.
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn gx_new(n: usize, numbers: *const i32, pos: *const f64, charge: f64, uhf: i32, acc: f64, etemp: f64, max_iter: i32, unrestricted: i32) -> i32 {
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
        Ok(mut c) => {
            c.unrestricted = unrestricted != 0;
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
/// 16 the frontier pair: `tr` takes, per atom, the Mulliken population of the product of the highest occupied and
/// the lowest empty orbital of the channel where the two lie closest (the pattern in which the two spins part when
/// they do: a seed).
/// `seed`: null, or a magnetization per atom: a fresh start begins from it, a start from a state is nudged by it. `q` takes the Mulliken charges (n),
/// `mag` the magnetizations (alpha minus beta electrons per atom; zeros with one channel); `out` eight numbers: the
/// energy (with the outside potential's sum q v), that sum, the SCF's iterations, the orbitals, and the highest
/// occupied and lowest empty level of the alpha and of the beta channel (Hartree; one channel: twice the same; NaN
/// where there is none). Returns 0, 1 when the SCF did not converge, 2 for any other failure
/// (`gx_error`), and then nothing is written.
/// # Safety
/// The pointers must hold what is listed; `grad` and `bo` are read only with their flags.
#[no_mangle]
#[allow(static_mut_refs)]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn gx_sp(h: i32, pos: *const f64, vext: *const f64, seed: *const f64, flags: i32, grad: *mut f64, q: *mut f64, bo: *mut f64, mag: *mut f64, tr: *mut f64, out: *mut f64) -> i32 {
    let Some(Some(c)) = CALCS.get_mut(h as usize) else {
        fail("no such calculator");
        return 2;
    };
    let n = c.molecule().numbers.len();
    let p: Vec<[f64; 3]> = (0..n).map(|i| [*pos.add(3 * i), *pos.add(3 * i + 1), *pos.add(3 * i + 2)]).collect();
    let v: Option<Vec<f64>> = if vext.is_null() { None } else { Some((0..n).map(|i| *vext.add(i)).collect()) };
    let pair = flags & 16 != 0;
    let want = Want { gradient: flags & 1 != 0, bond_orders: flags & 2 != 0, orbitals: pair, overlap: pair, ..Want::ENERGY };
    let before: Option<Option<Wavefunction>> = (flags & 4 != 0).then(|| c.wavefunction());
    if flags & 8 != 0 {
        c.reset_wavefunction();
    }
    c.vext = v.clone();
    c.seed = if seed.is_null() { None } else { Some((0..n).map(|i| *seed.add(i)).collect()) };
    let r = c.singlepoint(&p, &want);
    // the magnetization of each atom, from the state the SCF ended in (before a measurement puts the old one back)
    let mut m = vec![0.0; n];
    if let (Ok(r), Some(wf)) = (&r, c.wavefunction()) {
        if let (WavefunctionData::Scf(d), Some(e)) = (wf.data(), r.electronic.as_ref()) {
            if let Some(ms) = &d.shell_magnetizations {
                for (k, x) in ms.iter().enumerate() {
                    m[e.shell_atoms[k]] += x;
                }
            }
        }
    }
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
    for (i, x) in m.iter().enumerate() {
        *mag.add(i) = *x;
    }
    let mut fr = [f64::NAN; 4];
    if let Some(e) = r.electronic.as_ref() {
        for (s, l) in e.levels.iter().enumerate().take(2) {
            let cap = if e.levels.len() == 1 { 1.0 } else { 0.5 };
            for (x, o) in l.energies.iter().zip(&l.occupations) {
                if *o >= cap {
                    fr[2 * s] = if fr[2 * s].is_nan() { *x } else { fr[2 * s].max(*x) };
                } else {
                    fr[2 * s + 1] = if fr[2 * s + 1].is_nan() { *x } else { fr[2 * s + 1].min(*x) };
                }
            }
        }
        if e.levels.len() == 1 {
            fr[2] = fr[0];
            fr[3] = fr[1];
        }
        if pair {
            for i in 0..n {
                *tr.add(i) = 0.0;
            }
            if let (Some(o), Some(sm)) = (e.orbitals.as_ref(), e.overlap.as_ref()) {
                // the channel whose highest occupied and lowest empty level lie closest: there the spins part first
                let ch = if o.sets.len() == 2 && (fr[3] - fr[2]) < (fr[1] - fr[0]) { 1 } else { 0 };
                let (set, nao) = (&o.sets[ch], o.nao());
                let half = if o.sets.len() == 1 { 1.0 } else { 0.5 };
                let (mut hi, mut lo): (Option<usize>, Option<usize>) = (None, None);
                for k in 0..nao {
                    if set.occupations[k] >= half {
                        if hi.is_none_or(|j| set.energies[k] > set.energies[j]) {
                            hi = Some(k);
                        }
                    } else if lo.is_none_or(|j| set.energies[k] < set.energies[j]) {
                        lo = Some(k);
                    }
                }
                if let (Some(hk), Some(lk)) = (hi, lo) {
                    let cl = &set.coefficients[lk * nao..(lk + 1) * nao];
                    let scl: Vec<f64> = (0..nao).map(|mu| (0..nao).map(|nu| sm[mu * nao + nu] * cl[nu]).sum()).collect();
                    let (mut ao_shell, mut ao_atom, mut ksh) = (Vec::with_capacity(nao), Vec::with_capacity(nao), 0);
                    for (iat, sh) in o.shells.iter().enumerate() {
                        for cg in sh {
                            for _ in 0..2 * cg.l + 1 {
                                ao_shell.push(ksh);
                                ao_atom.push(iat);
                            }
                            ksh += 1;
                        }
                    }
                    // the occupied orbital that parts with the lowest empty one: not always the highest (water's is a
                    // lone pair, its O-H bond lies under it), but the one, within 0.3 Hartree of it, that shares its
                    // atoms most with the empty orbital for the least energy between them
                    let (mut bk, mut bscore, mut bt) = (hk, -1.0, vec![0.0; n]);
                    for k in 0..nao {
                        if set.occupations[k] < half || set.energies[k] < set.energies[hk] - 0.3 {
                            continue;
                        }
                        let ck = &set.coefficients[k * nao..(k + 1) * nao];
                        let mut t = vec![0.0; n];
                        for mu in 0..nao {
                            t[ao_atom[mu]] += ck[mu] * scl[mu];
                        }
                        let score = t.iter().map(|x| x * x).sum::<f64>() / (set.energies[lk] - set.energies[k]).max(1e-3);
                        if score > bscore {
                            (bk, bscore, bt) = (k, score, t);
                        }
                    }
                    for (i, x) in bt.iter().enumerate() {
                        *tr.add(i) = *x;
                    }
                    let ch = &set.coefficients[bk * nao..(bk + 1) * nao];
                    PAIR = if o.sets.len() == 1 { Some((h, nao, ch.to_vec(), cl.to_vec(), sm.clone(), ao_shell, ksh)) } else { None };
                }
            }
        }
    }
    for (k, x) in fr.iter().enumerate() {
        *out.add(4 + k) = *x;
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

/// Calculator `to`'s next SCF starts from calculator `from`'s last converged state (the same atoms and charge; one
/// with one spin channel and one with two take each other's). Returns 0, or 2 (`gx_error`).
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn gx_take(to: i32, from: i32) -> i32 {
    let wf = match CALCS.get(from as usize) {
        Some(Some(c)) => c.wavefunction(),
        _ => None,
    };
    let Some(Some(c)) = CALCS.get_mut(to as usize) else {
        fail("no such calculator");
        return 2;
    };
    match c.set_history(wf.as_ref()) {
        Ok(()) => 0,
        Err(e) => {
            fail(e);
            2
        }
    }
}

/// Calculator `to` (two spin channels, no unpaired electron) starts its next SCF from calculator `from`'s paired
/// state with the two electrons of its highest orbital parted: one spin's orbital turned by `theta` (radians) toward
/// the lowest empty one, the other's turned away (45 degrees: one electron on each side). `from` must be the
/// calculator of the last single point with flag 16. Returns 0, or 2 (`gx_error`).
#[no_mangle]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn gx_part(to: i32, from: i32, theta: f64) -> i32 {
    let Some((h, nao, ch, cl, sm, ao_shell, nsh)) = PAIR.as_ref() else {
        fail("no frontier pair");
        return 2;
    };
    let wf = match CALCS.get(from as usize) {
        Some(Some(c)) if *h == from => c.wavefunction(),
        _ => None,
    };
    let Some(wf) = wf else {
        fail("no paired state to part");
        return 2;
    };
    let WavefunctionData::Scf(d) = wf.data() else {
        fail("no paired state to part");
        return 2;
    };
    let n = *nao;
    if d.densities.len() != 1 || d.densities[0].len() != n * n || d.shell_charges.len() != *nsh {
        fail("the paired state does not fit");
        return 2;
    }
    let (c, s) = (theta.cos(), theta.sin());
    let (mut pa, mut pb) = (vec![0.0; n * n], vec![0.0; n * n]);
    for mu in 0..n {
        for nu in 0..n {
            let base = 0.5 * d.densities[0][mu * n + nu] - ch[mu] * ch[nu];
            pa[mu * n + nu] = base + (c * ch[mu] + s * cl[mu]) * (c * ch[nu] + s * cl[nu]);
            pb[mu * n + nu] = base + (c * ch[mu] - s * cl[mu]) * (c * ch[nu] - s * cl[nu]);
        }
    }
    let mut mag = vec![0.0; *nsh];
    for mu in 0..n {
        let x: f64 = (0..n).map(|nu| (pa[mu * n + nu] - pb[mu * n + nu]) * sm[nu * n + mu]).sum();
        mag[ao_shell[mu]] += x;
    }
    let data = ScfData { shell_magnetizations: Some(mag), densities: vec![pa, pb], ..d.clone() };
    let start = Wavefunction::new(wf.fingerprint().clone(), WavefunctionData::Scf(data));
    let Some(Some(t)) = CALCS.get_mut(to as usize) else {
        fail("no such calculator");
        return 2;
    };
    match t.set_history(Some(&start)) {
        Ok(()) => 0,
        Err(e) => {
            fail(e);
            2
        }
    }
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
