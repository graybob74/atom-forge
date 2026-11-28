/* ------------------------------------------------------------------ exact electrons: full CI (Experimental, 1.39.6)
   (item 121; the owner, 2026-11-28: "add a full realism mode that solves the wave function for every particle" … "even if
   it's 2^n possibilites, like 4 atoms would be fine" … "Build it")
   For a few light atoms (H to Ne) the electrons are solved exactly within a basis: every way of putting the electrons in
   the basis's orbitals (full configuration interaction), the lowest state found (Davidson), at the nuclei's positions
   (Born–Oppenheimer). The basis is STO-3G (Hehre, Stewart and Pople 1969: each atomic orbital a sum of three Gaussians,
   one 1s on H and He, 1s 2s 2p on Li to Ne): the one approximation left. Its integrals by McMurchie–Davidson
   (overlap, kinetic, nuclear attraction, electron repulsion), the orbitals any orthonormal set (a full CI's energy does
   not depend on them: the core Hamiltonian's in Löwdin's basis, a few self-consistent-field steps for a good start),
   the ground state in the smallest spin projection (which every spin state has), so it is the lowest of all spins.
   Forces: the energy's slopes by central differences (FCI_H), warm-started from the vector at the centre.
   Mulliken charges and Mayer bond orders from its one-particle densities. An outside potential φ at each atom (the
   other particles: bo.js qmPass) enters as the Mulliken-partitioned operator −½(φ_A + φ_B) S_μν, so ∂E/∂φ_A is the
   atom's charge, as xTB's. Reference values (tests): H₂ at 1.4 bohr −1.1372838 Ha (Szabo and Ostlund), He −2.8077839,
   water at Szabo and Ostlund's geometry, RHF −74.9629. */
const FCI = (() => {
  const BOHR = 0.529177210903, EH = 27.211386245988;
  const S1 = { a: [2.227660584, 0.4057711562, 0.1098175104], c: [0.1543289673, 0.5353281423, 0.4446345422] }; // (STO-3G 1s, ζ = 1)
  const SP2 = { a: [0.9942027, 0.2310313, 0.0751386], s: [-0.09996722919, 0.3995128261, 0.7001154689], p: [0.1559162750, 0.6076837186, 0.3919573931] }; // (2sp, ζ = 1)
  const ZETA = { 1: [1.24], 2: [1.69], 3: [2.69, 0.80], 4: [3.68, 1.15], 5: [4.68, 1.50], 6: [5.67, 1.72], 7: [6.67, 1.95], 8: [7.66, 2.25], 9: [8.65, 2.55], 10: [9.64, 2.88] };
  const LIM = { el: 10, det: 1500 }; // (at most 10 electrons and 1500 arrangements: water's 441, ammonia's 3136 too many)
  const has = (Z) => Z >= 1 && Z <= 10;
  function basis(Z, R) { // (R: positions in bohr)
    const B = [];
    for (let A = 0; A < Z.length; A++) {
      const z = ZETA[Z[A]], [x, y, w] = R[A];
      const add = (l, k, e, c) => { // (normalized primitives, then the contraction normalized)
        const ex = e.map(v => v), cs = c.map((v, i) => v * Math.pow(2 * ex[i] / Math.PI, 0.75) * (l ? 2 * Math.sqrt(ex[i]) : 1));
        const f = { A, l, k, o: [x, y, w], e: ex, c: cs, lx: l && k === 0 ? 1 : 0, ly: l && k === 1 ? 1 : 0, lz: l && k === 2 ? 1 : 0 };
        const s = ovl(f, f); for (let i = 0; i < cs.length; i++) cs[i] /= Math.sqrt(s);
        B.push(f);
      };
      add(0, 0, S1.a.map(v => v * z[0] * z[0]), S1.c);
      if (z.length > 1) { const e = SP2.a.map(v => v * z[1] * z[1]); add(0, 0, e, SP2.s); for (let k = 0; k < 3; k++) add(1, k, e, SP2.p); }
    }
    return B;
  }
  // McMurchie–Davidson Hermite expansion coefficients E^{ij}_t for one direction
  function Ecoef(i, j, t, Q, a, b) {
    const p = a + b, q = a * b / p;
    if (t < 0 || t > i + j) return 0;
    if (i === 0 && j === 0 && t === 0) return Math.exp(-q * Q * Q);
    if (j === 0) return (1 / (2 * p)) * Ecoef(i - 1, j, t - 1, Q, a, b) - (q * Q / a) * Ecoef(i - 1, j, t, Q, a, b) + (t + 1) * Ecoef(i - 1, j, t + 1, Q, a, b);
    return (1 / (2 * p)) * Ecoef(i, j - 1, t - 1, Q, a, b) + (q * Q / b) * Ecoef(i, j - 1, t, Q, a, b) + (t + 1) * Ecoef(i, j - 1, t + 1, Q, a, b);
  }
  function boys(n, T) { // F_n(T)
    if (T < 1e-12) return 1 / (2 * n + 1);
    if (T < 35) { let term = 1 / (2 * n + 1), s = term; for (let k = 1; k < 200; k++) { term *= 2 * T / (2 * n + 2 * k + 1); s += term; if (term < 1e-17 * s) break; } return Math.exp(-T) * s; }
    let F = 0.5 * Math.sqrt(Math.PI / T); const e = Math.exp(-T); for (let m = 0; m < n; m++) F = ((2 * m + 1) * F - e) / (2 * T); return F;
  }
  /* the Hermite Coulomb integrals R^0_{tuv} for t + u + v ≤ L, as a table (index (t·5 + u)·5 + v) */
  const _R = new Float64Array(6 * 125);
  function Rtab(L, p, X, Y, Zc, T) {
    const R = _R, ix = (n, t, u, v) => n * 125 + (t * 5 + u) * 5 + v;
    let f = 1; for (let n = 0; n <= L; n++) { R[ix(n, 0, 0, 0)] = f * boys(n, T); f *= -2 * p; }
    for (let s = 1; s <= L; s++) for (let n = 0; n <= L - s; n++) for (let t = 0; t <= s; t++) for (let u = 0; u <= s - t; u++) {
      const v = s - t - u; let r;
      if (t > 0) r = (t > 1 ? (t - 1) * R[ix(n + 1, t - 2, u, v)] : 0) + X * R[ix(n + 1, t - 1, u, v)];
      else if (u > 0) r = (u > 1 ? (u - 1) * R[ix(n + 1, t, u - 2, v)] : 0) + Y * R[ix(n + 1, t, u - 1, v)];
      else r = (v > 1 ? (v - 1) * R[ix(n + 1, t, u, v - 2)] : 0) + Zc * R[ix(n + 1, t, u, v - 1)];
      R[ix(n, t, u, v)] = r;
    }
    return R;
  }
  function Rint(t, u, v, n, p, X, Y, Zc, T) { // Hermite Coulomb integrals R^n_{tuv}
    if (t === 0 && u === 0 && v === 0) return Math.pow(-2 * p, n) * boys(n, T);
    if (t === 0 && u === 0) return (v > 1 ? (v - 1) * Rint(t, u, v - 2, n + 1, p, X, Y, Zc, T) : 0) + Zc * Rint(t, u, v - 1, n + 1, p, X, Y, Zc, T);
    if (t === 0) return (u > 1 ? (u - 1) * Rint(t, u - 2, v, n + 1, p, X, Y, Zc, T) : 0) + Y * Rint(t, u - 1, v, n + 1, p, X, Y, Zc, T);
    return (t > 1 ? (t - 1) * Rint(t - 2, u, v, n + 1, p, X, Y, Zc, T) : 0) + X * Rint(t - 1, u, v, n + 1, p, X, Y, Zc, T);
  }
  const L = (f) => [f.lx, f.ly, f.lz];
  function primOvl(a, la, A, b, lb, B) { let s = Math.pow(Math.PI / (a + b), 1.5); for (let d = 0; d < 3; d++) s *= Ecoef(la[d], lb[d], 0, A[d] - B[d], a, b); return s; }
  function ovl(f, g) { let s = 0; for (let i = 0; i < f.e.length; i++) for (let j = 0; j < g.e.length; j++) s += f.c[i] * g.c[j] * primOvl(f.e[i], L(f), f.o, g.e[j], L(g), g.o); return s; }
  function kin(f, g) {
    let s = 0; const la = L(f), lb = L(g);
    for (let i = 0; i < f.e.length; i++) for (let j = 0; j < g.e.length; j++) {
      const a = f.e[i], b = g.e[j];
      let t = b * (2 * (lb[0] + lb[1] + lb[2]) + 3) * primOvl(a, la, f.o, b, lb, g.o);
      for (let d = 0; d < 3; d++) {
        const up = lb.slice(); up[d] += 2; t -= 2 * b * b * primOvl(a, la, f.o, b, up, g.o);
        if (lb[d] >= 2) { const dn = lb.slice(); dn[d] -= 2; t -= 0.5 * lb[d] * (lb[d] - 1) * primOvl(a, la, f.o, b, dn, g.o); }
      }
      s += f.c[i] * g.c[j] * t;
    }
    return s;
  }
  function nucl(f, g, C) {
    let s = 0; const la = L(f), lb = L(g);
    for (let i = 0; i < f.e.length; i++) for (let j = 0; j < g.e.length; j++) {
      const a = f.e[i], b = g.e[j], p = a + b, P = [0, 1, 2].map(d => (a * f.o[d] + b * g.o[d]) / p);
      const X = P[0] - C[0], Y = P[1] - C[1], Zc = P[2] - C[2], T = p * (X * X + Y * Y + Zc * Zc);
      let v = 0;
      for (let t = 0; t <= la[0] + lb[0]; t++) { const ex = Ecoef(la[0], lb[0], t, f.o[0] - g.o[0], a, b); if (!ex) continue;
        for (let u = 0; u <= la[1] + lb[1]; u++) { const ey = Ecoef(la[1], lb[1], u, f.o[1] - g.o[1], a, b); if (!ey) continue;
          for (let w = 0; w <= la[2] + lb[2]; w++) { const ez = Ecoef(la[2], lb[2], w, f.o[2] - g.o[2], a, b); if (!ez) continue; v += ex * ey * ez * Rint(t, u, w, 0, p, X, Y, Zc, T); } } }
      s += f.c[i] * g.c[j] * 2 * Math.PI / p * v;
    }
    return s;
  }
  function pairOf(f, g) { // (a pair of basis functions' primitive products: exponent, centre, coefficients, Hermite expansions)
    const la = L(f), lb = L(g), pr = [];
    for (let i = 0; i < f.e.length; i++) for (let j = 0; j < g.e.length; j++) {
      const a = f.e[i], b = g.e[j], p = a + b, P = [0, 1, 2].map(d => (a * f.o[d] + b * g.o[d]) / p);
      const E = [0, 1, 2].map(d => { const r = []; for (let t = 0; t <= la[d] + lb[d]; t++) r.push(Ecoef(la[d], lb[d], t, f.o[d] - g.o[d], a, b)); return r; });
      pr.push({ p, P, c: f.c[i] * g.c[j], E });
    }
    return { pr, L: la[0] + la[1] + la[2] + lb[0] + lb[1] + lb[2] };
  }
  function eriP(A, B) {
    let s = 0; const Lt = A.L + B.L;
    for (const x of A.pr) for (const y of B.pr) {
      const p = x.p, q = y.p, al = p * q / (p + q), X = x.P[0] - y.P[0], Y = x.P[1] - y.P[1], Zc = x.P[2] - y.P[2];
      const R = Rtab(Lt, al, X, Y, Zc, al * (X * X + Y * Y + Zc * Zc)), E1 = x.E, E2 = y.E;
      let v = 0;
      for (let t = 0; t < E1[0].length; t++) for (let u = 0; u < E1[1].length; u++) for (let w = 0; w < E1[2].length; w++) {
        const e1 = E1[0][t] * E1[1][u] * E1[2][w]; if (!e1) continue;
        for (let t2 = 0; t2 < E2[0].length; t2++) for (let u2 = 0; u2 < E2[1].length; u2++) for (let w2 = 0; w2 < E2[2].length; w2++) {
          const e2 = E2[0][t2] * E2[1][u2] * E2[2][w2]; if (!e2) continue;
          v += e1 * e2 * ((t2 + u2 + w2) % 2 ? -1 : 1) * R[((t + t2) * 5 + u + u2) * 5 + w + w2];
        }
      }
      s += x.c * y.c * 2 * Math.pow(Math.PI, 2.5) / (p * q * Math.sqrt(p + q)) * v;
    }
    return s;
  }
  // a real symmetric matrix's eigenvalues and vectors (Jacobi), ascending; A as an array of rows
  function eig(A0) {
    const n = A0.length, A = A0.map(r => r.slice()), V = A.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < 100; sweep++) {
      let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
      if (off < 1e-26) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
        for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
        for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
      }
    }
    const idx = [...Array(n).keys()].sort((a, b) => A[a][a] - A[b][b]);
    return { w: idx.map(i => A[i][i]), V: V.map(r => idx.map(i => r[i])) }; // (V[k][m]: component k of vector m)
  }
  const mm = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  const tr = (A) => A[0].map((_, j) => A.map(r => r[j]));
  // the determinants: strings of n electrons in m orbitals (bit masks), their single excitations a†p aq with signs
  const _strs = new Map();
  function strings(m, n) {
    const key = m * 100 + n; let S = _strs.get(key); if (S) return S;
    const list = []; for (let b = 0; b < 1 << m; b++) { let c = 0, x = b; while (x) { c += x & 1; x >>= 1; } if (c === n) list.push(b); }
    const idx = new Map(list.map((b, i) => [b, i])), exc = [];
    for (const b of list) {
      const e = [];
      for (let q = 0; q < m; q++) if (b >> q & 1) for (let p = 0; p < m; p++) {
        if (p !== q && b >> p & 1) continue;
        const b1 = b & ~(1 << q); let sg = 0; for (let k = 0; k < q; k++) sg += b >> k & 1; let sg2 = 0; for (let k = 0; k < p; k++) sg2 += b1 >> k & 1;
        const b2 = b1 | (1 << p); e.push([p, q, (sg + sg2) % 2 ? -1 : 1, idx.get(b2)]);
      }
      exc.push(e);
    }
    S = { list, exc }; _strs.set(key, S); return S;
  }
  function count(Z, charge) { const ne = Z.reduce((a, z) => a + z, 0) - charge, nb = Z.reduce((a, z) => a + (z > 2 ? 5 : 1), 0), na = Math.ceil(ne / 2), nbb = ne - na; const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return Math.round(r); }; return { ne, nb, na, nbb, det: C(nb, na) * C(nb, nbb) }; }
  function fits(Z, charge) { if (!Z.length || !Z.every(has)) return false; const c = count(Z, charge); return c.ne >= 1 && c.ne <= LIM.el && c.det >= 1 && c.det <= LIM.det && c.na <= c.nb; }
  /* The energy (Hartree) at positions R (bohr), and what goes with it; vext: φ at each atom (Hartree per e), or null. */
  function solve(Z, R, charge, vext, c0) {
    const B = basis(Z, R), n = B.length, cnt = count(Z, charge), na = cnt.na, nbb = cnt.nbb;
    const S = [], Hc = [];
    for (let i = 0; i < n; i++) { S.push(new Array(n)); Hc.push(new Array(n)); }
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      const s = ovl(B[i], B[j]); let h = kin(B[i], B[j]);
      for (let A = 0; A < Z.length; A++) h -= Z[A] * nucl(B[i], B[j], R[A]);
      if (vext) h -= 0.5 * (vext[B[i].A] + vext[B[j].A]) * s;
      S[i][j] = S[j][i] = s; Hc[i][j] = Hc[j][i] = h;
    }
    const PR = []; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) PR.push(b <= a ? pairOf(B[a], B[b]) : null);
    const G = new Float64Array(n * n * n * n), gi = (a, b, c, d) => ((a * n + b) * n + c) * n + d;
    for (let a = 0; a < n; a++) for (let b = 0; b <= a; b++) for (let c = 0; c < n; c++) for (let d = 0; d <= c; d++) {
      if (a * (a + 1) / 2 + b < c * (c + 1) / 2 + d) continue;
      const v = eriP(PR[a * n + b], PR[c * n + d]);
      for (const [p, q, r, s] of [[a, b, c, d], [b, a, c, d], [a, b, d, c], [b, a, d, c], [c, d, a, b], [d, c, a, b], [c, d, b, a], [d, c, b, a]]) G[gi(p, q, r, s)] = v;
    }
    let Enn = 0; for (let A = 0; A < Z.length; A++) { if (vext) Enn += Z[A] * vext[A]; for (let Bq = 0; Bq < A; Bq++) Enn += Z[A] * Z[Bq] / Math.hypot(R[A][0] - R[Bq][0], R[A][1] - R[Bq][1], R[A][2] - R[Bq][2]); }
    // orbitals: Löwdin's basis, then a few closed-shell SCF steps from the core Hamiltonian (any orthonormal set gives the same full CI)
    const se = eig(S), X = se.V.map(r => r.map((v, m) => v / Math.sqrt(se.w[m]))), Xo = mm(X, tr(se.V));
    let C = mm(Xo, eig(mm(tr(Xo), mm(Hc, Xo))).V), nocc = (na + nbb) / 2, Ehf = 0;
    for (let it = 0; it < 30; it++) {
      const P = []; for (let i = 0; i < n; i++) { P.push(new Array(n).fill(0)); for (let j = 0; j < n; j++) { let v = 0; for (let m = 0; m < n; m++) { const o = Math.min(1, Math.max(0, nocc - m)); if (o) v += 2 * o * C[i][m] * C[j][m]; } P[i][j] = v; } }
      const F = Hc.map(r => r.slice());
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let v = 0; for (let k = 0; k < n; k++) for (let l = 0; l < n; l++) v += P[k][l] * (G[gi(i, j, k, l)] - 0.5 * G[gi(i, k, j, l)]); F[i][j] += v; }
      { let e = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) e += 0.5 * P[i][j] * (Hc[i][j] + F[i][j]); Ehf = e + Enn; } // (the self-consistent field's energy, for the tests)
      const Cn = mm(Xo, eig(mm(tr(Xo), mm(F, Xo))).V); let d = 0; for (let i = 0; i < n; i++) for (let m = 0; m < Math.ceil(nocc); m++) d += Math.abs(Math.abs(Cn[i][m]) - Math.abs(C[i][m])); C = Cn; if (d < 1e-7) break;
    }
    // the integrals in the orbitals
    const h = []; for (let p = 0; p < n; p++) { h.push(new Float64Array(n)); for (let q = 0; q < n; q++) { let v = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) v += C[i][p] * Hc[i][j] * C[j][q]; h[p][q] = v; } }
    let T1 = new Float64Array(n * n * n * n), T2 = new Float64Array(n * n * n * n);
    for (let p = 0; p < n; p++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) for (let d = 0; d < n; d++) { let v = 0; for (let a = 0; a < n; a++) v += C[a][p] * G[gi(a, b, c, d)]; T1[gi(p, b, c, d)] = v; }
    for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) for (let c = 0; c < n; c++) for (let d = 0; d < n; d++) { let v = 0; for (let b = 0; b < n; b++) v += C[b][q] * T1[gi(p, b, c, d)]; T2[gi(p, q, c, d)] = v; }
    for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) for (let r = 0; r < n; r++) for (let d = 0; d < n; d++) { let v = 0; for (let c = 0; c < n; c++) v += C[c][r] * T2[gi(p, q, c, d)]; T1[gi(p, q, r, d)] = v; }
    for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) for (let r = 0; r < n; r++) for (let s = 0; s < n; s++) { let v = 0; for (let d = 0; d < n; d++) v += C[d][s] * T1[gi(p, q, r, d)]; T2[gi(p, q, r, s)] = v; }
    const g = T2;
    // full CI: H = Σ k_pq E_pq + ½ Σ (pq|rs) E_pq E_rs, k_pq = h_pq − ½ Σ_r (pr|rq)
    const SA = strings(n, na), SB = strings(n, nbb), nA = SA.list.length, nB = SB.list.length, N = nA * nB;
    const k = h.map((r, p) => r.map((v, q) => { let s = v; for (let rr = 0; rr < n; rr++) s -= 0.5 * g[gi(p, rr, rr, q)]; return s; }));
    const n2 = n * n;
    function Epq(c, out) { // out[pq] = E_pq c for every pq (out: n² vectors, cleared here)
      for (let x = 0; x < n2; x++) out[x].fill(0);
      for (let ia = 0; ia < nA; ia++) for (const [p, q, sg, ja] of SA.exc[ia]) { const o = out[p * n + q]; for (let ib = 0; ib < nB; ib++) o[ja * nB + ib] += sg * c[ia * nB + ib]; }
      for (let ib = 0; ib < nB; ib++) for (const [p, q, sg, jb] of SB.exc[ib]) { const o = out[p * n + q]; for (let ia = 0; ia < nA; ia++) o[ia * nB + jb] += sg * c[ia * nB + ib]; }
    }
    const D = [], Gv = []; for (let x = 0; x < n2; x++) { D.push(new Float64Array(N)); Gv.push(new Float64Array(N)); }
    function sigma(c) {
      Epq(c, D);
      for (let pq = 0; pq < n2; pq++) { const o = Gv[pq]; o.fill(0); const p = (pq / n) | 0, q = pq % n; for (let i = 0; i < N; i++) o[i] = k[p][q] * c[i]; for (let rs = 0; rs < n2; rs++) { const v = 0.5 * g[pq * n2 + rs]; if (!v) continue; const d = D[rs]; for (let i = 0; i < N; i++) o[i] += v * d[i]; } }
      const s = new Float64Array(N);
      // s = Σ_pq E_pq Gv_pq
      for (let ia = 0; ia < nA; ia++) for (const [p, q, sg, ja] of SA.exc[ia]) { const gv = Gv[p * n + q]; for (let ib = 0; ib < nB; ib++) s[ja * nB + ib] += sg * gv[ia * nB + ib]; }
      for (let ib = 0; ib < nB; ib++) for (const [p, q, sg, jb] of SB.exc[ib]) { const gv = Gv[p * n + q]; for (let ia = 0; ia < nA; ia++) s[ia * nB + jb] += sg * gv[ia * nB + ib]; }
      return s;
    }
    const occ = (b) => { const o = []; for (let i = 0; i < n; i++) if (b >> i & 1) o.push(i); return o; };
    const Hd = new Float64Array(N);
    for (let ia = 0; ia < nA; ia++) { const oa = occ(SA.list[ia]); for (let ib = 0; ib < nB; ib++) { const ob = occ(SB.list[ib]); let e = 0;
      for (const i of oa) e += h[i][i]; for (const i of ob) e += h[i][i];
      for (const i of oa) for (const j of oa) if (i < j) e += g[gi(i, i, j, j)] - g[gi(i, j, j, i)];
      for (const i of ob) for (const j of ob) if (i < j) e += g[gi(i, i, j, j)] - g[gi(i, j, j, i)];
      for (const i of oa) for (const j of ob) e += g[gi(i, i, j, j)];
      Hd[ia * nB + ib] = e; } }
    // Davidson: the lowest state
    let x0 = new Float64Array(N);
    if (c0 && c0.length === N) x0.set(c0); else { let m = 0; for (let i = 1; i < N; i++) if (Hd[i] < Hd[m]) m = i; x0[m] = 1; }
    const nrm = (v) => { let s = 0; for (const a of v) s += a * a; return Math.sqrt(s); };
    { const s = nrm(x0); for (let i = 0; i < N; i++) x0[i] /= s; }
    let V = [x0];
    if (c0 && c0.length === N && N > 1) { // (a warm start, and the lowest arrangement beside it: a vector from other orbitals may lie in another symmetry)
      let m = 0; for (let i = 1; i < N; i++) if (Hd[i] < Hd[m]) m = i;
      const e = new Float64Array(N); e[m] = 1; const s = x0[m]; for (let i = 0; i < N; i++) e[i] -= s * x0[i];
      const en = nrm(e); if (en > 1e-6) { for (let i = 0; i < N; i++) e[i] /= en; V.push(e); }
    }
    let AV = V.map(sigma), th = 0, cv = x0, it, conv = false;
    for (it = 0; it < 200; it++) {
      const m = V.length, Hs = []; for (let a = 0; a < m; a++) { Hs.push(new Array(m)); for (let b = 0; b < m; b++) { let s = 0; const va = V[a], hb = AV[b]; for (let i = 0; i < N; i++) s += va[i] * hb[i]; Hs[a][b] = s; } }
      for (let a = 0; a < m; a++) for (let b = 0; b < a; b++) Hs[a][b] = Hs[b][a] = 0.5 * (Hs[a][b] + Hs[b][a]);
      const ev = eig(Hs); th = ev.w[0]; const y = ev.V.map(r => r[0]);
      cv = new Float64Array(N); const r = new Float64Array(N);
      for (let a = 0; a < m; a++) { const ya = y[a], va = V[a], ha = AV[a]; for (let i = 0; i < N; i++) { cv[i] += ya * va[i]; r[i] += ya * ha[i]; } }
      for (let i = 0; i < N; i++) r[i] -= th * cv[i];
      if (nrm(r) < 1e-7 || N === 1) { conv = true; break; } // (the energy's error is the residual's square: 1e-14 Ha)
      for (let i = 0; i < N; i++) { const d = th - Hd[i]; r[i] /= Math.abs(d) > 1e-8 ? d : 1e-8; }
      if (m >= 24) { V = [cv]; AV = [sigma(cv)]; }
      for (let pass = 0; pass < 2; pass++) for (const v of V) { let s = 0; for (let i = 0; i < N; i++) s += v[i] * r[i]; for (let i = 0; i < N; i++) r[i] -= s * v[i]; }
      const rn = nrm(r); if (rn < 1e-12) { conv = true; break; }
      for (let i = 0; i < N; i++) r[i] /= rn;
      V.push(r); AV.push(sigma(r));
    }
    // one-particle densities (orbitals → AOs), Mulliken charges, Mayer bond orders
    const ga = [], gb = []; for (let p = 0; p < n; p++) { ga.push(new Float64Array(n)); gb.push(new Float64Array(n)); }
    for (let ia = 0; ia < nA; ia++) for (const [p, q, sg, ja] of SA.exc[ia]) { let s = 0; for (let ib = 0; ib < nB; ib++) s += cv[ja * nB + ib] * cv[ia * nB + ib]; ga[p][q] += sg * s; }
    for (let ib = 0; ib < nB; ib++) for (const [p, q, sg, jb] of SB.exc[ib]) { let s = 0; for (let ia = 0; ia < nA; ia++) s += cv[ia * nB + jb] * cv[ia * nB + ib]; gb[p][q] += sg * s; }
    const toAO = (gm) => { const P = []; for (let i = 0; i < n; i++) { P.push(new Float64Array(n)); for (let j = 0; j < n; j++) { let v = 0; for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) v += C[i][p] * gm[p][q] * C[j][q]; P[i][j] = v; } } return P; };
    const Pa = toAO(ga), Pb = toAO(gb), PS = (P) => P.map((r, i) => Array.from({ length: n }, (_, j) => { let v = 0; for (let l = 0; l < n; l++) v += r[l] * S[l][j]; return v; }));
    const PSa = PS(Pa), PSb = PS(Pb), nat = Z.length, q = Z.slice();
    for (let i = 0; i < n; i++) q[B[i].A] -= PSa[i][i] + PSb[i][i];
    const bonds = new Float64Array(nat * nat);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const A = B[i].A, Bq = B[j].A; if (A === Bq) continue; bonds[A * nat + Bq] += 2 * (PSa[i][j] * PSa[j][i] + PSb[i][j] * PSb[j][i]); }
    let Eext = 0; if (vext) for (let A = 0; A < nat; A++) Eext += q[A] * vext[A];
    return { E: th + Enn, Ehf, Eext, q, bonds, c: cv, converged: conv, iterations: it, det: N, nbf: n };
  }
  const FCI_H = 2e-4; // (Å: the central differences' step)
  /* The game's call (bo.js qmPass), as the xTB methods': Z, positions in Å (xyz), the cluster's charge; o.grad for the
     forces, o.vext the outside potential (Hartree per e). E, Eext in eV, g in eV/Å, q, bonds (n×n), converged. */
  let warm = null;
  function energy(Z, xyz, charge, mult, o = {}) {
    const R = xyz.map(r => r.map(v => v / BOHR)), vx = o.vext || null, key = Z.join(',') + '|' + charge;
    const r0 = solve(Z, R, charge, vx, warm && warm.key === key ? warm.c : null);
    warm = { key, c: r0.c };
    const out = { E: r0.E * EH, Eext: r0.Eext * EH, q: r0.q, bonds: r0.bonds, converged: r0.converged, iterations: r0.iterations, det: r0.det, nbf: r0.nbf, g: null };
    if (o.grad) {
      const n = Z.length, dims = o.d3 ? 3 : 2, g = Z.map(() => [0, 0, 0]);
      for (let m = 0; m < n; m++) for (let d = 0; d < dims; d++) {
        const Rp = R.map(r => r.slice()), Rm = R.map(r => r.slice()); Rp[m][d] += FCI_H / BOHR; Rm[m][d] -= FCI_H / BOHR;
        const ep = solve(Z, Rp, charge, vx, r0.c), em = solve(Z, Rm, charge, vx, r0.c);
        if (!ep.converged || !em.converged) out.converged = false;
        g[m][d] = (ep.E - em.E) * EH / (2 * FCI_H);
      }
      out.g = g;
    }
    return out;
  }
  function atomE(Z) { return solve([Z], [[0, 0, 0]], 0, null, null).E * EH; }
  return { energy, atomE, fits, count, solve, LIM, BOHR, EH };
})();
