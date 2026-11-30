'use strict';
/* ------------------------------------------------------------------ particle physics
   What collisions make when they are hard enough: new particles (muons, pions, kaons, η, Λ and τ, flying through
   the chamber until they decay or leave it; nucleons, antinucleons and light nuclei) and new nuclei. In this file
   masses, energies and momenta are MeV (c = 1); kinetic energies handed to particles are eV, as everywhere else.
   Every event shares out its energy and momentum over relativistic two-dimensional phase space, so both are kept
   exactly, and its books (nucBegin, nucLeft) close to the last eV: rest mass made or destroyed goes through
   W.ledger.nuc. */

const MEV = 1e6;
const M_P = PHYS.MP * PHYS.AMU_MEV, M_N = PHYS.MN * PHYS.AMU_MEV;
function nucMeV(Z, N) { return Z <= 0 ? N * M_N : (Z * PHYS.MP + N * PHYS.MN) * PHYS.AMU_MEV - bindingE(Z, N); } // a bare nucleus, as p.m has it

/* The unstable particles (PDG 2024): mass (MeV), charge, mean life (s), baryon number, colour, antiparticle, and
   decays as [branching fraction, products]. Products: 'p' 'n' 'pbar' 'nbar' 'e-' 'e+' 'g' (a photon) 'nu' 'nub' or
   another particle here. */
const XP = {
  'mu-': { lab: 'μ⁻', m: 105.6584, q: -1, tau: 2.1970e-6, col: [110, 245, 200], cc: 'mu+', dec: [[1, ['e-', 'nub', 'nu']]] },
  'mu+': { lab: 'μ⁺', m: 105.6584, q: 1, tau: 2.1970e-6, col: [110, 245, 200], cc: 'mu-', dec: [[1, ['e+', 'nu', 'nub']]] },
  Mu: { lab: 'Mu', m: 105.6584 + 0.51099895 - 13.54e-6, q: 0, tau: 2.1970e-6, col: [150, 225, 255], cc: 'Mu', muonium: true, dec: [[1, ['e+', 'nu', 'numub', 'e-']]] }, // (muonium, μ⁺e⁻: a light hydrogen; its muon decays, the electron goes free)
  'pi+': { lab: 'π⁺', m: 139.5704, q: 1, tau: 2.6033e-8, col: [255, 160, 70], cc: 'pi-', dec: [[0.99988, ['mu+', 'nu']], [0.00012, ['e+', 'nu']]] },
  'pi-': { lab: 'π⁻', m: 139.5704, q: -1, tau: 2.6033e-8, col: [255, 160, 70], cc: 'pi+', dec: [[0.99988, ['mu-', 'nub']], [0.00012, ['e-', 'nub']]] },
  pi0: { lab: 'π⁰', m: 134.9768, q: 0, tau: 8.43e-17, col: [255, 214, 160], cc: 'pi0', dec: [[0.98823, ['g', 'g']], [0.01174, ['e+', 'e-', 'g']]] },
  'K+': { lab: 'K⁺', m: 493.677, q: 1, tau: 1.2380e-8, col: [245, 232, 90], cc: 'K-', dec: [[0.6356, ['mu+', 'nu']], [0.2067, ['pi+', 'pi0']], [0.0558, ['pi+', 'pi+', 'pi-']], [0.0507, ['pi0', 'e+', 'nu']], [0.0335, ['pi0', 'mu+', 'nu']], [0.0176, ['pi+', 'pi0', 'pi0']]] },
  K0S: { lab: 'K⁰s', m: 497.611, q: 0, tau: 8.954e-11, col: [232, 222, 150], cc: 'K0S', dec: [[0.692, ['pi+', 'pi-']], [0.307, ['pi0', 'pi0']]] },
  K0L: { lab: 'K⁰ʟ', m: 497.611, q: 0, tau: 5.116e-8, col: [232, 222, 150], cc: 'K0L', dec: [[0.2028, ['pi+', 'e-', 'nub']], [0.2028, ['pi-', 'e+', 'nu']], [0.1352, ['pi+', 'mu-', 'nub']], [0.1352, ['pi-', 'mu+', 'nu']], [0.1952, ['pi0', 'pi0', 'pi0']], [0.1254, ['pi+', 'pi-', 'pi0']]] },
  eta: { lab: 'η', m: 547.862, q: 0, tau: 5.02e-19, col: [255, 185, 225], cc: 'eta', dec: [[0.3936, ['g', 'g']], [0.3257, ['pi0', 'pi0', 'pi0']], [0.2292, ['pi+', 'pi-', 'pi0']], [0.0422, ['pi+', 'pi-', 'g']]] },
  Lam: { lab: 'Λ', m: 1115.683, q: 0, B: 1, tau: 2.617e-10, col: [195, 160, 255], cc: 'Lamb', dec: [[0.641, ['p', 'pi-']], [0.359, ['n', 'pi0']]] }, // (PDG 2024's mean life; it had the older 2.632×10⁻¹⁰ s, 1.26; PDG 2024's branchings 64.1/35.9%, it had 63.9/35.8, 1.27 bug 17)
  // the other light baryons with strange quarks (made when a quark is pulled out by hand, in the Inspect tab's quark view)
  'Sig+': { lab: 'Σ⁺', m: 1189.37, q: 1, B: 1, tau: 8.018e-11, col: [215, 150, 255], cc: 'Sigb-', dec: [[0.5157, ['p', 'pi0']], [0.4831, ['n', 'pi+']]] },
  'Sig-': { lab: 'Σ⁻', m: 1197.449, q: -1, B: 1, tau: 1.479e-10, col: [215, 150, 255], cc: 'Sigb+', dec: [[0.99848, ['n', 'pi-']]] },
  Xi0: { lab: 'Ξ⁰', m: 1314.86, q: 0, B: 1, tau: 2.90e-10, col: [180, 140, 255], cc: 'Xib0', dec: [[0.99524, ['Lam', 'pi0']]] },
  'Xi-': { lab: 'Ξ⁻', m: 1321.71, q: -1, B: 1, tau: 1.639e-10, col: [180, 140, 255], cc: 'Xib+', dec: [[0.99887, ['Lam', 'pi-']]] },
  'Omg-': { lab: 'Ω⁻', m: 1672.45, q: -1, B: 1, tau: 8.21e-11, col: [160, 125, 255], cc: 'Omgb+', dec: [[0.678, ['Lam', 'K-']], [0.236, ['Xi0', 'pi-']], [0.086, ['Xi-', 'pi0']]] },
  // short-lived resonances (mean life ħ/Γ, about 10⁻²³ s: they decay where they are made, as their products are all that
  // is ever seen of them; made in collisions by hadronize's strings and the plasma (resonate), or placed by hand)
  rho0: { lab: 'ρ⁰', m: 775.26, w: 149.1, q: 0, tau: 4.41e-24, col: [255, 140, 120], cc: 'rho0', res: true, dec: [[1, ['pi+', 'pi-']]] },
  'rho+': { lab: 'ρ⁺', m: 775.11, w: 149.1, q: 1, tau: 4.41e-24, col: [255, 140, 120], cc: 'rho-', res: true, dec: [[1, ['pi+', 'pi0']]] },
  omega: { lab: 'ω', m: 782.66, w: 8.68, q: 0, tau: 7.58e-23, col: [255, 170, 140], cc: 'omega', res: true, dec: [[0.893, ['pi+', 'pi-', 'pi0']], [0.084, ['pi0', 'g']], [0.0153, ['pi+', 'pi-']]] },
  phi: { lab: 'φ', m: 1019.461, w: 4.249, q: 0, tau: 1.549e-22, col: [240, 230, 140], cc: 'phi', res: true, dec: [[0.492, ['K+', 'K-']], [0.17, ['K0L', 'K0S']], [0.17, ['K0S', 'K0L']], [0.153, ['pi+', 'pi-', 'pi0']], [0.013, ['eta', 'g']]] },
  'Ks+': { lab: 'K*⁺', m: 891.67, w: 51.4, q: 1, tau: 1.28e-23, col: [245, 220, 110], cc: 'Ks-', res: true, dec: [[1 / 3, ['K0S', 'pi+']], [1 / 3, ['K0L', 'pi+']], [1 / 3, ['K+', 'pi0']]] },
  Ks0: { lab: 'K*⁰', m: 895.55, w: 47.3, q: 0, tau: 1.39e-23, col: [245, 220, 110], cc: 'Ksb0', res: true, dec: [[2 / 3, ['K+', 'pi-']], [1 / 6, ['K0S', 'pi0']], [1 / 6, ['K0L', 'pi0']]] },
  Dpp: { lab: 'Δ⁺⁺', m: 1232, w: 117, q: 2, B: 1, tau: 5.63e-24, col: [210, 150, 255], cc: 'Dbmm', res: true, dec: [[1, ['p', 'pi+']]] },
  Dp: { lab: 'Δ⁺', m: 1232, w: 117, q: 1, B: 1, tau: 5.63e-24, col: [210, 150, 255], cc: 'Dbm', res: true, dec: [[2 / 3, ['p', 'pi0']], [1 / 3, ['n', 'pi+']]] },
  D0: { lab: 'Δ⁰', m: 1232, w: 117, q: 0, B: 1, tau: 5.63e-24, col: [210, 150, 255], cc: 'Db0', res: true, dec: [[2 / 3, ['n', 'pi0']], [1 / 3, ['p', 'pi-']]] },
  Dm: { lab: 'Δ⁻', m: 1232, w: 117, q: -1, B: 1, tau: 5.63e-24, col: [210, 150, 255], cc: 'Dbp', res: true, dec: [[1, ['n', 'pi-']]] },
  // charm and bottom mesons (1.15, from the honest approximations: c and b quarks were made into light hadrons). Mean
  // lives and masses PDG 2024; their main decays, the rest of each total shared out over them in proportion (inclusive
  // rates; the many small channels left out). heavy: they fly through nuclei (their strong hits are not modelled).
  Dc0: { lab: 'D⁰', m: 1864.84, q: 0, tau: 4.103e-13, col: [120, 230, 255], cc: 'Dcb0', heavy: true, dec: [[0.0395, ['K-', 'pi+']], [0.144, ['K-', 'pi+', 'pi0']], [0.0822, ['K-', 'pi+', 'pi+', 'pi-']], [0.0549, ['K0S', 'pi+', 'pi-']], [0.0549, ['K0L', 'pi+', 'pi-']], [0.0353, ['K-', 'e+', 'nu']], [0.0341, ['K-', 'mu+', 'nu']], [0.0149, ['pi+', 'pi-', 'pi0']], [0.0124, ['K0S', 'pi0']], [0.0124, ['K0L', 'pi0']], [0.0041, ['K+', 'K-']]] },
  'Dc+': { lab: 'D⁺', m: 1869.66, q: 1, tau: 1.033e-12, col: [120, 230, 255], cc: 'Dc-', heavy: true, dec: [[0.0938, ['K-', 'pi+', 'pi+']], [0.0625, ['K-', 'pi+', 'pi+', 'pi0']], [0.0736, ['K0S', 'pi+', 'pi0']], [0.0736, ['K0L', 'pi+', 'pi0']], [0.0156, ['K0S', 'pi+']], [0.0146, ['K0L', 'pi+']], [0.0436, ['K0S', 'e+', 'nu']], [0.0436, ['K0L', 'e+', 'nu']], [0.0438, ['K0S', 'mu+', 'nu']], [0.0438, ['K0L', 'mu+', 'nu']], [0.0327, ['pi+', 'pi+', 'pi-']]] },
  'Ds+': { lab: 'D⁺s', m: 1968.35, q: 1, tau: 5.04e-13, col: [140, 210, 255], cc: 'Ds-', heavy: true, dec: [[0.045, ['phi', 'pi+']], [0.054, ['K+', 'K-', 'pi+']], [0.0145, ['K0S', 'K+']], [0.0145, ['K0L', 'K+']], [0.017, ['eta', 'pi+']], [0.0239, ['phi', 'e+', 'nu']], [0.0548, ['tau+', 'nutau']], [0.0055, ['mu+', 'numu']], [0.108, ['pi+', 'pi+', 'pi-', 'pi0']]] },
  'B+': { lab: 'B⁺', m: 5279.34, q: 1, tau: 1.638e-12, col: [255, 200, 120], cc: 'B-', heavy: true, dec: [[1.3e-7, ['Pcsb4338', 'p']], [0.11, ['Dcb0', 'e+', 'nu']], [0.11, ['Dcb0', 'mu+', 'nu']], [0.03, ['Dcb0', 'tau+', 'nutau']], [0.05, ['Dcb0', 'pi+']], [0.25, ['Dcb0', 'pi+', 'pi0']], [0.25, ['Dcb0', 'pi+', 'pi+', 'pi-']], [0.1, ['Dc-', 'pi+', 'pi+']], [0.08, ['Dcb0', 'Ds+']]] },
  B0: { lab: 'B⁰', m: 5279.65, q: 0, tau: 1.517e-12, col: [255, 200, 120], cc: 'Bb0', heavy: true, dec: [[0.105, ['Dc-', 'e+', 'nu']], [0.105, ['Dc-', 'mu+', 'nu']], [0.03, ['Dc-', 'tau+', 'nutau']], [0.05, ['Dc-', 'pi+']], [0.25, ['Dc-', 'pi+', 'pi0']], [0.25, ['Dc-', 'pi+', 'pi+', 'pi-']], [0.1, ['Dcb0', 'pi+', 'pi-']], [0.08, ['Dc-', 'Ds+']]] },
  // charm and bottom made in hadron collisions (Realistic particles 5, 1.27; the switch's own, nothing else makes them):
  // the Λc⁺, B⁰s and Λb⁰ (masses and mean lives PDG 2024 as I know them; main decays, the rest of each total shared out
  // over them in proportion, as the D's and B's above), the J/ψ and the Υ(1S) (narrow resonances: ħ/Γ, their lepton
  // pairs measured, the hadrons from three gluons as a few typical states of the measured mean multiplicity)
  'Lc+': { lab: 'Λc⁺', m: 2286.46, q: 1, B: 1, tau: 2.026e-13, col: [150, 220, 255], cc: 'Lcb-', heavy: true, dec: [[0.0628, ['p', 'K-', 'pi+']], [0.0159, ['p', 'K0S']], [0.0159, ['p', 'K0L']], [0.0129, ['Lam', 'pi+']], [0.071, ['Lam', 'pi+', 'pi0']], [0.036, ['Lam', 'pi+', 'pi+', 'pi-']], [0.0356, ['Lam', 'e+', 'nu']], [0.035, ['Lam', 'mu+', 'nu']], [0.0125, ['Sig+', 'pi0']], [0.046, ['p', 'K-', 'pi+', 'pi0']]] },
  Bs0: { lab: 'B⁰s', m: 5366.93, q: 0, tau: 1.520e-12, col: [255, 210, 140], cc: 'Bsb0', heavy: true, dec: [[0.081, ['Ds-', 'e+', 'nu']], [0.081, ['Ds-', 'mu+', 'nu']], [0.03, ['Ds-', 'tau+', 'nutau']], [0.003, ['Ds-', 'pi+']], [0.3, ['Ds-', 'pi+', 'pi0']], [0.3, ['Ds-', 'pi+', 'pi+', 'pi-']], [0.1, ['Ds-', 'Ds+']]] },
  Lb0: { lab: 'Λb⁰', m: 5619.60, q: 0, B: 1, tau: 1.471e-12, col: [255, 190, 110], cc: 'Lbb0', heavy: true, dec: [[9.6e-7, ['Pc4312', 'K-']], [3.6e-6, ['Pc4440', 'K-']], [1.7e-6, ['Pc4457', 'K-']], [0.062, ['Lc+', 'e-', 'nub']], [0.062, ['Lc+', 'mu-', 'nub']], [0.02, ['Lc+', 'tau-', 'nutaub']], [0.0049, ['Lc+', 'pi-']], [0.3, ['Lc+', 'pi-', 'pi0']], [0.3, ['Lc+', 'pi-', 'pi+', 'pi-']], [0.08, ['Lc+', 'Ds-']]] },
  Jpsi: { lab: 'J/ψ', m: 3096.900, w: 0.0926, q: 0, tau: 7.11e-21, col: [140, 240, 255], cc: 'Jpsi', res: true, dec: [[0.05971, ['e+', 'e-']], [0.05961, ['mu+', 'mu-']], [0.0169, ['pi+', 'pi-', 'pi0']], [0.041, ['pi+', 'pi-', 'pi+', 'pi-', 'pi0']], [0.029, ['pi+', 'pi-', 'pi+', 'pi-', 'pi+', 'pi-', 'pi0']], [0.00212, ['p', 'pbar']], [0.3, ['pi+', 'pi-', 'pi0', 'pi0', 'pi+', 'pi-']], [0.25, ['K+', 'K-', 'pi+', 'pi-', 'pi0']], [0.25, ['pi+', 'pi-', 'pi0', 'pi0', 'pi0', 'eta']]] },
  Ups: { lab: 'Υ', m: 9460.40, w: 0.05402, q: 0, tau: 1.218e-20, col: [255, 225, 150], cc: 'Ups', res: true, dec: [[0.0238, ['e+', 'e-']], [0.0248, ['mu+', 'mu-']], [0.026, ['tau+', 'tau-']], [0.3, ['pi+', 'pi-', 'pi+', 'pi-', 'pi+', 'pi-', 'pi0', 'pi0', 'pi0', 'pi0']], [0.3, ['K+', 'K-', 'pi+', 'pi-', 'pi+', 'pi-', 'pi0', 'pi0', 'pi0']], [0.25, ['p', 'pbar', 'pi+', 'pi-', 'pi+', 'pi-', 'pi0', 'pi0']]] },
  // the weak force's carriers (W and Z bosons, 1.27): made only above √s ≈ 80–90 GeV; mean life ħ/Γ (about 3×10⁻²⁵ s), so
  // they decay where they are made, as the resonances do (res); ew: their decays and their making are hep.js's "W and Z
  // bosons" (their hadronic decays, 67–70%, are quark pairs: EW_HAD; dec here: the lepton pairs, measured, PDG 2024)
  'W+': { lab: 'W⁺', m: 80369.2, w: 2085, q: 1, tau: 3.157e-25, col: [255, 125, 215], cc: 'W-', res: true, ew: true, dec: [[0.1071, ['e+', 'nu']], [0.1063, ['mu+', 'numu']], [0.1138, ['tau+', 'nutau']]] },
  Z0: { lab: 'Z⁰', m: 91188.0, w: 2495.5, q: 0, tau: 2.638e-25, col: [185, 150, 255], cc: 'Z0', res: true, ew: true, dec: [[0.033632, ['e-', 'e+']], [0.033662, ['mu-', 'mu+']], [0.033696, ['tau-', 'tau+']], [0.2 / 3, ['nu', 'nub']], [0.2 / 3, ['numu', 'numub']], [0.2 / 3, ['nutau', 'nutaub']]] }, // (1.27 bug 17: PDG 2024's M_Z and Γ_Z; it had 91187.6, 2495.2)
  H0: { lab: 'H⁰', m: 125200, w: 4.07, q: 0, tau: 1.617e-22, col: [255, 214, 120], cc: 'H0', res: true, ew: true, dec: [[0.063, ['tau-', 'tau+']], [0.00022, ['mu-', 'mu+']], [0.0023, ['g', 'g']]] }, // (the Higgs boson, 1.27 feature 25: hep.js "The Higgs boson"; dec here: its lepton and photon pairs; H_HAD the rest)
  // pentaquarks (1.28.3, the owner's item 52): LHCb's, u u d c c̄ (P_c, seen in Λb → J/ψ p K⁻, 2015 and 2019) and u d s c c̄
  // (P_cs(4338), in B⁻ → J/ψ Λ p̄, 2022): masses and widths as measured (mean life ħ/Γ), each decaying to the J/ψ and the
  // baryon it was seen with; and the hexaquark candidate d*(2380) (WASA-at-COSY, 2014: B = 2, a dibaryon whose nature is
  // still argued), its decays the measured channels' shares (rounded): d π π, n p π π, n p π, n p
  Pc4312: { sym: 'Pc⁺', lab: 'Pc(4312)⁺', m: 4311.9, w: 9.8, q: 1, B: 1, tau: 6.72e-23, col: [255, 150, 200], cc: 'Pcb4312', res: true, dec: [[1, ['Jpsi', 'p']]] },
  Pc4440: { sym: 'Pc⁺', lab: 'Pc(4440)⁺', m: 4440.3, w: 20.6, q: 1, B: 1, tau: 3.20e-23, col: [255, 140, 190], cc: 'Pcb4440', res: true, dec: [[1, ['Jpsi', 'p']]] },
  Pc4457: { sym: 'Pc⁺', lab: 'Pc(4457)⁺', m: 4457.3, w: 6.4, q: 1, B: 1, tau: 1.03e-22, col: [255, 160, 210], cc: 'Pcb4457', res: true, dec: [[1, ['Jpsi', 'p']]] },
  /* (1.39.3 item 119) LHCb's second strange pentaquark (2021): 4458.8 MeV, 17.3 MeV wide, seen in J/ψ Λ. And the
     triple-charm Ω_ccc⁺⁺, predicted (lattice QCD: 4796 MeV; mean life predicted 0.2–0.3 ps), not yet seen (unseen):
     its weak decay c → s here as Λc⁺ D⁺ K̄⁰. */
  Pcs4459: { sym: 'Pcs⁰', lab: 'Pcs(4459)⁰', m: 4458.8, w: 17.3, q: 0, B: 1, tau: 3.80e-23, col: [225, 160, 255], cc: 'Pcsb4459', res: true, dec: [[1, ['Jpsi', 'Lam']]] },
  Omccc: { lab: 'Ωccc⁺⁺', m: 4796, q: 2, B: 1, tau: 2.5e-13, col: [255, 120, 160], cc: 'Omcccb', unseen: true, dec: [[1, ['Lc+', 'Dc+', 'K0S']]] },
  Pcs4338: { sym: 'Pcs⁰', lab: 'Pcs(4338)⁰', m: 4338.2, w: 7.0, q: 0, B: 1, tau: 9.40e-23, col: [240, 170, 255], cc: 'Pcsb4338', res: true, dec: [[1, ['Jpsi', 'Lam']]] },
  dstar: { sym: 'd*⁺', lab: 'd*(2380)⁺', m: 2380, w: 70, q: 1, B: 2, tau: 9.40e-24, col: [255, 200, 160], cc: 'dstar', res: true, dec: [[0.23, ['d', 'pi+', 'pi-']], [0.14, ['d', 'pi0', 'pi0']], [0.30, ['p', 'n', 'pi+', 'pi-']], [0.12, ['p', 'n', 'pi0', 'pi0']], [0.12, ['p', 'n', 'pi0']], [0.09, ['p', 'n']]] }, // (cc itself: its antiparticle is not made here)
  'tau-': { lab: 'τ⁻', m: 1776.86, q: -1, tau: 2.903e-13, col: [255, 115, 150], cc: 'tau+', dec: [[0.1782, ['e-', 'nub', 'nu']], [0.1739, ['mu-', 'nub', 'nu']], [0.1082, ['pi-', 'nu']], [0.2549, ['pi-', 'pi0', 'nu']], [0.0926, ['pi-', 'pi0', 'pi0', 'nu']], [0.0899, ['pi-', 'pi-', 'pi+', 'nu']], [0.0455, ['pi-', 'pi-', 'pi+', 'pi0', 'nu']], [0.0104, ['pi-', 'pi0', 'pi0', 'pi0', 'nu']], [0.0070, ['K-', 'nu']]] },
};
/* ---- (1.39, item 103; the owner: "add strange matter or dark matter or stuff like that based off of what's been found").
   Found: the X(3872) (Belle 2003; a cc̄ pair with a light pair, or a D⁰D̄*⁰ molecule: it sits 0.04 MeV under that
   threshold) and the doubly charmed Tcc(3875)⁺ (LHCb 2021; Γ 48 keV), PDG masses, widths and decays. Hypothetical
   (hypo: labelled so wherever they show; their numbers are the experiments' limits or a model's): a WIMP of 40 GeV at
   LZ's 2024 limit, a QCD axion at CAST's 2024 limit, a strangelet (bag model), a Dirac magnetic monopole, Farrar's
   sexaquark (uuddss, stable below 2(mp + me)) and the 17 MeV dark photon (ATOMKI's X17, mixing ε = 10⁻³:
   Γ = αε²m/3). Stable ones have τ = ∞ and no decays. In flight: darkStep. */
Object.assign(XP, {
  X3872: { sym: 'X', lab: 'X(3872)', m: 3871.64, w: 1.19, q: 0, B: 0, tau: 5.53e-22, col: [150, 255, 220], cc: 'X3872', res: true, dec: [[0.37, ['Dc0', 'Dcb0', 'pi0']], [0.19, ['Dc0', 'Dcb0', 'g']], [0.041, ['Jpsi', 'pi+', 'pi-']], [0.044, ['Jpsi', 'pi+', 'pi-', 'pi0']], [0.008, ['Jpsi', 'g']]].map(([b, t]) => [b / 0.653, t]) },
  Tcc: { sym: 'Tcc⁺', lab: 'Tcc(3875)⁺', m: 3874.83, w: 0.048, q: 1, B: 0, tau: 1.371e-20, col: [120, 255, 200], cc: 'Tccb', res: true, dec: [[0.6, ['Dc0', 'Dc0', 'pi+']], [0.25, ['Dc+', 'Dc0', 'pi0']], [0.15, ['Dc+', 'Dc0', 'g']]] },
  wimp: { lab: 'χ', m: 40000, q: 0, B: 0, tau: Infinity, col: [150, 150, 190], cc: 'wimp', hypo: true, dark: 'wimp', strong: false, dec: [] },
  axion: { lab: 'a', m: 1e-11, q: 0, B: 0, tau: Infinity, col: [255, 230, 120], cc: 'axion', hypo: true, dark: 'axion', strong: false, dec: [] },
  slet: { lab: 'strangelet', m: sletMass(20), q: 2, B: 20, tau: Infinity, col: [255, 120, 60], cc: 'slet', hypo: true, dark: 'slet', strong: false, dec: [] },
  mono: { lab: 'monopole', m: 1e7, q: 0, B: 0, tau: Infinity, col: [255, 90, 255], cc: 'mono', hypo: true, dark: 'mono', strong: false, dec: [] },
  Sx: { sym: 'S', lab: 'S (uuddss)', m: 1880, q: 0, B: 2, tau: Infinity, col: [200, 200, 255], cc: 'Sxb', hypo: true, strong: false, dec: [] },
  Ap: { lab: 'A′(17)', m: 16.70, q: 0, B: 0, tau: 1.62e-14, col: [190, 120, 255], cc: 'Ap', hypo: true, dec: [[1, ['e+', 'e-']]] },
  /* (1.39.1 item 108; the owner: "add a few more hypotheticals, like sterile neutrinos and any other interesting ones you
     can find") At today's limits: a 7.1 keV sterile neutrino, decaying to ν γ (the 3.55 keV line; XRISM 2025: Γ < 1.0×10⁻²⁷
     s⁻¹, so τ at 10²⁷ s); a 1 GeV heavy neutral lepton (Majorana, mixing |U_e|² = 10⁻⁹, near the limits: τ ≈ 3 ms, an
     estimate); the glueball candidate η(2370) (PDG 2025: 2377 MeV, 148 MeV wide, 0⁻⁺ as BESIII found in 2024; seen in K K̄ π,
     π π η, its shares not measured); a gluino R-hadron (g̃ u d̄, 2.3 TeV, just above ATLAS's 2.27 TeV for 30 ns; it decays to
     hadrons and a 100 GeV neutralino); the neutralino (a WIMP: recoils as the WIMP's); a Z′ (6 TeV, above ATLAS's 5.5 TeV for
     the sequential model, decaying as a Z, 3.1% wide); a millicharged particle (charge 0.001 e, 100 MeV); a microscopic black
     hole (12 TeV, above CMS's 2026 limits of 8.4–11.4 TeV: it evaporates at once, bhDecay). */
  nuS: { lab: 'νs', m: 7.1e-3, q: 0, B: 0, tau: 1e27, col: [170, 210, 255], cc: 'nuS', hypo: true, strong: false, dec: [[1, ['nu', 'g']]] },
  HNL: { lab: 'N', m: 1000, q: 0, B: 0, tau: 3e-3, col: [140, 200, 255], cc: 'HNL', hypo: true, strong: false, dec: [[0.35, ['e-', 'pi+']], [0.35, ['e+', 'pi-']], [0.15, ['nu', 'pi0']], [0.1, ['e-', 'e+', 'nu']], [0.05, ['mu-', 'e+', 'nu']]] },
  G2370: { sym: 'G', lab: 'η(2370)', m: 2377, w: 148, q: 0, B: 0, tau: 4.45e-24, col: [255, 255, 255], cc: 'G2370', res: true, hypo: true, strong: false, dec: [[0.35, ['K+', 'K-', 'pi0']], [0.15, ['K0S', 'K0S', 'pi0']], [0.25, ['pi0', 'pi0', 'eta']], [0.25, ['pi+', 'pi-', 'eta']]] },
  Rg: { lab: 'R(g̃ud̄)⁺', m: 2.3e6, q: 1, B: 0, tau: 3e-8, col: [255, 170, 60], cc: 'Rgb', hypo: true, strong: false, bsm: 'rh', dec: [[1, ['neut']]] },
  neut: { lab: 'χ̃⁰', m: 1e5, q: 0, B: 0, tau: Infinity, col: [160, 160, 210], cc: 'neut', hypo: true, dark: 'wimp', strong: false, dec: [] },
  Zp: { lab: 'Z′', m: 6e6, w: 1.86e5, q: 0, B: 0, tau: 3.54e-27, col: [205, 150, 255], cc: 'Zp', res: true, ew: true, hypo: true, dec: [[0.033632, ['e-', 'e+']], [0.033662, ['mu-', 'mu+']], [0.033696, ['tau-', 'tau+']], [0.2 / 3, ['nu', 'nub']], [0.2 / 3, ['numu', 'numub']], [0.2 / 3, ['nutau', 'nutaub']]] },
  mCP: { lab: 'χq', m: 100, q: 0.001, B: 0, tau: Infinity, col: [200, 230, 160], cc: 'mCPb', hypo: true, strong: false, dec: [] },
  /* (1.39.2 item 110) A scalar leptoquark, S₁-like (charge −⅓: e⁻ u), 2.0 TeV: above the LHC's pair-production limits for a
     first-generation one (about 1.8 TeV) and, with a small coupling (y = 0.1: Γ = y²M/16π = 0.40 GeV, τ 1.65×10⁻²⁴ s),
     below the resonant searches' reach (ATLAS 2025: up to 3.4 TeV, but for y = 1). Made only as a pair (pairMade: the
     placing makes its antiparticle too), and the pair decays together (bsmDecay 'lq'): its lone quark could not become
     hadrons with the charge whole. A leptoquark carries a third of a baryon number (the quark it turns into) and a lepton
     number: B ⅓ (1.39.3: it had 0, so the single one's decay made baryon number). */
  LQ: { lab: 'LQ⁻¹ᐟ³', m: 2.0e6, w: 400, q: -1 / 3, B: 1 / 3, tau: 1.65e-24, col: [255, 140, 200], cc: 'LQb', res: true, hypo: true, strong: false, pairMade: true, bsm: 'lq', dec: [[1, ['e-']]] },
  /* (1.39.3 item 111) A single leptoquark, as the LHC makes one: u + g → LQ + e⁺. The struck proton's other quarks (a u d
     diquark, 580 MeV: its constituent mass) fly on, colour-joined to the leptoquark; when it decays (e⁻ u), that u and the
     diquark become hadrons together (charge +1, baryon number 1: whole). qRem: the diquark, a third of a charge and two of
     a baryon, never free: it lives only with its leptoquark (1.65×10⁻²⁴ s). */
  LQs: { lab: 'LQ⁻¹ᐟ³', m: 2.0e6, w: 400, q: -1 / 3, B: 1 / 3, tau: 1.65e-24, col: [255, 140, 200], cc: 'LQb', res: true, hypo: true, strong: false, singleMade: true, bsm: 'lqs', dec: [[1, ['e-']]] },
  qRem: { lab: '(ud)', m: 580, q: 1 / 3, B: 2 / 3, tau: Infinity, col: [200, 200, 200], cc: 'qRem', strong: false, remnant: true, dec: [] },
  BH: { lab: 'BH', m: 1.2e7, q: 0, B: 0, tau: 1e-27, col: [120, 80, 160], cc: 'BH', res: true, hypo: true, strong: false, bsm: 'bh', dec: [[1, ['g']]] },
});
/* A strangelet of A quarks-in-threes (bag model, absolutely stable strange matter assumed): ε₀ = 900 MeV a baryon
   (below the 930 MeV of iron's, which is what would make it stable) and a surface term, MeV. Charge about 0.1·A. */
function sletMass(A) { return A * (900 + 50 / Math.cbrt(A)); }
function conjTok(t) { return XP[t] ? XP[t].cc : ({ 'e-': 'e+', 'e+': 'e-', nu: 'nub', nub: 'nu', numu: 'numub', numub: 'numu', nutau: 'nutaub', nutaub: 'nutau', p: 'pbar', pbar: 'p', n: 'nbar', nbar: 'n', d: 'dbar', dbar: 'd', t: 'tbar', tbar: 't', h: 'hbar', hbar: 'h', a: 'abar', abar: 'a' })[t] || t; }
for (const [k, of, lab] of [['Pcsb4459', 'Pcs4459', 'P̄cs(4459)⁰'], ['Omcccb', 'Omccc', 'Ω̄ccc⁻⁻'], ['LQb', 'LQ', 'L̄Q⁺¹ᐟ³'], ['Rgb', 'Rg', 'R(g̃ūd)⁻'], ['mCPb', 'mCP', 'χ̄q'], ['Tccb', 'Tcc', 'T̄cc(3875)⁻'], ['Sxb', 'Sx', 'S̄ (ūūd̄d̄s̄s̄)'], ['Pcb4312', 'Pc4312', 'P̄c(4312)⁻'], ['Pcb4440', 'Pc4440', 'P̄c(4440)⁻'], ['Pcb4457', 'Pc4457', 'P̄c(4457)⁻'], ['Pcsb4338', 'Pcs4338', 'P̄cs(4338)⁰'], ['K-', 'K+', 'K⁻'], ['Lamb', 'Lam', 'Λ̄'], ['tau+', 'tau-', 'τ⁺'], ['Sigb-', 'Sig+', 'Σ̄⁻'], ['Sigb+', 'Sig-', 'Σ̄⁺'], ['Xib0', 'Xi0', 'Ξ̄⁰'], ['Xib+', 'Xi-', 'Ξ̄⁺'], ['Omgb+', 'Omg-', 'Ω̄⁺'], ['rho-', 'rho+', 'ρ⁻'], ['Ks-', 'Ks+', 'K*⁻'], ['Ksb0', 'Ks0', 'K̄*⁰'], ['Dbmm', 'Dpp', 'Δ̄⁻⁻'], ['Dbm', 'Dp', 'Δ̄⁻'], ['Db0', 'D0', 'Δ̄⁰'], ['Dbp', 'Dm', 'Δ̄⁺'], ['Dcb0', 'Dc0', 'D̄⁰'], ['Dc-', 'Dc+', 'D⁻'], ['Ds-', 'Ds+', 'D⁻s'], ['B-', 'B+', 'B⁻'], ['Bb0', 'B0', 'B̄⁰'], ['Lcb-', 'Lc+', 'Λ̄c⁻'], ['Bsb0', 'Bs0', 'B̄⁰s'], ['Lbb0', 'Lb0', 'Λ̄b⁰'], ['W-', 'W+', 'W⁻']]) { // the antiparticles: every charge reversed, decays mirrored
  const s = XP[of];
  XP[k] = Object.assign({}, s, { lab, q: -s.q, B: s.B ? -s.B : 0, cc: of, dec: s.dec.map(([b, ps]) => [b, ps.map(conjTok)]) });
  if (s.sym) XP[k].sym = { 'Pc⁺': 'P̄c⁻', 'Pcs⁰': 'P̄cs⁰', 'Tcc⁺': 'T̄cc⁻', S: 'S̄' }[s.sym] || s.sym; // (the antipentaquarks' short symbols, 1.28.3)
}
/* Neutrinos keep their flavour (labels only: they leave the box untouched): a muon's decay gives a muon neutrino and an
   electron antineutrino, a pion's the neutrino of the muon or electron it makes, a tau's a tau neutrino with the rest;
   nuclei (β decay, capture) the electron's. 'nu', 'nub' are the electron's; 'numu', 'numub', 'nutau', 'nutaub'. */
for (const [k, d] of Object.entries(XP)) {
  const lep = /^tau/.test(k) ? 'tau' : /^mu[+-]$/.test(k) ? 'mu' : null;
  d.dec = d.dec.map(([b, ps]) => {
    const fl = ps.includes('mu-') || ps.includes('mu+') ? 'mu' : 'e';
    let own = false; // (a lepton decaying: one neutrino is its own flavour, of its own lepton number)
    return [b, ps.map(t => {
      if (t !== 'nu' && t !== 'nub') return t;
      const anti = t === 'nub';
      if (lep && !own && anti === (d.q > 0)) { own = true; return lep === 'mu' ? (anti ? 'numub' : 'numu') : (anti ? 'nutaub' : 'nutau'); }
      if (!lep && fl === 'mu') return anti ? 'numub' : 'numu';
      if (lep === 'tau' && fl === 'mu') return anti ? 'numub' : 'numu';
      return t;
    })];
  });
}

/* ---- final-state items: { t: 'x', sp } an unstable particle, { t: 'A', Z, N, anti } a nucleus or nucleon,
   { t: 'e', q } an electron or positron, { t: 'g' } a photon, { t: 'v', anti } a neutrino */
const NUCTOK = { p: [1, 0, 0], n: [0, 1, 0], pbar: [1, 0, 1], nbar: [0, 1, 1], d: [1, 1, 0], t: [1, 2, 0], h: [2, 1, 0], a: [2, 2, 0], dbar: [1, 1, 1], tbar: [1, 2, 1], hbar: [2, 1, 1], abar: [2, 2, 1] };
function item(tok) {
  if (typeof tok !== 'string') return tok;
  if (XP[tok]) return { t: 'x', sp: tok };
  const nt = NUCTOK[tok];
  if (nt) return { t: 'A', Z: nt[0], N: nt[1], anti: !!nt[2] };
  if (tok === 'e-' || tok === 'e+') return { t: 'e', q: tok === 'e-' ? -1 : 1 };
  return tok === 'g' ? { t: 'g' } : { t: 'v', anti: /b$/.test(tok), fl: /tau/.test(tok) ? 'tau' : /mu/.test(tok) ? 'mu' : 'e' };
}
function massOf(it) { return it.t === 'x' ? (it.m || XP[it.sp].m) : it.t === 'A' ? nucMeV(it.Z, it.N) : it.t === 'e' ? PHYS.MEC2 : 0; }
function conjItem(it) {
  return it.t === 'x' ? { t: 'x', sp: XP[it.sp].cc } : it.t === 'A' ? { t: 'A', Z: it.Z, N: it.N, anti: !it.anti } : it.t === 'e' ? { t: 'e', q: -it.q } : it.t === 'v' ? { t: 'v', anti: !it.anti } : it;
}
/* (1.39.6, item 124) Antimatter's mirror: while _CC is set (the absorption of a π⁺ or K⁺ by an antinucleus, run as the
   matter one, π⁻ or K⁻ on a nucleus), every item made is its antiparticle (ccFull keeps what else it carries: electrons
   kept, a mass), and the event's caption is written for the antimatter. */
let _CC = null;
const ccA = (p) => (_CC ? !p.anti : !!p.anti); // (a target's matter as the mirror sees it: antimatter is "matter" while _CC is set)
/* Run fn as the matter process for an antimatter particle o (its species the matter one meanwhile), every particle made
   its antiparticle; ctx: { pre, sub } for the caption. */
function ccRun(o, fn, ctx) { const sp = o.sp; _CC = ctx || {}; o.sp = XP[sp].cc; try { return fn(); } finally { _CC = null; o.sp = sp; } }
function ccFull(it) { if (!it || typeof it !== 'object') return it; const c = conjItem(it); if (c.t === 'x' && !XP[c.sp]) return it; return Object.assign({}, it, c); }
function labelOf(it) {
  if (it.t === 'x') return XP[it.sp].lab;
  if (it.t === 'e') return it.q < 0 ? 'e⁻' : 'e⁺';
  if (it.t === 'g') return 'γ';
  if (it.t === 'v') return nuLab(it.anti, it.fl);
  const { Z, N, anti } = it;
  if (Z === 1 && N === 0) return anti ? 'p̄' : 'p';
  if (Z === 0 && N === 1) return anti ? 'n̄' : 'n';
  if (!anti && Z === 2 && N === 2) return 'α';
  if (!anti && Z === 1 && N === 1) return 'd';
  if (!anti && Z === 1 && N === 2) return 't';
  return nucSymA(Z, N, anti);
}
function partLabel(p) { return p.k === ELEC ? 'e⁻' : p.k === POS ? 'e⁺' : labelOf({ t: 'A', Z: p.Z, N: p.N, anti: !!p.anti }); }
function sortKey(it) {
  if (it.t === 'A') { const A = it.Z + it.N; return (it.anti ? 2000 : 0) + (A > 4 ? -A : 1000 - 10 * A - it.Z); }
  return it.t === 'x' ? 3000 + XP[it.sp].m / 10 : it.t === 'e' ? 4000 : it.t === 'g' ? 5000 : 6000;
}
/* "²³Na + 2p + 3π⁰ + γ": heavy nuclei first, then light ones, antimatter, mesons, leptons, photons, neutrinos. */
function summarize(items) {
  const cnt = new Map();
  for (const it of items) { const l = labelOf(it), e = cnt.get(l) || { n: 0, k: sortKey(it) }; e.n++; cnt.set(l, e); }
  const parts = [...cnt.entries()].sort((a, b) => a[1].k - b[1].k).map(([l, e]) => (e.n > 1 ? e.n : '') + l);
  return parts.length > 9 ? parts.slice(0, 8).join(' + ') + ' + …' : parts.join(' + ');
}
function pickBr(list) { // [[weight, value], …]
  let tot = 0; for (const c of list) tot += Math.max(0, c[0]);
  let u = rnd() * tot;
  for (const c of list) { u -= Math.max(0, c[0]); if (u < 0) return c[1]; }
  return list[list.length - 1][1];
}
function poisson(m) {
  if (m > 30) return Math.max(0, Math.round(m + Math.sqrt(m) * gauss()));
  const L = Math.exp(-m); let k = 0, p = 1;
  do { k++; p *= rnd(); } while (p > L);
  return k - 1;
}
const _lnF = [0];
function lnFact(n) { for (let k = _lnF.length; k <= n; k++) _lnF[k] = _lnF[k - 1] + Math.log(k); return _lnF[n]; }
/* ln Γ(x) for whole and half-whole x ≥ ½ (the 3-D Fermi weights, 1.25). */
function lnGamma(x) { if (Math.abs(x - Math.round(x)) < 1e-9) return lnFact(Math.round(x) - 1); let r = 0.5 * Math.log(Math.PI); for (let y = 0.5; y < x - 1e-9; y += 1) r += Math.log(y); return r; }

/* ---- four-momenta [E, px, py] (MeV); in a 3-D world [E, px, py, pz] (1.25): every helper below takes either, by its
   length, so an event works out the same in both (in the flat world the arithmetic and the random draws are exactly
   those of before 1.25). */
function p4of(p, bare) { // bare: a nucleus without its electrons (they ride along and are handed back after)
  const mf = restE(p) / MEV, m = bare && p.k === NUC ? nucMeV(p.Z, p.N) : mf, K = keOf(p) / MEV * (m / mf);
  const pm = Math.sqrt(Math.max(0, K * (K + 2 * m)));
  if (W.d3) { // (3-D, 1.25: along its velocity in depth)
    let ux = 1, uy = 0, uz = 0;
    if (p.rad) { ux = p.ux; uy = p.uy; uz = p.uz || 0; } else { const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz); if (v > 0) { ux = p.vx / v; uy = p.vy / v; uz = p.vz / v; } }
    return [m + K, pm * ux, pm * uy, pm * uz];
  }
  let ux = 1, uy = 0;
  if (p.rad) { ux = p.ux; uy = p.uy; } else { const v = Math.hypot(p.vx, p.vy); if (v > 0) { ux = p.vx / v; uy = p.vy / v; } }
  return [m + K, pm * ux, pm * uy];
}
const add4 = (a, b) => (a.length > 3 ? [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]] : [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const mass4 = (v) => (v.length > 3 ? Math.sqrt(Math.max(0, v[0] * v[0] - v[1] * v[1] - v[2] * v[2] - v[3] * v[3])) : Math.sqrt(Math.max(0, v[0] * v[0] - v[1] * v[1] - v[2] * v[2])));
const toLab = (v, bx, by, bz, g) => (v.length > 3 ? boost3(v[0], v[1], v[2], v[3], -bx, -by, -bz, g) : boost(v[0], v[1], v[2], -bx, -by, g)); // from a frame moving at (bx, by[, bz]) (units of c) to the lab (g: its Lorentz factor, when known exactly, 1.26)
const toRest = (v, bx, by, bz) => (v.length > 3 ? boost3(v[0], v[1], v[2], v[3], bx, by, bz) : boost(v[0], v[1], v[2], bx, by)); // and back
const vel4 = (P) => (P.length > 3 ? [P[1] / P[0], P[2] / P[0], P[3] / P[0]] : [P[1] / P[0], P[2] / P[0]]); // (the velocity of a four-momentum's frame: toLab(v, ...vel4(P)))
const pmag = (v) => (v.length > 3 ? Math.sqrt(v[1] * v[1] + v[2] * v[2] + v[3] * v[3]) : Math.hypot(v[1], v[2])); // (a four-momentum's |p|)
const unit3 = (v) => { if (v.length < 4) return null; const L = pmag(v) || 1; return [v[1] / L, v[2] / L, v[3] / L]; }; // (3-D: its direction, for jetMomenta's opts.ax3)
let _evZ3 = 0; // (3-D: the depth of the nuclear encounter being worked out, for finishReaction, 1.25)
const neg4 = (E, P) => (P.length > 3 ? [E, -P[1], -P[2], -P[3]] : [E, -P[1], -P[2]]); // (energy E, momentum −P's)
/* A random direction: in the plane from one draw, on the sphere from two in 3-D (1.25). A new array. */
function rdir() { if (W.d3) { const u = rndDir(); return [u[0], u[1], u[2]]; } const th = rnd() * 2 * Math.PI; return [Math.cos(th), Math.sin(th)]; }
const turn2 = (ux, uy, a) => [ux * Math.cos(a) - uy * Math.sin(a), ux * Math.sin(a) + uy * Math.cos(a)];
/* A direction u (2 or 3 numbers) turned by the angle a: in the plane, a turn; in 3-D, about an axis across it at a random
   azimuth (one draw, turn3). */
function turnU(u, a) { if (u.length > 2) { const t = turn3(u[0], u[1], u[2], Math.abs(a)); return [t[0], t[1], t[2]]; } return turn2(u[0], u[1], a); }
function breakupQ(M, m1, m2) { const s = M * M, a = s - (m1 + m2) * (m1 + m2), b = s - (m1 - m2) * (m1 - m2); return a > 0 && b > 0 ? Math.sqrt(a * b) / (2 * M) : 0; }
/* Two bodies flying apart along ±(ux, uy[, uz]) in the rest frame of mass M. */
function twoBody(M, m1, m2, ux, uy, uz) {
  const q = breakupQ(M, m1, m2);
  if (uz !== undefined) return [[Math.sqrt(m1 * m1 + q * q), q * ux, q * uy, q * uz], [Math.sqrt(m2 * m2 + q * q), -q * ux, -q * uy, -q * uz]]; // (3-D, 1.25)
  return [[Math.sqrt(m1 * m1 + q * q), q * ux, q * uy], [Math.sqrt(m2 * m2 + q * q), -q * ux, -q * uy]];
}
/* n bodies of masses ms sharing the rest energy M, their momenta drawn uniformly over relativistic phase space. In
   two dimensions the two-body phase space is the same for every split (π/2M), so drawing the intermediate masses
   uniformly (sorted uniform numbers, as in James's GENBOD) gives the invariant phase space with no weights.
   Returns [E, px, py] for each in the rest frame, or null if M is too small. In a 3-D world phaseSpace3. */
function phaseSpace(M, ms) {
  if (W.d3) return phaseSpace3(M, ms);
  const n = ms.length;
  if (!n) return [];
  if (n === 1) return [[M, 0, 0]];
  let sum = 0; for (const m of ms) sum += m;
  const T = M - sum;
  if (!(T >= 0)) return null;
  const r = []; for (let i = 0; i < n - 2; i++) r.push(rnd()); r.sort((a, b) => a - b);
  const Mk = new Array(n); let acc = 0;
  for (let k = 0; k < n; k++) { acc += ms[k]; Mk[k] = k === 0 ? ms[0] : k === n - 1 ? M : acc + T * r[k - 1]; }
  const v = [];
  for (let k = 1; k < n; k++) { // the first k bodies (mass Mk[k−1]) and body k fly apart in the rest frame of the first k + 1
    const q = breakupQ(Mk[k], Mk[k - 1], ms[k]), [ux, uy] = rdir(), Es = Math.sqrt(Mk[k - 1] * Mk[k - 1] + q * q);
    if (k === 1) v.push([Es, q * ux, q * uy]); // (the first body on its own: given its momentum directly, as it may be massless)
    else { const bx = q * ux / Es, by = q * uy / Es; for (let i = 0; i < k; i++) v[i] = toLab(v[i], bx, by); }
    v.push([Math.sqrt(ms[k] * ms[k] + q * q), -q * ux, -q * uy]);
  }
  return v;
}
/* (3-D, 1.25) The same in three dimensions: GENBOD proper. There the two-body phase space grows with the momentum the two
   share (πq/M), so the uniform intermediate masses are weighted by the product of the breakup momenta, Πq, and kept by
   rejection against its largest possible value (James's bound: each q at the most its masses allow). Directions on the
   sphere. Exact for two bodies (no draw is rejected); the acceptance falls with the number of bodies (measured: see
   PERF-NOTES 1.25), and after PS3_TRIES tries the last draw is kept (its momenta still add up exactly; only its weight
   is off). Returns [E, px, py, pz] for each in the rest frame, or null if M is too small. */
const PS3_TRIES = 3000, PS3 = { calls: 0, tries: 0, capped: 0, flat: 0 };
function phaseSpace3(M, ms) {
  const n = ms.length;
  if (!n) return [];
  if (n === 1) return [[M, 0, 0, 0]];
  let sum = 0; for (const m of ms) sum += m;
  const T = M - sum;
  if (!(T >= 0)) return null;
  PS3.calls++;
  let wmax = 1, emax = T + ms[0], emin = 0;
  for (let k = 1; k < n; k++) { emin += ms[k - 1]; emax += ms[k]; wmax *= breakupQ(emax, emin, ms[k]); }
  const Mk = new Array(n), r = new Array(Math.max(0, n - 2));
  for (let tries = 0; ; tries++) {
    for (let i = 0; i < n - 2; i++) r[i] = rnd();
    if (n > 3) r.sort((a, b) => a - b);
    let acc = 0;
    for (let k = 0; k < n; k++) { acc += ms[k]; Mk[k] = k === 0 ? ms[0] : k === n - 1 ? M : acc + T * r[k - 1]; }
    if (n === 2) break;
    let w = 1; for (let k = 1; k < n; k++) w *= breakupQ(Mk[k], Mk[k - 1], ms[k]);
    PS3.tries++;
    if (rnd() * wmax <= w) break;
    if (tries >= PS3_TRIES) { PS3.capped++; break; }
  }
  const v = [];
  for (let k = 1; k < n; k++) {
    const q = breakupQ(Mk[k], Mk[k - 1], ms[k]), u = rdir(), Es = Math.sqrt(Mk[k - 1] * Mk[k - 1] + q * q);
    if (k === 1) v.push([Es, q * u[0], q * u[1], q * u[2]]);
    else { const bx = q * u[0] / Es, by = q * u[1] / Es, bz = q * u[2] / Es; for (let i = 0; i < k; i++) v[i] = toLab(v[i], bx, by, bz); }
    v.push([Math.sqrt(ms[k] * ms[k] + q * q), -q * u[0], -q * u[1], -q * u[2]]);
  }
  return v;
}


/* ---- hypernuclei. A Λ (u d s) inside a nucleus is not kept out by the Pauli principle (no other particle there is
   one), so it sinks to the lowest orbit and is bound: a hypernucleus, written ᴬΛX (A counting the Λ). Bound by
   B_Λ: 0.13 MeV in the hypertriton ³ΛH, 11.7 MeV in ¹³ΛC, toward 30 MeV in heavy nuclei (measured values up to A = 16,
   then a fit, 30.5 − 120/A^⅔ MeV). It lives about as long as a free Λ (0.2–0.26 ns) and dies one of two ways: as a
   free Λ would, Λ → p π⁻ or n π⁰ (mesonic: blocked more and more in heavier nuclei, where the slots the nucleon would
   need are taken), or by meeting a nucleon, Λp → np or Λn → nn (non-mesonic, about two to one), 176 MeV going to the
   two nucleons, which usually break the nucleus. Made here when a Λ comes out of a nucleus too slowly to leave it
   (a quark pulled out by hand; a stopped K⁻ absorbed, K⁻p → Λπ⁰, K⁻n → Λπ⁻), or placed by hand. They are particles in
   flight (W.exo), bare nuclei with the Λ. */
const LAM_M = 1115.683, HYP_B = { 3: 0.13, 4: 2.3, 5: 3.12, 6: 4.2, 7: 5.6, 8: 6.8, 9: 6.71, 10: 9.1, 11: 10.2, 12: 11.37, 13: 11.69, 14: 12.2, 15: 12.6, 16: 12.9 };
const hypB = (A) => (HYP_B[A] !== undefined ? HYP_B[A] : Math.max(0, 30.5 - 120 / Math.pow(A, 2 / 3))); // A: the hypernucleus's, with the Λ
const hypDepth = (A) => 4 + 24 * (1 - 1 / Math.cbrt(Math.max(1, A - 1))); // the Λ's well (MeV): a slower Λ stays
function hypSpecies(Z, N) { // the core (Z, N) with a Λ: its XP entry, made when first needed
  if (Z < 1 || Z > Z_MAX || Z + N < 2) return null;
  const k = `hy${Z}_${N}`; if (XP[k]) return k;
  const A = Z + N + 1, B = hypB(A); if (!(B > 0)) return null;
  const ak = XP[`ahy${Z}_${N}`] ? `ahy${Z}_${N}` : `ahyg${Z}_${N}`; // (its antihypernucleus, 1.39.6 item 124: made by a K⁺ absorbed in antimatter; anti-⁴ΛH keeps its own entry, ahy1_2)
  XP[k] = { lab: sup(A) + 'Λ' + ELEMENTS[Z].sym, m: nucMeV(Z, N) + LAM_M - B, q: Z, B: A, tau: A === 3 ? 2.4e-10 : 2.3e-10, col: [200, 150, 255], cc: ak, hyp: true, Z, N, BL: B, dec: [[1, ['g']]] };
  if (!XP[ak]) XP[ak] = { lab: sup(A) + 'Λ̄' + barSym(ELEMENTS[Z].sym), m: XP[k].m, q: -Z, B: -A, tau: XP[k].tau, col: [255, 140, 220], cc: k, hyp: true, anti: true, Z, N, BL: B, dec: [[1, ['g']]] };
  return k;
}
/* (1.39, item 103a) Two found ones beyond hypSpecies's: ⁶ΛΛHe, two Λ on an α (KEK's Nagara event, 2001: B_ΛΛ =
   6.91 MeV; it decayed to ⁵ΛHe p π⁻; its mean life is not measured: two Λ, about half a ⁵ΛHe's), and antihyperhydrogen-4
   (STAR 2024: p̄ n̄ n̄ Λ̄, seen by its decay to anti-⁴He π⁺; mean life as ⁴ΛH's, 218 ps, STAR 2022, CPT). */
XP.LL6He = { hypN: { Z: 2, N: 2, nL: 2 }, lab: '⁶ΛΛHe', m: nucMeV(2, 2) + 2 * LAM_M - 6.91, q: 2, B: 6, tau: 1.4e-10, col: [210, 140, 255], cc: 'LL6He', BLL: 6.91, dec: [[0.6, ['hy2_2', 'p', 'pi-']], [0.4, ['hy2_2', 'n', 'pi0']]] };
hypSpecies(2, 2); // (1.39.6: after anti-⁴ΛH's entry below, so ⁴ΛH links to it)
XP.ahy1_2 = { hypN: { Z: 1, N: 2, nL: 1, anti: true }, lab: '⁴Λ̄H̄', m: nucMeV(1, 2) + LAM_M - hypB(4), q: -1, B: -4, tau: 2.18e-10, col: [255, 140, 220], cc: 'hy1_2', dec: [[0.5, ['abar', 'pi+']], [0.5, ['tbar', 'pbar', 'pi+']]] };
hypSpecies(1, 2); // (⁴ΛH, its antiparticle the entry above)
const hypMesonic = (A) => (A <= 4 ? 0.85 : A <= 12 ? 0.3 : A <= 40 ? 0.08 : 0.02); // (Pauli blocking of the nucleon from Λ → Nπ)
/* (1.25) The nearest atom within R of a stopped particle o that skip() does not rule out: in the plane, or in 3-D. */
function stopTarget(o, skip, R = 4) {
  let tg = null, bd = R * R;
  if (W.d3) { nearby(o.x, o.y, R, (p, dx, dy, r2) => { if (skip(p)) return; if (r2 < bd) { bd = r2; tg = p; } }, o.z); return tg; }
  nearby(o.x, o.y, R, (p) => { if (skip(p)) return; const d = (p.x - o.x) ** 2 + (p.y - o.y) ** 2; if (d < bd) { bd = d; tg = p; } });
  return tg;
}
/* (1.25) An unstable particle's velocity in units of c, [bx, by] or in 3-D [bx, by, bz]. */
function exoBeta(o) { const b = o.v / PHYS.C; return W.d3 ? [b * o.ux, b * o.uy, b * o.uz] : [b * o.ux, b * o.uy]; }
/* The residual nucleus of an event as items: a nucleon, a light nucleus broken up as it can, or a heavier one cooling. */
function residualInto(Z, N, Ms, P, anti, items, moms) {
  const A = Z + N; if (A < 1) return;
  if (A === 1) { items.push({ t: 'A', Z, N, anti }); moms.push(P); return; }
  if (Z === 0 || A <= 16) { if (!fermiInto(Z, N, Ms, P, anti, items, moms)) gammaOut(Z, N, Ms, P, anti, items, moms); }
  else compoundDecay(Z, N, Ms, P, anti, items, moms, 0);
}
function hypDecay(o) {
  const d = XP[o.sp], Z = d.Z, N = d.N, A = Z + N + 1, fm = hypMesonic(A), cc = (its) => (d.anti ? its.map(ccFull) : its); // (an antihypernucleus: every product its antiparticle, 1.39.6)
  const ch = [[fm * 0.64, Z + 1, N, ['pi-'], 'mesonic: Λ → p π⁻ inside'], [fm * 0.36, Z, N + 1, ['pi0'], 'mesonic: Λ → n π⁰ inside']];
  if (Z >= 1) ch.push([(1 - fm) * 2 / 3, Z - 1, N, ['p', 'n'], 'non-mesonic: Λp → np']);
  if (N >= 1) ch.push([(1 - fm) / 3, Z, N - 1, ['n', 'n'], 'non-mesonic: Λn → nn']);
  const [bx, by, bz] = exoBeta(o);
  for (let tries = 0; tries < 8; tries++) {
    const [, Zr, Nr, others, how] = pickBr(ch.map(c => [c[0], c])), Ar = Zr + Nr, oth = others.map(item);
    const Ex = Ar >= 2 ? 6 * rnd() : 0, mres = Ar ? nucMeV(Zr, Nr) + Ex : 0;
    const vs = phaseSpace(d.m, Ar ? [mres, ...oth.map(massOf)] : oth.map(massOf)); if (!vs) continue;
    const items = [], moms = []; let j = 0;
    if (Ar) residualInto(Zr, Nr, mres, toLab(vs[j++], bx, by, bz, o.gam), false, items, moms); // (o.gam: its γ itself, 1.26)
    for (const it of oth) { items.push(it); moms.push(toLab(vs[j++], bx, by, bz, o.gam)); }
    items.splice(0, items.length, ...cc(items));
    const S = nucBegin([]); o.dead = true;
    const made = spawnItems(items, moms, o.x, o.y, o.z);
    closeEvent(S, made, o.x, o.y, o.KE + o.m * MEV, o.m * MEV);
    const txt = `${d.lab} → ${summarize(items)}`; o.fate = `decayed: ${txt}`; W.count.decay++;
    nucEvent('pdecay', o.x, o.y, `${d.anti ? 'Antihypernucleus' : 'Hypernucleus'} decay: ${txt}`, [{ x: o.x, y: o.y, k: 'x', rd: 0.15, lbl: d.lab }], d.anti ? `${how} (each its antiparticle)` : how, undefined, o.z); // (at its depth in 3-D, as its flash: 1.26 sweep)
    log('nuc', `Hypernucleus decay: ${txt} (${how})`); flash(o.x, o.y, d.col, 3.5, 0.4, o.z); tally(items, [d.lab], txt);
    return;
  }
  exoLeaves(o);
}
/* A Λ (rest-frame 4-momentum PL) and the nucleus left (Zr, Nr, mass mres, 4-momentum Pr) in one event: if the Λ is
   too slow to leave (its kinetic energy against the nucleus under the well's depth), they are one hypernucleus,
   whatever energy is over leaving as a γ ray. Pushes the items (in the frame given, boosted by bx, by) and returns
   true; false if the Λ goes free. */
function hypCatch(Zr, Nr, mres, Pr, PL, bx, by, items, moms, bz = 0) { // (bz: 3-D, 1.25)
  const sp = hypSpecies(Zr, Nr); if (!sp) return false;
  const P = add4(Pr, PL), M = mass4(P), Krel = M - mres - LAM_M, A = Zr + Nr + 1;
  if (!(Krel < hypDepth(A)) || rnd() < 0.8) return false; // (most of those still slip out — made near the surface, or knocked on by another nucleon: per stopped K⁻ a few percent stay, as measured)
  const mh = XP[sp].m; if (!(M > mh)) return false;
  const u = rdir(), [vh, vg] = twoBody(M, mh, 0, ...u), cx = P[1] / P[0], cy = P[2] / P[0], cz = (P[3] || 0) / P[0];
  items.push({ t: 'x', sp }); moms.push(toLab(toLab(vh, cx, cy, cz), bx, by, bz));
  if (vg[0] > 1e-6) { items.push({ t: 'g' }); moms.push(toLab(toLab(vg, cx, cy, cz), bx, by, bz)); }
  return true;
}
/* A K⁻ slowed to a few keV: caught by an atom, it cascades down and is absorbed by the nucleus, K⁻p → Λπ⁰ or
   K⁻n → Λπ⁻ on one of its nucleons (the rest of the nucleus a spectator); the Λ, at about 30 MeV, may stay (hypCatch). */
function kStop(o, tgIn) { // (tgIn: as hStop, 1.27)
  const tg = tgIn || stopTarget(o, (p) => p.dead || p.k !== NUC || p.Z < 1 || p.anti || p.mu);
  if (!tg) return false;
  // the struck nucleon moves inside the nucleus (Fermi motion, up to about 250 MeV/c; none in a lone proton), and the rest
  // recoils against it: that is what leaves some Λ slow enough to stay. (Bug fix 15 after 1.25: with the kaon's own
  // momentum and the atom's motion, struckNucleon's spectator model in the atom's frame; the kaon was taken at rest and
  // the nucleus's motion left out, momentum kept only to 0.9 MeV/c. The same random draws, in the same order.)
  let { onP, Zr, Nr, mres, PN, Pres } = struckNucleon(tg);
  const Pe = add4(exoP4(o), PN), me = mass4(Pe), ex = Pe[1] / Pe[0], ey = Pe[2] / Pe[0], ez = (Pe[3] || 0) / Pe[0];
  let pi = onP ? 'pi0' : 'pi-', hy = 'Lam', hm = LAM_M;
  if (RP.exo && rnd() < KSIG.share) { const c = pickBr(KSIG[onP ? 'p' : 'n']); if (me > KSIG.m[c[0]] + XP[c[1]].m) { hy = c[0]; pi = c[1]; hm = KSIG.m[hy]; } } // (Exotic atoms on: Σπ twice as often as Λπ, 1.27 item 23)
  if (!(me > hm + XP[pi].m)) return false;
  const u = rdir(), [vL0, vp0] = twoBody(me, hm, XP[pi].m, ...u), vp = toLab(vp0, ex, ey, ez);
  let vL = toLab(vL0, ex, ey, ez), how = '';
  const items = [], moms = [], x = tg.x, y = tg.y, el = hitLabel(tg);
  items.push(item(pi)); moms.push(vp);
  if (hy !== 'Lam') { const k = kSigma(hy, vL, Zr, Nr, mres, Pres, items, moms); how = k.how; if (k.conv) ({ Zr, Nr, mres, Pres } = k); vL = k.vL; } // (the Σ turned into a Λ on a second nucleon, or leaving: vL null)
  let hyp = false;
  if (vL && Zr + Nr >= 2) hyp = hypCatch(Zr, Nr, mres, Pres, vL, 0, 0, items, moms); // (in antimatter's mirror an antihypernucleus, 1.39.6)
  if (!hyp) { if (vL) { items.push(item('Lam')); moms.push(vL); } if (Zr + Nr) residualInto(Zr, Nr, mres, Pres, false, items, moms); }
  const e0 = moms.length;
  for (let i = 0; i < tg.ne; i++) { items.push(item('e-')); moms.push(randDir4(PHYS.MEC2, 5 / MEV)); }
  if (tg.ne) { // (the freed electrons carry, between them, the momentum they had riding on the atom: the nucleus's share is in PN, Pres)
    const Pa = p4of(tg), Pb = p4of(tg, true), n = tg.ne, d = Pa.length;
    for (let c = 1; c < d; c++) { let k = 0; for (let i = e0; i < moms.length; i++) k += moms[i][c]; const sh = (Pa[c] - Pb[c] - k) / n; for (let i = e0; i < moms.length; i++) moms[i][c] += sh; }
    for (let i = e0; i < moms.length; i++) { let p2 = 0; for (let c = 1; c < d; c++) p2 += moms[i][c] * moms[i][c]; moms[i][0] = Math.sqrt(PHYS.MEC2 * PHYS.MEC2 + p2); }
  }
  const txt = `K⁻ + ${el} → ${summarize(items.filter(it => it.t !== 'e'))}`;
  const prim = `K⁻${onP ? 'p' : 'n'} → ${(hy === 'Lam' ? 'Λ' : KSIG.lab[hy]) + XP[pi].lab}`;
  exoEvent(o, [tg], items, moms, x, y, 'capture', txt, `kaon absorbed: ${prim}${how}${hyp ? '; the Λ stayed, a hypernucleus' : ''}`, tg.z);
  return true;
}
/* (1.27, item 23: Exotic atoms on) A K⁻ absorbed at rest on a nucleon makes Σπ about twice as often as Λπ on light nuclei
   (KSIG.share 2/3: K⁻ absorption in ⁴He and in emulsion's C, N, O nuclei, Katz et al. 1970, Vander Velde-Wilquet et
   al. 1977, values from memory). On a proton the Σ's charge as in kaonic hydrogen at rest (Σ⁺π⁻ : Σ⁰π⁰ : Σ⁻π⁺ =
   0.466 : 0.272 : 0.198, from R_c 0.664, R_n 0.189, γ 2.36, Tovee et al. 1971 / Nowak et al. 1978, from memory); on a
   neutron Σ⁰π⁻ and Σ⁻π⁰ alike (isospin 1 only). On its way out the Σ meets a second nucleon and turns into a Λ (ΣN →
   ΛN, 77 MeV freed) with the chance 1 − exp(−ρσL), ρ 0.16 fm⁻³, σ about 20 mb, L ¾ of the residual's radius 1.2·A^⅓
   fm: 0.35 in ⁴He's residual, 0.48 in carbon's (about the half measured in light emulsion nuclei, from memory); a
   Σ⁺ needs a neutron for it (Σ⁺n → Λp), a Σ⁻ a proton (Σ⁻p → Λn). The Σ⁰ (7×10⁻²⁰ s) leaves as Λγ. */
const KSIG = { share: 2 / 3, p: [[0.466, ['Sig+', 'pi-']], [0.272, ['Sig0', 'pi0']], [0.198, ['Sig-', 'pi+']]], n: [[0.5, ['Sig0', 'pi-']], [0.5, ['Sig-', 'pi0']]],
  m: { 'Sig+': 1189.37, Sig0: 1192.642, 'Sig-': 1197.449 }, lab: { 'Sig+': 'Σ⁺', Sig0: 'Σ⁰', 'Sig-': 'Σ⁻' }, conv: (A) => 1 - Math.exp(-0.29 * Math.cbrt(A)) };
const labOfP = (v, P, M) => toLab(v, P[1] / P[0], P[2] / P[0], (P[3] || 0) / P[0], P[0] / M); // (from the rest frame of four-momentum P, of mass M, to the lab)
function kSigma(hy, PS, Zr, Nr, mres, Pres, items, moms) {
  const Ar = Zr + Nr, onP = hy === 'Sig-' ? true : hy === 'Sig+' ? false : null;
  const can = Ar >= 1 && (onP === true ? Zr >= 1 : onP === false ? Nr >= 1 : true);
  if (can && rnd() < KSIG.conv(Ar)) { // ΣN → ΛN on a nucleon of the residual, at rest in its frame (the rest a spectator, on its mass shell)
    const p2 = onP === null ? rnd() < Zr / Ar : onP, Z2 = Zr - (p2 ? 1 : 0), N2 = Nr - (p2 ? 0 : 1), m2 = Z2 + N2 ? nucMeV(Z2, N2) : 0;
    const zero = (m) => (Pres.length > 3 ? [m, 0, 0, 0] : [m, 0, 0]), P2 = m2 ? labOfP(zero(m2), Pres, mres) : null, PN2 = m2 ? labOfP(zero(mres - m2), Pres, mres) : Pres;
    const out = hy === 'Sig+' ? 'p' : hy === 'Sig-' ? 'n' : p2 ? 'p' : 'n', mo = massOf(item(out)), Pc = add4(PS, PN2), Mc = mass4(Pc);
    if (Mc > LAM_M + mo) {
      const [a, c] = twoBody(Mc, LAM_M, mo, ...rdir());
      items.push(item(out)); moms.push(labOfP(c, Pc, Mc));
      return { conv: true, vL: labOfP(a, Pc, Mc), Zr: Z2, Nr: N2, mres: m2, Pres: P2 || zero(0), how: `, the ${KSIG.lab[hy]} turned into a Λ on a ${p2 ? 'proton' : 'neutron'} (${KSIG.lab[hy]}${p2 ? 'p' : 'n'} → Λ${out})` };
    }
  }
  if (hy === 'Sig0') { const [a, c] = twoBody(KSIG.m.Sig0, LAM_M, 0, ...rdir()); items.push(item('g')); moms.push(labOfP(c, PS, KSIG.m.Sig0)); return { conv: false, vL: labOfP(a, PS, KSIG.m.Sig0), how: ', Σ⁰ → Λγ' }; }
  items.push(item(hy)); moms.push(PS);
  return { conv: false, vL: null, how: '' };
}

/* ---- Unstable hadrons and nuclei (0.62). A hadron in flight that passes within a nucleus's reach (where the nucleus
   is drawn, as for nucleons) meets it: in the outer part of the reach it scatters elastically (diffraction, at the
   angle ħ/(pR)), nearer in it meets one nucleon (Fermi motion as in kStop; the rest a spectator, a little excited):
   a pion is absorbed on a nucleon pair below about 300 MeV half the time (π⁺ pn → pp …: the nucleus takes ~140 MeV
   and boils off nucleons), otherwise it and the nucleon hadronize (πN → πN, charge exchange included, and more
   pions with energy); K⁻ (and the K̄⁰ in a K⁰L) exchange strangeness (K̄N → Λπ); K⁺ and K⁰ scatter off it, swapping
   charge sometimes (K⁺n → K⁰p); a hyperon knocks the nucleon out (YN → YN; Σ N → Λ N a third of the time); an
   antibaryon annihilates with it into pions and the kaons its antistrange quarks need. A Λ left slow may stay
   (hypCatch). Hypernuclei only scatter. Energy, momentum, charge, baryon number and strangeness are kept. */
const HIT_INEL = 0.6; // (inelastic share of a hadron–nucleus cross-section, about 0.6 for pions and kaons alike)
function strongExo(sp) { const d = XP[sp]; return !!d && !d.res && !d.atom && !d.stuck && !d.heavy && ((d.hyp && !d.anti) || (typeof Q_CONTENT !== 'undefined' && !!Q_CONTENT[sp])); }
function exoP4(o) { const m = o.m, K = o.KE / MEV, p = Math.sqrt(Math.max(0, K * (K + 2 * m))); return W.d3 ? [m + K, p * o.ux, p * o.uy, p * o.uz] : [m + K, p * o.ux, p * o.uy]; } // (3-D: with its depth, 1.25)
/* One nucleon of tg struck, with its Fermi motion; onP forced or by chance. */
function struckNucleon(tg, onP) {
  const Z = tg.Z, N = tg.N; if (onP === undefined) onP = rnd() < Z / (Z + N);
  if (onP ? Z < 1 : N < 1) onP = !onP;
  const Zr = Z - (onP ? 1 : 0), Nr = N - (onP ? 0 : 1), mres = Zr + Nr ? nucMeV(Zr, Nr) : 0, mN = nucMeV(Z, N) - mres;
  const kF = Zr + Nr ? 250 * Math.sqrt(rnd()) : 0, f = rdir(), T = p4of(tg, true), bx = T[1] / T[0], by = T[2] / T[0], bz = (T[3] || 0) / T[0];
  // the spectator model: the rest of the nucleus is on its mass shell with −k, the struck nucleon takes what is left of
  // the nucleus's mass (bound, a little off shell), so the two add up to the nucleus exactly
  const Er = Math.sqrt(mres * mres + kF * kF), Pres = toLab([Er, ...f.map(c => -kF * c)], bx, by, bz), PN = toLab([mres + mN - Er, ...f.map(c => kF * c)], bx, by, bz);
  return { onP, Zr, Nr, mres, mN, PN, Pres };
}
/* (1.37.2, the owner: "can you make the b mesons able to hit multiple nucleons?") ν nucleons struck together, the rest
   of the nucleus a spectator on its mass shell (as struckNucleon, for a cluster): which ones by the protons' share,
   their Fermi momenta adding up (about 250 MeV/c × √ν). */
function struckCluster(tg, nu) {
  let Z = tg.Z, N = tg.N, Zc = 0;
  for (let i = 0; i < nu; i++) { if (rnd() < Z / (Z + N)) { Z--; Zc++; } else N--; }
  const Zr = Z, Nr = N, mres = Zr + Nr ? nucMeV(Zr, Nr) : 0, mC = nucMeV(tg.Z, tg.N) - mres;
  const kF = Zr + Nr ? 250 * Math.sqrt(nu * rnd()) : 0, f = rdir(), T = p4of(tg, true), bx = T[1] / T[0], by = T[2] / T[0], bz = (T[3] || 0) / T[0];
  const Er = Math.sqrt(mres * mres + kF * kF), Pres = toLab([Er, ...f.map(c => -kF * c)], bx, by, bz), PN = toLab([mres + mC - Er, ...f.map(c => kF * c)], bx, by, bz);
  return { onP: Zc > 0, Zr, Nr, mres, mN: mC, PN, Pres, q: Zc };
}
/* How many nucleons a charmed or bottom meson strikes on its way through (Glauber): its path through the nucleus at
   that impact parameter, L = 2R√(1 − (b/R)²) (R = 1.2 A^⅓ fm), times the nuclear density (0.16 fm⁻³) and its cross
   section on a nucleon (about 20 mb: its light quark does the hitting; a pion's is about 25), at least one, as it hit;
   at most 8. Centrally through promethium about 4, near the edge 1–2. */
function heavyHits(tg, u, sig = 2.0) { // (sig: the hadron's cross section on a nucleon, fm²; 1.38 item 102a: every hadron's, hadronSig)
  const A = tg.Z + tg.N; if (A < 2) return 1;
  const R = 1.2 * Math.cbrt(A), b = clamp(u / Math.sqrt(HIT_INEL), 0, 1), L = 2 * R * Math.sqrt(1 - b * b), m = Math.max(0.05, 0.16 * sig * L);
  let n = 0; for (let k = 0; k < 50 && n < 1; k++) { n = 0; let p = Math.exp(-m), c = p; const r = rnd(); while (r > c && n < 30) { n++; p *= m / n; c += p; } }
  return clamp(n, 1, Math.min(8, A));
}
/* (1.38, item 102a) A hadron's inelastic cross section on a nucleon at a few GeV and up (fm², 1 fm² = 10 mb; PDG):
   pions 2.5, kaons 1.8, nucleons and hyperons 3.3, antibaryons 4.5 (annihilation adds to it), charm and bottom 2.0. */
function hadronSig(sp, d, baryon, anti) { if (d.heavy) return 2.0; if (anti) return 4.5; if (baryon) return 3.3; return /^K/.test(sp) ? 1.8 : 2.5; }
/* The items of an encounter, spread over the invariant mass of what came in (Pin), and the residual nucleus (excited
   by Ex MeV) as its own items. Returns false if they don't fit. */
function exoOut(outs, Pin, sN, Ex, items, moms) {
  const Ar = sN.Zr + sN.Nr, M = mass4(Pin), ms = outs.map(massOf), Mres = Ar ? sN.mres + (Ar > 1 ? Ex : 0) : 0; // (a lone nucleon left over cannot be excited)
  if (Mres) ms.push(Mres);
  if (!(M > ms.reduce((t, m) => t + m, 0) + 0.01)) return false;
  const vs = phaseSpace(M, ms); if (!vs) return false;
  const bx = Pin[1] / Pin[0], by = Pin[2] / Pin[0], bz = (Pin[3] || 0) / Pin[0], g = Pin[0] / M; // (g: the frame's γ as E/M, so the products add up to Pin exactly: from 1 − β² a 100 TeV hadron's hit kept ~10⁻⁹ of its energy unsettled, 0.1–0.2 MeV, 1.26)
  outs.forEach((it, i) => { items.push(it); moms.push(toLab(vs[i], bx, by, bz, g)); });
  if (Mres) residualInto(sN.Zr, sN.Nr, Mres, toLab(vs[vs.length - 1], bx, by, bz, g), false, items, moms);
  return true;
}
/* What was hit, for captions: the nucleus, and the molecule it is in when it is in one (¹⁶O in H₂O). */
function hitLabel(tg) { const m = tg.bonds && tg.bonds.length ? speciesLabel(tg) : ''; const n = tg.ne ? nucSymA(tg.Z, tg.N, tg.anti) : speciesLabel(tg); return m && m !== n ? `${n} in ${m}` : n; }
/* The struck atom's electrons stay with what is left of it (the heaviest nucleus made), as in a real atom whose
   nucleus reacts, up to its new charge; any over go free. */
function keepElectrons(items, moms, ne) {
  let h = null; for (const it of items) if (it.t === 'A' && !it.anti && it.Z > 0 && (!h || it.Z + it.N > h.Z + h.N)) h = it;
  const keep = h ? Math.min(ne, h.Z) : 0; if (h) h.ne = keep; // (at most neutral: an extra electron would need an affinity the new element may lack)
  for (let i = keep; i < ne; i++) { items.push(item('e-')); moms.push(randDir4(PHYS.MEC2, 5 / MEV)); }
}
function hadronHit(o, tg, u) {
  const d = XP[o.sp];
  if (u > Math.sqrt(HIT_INEL) || d.hyp || tg.Z + tg.N < 1) return exoElastic(o, tg);
  const con = Q_CONTENT[o.sp], qs = [...con], nS = qs.filter(c => c === 's').length - qs.filter(c => c === 'S').length; // (s quarks less s̄ antiquarks: minus the strangeness)
  const baryon = qs.length === 3, anti = baryon && qs[0] === qs[0].toUpperCase(), Po = exoP4(o);
  const items = [], moms = [], x = tg.x, y = tg.y, el = hitLabel(tg), Tq = o.KE / MEV;
  let txt = '', sub = '', ok = false;
  for (let tries = 0; tries < 4 && !ok; tries++) {
    items.length = 0; moms.length = 0;
    const sN = struckNucleon(tg), Nq = sN.onP ? 1 : 0, Pin = add4(add4(Po, sN.PN), sN.Pres);
    const Ex = 5 + 25 * rnd(); // (the spectator nucleus: a hole and a little heat)
    // (1.38, item 102a; the owner: "add everything that can realistically be more realistic") Above 1 GeV a hadron
    // crossing a nucleus strikes several nucleons on its way (Glauber: its path × the density × its cross section, as B
    // and D mesons have since 1.37.2), struck together as a cluster with the rest of the nucleus a spectator. A meson or
    // baryon goes on as the leading particle (its flavour kept) and what it gives the cluster makes nucleons and pions;
    // a pion or η is absorbed into what it makes; an antibaryon annihilates on one of the cluster's nucleons, the rest
    // coming out with the mesons. One nucleon struck: the channels below, as before.
    const nuH = !d.heavy && Tq > 1000 && tg.Z + tg.N >= 2 ? heavyHits(tg, u, hadronSig(o.sp, d, baryon, anti)) : 1;
    if (nuH > 1) {
      const sC = struckCluster(tg, nuH), PinC = add4(add4(Po, sC.PN), sC.Pres), M = mass4(add4(Po, sC.PN));
      const pion = /^(pi[+-0]|eta)/.test(o.sp), lead = !pion && !anti;
      let h;
      if (anti) { const nK = Math.max(0, -nS), ks = []; let mk = 0, qk = 0; for (let i = 0; i < nK; i++) { const pk = rnd() < 0.5; ks.push(item(pk ? 'K+' : rnd() < 0.5 ? 'K0S' : 'K0L')); mk += 495; qk += pk ? 1 : 0; } const r = hadronize(M - mk - 30, nuH - 1, o.q + sC.q - qk, { minMeson: true }); h = r && ks.concat(r); }
      else if (lead) h = hadronize(M - o.m - 5, nuH, sC.q, {});
      else h = hadronize(M - 5, nuH, o.q + sC.q, {});
      if (!h) continue;
      const oc = lead ? [item(o.sp)].concat(h) : h;
      txt = `${o.lab} + ${el}`; sub = `struck ${nuH} nucleons on its way through → ${summarize(oc)}`;
      if (!exoOut(oc, PinC, sC, Ex * nuH, items, moms)) continue;
      ok = true; break;
    }
    if (!baryon && (o.sp === 'pi+' || o.sp === 'pi-' || o.sp === 'pi0') && Tq < 300 && rnd() < 0.5 && tg.Z + tg.N >= 2) { // absorption on a pair
      const s2 = struckNucleon({ Z: sN.Zr, N: sN.Nr, x: tg.x, y: tg.y, vx: tg.vx, vy: tg.vy, vz: tg.vz, k: NUC, m: tg.m, ne: 0, rad: tg.rad, KE: tg.KE, sp: tg.sp, ux: tg.ux, uy: tg.uy, uz: tg.uz }); // (vz, uz: 3-D, 1.25)
      const q = o.q + Nq + (s2.onP ? 1 : 0); if (q < 0 || q > 2) continue;
      const outs = q === 2 ? ['p', 'p'] : q === 1 ? ['p', 'n'] : ['n', 'n'];
      if (!exoOut(outs.map(item), Pin, s2, Ex + 10, items, moms)) continue;
      txt = `${o.lab} absorbed by ${el}`; sub = `on a nucleon pair → ${outs.join('')}: the pion's mass heats the nucleus`; ok = true; break;
    }
    let outs;
    if (anti) { // annihilation: mesons, with a kaon for each antistrange quark
      const nK = -nS, ks = []; let mk = 0, qk = 0;
      for (let i = 0; i < nK; i++) { const pk = rnd() < 0.5; ks.push(item(pk ? 'K+' : rnd() < 0.5 ? 'K0S' : 'K0L')); mk += 495; qk += pk ? 1 : 0; }
      const M = mass4(add4(Po, sN.PN)), hq = RP.res ? hfDraw(M, M - mk - 30, 0) : null, ew = ewDraw(M, M - mk - 30, 0, 'pbar', Po), rest = hadronize(M - mk - 30 - ewM(ew), 0, o.q + Nq - qk - ewQ(ew), { minMeson: true, hq }); // (1.27: hfDraw; ewDraw, W and Z above 82 GeV)
      if (!rest) continue; outs = ks.concat(rest, ew ? [ew] : []);
      txt = `${o.lab} + ${el}: annihilation`; sub = `on a ${sN.onP ? 'proton' : 'neutron'} → ${summarize(outs)}`;
    } else if (baryon) { // hyperon: knocks the nucleon out, or converts (Σ N → Λ N)
      let y1 = o.sp, n1 = sN.onP ? 'p' : 'n';
      if ((o.sp === 'Sig-' || o.sp === 'Sig+') && rnd() < 1 / 3) { const q = o.q + Nq; if (q === 0 || q === 1) { y1 = 'Lam'; n1 = q === 1 ? 'p' : 'n'; } }
      outs = [item(y1), item(n1)];
      txt = `${o.lab} + ${el}`; sub = y1 === o.sp ? `knocks out a ${sN.onP ? 'proton' : 'neutron'}` : `Σ N → Λ N: the Σ turns into a Λ`;
    } else if (nS > 0 || (o.sp === 'K0L' && rnd() < 0.5)) { // K̄ (an s quark): strangeness exchange, K̄N → Λπ (K⁰L is half K̄⁰)
      const q = (o.sp === 'K-' ? -1 : 0) + Nq; if (q < -1 || q > 1) continue;
      outs = [item('Lam'), item(q === 1 ? 'pi+' : q === -1 ? 'pi-' : 'pi0')];
      txt = `${o.lab} + ${el}`; sub = 'strangeness exchange: K̄N → Λπ';
    } else if (nS < 0 || o.sp === 'K0L' || o.sp === 'K0S') { // K (an s̄ antiquark): scatters off the nucleon, charge exchange possible
      const q = o.q + Nq, swap = rnd() < 0.3 && (q === 1);
      const kOut = swap ? (o.q ? (rnd() < 0.5 ? 'K0S' : 'K0L') : 'K+') : o.sp, nOut = swap ? (o.q ? 'p' : 'n') : (sN.onP ? 'p' : 'n');
      outs = [item(kOut), item(nOut)];
      txt = `${o.lab} + ${el}`; sub = swap ? 'charge exchange' : `knocks out a ${sN.onP ? 'proton' : 'neutron'}`;
    } else if (d.heavy) { // (1.37.2) a charmed or bottom meson: its heavy quark goes on in it (the leading particle) and what it gives the nucleons it strikes on its way through (heavyHits: one to several) makes nucleons and pions; before, beams of them met a nucleus only by its charge, so B mesons never collided with one
      const nu = heavyHits(tg, u), sC = nu > 1 ? struckCluster(tg, nu) : sN, PinC = nu > 1 ? add4(add4(Po, sC.PN), sC.Pres) : Pin;
      const M = mass4(add4(Po, sC.PN)), h = hadronize(M - o.m - 5, nu, nu > 1 ? sC.q : Nq, {}); if (!h) continue;
      outs = [item(o.sp)].concat(h); txt = `${o.lab} + ${el}`; sub = `struck ${nu > 1 ? nu + ' nucleons' : 'a ' + (sN.onP ? 'proton' : 'neutron')} → ${o.lab} + ${summarize(h)}`;
      if (!exoOut(outs, PinC, sC, Ex * nu, items, moms)) continue;
      ok = true; break;
    } else { // pions, η: hadronize with the nucleon
      const M = mass4(add4(Po, sN.PN)), hq = RP.res ? hfDraw(M, M - 5, 1) : null, ew = ewDraw(M, M - 5, 1, 'pbar', Po), h = hadronize(M - 5 - ewM(ew), 1, o.q + Nq - ewQ(ew), { hq }); if (!h) continue; // (1.27: hfDraw; ewDraw: a meson's antiquark, as an antiproton's)
      if (ew) h.push(ew);
      outs = h; txt = `${o.lab} + ${el}`; sub = `${o.lab}${sN.onP ? 'p' : 'n'} → ${summarize(h)}`;
    }
    if (!exoOut(outs, Pin, sN, Ex, items, moms)) continue;
    // a Λ slow in the nucleus may stay
    const iL = items.findIndex(it => it.t === 'x' && it.sp === 'Lam');
    if (iL >= 0 && sN.Zr + sN.Nr >= 2) {
      const ri = items.findIndex((it, k) => k > iL && it.t === 'A' && it.Z === sN.Zr && it.N === sN.Nr);
      if (ri >= 0) { const its = [], ms = []; if (hypCatch(sN.Zr, sN.Nr, massOf(items[ri]), moms[ri], moms[iL], 0, 0, its, ms)) { items.splice(ri, 1); moms.splice(ri, 1); items.splice(iL, 1, ...its); moms.splice(iL, 1, ...ms); sub += '; the Λ stayed: a hypernucleus'; } }
    }
    ok = true;
  }
  if (!ok) return exoElastic(o, tg);
  keepElectrons(items, moms, tg.ne);
  exoEvent(o, [tg], items, moms, x, y, 'reaction', txt, sub, tg.z);
  W.count.nreact = (W.count.nreact || 0) + 1;
  return true;
}
/* Diffraction off the nucleus as a whole: the hadron turns by about ħ/(pR); the nucleus takes the momentum, and the
   energy it gets (keV at most) comes out of the hadron's, exactly. */
function exoElastic(o, tg) {
  const K = o.KE / MEV, p = Math.sqrt(Math.max(0, K * (K + 2 * o.m))); if (!(p > 0)) return false;
  const R = 1.2 * Math.cbrt(Math.max(1, tg.Z + tg.N)) + 1.2, th = gauss() * 197.327 / (p * R);
  if (W.d3) return exoElastic3(o, tg, p, th);
  const [nx, ny] = turn2(o.ux, o.uy, th), qx = p * (o.ux - nx), qy = p * (o.uy - ny); // (MeV/c given to the nucleus)
  const T = new Set(molecule(tg)), Ebefore = regionE(T); // (the books: whatever the kick does to the nucleus and its surroundings is paid by the hadron; measured over its molecule and what it touches, not the whole box: bug fix 12 after 1.25)
  const K0 = keOf(tg), Pt = p4of(tg), mt = restE(tg) / MEV, px = Pt[1] + qx, py = Pt[2] + qy, pm = Math.hypot(px, py); // (relativistic: the nucleus may itself be fast)
  if ((Math.sqrt(mt * mt + pm * pm) - mt) * MEV - K0 >= o.KE - 1) { exoElasticCM(o, tg, th, T, Ebefore); return false; } // (the hadron can't pay that recoil: a nucleus flying into it. Its energy was floored at 1 eV and the rest made from nothing, +47 MeV for a 4 MeV π⁻ meeting a 650 MeV proton; in their own frame instead, exactly, 1.26)
  setMotion(tg, (Math.sqrt(mt * mt + pm * pm) - mt) * MEV, pm > 0 ? px / pm : 1, pm > 0 ? py / pm : 0);
  const dK = keOf(tg) - K0;
  if (dK > 20 && tg.bonds.length) for (const bd of tg.bonds.slice()) removeBond(bd);
  if (dK > 10) tg.nucProd = true; // (sent flying by a nuclear event: slow motion for nuclear events, when off, does not follow it)
  o.ux = nx; o.uy = ny;
  const paid = regionE(T) - Ebefore; // (the nucleus's recoil, bonds it broke, forces it now flies too fast to feel)
  o.KE = Math.max(1, o.KE - paid); exoSpeed(o);
  o.hitId = tg.id;
  return false;
}
/* (3-D, 1.25) The same with the depth: the hadron turned by th about an axis across its path at a random azimuth. */
function exoElastic3(o, tg, p, th) {
  const n = turn3(o.ux, o.uy, o.uz, Math.abs(th)), nx = n[0], ny = n[1], nz = n[2], qx = p * (o.ux - nx), qy = p * (o.uy - ny), qz = p * (o.uz - nz);
  const K0 = keOf(tg), Pt = p4of(tg), mt = restE(tg) / MEV, px = Pt[1] + qx, py = Pt[2] + qy, pz = Pt[3] + qz, pm = Math.sqrt(px * px + py * py + pz * pz), K1 = (Math.sqrt(mt * mt + pm * pm) - mt) * MEV;
  if (K1 - K0 >= o.KE - 1) { exoElasticCM(o, tg, th); return false; } // (the hadron can't pay that recoil (a nucleus flying into it): its energy was floored at 1 eV and the rest made from nothing, +31–55 MeV a hit in a 1 TeV α's cascade; in their own frame instead, exactly, 1.26)
  // (the books, without measuring the whole box's energy (tens of ms at a thousand atoms): the nucleus is given exactly K1;
  // its bonds stay, to stretch or break in the steps that follow, unless it goes into flight, where switchMode breaks them
  // and pays for them from its motion; the hadron pays K1 − K0)
  setMotion(tg, K1, pm > 0 ? px / pm : 1, pm > 0 ? py / pm : 0, 0, 0, pm > 0 ? pz / pm : 0);
  if (K1 - K0 > 10) tg.nucProd = true;
  o.ux = nx; o.uy = ny; o.uz = nz;
  o.KE = Math.max(1, o.KE - (K1 - K0)); exoSpeed(o);
  o.hitId = tg.id;
  return false;
}
/* (1.26) The elastic turn in the pair's own frame, exactly (energy and momentum): for a hadron too slow to pay the lab
   recipe's recoil, i.e. a nucleus in flight running into it. The hadron's momentum there is turned by th (flat: in the
   plane; 3-D: about an axis across it at a random azimuth); both boosted back. Flat: the nucleus's surroundings (T, its
   energy Ebefore) measured as exoElastic does, any change of potential energy (bonds, flight) paid by the hadron. */
function exoElasticCM(o, tg, th, T, Ebefore) {
  const Po = exoP4(o), Pt = p4of(tg), P = add4(Po, Pt), M = mass4(P), b = vel4(P), A = toRest(Po, ...b), pc = pmag(A), mt = restE(tg) / MEV;
  const u0 = A.length > 3 ? [A[1] / pc, A[2] / pc, A[3] / pc] : [A[1] / pc, A[2] / pc], u = turnU(u0, th);
  const Ao = toLab([A[0], ...u.map(c => pc * c)], ...b), At = toLab([M - A[0], ...u.map(c => -pc * c)], ...b), na = pmag(Ao) || 1, nt = pmag(At) || 1;
  setMotion(tg, Math.max(0, At[0] - mt) * MEV, At[1] / nt, At[2] / nt, 0, 0, At.length > 3 ? At[3] / nt : 0);
  if (keOf(tg) > 10 + Pt[0] * MEV - mt * MEV) tg.nucProd = true;
  o.ux = Ao[1] / na; o.uy = Ao[2] / na; if (Ao.length > 3) o.uz = Ao[3] / na;
  const K0 = o.KE;
  o.KE = Math.max(0, Ao[0] - o.m) * MEV;
  if (T) { if (tg.bonds.length && tg.rad) for (const bd of tg.bonds.slice()) removeBond(bd); o.KE = Math.max(1, K0 - (regionE(T) - Ebefore)); } // (flat: what the nucleus and its surroundings gained, potential energy included, from the hadron)
  exoSpeed(o);
  o.hitId = tg.id;
}
/* A γ ray above about 8 MeV absorbed by a nucleus as a whole (the giant dipole resonance: the protons swing against the
   neutrons), which then boils off a neutron (or two, or a proton) as any hot nucleus does. Cross-section a Lorentzian
   at E₀ = 31.2 A^-1/3 + 20.6 A^-1/6 MeV, 5 MeV wide, holding the classical dipole sum 60 NZ/A mb·MeV. Its electrons
   stay with what is left of it (keepElectrons). */
function gdrSigma(Z, N, E) { // mb, E in MeV
  const A = Z + N; if (A < 2) return 0;
  const E0 = 31.2 * Math.pow(A, -1 / 3) + 20.6 * Math.pow(A, -1 / 6), G = 5, s0 = 60 * Z * N / A * 2 / (Math.PI * G);
  const r = (E * E - E0 * E0) / (E * G); return s0 / (1 + r * r);
}
function photoNuclear(p, E, ux, uy, uz = 0) { // (uz: 3-D, 1.25)
  if (p.dead || p.k !== NUC || p.anti || p.mu || W.parts.length > MAX_PARTS - 50) return false;
  const Eg = E / MEV, P = add4(p4of(p, true), W.d3 ? [Eg, Eg * ux, Eg * uy, Eg * uz] : [Eg, Eg * ux, Eg * uy]), Ms = mass4(P), items = [], moms = [];
  compoundDecay(p.Z, p.N, Ms, P, false, items, moms, 0);
  if (!items.some(it => it.t === 'A' && it.Z + it.N === 1)) return false; // (below its threshold: no nucleon free)
  const x = p.x, y = p.y, z = p.z, el = hitLabel(p), gh = [ghostOf(p)];
  keepElectrons(items, moms, p.ne);
  const S = nucBegin([p]); kill(p);
  const made = spawnItems(items, moms, x, y, z);
  closeEvent(S, made, x, y, E, 0);
  const txt = `Photonuclear: γ (${fmtE(E)}) + ${el} → ${summarize(items.filter(it => it.t !== 'e'))}`;
  W.count.nreact = (W.count.nreact || 0) + 1;
  nucEvent('reaction', x, y, txt, gh, 'giant dipole resonance: the γ shakes protons against neutrons; the hot nucleus boils off a nucleon', undefined, z);
  log('nuc', txt);
  return true;
}
/* A stopped negative hadron, caught by an atom like a muon and absorbed by its nucleus: a π⁻ on a nucleon pair (on
   hydrogen π⁻p → π⁰n or γn, the Panofsky ratio 1.5; on a deuteron π⁻d → nn); Σ⁻p → Λn, Ξ⁻p → ΛΛ, Ω⁻p → Ξ⁰Λ, the Λ
   perhaps staying (hypCatch). Returns true if it was caught. */
function hStop(o, tgIn) { // (tgIn: the atom whose orbit it fell through, the realistic-particle switch, 1.27)
  const tg = tgIn || stopTarget(o, (p) => p.dead || p.k !== NUC || p.Z < 1 || p.anti || p.muB || p.mu);
  if (!tg) return false;
  const el = hitLabel(tg), x = tg.x, y = tg.y, items = [], moms = [], Po = exoP4(o);
  let txt = '', sub = '';
  for (let tries = 0; tries < 4 && !txt; tries++) {
    items.length = 0; moms.length = 0;
    if (o.sp === 'pi-') {
      if (tg.Z === 1 && tg.N === 0) { const g = rnd() < 0.4; const sN = { Zr: 0, Nr: 0 }; if (!exoOut([item('n'), item(g ? 'g' : 'pi0')], add4(Po, p4of(tg, true)), sN, 0, items, moms)) continue; sub = g ? 'π⁻p → nγ' : 'π⁻p → π⁰n (charge exchange)'; }
      else if (tg.Z === 1 && tg.N === 1) { if (!exoOut([item('n'), item('n')], add4(Po, p4of(tg, true)), { Zr: 0, Nr: 0 }, 0, items, moms)) continue; sub = 'π⁻d → nn'; }
      else {
        const s1 = struckNucleon(tg, true), s2 = struckNucleon({ Z: s1.Zr, N: s1.Nr, k: NUC, vx: tg.vx, vy: tg.vy, vz: tg.vz, rad: tg.rad, KE: tg.KE, ux: tg.ux, uy: tg.uy, uz: tg.uz, ne: 0, m: tg.m }), q = 1 + (s2.onP ? 1 : 0) - 1;
        const outs = q === 1 ? ['p', 'n'] : ['n', 'n'];
        if (!exoOut(outs.map(item), add4(Po, p4of(tg, true)), s2, 15 + 25 * rnd(), items, moms)) continue;
        sub = `absorbed on a nucleon pair → ${outs.join('')}: 140 MeV breaks the nucleus up`;
      }
    } else {
      const sN = struckNucleon(tg, true), Pin = add4(add4(Po, sN.PN), sN.Pres);
      const outs = o.sp === 'Sig-' ? ['Lam', 'n'] : o.sp === 'Xi-' ? ['Lam', 'Lam'] : ['Xi0', 'Lam'];
      if (!exoOut(outs.map(item), Pin, sN, 2 + 8 * rnd(), items, moms)) continue;
      sub = `${o.lab}p → ${summarize(outs.map(item))}`;
      const iL = items.findIndex(it => it.t === 'x' && it.sp === 'Lam'), ri = items.findIndex(it => it.t === 'A' && it.Z === sN.Zr && it.N === sN.Nr && sN.Zr + sN.Nr >= 2);
      if (iL >= 0 && ri >= 0) { const its = [], ms = []; if (hypCatch(sN.Zr, sN.Nr, massOf(items[ri]), moms[ri], moms[iL], 0, 0, its, ms)) { items.splice(ri, 1); moms.splice(ri, 1); items.splice(iL, 1, ...its); moms.splice(iL, 1, ...ms); sub += ': the Λ stayed, a hypernucleus'; } }
    }
    txt = `${o.lab} caught by ${el}`;
  }
  if (!txt) return false;
  keepElectrons(items, moms, tg.ne);
  exoEvent(o, [tg], items, moms, x, y, 'capture', txt, sub, tg.z);
  return true;
}
const H_STOP = new Set(['pi-', 'Sig-', 'Xi-', 'Omg-']);
/* A μ⁺ slowed to a few keV picks up an electron from an atom it passes about 60% of the time, as in gases and insulators
   (not in a metal, whose free electrons screen it): muonium, a hydrogen atom with a muon for its proton, 13.5 eV bound
   (the binding leaves as light). The atom is left an ion. Tried once per muon. Returns true if it formed. */
function muoniumForm(o) {
  const tg = stopTarget(o, (p) => p.dead || p.k !== NUC || p.Z < 1 || p.anti || p.ne < 1 || p.isMetal);
  if (!tg) return false;
  o.muTried = true;
  if (rnd() > 0.6) return false;
  const ie = ionizationCost(tg), give = ie + 0.05;
  if (!(o.KE > give + 1)) return false;
  o.KE -= give; exoSpeed(o);
  const el = speciesLabel(tg), e = ejectElectron(tg, 0.05);
  if (!e) { o.KE += give; exoSpeed(o); return false; }
  muClear(o); // (bug fix 13 after 1.25: where the muonium atom will be, clear of the atoms: put where the muon stopped, beside the atom it robbed, its potential energy there (tens of eV) was more than the event could pay)
  const Pt = add4(exoP4(o), p4of(e)), M = mass4(Pt), vs = phaseSpace(M, [XP.Mu.m, 0]);
  if (!vs) return false;
  const bx = Pt[1] / Pt[0], by = Pt[2] / Pt[0], bz = (Pt[3] || 0) / Pt[0];
  const made = exoEvent(o, [e], [item('Mu'), item('g')], vs.map(v => toLab(v, bx, by, bz)), o.x, o.y, 'capture', `Muonium: μ⁺ took an electron from ${el}`, 'μ⁺e⁻, a hydrogen atom 1/9 the mass, 13.5 eV bound', o.z);
  if (o.spin && made.ps[0]) made.ps[0].spin = o.spin.slice(); // (the muon keeps its spin, 1.27)
  return true;
}

/* (1.39.6, item 123; the owner, a picture of an electron sitting beside a μ⁺: "electrons … don't attract") A μ⁺ in
   flight is an unstable particle flying straight: nothing pulls on it, nor it on anything. Slowed below MU_STORE (after
   its chance to take an electron from an atom it passes, muoniumForm), it becomes a bare μ⁺ among the atoms (the store's
   muon, p.mu, as a muonium atom that lost its electron: muonium as hydrogen, Realistic particles), so Coulomb's law acts
   between it and every charge, in the books as any pair's, an electron falls in to make muonium, it bonds and reacts
   as muonium does, and its muon decays on the nuclear clock (muoniumTick). Moved first to a clear spot (muClear); the
   event closes as any (exoEvent, no caption): the potential energy where it lands, if it is less, goes to it or to a
   photon. Its spin (μSR) goes with it. */
const MU_STORE = 100; // (eV)
function muToStore(o) {
  if (!RP.mu || o.dead || o.xb || o.sp !== 'mu+' || !(o.KE < MU_STORE) || W.parts.length >= MAX_PARTS) return false;
  if (RP.exo && W.parts.some(p => !p.dead && p.anti && p.k === NUC && p.Z >= 1)) return false; // (with antimatter about: left flying for an antiatom to catch, item 124; to 1.40.0 only within 4 Å of one, so one that wandered further, or met an antiatom already full of μ⁺, became one of the atoms and was never caught: 1.40.1, its pull now felt in flight)
  muClear(o);
  // (the books, measured: what the event's own closing does not see, the bare μ⁺'s potential energy with the charges
  // around it, is paid from its motion, or, if that cannot pay it, the change is undone and it flies on as it was)
  const books = () => totalEnergy().total - W.ledger.nuc + W.ledger.bath, L0 = Object.assign({}, W.ledger), nR = W.rays.length, nF = W.flights.length, b0 = books();
  const made = exoEvent(o, [], [{ t: 'x', sp: 'Mu', ne: 0, m: MU_M }], [exoP4(o)], o.x, o.y, null, '', '', o.z || 0);
  const p = made.ps[0];
  if (!p) { o.dead = false; o.fate = undefined; Object.assign(W.ledger, L0); W.rays.length = nR; W.flights.length = nF; return false; }
  const leak = books() - b0, K = keOf(p);
  if (Math.abs(leak) > 1e-9) {
    if (!(K - leak >= 0)) { kill(p); o.dead = false; o.fate = undefined; Object.assign(W.ledger, L0); W.rays.length = nR; W.flights.length = nF; return false; }
    const v = Math.hypot(p.vx, p.vy, W.d3 ? p.vz : 0), [ux, uy, uz] = v > 0 ? [p.vx / v, p.vy / v, W.d3 ? p.vz / v : 0] : [o.ux, o.uy, o.uz || 0];
    setMotion(p, K - leak, ux, uy, 0, 0, uz);
  }
  if (o.spin) p.spin = o.spin.slice();
  o.fate = 'slowed among the atoms: a bare μ⁺';
  if (_xqU !== null) _xqU = xqEnergy(); // (its pull's change is in the books measured above, 1.40.1)
  return true;
}
/* The nearest spot to the muon at which a hydrogen-sized atom sits clear of every atom (85% of their contact distance,
   as separate() keeps fragments): the muon (an exo, with no potential energy in the books) is moved there before the
   muonium atom is made in its place. */
function muClear(o) {
  const rH = 0.6, need = (p) => (p.k !== NUC ? 0 : p.ne > 0 ? 0.85 * (rH + 0.5 * p.ljR) : 0.6);
  const ok = (x, y, z) => { let fine = true; nearby(x, y, 4, (p, dx, dy, r2) => { if (p.dead || p.k !== NUC || p.Z === 0) return; const n = need(p); if (r2 < n * n) { fine = false; return false; } }, z); return fine; };
  const z0 = o.z || 0;
  if (ok(o.x, o.y, z0)) return;
  const hw = W.box.w / 2 - 0.5, hh = W.box.h / 2 - 0.5, hd = W.d3 ? W.box.d / 2 - 0.5 : 0;
  for (let k = 1; k < 1500; k++) {
    const r = 0.1 * Math.cbrt(k) * (W.d3 ? 3 : 2), th = k * 2.39996, c = W.d3 ? 1 - 2 * ((k * 0.618034) % 1) : 0, sn = Math.sqrt(1 - c * c);
    const x = o.x + r * sn * Math.cos(th), y = o.y + r * sn * Math.sin(th), z = z0 + r * c;
    if (Math.abs(x) > hw || Math.abs(y) > hh || (W.d3 && Math.abs(z) > hd)) continue;
    if (ok(x, y, z)) { o.x = x; o.y = y; if (W.d3) o.z = z; return; }
  }
}
/* Muonium as an atom (1.12). Muonium is a hydrogen atom whose nucleus is a μ⁺: Bohr's radius and 13.5 eV binding, as H
   (the reduced mass differs by 0.4%), but 0.1134 u, a ninth of H's mass. It was an exo flying on a straight line, so it
   passed through atoms; now it is an H atom in MD with p.mu set: its mass is the muon's (refresh), it is named Mu, and it
   collides, bonds and reacts by the ordinary chemistry (Mu + Cl₂ → MuCl + Cl), lighter and so faster at a given
   temperature. Its nuclear side is the muon's: no fusion, strong interactions or muon capture on it (guards on p.mu).
   The muon decays (2.197 µs, on the nuclear clock): muoniumTick. */
function addMuonium(x, y, KE, ux, uy, ne = 1, z = 0, uz = 0) { // (z, uz: 3-D, 1.25)
  const p = addNuc(1, 0, ne, x, y, 0, 0, false, z); p.mu = true; refresh(p);
  setMotion(p, KE, ux, uy, 0, 0, uz);
  (W.muAtoms || (W.muAtoms = [])).push(p);
  if (RP.mu) { muSpinInit(p, KE >= 1 ? [ux, uy, uz] : null); p.eSpin = rnd() < 0.5 ? 1 : -1; } // (its muon's spin and its electron's, along the field or against it, 1.27)
  return p;
}
/* The muon of a muonium atom (or of μ⁺ bare, or bonded in MuCl …) decays: μ⁺ → e⁺ νₑ ν̄μ; the electrons it held go
   free, a molecule it was in is left a radical. The books close as for any nuclear event: what the products and the
   changed molecule do not carry, the neutrinos take. */
function muoniumTick(dt) {
  const clock = W.decayOn ? dt * PHYS.TU_S * W.warp : 0, L = W.muAtoms;
  for (let i = L.length - 1; i >= 0; i--) {
    const p = L[i];
    if (!p || p.dead || !p.mu) { L.splice(i, 1); continue; }
    if (p.spin && RP.mu) muSpinTurn(p, clock); // (μSR: its muon's spin precesses, 1.27)
    if (!(clock > 0) || rnd() >= 1 - Math.exp(-clock / XP['mu+'].tau)) continue;
    L.splice(i, 1);
    const x = p.x, y = p.y, z = p.z, lbl = speciesLabel(p), ne = p.ne, [vx, vy] = velOf(p), partners = p.bonds.map(bd => other(bd, p));
    const S = nucBegin([p]), gh = [ghostOf(p)];
    kill(p); relink(partners.filter(q => !q.dead));
    const items = ['e+', 'nu', 'numub'].map(item), bx = vx / PHYS.C, by = vy / PHYS.C, bz = W.d3 ? p.vz / PHYS.C : 0; // (bz: 3-D, 1.25)
    const vs = p.spin && RP.mu ? muSpinDecay(p.spin) : phaseSpace(MU_M, items.map(massOf)), moms = vs.map(v => toLab(v, bx, by, bz)); // (μSR: the positron along the muon's spin, the Michel spectrum, 1.27)
    for (let k = 0; k < ne; k++) { items.push(item('e-')); moms.push(randDir4(PHYS.MEC2, (1 + rnd()) / MEV)); }
    const made = spawnItems(items, moms, x, y, z);
    closeEvent(S, made, x, y, 0, 0);
    W.count.decay++;
    const txt = `μ⁺ → ${summarize(items.slice(0, 3))}${ne ? ', its electron set free' : ''}`;
    nucEvent('decay', x, y, `${lbl}: ${txt}`, gh, '2.2 µs mean life', undefined, W.d3 ? z : 0); // (3-D: at its own depth, 1.27 bug 16)
    log('nuc', `Decay: the muon in ${lbl} → e⁺ + νₑ + ν̄μ${ne ? '; its electron goes free' : ''}`);
    tally(items, [lbl], `Decay: ${lbl} → ${summarize(items)}`);
  }
}

/* ---- resonances in hadronization. Most hadrons out of a string or a cooling plasma are born as short-lived
   resonances (ρ, ω, φ, K*, Δ) that decay at once into the pions, kaons and nucleons seen. resonate() takes the list
   hadronize or the plasma made and joins some of its members into the resonance they would have come from — a π⁺
   and a π⁻ into a ρ⁰, three pions into an ω, a K and a π into a K*, K⁺K⁻ into a φ, a nucleon and a π into a Δ —
   each with a mass drawn from its Breit–Wigner shape (truncated: above what it decays to, below m + 3Γ). The
   charges stay, the count of each kind stays on average, and the momenta are made for the new list (fewer, heavier
   items); the resonances then decay where they are (moveExos), and their products are what the old list had. About
   half of the pions of a jet come from resonances, as in e⁺e⁻ data (vector-to-pseudoscalar ratio about 0.5). */
const RES_P = { rho: 0.42, omega: 0.12, ks: 0.4, phi: 0.12, delta: 0.3 };
function bwMass(sp) {
  if (RP.res) { const m = bwMassRel(sp); if (m) return m; } // (Realistic particles 5: the relativistic Breit–Wigner, cut at the decay threshold, 1.27)
  const d = XP[sp], lo = Math.max(d.m - 3 * d.w, Math.min(...d.dec.map(([, ps]) => ps.reduce((t, x) => t + massOf(item(x)), 0))) + 2), hi = d.m + 3 * d.w;
  for (let k = 0; k < 40; k++) { const m = d.m + d.w / 2 * Math.tan(Math.PI * (rnd() - 0.5)); if (m > lo && m < hi) return m; }
  return clamp(d.m, lo, hi);
}
function resonate(items, M) {
  const tag = (it) => (it.t === 'x' ? it.sp : it.t === 'A' && it.Z + it.N === 1 ? (it.anti ? (it.Z ? 'pbar' : 'nbar') : (it.Z ? 'p' : 'n')) : null);
  const idx = items.map((it, i) => i).sort(() => rnd() - 0.5), used = new Set(), out = [];
  let mass = items.reduce((t, it) => t + massOf(it), 0);
  const take = (want, not) => { for (const j of idx) if (!used.has(j) && j !== not && want.includes(tag(items[j]))) return j; return -1; };
  const join = (sp, js, anti) => { // (the resonance replaces its products if the energy allows it)
    const s2 = anti ? XP[sp].cc : sp, m = bwMass(s2), dm = m - js.reduce((t, j) => t + massOf(items[j]), 0);
    if (mass + dm > 0.85 * M) return false;
    for (const j of js) used.add(j); mass += dm; out.push({ t: 'x', sp: s2, m }); return true;
  };
  for (const i of idx) {
    if (used.has(i)) continue;
    const t = tag(items[i]); if (!t) continue;
    used.add(i); let ok = false;
    if (t === 'pi+' || t === 'pi-' || t === 'pi0') {
      const u = rnd();
      if (u < RES_P.omega) { const oth = ['pi+', 'pi-', 'pi0'].filter(x => x !== t), x1 = take([oth[0]], i); if (x1 >= 0) { used.add(x1); const x2 = take([oth[1]], i); used.delete(x1); if (x2 >= 0) ok = join('omega', [i, x1, x2]); } }
      else if (u < RES_P.omega + RES_P.rho) {
        const want = t === 'pi0' ? ['pi+', 'pi-'] : ['pi0', t === 'pi+' ? 'pi-' : 'pi+'], j = take(want, i);
        if (j >= 0) { const o2 = tag(items[j]), q = (t === 'pi+') + (o2 === 'pi+') - (t === 'pi-') - (o2 === 'pi-'); ok = join(q > 0 ? 'rho+' : q < 0 ? 'rho-' : 'rho0', [i, j]); }
      }
    } else if (t === 'K+' || t === 'K-') {
      const u = rnd();
      if (u < RES_P.phi && t === 'K+') { const j = take(['K-'], i); if (j >= 0) ok = join('phi', [i, j]); }
      else if (u < RES_P.phi + RES_P.ks) { const j = take(['pi0', t === 'K+' ? 'pi-' : 'pi+'], i); if (j >= 0) ok = tag(items[j]) === 'pi0' ? join(t === 'K+' ? 'Ks+' : 'Ks-', [i, j]) : join(t === 'K+' ? 'Ks0' : 'Ksb0', [i, j]); }
    } else if (t === 'K0S' || t === 'K0L') {
      if (rnd() < RES_P.ks) { const j = take(['pi+', 'pi-', 'pi0'], i); if (j >= 0) { const o2 = tag(items[j]); ok = o2 === 'pi+' ? join('Ks+', [i, j]) : o2 === 'pi-' ? join('Ks-', [i, j]) : join(rnd() < 0.5 ? 'Ks0' : 'Ksb0', [i, j]); } }
    } else if (t === 'p' || t === 'n' || t === 'pbar' || t === 'nbar') {
      if (rnd() < RES_P.delta) {
        const anti = t === 'pbar' || t === 'nbar', base = anti ? (t === 'pbar' ? 'p' : 'n') : t, sgn = (x) => (anti ? ({ 'pi+': 'pi-', 'pi-': 'pi+', pi0: 'pi0' })[x] : x);
        const j = take(['pi0', 'pi+', 'pi-'].map(sgn), i);
        if (j >= 0) { const pq = ({ 'pi+': 1, 'pi-': -1, pi0: 0 })[sgn(tag(items[j]))], q = (base === 'p' ? 1 : 0) + pq; ok = join(q === 2 ? 'Dpp' : q === 1 ? 'Dp' : q === 0 ? 'D0' : 'Dm', [i, j], anti); }
      }
    }
    if (!ok) used.delete(i);
  }
  const rest = items.filter((it, i) => !used.has(i));
  return out.length ? rest.concat(out) : items;
}
/* Pair masses (Data tab): every π⁺π⁻, K⁺K⁻ and K±π∓ pair from one collision (decay products count with the
   collision that made their parent), their invariant mass from their energies and momenta at birth — where the
   resonances show as bumps over the background of pairs that are not from one (ρ at 775 MeV, K* at 892, φ at 1019),
   as they were first found. */
let _evTag = 0, _evRoot = 0; // (_evRoot: the collision a cascade began with, 1.34.1)
const PAIRS = { ev: new Map(), h: { pipi: new Float64Array(200), KK: new Float64Array(200), Kpi: new Float64Array(200), ee: new Float64Array(200), mm: new Float64Array(200), gg: new Float64Array(200) }, ls: { pipi: new Float64Array(200), KK: new Float64Array(200), Kpi: new Float64Array(200), ee: new Float64Array(200), mm: new Float64Array(200), gg: new Float64Array(200) }, n: 0, BIN: 10, LOG: new Set(['ee', 'mm', 'gg']), LO: 1, DEC: 200 / 6 }; // (ls: like-sign pairs, π⁺π⁺ and π⁻π⁻ …, the background to subtract; ee, mm, gg (1.39.3 item 116): e⁺e⁻, μ⁺μ⁻ and γγ on a log scale, 10 MeV to 10 TeV, 33 bins a decade)
/* (1.39.3 item 116) The bin of a mass m (MeV) in a key's histogram, or -1. */
function pairBin(key, m) { if (!PAIRS.LOG.has(key)) { const b = Math.floor(m / PAIRS.BIN); return b < 200 ? b : -1; } if (!(m > 0)) return -1; const b = Math.floor((Math.log10(m) - PAIRS.LO) * PAIRS.DEC); return b >= 0 && b < 200 ? b : -1; }
function pairBinLo(key, b) { return PAIRS.LOG.has(key) ? Math.pow(10, PAIRS.LO + b / PAIRS.DEC) : b * PAIRS.BIN; }
const PAIR_KIND = { 'pi+': ['h', 1], 'pi-': ['h', -1], 'K+': ['h', 1], 'K-': ['h', -1], 'e+': ['e', 1], 'e-': ['e', -1], 'mu+': ['m', 1], 'mu-': ['m', -1], g: ['g', 0] };
function pairNote(o) {
  if (!o.ev || !(o.sp in PAIR_KIND) || o.sp === 'g') return;
  const K = o.KE / MEV, p = Math.sqrt(K * (K + 2 * o.m));
  pairAdd(o.ev, o.sp, [o.m + K, p * o.ux, p * o.uy, W.d3 ? p * (o.uz || 0) : 0]); // (in 3-D with its z part: 1.39.3; it was left out)
}
/* One product (sp, its four-momentum P in MeV) of event ev: paired with the others of its kind from that event. */
function pairAdd(ev, sp, P) {
  const kd = PAIR_KIND[sp]; if (!ev || !kd) return;
  const v = [P[0], P[1], P[2], P[3] || 0, sp];
  let L = PAIRS.ev.get(ev); if (!L) { L = []; PAIRS.ev.set(ev, L); if (PAIRS.ev.size > 400) PAIRS.ev.delete(PAIRS.ev.keys().next().value); }
  if (L.length > 300) return; // (a big nuclear collision's thousands: the first 300 of each event)
  for (const w of L) {
    const kw = PAIR_KIND[w[4]]; if (kw[0] !== kd[0] && !(kw[0] === 'h' && kd[0] === 'h')) continue;
    const like = kd[1] !== 0 && kw[1] === kd[1];
    const key = kd[0] === 'e' ? 'ee' : kd[0] === 'm' ? 'mm' : kd[0] === 'g' ? 'gg' : w[4][0] === 'p' && sp[0] === 'p' ? 'pipi' : w[4][0] === 'K' && sp[0] === 'K' ? 'KK' : 'Kpi';
    const E = w[0] + v[0], px = w[1] + v[1], py = w[2] + v[2], pz = w[3] + v[3], m = Math.sqrt(Math.max(0, E * E - px * px - py * py - pz * pz)), b = pairBin(key, m);
    if (b >= 0) { if (like) PAIRS.ls[key][b]++; else { PAIRS.h[key][b]++; PAIRS.n++; } }
  }
  L.push(v);
}

/* ---- jets: the string model (as in Lund / Pythia, simplified). In a hard collision a quark and an antiquark (or a
   quark and a diquark) fly apart joined by a colour string; it breaks again and again into quark–antiquark pairs, and
   the pieces are hadrons laid out in order along the string: evenly in rapidity (a plateau) along its axis, each with
   a transverse momentum of about 0.35 GeV. Leading particles (a collision's baryons) sit at the two ends. The
   plateau's width is set by the energy, and the momenta are then made to add up exactly: zero total momentum and the
   whole energy M (MeV) in the rest frame. Returns [E, px, py] for each item, or null.
   opts.thermal: a quark–gluon plasma freezing out instead: rapidities spread as a Gaussian (a fluid expanding along
   the beams), transverse momenta thermal at about 156 MeV, blue-shifted by the flow (heavier particles faster). */
/* (1.38, item 102c; the owner: "add everything that can realistically be more realistic") A hadron's momentum across
   the string, as measured: falling off exponentially (dN/dpT ∝ pT e^(−2pT/⟨pT⟩), not a Gaussian), its mean growing with
   the collision's energy √s = M as the experiments' fit (CMS: ⟨pT⟩ = 0.413 − 0.0171 ln s + 0.00143 ln² s GeV): 0.36 GeV/c
   at 20 GeV, 0.47 at 0.9 TeV, 0.55 at 7 TeV. Before, a Gaussian of about 0.37 GeV/c at every energy. MeV. */
function jetPt(M) {
  const ls = Math.log(Math.max(4, (M / 1000) ** 2)), mean = Math.max(0.3, 0.413 - 0.0171 * ls + 0.00143 * ls * ls) * 1000;
  return -0.5 * mean * Math.log(Math.max(1e-12, rnd() * rnd()));
}
function jetMomenta(items, M, ax, ay, opts = {}) {
  if (W.d3) return jetMomenta3(items, M, opts.ax3 || [ax, ay, 0], opts); // (3-D, 1.25)
  const n = items.length, ms = items.map(massOf);
  let msum = 0; for (const m of ms) msum += m;
  if (!(msum < M - 1)) return null;
  if (n < 3) return phaseSpace(M, ms);
  const r = new Array(n), pt = new Array(n);
  const order = []; for (let i = 0; i < n; i++) order.push(i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  if (opts.lead) { // leading particles to the ends, alternately
    const L = order.filter(i => opts.lead(items[i])), rest = order.filter(i => !opts.lead(items[i]));
    order.length = 0; const left = [], right = []; L.forEach((i, k) => (k % 2 ? right : left).push(i));
    order.push(...left, ...rest, ...right.reverse());
  }
  order.forEach((i, rank) => { r[i] = opts.thermal ? gauss() : 2 * (rank + 0.5) / n - 1 + 0.35 * gauss() / n; });
  for (let i = 0; i < n; i++) {
    if (opts.thermal) { const Te = 160 + 140 * ms[i] / 1000; let mt = ms[i] - Te * Math.log(Math.max(1e-12, rnd() * rnd())) / 1.5; pt[i] = Math.sqrt(Math.max(0, mt * mt - ms[i] * ms[i])) * (rnd() < 0.5 ? -1 : 1); }
    else pt[i] = jetPt(M) * (opts.ptScale || 1) * Math.cos(2 * Math.PI * rnd()); // (ptScale: resonances among them, whose decays add their own; the flat world keeps the part in its plane)
  }
  let mts = ms.map((m, i) => Math.hypot(m, pt[i])), base = mts.reduce((a, b) => a + b, 0);
  if (base >= M) { const k = Math.sqrt(Math.max(0, (M - msum) / (base - msum))) * 0.9; for (let i = 0; i < n; i++) pt[i] *= k; mts = ms.map((m, i) => Math.hypot(m, pt[i])); }
  const Esum = (Y) => { let s = 0; for (let i = 0; i < n; i++) s += mts[i] * Math.cosh(Y * r[i]); return s; };
  let lo = 0, hi = 1; while (Esum(hi) < M && hi < 60) hi *= 2;
  for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (Esum(mid) < M) lo = mid; else hi = mid; }
  const Y = (lo + hi) / 2, nx = -ay, ny = ax;
  const p = r.map((ri, i) => { const pl = mts[i] * Math.sinh(Y * ri); return [pl * ax + pt[i] * nx, pl * ay + pt[i] * ny]; });
  let sx = 0, sy = 0; for (const v of p) { sx += v[0]; sy += v[1]; }
  for (const v of p) { v[0] -= sx / n; v[1] -= sy / n; } // (no total momentum)
  const Ef = (xi) => { let s = 0; for (let i = 0; i < n; i++) s += Math.sqrt(ms[i] * ms[i] + xi * xi * (p[i][0] * p[i][0] + p[i][1] * p[i][1])); return s; };
  lo = 0; hi = 2; while (Ef(hi) < M && hi < 1e6) hi *= 2;
  for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (Ef(mid) < M) lo = mid; else hi = mid; }
  const xi = (lo + hi) / 2;
  return p.map((v, i) => { const px = v[0] * xi, py = v[1] * xi; return [Math.sqrt(ms[i] * ms[i] + px * px + py * py), px, py]; });
}
/* (3-D, 1.25) The same along the axis a (a unit 3-vector): each hadron's transverse momentum has a direction round the
   axis too (a string's: two Gaussian components of the flat game's width; a plasma's: the flat thermal size at a random
   azimuth). Returns [E, px, py, pz] for each item, or null. */
function jetMomenta3(items, M, a, opts) {
  const n = items.length, ms = items.map(massOf);
  let msum = 0; for (const m of ms) msum += m;
  if (!(msum < M - 1)) return null;
  if (n < 3) return phaseSpace(M, ms);
  const L = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1, ux = a[0] / L, uy = a[1] / L, uz = a[2] / L;
  let hx = 1, hy = 0, hz = 0; if (Math.abs(ux) > 0.9) { hx = 0; hy = 1; } // (a helper axis not along a)
  let e1x = uy * hz - uz * hy, e1y = uz * hx - ux * hz, e1z = ux * hy - uy * hx; const l1 = Math.sqrt(e1x * e1x + e1y * e1y + e1z * e1z); e1x /= l1; e1y /= l1; e1z /= l1;
  const e2x = uy * e1z - uz * e1y, e2y = uz * e1x - ux * e1z, e2z = ux * e1y - uy * e1x;
  const r = new Array(n), t1 = new Array(n), t2 = new Array(n);
  const order = []; for (let i = 0; i < n; i++) order.push(i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  if (opts.lead) { const Ld = order.filter(i => opts.lead(items[i])), rest = order.filter(i => !opts.lead(items[i])); order.length = 0; const left = [], right = []; Ld.forEach((i, k) => (k % 2 ? right : left).push(i)); order.push(...left, ...rest, ...right.reverse()); }
  order.forEach((i, rank) => { r[i] = opts.thermal ? gauss() : 2 * (rank + 0.5) / n - 1 + 0.35 * gauss() / n; });
  for (let i = 0; i < n; i++) {
    if (opts.thermal) { const Te = 160 + 140 * ms[i] / 1000; const mt = ms[i] - Te * Math.log(Math.max(1e-12, rnd() * rnd())) / 1.5, pt = Math.sqrt(Math.max(0, mt * mt - ms[i] * ms[i])), ph = rnd() * 2 * Math.PI; t1[i] = pt * Math.cos(ph); t2[i] = pt * Math.sin(ph); }
    else { const pT = jetPt(M) * (opts.ptScale || 1), ph = 2 * Math.PI * rnd(); t1[i] = pT * Math.cos(ph); t2[i] = pT * Math.sin(ph); }
  }
  let mts = ms.map((m, i) => Math.sqrt(m * m + t1[i] * t1[i] + t2[i] * t2[i])), base = mts.reduce((s, b) => s + b, 0);
  if (base >= M) { const k = Math.sqrt(Math.max(0, (M - msum) / (base - msum))) * 0.9; for (let i = 0; i < n; i++) { t1[i] *= k; t2[i] *= k; } mts = ms.map((m, i) => Math.sqrt(m * m + t1[i] * t1[i] + t2[i] * t2[i])); }
  const Esum = (Y) => { let s = 0; for (let i = 0; i < n; i++) s += mts[i] * Math.cosh(Y * r[i]); return s; };
  let lo = 0, hi = 1; while (Esum(hi) < M && hi < 60) hi *= 2;
  for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (Esum(mid) < M) lo = mid; else hi = mid; }
  const Y = (lo + hi) / 2;
  const p = r.map((ri, i) => { const pl = mts[i] * Math.sinh(Y * ri); return [pl * ux + t1[i] * e1x + t2[i] * e2x, pl * uy + t1[i] * e1y + t2[i] * e2y, pl * uz + t1[i] * e1z + t2[i] * e2z]; });
  let sx = 0, sy = 0, sz = 0; for (const v of p) { sx += v[0]; sy += v[1]; sz += v[2]; }
  for (const v of p) { v[0] -= sx / n; v[1] -= sy / n; v[2] -= sz / n; }
  const Ef = (xi) => { let s = 0; for (let i = 0; i < n; i++) s += Math.sqrt(ms[i] * ms[i] + xi * xi * (p[i][0] * p[i][0] + p[i][1] * p[i][1] + p[i][2] * p[i][2])); return s; };
  lo = 0; hi = 2; while (Ef(hi) < M && hi < 1e6) hi *= 2;
  for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (Ef(mid) < M) lo = mid; else hi = mid; }
  const xi = (lo + hi) / 2;
  return p.map((v, i) => { const px = v[0] * xi, py = v[1] * xi, pz = v[2] * xi; return [Math.sqrt(ms[i] * ms[i] + px * px + py * py + pz * pz), px, py, pz]; });
}
const isBaryonItem = (it) => it.t === 'A' || !!(it.t === 'x' && XP[it.sp].B);
/* A string drawn as it breaks (W.strings, render.js drawStrings): at (x, y) along (ax, ay), in real time. */
function addString(x, y, ax, ay, n) { (W.strings || (W.strings = [])).push({ x, y, ax, ay, n: Math.min(14, Math.max(3, n)), nh: n, t0: W.rt }); if (W.strings.length > 12) W.strings.shift(); }

/* ---- quark–gluon plasma. Where nuclei overlap with more than about 3 GeV per nucleon of motion in their own frame
   (√s_NN ≳ 8 GeV, where experiments first see it), protons and neutrons melt into free quarks and gluons. The drop
   expands and cools in about 10⁻²³ s and at 156 MeV (1.8 trillion K) freezes back into hadrons in the proportions
   of a gas in thermal equilibrium at that temperature (the statistical hadronization model that fits RHIC and LHC
   yields): mostly pions, about one in eight a kaon, antibaryons suppressed by e^(−μ_B/T) where the net baryons of the
   collision remain (μ_B from Cleymans et al.'s fit, 1.31 GeV / (1 + 0.273 √s_NN/GeV)). The number of hadrons follows
   from the energy, spread in rapidity as Landau's expanding fluid (σ² = ln(√s_NN / 2m_p)). */
const QGP = { T: 156, eps: 3000, minA: 30, MAX: 3000 };
function qgpHadrons(MF, Bp, Qp, sNN) {
  const T = QGP.T, muB = 1308 / (1 + 0.273 * sNN / 1000), sig2 = Math.max(0.3, Math.log(sNN / (2 * 938.27)));
  let N = Math.round(MF / (560 * Math.exp(sig2 / 2)));
  N = clamp(N, Bp + 2, QGP.MAX);
  for (let tries = 0; tries < 20; tries++) {
    const fx = [], fixed = [];
    const pairs = Math.round(Math.max(0, (N - Bp) * 0.045 * Math.exp(-muB / T) + 0.5 * gauss() * Math.sqrt(N * 0.045 * Math.exp(-muB / T) + 0.01)));
    const nB = Bp + pairs;
    for (let i = 0; i < nB; i++) { if (rnd() < 0.12) { fixed.push('Lam'); fx.push({ k: 'Kp', q: rnd() < 0.5 ? 1 : 0 }); } else fx.push({ k: 'N', q: rnd() < 0.5 ? 1 : 0 }); }
    for (let i = 0; i < pairs; i++) { if (rnd() < 0.12) { fixed.push('Lamb'); fx.push({ k: 'Km', q: rnd() < 0.5 ? -1 : 0 }); } else fx.push({ k: 'Nb', q: rnd() < 0.5 ? -1 : 0 }); }
    let left = N - fx.length - fixed.length;
    const kPairs = Math.round(Math.max(0, left) * 0.065);
    for (let i = 0; i < kPairs; i++) fx.push({ k: 'Kp', q: rnd() < 0.5 ? 1 : 0 }, { k: 'Km', q: rnd() < 0.5 ? -1 : 0 });
    left -= 2 * kPairs;
    const nEta = Math.round(Math.max(0, left) * 0.03); for (let i = 0; i < nEta; i++) fixed.push('eta');
    left -= nEta;
    for (let i = 0; i < left; i++) { const u = rnd(); fx.push({ k: 'pi', q: u < 1 / 3 ? -1 : u < 2 / 3 ? 0 : 1 }); }
    if (!repairCharge(fx, Qp)) continue;
    const out = fixed.map(item).concat(fx.map(f => item(flexTok(f))));
    if (out.reduce((t, it) => t + massOf(it), 0) >= MF * 0.95) { N = Math.max(Bp + 2, Math.round(N * 0.8)); continue; }
    return { items: out, muB, sig: Math.sqrt(sig2) };
  }
  return null;
}
function addQGP(x, y, n, sNN, Bp) { (W.qgp || (W.qgp = [])).push({ x, y, z: W.d3 ? _evZ3 : 0, n, sNN, Bp, t0: W.rt }); if (W.qgp.length > 6) W.qgp.shift(); } // (z: 3-D, 1.25)


/* ---- muons in matter. A charged unstable particle in flight (muon, pion, kaon) ionizes the atoms it passes as any
   fast charge does (Bethe: about z²·n_e/β² for each, closest passes most), so it slows down. A negative muon slowed to
   a few keV is caught by an atom and falls, giving off X-rays, to an orbit 207 times closer than an electron's (it is
   207 times heavier): a muonic atom.
   - On hydrogen it makes muonic hydrogen (μp, μd, μt): neutral and 200 times smaller than an atom, it slips between
     molecules. Its muon moves to a heavier isotope it meets (the orbit there is deeper: μp → μd → μt), and μt
     meeting a deuteron forms the molecule dμt, in which d and t are held so close that they fuse within a picosecond:
     d + t → ⁴He + n + 17.6 MeV. The muon is usually set free (about 10 keV) to do it again: muon-catalysed fusion,
     ~100 fusions per muon in real liquid D–T, until it decays (2.2 µs) or sticks to an α (0.85% of the time).
     d d and t t fuse too, much more slowly (³He + n or t + p; ⁴He + 2n), the muon sticking more often.
   - On a heavier atom it stays bound, and either decays (2.2 µs) or is captured by the nucleus, μ⁻ + p → n + ν, at a
     rate that grows as Z_eff⁴ (about 32·Z_eff⁴ per second; in heavy atoms capture wins in well under a µs); the nucleus,
     one charge down and some 15 MeV hot, boils off a neutron or two. (Its electrons are left as they were: in a real
     muonic atom they see one charge fewer.)
   These steps, like decay, run on the nuclear clock (Lab → Decay speed). Rates: in liquid hydrogen (where a muonic atom
   always has a neighbour); here they apply when one is within 2.5 Å. */
const MU_M = 105.6584, MU_STOP = 2000, MU_RATES = { tr_pd: 1.5e10, tr_dt: 2.8e8, dt: 1.0e8, dd: 5e6, tt: 2e6 };
const MU_EB = (Z) => 2.531e-3 * Z * Z / (1 + (Z / 105) ** 2); // 1s binding (MeV), point Coulomb with a reduced mass, eased for the nucleus's size
const MU_ZEFF = [[1, 1], [6, 5.7], [10, 8.9], [20, 16], [26, 19.6], [40, 25], [50, 28], [82, 34], [100, 36]];
function muZeff(Z) { for (let i = 1; i < MU_ZEFF.length; i++) if (Z <= MU_ZEFF[i][0]) { const [z0, e0] = MU_ZEFF[i - 1], [z1, e1] = MU_ZEFF[i]; return e0 + (e1 - e0) * (Z - z0) / (z1 - z0); } return 36; }
/* (1.26) Rates of a muon bound in a heavier atom (s⁻¹): [nuclear capture, decay in orbit]. The capture rate was
   32·Z_eff⁴ with no dependence on the neutrons, which lets lead capture 3.3 times too fast (mean life 23 ns against a
   measured 75.4) and aluminium 25% too slowly. Now the mean lives measured for the natural elements (Suzuki, Measday &
   Roalsvig, Phys. Rev. C 35, 2212, 1987: MU_TAU, ns) hold where measured, and the Goulard–Primakoff form (Z_eff⁴ with the
   neutron excess, the fit of that paper: 261 s⁻¹, −0.040, −0.26, 3.24) carries them to the other elements and isotopes,
   scaled to the measured ones beside them. The decay in orbit is the free muon's slowed by the Huff factor (about
   1 − 2.2×10⁻⁵ Z²: 0.85 in lead). */
const MU_TAU = { 6: 2026.3, 7: 1906.8, 8: 1795.4, 9: 1463.5, 10: 1519.4, 11: 1204.0, 12: 1067.2, 13: 864.0, 14: 756.0, 15: 611.2, 16: 554.6, 18: 553.4, 19: 435.2, 20: 332.7, 22: 329.3, 23: 284.5, 24: 255.0, 26: 206.0, 28: 156.6, 29: 163.5, 30: 159.4,
  32: 166.3, 34: 163.3, 38: 134.0, 40: 110.4, 42: 99.5, 46: 95.8, 48: 90.6, 50: 92.0, 52: 103.1, 56: 96.5, 58: 83.2, 60: 77.4, 62: 79.1, 64: 81.7, 66: 78.7, 68: 74.4, 72: 74.4, 74: 78.4, 80: 76.2, 82: 75.4, 90: 77.3, 92: 77.3 };
/* (1.27 bug 12) The 23 added (Ne, Ar, Cr, Ge, Se, Sr, Mo, Pd, Cd, Sn, Te, Ba, Ce, Nd, Sm, Gd, Dy, Er, Hf, W, Hg, Th, U) are Suzuki, Measday
   & Roalsvig's total capture rates as Zinner, Langanke & Vogel tabulate them (Phys. Rev. C 74, 024326, 2006, Table I: "Experimental data
   are from Ref. [4]", the 1987 paper; uranium's from David et al. 1988), made mean lives with this file's Huff factor and the free muon's
   rate: 1/τ = Λ_c + muHuff(Z)/τ_μ. Done to the 13 of the first 20 that table has, it gives them back to 0.1% (zirconium 0.5%), so those
   written from memory stand; lead's 13.45×10⁶ s⁻¹ would be 72.3 ns against 75.4 kept (the paper itself, as remembered, and gold's 74 ns
   beside it). The paper's odd elements could not be read here (the 1987 tables themselves were out of reach): Cl, Sc, Mn, Co, As, Y, Nb,
   Ag, In, Sb, I, Cs, La, Pr, Ho, Ta, Au, Tl, Bi … still use the form scaled to their measured neighbours. */
const muHuff = (Z) => 1 - 2.2e-5 * Z * Z;
function muGP(Z, A) { return Math.max(0, muZeff(Z) ** 4 * 261 * (1 - 0.040 * A / (2 * Z) + 0.26 * (A - 2 * Z) / (2 * Z) - 3.24 * ((A - Z) / (2 * A) + (A - 2 * Z) / (8 * A * Z)))); }
const _muRatio = Object.keys(MU_TAU).map(Number).map(Z => [Z, (1e9 / MU_TAU[Z] - muHuff(Z) / XP['mu-'].tau) / muGP(Z, Math.round(ELEMENTS[Z].mass))]); // (measured over the form, at each measured element)
function muRates(Z, N) {
  const R = _muRatio; let r = R[R.length - 1][1];
  if (Z <= R[0][0]) r = R[0][1]; else for (let i = 1; i < R.length; i++) if (Z <= R[i][0]) { const [z0, r0] = R[i - 1], [z1, r1] = R[i]; r = r0 + (r1 - r0) * (Z - z0) / (z1 - z0); break; }
  return [r * muGP(Z, Z + N), muHuff(Z) / XP['mu-'].tau];
}
for (const [k, N, lab] of [['muP', 0, 'μp'], ['muD', 1, 'μd'], ['muT', 2, 'μt'], ['muPb', 0, 'μ⁺p̄'], ['muDb', 1, 'μ⁺d̄'], ['muTb', 2, 'μ⁺t̄']]) { // muonic hydrogen: neutral, decaying as its muon does; and antimatter's (1.39.6, item 124: a μ⁺ on an antiproton, antideuteron or antitriton)
  const anti = k.endsWith('b'), tok = ['p', 'd', 't'][N] + (anti ? 'bar' : ''), mN = nucMeV(1, N), Eb = 13.6057e-6 * (MU_M * mN / (MU_M + mN)) / 0.51099895; // (Bohr's 13.6 eV with the muon's reduced mass: 2.53 keV for μp)
  XP[k] = { lab, m: nucMeV(1, N) + MU_M - Eb, Eb, q: 0, tau: 2.1970e-6, col: anti ? [215, 170, 255] : [150, 255, 230], cc: anti ? k.slice(0, -1) : k + 'b', atom: true, anti, N, dec: [[1, anti ? [tok, 'e+', 'nu', 'numub'] : [tok, 'e-', 'nub', 'numu']]] };
}
XP.muHe = { lab: '(μα)⁺', m: nucMeV(2, 2) + MU_M - MU_EB(2), q: 1, tau: 2.1970e-6, col: [255, 225, 150], cc: 'muHeb', stuck: true, dec: [[1, ['a', 'e-', 'nub', 'numu']]] };
XP.muHeb = { lab: '(μ⁺ᾱ)⁻', m: XP.muHe.m, q: -1, tau: 2.1970e-6, col: [215, 170, 255], cc: 'muHe', stuck: true, anti: true, dec: [[1, ['abar', 'e+', 'nu', 'numub']]] }; // (antimatter's: a μ⁺ stuck to an anti-α in antimatter's catalysed fusion, 1.39.6)
/* Ionization along a charged exo's step (x0, y0) → its position now; it loses the energy given away. */
function exoIonize(o, x0, y0) {
  const beta2 = Math.max(1e-8, (o.v / PHYS.C) ** 2), z2 = o.zEff ? o.zEff * o.zEff : o.q * o.q; // (zEff: a monopole's, gβ, 1.39)
  const hits = segTargets(x0, y0, o.x, o.y, 1.0, (t) => t.k === NUC && t.Z > 0 && t.ne > 0);
  let lost = 0;
  const cpm = RP.cpm, sl = cpm ? Math.hypot(o.x - x0, o.y - y0) : 0; // (charged particles in matter, 1.27)
  if (cpm) cpmSeg(o, o.KE, o.m * MEV, o.zEff || Math.abs(o.q), 0, o.ux, o.uy, 0, sl, (x0 + o.x) / 2, (y0 + o.y) / 2, 0, 1.0, false);
  for (const [t, tg, b] of hits) {
    if (tg.dead || tg.ne <= 0) continue;
    if (cpm) { CPM.K = o.KE; lost += cpmAtom(tg, b, 0.0047 * z2 * tg.ne / beta2 / (1 + (b / 0.4) * (b / 0.4)), x0 + (o.x - x0) * t, y0 + (o.y - y0) * t, 0); o.KE = CPM.K; if (W.nucWin) for (const m of molecule(tg)) m.nucProd = true; if (o.KE <= 1) break; continue; }
    const w = 1 / (1 + (b / 0.4) * (b / 0.4));
    const dE = Math.min(0.3 * o.KE, 0.0047 * z2 * tg.ne / beta2 * w);
    if (dE < 0.01) continue;
    o.KE -= dE; lost += dE;
    if (W.nucWin) for (const m of molecule(tg)) m.nucProd = true; // (knocked loose by a nuclear event's products: slow motion for nuclear events, when off, does not follow the pieces)
    const ie = ionizationCost(tg), nx = -o.uy * (rnd() < 0.5 ? 1 : -1), ny = o.ux * (nx === -o.uy ? 1 : -1);
    if (dE > ie && freeElectronCount() < MAX_FREE_E && W.parts.length < MAX_PARTS) { if (ejectElectron(tg, dE - ie, nx, ny)) W.count.ionize++; else dumpHeat(dE, tg, tg); }
    else pushSquare(tg, nx, ny, dE); // (exactly dE, as fastStop3: 0.7·√(2dE/m) gave about half, 1.26; an atom in radiation flight takes it in its stored energy, engine.js)
    if (o.KE <= 1) break;
  }
  if (cpm && o.KE > 1) { CPM.K = o.KE; lost += cpmCkv(x0, y0, 0, sl); o.KE = CPM.K; } // (Cherenkov light, 1.27)
  if (lost > 0) { o.KE = Math.max(0.5, o.KE); exoSpeed(o); }
}
/* Multiple Coulomb scattering (1.15, from the Physics tab's honest approximations: unstable particles flew straight
   between their hits on nuclei). Each nucleus a charged exo passes within 1 Å turns it by the small-angle Rutherford
   angle θ = 2k·z·Z / (b·pv), with the atom's electrons screening the charge (Thomas–Fermi: × e^(−b/a), a = 0.885 a₀ Z^−⅓;
   a bare nucleus unscreened), toward it for opposite charges and away for like ones; at most 0.3 rad from one pass (a
   closer one is a hit, exoHits). The nucleus takes the sideways momentum and its recoil energy comes out of the exo's:
   the books stay exact. Summed over a foil this gives the Highland width of multiple scattering. */
function exoScatter(o, x0, y0) {
  const hits = segTargets(x0, y0, o.x, o.y, 1.0, (t) => t.k === NUC && t.Z > 0 && !t.dead);
  if (!hits.length) return;
  const mc2 = o.m * MEV, E = o.KE + mc2, pc = Math.sqrt(Math.max(0, o.KE * (o.KE + 2 * mc2))), pv = pc * pc / E; // (eV)
  if (!(pv > 0)) return;
  const list = hits.slice();
  for (const [, tg] of list) {
    if (tg.dead) continue;
    // (1.38, item 102b; the owner: "add everything that can realistically be more realistic") A flat path passes its
    // nuclei at distances spread evenly across its 2 Å band, so close passes, which turn it most, were far commoner than
    // in space, where the passes fill a disc (2πb db): the spread came out several times the measured (Highland) width.
    // Each nucleus in the band now stands for a pass in space: its distance drawn over the disc that holds as many
    // nuclei (1.4 Å for a flat solid's 2.5 Å spacing), the turn in a random plane round the path, and the flat world
    // keeps its part in the screen's plane (θ cos φ), as a detector's projected angle is.
    const b = Math.max(1.4 * Math.sqrt(rnd()), 0.01), Zs = tg.Z, a = tg.ne > 0 ? 0.885 * 0.529177 / Math.cbrt(Zs) : Infinity;
    let th = 2 * PHYS.KE * Math.abs(o.q) * Zs / (b * pv) * (a === Infinity ? 1 : Math.exp(-b / a));
    if (!(th > 1e-7)) continue;
    th = Math.min(th, 0.3);
    const turn = th * Math.cos(2 * Math.PI * rnd());
    if (!(Math.abs(turn) > 1e-7)) continue;
    const c = Math.cos(turn), s_ = Math.sin(turn), ux = o.ux * c - o.uy * s_, uy = o.ux * s_ + o.uy * c;
    // momentum handed to the nucleus (u·Å/tu), its recoil energy taken from the exo
    const pU = pc / (PHYS.AMU_MEV * MEV) * PHYS.C, dpx = pU * (o.ux - ux), dpy = pU * (o.uy - uy);
    // (a nucleus in radiation flight: its energy is its booked p.KE along (ux, uy), relativistic, not ½mv² of a vx that is
    // not kept up; the kick taken on its momentum, γmv; bug B1, 1.30: the books were off by the recoil, up to +16 eV)
    let dK, kick;
    if (tg.rad) {
      const mc2 = tg.m * PHYS.AMU_MEV * MEV, p0 = tg.gam * tg.m * tg.sp, px = p0 * tg.ux + dpx, py = p0 * tg.uy + dpy, pm = Math.hypot(px, py);
      const K1 = Math.sqrt(pm * PHYS.C * pm * PHYS.C + mc2 * mc2) - mc2; dK = K1 - tg.KE;
      kick = () => { if (pm > 0) { tg.ux = px / pm; tg.uy = py / pm; } tg.KE = K1; radSpeed(tg); tg.vx = tg.sp * tg.ux; tg.vy = tg.sp * tg.uy; };
    } else {
      const vx = tg.vx + dpx / tg.m, vy = tg.vy + dpy / tg.m; dK = 0.5 * tg.m * (vx * vx + vy * vy - tg.vx * tg.vx - tg.vy * tg.vy);
      kick = () => { tg.vx = vx; tg.vy = vy; if (typeof updateFast === 'function') updateFast(tg); };
    }
    if (!(dK < o.KE - 1)) continue;
    kick();
    if (W.nucWin && dK > 10) for (const m of molecule(tg)) m.nucProd = true; // (sent flying by a nuclear event's product: slow motion for nuclear events, when off, does not follow it, as the ionizing pass above; 1.30)
    o.ux = ux; o.uy = uy; o.KE -= dK;
  }
  exoSpeed(o);
}
/* ---- (1.39, item 103b–d) The hypothetical particles in flight (XP d.dark); returns true if o is gone.
   WIMP: elastic recoils off nuclei, spin-independent, coherent: σ_A = σ_n A² (μ_A/μ_n)², with σ_n = 2.2×10⁻⁴⁸ cm² (LZ
   2024, 90% limit at 40 GeV), so xenon is struck ~10⁷ times as often as hydrogen; isotropic in their centre of mass.
   Shown 10²³ times as often (DKM.boost; off in ultra-realistic, where none will be seen in a box this size).
   Axion: in a magnetic field it turns into a photon of its energy (Primakoff), P = sin²(g B⊥ L / 2) along its path (one way: a photon is not turned back, so in a long enough field every axion converts),
   g = 5.8×10⁻¹¹ GeV⁻¹ (CAST 2024, the limit); shown with g 10¹⁷ times larger (off in ultra-realistic).
   Strangelet: a neutron it touches is swallowed (no Coulomb barrier), the binding out as a γ; the charge it keeps.
   Monopole: Dirac's magnetic charge, 68.5 e: it ionizes as an electric charge of 68.5 β would (Bethe: a loss that hardly
   depends on speed); in 3-D a field along its axis pulls it along (F = g c B: 2.05 eV/Å per tesla), the magnet paying
   (the bath's books); in the flat game the field is across the plane, and so is that pull: not shown. */
const DKM = { sigN: 2.2e-48, boost: 1e23, gAg: 5.8e-11, axBoost: 1e17, monoG: 68.5, axK: 1e-9 * 195.35 * 5.0677e-4 / 2 };
function darkStep(o, d, x0, y0, z0, h) {
  if (d.dark === 'wimp') return wimpStep(o, x0, y0, z0);
  if (d.dark === 'axion') return axionStep(o, x0, y0, z0, h);
  if (d.dark === 'slet') return sletStep(o, x0, y0, z0);
  if (d.dark === 'mono') { monoStep(o, x0, y0, z0, h); return o.dead; }
  return false;
}
/* (1.39.1, item 105; the owner: "make it so those particles stay in the box if it's not on open mode") A hypothetical
   particle in a box with walls flies its step in pieces no longer than a fifth of the box, each turned back at a reflecting
   wall or carried across a wrapping one, and meets on each piece what it would (darkStep, placed objects): an axion at c
   crosses a 40 Å box 15 times in a 0.02 tu step. Returns true if it is gone. */
/* One kept in a closed box flies in its own short pieces (hypoFly), so it neither shortens the world's step nor holds time
   back: a bouncing axion at c would otherwise slow the whole box ~500 times for as long as it is there. */
/* (1.39.1 item 108) An R-hadron's gluino decays (g̃ → q q̄ χ̃⁰): the neutralino and hadrons, its charge on them; a
   microscopic black hole evaporates (Hawking): about ten quanta at once, democratically by their degrees of freedom: the
   quarks and gluons (about 75%) as hadrons, the rest charged leptons and neutrinos in pairs, photons and W, Z, H (which
   decay in turn), in an isotropic burst. The books as any decay. */
function bsmDecay(o) {
  const d = XP[o.sp], M = o.m;
  if (d.bsm === 'lq') { lqPairDecay(o); return; }
  if (d.bsm === 'lqs') { lqSingleDecay(o); return; }
  if (d.bsm === 'phe') { pheDecay(o); return; }
  let items;
  if (d.bsm === 'rh') { const mx = XP.neut.m, h = hadronize(M - mx, 0, d.q > 0 ? 1 : -1); if (!h) { exoLeaves(o); return; } items = [{ t: 'x', sp: 'neut' }, ...h]; }
  else {
    const pick = [], pairs = [['e-', 'e+'], ['mu-', 'mu+'], ['tau-', 'tau+']], nus = [['nu', 'nub'], ['numu', 'numub'], ['nutau', 'nutaub']], bos = [['W+', 'W-'], ['Z0'], ['H0'], ['g']];
    let colour = 0; const n = 10;
    for (let k = 0; k < n; k++) { const u = rnd(); if (u < 0.75) colour++; else if (u < 0.86) pick.push(...pairs[Math.floor(rnd() * 3)]); else if (u < 0.92) pick.push(...nus[Math.floor(rnd() * 3)]); else pick.push(...bos[Math.floor(rnd() * 4)]); }
    items = pick.map(item); for (const it of items) if (it.t === 'x' && XP[it.sp] && XP[it.sp].res) it.m = XP[it.sp].m;
    const rest = M - items.reduce((a, it) => a + massOf(it), 0), h = colour ? hadronize(rest * 0.999, 0, 0) : null; if (h) items.push(...h);
  }
  const vs = phaseSpace(M, items.map(massOf)); if (!vs) { exoLeaves(o); return; }
  const b = o.v / PHYS.C, bx = b * o.ux, by = b * o.uy, bz = W.d3 ? b * o.uz : 0, z = W.d3 ? o.z : 0;
  const S = nucBegin([]); o.dead = true;
  const keepTag = _evTag, keepRoot = _evRoot; _evTag = o.ev; _evRoot = o.root || o.ev;
  const made = spawnItems(items, vs.map(v => toLab(v, bx, by, bz, o.gam)), o.x, o.y, z);
  _evTag = keepTag; _evRoot = keepRoot;
  closeEvent(S, made, o.x, o.y, o.KE + o.m * MEV, o.m * MEV);
  W.count.decay++;
  const txt = d.bsm === 'rh' ? `${o.lab} → χ̃⁰ + ${items.length - 1} hadrons (its gluino: g̃ → q q̄ χ̃⁰)` : `a ${fmtNum(M / 1e6, 3)} TeV black hole evaporates: ${items.length} particles (${summarize(items)})`;
  o.fate = `decayed: ${txt}`;
  flash(o.x, o.y, d.col, d.bsm === 'bh' ? 8 : 4.5, 0.6, z);
  tally(items, [], `Decay: ${txt}`);
  nucEvent('pdecay', o.x, o.y, `Decay: ${txt}`, [{ x: o.x, y: o.y, k: 'x', rd: 0.12, lbl: o.lab }], d.bsm === 'bh' ? 'Hawking radiation: hotter the smaller, so a TeV black hole lives about 10⁻²⁷ s (hypothetical: needs gravity strong at TeV energies)' : `mean life ${fmtTime(d.tau)} (hypothetical)`, undefined, z);
  log('nuc', `Decay: ${txt}`);
}
/* (1.39.2 item 110) A leptoquark pair decays together: each to its lepton and a quark (LQ → e⁻ u, its antiparticle → e⁺ ū,
   isotropic in its own frame), the two quarks one dijet system made into hadrons as two jets along their directions,
   in that system's frame (as a Z′'s); the books closed over both. */
function lqPairDecay(o) {
  const b = o.pair && !o.pair.dead ? o.pair : null, z = W.d3 ? (o.z || 0) : 0;
  if (!b) { o.fate = 'decayed with its antiparticle'; o.dead = true; exoLeaves(o); return; } // (its partner gone, it cannot decay alone here: it is taken out, its energy booked as leaving)
  const lab = [], qs = [], d3 = W.d3;
  for (const L of [o, b]) {
    const P = exoP4(L), M = L.m, be = P.slice(1).map(c => -c / P[0]), u = rdir(), me = 0.51099895, k = (M * M - me * me) / (2 * M);
    lab.push(boostN([Math.sqrt(k * k + me * me), ...u.map(c => c * k)], be)); qs.push(boostN([M - Math.sqrt(k * k + me * me), ...u.map(c => -c * k)], be));
  }
  const Q = qs[0].map((c, i) => c + qs[1][i]), mjj = Math.sqrt(Math.max(0, Q[0] * Q[0] - Q.slice(1).reduce((a, c) => a + c * c, 0)));
  const bq = Q.slice(1).map(c => c / Q[0]), q1 = boostN(qs[0], bq), qa = q1.slice(1), qn = Math.hypot(...qa) || 1, ax = qa.map(c => c / qn);
  const its = hadronize(mjj, 0, 0), vs = its && jetMomenta(its, mjj, ax[0], ax[1], d3 ? { ax3: ax } : {});
  if (!its || !vs) { o.dead = true; b.dead = true; exoLeaves(o); exoLeaves(b); return; }
  const nb = bq.map(c => -c), items = [item(o.sp === 'LQ' ? 'e-' : 'e+'), item(o.sp === 'LQ' ? 'e+' : 'e-'), ...its], moms = [lab[0], lab[1], ...vs.map(v => boostN(v, nb))];
  const S = nucBegin([]), x = (o.x + b.x) / 2, y = (o.y + b.y) / 2;
  o.dead = true; b.dead = true;
  const keepTag = _evTag, keepRoot = _evRoot; _evTag = o.ev; _evRoot = o.root || o.ev;
  const made = spawnItems(items, moms, x, y, z);
  _evTag = keepTag; _evRoot = keepRoot;
  closeEvent(S, made, x, y, o.KE + b.KE + (o.m + b.m) * MEV, (o.m + b.m) * MEV);
  W.count.decay += 2;
  const txt = `LQ + L̄Q → e⁻ u + e⁺ ū: two electrons and two jets, ${its.length} hadrons`;
  o.fate = b.fate = `decayed: ${txt}`;
  flash(x, y, XP.LQ.col, 5, 0.6, z);
  tally(items, [], `Decay: ${txt}`);
  nucEvent('pdecay', x, y, `Decay: ${txt}`, [{ x, y, k: 'x', rd: 0.12, lbl: 'LQ' }], `a leptoquark pair (hypothetical), ${fmtNum(o.m / 1e6, 2)} TeV each: each turns into a lepton and a quark; the quarks become two sprays of hadrons together`, undefined, z);
  log('nuc', `Decay: ${txt}`);
}
/* (1.39.3 item 111) The single leptoquark's decay: LQ → e⁻ u (isotropic in its frame); that u with the proton's remnant
   (the diquark flying with it) one system, made into hadrons as two jets along the u and the remnant in its frame; the
   books closed over both. Its remnant gone, it is taken out, booked as leaving (it cannot decay alone here). */
function lqSingleDecay(o) {
  const r = o.rem && !o.rem.dead ? o.rem : null, z = W.d3 ? (o.z || 0) : 0;
  if (!r) { o.fate = 'decayed with its proton remnant'; o.dead = true; exoLeaves(o); return; }
  const P = exoP4(o), M = o.m, be = P.slice(1).map(c => -c / P[0]), u = rdir(), me = 0.51099895, k = (M * M - me * me) / (2 * M), Ee = Math.sqrt(k * k + me * me);
  const pe = boostN([Ee, ...u.map(c => c * k)], be), pq = boostN([M - Ee, ...u.map(c => -c * k)], be), pr = exoP4(r);
  const Q = pq.map((c, i) => c + pr[i]), msys = Math.sqrt(Math.max(0, Q[0] * Q[0] - Q.slice(1).reduce((a, c) => a + c * c, 0)));
  const bq = Q.slice(1).map(c => c / Q[0]), q1 = boostN(pq, bq), qa = q1.slice(1), qn = Math.hypot(...qa) || 1, ax = qa.map(c => c / qn);
  const its = hadronize(msys, 1, 1), vs = its && jetMomenta(its, msys, ax[0], ax[1], W.d3 ? { ax3: ax } : {});
  if (!its || !vs) { o.dead = true; r.dead = true; exoLeaves(o); exoLeaves(r); return; }
  const nb = bq.map(c => -c), items = [item('e-'), ...its], moms = [pe, ...vs.map(v => boostN(v, nb))];
  const S = nucBegin([]), x = o.x, y = o.y;
  o.dead = true; r.dead = true;
  const keepTag = _evTag, keepRoot = _evRoot; _evTag = o.ev; _evRoot = o.root || o.ev;
  const made = spawnItems(items, moms, x, y, z);
  _evTag = keepTag; _evRoot = keepRoot;
  closeEvent(S, made, x, y, o.KE + r.KE + (o.m + r.m) * MEV, (o.m + r.m) * MEV);
  W.count.decay++;
  const txt = `LQ → e⁻ u; the u and the proton's remnant → ${its.length} hadrons`;
  o.fate = r.fate = `decayed: ${txt}`;
  flash(x, y, XP.LQs.col, 5, 0.6, z);
  tally(items, [], `Decay: ${txt}`);
  nucEvent('pdecay', x, y, `Decay: ${txt}`, [{ x, y, k: 'x', rd: 0.12, lbl: 'LQ' }], 'a single leptoquark (hypothetical), made as u + g → LQ + e⁺: its quark joins the rest of the proton it came from, so the charge stays whole', undefined, z);
  log('nuc', `Decay: ${txt}`);
}
/* (1.39.3 item 118) Antiprotonic helium's end: the p̄ (after its microseconds) annihilates on a proton (2 in 4) or a
   neutron of the α, into pions as p̄p and p̄n do at rest (3 to 5), the three nucleons left as ³H or ³He, its electron
   freed; isotropic, the books by exoEvent. */
function pheDecay(o) {
  const onP = rnd() < 0.5, res = onP ? 't' : 'h';
  const sets = onP ? [['pi+', 'pi-', 'pi0'], ['pi+', 'pi-', 'pi+', 'pi-'], ['pi+', 'pi-', 'pi+', 'pi-', 'pi0'], ['pi+', 'pi-', 'pi0', 'pi0']] : [['pi-', 'pi0'], ['pi+', 'pi-', 'pi-'], ['pi+', 'pi-', 'pi-', 'pi0'], ['pi-', 'pi0', 'pi0']];
  const items = [item(res), item('e-'), ...sets[Math.floor(rnd() * 4)].map(item)];
  const P = exoP4(o), M = Math.sqrt(Math.max(0, P[0] * P[0] - P.slice(1).reduce((a, c) => a + c * c, 0))), vs = phaseSpace(M, items.map(massOf));
  if (!vs) { exoLeaves(o); return; }
  const b = P.slice(1).map(c => -c / P[0]), moms = vs.map(v => boostN(W.d3 ? v : v.slice(0, 3), b));
  exoEvent(o, [], items, moms, o.x, o.y, 'annih', `p̄He⁺ → ${onP ? '³H' : '³He'} + ${items.length - 2} pions`, `antiprotonic helium: after microseconds in a metastable state the p̄ annihilates on a ${onP ? 'proton' : 'neutron'} of the α`, o.z || 0);
  W.count.annih++;
}
function hypoKept(o) { return !o.xb && W.wall !== 'open' && !!(XP[o.sp].hypo || XP[o.sp].remnant); } // (and a leptoquark's proton remnant, which must stay with it, 1.39.3)
function hypoFly(o, d, h) {
  o._sub = true;
  if (!(h > 0)) return false;
  const d3 = W.d3, H = d3 ? [W.box.w / 2, W.box.h / 2, W.box.d / 2] : [W.box.w / 2, W.box.h / 2], ax = d3 ? ['x', 'y', 'z'] : ['x', 'y'];
  const L = Math.max(1e-6, 0.4 * Math.min(...H)), n = Math.min(400, Math.max(1, Math.ceil(o.v * h / L))), hs = h / n, wrap = W.wall === 'wrap';
  for (let k = 0; k < n; k++) {
    const xs = o.x, ys = o.y, zs = o.z || 0;
    if (d3) flyExo3(o, hs); else flyExo(o, hs);
    if (o.dead) return true;
    let crossed = false;
    for (let j = 0; j < ax.length; j++) {
      const a = ax[j], m = H[j]; if (Math.abs(o[a]) <= m) continue;
      if (wrap) { o[a] -= Math.sign(o[a]) * 2 * m; crossed = true; } else { o[a] = Math.sign(o[a]) * (2 * m - Math.abs(o[a])); o['u' + a] = -o['u' + a]; }
    }
    if (crossed) continue; // (the path jumped across the box: nothing met on it this piece)
    if (!d3 && W.objs.length && objExo(o, xs, ys)) return true;
    if (d.dark && darkStep(o, d, xs, ys, zs, hs)) return true;
  }
  return false;
}
function darkSeg(o, x0, y0, z0, filter) { // (nuclei along its path this step, [t, target, b])
  return W.d3 ? segTargets3(x0, y0, z0, o.x, o.y, o.z, 1.0, (t) => t.k === NUC && !t.dead && filter(t)) : segTargets(x0, y0, o.x, o.y, 1.0, (t) => t.k === NUC && !t.dead && filter(t));
}
function p4Nuc(t) { // a W.parts nucleus's four-momentum (MeV) and its mass
  const m = nucMeV(t.Z, t.N), d3 = W.d3;
  if (t.rad) { const K = t.KE / MEV, p = Math.sqrt(Math.max(0, K * (K + 2 * m))); return d3 ? [m + K, p * t.ux, p * t.uy, p * (t.uz || 0)] : [m + K, p * t.ux, p * t.uy]; }
  const bx = t.vx / PHYS.C, by = t.vy / PHYS.C, bz = (t.vz || 0) / PHYS.C, K = 0.5 * m * (bx * bx + by * by + bz * bz);
  return d3 ? [m + K, m * bx, m * by, m * bz] : [m + K, m * bx, m * by];
}
function boostN(P, b) { return b.length === 3 ? boost3(P[0], P[1], P[2], P[3], b[0], b[1], b[2]) : boost(P[0], P[1], P[2], b[0], b[1]); }
function wimpStep(o, x0, y0, z0) {
  const hits = darkSeg(o, x0, y0, z0, (t) => t.Z > 0 && !t.rad);
  if (!hits.length || !(o.KE > 0)) return false;
  const mn = 938.92, mun = o.m * mn / (o.m + mn), boostF = W.ultra ? 1 : DKM.boost, R = W.d3 ? 1.0 : 1.4;
  for (const [, tg] of hits) {
    if (tg.dead || o.hitId === tg.id) continue;
    const A = tg.Z + tg.N, mA = nucMeV(tg.Z, tg.N), mu = o.m * mA / (o.m + mA);
    const sig = DKM.sigN * 1e16 * A * A * (mu / mun) * (mu / mun) * boostF; // Å²
    const pHit = Math.min(1, sig / (Math.PI * R * R)); W.count.wimpX = (W.count.wimpX || 0) + pHit; // (the recoils the cross section expects, for the dark-matter detector's readout, 1.39.3 item 113)
    if (rnd() >= pHit) continue;
    o.hitId = tg.id;
    const p1 = exoP4(o), p2 = p4Nuc(tg), P = p1.map((c, i) => c + p2[i]), b = P.slice(1).map(c => c / P[0]);
    const c1 = boostN(p1, b), pc = Math.hypot(...c1.slice(1)), u = rdir(), nb = b.map(c => -c);
    const q1 = boostN([c1[0], ...u.map(c => pc * c)], nb), qm = Math.hypot(...q1.slice(1));
    if (!(qm > 0)) continue;
    const k = PHYS.C / PHYS.AMU_MEV, dp = p1.slice(1).map((c, i) => (c - q1[i + 1]) * k); // (u·Å/tu, to the nucleus)
    const v0 = [tg.vx, tg.vy, tg.vz || 0], v1 = v0.map((c, i) => c + (dp[i] || 0) / tg.m);
    const dK = 0.5 * tg.m * (v1[0] * v1[0] + v1[1] * v1[1] + v1[2] * v1[2] - v0[0] * v0[0] - v0[1] * v0[1] - v0[2] * v0[2]);
    if (!(dK < o.KE)) continue;
    tg.vx = v1[0]; tg.vy = v1[1]; if (W.d3) tg.vz = v1[2]; if (typeof updateFast === 'function') updateFast(tg);
    o.KE -= dK; o.ux = q1[1] / qm; o.uy = q1[2] / qm; if (W.d3) o.uz = q1[3] / qm; exoSpeed(o);
    W.count.wimp = (W.count.wimp || 0) + 1;
    flash(tg.x, tg.y, XP.wimp.col, 2.5, 0.3);
    const el = speciesLabel(tg), sub = `${fmtE(dK)} to the nucleus; at LZ’s limit${W.ultra ? '' : ', shown 10²³ times as often'}`;
    nucEvent('reaction', tg.x, tg.y, `WIMP recoil: χ + ${el} → χ + ${el}`, [{ x: tg.x, y: tg.y, k: 'x', rd: 0.12, lbl: 'χ' }], sub, undefined, tg.z);
    log('nuc', `WIMP (hypothetical) struck ${el}: ${fmtE(dK)} recoil`);
  }
  return false;
}
function axionStep(o, x0, y0, z0, h) {
  const xm = (x0 + o.x) / 2, ym = (y0 + o.y) / 2, zm = W.d3 ? (z0 + o.z) / 2 : 0;
  const B = W.d3 ? Bfield3(xm, ym, zm, null) : Bfield(xm, ym, null);
  if (!B) return false;
  let Bp = Math.abs(B); // (the flat game's field is along z, across every path in the plane)
  if (W.d3) { const ua = o['u' + (W.Bax3 || 'z')] || 0; Bp *= Math.sqrt(Math.max(0, 1 - ua * ua)); }
  const ds = h > 0 ? o.v * h : W.d3 ? Math.hypot(o.x - x0, o.y - y0, o.z - z0) : Math.hypot(o.x - x0, o.y - y0); // (its path: straight, so v·h, also when a wall turned it back on the way, 1.39.1)
  const a0 = o.axA || 0, a1 = a0 + DKM.gAg * (W.ultra ? 1 : DKM.axBoost) * Bp * ds * DKM.axK;
  o.axA = a1;
  const P0 = Math.sin(a0) ** 2, P1 = Math.sin(a1) ** 2;
  if (!(P1 > P0) || rnd() * (1 - P0) >= P1 - P0) return false;
  const p = exoP4(o), E = p[0], pm = Math.hypot(...p.slice(1)) || 1, mom = [E, ...p.slice(1).map(c => c / pm * E)];
  exoEvent(o, [], [{ t: 'g' }], [mom], o.x, o.y, 'pair', `Axion → photon in ${fmtNum(Math.abs(B), 3)} T`, `the Primakoff effect: P = sin²(gBL/2), at CAST’s limit on g${W.ultra ? '' : ', shown with g 10¹⁷ times larger'} (hypothetical)`, o.z || 0);
  W.count.axion = (W.count.axion || 0) + 1;
  return true;
}
function sletSeg(o, x0, y0, z0) { // (free neutrons fly outside the MD grid: the few there are, checked along the path)
  const out = [], dx = o.x - x0, dy = o.y - y0, dz = W.d3 ? o.z - z0 : 0, L2 = dx * dx + dy * dy + dz * dz;
  if (!(L2 > 0)) return out;
  for (const p of W.parts) {
    if (p.dead || p.k !== NUC || p.Z !== 0 || p.N !== 1 || p.anti) continue;
    const px = p.x - x0, py = p.y - y0, pz = W.d3 ? (p.z || 0) - z0 : 0, t = (px * dx + py * dy + pz * dz) / L2;
    if (t < 0 || t >= 1) continue;
    const b = Math.hypot(px - t * dx, py - t * dy, pz - t * dz); if (b < 1) out.push([t, p, b]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
function sletStep(o, x0, y0, z0) {
  const hits = sletSeg(o, x0, y0, z0);
  for (const [, tg, b] of hits) {
    if (tg.dead) continue;
    const A = o.A || XP.slet.B, R = W.ultra ? (Math.cbrt(A) + 0.85) * FM : Math.max(R_FUS, nucDrawR(tg) + 0.05);
    if (b >= R) continue;
    const Mn = sletMass(A + 1), p1 = exoP4(o), p2 = p4Nuc(tg), P = p1.map((c, i) => c + p2[i]);
    const M = Math.sqrt(Math.max(0, P[0] * P[0] - P.slice(1).reduce((s, c) => s + c * c, 0)));
    const kg = (M * M - Mn * Mn) / (2 * M);
    if (!(kg > 0)) continue;
    const u = rdir(), nb = P.slice(1).map(c => -c / P[0]);
    const pg = boostN([kg, ...u.map(c => kg * c)], nb), ps = boostN([M - kg, ...u.map(c => -kg * c)], nb);
    const x = tg.x, y = tg.y, z = tg.z || 0, q = o.q;
    const made = exoEvent(o, [tg], [{ t: 'x', sp: 'slet', m: Mn }, { t: 'g' }], [ps, pg], x, y, 'capture', `Strangelet (A = ${A}) swallows a neutron → A = ${A + 1}`, `${fmtE(kg * MEV)} out as a γ: strange matter, if it is stable, turns what it touches into more of itself (hypothetical)`, z);
    const nx = made.xs[0]; if (nx) { nx.A = A + 1; nx.q = q; nx.lab = 'strangelet'; }
    W.count.slet = (W.count.slet || 0) + 1;
    return true;
  }
  return false;
}
function monoStep(o, x0, y0, z0, h) {
  o.zEff = DKM.monoG * o.v / PHYS.C;
  if (o.zEff > 1e-3 && o.v > 0) { if (W.d3) exoIonize3(o, x0, y0, z0); else exoIonize(o, x0, y0); }
  if (!W.d3 || !(h > 0)) return;
  const B = Bfield3(o.x, o.y, o.z, null); if (!B) return;
  const ax = W.Bax3 || 'z', mc2 = o.m * MEV, p = Math.sqrt(Math.max(0, o.KE * (o.KE + 2 * mc2)));
  const v = [o.ux * p, o.uy * p, o.uz * p], i = 'xyz'.indexOf(ax);
  v[i] += 68.5 * 0.0299792458 * B * PHYS.C * h; // (eV/c: the force g·c·B, eV/Å, over the time h)
  const pm = Math.hypot(v[0], v[1], v[2]); if (!(pm > 0)) return;
  const K1 = pm * pm / (Math.sqrt(pm * pm + mc2 * mc2) + mc2), dK = K1 - o.KE;
  o.ux = v[0] / pm; o.uy = v[1] / pm; o.uz = v[2] / pm; o.KE = K1; exoSpeed(o);
  W.ledger.bath -= dK; // (the magnet's work: outside the particles' books, as a bath)
}
/* An event between an exo and the atoms in W.parts it involves (tgs): the exo and they go, items come out with
   momenta moms (MeV, lab), the books close exactly (what is left over goes to the photons among them, or to the
   products' motion). The targets' electrons come out free (items 'e-' added by the caller). */
let _exoEvItems = null; // (what the last exoEvent made: a collider's tally, 1.15)
function exoEvent(o, tgs, items, moms, x, y, kind, text, sub, z = 0) { // (z: where in depth, 3-D, 1.25)
  if (_CC && kind) { const el = tgs.map(speciesLabel).join(' + '); text = `${_CC.pre || ''}${o.lab} + ${el} → ${summarize(items.map(ccFull).filter(it => it.t !== 'e'))}`; if (_CC.sub !== undefined) sub = _CC.sub; o.fate = `${kind} with ${el}`; } // (antimatter's mirror: its own caption, 1.39.6)
  _exoEvItems = items;
  const S = nucBegin(tgs), gh = tgs.map(ghostOf);
  for (const t of tgs) kill(t);
  o.dead = true; o.fate = o.fate || text;
  const made = spawnItems(items, moms, x, y, z);
  closeEvent(S, made, x, y, o.KE + o.m * MEV, o.m * MEV);
  if (kind) { nucEvent(kind, x, y, text, gh, sub, undefined, z); log('nuc', `${text}${sub ? ` (${sub})` : ''}`); }
  return made;
}
const randDir4 = (m, K) => { const u = rdir(), p = Math.sqrt(Math.max(0, K * (K + 2 * m))); return [m + K, ...u.map(c => p * c)]; }; // (3-D: on the sphere, 1.25)
/* A free μ⁻ slowed to a few keV: caught by the nearest atom within 4 Å. Returns true if it was. */
function muStop(o) {
  const tg = stopTarget(o, (p) => p.dead || p.k !== NUC || p.Z < 1 || p.anti || p.muB || p.mu);
  if (!tg) return false;
  const x = tg.x, y = tg.y, z = tg.z, el = speciesLabel(tg);
  if (tg.Z === 1 && tg.N <= 2) { // muonic hydrogen: the atom's electron goes free, X-rays carry off the binding
    const sp = ['muP', 'muD', 'muT'][tg.N], kT = PHYS.KB * Math.max(W.T, 20);
    const items = [item(sp), item('g'), item('g')], moms = [randDir4(XP[sp].m, 1.5 * kT / MEV), [1, ...rdir()], [1, ...rdir()]];
    for (let i = 0; i < tg.ne; i++) { items.push(item('e-')); moms.push(randDir4(PHYS.MEC2, 2 / MEV)); }
    const made = exoEvent(o, [tg], items, moms, x, y, 'capture', `Muonic atom: μ⁻ caught by ${el} → ${XP[sp].lab}`, `X-rays carry off ${fmtE(XP[sp].Eb * MEV)}: its orbit is 207 times closer than an electron’s`, z);
    const nx = made.xs[0]; if (nx) nx.cyc = o.cyc || 0;
    return true;
  }
  // a heavier atom keeps it bound
  const Eb = MU_EB(tg.Z) * MEV, S = nucBegin([tg]); // (tg: its mass now holds the muon's (atomMass), so its motion, the same speed, carries ½m_μv² more; the X-rays pay it, 1.26)
  o.dead = true; o.fate = `caught by ${el}: a muonic atom`;
  tg.muB = { m: MU_M * MEV - Eb, Eb }; tg.m = atomMass(tg); tg.im = 1 / tg.m;
  (W.muBound || (W.muBound = [])).push(tg);
  const made = { ps: [], xs: [], rays: [[item('g'), 1, ...rdir()], [item('g'), 1, ...rdir()]], lost: 0 };
  if (W.d3) made.z3 = z; // (3-D: the X-rays from its depth, 1.25)
  closeEvent(S, made, x, y, o.KE + Eb, Eb); // (the binding energy and the muon's motion leave as X-rays; the rest of its mass stays bound)
  nucEvent('capture', x, y, `Muonic atom: μ⁻ caught by ${el}`, [], `muonic X-rays, ${fmtE(Eb)} in all`, undefined, z);
  log('nuc', `Muonic atom: μ⁻ caught by ${el}; it falls to an orbit 207× closer, giving off ${fmtE(Eb)} of X-rays`);
  return true;
}
/* Muonic hydrogen meets hydrogen isotopes: the muon moves to the heavier one, or the pair fuses (dμt, dμd, tμt).
   clock: nuclear seconds this step. Returns true if o is gone. */
function muAtomTick(o, clock) {
  const N0 = XP[o.sp].N, best = stopTarget(o, (p) => p.dead || p.k !== NUC || p.Z !== 1 || ccA(p) || p.N > 2 || p.mu, 2.5); // (ccA: an antimatter one's, on antihydrogen, 1.39.6)
  if (!best) return false;
  const N1 = best.N, P = (rate) => rnd() < 1 - Math.exp(-rate * clock);
  const x = best.x, y = best.y, z = best.z, bl = speciesLabel(best);
  const P4 = add4(W.d3 ? exoP4(o) : [o.m + o.KE / MEV, ...(() => { const p = Math.sqrt(Math.max(0, o.KE / MEV * (o.KE / MEV + 2 * o.m))); return [p * o.ux, p * o.uy]; })()], p4of(best)), bx = P4[1] / P4[0], by = P4[2] / P4[0], bz = (P4[3] || 0) / P4[0], M = mass4(P4);
  const els = (n) => { const it = [], mo = []; for (let i = 0; i < n; i++) { it.push(item('e-')); mo.push(toLab(randDir4(PHYS.MEC2, 3 / MEV), bx, by, bz)); } return [it, mo]; };
  // transfer to a heavier isotope: μp + d → μd + p, μp/μd + t → μt + …
  if (N1 > N0 && P(N0 === 0 ? MU_RATES.tr_pd : MU_RATES.tr_dt)) {
    const sp = ['muP', 'muD', 'muT'][N1], [ei, em] = els(best.ne);
    const items = [item(sp), item(['p', 'd', 't'][N0])].concat(ei), vs = twoBody(M - ei.length * PHYS.MEC2 - 1e-9, XP[sp].m, massOf(items[1]), ...rdir());
    if (!vs) return false;
    const moms = vs.map(v => toLab(v, bx, by, bz)).concat(em);
    const made = exoEvent(o, [best], items, moms, x, y, null, `the muon moved to ${bl}`, undefined, z);
    if (made.xs[0]) made.xs[0].cyc = o.cyc || 0;
    log('nuc', `Muon transfer: ${o.lab} + ${bl} → ${XP[_CC ? XP[sp].cc : sp].lab} + ${(_CC ? ['p̄', 'd̄', 't̄'] : ['p', 'd', 't'])[N0]} (the heavier nucleus holds it deeper)`);
    return true;
  }
  // fusion in the muonic molecule
  const pair = [N0, N1].sort().join('');
  const ch = pair === '12' ? { rate: MU_RATES.dt, out: [['a', 'n']], stick: 0.0085, lab: 'dμt' } : pair === '11' ? { rate: MU_RATES.dd, out: [['h', 'n'], ['t', 'p']], stick: 0.12, lab: 'dμd' } : pair === '22' ? { rate: MU_RATES.tt, out: [['a', 'n', 'n']], stick: 0.14, lab: 'tμt' } : null;
  if (!ch || !P(ch.rate)) return false;
  const toks = ch.out[Math.floor(rnd() * ch.out.length)], stick = rnd() < (toks[0] === 't' ? 0.01 : ch.stick);
  const nucs = toks.map(item), [ei] = els(best.ne);
  // the muon (free, about 10 keV, or stuck to the α / ³He as it forms) and the electrons first; the nuclei share the rest
  let fixed, fixedM;
  if (stick && (toks[0] === 'a' || toks[0] === 'h')) { nucs[0] = item('muHe'); fixed = []; fixedM = []; } else { fixed = [item('mu-')]; fixedM = [randDir4(MU_M, (0.5 + rnd()) / 1000)]; } // (set free with about 10 keV, it slows within a micrometre of liquid D–T, far beyond this chamber's few nanometres: here it leaves slow, to be caught again nearby)
  let Pf = W.d3 ? [0, 0, 0, 0] : [0, 0, 0]; for (const v of fixedM) Pf = add4(Pf, v);
  const em0 = ei.map(() => randDir4(PHYS.MEC2, 3 / MEV)); for (const v of em0) Pf = add4(Pf, v);
  const Prem = neg4(M - Pf[0], Pf), Mr = mass4(Prem), rx = Prem[1] / Prem[0], ry = Prem[2] / Prem[0], rz = (Prem[3] || 0) / Prem[0];
  const vs = phaseSpace(Mr, nucs.map(massOf));
  if (!vs) return false;
  const items = nucs.concat(fixed, ei), moms = vs.map(v => toLab(toLab(v, rx, ry, rz), bx, by, bz)).concat(fixedM.map(v => toLab(v, bx, by, bz)), em0.map(v => toLab(v, bx, by, bz)));
  const cyc = (o.cyc || 0) + 1, outTxt = summarize(nucs.concat(fixed));
  const made = exoEvent(o, [best], items, moms, x, y, 'fusion', `Muon-catalysed fusion: ${ch.lab} → ${outTxt}`, `${fmtE((M - nucs.concat(fixed, ei).reduce((t, it) => t + massOf(it), 0)) * MEV)} released; this muon’s fusion no. ${cyc}${stick ? ': it stuck to the helium nucleus, and the chain ends' : ''}`, z);
  W.count.fusion++;
  for (const x2 of made.xs) if (x2.sp === 'mu-' || x2.sp === 'mu+') x2.cyc = cyc;
  return true;
}
/* Muonic hydrogen scattering elastically off hydrogen nuclei (1.12). Neutral and 200 times smaller than an atom, it
   passes through electron clouds, but a proton, deuteron or triton it comes close to throws it aside: in hydrogen
   that is how it slows to the gas's temperature. Measured: μp + p 1.49×10⁻²⁰ cm² (singlet μp), μd + d 8.0×10⁻²⁰ cm²
   (Bertin et al., Nuovo Cimento A 72, 225, 1982); μt: no measured value found, μd's is used. True reach √(σ/π): 0.0069 Å
   for μp, 0.016 Å for μd, used in the ultra-realistic mode; in normal play the reach is R_NN (0.35 Å), the reach of every
   neutral projectile meeting a nucleus here (neutrons, nucReach), 51 and 22 times the true one. Isotropic in the centre
   of mass (s-wave, as below about 1 eV), momentum and kinetic energy exactly kept (non-relativistic: eV energies). */
const MU_SCAT = { muP: 1.49e-20, muD: 8.0e-20, muT: 8.0e-20, muPb: 1.49e-20, muDb: 8.0e-20, muTb: 8.0e-20 }; // cm² (antimatter's on antihydrogen alike, CPT, 1.39.6)
function muScatReach(sp) { return W.ultra ? Math.sqrt(MU_SCAT[sp] * 1e16 / Math.PI) : R_NN; }
function muAtomScatter(o, x0, y0, z0) {
  if (W.d3) return muAtomScatter3(o, x0, y0, z0);
  if (o.dead || (o.x === x0 && o.y === y0) || !MU_SCAT[o.sp]) return false;
  const R = muScatReach(o.sp), an = !!XP[o.sp].anti, hits = segTargets(x0, y0, o.x, o.y, Math.max(R, 0.4), (t) => t.k === NUC && (W.ultra ? t.Z === 1 : t.Z >= 1) && !!t.anti === an && !t.mu && !t.rad); // (normal play: off any nucleus it passes, 1.28.1; ultra-realistic: hydrogen's, whose cross section is measured)
  for (const [, tg, b] of hits) {
    if (tg.dead || b >= R) continue;
    if (o.hitId === tg.id) continue; // (one pass, one encounter)
    o.hitId = tg.id;
    const mo = o.m / PHYS.AMU_MEV, mt = tg.m, M = mo + mt, v = Math.sqrt(2 * o.KE / mo);
    const avx = v * o.ux, avy = v * o.uy, Vx = (mo * avx + mt * tg.vx) / M, Vy = (mo * avy + mt * tg.vy) / M;
    const rx = avx - tg.vx, ry = avy - tg.vy, w = Math.hypot(rx, ry), [cx, cy] = rdir();
    const ox = Vx + cx * w * mt / M, oy = Vy + cy * w * mt / M; // (the relative speed kept, its direction new)
    setVel(tg, Vx - cx * w * mo / M, Vy - cy * w * mo / M); // (setVel: past its threshold into radiation flight at its true speed; a muonic hydrogen fired at 1 PeV threw a proton at 933c, 1.26)
    const vo = Math.hypot(ox, oy);
    o.KE = 0.5 * mo * vo * vo; if (vo > 0) { o.ux = ox / vo; o.uy = oy / vo; } exoSpeed(o);
    W.count.muScat = (W.count.muScat || 0) + 1;
    return true;
  }
  if (o.hitId && !hits.some(h => h[1].id === o.hitId)) o.hitId = 0;
  return false;
}
/* (3-D, 1.25) The same along a path in depth, isotropic on the sphere. */
function muAtomScatter3(o, x0, y0, z0) {
  if (o.dead || (o.x === x0 && o.y === y0 && o.z === z0) || !MU_SCAT[o.sp]) return false;
  const R = muScatReach(o.sp), an = !!XP[o.sp].anti, hits = segTargets3(x0, y0, z0, o.x, o.y, o.z, Math.max(R, 0.4), (t) => t.k === NUC && (W.ultra ? t.Z === 1 : t.Z >= 1) && !!t.anti === an && !t.mu && !t.rad); // (normal play: off any nucleus it passes, 1.28.1; ultra-realistic: hydrogen's, whose cross section is measured)
  for (const [, tg, b] of hits) {
    if (tg.dead || b >= R) continue;
    if (o.hitId === tg.id) continue;
    o.hitId = tg.id;
    const mo = o.m / PHYS.AMU_MEV, mt = tg.m, M = mo + mt, v = Math.sqrt(2 * o.KE / mo);
    const avx = v * o.ux, avy = v * o.uy, avz = v * o.uz, Vx = (mo * avx + mt * tg.vx) / M, Vy = (mo * avy + mt * tg.vy) / M, Vz = (mo * avz + mt * tg.vz) / M;
    const rx = avx - tg.vx, ry = avy - tg.vy, rz = avz - tg.vz, w = Math.sqrt(rx * rx + ry * ry + rz * rz), c = rdir();
    const ox = Vx + c[0] * w * mt / M, oy = Vy + c[1] * w * mt / M, oz = Vz + c[2] * w * mt / M;
    tg.vx = Vx - c[0] * w * mo / M; tg.vy = Vy - c[1] * w * mo / M; tg.vz = Vz - c[2] * w * mo / M; updateFast(tg);
    const vo = Math.sqrt(ox * ox + oy * oy + oz * oz);
    o.KE = 0.5 * mo * vo * vo; if (vo > 0) { o.ux = ox / vo; o.uy = oy / vo; o.uz = oz / vo; } exoSpeed(o);
    W.count.muScat = (W.count.muScat || 0) + 1;
    return true;
  }
  if (o.hitId && !hits.some(h => h[1].id === o.hitId)) o.hitId = 0;
  return false;
}
/* The hypothetical hadrons (1.39.6; the owner: "strangelets (and likely other hypotheticals) don't collide either"): a
   strangelet, the sexaquark and the R-hadron are made of quarks (and a gluino), so the strong force acts on them as on
   any hadron. They flew through everything. Now each turns off a nucleus it passes as a hadron does (exoElastic:
   diffraction off the nucleus as a whole, the nucleus's recoil paid exactly from the hadron's energy), at the reach
   every neutral meets a nucleus with in normal play (R_NN, 0.35 Å), and in the ultra-realistic mode at the touching
   of the two (1.2·A^⅓ fm each, the hadron's A its baryon number, at least 1), so about never; and they meet each other
   as the neutral exotic atoms do (muAtomMeet). A strangelet's neutron capture (darkStep) is as it was. The rest are
   left as they were: the weakly interacting ones (WIMP, neutralino, sterile neutrinos, axion, dark photon) pass through
   matter in nature too, and the WIMP's rare nuclear recoils were already there; the leptoquarks, Z′ and black hole
   decay at once; the magnetic monopole and millicharged particle are charges, not hadrons. */
const HYPO_HAD = new Set(['slet', 'Sx', 'Rg']);
function hypoHadHits(o, x0, y0, z0) {
  if (o.dead || o.xb || (o.x === x0 && o.y === y0 && (!W.d3 || o.z === z0))) return false;
  const A = Math.max(1, Math.abs(o.A || XP[o.sp].B || 1)), R = W.ultra ? 1.2e-5 * (Math.cbrt(A) + Math.cbrt(12)) : R_NN; // (ultra: against a carbon-sized nucleus)
  const f = (t) => t.k === NUC && t.Z >= 1 && !t.rad && !t.dead;
  const hits = W.d3 ? segTargets3(x0, y0, z0, o.x, o.y, o.z, Math.max(R, 0.4), f) : segTargets(x0, y0, o.x, o.y, Math.max(R, 0.4), f);
  for (const [, tg, b] of hits) {
    if (tg.dead || b >= R || o.hitId === tg.id) continue;
    exoElastic(o, tg); W.count.hypoScat = (W.count.hypoScat || 0) + 1;
    return true;
  }
  if (o.hitId && !hits.some(h => h[1].id === o.hitId)) o.hitId = 0;
  return false;
}
/* Muonic atoms meeting each other (1.39.6; the owner: "they also don't collide with each other"). As one meets a
   nucleus (muAtomScatter): an elastic bounce, isotropic in the centre of mass, momentum and kinetic energy exactly kept
   (eV energies, non-relativistic), at the reach every neutral meets a nucleus with in normal play (R_NN, 0.35 Å); in the
   ultra-realistic mode the reach of the larger of the two's measured cross sections on hydrogen (no μp–μp value is
   measured: a stand-in), where they would almost never meet. Paths' closest approach over the step, as exoMeet. The other
   neutral exotic atoms (antiprotonic helium, protonium, pionium, true muonium, positronium, muonium) meet each other and
   these the same way in normal play; in the ultra-realistic mode, with nothing measured for them, they do not. */
function muAtomMark() { for (const o of W.exo) if (xAtomMeets(o)) { o._mx = o.x; o._my = o.y; o._mz = W.d3 ? o.z : 0; } }
const xAtomMeets = (o) => { const d = XP[o.sp]; return HYPO_HAD.has(o.sp) || (!d.q && !!(d.atom || d.xat || d.ps || d.pn || d.muonium)); }; // (and the hypothetical hadrons, 1.39.6) // (the neutral exotic atoms: muonic hydrogen, antiprotonic helium, protonium, pionium, true muonium, positronium, muonium)
function muAtomMeet() {
  const L = []; for (const o of W.exo) if (!o.dead && !o.xb && xAtomMeets(o) && o._mx !== undefined && !(W.ultra && !MU_SCAT[o.sp])) L.push(o); // (ultra-realistic: those with a measured cross section only)
  if (L.length < 2) return 0;
  const d3 = W.d3; let n = 0;
  for (let i = 0; i < L.length; i++) {
    const a = L[i]; if (a.dead) continue;
    for (let j = i + 1; j < L.length; j++) {
      const b = L[j]; if (b.dead) continue;
      const R = W.ultra ? Math.max(muScatReach(a.sp), muScatReach(b.sp)) : R_NN;
      const rx = b._mx - a._mx, ry = b._my - a._my, rz = d3 ? b._mz - a._mz : 0;
      if (Math.abs(rx) > 30 || Math.abs(ry) > 30 || Math.abs(rz) > 30) continue;
      const dx = (b.x - b._mx) - (a.x - a._mx), dy = (b.y - b._my) - (a.y - a._my), dz = d3 ? (b.z - b._mz) - (a.z - a._mz) : 0, L2 = dx * dx + dy * dy + dz * dz;
      let t = L2 > 0 ? -(rx * dx + ry * dy + rz * dz) / L2 : 0; const closing = t > 1; t = clamp(t, 0, 1);
      if (closing || t <= 0) { if (a.mmId === b.id && t <= 0 && rx * rx + ry * ry + rz * rz > R * R) { a.mmId = 0; b.mmId = 0; } continue; }
      const ex = rx + t * dx, ey = ry + t * dy, ez = rz + t * dz;
      if (ex * ex + ey * ey + ez * ez >= R * R || (a.mmId === b.id && b.mmId === a.id)) continue;
      a.mmId = b.id; b.mmId = a.id; // (one pass, one encounter)
      const ma = a.m / PHYS.AMU_MEV, mb = b.m / PHYS.AMU_MEV, M = ma + mb, va = Math.sqrt(2 * Math.max(0, a.KE) / ma), vb = Math.sqrt(2 * Math.max(0, b.KE) / mb);
      const A = [va * a.ux, va * a.uy, d3 ? va * (a.uz || 0) : 0], B = [vb * b.ux, vb * b.uy, d3 ? vb * (b.uz || 0) : 0];
      const V = [0, 1, 2].map(k => (ma * A[k] + mb * B[k]) / M), w = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
      let c = rdir(); if (!d3) c = [c[0], c[1], 0];
      const set = (o, v) => { const s = Math.hypot(v[0], v[1], v[2]), m = o.m / PHYS.AMU_MEV; o.KE = 0.5 * m * s * s; if (s > 0) { o.ux = v[0] / s; o.uy = v[1] / s; if (d3) o.uz = v[2] / s; } exoSpeed(o); };
      set(a, [0, 1, 2].map(k => V[k] + c[k] * w * mb / M)); set(b, [0, 1, 2].map(k => V[k] - c[k] * w * ma / M));
      W.count.muScat = (W.count.muScat || 0) + 1; n++;
    }
  }
  return n;
}
/* Muons bound in heavier atoms: decay in orbit, or capture by the nucleus (μ⁻ + p → n + ν). */
function muBoundTick(dt) {
  const clock = W.decayOn ? dt * PHYS.TU_S * W.warp : 0;
  for (let i = W.muBound.length - 1; i >= 0; i--) {
    const p = W.muBound[i], B = p.muB;
    if (!B || p.dead || p.Z < 2) { // (its atom gone in some other event: the muon's remaining mass leaves with it)
      if (B) { W.ledger.escaped += B.m; W.ledger.nuc += B.m; } if (!p.dead && p.Z < 2) p.muB = null;
      W.muBound.splice(i, 1); continue;
    }
    if (!(clock > 0)) continue;
    const [lc, ld] = muRates(p.Z, p.N); // (measured mean lives, 1.26)
    if (B.zx > 1) { muOneTick(p, B, lc, ld, clock); continue; } // (one of several, 1.40.1)
    if (rnd() >= 1 - Math.exp(-(lc + ld) * clock)) continue;
    W.muBound.splice(i, 1); // (p.muB cleared below, once its event has begun with the muon in the atom's mass, 1.26)
    const x = p.x, y = p.y, z = p.z, el = speciesLabel(p), mm = B.m / MEV;
    const Z = p.Z, N = p.N, Ms = nucMeV(Z - 1, N + 1) + 8 + 12 * rnd(), Min = nucMeV(Z, N) + mm;
    const canCapture = !nuclideInfo(Z - 1, N + 1).unbound && Ms < Min;
    const an = B.sp === 'mu+', mu = an ? 'μ⁺' : 'μ⁻'; // (an antiatom's μ⁺, 1.39.6 item 124: the mirror of all below)
    if (!canCapture || rnd() < ld / (lc + ld)) { // decay in orbit
      const items = (an ? ['e+', 'nu', 'numub'] : ['e-', 'nub', 'numu']).map(item), vs = B.zx ? xaMichel(mm) : phaseSpace(mm, items.map(massOf)); // (an exotic atom of the realistic-particle switch: the electron with the Michel spectrum, 1.27)
      const S = nucBegin([p]); p.muB = null; p.m = atomMass(p); p.im = 1 / p.m; // (the atom, the muon gone from its mass: its motion's ½m_μv² goes to the neutrinos, 1.26)
      if (B.zx) { refresh(p); enforceValence(p, null); relink([p]); } // (its electrons see the whole nuclear charge again, inside the event's books, 1.27)
      const made = spawnItems(items, vs, x, y, z);
      closeEvent(S, made, x, y, B.m, B.m); W.count.decay++;
      log('nuc', `Decay in orbit: the muon in ${el} → ${an ? 'e⁺ + ν + ν̄' : 'e⁻ + ν̄ + ν'}`); nucEvent('decay', x, y, `${mu} in ${el} decays → ${an ? 'e⁺ ν ν̄' : 'e⁻ ν̄ ν'}`, [], '2.2 µs mean life', undefined, z);
      continue;
    }
    // nuclear capture: μ⁻ + p → n + ν; the nucleus, one charge down and hot, cools
    const v = twoBody(Min, Ms, 0, ...rdir()), items = [item(an ? 'numub' : 'numu')], moms = [v[1]];
    compoundDecay(Z - 1, N + 1, Ms, v[0], an, items, moms, 0);
    const ne = p.ne, S = nucBegin([p]), gh = [ghostOf(p)];
    p.muB = null; kill(p);
    const made = spawnItems(items, moms, x, y, z);
    let left = ne; for (const q of made.ps.filter(q => q.k === NUC && q.Z > 0).sort((a, b) => b.Z - a.Z)) { if (left <= 0) break; const k = Math.min(left, q.Z); q.ne = k; left -= k; refresh(q); }
    for (let k = 0; k < left && W.parts.length < MAX_PARTS; k++) { const u = rdir(), ex = u[0], ey = u[1], ez = u[2] || 0; const e = addLepton(an ? POS : ELEC, x + 0.3 * ex, y + 0.3 * ey, 0, 0, z + 0.3 * ez); setMotion(e, 2 + 5 * rnd(), ex, ey, 0, 0, ez); made.ps.push(e); } // (ez: 3-D, 1.25)
    closeEvent(S, made, x, y, B.m, B.m);
    const txt = `${mu} + ${el} → ${summarize(items)}`;
    nucEvent('capture', x, y, `Muon capture: ${txt}`, gh, an ? 'μ⁺ + p̄ → n̄ + ν̄ inside the antinucleus' : `μ⁻ + p → n + ν inside the nucleus`, undefined, z); log('nuc', `Muon capture by the ${an ? 'antinucleus' : 'nucleus'}: ${txt}`);
    tally(items, [mu, el], txt);
  }
}

/* (1.40.1, item 125) An atom holding several muons: each decays (ld) or is taken by the nucleus at its shell's share of the
   1s rate (lc/n³, its density there), one at a time; the others stay, keeping their bindings. */
function muOneTick(p, B, lc, ld, clock) {
  const mus = muList(B), rs = mus.map(u => ld + lc / (u.n * u.n * u.n)), tot = rs.reduce((a, b) => a + b, 0);
  if (rnd() >= 1 - Math.exp(-tot * clock)) return;
  let u = rnd() * tot, j = 0; for (; j < mus.length - 1; j++) { u -= rs[j]; if (u < 0) break; }
  const one = mus[j], mm = (MU_M * MEV - one.Eb) / MEV, x = p.x, y = p.y, z = p.z, el = speciesLabel(p);
  const an = B.sp === 'mu+', mu = an ? 'μ⁺' : 'μ⁻', rest = mus.filter((_, i) => i !== j);
  const Z = p.Z, N = p.N, Ms = nucMeV(Z - 1, N + 1) + 8 + 12 * rnd(), Min = nucMeV(Z, N) + mm;
  const canCapture = !nuclideInfo(Z - 1, N + 1).unbound && Ms < Min && Z - 1 - rest.length >= 1;
  if (!canCapture || rnd() < ld / rs[j]) { // decay in orbit; the others stay
    const items = (an ? ['e+', 'nu', 'numub'] : ['e-', 'nub', 'numu']).map(item), vs = xaMichel(mm);
    const S = nucBegin([p]); muSum(B, rest); p.m = atomMass(p); p.im = 1 / p.m; refresh(p); enforceValence(p, null); relink([p]);
    const made = spawnItems(items, vs, x, y, z);
    closeEvent(S, made, x, y, mm * MEV, mm * MEV); W.count.decay++;
    log('nuc', `Decay in orbit: a muon in ${el} (one of ${mus.length}) → ${an ? 'e⁺ + ν + ν̄' : 'e⁻ + ν̄ + ν'}`); nucEvent('decay', x, y, `${mu} in ${el} decays → ${an ? 'e⁺ ν ν̄' : 'e⁻ ν̄ ν'}`, [], `one of its ${mus.length} muons; ${rest.length} left`, undefined, z);
    return;
  }
  // nuclear capture by one of them: the nucleus one charge down, hot; the rest go with the heaviest piece (muCarry)
  const v = twoBody(Min, Ms, 0, ...rdir()), items = [item(an ? 'numub' : 'numu')], moms = [v[1]];
  compoundDecay(Z - 1, N + 1, Ms, v[0], an, items, moms, 0);
  const ne = p.ne, S = nucBegin([p]), gh = [ghostOf(p)];
  const keep = { muB: muSum(Object.assign({}, B, { lines: B.lines, aug: B.aug }), rest) };
  const i0 = W.muBound.indexOf(p); if (i0 >= 0) W.muBound.splice(i0, 1);
  p.muB = null; kill(p);
  const made = spawnItems(items, moms, x, y, z);
  let left = ne; for (const q of made.ps.filter(q => q.k === NUC && q.Z > 0).sort((a, b) => b.Z - a.Z)) { if (left <= 0) break; const k = Math.min(left, q.Z); q.ne = k; left -= k; refresh(q); }
  for (let k = 0; k < left && W.parts.length < MAX_PARTS; k++) { const u2 = rdir(), ex = u2[0], ey = u2[1], ez = u2[2] || 0, e = addLepton(an ? POS : ELEC, x + 0.3 * ex, y + 0.3 * ey, 0, 0, z + 0.3 * ez); setMotion(e, 2 + 5 * rnd(), ex, ey, 0, 0, ez); made.ps.push(e); }
  const dmu = muCarry([keep], made.ps);
  closeEvent(S, made, x, y, mm * MEV + dmu, mm * MEV + dmu);
  nucEvent('capture', x, y, `Muon capture: ${mu} + ${el} → ${summarize(items)}`, gh, `one of its ${mus.length} muons taken by the nucleus; ${rest.length} go with it`, undefined, z);
  log('nuc', `Muon capture: one of ${mus.length} muons in ${el} taken by the nucleus; ${summarize(items)}`);
  tally(items, [mu, el], `${mu} + ${el} → ${summarize(items)}`);
}

/* ---- Realistic particles 1: exotic atoms as real atoms (1.27, Experimental: Settings → Experimental → Realistic
   particles → Exotic atoms; approved by the owner, 2026-11-05). Off (RP.exo false), nothing here runs and every setup is
   as before, bit for bit. On:
   - Capture (xaStep, xaTarget). A μ⁻, π⁻ or K⁻ slowed in matter is no longer caught at 2 keV but goes on slowing by
     ionizing (exoIonize) until its kinetic energy is about that of the atoms' outer electrons (XA_CAP, 30 eV), and is
     then caught by an atom within 1.5 Å, each with a chance in proportion to its Z (Fermi and Teller's Z law, Phys. Rev.
     72, 399, 1947). It takes the place of an electron, which leaves with the particle's energy and its binding in the
     first orbit (n₀ = √(m* / mₑ), m* the reduced mass: 14 for a muon, 16 for a pion, 30 for a kaon or an antiproton).
   - The cascade (xaCascade). It falls through the circular orbits n → n − 1, each giving off its energy as an Auger
     electron while the atom has electrons to give and the radiative rate is below XA_AUG (the upper cascade), else as an
     X-ray (the lower one): radiative rate of the hydrogen-like 2p → 1s, 6.27×10⁸ s⁻¹ × Z⁴ m* / mₑ, scaled as n⁻⁵ up the
     circular orbits (Bethe and Salpeter). Levels from Bohr's formula with the reduced mass; a muon's 1s from the measured
     2p → 1s line (XA_KA: the nucleus's size lowers it, muonic lead 5.90 MeV against a point nucleus's 14.2 MeV). The
     cascade takes about 10⁻¹³ s: at once here. Its books are exact: the X-rays carry their line energies exactly, the
     electrons set free take what is left (xaClose).
   - Its end: a muon stays in its 1s orbit and decays (the Michel spectrum, xaMichel) or is captured by the nucleus, at
     the measured rates (muBoundTick, MU_TAU); a pion or kaon is absorbed from its last orbit (XA_NABS) by the existing
     absorption (hStop: the star, or π⁻p → π⁰n / γn; kStop: Λ or Σ and pions, now and then a hypernucleus); an
     antiproton annihilates (engine.js nuclearAnnihilation; in 3-D too since 1.29).
   - To the outside a muonic atom is an atom of charge Z − 1 (p.muB.zx: engine.js zChem): its electrons see the nucleus
     and the muon together, so muonic carbon takes boron's table entries (valence, bond energies and lengths, size,
     electronegativity, ionization energies). Muonic hydrogen (μp, μd, μt) stays an unstable particle in W.exo, neutral
     and 200 times smaller than an atom, so it passes through atoms; next to a heavier atom its muon moves over to it
     (xaTransfer, μp + Z → μZ + p), at the measured rate.
   The atom is an ordinary atom of the store with p.muB (as since 0.51), so Select, Erase, Inspect, copy, saves and undo
   take it; muB carries what it is (sp), its orbit (n), the lines given off and the Auger electrons. */
const RP = { exo: false }; // (the realistic-particle switches, set from Settings: ui.js applySettings)
const XA_SPS = new Set(['mu-', 'pi-', 'K-', 'mu+', 'pi+', 'K+', 'Sig-', 'Xi-', 'Omg-', 'Sigb+', 'Xib+', 'Omgb+']), XA_CAP = 30, XA_R = 1.5, XA_AUG = 1e12, XA_QMAX = 2, XA_ME = 0.51099895;
const xaMass = (sp) => (sp === 'pbar' ? PHYS.MP * PHYS.AMU_MEV : XP[sp].m);
const XA_NAME = { 'mu-': 'Muonic', 'pi-': 'Pionic', 'K-': 'Kaonic', pbar: 'Antiprotonic', 'mu+': 'Antimuonic', 'pi+': 'Pionic', 'K+': 'Kaonic', 'Sig-': 'Σ-hyperonic', 'Xi-': 'Ξ-hyperonic', 'Omg-': 'Ω-hyperonic', 'Sigb+': 'Σ̄-hyperonic', 'Xib+': 'Ξ̄-hyperonic', 'Omgb+': 'Ω̄-hyperonic' }, XA_LAB = { 'mu-': 'μ⁻', 'pi-': 'π⁻', 'K-': 'K⁻', pbar: 'p̄', 'mu+': 'μ⁺', 'pi+': 'π⁺', 'K+': 'K⁺', 'Sig-': 'Σ⁻', 'Xi-': 'Ξ⁻', 'Omg-': 'Ω⁻', 'Sigb+': 'Σ̄⁺', 'Xib+': 'Ξ̄⁺', 'Omgb+': 'Ω̄⁺' };
/* (1.39.6, item 124) A μ⁺, π⁺ or K⁺ slowed in antimatter is caught by an antiatom as its antiparticle is by an atom (CPT:
   the same levels, cascade and rates): XA_CC names the matter particle whose tables it takes. */
const XA_CC = { 'mu+': 'mu-', 'pi+': 'pi-', 'K+': 'K-', 'Sigb+': 'Sig-', 'Xib+': 'Xi-', 'Omgb+': 'Omg-' }, xaSq = (sp) => XA_CC[sp] || sp;
function xaMred(sp, Z, N) { const m = xaMass(sp), M = nucMeV(Z, N); return m * M / (m + M); }
function xaBohr(sp, Z, N, n) { return PHYS.RY * (xaMred(sp, Z, N) / XA_ME) * Z * Z / (n * n); } // (eV)
/* Muonic 2p → 1s lines measured (keV; the 2p fine-structure pair at its 2 : 1 mean, lead 5,962.8 and 5,778.1): C, O, Al,
   Si, Ca, Fe, Pb, from the muonic X-ray compilations (Engfer et al., At. Data Nucl. Data Tables 14, 509, 1974; Fricke
   et al., 60, 177, 1995), values as I know them (no network here: worth a check). Between them the ratio to Bohr's value
   is interpolated in Z; hydrogen's line is Bohr's (1.898 keV for μp). */
const XA_KA = [[6, 12, 75.25], [8, 16, 133.53], [13, 27, 346.8], [14, 28, 400.2], [20, 40, 783.66], [26, 56, 1255.8], [82, 208, 5901]]; // (1.27 bug 17: Al, Si, Ca, Fe from ENSDF's muon-capture datasets (Measday et al., Phys. Rev. C 73, 2006; 76, 2007): 346.828, 400.177, 783.659, Fe 2p½ 1253.06 / 2p3/2 1257.19 → 1255.8; Ca and Fe were 783.9 and 1255; ²⁰⁸Pb 5963.8 / 5778.9 (Engfer 1974) → 5902.2; C and O not checked)
const _xaKr = [[1, 1]].concat(XA_KA.map(([Z, A, k]) => [Z, k * 1e3 / (0.75 * xaBohr('mu-', Z, A - Z, 1))]));
function xaKaRatio(Z) {
  const R = _xaKr; if (Z <= 1) return 1;
  for (let i = 1; i < R.length; i++) if (Z <= R[i][0]) { const [z0, r0] = R[i - 1], [z1, r1] = R[i]; return r0 + (r1 - r0) * (Z - z0) / (z1 - z0); }
  const [z0, r0] = R[R.length - 2], [z1, r1] = R[R.length - 1]; return Math.max(0.3, r1 + (r1 - r0) * (Z - z1) / (z1 - z0));
}
/* An orbit's binding (eV): Bohr's with the reduced mass; a muon's 1s from the measured 2p → 1s line above 2p's. */
function xaLevel(sp, Z, N, n) { return sp === 'mu-' && n === 1 ? xaBohr(sp, Z, N, 2) + 0.75 * xaKaRatio(Z) * xaBohr(sp, Z, N, 1) : xaBohr(sp, Z, N, n); }
const xaN0 = (sp, Z, N) => Math.max(2, Math.round(Math.sqrt(xaMred(sp, Z, N) / XA_ME)));
/* The orbit a hadron is absorbed from: where the strong interaction overtakes the X-rays, rounded from the last lines
   measured in pionic, kaonic and antiprotonic atoms (Batty, Friedman and Gal, Phys. Rep. 287, 385, 1997; protonium
   annihilates from 2p 99 times in 100, its 2p width 38 meV against 0.4 meV for the 2p → 1s X-ray). */
const XA_NABS = { 'mu-': () => 1, 'pi-': (Z) => (Z <= 11 ? 1 : Z <= 35 ? 2 : Z <= 83 ? 3 : 4), 'K-': (Z) => (Z === 1 ? 1 : Z <= 8 ? 2 : Z <= 20 ? 3 : Z <= 40 ? 4 : Z <= 60 ? 5 : Z <= 75 ? 6 : 7), pbar: (Z) => (Z === 1 ? 2 : Z <= 8 ? 3 : Z <= 20 ? 4 : Z <= 40 ? 6 : Z <= 60 ? 8 : 9)  };
/* (1.40.1, item 125) Σ⁻, Ξ⁻ and Ω⁻ atoms: Σ⁻'s last X-ray lines (Batty, Friedman and Gal 1997, as I know them: carbon and
   oxygen 4 → 3, magnesium to silicon 5 → 4, lead 10 → 9) fall where the antiproton's do, nearly its mass; Ξ⁻ (only a few
   lines measured, in emulsion) and Ω⁻ (none) from the same reach, their orbits as wide at n·√(m/m_p̄): not measured. */
XA_NABS['Sig-'] = (Z) => XA_NABS.pbar(Z); XA_NABS['Xi-'] = (Z) => Math.round(1.06 * XA_NABS.pbar(Z)); XA_NABS['Omg-'] = (Z) => Math.round(1.2 * XA_NABS.pbar(Z));
/* The atom that catches a slow negative particle: one within XA_R, by Z (Fermi–Teller), in a fixed order. */
function xaTarget(o) {
  const c = []; let wsum = 0;
  const an = !!XA_CC[o.sp], mu = xaSq(o.sp) === 'mu-', skip = (p) => p.dead || p.k !== NUC || p.Z < 1 || !!p.anti !== an || (p.muB && !(mu && muRoom(p, o.sp))) || p.mu || p.rad; // (a positive one: antiatoms only, 1.39.6; an atom holding muons takes more, 1.40.1)
  const take = (p, r2) => { if (skip(p) || !(r2 < XA_R * XA_R)) return; c.push(p); wsum += xaW(p); };
  if (W.d3) nearby(o.x, o.y, XA_R, (p, dx, dy, r2) => take(p, r2), o.z); else nearby(o.x, o.y, XA_R, (p) => take(p, (p.x - o.x) ** 2 + (p.y - o.y) ** 2));
  if (!c.length) return null;
  c.sort((a, b) => a.id - b.id);
  let u = rnd() * wsum; for (const p of c) { u -= xaW(p); if (u < 0) return p; }
  return c[c.length - 1];
}
/* (1.27, item 30) An atom's odds of catching the particle: its Z (Fermi–Teller), except hydrogen bound in a molecule,
   which catches far fewer than its Z gives: the particle is caught by the molecule as a whole, mostly by the heavier
   atoms' electrons, and only now and then on a hydrogen (the "large mesomolecule" model, Ponomarev 1973). Measured
   shares of a molecule's captures that end on its hydrogens (π⁻ capture, the best measured; μ⁻ is caught alike), from
   memory, worth a check: H₂O 0.4% (Z law 20%), CH₄ 1.7% (40%), other hydrocarbons 1.2% (C₂H₆ to C₆H₁₄ about 1–1.4%;
   Krumshtein et al. 1968, Petrukhin and Prokoshkin, Horváth). Each hydrogen's weight is set so its molecule's share is
   that; other molecules with hydrogen, H₂ and free hydrogen keep Fermi–Teller's Z. */
const XA_HSH = { water: 0.004, methane: 0.017, hc: 0.012 };
function xaW(p) {
  if (p.Z !== 1 || !linked(p)) return p.Z;
  const m = molecule(p); let nH = 0, nC = 0, nO = 0, zH = 0;
  for (const a of m) { if (a.Z === 1) nH++; else { zH += a.Z; if (a.Z === 6) nC++; else if (a.Z === 8) nO++; } }
  const k = nO === 1 && nC === 0 && nH === 2 && m.length === 3 ? 'water' : nC > 0 && nC + nH === m.length ? (nC === 1 && nH === 4 ? 'methane' : 'hc') : null;
  if (!k) return p.Z;
  const W1 = XA_HSH[k]; return W1 * zH / (nH * (1 - W1));
}
/* moveExos: a μ⁻, π⁻ or K⁻ with the switch on. Returns true if it was caught (or, a hadron whose atom formed, absorbed). */
function xaStep(o) {
  if (o.xaDone && XA_CC[o.sp]) { const tg = W.parts.find(p => p.id === o.xaDone && !p.dead); return tg ? xaAbsorbCC(o, tg) : false; } // (antimatter's: tried again on its antiatom, 1.39.6)
  if (o.xaDone) return o.sp === 'K-' ? kStop(o) : o.sp === 'pi-' ? hStop(o) : false; // (its atom made, its absorption failed once: tried again as before)
  if (!(o.KE < XA_CAP) && !o._xq) return false;
  const tg = xaTarget(o);
  if (!tg) return false;
  // (1.40.1, item 125) Pulled in by its charge: what decides is its energy, motion and pull together (o.U, every charge
  // around it). An atom with electrons takes it below XA_CAP, one of them carrying the rest away (Auger). A bare nucleus
  // has no electron to give it to: it keeps it only if it is already bound to it alone (a third body, another particle
  // or an electron near them, took the energy), or, very rarely, by giving it off as light (xaRadCap); otherwise it
  // swings past.
  const E = o.KE + (o._xq ? o.U || 0 : 0);
  if (tg.ne === 0) {
    if (o.KE + xqPairU(o, tg) < 0) return xaCatch(o, tg);
    const n = xaRadCap(o, tg); return n ? xaCatch(o, tg, n) : false;
  }
  if (!(E < XA_CAP)) return false;
  return xaCatch(o, tg);
}
/* Its pull by tg alone (eV): the two-body binding the bare-nucleus rule asks for. */
function xqPairU(o, tg) { if (!o._xq || !tg.q) return 0; const [dx, dy, dz] = xqDelta(o, tg), r2 = dx * dx + dy * dy + dz * dz; return r2 < RC * RC ? xqV(o.q, tg.q, r2, xqS(tg)) : 0; }
/* Radiative capture by a bare nucleus: Kramers's cross section summed over the orbits it can land in, σₙ = (32π/3√3)
   α³a₀²·Iₙ²/(n·E·(E + Iₙ)), Iₙ the orbit's binding, a₀ and the energies taken at the particle's reduced mass (a₀ shorter
   by m_e/m, so the area by its square: for a 10 eV μ⁻ at O⁸⁺ 1.1×10⁻²² cm², far too small to
   see: about one pass in seven million through XA_R). Its chance this step: σ·v·h over the volume XA_R holds. Returns the orbit it lands in, or 0. */
function xaRadCap(o, tg) {
  const sq = xaSq(o.sp), Z = tg.Z, N = tg.N, E = Math.max(o.KE, 0.01), h = o._h || W.dt || 0.01;
  const mr = xaMred(sq, Z, N), a2 = 2.105e-22 * 1e16 * (XA_ME / mr) ** 2; // (Å²)
  const sg = []; let tot = 0;
  for (let n = 1; n <= 60; n++) { const In = xaLevel(sq, Z, N, n), v = a2 * In * In / (n * E * (E + In)); sg.push(v); tot += v; }
  const P = tot * Math.max(o.v, 1e-9) * h / (4 / 3 * Math.PI * XA_R ** 3);
  if (!(rnd() < P)) return 0;
  let u = rnd() * tot; for (let n = 1; n <= 60; n++) { u -= sg[n - 1]; if (u < 0) return n; }
  return 60;
}
/* (1.40.1, item 125) Several muons in one atom. They fill shells as electrons do, two in 1s, eight in n = 2, eighteen in
   n = 3, each seeing the nucleus less the muons inside it and part of those beside it (Slater's 0.30 in 1s, 0.35 above:
   the screening constants of electrons, the same law at the muons' scale); an atom takes them while the charge its
   electrons see stays at least 1 (the chemistry needs an element) and the atom's own charge does not go below −1. */
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const MU_SH = (k) => (k < 2 ? 1 : k < 10 ? 2 : k < 28 ? 3 : 4), MU_IN = [0, 0, 2, 10, 28];
function muZk(Z, k) { const n = MU_SH(k), b = MU_IN[n]; return Z - b - (n === 1 ? 0.30 : 0.35) * (k - b); }
function muLevelK(sq, Z, N, k) { const n = MU_SH(k), f = muZk(Z, k) / Z; return xaLevel(sq, Z, N, n) * f * f; } // (the k-th muon's binding in its shell, eV)
const muCount = (p) => (p.muB ? p.muB.zx || 1 : 0);
function muRoom(p, sp) {
  const B = p.muB; if (!B || !B.zx || (B.sp || 'mu-') !== sp) return false;
  const k = B.zx, qm = p.anti ? -p.q : p.q; // (the atom's charge, in matter's sign)
  return p.Z - (k + 1) >= 1 && qm - 1 >= -1 && k + 1 < 60;
}
/* The muons' record from a list of them ({ Eb, n, n0 }, innermost first): their masses less their bindings, the charge
   they screen, the innermost orbit. */
function muSum(B, mus) {
  B.mus = mus; B.zx = mus.length; B.Eb = 0; B.m = 0; B.n = 99;
  for (const u of mus) { B.Eb += u.Eb; B.m += MU_M * MEV - u.Eb; B.n = Math.min(B.n, u.n); }
  return B;
}
const muList = (B) => (B.mus && B.mus.length ? B.mus : [{ Eb: B.Eb, n: B.n || 1, n0: B.n0 || 0 }]);
/* The cascade from orbit n0 down to n1 in the atom tg (already in an event's books): the capture's own electron first (the
   particle's energy K0 and its binding in n0), then each n → n − 1. Electrons set free go to eOut; returns the X-ray lines
   ({ E eV, a: from n, b: to n; a = 0 the capture itself }) and the count of Auger electrons. The atom is left at most
   XA_QMAX positive: in a liquid or solid its holes fill from its neighbours within femtoseconds, which the game does not
   follow, so past that the upper cascade radiates. */
function xaCascade(tg, sp, Z, N, n0, n1, K0, eOut, noCap, debt = 0, zf = 1) { // (zf: the screened charge's (Z_eff/Z)², a second or later muon's, 1.40.1) // (debt: what the atom's electrons lost in binding when the muon came inside them, eV: paid from the upper cascade first)
  const mr = xaMred(sp, Z, N), lines = [], lev = (n) => xaLevel(sp, Z, N, n) * zf;
  let aug = 0;
  const pay = (e) => { const t = Math.min(debt, e); debt -= t; return e - t; };
  const rad = (n) => 6.268e8 * Z ** 4 * zf * zf * (mr / XA_ME) * Math.pow(2 / n, 5);
  const auger = (dE) => {
    if (tg.dead || tg.ne <= 0 || tg.q + 1 > XA_QMAX) return false;
    const c = ionizationCost(tg); if (!(dE > c + 0.05)) return false;
    const e = ejectElectron(tg, dE - c); if (!e) return false;
    eOut.push(e); aug++; return true;
  };
  if (!noCap) { const Ec = pay(K0 + lev(n0)); if (Ec > 0 && !auger(Ec)) lines.push({ E: Ec, a: 0, b: n0 }); }
  for (let n = n0; n > n1; n--) { const dE = pay(lev(n - 1) - lev(n)); if (!(dE > 0) || (rad(n) < XA_AUG && auger(dE))) continue; lines.push({ E: dE, a: n, b: n - 1 }); }
  return { lines, aug };
}
/* Close an exotic atom's books as closeEvent does, with the X-ray lines at their own energies: what the books leave beyond
   them goes to the recipients (the Auger electrons; after a muon transfer, the proton and the atom), or, with none, to
   one more soft photon (lines.rest). Then the lines are sent off. */
function xaClose(S, made, x, y, z, Ein, mIn, lines, recips) {
  if (made.lost) W.ledger.escaped += made.lost;
  let mX = 0, EX = 0; for (const o of made.xs) { mX += o.m * MEV; EX += o.m * MEV + o.KE; }
  const Qm = nucMassLoss(S); W.ledger.nuc += Qm + mIn - mX;
  const Qrel = Qm - EX + Ein;
  let X = 0; for (const l of lines) X += l.E;
  const tol = 1e-9 * Math.max(1, X), rs = (recips || []).filter(q => q && !q.dead);
  let left = nucLeft(S, Qrel) - X;
  for (let k = 0; k < 4 && Math.abs(left) > tol && rs.length; k++) {
    if (rs.length > 1) shareKE(rs, left);
    else { const q = rs[0], K = keOf(q); if (!(K > 0) || !(K + left > 0)) break; if (q.rad) { q.KE = K + left; radSpeed(q); q.vx = q.sp * q.ux; q.vy = q.sp * q.uy; } else { const f = Math.sqrt((K + left) / K); if (W.d3) { q.vx *= f; q.vy *= f; q.vz *= f; updateFast(q); } else setVel(q, q.vx * f, q.vy * f); } }
    left = nucLeft(S, Qrel) - X;
  }
  if (left < -tol) { for (const l of lines.slice().sort((a, b) => a.E - b.E)) { const t = Math.min(l.E, -left); l.E -= t; left += t; if (left >= 0) break; } } // (more given than there was: the softest lines give it back)
  if (left > tol) lines.push({ E: left, a: -1, b: -1, rest: true });
  for (const l of lines) { if (!(l.E > 0)) continue; const u = rdir(); if (W.d3) emitPhoton(x, y, l.E, u[0], u[1], { z, uz: u[2] }); else emitPhoton(x, y, l.E, u[0], u[1]); }
}
const xaLines = (L, k = 3) => L.filter(l => l.a > 0 && !l.rest).sort((a, b) => b.E - a.E).slice(0, k).map(l => `${fmtE(l.E)} (${l.a}→${l.b})`).join(', ');
/* A π⁺ or K⁺ absorbed by the antinucleus tg (1.39.6, item 124): the matter absorption (hStop, kStop) run as a π⁻ or K⁻ on a
   nucleus, with every particle made its antiparticle (_CC: spawnItems, exoEvent's caption). */
function xaAbsorbCC(o, tg) {
  const sp = o.sp, sq = xaSq(sp);
  if (sq === sp) return sq === 'K-' ? kStop(o, tg) : hStop(o, tg);
  return ccRun(o, () => (sq === 'K-' ? kStop(o, tg) : hStop(o, tg)), { sub: `absorbed by the antinucleus: the mirror image (every particle its antiparticle) of a ${sq === 'K-' ? 'K⁻' : 'π⁻'} absorbed by a nucleus` });
}
/* A slow μ⁻, π⁻ or K⁻ caught by tg; or (1.39.6) a μ⁺, π⁺ or K⁺ by an antiatom, the same with the levels of its mirror sq. */
function xaCatch(o, tg, nRad) { // (nRad: radiative capture straight into that orbit, 1.40.1)
  const sp = o.sp, sq = xaSq(sp), Z = tg.Z, N = tg.N, x = tg.x, y = tg.y, z = tg.z, el = speciesLabel(tg);
  if (sq === 'mu-' && Z === 1 && N <= 2) return xaCatchH(o, tg);
  const k = sq === 'mu-' ? muCount(tg) : 0, n1 = sq === 'mu-' ? MU_SH(k) : XA_NABS[sq](Z), zf = k ? (muZk(Z, k) / Z) ** 2 : 1, B1 = k ? muLevelK(sq, Z, N, k) : xaLevel(sq, Z, N, n1);
  const n0 = Math.max(n1 + 1, nRad || xaN0(sq, Z, N)), K0 = o.KE + (o._xq ? o.U || 0 : 0); // (its pull's energy goes into its cascade with its motion, 1.40.1)
  xqTake(o);
  const S = nucBegin([tg]);
  let R = 0;
  if (sq === 'mu-') { // (the muon stays: the atom's mass holds it, its electrons see Z − 1; an antiatom's μ⁺ alike, its positrons)
    o.dead = true; o.fate = k ? `caught by ${el}: its ${ordinal(k + 1)} muon` : `caught by ${el}: a muonic atom`;
    const I0 = internalE(tg);
    if (!k) { tg.muB = muSum({ sp, n0 }, [{ Eb: B1, n: n1, n0 }]); (W.muBound || (W.muBound = [])).push(tg); }
    else muSum(tg.muB, tg.muB.mus.concat([{ Eb: B1, n: n1, n0 }]));
    tg.m = atomMass(tg); tg.im = 1 / tg.m;
    refresh(tg); enforceValence(tg, null); relink([tg]);
    R = Math.max(0, internalE(tg) - I0); // (its electrons less bound by the screened charge: paid by the upper cascade)
  }
  const made = { ps: [], xs: [], rays: [], lost: 0 };
  const cas = xaCascade(tg, sq, Z, N, n0, n1, K0, made.ps, false, R, zf);
  xaClose(S, made, x, y, z, K0 + B1, B1, cas.lines, made.ps);
  W.count.xatom = (W.count.xatom || 0) + 1;
  const name = XA_NAME[sp], sub = `cascade n = ${n0} → ${n1}: X-rays ${xaLines(cas.lines) || 'none'}${cas.aug ? `; ${cas.aug} Auger electron${cas.aug > 1 ? 's' : ''}` : ''}`;
  const what = k ? `a ${ordinal(k + 1)} ${XA_LAB[sp]} caught by ${el}` : `${XA_LAB[sp]} caught by ${el}`;
  nucEvent('capture', x, y, `${name} atom: ${what}`, [], sub, undefined, z);
  log('nuc', `${name} atom: ${what} into orbit n = ${n0}${nRad ? ' (radiative capture, its binding given off as light)' : ''}; ${sub}`);
  if (sq === 'mu-') { const ls = cas.lines.filter(l => l.a > 0 && !l.rest).map(l => [+l.E.toPrecision(6), l.a, l.b]); tg.muB.lines = k ? (tg.muB.lines || []).concat(ls) : ls; tg.muB.aug = (k ? tg.muB.aug || 0 : 0) + cas.aug; return true; }
  // a pion or kaon: absorbed by the nucleus from orbit n1, its binding there already given off (its mass is less by it)
  o.KE = 0; o.m -= B1 / MEV; exoSpeed(o); o.xaDone = tg.id; o.x = x; o.y = y; if (W.d3) o.z = z;
  if (!xaAbsorbCC(o, tg)) return true; // (no consistent outcome this time: it waits, at rest, and is tried again)
  return true;
}
/* A μ⁻ caught by hydrogen: muonic hydrogen (μp, μd, μt; W.exo as before), its cascade's lines given off (the atom's one
   electron leaves at the capture, so the rest is X-rays: 2p → 1s 1.898 keV for μp). */
function xaCatchH(o, tg) {
  const an = !!tg.anti, sp = (an ? ['muPb', 'muDb', 'muTb'] : ['muP', 'muD', 'muT'])[tg.N], N = tg.N, x = tg.x, y = tg.y, z = tg.z, el = speciesLabel(tg), n0 = xaN0('mu-', 1, N), kT = PHYS.KB * Math.max(W.T, 20);
  const S = nucBegin([tg]), es = [];
  const K0 = o.KE + (o._xq ? o.U || 0 : 0); xqTake(o); // (1.40.1)
  const cas = xaCascade(tg, 'mu-', 1, N, n0, 1, K0, es);
  kill(tg); o.dead = true; o.fate = `caught by ${el}: ${XP[sp].lab}`;
  const made = spawnItems([item(sp)], [randDir4(XP[sp].m, 1.5 * kT / MEV)], x, y, z);
  for (const e of es) made.ps.push(e);
  if (made.xs[0]) { made.xs[0].cyc = o.cyc || 0; made.xs[0].xaL = cas.lines.filter(l => l.a > 0).map(l => [+l.E.toPrecision(6), l.a, l.b]); }
  xaClose(S, made, x, y, z, K0 + o.m * MEV, o.m * MEV, cas.lines, es.length ? es : made.xs.length ? [] : made.ps);
  W.count.xatom = (W.count.xatom || 0) + 1;
  const sub = `cascade n = ${n0} → 1: X-rays ${xaLines(cas.lines)}`;
  const mu = an ? 'μ⁺' : 'μ⁻', nm = an ? 'Antimuonic antiatom' : 'Muonic atom';
  nucEvent('capture', x, y, `${nm}: ${mu} caught by ${el} → ${XP[sp].lab}`, [], sub, undefined, z);
  log('nuc', `${nm}: ${mu} caught by ${el} → ${XP[sp].lab}; ${sub}`);
  return true;
}
/* Muonic hydrogen next to a heavier atom (within 2.5 Å, as muAtomTick takes a neighbour in liquid hydrogen): its muon moves
   over, μp + Z → μZ + p, into the orbit of μZ just bound more deeply than μp's 1s, and cascades down there; the proton
   and the atom fly apart with the difference. Rates at liquid hydrogen's density (s⁻¹): nitrogen 3.4×10¹⁰ and oxygen
   8.5×10¹⁰, measured with thermal μp in hydrogen gas mixtures at PSI (late 1990s; values as I know them); other elements
   scaled from oxygen's as Z (Gershtein's estimate, up to 1.5×10¹¹), helium's very slow (about 10⁸). */
const XA_TR = { 2: 1e8, 6: 8.9e10, 7: 3.4e10, 8: 8.5e10 }; // (1.27 bug 17: carbon measured, 8.9 ± 0.5 ± 0.6 ×10¹⁰ s⁻¹ at 300 K in H₂/CH₄, liquid-hydrogen density (FAMU, Mocchiutti et al., Phys. Lett. A 557, 130867, 2025, Table 2); it was scaled from oxygen's, 6.4×10¹⁰)
const xaTrRate = (Z) => XA_TR[Z] || Math.min(1.5e11, 8.5e10 * Z / 8);
function xaTransfer(o, clock) {
  const tg = stopTarget(o, (p) => p.dead || p.k !== NUC || p.Z < 2 || ccA(p) || p.muB || p.mu, 2.5);
  if (!tg || !(rnd() < 1 - Math.exp(-xaTrRate(tg.Z) * clock))) return false;
  const Z = tg.Z, N = tg.N, Nh = XP[o.sp].N, Bh = XP[o.sp].Eb * MEV, x = tg.x, y = tg.y, z = tg.z, el = speciesLabel(tg), hl = o.lab || XP[o.sp].lab;
  const B1 = xaLevel('mu-', Z, N, 1), P = exoP4(o), mN = nucMeV(1, Nh), pp = pmag(P);
  const S = nucBegin([tg]), I0 = internalE(tg);
  o.dead = true; o.fate = `its muon moved to ${el}`;
  tg.muB = { m: MU_M * MEV - B1, Eb: B1, sp: _CC ? 'mu+' : 'mu-', n: 1, zx: 1, n0: 1, from: hl }; tg.m = atomMass(tg); tg.im = 1 / tg.m; // (an antiatom's μ⁺ in the mirror, 1.39.6)
  refresh(tg); enforceValence(tg, null); relink([tg]);
  const R = Math.max(0, internalE(tg) - I0); // (its electrons less bound once the muon is inside them)
  let nt = 1; for (let n = 1; n < 80 && xaLevel('mu-', Z, N, n) > Bh + R; n++) nt = n; // (the highest orbit the transfer can reach and still pay for that)
  tg.muB.n0 = nt;
  (W.muBound || (W.muBound = [])).push(tg);
  muClear(o); // (where the bare nucleus will be, clear of the atoms, as for muonium)
  const made = spawnItems([{ t: 'A', Z: 1, N: Nh, anti: false }], [[Math.sqrt(mN * mN + pp * pp), ...P.slice(1)]], o.x, o.y, o.z || 0); // (the bare nucleus left, with the muonic hydrogen's momentum)
  const es = [], cas = xaCascade(tg, 'mu-', Z, N, nt, 1, 0, es, true);
  const Ein = o.KE + o.m * MEV - tg.muB.m, rec = made.ps.length ? [made.ps[0], tg] : es;
  xaClose(S, { ps: made.ps.concat(es), xs: [], rays: [], lost: made.lost }, x, y, z, Ein, Ein - o.KE, cas.lines, rec);
  tg.muB.lines = cas.lines.filter(l => l.a > 0 && !l.rest).map(l => [+l.E.toPrecision(6), l.a, l.b]); tg.muB.aug = cas.aug;
  W.count.xatom = (W.count.xatom || 0) + 1; W.count.muXfer = (W.count.muXfer || 0) + 1;
  const sub = `into n = ${nt}, cascade to 1s: X-rays ${xaLines(cas.lines)}`;
  const nh = (_CC ? ['p̄', 'd̄', 't̄'] : ['p', 'd', 't'])[Nh], mz = _CC ? `μ⁺${barSym(ELEMENTS[Z].sym)}` : `μ${ELEMENTS[Z].sym}`; // (the mirror's labels, 1.39.6)
  nucEvent('capture', x, y, `Muon transfer: ${hl} + ${el} → ${mz} + ${nh}`, [{ x: o.x, y: o.y, k: 'x', rd: 0.15, lbl: hl }], sub, undefined, z);
  log('nuc', `Muon transfer: ${hl} + ${el} → ${_CC ? 'antimuonic anti' : 'muonic '}${ELEMENTS[Z].name.toLowerCase()} + ${nh}; ${sub}`);
  return true;
}
/* A bound muon's decay in orbit with the electron's Michel spectrum (x²(3 − 2x), x = E/E_max) in the muon's frame, the
   two neutrinos sharing the rest isotropically in their own frame: four-momenta [e, ν̄, ν] in the atom's frame (mm: the
   bound muon's mass, MeV, so the end point is lowered by its binding, as for a bound muon). The spectrum's distortion
   by the nucleus's field (heavy atoms) is left out. */
function xaMichel(mm) {
  const me = XA_ME, Wm = (mm * mm + me * me) / (2 * mm), x0 = me / Wm;
  let x = 1; for (let k = 0; k < 200; k++) { const t = x0 + (1 - x0) * rnd(); if (rnd() < t * t * (3 - 2 * t)) { x = t; break; } }
  const Ee = x * Wm, pe = Math.sqrt(Math.max(0, Ee * Ee - me * me)), u = rdir();
  const e = W.d3 ? [Ee, pe * u[0], pe * u[1], pe * u[2]] : [Ee, pe * u[0], pe * u[1]], R = neg4(mm - Ee, e), M = mass4(R);
  const vv = twoBody(M, 0, 0, ...rdir()), b = vel4(R);
  return [e, toLab(vv[0], ...b), toLab(vv[1], ...b)];
}
/* Inspect's words for an exotic atom's state (ui.js). */
function xaInfo(p) {
  const B = p.muB; if (!B) return null;
  const [lc, ld] = muRates(p.Z, p.N), tau = 1 / (lc + ld);
  return { name: 'muonic', n: B.n || 1, Eb: B.Eb, tau, cap: lc / (lc + ld), lines: B.lines || null, aug: B.aug || 0, zx: !!B.zx, n0: B.n0 || 0, from: B.from || '' };
}

/* ---- Realistic particles 2: positronium (1.27, Experimental: Settings → Experimental → Realistic particles →
   Positronium; approved by the owner, 2026-11-05). Off (RP.ps false), no positronium is made and every setup is as
   before, bit for bit. On:
   - Forming (psFromAtom, psFromFree). A positron takes an electron and becomes positronium, Ps (e⁺e⁻, bound by 6.803 eV,
     half hydrogen's, its orbit twice hydrogen's). From an atom or molecule it touches (evLepton) in the Ore gap: its
     energy E between I − 6.8 eV and I, I the electron's binding there (ionizationCost: 13.6 eV for H, 12.6 for water,
     3.6 for Cl⁻). Below I − 6.8 Ps can't form (the pair would be bound less than the electron was); above I ionization
     competes; outside the gap the positron annihilates on contact as before. From a free electron (the two within
     0.3 Å, evAnnihFree): a pair with less than 6.8 eV of its own energy to spare forms Ps, a photon taking the
     difference (the spur: the electrons a positron's own track set free); faster pairs annihilate as before. Either
     way the books are exact (nucBegin, closeEvent): Ps gets what is left.
   - Spin. Para-Ps (the singlet, 1 in 4) lives 125.14 ps (7990.9 µs⁻¹, Al-Ramadhan & Gidley, PRL 72, 1632, 1994) and
     gives 2 γ of 511 keV back to back; ortho-Ps (the triplet, 3 in 4) lives 142.05 ns in vacuum (7.0404 µs⁻¹,
     Vallery, Zitzewitz & Gidley, PRL 90, 203402, 2003) and gives 3 γ sharing 1,022 keV in a plane, their energies
     drawn from the Ore–Powell matrix element (Phys. Rev. 75, 1696, 1949), each continuous up to 511 keV (psDecay).
   - In matter (psMatter). Pick-off: o-Ps's positron annihilates (2 γ) with an electron of the molecules around it, at
     a rate in proportion to the electron density within 5 Å, scaled so liquid water gives water's measured o-Ps life,
     1.80 ns (positron annihilation lifetime spectroscopy at room temperature); the flat game's water is its own
     reference (0.85 e/Å² measured in the water setup), the 3-D one real water's 0.334 e/Å³. Spin conversion: O₂, whose
     two unpaired electrons exchange spin with the Ps's, turns o-Ps into p-Ps (and back, three times as often, by the
     states' counts) at n·σ·v, σ = 1.5×10⁻¹⁹ cm² (the thermal o-Ps–O₂ conversion cross section measured in O₂ gas, as I
     know it: no network here, worth a check); its local density is counted as the electrons are.
   - What it can't make real: Ps passes through atoms (in nature its electron's repulsion holds it in a bubble about
     3 Å across; the pick-off rate stands for that), keeps the energy it was made with (no thermalizing collisions),
     reacts with nothing (no PsH, no oxidation by O₂; other radicals don't convert it), and has one mass for both spin
     states (they differ by 0.84 meV). At the game's timescale 142 ns is forever: an o-Ps in vacuum outlives any
     run unless decay is sped up (Lab → Decay speed); 125 ps is about 12,300 tu.
   Ps is an unstable particle in W.exo (pPs, oPs), so Select, Erase, Inspect, saves and undo take it as they take a muon. */
const PS_B = PHYS.RY / 2, PS_M = 2 * PHYS.ME * PHYS.AMU_MEV - PS_B / MEV; // (binding eV: μ = mₑ/2; mass MeV)
const PS_TAU_W = 1.80e-9, PS_R = 5, PS_RHO = { 2: 0.85, 3: 0.334 }, PS_SIGC = 1.16e-19, PS_NW = 3.34e22; // (1.27 bug 17: σ from Shinohara et al., Phys. Rev. A 64, 042702, 2001 (arXiv:physics/0011054), elastic spin conversion (1.16 ± 0.01)×10⁻¹⁹ cm²; it had 1.5×10⁻¹⁹; water's 1.80 ns agrees with Eldrup's 1.86 ns (Risø-R-254, 1971) and ~1.85 ns since) (o-Ps in water s; sampling radius Å; water's electron density; σ cm²; water molecules cm⁻³)
const PS_LPO = 1 / PS_TAU_W - 1 / 1.4205e-7; // (the pick-off rate in water, s⁻¹)
RP.ps = false; RP.mu = false; // (Experimental → Realistic particles: positronium, muonium as hydrogen; ui.js applySettings)
/* Protonium seen (1.28.3, the owner: a proton and an antiproton "visibly circling and spiralling in before the flash").
   With Realistic particles → Exotic atoms, a slow p̄ meeting a hydrogen atom was caught, cascaded and annihilated in one
   event. Now it is caught as protonium (Pn, an unstable particle in W.exo: Grab, Inspect, saves as the others): the
   atom's electron goes free, the rest (its motion relative to the atom, the binding) leaves as a photon, the books
   closed exactly (nucBegin/closeEvent); the pair, n ≈ 30 and about hydrogen's size there (n²·a₀·mₑ/μ = 0.52 Å), goes
   round on its way down for PN_T of simulated time (1 ps: the cascade's time in a liquid; in a gas it is longer), drawn
   shrinking level by level (exoAtomPic); then it is a p̄ and a p again, at rest together, and nuclearAnnihilation
   works out the cascade's X-ray lines and the mesons as before. Deterministic: simulated time, not the watching clock. */
const PN_T = 1e-12 / PHYS.TU_S, PN_M = 2 * nucMeV(1, 0);
XP.Pn = { lab: 'p̄p', m: PN_M, q: 0, tau: 1e30, col: [235, 130, 255], cc: 'Pn', pn: true, dec: [[1, ['g', 'g']]] };
function pnForm(anti, mat) {
  const x = 0.5 * (anti.x + mat.x), y = 0.5 * (anti.y + mat.y), z = W.d3 ? 0.5 * ((anti.z || 0) + (mat.z || 0)) : 0;
  const P = add4(p4of(anti), p4of(mat)), pp = Math.hypot(P[1], P[2], W.d3 ? P[3] || 0 : 0), el = speciesLabel(mat);
  const n0 = xaN0('pbar', 1, 0), mPn = PN_M - xaLevel('pbar', 1, 0, n0) / MEV; // (its mass: the pair's, less its binding at n₀, 13.9 eV, which frees the atom's electron)
  const items = [{ t: 'x', sp: 'Pn', m: mPn }, item('g')], moms = [W.d3 ? [Math.sqrt(mPn * mPn + pp * pp), P[1], P[2], P[3] || 0] : [Math.sqrt(mPn * mPn + pp * pp), P[1], P[2]], [1, ...rdir()]];
  for (let i = 0; i < mat.ne; i++) { items.push(item('e-')); moms.push(randDir4(PHYS.MEC2, 0.05 / MEV)); }
  const partners = []; for (const n of [anti, mat]) for (const bd of n.bonds) partners.push(other(bd, n));
  const S = nucBegin([anti, mat]), gh = [anti, mat].map(ghostOf);
  kill(anti); kill(mat); relink(partners.filter(q => !q.dead));
  const made = spawnItems(items, moms, x, y, z); if (W.d3) made.z3 = z;
  closeEvent(S, made, x, y, 0, 0);
  const o = made.xs[0];
  if (o) { o.pnT0 = W.t; o.pnN0 = n0; o.pnN1 = XA_NABS.pbar(1); }
  W.count.pn = (W.count.pn || 0) + 1;
  nucEvent('capture', x, y, `Protonium: p̄ caught by ${el} → p̄p`, gh, `into the orbit n = ${o ? o.pnN0 : '≈30'}, about an atom’s size; it spirals in, then annihilates`, undefined, z);
  log('nuc', `Protonium: p̄ caught by ${el}; the pair goes round each other, n = ${o ? o.pnN0 : '≈30'}, falling inward before it annihilates`);
}
/* Its time is up: the cascade's X-ray lines from n₀ down to n₁ (nothing left to shake out: the atom's electron went at
   the capture), then the annihilation of what is left, mesons as nuclearAnnihilation makes them (mesonBurst). Its rest
   mass comes back from the nuclear ledger, where it was kept while it flew, as the exo-particle decays do. */
function pnAnnih(o) {
  const x = o.x, y = o.y, z = W.d3 ? o.z || 0 : 0, n0 = o.pnN0 || xaN0('pbar', 1, 0), n1 = o.pnN1 || XA_NABS.pbar(1), gh = [ghostOf(o)];
  let E = o.m * MEV + o.KE; W.ledger.nuc += o.m * MEV;
  const vx = o.v * o.ux, vy = o.v * o.uy, vz = W.d3 ? o.v * (o.uz || 0) : 0;
  o.dead = true; o.fate = 'annihilated: p̄ + p → mesons';
  const lines = [];
  for (let n = n0; n > n1; n--) { const dE = xaLevel('pbar', 1, 0, n - 1) - xaLevel('pbar', 1, 0, n); if (dE > 0 && dE < E) { lines.push({ E: dE, a: n, b: n - 1 }); E -= dE; const u = rdir(); if (W.d3) emitPhoton(x, y, dE, u[0], u[1], { z, uz: u[2] }); else emitPhoton(x, y, dE, u[0], u[1]); } }
  const ms = W.d3 ? mesonBurst(x, y, E, vx, vy, 0, z, vz) : mesonBurst(x, y, E, vx, vy, 0);
  W.count.annih++; W.count.xatom = (W.count.xatom || 0) + 1;
  const what = ms.length ? summarize(ms) : 'γ rays';
  nucEvent('annih', x, y, `Protonium: p̄ + p → ${what}`, gh, `${fmtE(E)}; its fall n = ${n0} → ${n1}, X-rays ${xaLines(lines, 2) || 'none'}`, undefined, z);
  log('nuc', `Protonium (p̄p) annihilates from n = ${n1}: ${what} (${fmtE(E)}), after X-rays ${xaLines(lines, 3) || 'none'}`);
  tally(ms, [], `Annihilation: p̄ + p → ${what}`);
}
/* (1.29 item 59; Experimental → Realistic particles → Hydrated electrons, RP.aq) The hydrated electron, e⁻(aq). A free
   electron in liquid water that has slowed below 1 eV, with water round it (three or more water oxygens within 3.5 Å)
   and no cation within 3 Å, settles into a cavity the water's dipoles make round it: e⁻(aq), bound by about 1.7 eV
   (EAQ.E; its absorption band peaks at 720 nm, 1.72 eV). It is then a slow particle with the measured properties, as
   PERF-NOTES 1.27 bug 8 planned: it moves by diffusion (D = 4.9×10⁻⁵ cm²/s) with a drift toward the ions round it, their
   pull screened by water (ε = 80: the Onsager way), and meets a cation within its reaction radius (2.5 Å: the
   measured 2.3×10¹⁰ M⁻¹s⁻¹ with H₃O⁺ is 2.1 Å at the summed diffusion) where it is handed back as a free electron at
   rest beside it, and the game's own capture takes it from there. Light near its band (σ 7×10⁻¹⁷ cm² at the peak) is
   absorbed and warms the water round it; above its vertical binding (3.6 eV) it sets the electron free. Books: its mass
   is the electron's less EAQ.E (kept in the nuclear ledger while it lives, as for every unstable particle); forming it
   releases EAQ.E plus the electron's kinetic and potential energy as heat in the water; handing it back takes them
   from the hand-back's heat. Its own pull on the ions is not in the forces (it is no MD particle): left for later. */
const EAQ = { E: 1.7, D: 4.9e-5 * 1e16 * PHYS.TU_S, R: 2.5, Rw: 3.5, peak: 1.72, w: 0.36, sig: 0.7, vbe: 3.6 }; // (D in Å²/tu; w: the band's Gaussian width, eV; sig: Å² at the peak)
XP.eaq = { lab: 'e⁻(aq)', m: PHYS.MEC2 - EAQ.E / MEV, q: -1, tau: 1e30, col: [110, 185, 255], cc: 'eaq', aq: true, dec: [[1, ['e-']]] };
RP.aq = false;
const isWaterO = (p) => p.Z === 8 && p.bonds.length === 2 && p.bonds.every(b => other(b, p).Z === 1 && other(b, p).bonds.length === 1) && p.q === 0;
/* A slow free electron in water becomes e⁻(aq), if the books allow (the heat it releases is positive). */
function eaqForm() {
  const d3 = W.d3;
  for (const e of W.parts) {
    if (e.dead || e.k !== ELEC || e.rad || e.fast || (e.aqNo && W.t < e.aqNo) || W.exo.length >= MAX_EXO) continue;
    if (keOf(e) > 1) continue;
    let nw = 0, cat = false, w = null, wd = 1e9;
    for (const p of W.parts) {
      if (p.dead || p.k !== NUC || p.Z === 0) continue;
      const mi = minImg(p.x - e.x, p.y - e.y, d3 ? p.z - e.z : 0), dx = mi[0], dy = mi[1], dz = d3 ? mi[2] : 0, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > EAQ.Rw * EAQ.Rw) continue;
      if (p.q > 0 && d2 < 9) { cat = true; break; }
      if (isWaterO(p)) { nw++; if (d2 < wd) { wd = d2; w = p; } }
    }
    if (cat || nw < 3) continue;
    const E0 = regionE(new Set([e])), heat = E0 - restE(e) + EAQ.E;
    if (!(heat > 0)) continue;
    const x = e.x, y = e.y, z = d3 ? e.z : 0, m = (restE(e) - EAQ.E) / MEV; // (its mass from the electron's own rest energy, so the books close to the last digit)
    kill(e);
    const o = d3 ? addExo('eaq', x, y, 0, 1, 0, m, z, 0) : addExo('eaq', x, y, 0, 1, 0, m);
    W.ledger.nuc += restE(e) - o.m * MEV; // (the electron's rest energy out, e⁻(aq)'s kept while it lives)
    dumpHeat(heat, w, other(w.bonds[0], w));
    W.count.eaq = (W.count.eaq || 0) + 1;
    if (W.count.eaq <= 3 || W.count.eaq % 50 === 0) log('chem', `Hydrated electron: a slow e⁻ settles among ${nw} waters → e⁻(aq) (bound ${fmtE(EAQ.E)}; ${fmtE(heat)} warms the water)`);
  }
}
/* e⁻(aq) handed back as a free electron at (x, y, z) with kinetic energy K along u, the books closed by heat at the
   water atom w (or nothing done if they cannot close). */
function eaqFree(o, x, y, z, K, u, Ein, w) {
  const d3 = W.d3, e = addLepton(ELEC, x, y, 0, 0, d3 ? z : 0);
  if (K > 0) setMotion(e, K, u[0], u[1], 0, 0, d3 ? u[2] : 0);
  const E1 = regionE(new Set([e])), heat = o.m * MEV + o.KE + Ein - E1;
  if (!(heat >= 0)) { kill(e); return null; }
  o.dead = true; o.fate = 'handed back as a free electron'; W.ledger.nuc += o.m * MEV - restE(e);
  e.aqNo = W.t + 30; // (not hydrated again at once: 0.3 ps)
  if (heat > 0) { if (w) dumpHeat(heat, w, w.bonds.length ? other(w.bonds[0], w) : w); else W.ledger.bath += heat; }
  return e;
}
/* Each step: every e⁻(aq) diffuses, drifting toward the ions in reach (screened by water); one within reach of a
   cation is handed back beside it. */
function eaqTick(dt) {
  if (RP.aq) eaqForm();
  const d3 = W.d3, kT = PHYS.KB * Math.max(W.T, 1), sd = Math.sqrt(2 * EAQ.D * dt), mob = EAQ.D / kT * dt;
  const hw = W.box.w / 2, hh = W.box.h / 2, hd = d3 ? W.box.d / 2 : 0;
  for (const o of W.exo) {
    if (o.dead || o.sp !== 'eaq') continue;
    let fx = 0, fy = 0, fz = 0, cat = null, cd = 1e9, w = null, wd = 1e9;
    for (const p of W.parts) {
      if (p.dead || p.k !== NUC || p.Z === 0) continue;
      const mi = minImg(p.x - o.x, p.y - o.y, d3 ? p.z - o.z : 0), dx = mi[0], dy = mi[1], dz = d3 ? mi[2] : 0, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 144) continue;
      const r = Math.sqrt(d2) || 1e-3;
      if (p.q !== 0) { const f = PHYS.KE * p.q / (80 * d2) / r; fx += f * dx; fy += f * dy; fz += f * dz; if (p.q > 0 && r < cd) { cd = r; cat = p; } } // (toward a cation, away from an anion; −e × the field)
      else if (p.Z === 8 && d2 < wd) { wd = d2; w = p; }
    }
    if (cat && cd < EAQ.R) {
      const r = cd, ux = (o.x - cat.x) / r, uy = (o.y - cat.y) / r, uz = d3 ? (o.z - cat.z) / r : 0, k = 0.8; // (beside it, 0.8 Å toward where it came from)
      if (eaqFree(o, cat.x + k * ux, cat.y + k * uy, d3 ? cat.z + k * uz : 0, 0, [1, 0, 0], 0, w || cat)) { W.count.eaqR = (W.count.eaqR || 0) + 1; if (W.count.eaqR <= 3) log('chem', `e⁻(aq) meets ${speciesLabel(cat)}: handed back as a free electron beside it`); continue; }
    }
    o.x += mob * fx + sd * gauss(); o.y += mob * fy + sd * gauss(); if (d3) o.z += mob * fz + sd * gauss();
    if (W.wall === 'wrap') { if (Math.abs(o.x) > hw) o.x -= Math.sign(o.x) * 2 * hw; if (Math.abs(o.y) > hh) o.y -= Math.sign(o.y) * 2 * hh; if (d3 && Math.abs(o.z) > hd) o.z -= Math.sign(o.z) * 2 * hd; }
    else { o.x = clamp(o.x, -hw, hw); o.y = clamp(o.y, -hh, hh); if (d3) o.z = clamp(o.z, -hd, hd); }
  }
}
/* Light meets e⁻(aq) (rayInteract, rayInteract3): the chance of its band (a Gaussian about 1.72 eV) at E. */
function eaqAbsorbP(E) { const u = (E - EAQ.peak) / EAQ.w; return E > 0.9 && E < 6 ? Math.min(0.95, EAQ.sig / 1.2 * Math.exp(-0.5 * u * u)) : 0; }
function eaqAbsorb(o, E, ux, uy, uz) {
  if (o.dead) return;
  let w = null, wd = 1e9; for (const p of W.parts) { if (p.dead || p.k !== NUC || p.Z !== 8) continue; const d2 = (p.x - o.x) ** 2 + (p.y - o.y) ** 2 + (W.d3 ? (p.z - o.z) ** 2 : 0); if (d2 < wd) { wd = d2; w = p; } }
  if (E > EAQ.vbe && eaqFree(o, o.x, o.y, o.z || 0, E - EAQ.vbe, [ux, uy, uz || 0], E, w)) { log('em', `e⁻(aq) takes a ${fmtE(E)} photon and is set free (bound ${fmtE(EAQ.vbe)} vertically)`); return; }
  if (w) dumpHeat(E, w, w.bonds.length ? other(w.bonds[0], w) : w); else W.ledger.bath += E; // (to its p state and back: the light warms the water)
  W.count.photons++;
}
/* (1.39.3 item 118) More exotic atoms. Pionium (π⁺π⁻, DIRAC at CERN: 3.15 fs, to π⁰π⁰; bound by 1.86 keV). True muonium
   (μ⁺μ⁻, predicted by QED, not yet seen: para 0.602 ps to γγ, ortho 1.81 ps to e⁺e⁻; bound by 1.41 keV). Antiprotonic
   helium (p̄He⁺, ASACUSA: about 3% of antiprotons stopped in helium are caught in states living microseconds; it ends as
   the p̄ meets a nucleon of the α: pions and the three left, pheDecay). */
XP.A2pi = { lab: 'π⁺π⁻', xat: true, m: 2 * 139.57039 - 1.86e-3, q: 0, B: 0, tau: 3.15e-15, col: [255, 200, 120], cc: 'A2pi', dec: [[1, ['pi0', 'pi0']]] };
XP.TMp = { lab: 'p-μμ', xat: true, m: 2 * 105.6583755 - 1.41e-3, q: 0, B: 0, tau: 6.02e-13, col: [130, 220, 255], cc: 'TMp', unseen: true, dec: [[1, ['g', 'g']]] };
XP.TMo = { lab: 'o-μμ', xat: true, m: 2 * 105.6583755 - 1.41e-3, q: 0, B: 0, tau: 1.81e-12, col: [110, 200, 255], cc: 'TMo', unseen: true, dec: [[1, ['e+', 'e-']]] };
XP.pHe = { lab: 'p̄He⁺', xat: true, m: 938.27208816 + nucMeV(2, 2) + 0.51099895 - 1.0e-4, q: 0, B: 3, tau: 3e-6, col: [235, 150, 255], cc: 'pHe', bsm: 'phe', dec: [[1, ['t', 'pi+', 'pi-', 'pi0']]] };
XP.pPs = { lab: 'p-Ps', m: PS_M, q: 0, tau: 1.2514e-10, col: [255, 170, 235], cc: 'pPs', ps: true, dec: [[1, ['g', 'g']]] };
XP.oPs = { lab: 'o-Ps', m: PS_M, q: 0, tau: 1.4205e-7, col: [235, 140, 255], cc: 'oPs', ps: true, dec: [[1, ['g', 'g', 'g']]] };
/* A new Ps at (x, y, z) moving along (ux, uy, uz), para 1 in 4. Its energy comes from closeEvent. */
function psMake(x, y, z, ux, uy, uz) {
  const sp = rnd() < 0.25 ? 'pPs' : 'oPs';
  return W.d3 ? addExo(sp, x, y, 0, ux, uy, undefined, z, uz) : addExo(sp, x, y, 0, ux, uy);
}
const psDir = (px, py, pz) => { const L = Math.hypot(px, py, W.d3 ? pz : 0); return L > 0 ? [px / L, py / L, W.d3 ? pz / L : 0] : (() => { const u = rdir(); return [u[0], u[1], u[2] || 0]; })(); };
/* A positron (or an electron at antimatter) touching atom A with Erel of motion: Ps in the Ore gap. True if made. */
function psFromAtom(L, A, Erel) {
  if (L.dead || A.dead || A.ne <= 0 || A.muB) return false;
  const I = ionizationCost(A), Eas = Erel + pairPE(L, A); // (its energy apart from the pull between them: at an ion the contact energy holds the well's depth)
  if (!(Eas > I - PS_B) || !(Eas < I)) return false;
  // (on trial: the electron taken, the positron's charge off, measured; the remainder is what Ps would carry)
  const set = setOf(molecule(A)), T = new Set(set); T.add(L);
  const h = holeAtom(A), tgt = h.bonds.length ? molIE(h) : 0, mol = [...set], Em0 = tgt ? molOwnE(mol) : 0; // (the molecule's hole atom gives the electron, at the measured energy: as ejectElectron, 1.27 bug 2)
  const E0 = regionE(T), sn = snapshot(set), q0 = L.q;
  h.ne--; refresh(h); enforceValence(h, null); holeEq(h, tgt, mol, Em0); relink([h]); L.q = 0;
  const avail = E0 - regionE(set) - PS_M * MEV; // (what Ps would carry: all before, less what stays and its rest energy)
  L.q = q0; restoreSnap(sn);
  if (!(avail > 0.01)) return false;
  const x = L.x, y = L.y, z = L.z || 0, who = speciesLabel(A), u = psDir(L.m * L.vx + PHYS.ME * A.vx, L.m * L.vy + PHYS.ME * A.vy, L.m * (L.vz || 0) + PHYS.ME * (A.vz || 0));
  const S = nucBegin([L, A]);
  kill(L); h.ne--; refresh(h); enforceValence(h, null); holeEq(h, tgt, mol, Em0); relink([h]);
  const o = psMake(x, y, z, u[0], u[1], u[2]);
  closeEvent(S, { ps: [], xs: [o], rays: [], lost: 0 }, x, y, 0, 0);
  psNote(o, `${L.k === POS ? 'e⁺' : 'e⁻'} + ${who} → ${o.lab} + ${speciesLabel(A)}`, `in the Ore gap (${fmtE(I - PS_B)}–${fmtE(I)}): it took an electron bound by ${fmtE(I)}`, z);
  return true;
}
/* A free positron and electron within 0.3 Å: Ps if they have less than its binding to spare; a photon takes the rest. */
function psFromFree(a, b) {
  if (a.dead || b.dead) return false;
  const T = new Set([a, b]), M = a.m + b.m, px = a.m * a.vx + b.m * b.vx, py = a.m * a.vy + b.m * b.vy, pz = a.m * (a.vz || 0) + b.m * (b.vz || 0);
  if (a.rad || b.rad) return false;
  const Kcm = 0.5 * (px * px + py * py + (W.d3 ? pz * pz : 0)) / M, Eg = regionE(T) - PS_M * MEV - Kcm;
  if (!(Eg > 0.01 && Eg < 2 * PS_B)) return false;
  const x = 0.5 * (a.x + b.x), y = 0.5 * (a.y + b.y), z = 0.5 * ((a.z || 0) + (b.z || 0)), u = psDir(px, py, pz);
  const S = nucBegin([a, b]);
  kill(a); kill(b);
  const o = psMake(x, y, z, u[0], u[1], u[2]), d = rdir();
  o.KE = Kcm; exoSpeed(o);
  const made = { ps: [], xs: [o], rays: [[item('g'), 1, d[0], d[1], d[2] || 0]], lost: 0 };
  if (W.d3) made.z3 = z;
  closeEvent(S, made, x, y, 0, 0);
  psNote(o, `e⁺ + e⁻ → ${o.lab} + γ`, `a free electron caught: the photon carries ${fmtE(Eg)}`, z);
  return true;
}
/* (1.30, item 66) An electron and a positron in radiation flight going the same way side by side: that flight has no
   forces between its particles, so they flew on together for ever (the owner's pair: 0.99999c, 0.42 Å apart). In their
   own frame they are a slow pair: their energy there is the invariant mass's kinetic part, √s − 2mc², plus the pull
   between them at their separation in that frame (along the motion γ times what the lab sees). Below zero they are
   bound: positronium flying on at their speed (the Positronium switch on; its clock runs γ times slow), a photon ahead
   taking the rest, energy and momentum both kept (the photon forward: E_γ = (s − M²)(E + P)/2s); with the switch off they
   annihilate there as a bound pair does (two γ, boosted). Pairs that are not bound fly on as before (their pull, weak by
   1/γ² in the lab, is left out). The flat game only: 3-D's fast leptons are stepped and feel each other. */
function coMovingPairs(fl) {
  const L = []; for (const p of fl) if (!p.dead && (p.k === ELEC || p.k === POS) && p.rad && !p.beam && !p.caught) L.push(p);
  if (L.length < 2 || L.length > 400) return;
  const m = ME_C2;
  for (let i = 0; i < L.length; i++) {
    const a = L[i]; if (a.dead) continue;
    for (let j = i + 1; j < L.length; j++) {
      const b = L[j]; if (b.dead || a.dead || a.k === b.k) continue;
      const rx = b.x - a.x, ry = b.y - a.y; if (Math.abs(rx) > 4 || Math.abs(ry) > 4) continue;
      const dot = a.ux * b.ux + a.uy * b.uy; if (!(dot > 0.9)) continue;
      const pa = Math.sqrt(a.KE * a.KE + 2 * a.KE * m), pb = Math.sqrt(b.KE * b.KE + 2 * b.KE * m), Ea = a.KE + m, Eb = b.KE + m;
      // the invariant mass without cancelling: s = 2m² + 2(EaEb − papb) + 2papb(1 − cos θ)
      const th = Math.atan2(Math.abs(a.ux * b.uy - a.uy * b.ux), dot), one = 2 * Math.sin(th / 2) ** 2;
      const s2 = 2 * m * m + 2 * (m * m * (pa * pa + pb * pb) + m ** 4) / (Ea * Eb + pa * pb) + 2 * pa * pb * one, Wm = Math.sqrt(s2);
      const E = Ea + Eb, Px = pa * a.ux + pb * b.ux, Py = pa * a.uy + pb * b.uy, P = Math.hypot(Px, Py), g = E / Wm;
      const ux = Px / P, uy = Py / P, rpar = rx * ux + ry * uy, rper = rx * -uy + ry * ux, rcm = Math.hypot(rper, g * rpar);
      const Ecm = (Wm - 2 * m) - PHYS.KE / Math.max(rcm, 0.05);
      if (!(Ecm < 0)) continue;
      const x = 0.5 * (a.x + b.x), y = 0.5 * (a.y + b.y);
      W.count.coPair = (W.count.coPair || 0) + 1;
      if (!(typeof RP !== 'undefined' && RP.ps)) { annihilateInFlight(a, b, x, y); log('nuc', `A fast e⁺e⁻ pair flying together (γ = ${fmtNum(g, 3)}, ${fmtNum(rcm, 2)} Å apart in its own frame) was bound, ${fmtE(-Ecm)} below free: it annihilated (Positronium switch off)`); break; }
      const M = PS_M * MEV, Eg = (s2 - M * M) * (E + P) / (2 * s2), KEps = E - Eg - M;
      if (!(KEps > 0) || !(Eg > 0)) continue;
      const S = nucBegin([a, b]);
      kill(a); kill(b);
      const o = psMake(x, y, 0, ux, uy); o.KE = KEps; exoSpeed(o);
      closeEvent(S, { ps: [], xs: [o], rays: [[item('g'), 1, ux, uy, 0]], lost: 0 }, x, y, 0, 0);
      psNote(o, `e⁺ + e⁻ flying together → ${o.lab} + γ`, `bound in their own frame (${fmtE(-Ecm)} below free, ${fmtNum(rcm, 2)} Å apart there); flying at γ = ${fmtNum(o.gam, 4)}, its clock ${fmtNum(o.gam, 3)}× slow`, 0);
      break;
    }
  }
}
function psNote(o, txt, sub, z) {
  W.count.react++;
  nucEvent('capture', o.x, o.y, `Positronium: ${txt}`, [], sub, undefined, z);
  log('nuc', `Positronium: ${txt} (${o.sp === 'pPs' ? 'para, spins opposite: 2γ in 125 ps' : 'ortho, spins parallel: 3γ in 142 ns in vacuum, sooner in matter'})`);
}
/* What surrounds a Ps: electrons and O₂ molecules within PS_R, as densities against liquid water's. */
function psEnv(o) {
  let ne = 0, nO2 = 0;
  nearby(o.x, o.y, PS_R, (p) => {
    if (p.k === NUC) { if (p.Z > 0) ne += p.ne; if (p.Z === 8 && !p.muB && p.q === 0 && p.bonds.length === 1) { const q = other(p.bonds[0], p); if (q.Z === 8 && q.bonds.length === 1 && !q.muB && q.q === 0) nO2 += 0.5; } }
    else if (p.k === ELEC) ne++;
  }, o.z);
  const V = W.d3 ? 4 / 3 * Math.PI * PS_R ** 3 : Math.PI * PS_R * PS_R, ref = PS_RHO[W.d3 ? 3 : 2];
  return { e: ne / V / ref, o2: nO2 / V / (ref / 10) }; // (electron density over water's; O₂ number density over water's molecules)
}
/* Its rates here (s⁻¹, in its own time): pick-off, and spin conversion away from its state. */
function psRates(o, cached) {
  let env = cached && o.psE && Math.abs(o.x - o.psE.x) + Math.abs(o.y - o.psE.y) + Math.abs((o.z || 0) - o.psE.z) < 1 && W.step - o.psE.s < 8 ? o.psE : null; // (its surroundings looked at again once it has moved an ångström, or every 8 steps: the look costs ~25 µs in 3-D)
  if (!env) { env = psEnv(o); if (cached) { env.x = o.x; env.y = o.y; env.z = o.z || 0; env.s = W.step; o.psE = env; } }
  const v = o.v * 1e-8 / PHYS.TU_S, conv = env.o2 * PS_NW * PS_SIGC * v;
  return { po: PS_LPO * env.e, conv: o.sp === 'oPs' ? conv : 3 * conv, env };
}
/* Each step of a Ps (clock: lab seconds of the decay clock): pick-off or conversion. True if it is gone. */
function psMatter(o, clock) {
  const r = psRates(o, true), lt = r.po + r.conv, dt = clock / o.gam;
  if (!(lt > 0) || !(rnd() < 1 - Math.exp(-lt * dt))) return false;
  if (rnd() * lt < r.conv) { // (spin exchange with O₂: the other state; same mass, nothing to book)
    const was = o.lab; o.sp = o.sp === 'oPs' ? 'pPs' : 'oPs'; o.lab = XP[o.sp].lab; o.trk.c = XP[o.sp].col;
    log('nuc', `Positronium: ${was} → ${o.lab}, its spin turned by an O₂ molecule's unpaired electrons`);
    return false;
  }
  psDecay(o, true);
  return true;
}
/* Ps annihilating: para (or pick-off) 2 γ back to back in its frame, ortho 3 γ in a plane (Ore–Powell); boosted by its
   motion; the books close exactly (closeEvent: the photons share what the Ps carried). */
function psDecay(o, pick) {
  const M = o.m, n = pick || o.sp === 'pPs' ? 2 : 3, vs = [];
  if (n === 2) { const u = rdir(); vs.push(...twoBody(M, 0, 0, ...u)); }
  else {
    let x1 = 1, x2 = 0.5;
    for (let k = 0; k < 400; k++) {
      const a = rnd(), b = rnd(); if (a + b < 1) continue;
      const c = 2 - a - b, w = ((1 - a) / (b * c)) ** 2 + ((1 - b) / (a * c)) ** 2 + ((1 - c) / (a * b)) ** 2;
      if (rnd() * 2 < w) { x1 = a; x2 = b; break; }
    }
    const E1 = x1 * M / 2, E2 = x2 * M / 2, E3 = M - E1 - E2, c12 = clamp((E3 * E3 - E1 * E1 - E2 * E2) / (2 * E1 * E2), -1, 1), s12 = Math.sqrt(1 - c12 * c12) * (rnd() < 0.5 ? 1 : -1);
    const p = [[E1, 0], [E2 * c12, E2 * s12]]; p.push([-p[0][0] - p[1][0], -p[0][1] - p[1][1]]);
    const Es = [E1, E2, E3];
    if (W.d3) { // (the decay plane at random: a random normal, and a turn within the plane)
      const nrm = rndDir(), t = Math.abs(nrm[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      let e1 = [t[1] * nrm[2] - t[2] * nrm[1], t[2] * nrm[0] - t[0] * nrm[2], t[0] * nrm[1] - t[1] * nrm[0]]; const L1 = Math.hypot(...e1); e1 = e1.map(v => v / L1);
      const e2 = [nrm[1] * e1[2] - nrm[2] * e1[1], nrm[2] * e1[0] - nrm[0] * e1[2], nrm[0] * e1[1] - nrm[1] * e1[0]], th = 2 * Math.PI * rnd(), c = Math.cos(th), s = Math.sin(th);
      for (let i = 0; i < 3; i++) { const a = p[i][0] * c - p[i][1] * s, b = p[i][0] * s + p[i][1] * c; vs.push([Es[i], a * e1[0] + b * e2[0], a * e1[1] + b * e2[1], a * e1[2] + b * e2[2]]); }
    } else { const th = 2 * Math.PI * rnd(), c = Math.cos(th), s = Math.sin(th); for (let i = 0; i < 3; i++) vs.push([Es[i], p[i][0] * c - p[i][1] * s, p[i][0] * s + p[i][1] * c]); }
  }
  const b = o.v / PHYS.C, bx = b * o.ux, by = b * o.uy, bz = W.d3 ? b * o.uz : 0;
  const made = { ps: [], xs: [], rays: [], lost: 0 };
  for (const v of vs) { const L = toLab(v, bx, by, bz, o.gam), pm = pmag(L) || 1; made.rays.push(W.d3 ? [item('g'), L[0] * MEV, L[1] / pm, L[2] / pm, L[3] / pm] : [item('g'), L[0] * MEV, L[1] / pm, L[2] / pm]); }
  if (n === 2 && RP.pol) { const P = polPair(made.rays[0].slice(2), made.rays[1].slice(2)); made.rays[0].pol = P[0]; made.rays[1].pol = P[1]; } // (the pair's polarizations at right angles: Realistic particles 7, 1.27)
  if (W.d3) made.z3 = o.z;
  const S = nucBegin([]);
  o.dead = true;
  closeEvent(S, made, o.x, o.y, o.KE + o.m * MEV, o.m * MEV);
  W.count.annih++;
  const txt = pick ? `${o.lab} pick-off: its positron meets an electron of the molecules around it → 2γ` : o.sp === 'pPs' ? 'p-Ps → 2γ (511 keV each, back to back)' : `o-Ps → 3γ (${made.rays.map(r => fmtE(r[1])).join(', ')})`;
  o.fate = txt;
  flash(o.x, o.y, [255, 255, 255], 7, 0.7, W.d3 ? o.z : undefined); // (positronium's annihilation: the pair meeting, a bright flash, 1.28.1)
  nucEvent('annih', o.x, o.y, `Positronium: ${txt}`, [{ x: o.x, y: o.y, k: 'x', rd: 0.12, lbl: o.lab }], pick ? 'in matter o-Ps lives nanoseconds, not 142 ns' : o.sp === 'pPs' ? 'mean life 125 ps' : 'mean life 142 ns in vacuum', undefined, W.d3 ? o.z : 0);
  log('nuc', `Positronium: ${txt}`);
}
/* Inspect's words for a Ps (ui.js): its state and its expected life here. */
function psInfo(o) {
  const r = psRates(o), own = 1 / XP[o.sp].tau, life = 1 / (own + r.po + r.conv);
  return { para: o.sp === 'pPs', Eb: PS_B, size: 2 * 0.529177, life, po: r.po, conv: r.conv, rho: r.env.e };
}

/* ---- Realistic particles 4: muonium as the lightest hydrogen isotope, and μSR (1.27, Experimental: Settings →
   Experimental → Realistic particles → Muonium as hydrogen; approved by the owner, 2026-11-05). Off (RP.mu false), as
   before, bit for bit. Muonium (μ⁺e⁻) has been an H atom in MD with the muon's mass since 1.12 (0.11398 u: the muon,
   0.113429 u, and its electron), bonding by hydrogen's force field (Mu + Cl₂ → MuCl + Cl). On:
   - Its binding is hydrogen's with the reduced mass, 13.540 eV (H 13.598: Rydberg × m_red/mₑ, 0.995187 against
     0.999456), in its internal energy and ionization cost (engine.js internalE, ionizationCost: MU_IONF). Its chemistry
     stays hydrogen's force field, with its own mass, which gives the isotope effects (Mu–X vibrates about 2.9 times
     faster than H–X; with Quantum nuclei its rings spread as its mass asks: zero-point energy about 3× hydrogen's).
   - The muon's spin (o.spin, p.spin: a unit vector). A μ⁺ fired or made by a decay has its spin against its flight
     (π⁺ → μ⁺ν: the muon is born fully polarized backward, as a surface-muon beam is); one placed at rest has it across
     the field (+x; in 3-D across the field's axis), as a polarized beam stopped in a sample has for transverse-field
     μSR. It precesses about the magnetic field on the decay clock (proper time): a free μ⁺, or one in a molecule
     (diamagnetic: MuH, MuCl, MuOH), at γ_μ/2π = 135.5388 MHz/T. Muonium keeps its electron's spin (o.eSpin, along the
     field or against it, 1 in 2 when it forms): with it along the field its muon turns at ν₁₂ and against it at ν₃₄ of
     the Breit–Rabi levels (hyperfine ν₀ = 4,463.302 MHz; at low field ν₁₂ → 1.3945 MHz/G, the triplet's precession;
     ν₃₄ → ν₀, which averages the other half out, as in nature, where that half oscillates at ν₀ instead of turning).
   - Its decay: the positron's energy and direction from the Michel distribution with the muon's polarization,
     x²[(3 − 2x) + (2x − 1)·cos θ] (θ from the spin; on average 1 + cos θ / 3), the two neutrinos sharing the rest; in
     the flat game the in-plane angle has that law (what a detector ring in the plane sees). So a ring of detectors
     around a muon sample in a field sees the precession.
   - What it can't make real: muonium in a radical (a muonated radical's hyperfine coupling) precesses here as a
     diamagnetic muon; the electron spin of a muonium that bonds and frees itself again is the one it formed with;
     spin relaxation (nuclear dipoles, collisions) is left out; the muon's chemical shift (ppm) too. */
const MU_GM = 135.5388e6, MU_GE = 28024.951e6, MU_NU0 = 4463.302e6; // (Hz/T, Hz/T, Hz: CODATA 2018)
const MU_IONF = (1 + PHYS.ME / (1.007825 - PHYS.ME)) / (1 + PHYS.ME / (XP['mu+'].m / PHYS.AMU_MEV)); // (Mu's binding over H's: 0.995729)
/* The spin a μ⁺ is given when it is made (u: its direction of flight, or null at rest). */
function muSpinInit(o, u) {
  if (u && Math.hypot(u[0], u[1], u[2] || 0) > 0) { const L = Math.hypot(u[0], u[1], W.d3 ? u[2] || 0 : 0); o.spin = [-u[0] / L, -u[1] / L, W.d3 ? -(u[2] || 0) / L : 0]; }
  else o.spin = W.d3 && W.Bax3 === 'x' ? [0, 1, 0] : [1, 0, 0];
}
/* The muon's precession rate (Hz, signed: positive turns it right-handed about the field's axis) in a field B (T). */
function muRate(p, B) {
  const free = p.k === NUC ? !(p.ne === 1 && !p.bonds.length) : true;
  if (free) return -MU_GM * B;
  const b = Math.abs(B), x = b * (MU_GE + MU_GM) / MU_NU0, nm = (MU_GE - MU_GM) * b / 2, r = Math.sqrt(1 + x * x) * MU_NU0 / 2, sg = B < 0 ? -1 : 1;
  return (p.eSpin > 0 ? MU_NU0 / 2 + nm - r : -(MU_NU0 / 2 - nm + r)) * sg;
}
/* Turn its spin over dt seconds of its own time. */
function muSpinTurn(p, dt) {
  if (!p.spin || !(dt > 0)) return;
  const B = W.d3 ? Bfield3(p.x, p.y, p.z || 0) : Bfield(p.x, p.y, null), f = muRate(p, B);
  if (!f) return;
  const a = 2 * Math.PI * f * dt, c = Math.cos(a), s = Math.sin(a), ax = W.d3 ? W.Bax3 || 'z' : 'z', s0 = p.spin;
  const [i, j] = ax === 'x' ? [1, 2] : ax === 'y' ? [2, 0] : [0, 1], u = s0[i], v = s0[j];
  s0[i] = u * c - v * s; s0[j] = u * s + v * c;
}
/* The decay at rest of a μ⁺ with spin s: [e⁺, νₑ, ν̄μ] four-momenta (MeV) in its rest frame. */
function muSpinDecay(s) {
  const mm = MU_M, me = XA_ME, Wm = (mm * mm + me * me) / (2 * mm), x0 = me / Wm;
  let x = 1; for (let k = 0; k < 200; k++) { const t = x0 + (1 - x0) * rnd(); if (rnd() < t * t * (3 - 2 * t)) { x = t; break; } }
  const P = Math.min(1, Math.hypot(s[0], s[1], W.d3 ? s[2] : 0)), a = P * (2 * x - 1) / (3 - 2 * x);
  let dir;
  if (W.d3) {
    let c = 0; for (let k = 0; k < 200; k++) { c = 2 * rnd() - 1; if (rnd() * (1 + Math.abs(a)) < 1 + a * c) break; }
    const sh = P > 0 ? s.map(v => v / Math.hypot(s[0], s[1], s[2])) : [0, 0, 1], t = Math.abs(sh[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    let e1 = [t[1] * sh[2] - t[2] * sh[1], t[2] * sh[0] - t[0] * sh[2], t[0] * sh[1] - t[1] * sh[0]]; const L = Math.hypot(...e1); e1 = e1.map(v => v / L);
    const e2 = [sh[1] * e1[2] - sh[2] * e1[1], sh[2] * e1[0] - sh[0] * e1[2], sh[0] * e1[1] - sh[1] * e1[0]], ph = 2 * Math.PI * rnd(), sn = Math.sqrt(1 - c * c);
    dir = [0, 1, 2].map(i => c * sh[i] + sn * (Math.cos(ph) * e1[i] + Math.sin(ph) * e2[i]));
  } else {
    let ph = 0; for (let k = 0; k < 200; k++) { ph = 2 * Math.PI * rnd(); if (rnd() * (1 + Math.abs(a)) < 1 + a * Math.cos(ph)) break; }
    const s0 = P > 0 ? Math.atan2(s[1], s[0]) : 0; dir = [Math.cos(s0 + ph), Math.sin(s0 + ph)];
  }
  const Ee = x * Wm, pe = Math.sqrt(Math.max(0, Ee * Ee - me * me));
  const e = W.d3 ? [Ee, pe * dir[0], pe * dir[1], pe * dir[2]] : [Ee, pe * dir[0], pe * dir[1]], R = neg4(mm - Ee, e), M = mass4(R);
  const vv = twoBody(M, 0, 0, ...rdir()), b = vel4(R);
  return [e, toLab(vv[0], ...b), toLab(vv[1], ...b)];
}
/* A μ⁺ in W.exo with a spin decays (decayExo, decayExo3): as they do, with the positron from muSpinDecay. */
function muExoDecay(o) {
  const items = XP['mu+'].dec[0][1].map(item), b = o.v / PHYS.C, bx = b * o.ux, by = b * o.uy, bz = W.d3 ? b * o.uz : 0;
  const vs = muSpinDecay(o.spin), S = nucBegin([]);
  o.dead = true;
  const keepTag = _evTag, keepRoot = _evRoot; _evTag = o.ev; _evRoot = o.root || o.ev;
  const made = spawnItems(items, vs.map(v => toLab(v, bx, by, bz, o.gam)), o.x, o.y, o.z || 0);
  _evTag = keepTag; _evRoot = keepRoot;
  closeEvent(S, made, o.x, o.y, o.KE + o.m * MEV, o.m * MEV);
  W.count.decay++;
  const txt = `μ⁺ → ${summarize(items)}`; o.fate = `decayed: ${txt}`;
  flash(o.x, o.y, XP['mu+'].col, 3.5, 0.35, W.d3 ? o.z : undefined);
  tally(items, [], `Decay in flight: ${txt}`);
  nucEvent('pdecay', o.x, o.y, `Decay: ${txt}, the e⁺ along the muon's spin`, [{ x: o.x, y: o.y, k: 'x', rd: 0.12, lbl: o.lab }], `mean life ${fmtTime(XP['mu+'].tau)}${boostTag()}`, undefined, W.d3 ? o.z : 0);
  log('nuc', `Decay: ${txt} (the positron comes out preferentially along the muon's spin)`);
}
/* The switch (ui.js applySettings): with muonium in the box its binding changes (13.598 ↔ 13.540 eV); the difference is
   booked to the heat bath, as the other Experimental models do. Its spins are given when it is made, not here. */
function rpMuSet(on) {
  on = !!on; if (RP.mu === on) return;
  const L = (W.muAtoms || []).filter(p => p && !p.dead && p.mu);
  let E0 = 0; for (const p of L) E0 += internalE(p);
  RP.mu = on;
  let E1 = 0; for (const p of L) E1 += internalE(p);
  if (L.length) { W.ledger.bath += E0 - E1; W.fSpawn = -1; }
}
/* Inspect's words for a muon's spin (ui.js): its direction and its precession here. */
function muSpinInfo(p) {
  if (!p.spin) return null;
  const B = W.d3 ? Bfield3(p.x, p.y, p.z || 0) : Bfield(p.x, p.y, null), f = muRate(p, B), s = p.spin;
  return { s: s.slice(), B, f, free: p.k !== NUC || !(p.ne === 1 && !p.bonds.length), eSpin: p.eSpin || 0 };
}

/* ---- Realistic particles 3: charged particles in matter (1.27; Settings → Experimental → Realistic particles → Charged
   particles in matter: SET.rpCpm → RP.cpm). Off, nothing here runs (one flag test where a fast charged particle passes
   an atom, and where a γ ray meets one). On:
   - Mean loss: Bethe's (PDG eq. 34.5) with each element's mean excitation energy I (NIST/ICRU 37 and 49) and the
     density effect's high-energy form from the electron density along the path (ħω_p = 28.816 √(ρ⟨Z/A⟩) eV); e± by
     Rohrlich and Carlson's formula (ICRU 37). The game's own per-atom loss (0.0047·z²·nₑ/β² weighted by the pass) stands
     where it is larger (slow ions, below Bethe's validity: its calibration there is kept); above, it is scaled up to
     Bethe's (the relativistic rise the game's form lacked: a minimum-ionizing electron lost 1/4 of the real 2 MeV/cm in
     the flat game's water, 1/12 in 3-D). The flat game's liquid water (0.85 e/Å²) stands for real water (0.334 e/Å³):
     CPM_LAM converts its areal densities to volume ones, as positronium's pick-off does.
   - Straggling and δ-rays: of that mean, the share in close collisions (energy transfer T above T_c = max(10 eV, the
     atom's ionization energy) up to T_max) is drawn collision by collision: a Poisson number for each atom passed, T
     from the free-electron (Rutherford) spectrum 1/T² (heavy particles × (1 − β²T/T_max), spin ½), each knocking out an
     electron with T less its binding, at cos θ = (T/p_δ)(E + mₑ)/p (the δ-ray, which flies and ionizes in turn). The
     rest (distant collisions) is given as before. So the loss over a thin layer has Landau's long tail.
   - Bremsstrahlung (e±): at each atom passed, photons with the spectrum (4/3 − 4/3 y + y²)/k (y = k/E, Tsai's complete
     screening, ∝ 1/k), at the rate that makes the radiation length X₀ (PDG eq. 34.26, Tsai's L_rad, L'_rad and the
     Coulomb correction f(Z): lead 6.37 g/cm², water 36.08), below a few tens of MeV scaled down by the unscreened
     cross section's ratio (Heitler's φ_rad: 16/3 slow, 4 ln 2γ − 4/3 relativistic), from k_min = max(100 eV, 10⁻³ T).
   - Cherenkov light: on a path through liquid water (n = 1.333) or silica glass (1.458), faster than c/n, photons of
     300–600 nm at the Frank–Tamm rate 369.8 z²(1 − 1/β²n²) per eV per cm (water at β → 1: 334 a cm), on the cone
     cos θ = 1/βn.
   - γ rays (≥ 100 keV): Compton scattering at the Klein–Nishina total cross section and pair production at the
     Bethe–Heitler one (Maximon's near-threshold and high-energy forms, screening and the Coulomb correction; and the
     triplet in the atom's electrons above 2.04 MeV), against each other as measured, both scaled by the game's light
     (an atom's electrons are met as at the game's Compton odds at 1 MeV: 0.012 an electron within 0.6 Å, about 10⁷
     times nature's, so that light does something in a nanometre). The pair shares the energy by Bethe–Heitler's
     distribution (screened) and flies forward within ~mₑc²/E, not back to back in a random direction.
   What the box can't make real, and how the game handles it: radiation lengths are centimetres (water 36 cm, lead
   0.56 cm), so a 10 nm box holds 10⁻⁶–10⁻⁸ of one: at nature's rates a fast electron almost never radiates there, and
   Cherenkov light (≈ 3×10⁻⁶ photons an ångström) is one photon in thousands of crossings; showers can't develop in the
   box; the γ rays, e± and photons made leave it (counted as escaped). RP.cpmX scales the rare processes (bremsstrahlung
   and Cherenkov light) as the decay speed-up scales decays; it is 1 (nature) except in the checks. */
RP.cpm = false; RP.cpmX = 1;
const CPM_RE = 2.8179403262e-5, CPM_AL = 1 / 137.035999084; // classical electron radius (Å), fine-structure constant
const CPM_K = 2 * Math.PI * CPM_RE * CPM_RE * ME_C2; // 2π r_e² mₑc² = 2.5496×10⁻³ eV·Å² (ξ = CPM_K z² nₑ x / β²)
const CPM_AR2 = CPM_AL * CPM_RE * CPM_RE; // α r_e² = 5.795×10⁻¹² Å² (5.795 mb)
const CPM_LAM = 2.545; // Å: the flat game's water, 0.85 e/Å², stands for real water's 0.334 e/Å³
/* Mean excitation energies (eV): NIST (ICRU 37 and 49) for the elements as I remember them (to be checked); others from
   the usual fit (12Z + 7 below Z = 13, 9.76Z + 58.8 Z^−0.19 above). */
const CPM_I = { 1: 19.2, 2: 41.8, 3: 40, 4: 63.7, 5: 76, 6: 78, 7: 82, 8: 95, 9: 115, 10: 137, 11: 149, 12: 156, 13: 166, 14: 173, 15: 173, 16: 180, 17: 174, 18: 188, 19: 190, 20: 191, 26: 286, 29: 322, 47: 470, 74: 727, 79: 790, 82: 823, 92: 890 };
function cpmI(Z) { return CPM_I[Z] || (Z < 13 ? 12 * Z + 7 : 9.76 * Z + 58.8 * Math.pow(Z, -0.19)); }
/* Tsai's radiation logarithms and the Coulomb correction (PDG eq. 34.26–34.27): [L_rad, L'_rad, f(Z)]. */
const _cpmZ = [];
function cpmZ(Z) {
  let c = _cpmZ[Z]; if (c) return c;
  const a2 = (CPM_AL * Z) ** 2, f = a2 * (1 / (1 + a2) + 0.20206 - 0.0369 * a2 + 0.0083 * a2 * a2 - 0.002 * a2 * a2 * a2);
  const T = { 1: [5.31, 6.144], 2: [4.79, 5.621], 3: [4.74, 5.805], 4: [4.71, 5.924] }[Z];
  c = _cpmZ[Z] = T ? [T[0], T[1], f] : [Math.log(184.15 / Math.cbrt(Z)), Math.log(1194 / Math.cbrt(Z * Z)), f];
  return c;
}
/* An atom's share of 1/X₀ (Å²): 1/X₀ = n · cpmSigX, n atoms a volume; nₑ its electrons (an ion radiates on its nucleus
   with Z², on its electrons with nₑ). */
function cpmSigX(Z, ne) { const c = cpmZ(Z); return 4 * CPM_AR2 * (Z * Z * (c[0] - c[2]) + ne * c[1]); }
/* X₀ in g/cm² of an element (for the checks and Inspect): A / (N_A σ). */
function cpmX0(Z) { return ELEMENTS[Z].mass / (6.02214076e23 * cpmSigX(Z, Z) * 1e-16); }
/* Klein–Nishina total cross section for one electron (Å²); k = E/mₑc². */
function cpmKN(E) {
  const k = E / ME_C2, l = Math.log(1 + 2 * k);
  return 2 * Math.PI * CPM_RE * CPM_RE * ((1 + k) / (k * k) * (2 * (1 + k) / (1 + 2 * k) - l / k) + l / (2 * k) - (1 + 3 * k) / ((1 + 2 * k) * (1 + 2 * k)));
}
const CPM_KN1 = cpmKN(1e6); // (0.2112 b: the game's light is scaled to its Compton odds at 1 MeV)
/* Pair production in the field of a nucleus, Born (Maximon 1968) in units of α r_e² Z²: near threshold (k < 4) and the
   high-energy series above; k = E/mₑc². */
function cpmPairBorn(k) {
  if (k <= 2) return 0;
  if (k < 4) { const e = (2 * k - 4) / (2 + k + 2 * Math.sqrt(2 * k)), r = (k - 2) / k; return 2 * Math.PI / 3 * r * r * r * (1 + e / 2 + 23 / 40 * e * e + 11 / 60 * e ** 3 + 29 / 960 * e ** 4); }
  const L = Math.log(2 * k), q = (2 / k) ** 2;
  return 28 / 9 * L - 218 / 27 + q * (6 * L - 3.5 + 2 / 3 * L ** 3 - L * L - Math.PI * Math.PI / 3 * L + 2 * 1.2020569 + Math.PI * Math.PI / 6) - q * q * (3 / 16 * L + 1 / 8) - q * q * q * (29 / 2304 * L - 77 / 13824);
}
/* Pair cross sections (Å²) on an atom of charge Z with nₑ electrons at photon energy E: [nuclear field, electrons'
   field (triplet)]. The nuclear: Maximon's Born value less the Coulomb correction (Davies, Bethe and Maximon: (28/9) f(Z)
   at high energy, brought in over 2–100 MeV in ln k, as it grows there), at most Tsai's complete-screening value
   (28/9)(L_rad − f) − 2/27. The triplet: from 4mₑc², the nuclear Born value for Z = 1 less 3.23 (the high-energy
   difference of the two, (28/9) ln 2k − 218/27 against − 11.3: Borsellino), at most (28/9) L'_rad − 2/27, an electron. */
function cpmPairSig(Z, ne, E) {
  const k = E / ME_C2; if (k <= 2) return [0, 0];
  const c = cpmZ(Z), b = cpmPairBorn(k), ramp = clamp(Math.log(k / 4) / Math.log(50), 0, 1);
  const nuc = Math.max(0, Math.min(b - 28 / 9 * c[2] * ramp, 28 / 9 * (c[0] - c[2]) - 2 / 27, cpmPairScr(Z, k, c[2] * ramp))) * Z * Z * CPM_AR2;
  const tri = k > 4 ? Math.max(0, Math.min(b - 3.23, 28 / 9 * c[1] - 2 / 27)) * ne * CPM_AR2 : 0;
  return [nuc, tri];
}
/* (1.27 bug 17, the owner's OK 2026-11-07) Bethe–Heitler with partial screening, integrated over the electron's share ε
   (Tsai's dσ/dε with Butcher and Messel's screening functions, as cpmShare samples it), in units of α r_e² Z²; f the
   Coulomb correction as brought in above. It was missing: between the unscreened and the completely screened values
   the game took the smaller, so from ~20 MeV to ~1 GeV the pair cross section ran high (lead at 100 MeV 0.107 cm²/g
   against XCOM's 0.0899; now 0.0900). */
function cpmPairScr(Z, k, f) {
  const e0 = 1 / k, FZ = 8 * (Math.log(Z) / 3 + f), sf = 136 * e0 / Math.cbrt(Z), n = 64, h = (0.5 - e0) / n;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const e = e0 + h * (i + 0.5), d = sf / (e * (1 - e)), lg = d > 1 ? 42.24 - 8.368 * Math.log(d + 0.952) : 0;
    const S1 = d > 1 ? lg : 42.392 - d * (7.796 - 1.961 * d), S2 = d > 1 ? lg : 41.405 - d * (5.828 - 0.8945 * d);
    s += (e * e + (1 - e) * (1 - e)) * Math.max(0, S1 - FZ) + 2 / 3 * e * (1 - e) * Math.max(0, S2 - FZ);
  }
  return s * h; // (8 ∫₀^½ … dε /8: both halves of ε, the screening functions' 8 taken out)
}
/* The projectile of the path being worked (set by cpmSeg, read by cpmAtom). */
const CPM = { K: 0, mc2: 0, z: 1, e: 0, b2: 0, bg: 0, g: 1, Tmax: 0, Lg: 1, A: 1, rho: 0, ux: 1, uy: 0, uz: 0, d3: false, n: 0 };
/* The path of a particle of kinetic energy K, rest energy mc2 (eV), charge z, e = −1 an electron, +1 a positron, 0 heavy,
   along (ux, uy, uz), its length len and its middle (xm, ym, zm); R the reach within which it meets atoms. */
function cpmSeg(o, K, mc2, z, e, ux, uy, uz, len, xm, ym, zm, R, d3) {
  const C = CPM, g = 1 + K / mc2, b2 = Math.max(1e-10, 1 - 1 / (g * g));
  const ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; // (its way as a unit vector: the pushes and the photons' cones are measured from it)
  C.K = K; C.mc2 = mc2; C.z = z; C.e = e; C.g = g; C.b2 = b2; C.bg = Math.sqrt(b2) * g; C.ux = ux / ul; C.uy = uy / ul; C.uz = uz / ul; C.d3 = d3;
  C.Tmax = e < 0 ? K / 2 : e > 0 ? K : 2 * ME_C2 * b2 * g * g / (1 + 2 * g * ME_C2 / mc2 + (ME_C2 / mc2) ** 2);
  C.A = d3 ? Math.PI * R * R : 2 * R * CPM_LAM; // (the cross-section of the tube of atoms counted as passed, Å²; flat: its width times CPM_LAM)
  C.Lg = 0.0047 * (d3 ? Math.PI * 0.16 * Math.log(1 + R * R / 0.16) : 0.8 * Math.atan(R / 0.4) * CPM_LAM) / CPM_K; // (the game's form as a Bethe logarithm: 4.5 flat, 1.8 in 3-D for R = 1 Å)
  const E = cpmEnv(o, xm, ym, zm, d3); C.rho = E.rho; C.n = E.n;
}
/* What surrounds the path's middle, within 4 Å (looked at again once the particle has moved 2 Å): the electron density
   (e/Å³; the flat game's over CPM_LAM), and the refractive index if it is a dense transparent medium by what it is made
   of (molecules the track ionized are still water): liquid water 1.333, silica glass 1.458 (at 589 nm; dispersion left
   out), at least 40% of liquid water's atom density (0.1 atoms/Å³); else 0 (no Cherenkov light: metals, organic
   liquids, gases). */
const CPM_ENV_R = 4;
function cpmEnv(o, x, y, z, d3) {
  const e = o.cpmE;
  if (e && Math.abs(x - e.x) + Math.abs(y - e.y) + Math.abs(z - e.z) < 2 && e.s === W.step) return e;
  let na = 0, ne = 0, nh = 0, no = 0, ns = 0;
  nearby(x, y, CPM_ENV_R, (a) => { if (a.dead || a.k !== NUC || a.Z === 0) return; na++; ne += Math.max(0, a.ne); if (a.Z === 1) nh++; else if (a.Z === 8) no++; else if (a.Z === 14) ns++; }, z);
  const V = d3 ? 4 / 3 * Math.PI * CPM_ENV_R ** 3 : Math.PI * CPM_ENV_R * CPM_ENV_R * CPM_LAM;
  let n = 0;
  if (na / V > 0.04) {
    if (nh + no > 0.9 * na && nh > no && ns < 0.05 * na) n = 1.333;
    else if (ns + no > 0.9 * na && ns > 0.2 * (ns + no)) n = 1.458;
  }
  const r = { x, y, z, s: W.step, rho: ne / V, n };
  if (o) o.cpmE = r;
  return r;
}
/* Bethe's logarithm for an atom of mean excitation I (with the density effect), the bracket of dE/dx = K z² nₑ/β² · L. */
function cpmL(I) {
  const C = CPM, hw = 28.816 * Math.sqrt(1.66054 * C.rho);
  const d = hw > 0 ? Math.max(0, 2 * Math.log(C.bg) + 2 * Math.log(hw / I) - 1) : 0;
  if (C.e === 0) return Math.log(2 * ME_C2 * C.bg * C.bg * C.Tmax / (I * I)) - 2 * C.b2 - d;
  const t = C.K / ME_C2, t2 = t + 2;
  const F = C.e < 0 ? 1 - C.b2 + (t * t / 8 - (2 * t + 1) * Math.LN2) / ((t + 1) * (t + 1)) : 2 * Math.LN2 - C.b2 / 12 * (23 + 14 / t2 + 10 / (t2 * t2) + 4 / (t2 * t2 * t2));
  return Math.log(t * t * t2 / (2 * (I / ME_C2) ** 2)) + F - d;
}
/* (x, y, z) turned from u by θ at azimuth φ (3-D), or by ±θ in the plane (flat: φ < π one way): into _cpmU. */
const _cpmU = [0, 0, 0];
function cpmTurn(ux, uy, uz, th, ph) {
  const c = Math.cos(th), s = Math.sin(th);
  if (!CPM.d3) { const sg = ph < Math.PI ? 1 : -1; _cpmU[0] = ux * c - sg * uy * s; _cpmU[1] = sg * ux * s + uy * c; _cpmU[2] = 0; return _cpmU; }
  let ax = 0, ay = 0; if (Math.abs(ux) < 0.9) ax = 1; else ay = 1;
  let e1x = uy * 0 - uz * ay, e1y = uz * ax - ux * 0, e1z = ux * ay - uy * ax; const l1 = Math.hypot(e1x, e1y, e1z); e1x /= l1; e1y /= l1; e1z /= l1;
  const e2x = uy * e1z - uz * e1y, e2y = uz * e1x - ux * e1z, e2z = ux * e1y - uy * e1x, cp = Math.cos(ph), sp = Math.sin(ph);
  _cpmU[0] = c * ux + s * (cp * e1x + sp * e2x); _cpmU[1] = c * uy + s * (cp * e1y + sp * e2y); _cpmU[2] = c * uz + s * (cp * e1z + sp * e2z);
  return _cpmU;
}
function cpmPoisson(nu) { if (!(nu > 0)) return 0; if (nu > 30) return Math.max(0, Math.round(nu + Math.sqrt(nu) * gauss())); let k = 0, p = rnd(); const L = Math.exp(-nu); while (p > L) { k++; p *= rnd(); } return k; }
/* One atom passed at impact parameter b, where the game's own loss would be dEg (uncapped), at (x, y, z): the mean loss
   (Bethe's or the game's, the larger), split into the distant collisions (given as before: an electron set free square to
   the path, or a push) and the close ones (δ-rays, drawn); bremsstrahlung for e±. Takes it all from CPM.K; returns the
   energy taken. */
function cpmAtom(tg, b, dEg, x, y, z) {
  const C = CPM, K0 = C.K;
  if (C.e !== 0 && C.K > 2e3) cpmBrems(tg, x, y, z);
  if (tg.ne <= 0 || tg.dead || tg.rad || tg.fast || C.K <= 1) return K0 - C.K; // (an atom itself in flight is not ionized here, as 3-D's fastStop3 leaves it: in radiation flight its energy is its stored KE, which a push on its velocity would miss, and a ballistic one carries no potential energy for the new ion's pull)
  const L = cpmL(cpmI(tg.Z)), dEm = dEg * Math.max(1, L / C.Lg);
  const ie0 = ionizationCost(tg), Tc = Math.max(10, ie0 + 1), Tm = Math.min(C.Tmax, C.K - 1);
  let f = 0, mT = 0;
  if (Tm > Tc * 1.0001) {
    const lr = Math.log(Tm / Tc), H = lr - (C.e === 0 ? C.b2 * (Tm - Tc) / C.Tmax : 0); // (∫ T dN and ∫ dN over T_c … T_m of (1/T²)(1 − β²T/T_max))
    f = clamp(H / Math.max(L, C.Lg, H + 0.5), 0, 0.95); mT = H / (1 / Tc - 1 / Tm - (C.e === 0 ? C.b2 * lr / C.Tmax : 0));
  }
  const soft = Math.min(0.3 * C.K, (1 - f) * dEm);
  if (soft >= 0.01) { // (the distant collisions, as the game gives them)
    C.K -= soft;
    const n = C.d3 ? turn3(C.ux, C.uy, C.uz, Math.PI / 2) : null, nx = n ? n[0] : -C.uy * (rnd() < 0.5 ? 1 : -1), ny = n ? n[1] : (nx === -C.uy ? C.ux : -C.ux), nz = n ? n[2] : 0;
    if (soft > ie0 && freeElectronCount() < MAX_FREE_E && W.parts.length < MAX_PARTS) { if (ejectElectron(tg, soft - ie0, nx, ny, undefined, undefined, nz)) W.count.ionize++; else dumpHeat(soft, tg, tg); }
    else { const vn = tg.vx * nx + tg.vy * ny + (C.d3 ? tg.vz * nz : 0), a = -vn + Math.sqrt(vn * vn + 2 * soft * tg.im); tg.vx += nx * a; tg.vy += ny * a; if (C.d3) tg.vz += nz * a; updateFast(tg); }
  }
  if (f > 0 && mT > 0) { // (the close collisions: a Poisson number, each a δ-ray)
    let n = cpmPoisson(f * dEm / mT);
    const Et = C.K + C.mc2, p = Math.sqrt(C.K * (C.K + 2 * C.mc2));
    while (n-- > 0 && tg.ne > 0 && !tg.dead) {
      let T = Tc;
      for (let k = 0; k < 20; k++) { T = Tc * Tm / (Tm - rnd() * (Tm - Tc)); if (C.e !== 0 || rnd() < 1 - C.b2 * T / C.Tmax) break; }
      const ie = ionizationCost(tg);
      if (!(T < C.K - 1) || T <= ie || freeElectronCount() >= MAX_FREE_E || W.parts.length >= MAX_PARTS) continue;
      const ct = Math.min(1, T / Math.sqrt(T * (T + 2 * ME_C2)) * (Et + ME_C2) / p), u = cpmTurn(C.ux, C.uy, C.uz, Math.acos(ct), rnd() * 2 * Math.PI);
      C.K -= T;
      if (ejectElectron(tg, T - ie, u[0], u[1], undefined, undefined, u[2])) { W.count.ionize++; W.count.cpmDelta = (W.count.cpmDelta || 0) + 1; } else dumpHeat(T, tg, tg);
    }
  }
  return K0 - C.K;
}
/* Bremsstrahlung at one atom passed (the tube's cross-section C.A): a photon with the chance σ_X · s · F / A, F the
   spectrum's integral from k_min to T; its energy from (4/3 − 4/3 y + y²)/y; within ~1/γ of the electron's way. */
function cpmBrems(tg, x, y, z) {
  const C = CPM, T = C.K, E = T + ME_C2, kmin = Math.max(100, 1e-3 * T);
  if (!(T > kmin * 1.01)) return;
  const y0 = kmin / E, y1 = T / E, F = 4 / 3 * Math.log(y1 / y0) - 4 / 3 * (y1 - y0) + (y1 * y1 - y0 * y0) / 2;
  const c = cpmZ(tg.Z), s = Math.min(1, Math.max(16 / 3, 4 * Math.log(2 * C.g) - 4 / 3) / (4 * c[0] + 2 / 9));
  if (!(rnd() < RP.cpmX * cpmSigX(tg.Z, Math.max(0, tg.ne)) * s * F / C.A)) return;
  let yk = y0;
  for (let i = 0; i < 50; i++) { yk = y0 * Math.pow(y1 / y0, rnd()); if (rnd() < 1 - yk + 0.75 * yk * yk) break; }
  const k = Math.min(T - 1, yk * E), u = cpmTurn(C.ux, C.uy, C.uz, Math.abs(gauss()) / C.g, rnd() * 2 * Math.PI);
  C.K -= k; W.count.cpmBrems = (W.count.cpmBrems || 0) + 1;
  emitPhoton(x, y, k, u[0], u[1], C.d3 ? { src: tg, uz: u[2], z } : { src: tg });
}
/* Cherenkov light along the path just worked (length len from (x0, y0, z0)): in water or glass and faster than c/n, a
   Poisson number of photons of 300–600 nm (2.066–4.133 eV, flat in energy) on the cone cos θ = 1/βn. Returns the energy
   taken from CPM.K. */
const CPM_CK0 = PHYS.HC / 600, CPM_CK1 = PHYS.HC / 300;
function cpmCkv(x0, y0, z0, len) {
  const C = CPM; if (!C.n || !(len > 0)) return 0;
  const bn = Math.sqrt(C.b2) * C.n; if (!(bn > 1)) return 0;
  let n = cpmPoisson(RP.cpmX * 369.81 * C.z * C.z * (1 - 1 / (bn * bn)) * (CPM_CK1 - CPM_CK0) * len * 1e-8);
  const th = Math.acos(1 / bn), K0 = C.K;
  while (n-- > 0) {
    const k = CPM_CK0 + rnd() * (CPM_CK1 - CPM_CK0), s = rnd() * len, u = cpmTurn(C.ux, C.uy, C.uz, th, rnd() * 2 * Math.PI);
    if (!(k < C.K - 1)) break;
    C.K -= k; W.count.cpmCkv = (W.count.cpmCkv || 0) + 1;
    const pol = RP.pol ? polAcross([C.ux, C.uy, C.d3 ? C.uz : 0], u[0], u[1], C.d3 ? u[2] : 0) : null; // (Photon polarization, Realistic particles 7: Cherenkov light is polarized in the plane of the track and the photon, across the photon)
    emitPhoton(x0 + C.ux * s, y0 + C.uy * s, k, u[0], u[1], C.d3 ? (pol ? { uz: u[2], z: z0 + C.uz * s, pol } : { uz: u[2], z: z0 + C.uz * s }) : pol ? { pol } : undefined);
  }
  return K0 - C.K;
}
/* A γ ray (E ≥ 100 keV) at atom p, with the switch on: what it does there by the measured cross sections, scaled as the
   game's light (CPM_KN1). 0 nothing, 1 a pair (nuclear field), 2 a triplet, 3 Compton scattering. The giant dipole
   resonance is tried before, as before. */
function cpmGamma(p, E, w = 1) { // (w: the flat game's Compton rate for a polarized photon against an unpolarized one's, knPlaneW: Realistic particles 7, 1.27)
  if (E > 2 * ME_C2) {
    const s = cpmPairSig(p.Z, Math.max(0, p.ne), E), P = 0.012 * (s[0] + s[1]) / CPM_KN1;
    if (P > 0 && rnd() < P) return rnd() * (s[0] + s[1]) < s[0] ? 1 : 2;
  }
  if (p.ne > 0 && rnd() < 0.012 * p.ne * cpmKN(E) / CPM_KN1 * w) return 3;
  return 0;
}
/* The pair's energy share: ε, the electron's fraction of E (Bethe–Heitler with screening, sampled as Geant4's
   G4BetheHeitlerModel does from Butcher and Messel's screening functions; uniform below 2 MeV). */
function cpmShare(Z, E) {
  const e0 = ME_C2 / E;
  if (E < 2e6) return e0 + (0.5 - e0) * rnd();
  const z3 = Math.cbrt(Z), FZ = 8 * (Math.log(Z) / 3 + (E > 5e7 ? cpmZ(Z)[2] : 0)), sf = 136 * e0 / z3;
  const S1 = (d) => d > 1 ? 42.24 - 8.368 * Math.log(d + 0.952) : 42.392 - d * (7.796 - 1.961 * d), S2 = (d) => d > 1 ? 42.24 - 8.368 * Math.log(d + 0.952) : 41.405 - d * (5.828 - 0.8945 * d);
  const smax = Math.exp((42.24 - FZ) / 8.368) - 0.952, smin = Math.min(4 * sf, smax), e1 = 0.5 - 0.5 * Math.sqrt(Math.max(0, 1 - smin / smax));
  const emin = Math.max(e0, e1), er = 0.5 - emin, F10 = S1(smin) - FZ, F20 = S2(smin) - FZ, N1 = Math.max(F10 * er * er, 0), N2 = Math.max(1.5 * F20, 0);
  let eps = 0.5;
  for (let i = 0; i < 100; i++) {
    let g;
    if (N1 / (N1 + N2) > rnd()) { eps = 0.5 - er * Math.cbrt(rnd()); g = (S1(sf / (eps * (1 - eps))) - FZ) / F10; }
    else { eps = emin + er * rnd(); g = (S2(sf / (eps * (1 - eps))) - FZ) / F20; }
    if (g >= rnd()) break;
  }
  return rnd() < 0.5 ? eps : 1 - eps;
}
/* The angle of a pair member of total energy Et from the photon's way (Urban's form of Tsai's distribution, Geant4). */
function cpmPairTh(Et) { const u = -Math.log(rnd() * rnd()) / (rnd() < 0.25 ? 0.625 : 1.875); return Math.min(Math.PI, u * ME_C2 / Et); }
/* A pair made by a γ ray of energy E going (ux, uy, uz) at atom p (trip: in an electron's field, the triplet, which sets
   that electron free too). Flat and 3-D; the books as pairProduce's / pairProduce3's: the pair's kinetic energy is
   exactly E − 2mₑc² (less the triplet electron's share, given it by ejectElectron with its binding). */
function cpmPair(p, E, ux, uy, uz, trip) {
  if (W.parts.length > MAX_PARTS || p.dead) return;
  CPM.d3 = !!W.d3;
  let avail = E - 2 * ME_C2, Te = 0;
  if (trip && p.ne > 0) { // (the recoil electron: 1/T² from 1 keV to a third of what is left; its direction as a free electron's struck by the photon)
    const hi = avail / 3, lo = Math.min(1e3, hi / 2); Te = lo * hi / (hi - rnd() * (hi - lo));
    if (!(Te - ionizationCost(p) > 0.05) || freeElectronCount() >= MAX_FREE_E) Te = 0; else avail -= Te;
  }
  const eps = cpmShare(p.Z, E), Tm = Math.max(1, (eps * E - ME_C2) / (E - 2 * ME_C2) * avail), Tp = Math.max(1, avail - Tm);
  const ph = rnd() * 2 * Math.PI, a = cpmTurn(ux, uy, uz || 0, cpmPairTh(Tm + ME_C2), ph), ex = a[0], ey = a[1], ez = a[2];
  const b = cpmTurn(ux, uy, uz || 0, cpmPairTh(Tp + ME_C2), (ph + Math.PI) % (2 * Math.PI)), px = b[0], py = b[1], pz = b[2];
  const o = cpmTurn(ux, uy, uz || 0, Math.PI / 2, ph), ox = o[0], oy = o[1], oz = o[2]; // (the two start 0.4 Å apart across the photon's way)
  const S = nucBegin([]); // (the books as pairProduce3's, flat too: a slow member (Bethe–Heitler gives one most of the energy now and then) is stepped with its potential energy beside the nucleus, which settleKE pays exactly)
  const e = addLepton(ELEC, p.x + 0.2 * ox, p.y + 0.2 * oy, 0, 0, (p.z || 0) + 0.2 * oz); setMotion(e, Tm, ex, ey, 0, 0, ez);
  const ps = addLepton(POS, p.x - 0.2 * ox, p.y - 0.2 * oy, 0, 0, (p.z || 0) - 0.2 * oz); setMotion(ps, Tp, px, py, 0, 0, pz);
  W.ledger.nuc -= 2 * ME_C2;
  settleKE(S, avail, [e, ps], 1e-14, 8); // (1.27: to 1e-14 of the pair's energy: 1e-9 of a 220 MeV pair left 0.15 eV unpaid, found merging the 1.27 bug fixes)
  if (Te > 0) {
    const ct = Math.min(1, Te / Math.sqrt(Te * (Te + 2 * ME_C2)) * (E + ME_C2) / E), u = cpmTurn(ux, uy, uz || 0, Math.acos(ct), rnd() * 2 * Math.PI);
    if (ejectElectron(p, Te - ionizationCost(p), u[0], u[1], undefined, undefined, u[2])) W.count.ionize++; else dumpHeat(Te, p, p);
  }
  W.count.cpmPair = (W.count.cpmPair || 0) + 1;
  const what = Te > 0 ? 'e⁻ + e⁺ + e⁻ (triplet: in an electron’s field)' : 'e⁻ + e⁺';
  log('nuc', `Pair production: γ (${fmtE(E)}) → ${what} near ${speciesLabel(p)}: ${fmtE(Tm)} and ${fmtE(Tp)}, forward`);
  nucEvent('pair', p.x, p.y, `Pair production: γ → ${what}`, [], `${fmtE(E)} γ ray`, undefined, W.d3 ? p.z : undefined);
}

/* ---- making the products, and the books */
const MAX_EXO = 1500;
/* Products at (x, y): items with their lab four-momenta. Nuclei, nucleons and leptons join W.parts, unstable particles
   W.exo; photons and neutrinos wait in made.rays to be sent off last with what the books leave them. */
/* (1.27 bug 15) An item that finds no room is carried off with its charge (charge gone out: W.ledger.qOut): after a central
   Pb + Pb collision the 1,500 unstable particles' slots fill (dead ones are cleared every 8 steps), and the pions of the
   reactions among the fragments that followed were dropped with their energy booked but not their charge (the count of
   charge rose by 63–78 in 60 steps). (The list keeps its dead slots until moveExos clears them: clearing them here, in the
   middle of its loop, would move the particles under it.) */
function itemQ(it) { return it.t === 'x' ? (XP[it.sp] ? XP[it.sp].q : 0) : it.t === 'e' ? it.q : it.t === 'A' ? (it.anti ? -1 : 1) * (it.Z - (it.ne || 0)) : 0; }
function spawnItems(items, moms, x, y, z = 0) {
  if (_CC) items = items.map(ccFull); // (antimatter's mirror, 1.39.6)
  if (W.d3) return spawnItems3(items, moms, x, y, z); // (3-D: four-momenta with pz, at the depth z, 1.25)
  const made = { ps: [], xs: [], rays: [], lost: 0 };
  for (let i = 0; i < items.length; i++) {
    const it = items[i], P = moms[i], m = massOf(it), pm = Math.hypot(P[1], P[2]);
    let ux, uy;
    if (pm > 1e-12) { ux = P[1] / pm; uy = P[2] / pm; } else [ux, uy] = rdir();
    const K = Math.max(0, P[0] - m) * MEV, ox = x + ux * 0.08, oy = y + uy * 0.08;
    if (it.t === 'g' || it.t === 'v') { if (it.t === 'g') pairAdd(_evTag, 'g', P); made.rays.push([it, P[0] * MEV, ux, uy]); continue; }
    if (it.t === 'x' ? W.exo.length >= MAX_EXO : W.parts.length >= MAX_PARTS) { made.lost += P[0] * MEV; chargeTo(itemQ(it), 'qOut'); continue; } // (no room: carried off, as if it had left, and its charge with it, 1.27 bug 15)
    if (it.Z > Z_MAX) { made.lost += P[0] * MEV; chargeTo(itemQ(it), 'qOut'); continue; } // (a last guard: nothing past the last element is made)
    if (it.t === 'x' && it.sp === 'Mu') { const q = addMuonium(ox, oy, K, ux, uy, it.ne === undefined ? 1 : it.ne); made.ps.push(q); continue; } // (1.12: muonium is an atom, in MD; ne 0: a bare μ⁺, 1.39.6)
    if (it.t === 'x') { const o = addExo(it.sp, ox, oy, K, ux, uy, it.m); if (it.ewAx) o.ewAx = it.ewAx; made.xs.push(o); pairNote(o); continue; } // (ewAx: a W's spin axis, a Z's beam axis, for its decay's angles, 1.27)
    if (it.t === 'e') pairAdd(_evTag, it.q < 0 ? 'e-' : 'e+', P); // (1.39.3 item 116)
    const q = it.t === 'e' ? addLepton(it.q < 0 ? ELEC : POS, ox, oy) : addNuc(it.Z, it.N, it.ne || 0, ox, oy, 0, 0, it.anti); // (ne: electrons it keeps, keepElectrons)
    setMotion(q, K, ux, uy);
    if (!q.trk && K > 2000) startTrack(q);
    made.ps.push(q);
  }
  return made;
}
/* Close an event's books. S: from nucBegin, before anything changed (the W.parts that went in); Ein, mIn: the energy
   and rest mass (eV) of what came in from outside W.parts (a decaying unstable particle). Photons and neutrinos get
   exactly the energy left over, shared in proportion to their own; with none, the products' motion takes it. */
function closeEvent(S, made, x, y, Ein = 0, mIn = 0) {
  if (made.lost) W.ledger.escaped += made.lost;
  let mX = 0, EX = 0;
  for (const o of made.xs) { mX += o.m * MEV; EX += o.m * MEV + o.KE; }
  const Qm = nucMassLoss(S);
  W.ledger.nuc += Qm + mIn - mX;
  const Qrel = Qm - EX + Ein;
  let left = nucLeft(S, Qrel);
  if (made.rays.length) {
    if (left < 0) left = settleRest(S, Qrel, made, left);
    let Er = 0; for (const r of made.rays) Er += r[1];
    const f = Er > 0 ? Math.max(0, left) / Er : 0;
    if (made.z3 !== undefined) { // (3-D: along their directions in depth, 1.24)
      for (const r of made.rays) { const [it, E, ux, uy, uz] = r; if (it.t === 'g') emitPhoton(x, y, E * f, ux, uy, r.pol ? { z: made.z3, uz, pol: r.pol } : { z: made.z3, uz }); else emitNeutrino(x, y, E * f, ux, uy, !!it.anti, undefined, it.fl || 'e', made.z3, uz); }
      if (!(Er > 0) && left > 0) emitPhoton(x, y, left, undefined, undefined, { z: made.z3 });
    } else {
    for (const r of made.rays) { const [it, E, ux, uy] = r; if (it.t === 'g') emitPhoton(x, y, E * f, ux, uy, r.pol ? { pol: r.pol } : undefined); else emitNeutrino(x, y, E * f, ux, uy, !!it.anti, undefined, it.fl || 'e'); }
    if (!(Er > 0) && left > 0) emitPhoton(x, y, left);
    }
  } else if (Math.abs(left) > Math.min(1e-7 * Math.max(1, Math.abs(Qrel)), Math.max(0.01, 1e-15 * Math.abs(Qrel)))) settleRest(S, Qrel, made, left); // (past 100 keV the remainder is settled down to 0.01 eV (or the books' own rounding): 10⁻⁷ of a 100 TeV hit left 0.1–0.2 MeV unsettled, from boosts at γ in the hundreds; below, as before, 1.26)
}
function settleRest(S, Qrel, made, left) {
  if (made.ps.length) for (let k = 0; k < 3 && Math.abs(left) > 1e-6; k++) { shareKE(made.ps, left); left = nucLeft(S, Qrel); }
  for (let k = 0; k < 3 && Math.abs(left) > 1e-6 && made.ps.length; k++) { // (shareKE moves energy only between the products, about their centre of mass: one product alone (a hit whose other products are unstable, or a nucleon from a nucleon–nucleon pass) kept the remainder, up to 0.25 MeV a hit in a 1 PeV event's debris; the fastest product takes it itself, 1.26)
    let q = null; for (const p of made.ps) if (!p.dead && (!q || keOf(p) > keOf(q))) q = p;
    const K = q ? keOf(q) : 0; if (!(K > 0) || !(K + left > 0)) break;
    if (q.rad) { q.KE = K + left; radSpeed(q); q.vx = q.sp * q.ux; q.vy = q.sp * q.uy; } else { const f = Math.sqrt((K + left) / K); if (W.d3) { q.vx *= f; q.vy *= f; q.vz *= f; updateFast(q); } else setVel(q, q.vx * f, q.vy * f); } // (flat: setVel, into radiation flight past its threshold)
    left = nucLeft(S, Qrel);
  }
  if (Math.abs(left) > 1e-6 && !made.ps.length && !made.xs.length && made.lost > 0) { W.ledger.escaped += left; return 0; } // (every product carried off (antinucleons in 3-D, no room): they take the remainder with them, 1.26)
  if (Math.abs(left) > 1e-6 && made.xs.length) { // the unstable particles take the rest, in proportion to their motion
    let K = 0; for (const o of made.xs) K += o.KE;
    let given = 0;
    for (const o of made.xs) { const k0 = o.KE; o.KE = Math.max(0, o.KE + left * (K > 0 ? o.KE / K : 1 / made.xs.length)); given += o.KE - k0; exoSpeed(o); }
    left -= given;
  }
  return left;
}
/* What a collision made, for the collider's tally (products less what went in). */
function tally(items, ins, how) {
  noteMade(items, ins, how || summarize(items)); // (the Data tab's list, in any preset)
  const C = W.collider; if (!C) return;
  const m = C.made || (C.made = {}), K = C.madeK || (C.madeK = {}), sub = {};
  for (const l of ins) sub[l] = (sub[l] || 0) + 1;
  for (const it of items) { // (1.37, item 100c: γ rays and neutrinos too, the owner: "some things are missing in made here, like bosons and neutrinos")
    const l = labelOf(it);
    if (sub[l] > 0) { sub[l]--; continue; }
    m[l] = (m[l] || 0) + 1;
    if (!K[l]) K[l] = madeKind(it);
  }
}
/* What kind of particle an item is, for the collider's Made list (1.37, item 100c): the groups it is shown in. */
const MADE_KINDS = ['Bosons', 'Leptons', 'Neutrinos', 'Mesons', 'Baryons', 'Multiquarks', 'Nuclei', 'Exotic', 'Hypothetical'];
function madeKind(it) {
  if (it.t === 'g') return 'Bosons';
  if (it.t === 'v') return 'Neutrinos';
  if (it.t === 'e') return 'Leptons';
  if (it.t !== 'x') return it.Z + it.N === 1 ? 'Baryons' : 'Nuclei';
  const d = XP[it.sp], q = typeof Q_CONTENT !== 'undefined' && Q_CONTENT[it.sp];
  if (d.hypo) return 'Hypothetical'; // (1.39; before Bosons: the Z′, 1.39.1)
  if (d.ew) return 'Bosons';
  if (q) return q.length === 2 ? 'Mesons' : q.length === 3 ? 'Baryons' : 'Multiquarks';
  if (/^(mu|tau)[+-]$/.test(it.sp)) return 'Leptons';
  return 'Exotic';
}

/* ---- unstable particles in flight: W.exo. They fly at their true speed, curve in magnetic fields, and decay with
   their mean life stretched by time dilation (γτ), on the same clock as radioactive decay (W.warp speeds both). A
   π⁰ lives 8.4×10⁻¹⁷ s, about 25 nm of flight: it decays in the chamber; charged pions, kaons and muons live
   nanoseconds to microseconds and leave it, as in a real detector, unless decay is sped up. */
function addExo(sp, x, y, KE, ux, uy, m, z = 0, uz = 0) { // (z, uz: 3-D, 1.24)
  const d = XP[sp];
  const o = { id: W.nextId++, sp, lab: d.lab, m: m || d.m, ev: _evTag, root: _evRoot, q: d.q, x, y, ux, uy, KE: Math.max(0, KE), gam: 1, v: 0, born: W.rt, bx0: x, by0: y, dead: false, trk: null };
  if (W.d3) { const L = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; o.ux = ux / L; o.uy = uy / L; o.uz = uz / L; o.z = z; o.bz0 = z; }
  exoSpeed(o);
  o.trk = { pts: [x, y], ts: [W.rt], tt: [W.t], c: d.col, w: d.q ? 1.4 : 1.1, t0: W.rt, upd: W.rt, dash: !d.q };
  if (W.d3) o.trk.pz = [z];
  keepTrack(o.trk);
  W.exo.push(o);
  if (sp === 'mu+' && RP.mu) muSpinInit(o, KE >= 1 ? [o.ux, o.uy, o.uz || 0] : null); // (Muonium as hydrogen: its spin, for μSR, 1.27)
  return o;
}
/* An unstable particle given a velocity (Å/tu) by hand, the Grab tool's throw (1.28.1): its kinetic energy from the
   speed, relativistically, and its direction. */
function exoSetVel(o, u, v) {
  const b = Math.min(0.999999, v / PHYS.C), g = 1 / Math.sqrt(1 - b * b);
  o.KE = v > 0 ? (g - 1) * o.m * MEV : 0;
  if (v > 0) { o.ux = u[0] / v; o.uy = u[1] / v; if (W.d3) o.uz = u[2] / v; }
  exoSpeed(o);
}
/* The Push/Pull tool on what flies in W.exo (1.39.6; the owner: "the attract tool does not work on a few things, like
   muonic atoms"): muonic atoms, muonium, positronium, pions, kaons, hyperons, the hypothetical ones. The same well as
   the atoms' (toolForces: U = s·(d/R)² attracting, |s|·(1 − d/R)² repelling, the same for every particle), its force
   over the step given to the momentum, relativistically (pc in eV: F·h·c). A beam's and one stopped in matter are left. */
function exoPull(o, h) {
  const t = W.tool; if (!t || t.type !== 'pull' || o.xb || o.stop || !(h > 0)) return;
  const d3 = W.d3, dx = t.x - o.x, dy = t.y - o.y, dz = d3 ? (t.z || 0) - o.z : 0, d2 = dx * dx + dy * dy + dz * dz, R = t.R, R2 = R * R;
  if (d2 > R2 || d2 < 1e-8) return;
  const r = Math.sqrt(d2), U0 = Math.abs(t.s), F = t.s > 0 ? 2 * U0 * r / R2 : -2 * U0 * (1 - r / R) / R, k = F * h * PHYS.C / r;
  const mc2 = o.m * MEV, K = Math.max(0, o.KE), pc = Math.sqrt(K * (K + 2 * mc2));
  const px = pc * o.ux + k * dx, py = pc * o.uy + k * dy, pz = d3 ? pc * (o.uz || 0) + k * dz : 0, pm = Math.sqrt(px * px + py * py + pz * pz);
  if (!(pm > 0)) return;
  o.ux = px / pm; o.uy = py / pm; if (d3) o.uz = pz / pm;
  o.KE = pm * pm / (Math.sqrt(pm * pm + mc2 * mc2) + mc2); // (√(p²c² + m²c⁴) − mc², without the cancellation)
  exoSpeed(o);
}
/* (1.41.1, item 126; the owner: "exotic things aren't affected by the heat bath either") The heat bath stands for the
   matter round the box, and an atom feels it as the friction and random kicks of Langevin's equation (outerB). A
   particle in flight feels it as far as it meets matter: exotic atoms (μp, positronium, protonium, pionium), charged
   particles, hadrons and the hypotheticals that interact (strangelets, R-hadrons, monopoles, glueballs, sexaquarks,
   leptoquarks) the same way as an atom, while it is as slow as an atom the bath still holds (V_FAST_ON: faster ones fly
   on as fast atoms do); those that barely touch matter (WIMPs, neutralinos, axions, dark photons, Z′, sterile and heavy
   neutrinos, millicharged particles, micro black holes) not at all. What the bath gives is taken from it (ledger.bath),
   as the path-integral rings' thermostat books it. */
const EXO_NOBATH = new Set(['wimp', 'neut', 'axion', 'Ap', 'Zp', 'nuS', 'HNL', 'mCP', 'mCPb', 'BH']);
function exoBath(o, h) {
  if (o.dead || o.xb || o.stop || o.xaDone || !(o.v < V_FAST_ON) || EXO_NOBATH.has(o.sp)) return;
  const d = XP[o.sp]; if (!d || d.res) return;
  const mu = o.m / PHYS.AMU_MEV, c1 = Math.exp(-W.gamma * h), c2 = Math.sqrt(Math.max(0, 1 - c1 * c1)), sg = Math.sqrt(PHYS.KB * W.T / mu), d3 = W.d3;
  const k0 = o.KE / (o.m * MEV), K0 = o.KE, v = PHYS.C * Math.sqrt(k0 * (k0 + 2)) / (1 + k0), vx = c1 * v * o.ux + c2 * sg * gauss(), vy = c1 * v * o.uy + c2 * sg * gauss(), vz = d3 ? c1 * v * (o.uz || 0) + c2 * sg * gauss() : 0;
  const vm = Math.sqrt(vx * vx + vy * vy + vz * vz);
  if (vm > 0) { o.ux = vx / vm; o.uy = vy / vm; if (d3) o.uz = vz / vm; }
  const b2 = Math.min(vm / PHYS.C, 0.999999) ** 2, sq = Math.sqrt(1 - b2); o.KE = o.m * MEV * b2 / (sq * (1 + sq)); o.gam = 1 / sq; o.v = vm; // (γ − 1 and the speed without the cancellations that lost a monopole's 10¹³ eV rest energy's last digits: exoSpeed's 1 − 1/γ²)
  W.ledger.bath -= o.KE - K0; // (the bath gave it, or took it)
}
function exoSpeed(o) { const g = 1 + o.KE / (o.m * MEV); o.gam = g; o.v = PHYS.C * Math.sqrt(Math.max(0, 1 - 1 / (g * g))); }
/* Lab › Time › "Let the shortest-lived show" (W.minShow 1 or 2): a particle that would decay before it is seen (a
   resonance within a proton's width, a π⁰ or Σ⁰ within nanometres) is held until it has flown a few ångströms or a
   moment of watching has passed, whichever comes first; then it decays as it would have. Its products, and so every
   tally, are the same; only where the decay happens moves, and that is shown while it is on. */
const MIN_SHOW = [null, { d: 2, t: 0.4 }, { d: 6, t: 1.2 }];
function exoHeld(o) {
  const m = MIN_SHOW[W.minShow | 0];
  return !!m && W.rt - o.born < m.t && Math.hypot(o.x - o.bx0, o.y - o.by0) < m.d;
}
/* ---- (1.40.1, item 125; the owner: "make atoms able to be orbited by any negative particle they technically could be
   orbited by") Slow charged unstable particles feel Coulomb's law. An unstable particle in flight below XQ_EMAX (200 eV, its motion
   and pull together), charged, not a beam's, not stopped, not a resonance, pulls and is pulled by every net
   charge among the atoms (ions, bare nuclei, free electrons and positrons: a neutral atom does not pull, as free
   electrons see no partial charges, engine.js qx) and by the others of its kind. Its energy is in totalEnergy
   (xqEnergy); the atoms feel it in the force pass (xqForcesNuc), the free leptons on every inner step too
   (xqForcesLep, with inner steps short enough near it); it flies through the pull of everything else where that is
   (xqFly), and once all have flown the atoms' pull is brought up to where they went (xqRefresh). */
const XQ_EMAX = 200, XQ_SN = 0.01, XQ_SL = 0.04; // (XQ_EMAX on its energy with the pull, eV: faster, an ion's pull, a few eV through its cloud, turns it no more than the scattering on the nuclei, exoScatter, already does)
let XQ_DTF = 0.1;
const xqOn = (o) => RP.exo && !o.dead && !o.xb && !!o.q && !o.stop && !o.xaDone && !(o.KE + (o._xq ? o.U || 0 : 0) >= XQ_EMAX) && !XP[o.sp].res;
const xqMd = (p) => !p.dead && !p.rad && !p.fast && !(p.k === NUC && p.Z === 0) && !!p.q;
function xqList() { const L = []; if (!RP.exo || !W.exo.length) return L; for (const o of W.exo) if (xqOn(o)) L.push(o); return L; }
/* Shifted to nothing at RC, its force too (a force that stopped short at RC kicked the atoms each time one crossed it):
   K·qq′·(f(r) − f(RC) + (r − RC)·RC·f(RC)³), f(r) = 1/√(r² + s).
   An atom with electrons (sft < 0, xqS) meets it as the game's bare nuclei meet ions (smearV): its net charge lives in
   its electron cloud, spread through a ball of BARE_SMEAR; as a point it kicked an ion's nucleus by hundreds of eV/Å as
   a muon went through its cloud. */
function xqV(qa, qb, r2, sft) {
  const r = Math.sqrt(r2);
  if (sft < 0) return PHYS.KE * qa * qb * (smearV(r) - 1 / RC + (r - RC) / (RC * RC));
  const fc = 1 / Math.sqrt(RC * RC + sft); return PHYS.KE * qa * qb * (1 / Math.sqrt(r2 + sft) - fc + (r - RC) * RC * fc * fc * fc);
}
function xqC(r2, sft) { // (−dV/dr over r, per K·qq′)
  const r = Math.sqrt(r2);
  if (sft < 0) return r > 1e-12 ? (smearF(r) - 1 / (RC * RC)) / r : 1 / (BARE_SMEAR ** 3) - 0;
  const fc = 1 / Math.sqrt(RC * RC + sft); return Math.pow(r2 + sft, -1.5) - (r > 1e-12 ? RC * fc * fc * fc / r : 0);
}
const xqS = (p) => (p.k !== NUC ? XQ_SL : p.ne > 0 ? -1 : XQ_SN); // (a free lepton, an atom or ion with electrons, a bare nucleus)
function xqDelta(a, b) { const d3 = W.d3; return minImg(b.x - a.x, b.y - a.y, d3 ? (b.z || 0) - (a.z || 0) : 0); }
/* The energy of every pair with one of them in it (in totalEnergy). */
function xqEnergy(L) {
  L = L || xqList(); if (!L.length) return 0;
  let U = 0;
  for (let k = 0; k < L.length; k++) {
    const o = L[k];
    for (const p of W.parts) { if (!xqMd(p)) continue; const [dx, dy, dz] = xqDelta(o, p), r2 = dx * dx + dy * dy + dz * dz; if (r2 < RC * RC) U += xqV(o.q, p.q, r2, xqS(p)); }
    for (let j = k + 1; j < L.length; j++) { const b = L[j], [dx, dy, dz] = xqDelta(o, b), r2 = dx * dx + dy * dy + dz * dz; if (r2 < RC * RC) U += xqV(o.q, b.q, r2, XQ_SL); }
  }
  return U;
}
function xqPairF(o, p, sft, f) { // (the force on p from o, into f)
  const [dx, dy, dz] = xqDelta(o, p), r2 = dx * dx + dy * dy + dz * dz;
  if (!(r2 < RC * RC)) return false;
  const c = PHYS.KE * o.q * p.q * xqC(r2, sft); f[0] = c * dx; f[1] = c * dy; f[2] = c * dz; f[3] = xqV(o.q, p.q, r2, sft);
  return true;
}
const _xqf = [0, 0, 0, 0];
/* What the last pass added to each atom's and free lepton's force, so that once the particles have flown it can be
   taken back and their new pull put in (xqRefresh): the next step's opening kick then pushes with the pull of where they
   are, not where they were (a stale pull's work is not booked anywhere). */
const _xqRN = [], _xqRL = new Map(), _xqRF = new Map(); // (_xqRL: the fast forces' last share (every inner step), _xqRF: the whole forces' (the force pass))
let _xqNdt = Infinity; // (the step the atoms near them allow: chooseDt)
function xqForcesNuc() { // (the atoms' share, in the force pass)
  _xqRN.length = 0; _xqNdt = Infinity;
  const L = xqList(); if (!L.length) return;
  const FX = S.fx, FY = S.fy, FZ = S.fz, d3 = W.d3;
  for (const p of W.parts) {
    if (p.k !== NUC || !xqMd(p)) continue;
    let fx = 0, fy = 0, fz = 0;
    const sf = xqS(p);
    for (const o of L) if (xqPairF(o, p, sf, _xqf)) {
      fx += _xqf[0]; fy += _xqf[1]; fz += _xqf[2];
      // (a nucleus falling toward one, a proton toward a muon: its step, as a free lepton's near it)
      const [dx, dy, dz] = xqDelta(o, p), r2 = dx * dx + dy * dy + dz * dz, re = sf < 0 ? Math.max(Math.sqrt(r2), BARE_SMEAR) : Math.sqrt(r2 + sf);
      const k = 2 * PHYS.KE * Math.abs(o.q * p.q) / (p.m * re * re * re), vx = p.vx - o.v * o.ux, vy = p.vy - o.v * o.uy, vz = d3 ? p.vz - o.v * (o.uz || 0) : 0, vr = Math.sqrt(vx * vx + vy * vy + vz * vz);
      _xqNdt = Math.min(_xqNdt, 0.05 / Math.sqrt(k), vr > 0 ? 0.03 * re / vr : Infinity);
    }
    if (fx === 0 && fy === 0 && fz === 0) continue;
    const i = p.i; FX[i] += fx; FY[i] += fy; if (d3) FZ[i] += fz; _xqRN.push(i, fx, fy, d3 ? fz : 0);
  }
}
let _xqLdt = Infinity; // (the inner step the leptons near them allow: innerDt)
function xqForcesLep(total) { // (the free leptons' share, on every inner step and in the force pass)
  _xqRL.clear(); if (total) _xqRF.clear(); _xqLdt = Infinity;
  const L = xqList(); if (!L.length) return;
  const GX = S.gx, GY = S.gy, GZ = S.gz, FX = S.fx, FY = S.fy, FZ = S.fz, d3 = W.d3, VX = S.vx, VY = S.vy, VZ = S.vz, IM = S.im;
  for (let q = 0; q < _nmdL; q++) {
    const i = _mdLI[q], p = S.obj[i]; if (!p || !xqMd(p)) continue;
    let fx = 0, fy = 0, fz = 0;
    const v = Math.sqrt(VX[i] * VX[i] + VY[i] * VY[i] + (d3 ? VZ[i] * VZ[i] : 0));
    for (const o of L) if (xqPairF(o, p, XQ_SL, _xqf)) {
      fx += _xqf[0]; fy += _xqf[1]; fz += _xqf[2];
      // (its step near one: a twentieth of the distance, and the pull's own stiffness, as the lepton pair list's)
      const [dx, dy, dz] = xqDelta(o, p), r2 = dx * dx + dy * dy + dz * dz + XQ_SL, k = 2 * PHYS.KE * Math.abs(o.q * p.q) * IM[i] / Math.pow(r2, 1.5);
      _xqLdt = Math.min(_xqLdt, 0.02 / Math.sqrt(k), v > 0 ? 0.02 * Math.sqrt(r2) / v : Infinity);
    }
    if (fx === 0 && fy === 0 && fz === 0) continue;
    if (!d3) fz = 0;
    GX[i] += fx; GY[i] += fy; if (d3) GZ[i] += fz;
    if (total) { FX[i] += fx; FY[i] += fy; if (d3) FZ[i] += fz; }
    _xqRL.set(i, [fx, fy, fz]); if (total) _xqRF.set(i, [fx, fy, fz]);
  }
}
function xqRefresh() { // (after the unstable particles flew: the atoms' and leptons' pull from where they are now)
  const FX = S.fx, FY = S.fy, FZ = S.fz, GX = S.gx, GY = S.gy, GZ = S.gz, d3 = W.d3;
  const rn = _xqRN.slice();
  for (let k = 0; k < rn.length; k += 4) { const i = rn[k]; FX[i] -= rn[k + 1]; FY[i] -= rn[k + 2]; if (d3) FZ[i] -= rn[k + 3]; }
  for (const [i, [fx, fy, fz]] of _xqRL) { GX[i] -= fx; GY[i] -= fy; if (d3) GZ[i] -= fz; }
  for (const [i, [fx, fy, fz]] of _xqRF) { FX[i] -= fx; FY[i] -= fy; if (d3) FZ[i] -= fz; }
  xqForcesNuc();
  xqForcesLep(true); // (both: the whole force and the fast part hold the same pull, as after a force pass)
}
/* Which of them pull this step (o._xq), before any of them flies. */
function xqKicks() {
  const L = xqList();
  for (const o of W.exo) o._xq = false;
  for (const o of L) o._xq = true;
  _xqAny = L.length > 0;
  return L.length;
}
/* Its flight through the pull of everything else where it is now (the atoms have flown this step already; the others
   of its kind where they are, flown or not): velocity Verlet in steps short enough for the nearest charge, so the energy
   it gains is the energy the pull loses. One by one, each in a field that stands still while it moves: the sum is kept. */
function xqField(o, nb, out) {
  let fx = 0, fy = 0, fz = 0, U = 0, rmin = 1e9;
  for (const [p, sft] of nb) {
    const [dx, dy, dz] = xqDelta(o, p), r2 = dx * dx + dy * dy + dz * dz;
    if (!(r2 < RC * RC)) continue;
    const c = PHYS.KE * o.q * p.q * xqC(r2, sft); fx -= c * dx; fy -= c * dy; fz -= c * dz; U += xqV(o.q, p.q, r2, sft);
    const re = Math.sqrt(r2 + sft); if (re < rmin) rmin = re;
  }
  out[0] = fx; out[1] = fy; out[2] = W.d3 ? fz : 0; out[3] = U; out[4] = rmin;
}
const _xqF = [0, 0, 0, 0, 0];
function xqKickP(o, F, t) { // (its momentum given the push F over t: as exoPull's)
  const d3 = W.d3, c = PHYS.C * t, mc2 = o.m * MEV, K = Math.max(0, o.KE), pc = Math.sqrt(K * (K + 2 * mc2));
  const px = pc * o.ux + F[0] * c, py = pc * o.uy + F[1] * c, pz = d3 ? pc * (o.uz || 0) + F[2] * c : 0, pm = Math.sqrt(px * px + py * py + pz * pz);
  if (!(pm > 0)) { o.KE = 0; exoSpeed(o); return; }
  o.ux = px / pm; o.uy = py / pm; if (d3) o.uz = pz / pm;
  o.KE = pm * pm / (Math.sqrt(pm * pm + mc2 * mc2) + mc2); exoSpeed(o);
}
function xqNb(o, h) { // (the charges it can come within RC of this step)
  const nb = [], reach = RC + Math.max(o.v, 30) * h + 1;
  for (const p of W.parts) { if (!xqMd(p)) continue; const [dx, dy, dz] = xqDelta(o, p); if (dx * dx + dy * dy + dz * dz < reach * reach) nb.push([p, xqS(p)]); }
  for (const b of W.exo) if (b !== o && b._xq && !b.dead && xqOn(b)) nb.push([b, XQ_SL]);
  return nb;
}
/* Turned back by a wall, it lands a little way from where it flew to: its pull there, paid from its motion (or, where
   that is too little, the wall's: the books' nuclear ledger, as an event's). */
function xqWallFix(o) {
  if (!o._xq || o.dead) return;
  const F = _xqF; xqField(o, xqNb(o, 0), F);
  const dU = F[3] - (o.U || 0), K = o.KE - dU;
  if (K >= 0) { o.KE = K; exoSpeed(o); } else W.ledger.nuc += dU;
  o.U = F[3]; o._rm = F[4];
  if (_xqU !== null) _xqU += dU; // (paid here)
}
function xqFly(o, h, drift) {
  const nb = xqNb(o, h);
  o._h = h;
  if (!nb.length) { drift(o, h); o.U = 0; o._rm = 0; return; }
  const F = _xqF; xqField(o, nb, F);
  const U0 = F[3];
  let rem = h;
  for (let k = 0; k < 4000 && rem > 1e-15; k++) {
    const v = Math.max(o.v, Math.sqrt(2 * Math.max(-F[3], 1) / (o.m / PHYS.AMU_MEV))); // (at least the speed its well's depth would give)
    const t = Math.min(rem, 0.02 * F[4] / v), E = o.KE + F[3];
    xqKickP(o, F, t / 2); drift(o, t); xqField(o, nb, F); xqKickP(o, F, t / 2);
    // (Verlet's own error, (step/r)² of the energy, made good on its speed: in a field that stands still its energy is
    // kept, and so the sum is kept exactly; where that would leave it less than nothing, near where it turns, Verlet's)
    const K = E - F[3]; if (K >= 0 && Math.abs(K - o.KE) < 0.05 * (o.KE + 1)) { o.KE = K; exoSpeed(o); }
    rem -= t;
  }
  if (rem > 1e-15) { drift(o, rem); xqField(o, nb, F); }
  o.U = F[3]; o._rm = F[4];
  if (_xqU !== null) _xqU += F[3] - U0; // (its flight's share: the motion's, not an event's)
}
/* The step it allows the atoms (chooseDt): the atoms feel its pull jump from where it was to where it is once a step,
   so a step in which it crosses a good part of its distance to the nearest charge would kick them unevenly. */
function xqDt(o) {
  if (!o._xq || !(o._rm > 0)) return Infinity;
  const v = Math.max(o.v, Math.sqrt(2 * Math.max(-(o.U || 0), 1) / (o.m / PHYS.AMU_MEV)));
  return XQ_DTF * o._rm / v;
}
/* The books (1.40.1). Between the step's start and the end of its atoms' motion (integrate) the pull changes only by
   that motion, which its forces pay. From there on (xqMark: its value then), everything that changes it is an event
   (the atoms' events, the fast electrons', ionization by the particles in flight, captures, decays, walls) except the
   flights themselves, whose share each adds as it flies (xqFly, exact: each flies in a field that stands still); at
   the step's end (xqClose) the rest is the events', booked to the nuclear ledger as an event's energy is. A capture
   takes its own pull into its cascade (xqTake). */
let _xqU = null, _xqAny = false, _xqS0 = null; // (_xqAny: some pull this step, xqKicks; _xqS0: the charges the step began with)
/* (The atoms' motion can carry events too: a free electron's inner step ionizes an atom, a molecule loses a proton.
   So the step's start keeps the charges (xqSnap); at the mark their pull where everything now is is the motion's,
   and the difference from the pull with the charges as they are now is those events'.) */
function xqSnap() {
  _xqS0 = null; _xqU = null;
  const L = xqList(); if (!L.length) return;
  const ps = []; for (const p of W.parts) if (xqMd(p)) ps.push([p, p.q, xqS(p)]);
  _xqS0 = { L: L.map(o => [o, o.q]), ps };
}
function xqMark() {
  const Unow = RP.exo && W.exo.length ? xqEnergy() : 0;
  if (_xqS0) {
    let Uref = 0; const L = _xqS0.L;
    for (let k = 0; k < L.length; k++) {
      const [o, q] = L[k]; if (o.dead) continue;
      for (const [p, qp, sft] of _xqS0.ps) { const [dx, dy, dz] = xqDelta(o, p), r2 = dx * dx + dy * dy + dz * dz; if (r2 < RC * RC) Uref += xqV(q, qp, r2, sft); }
      for (let j = k + 1; j < L.length; j++) { const [b, qb] = L[j]; if (b.dead) continue; const [dx, dy, dz] = xqDelta(o, b), r2 = dx * dx + dy * dy + dz * dz; if (r2 < RC * RC) Uref += xqV(q, qb, r2, XQ_SL); }
    }
    W.ledger.nuc += Unow - Uref;
  } else W.ledger.nuc += Unow; // (none at the step's start: all of it appeared by events)
  _xqS0 = null; _xqU = Unow;
}
function xqTake(o) { if (_xqU !== null && o._xq) _xqU -= o.U || 0; } // (what o's capture took with it, already in its books)
function xqClose() {
  if (_xqU === null) return;
  W.ledger.nuc += (RP.exo && W.exo.length ? xqEnergy() : 0) - _xqU;
  _xqU = null;
}
function moveExos(dt, id0) {
  if (RP.aq || W.count.eaq) eaqTick(dt); // (hydrated electrons, 1.29 item 59; in 3-D too)
  xqKicks(); // (slow charged ones: their pulls, 1.40.1)
  if (W.d3) return moveExos3(dt, id0); // (3-D, 1.24)
  if (W.muBound && W.muBound.length) muBoundTick(dt);
  if (W.muAtoms && W.muAtoms.length) muoniumTick(dt);
  for (let i = 0; i < W.exo.length; i++) { const o = W.exo[i]; if (!o.dead && XP[o.sp].res && !W.ultra && !deepSlow()) { if (exoHeld(o)) o.wait = true; else decayExo(o); } } // (resonances: gone within a proton's width, whatever the decay clock)
  const n0 = W.exo.length;
  if (!n0) return 0;
  let nXb = 0;
  const clock = W.decayOn ? dt * PHYS.TU_S * W.warp : 0, hw = W.box.w / 2, hh = W.box.h / 2; // (proper seconds per lab second: 1/γ)
  for (let i = 0; i < n0; i++) {
    const o = W.exo[i];
    if (o.dead || (id0 !== undefined && o.id >= id0)) continue; // (born this step: it flies from the next one, which slow motion and the step chooser have shortened for it)
    if (o.sp === 'Pn') { if (o.pnT0 === undefined) o.pnT0 = W.t; if (W.t - o.pnT0 >= PN_T) { pnAnnih(o); continue; } } // (protonium: its spiral done, it annihilates; one from a save or undo, which keep no clock, starts its fall again, 1.28.3)
    let h = dt, dec = false;
    if (clock > 0) {
      const tl = XP[o.sp].tau * o.gam, P = 1 - Math.exp(-clock / tl);
      if (rnd() < P) { dec = true; h = dt * Math.min(1, -Math.log(1 - rnd() * P) * tl / clock); } // when in the step it goes
    }
    const d = XP[o.sp], x0 = o.x, y0 = o.y;
    if (dec && exoHeld(o)) { dec = false; h = dt; o.wait = true; } // (held to be seen: it flies the whole step, and may decay in a later one)
    if (W.tool && W.tool.active && !o.xb) exoPull(o, h); // (the Push/Pull tool, 1.39.6)
    if (W.gamma > 0 && h > 0) exoBath(o, h); // (the heat bath, 1.41.1 item 126)
    if ((d.hypo || d.remnant) && !o.xb && W.wall !== 'open') { if (hypoFly(o, d, h)) continue; } // (kept in a closed box, in short steps, 1.39.1 item 105)
    else if (o.xb) { moveExoBeam(o, h); nXb++; } else flyExo(o, h);
    if (W.objs.length && !o.xb && !o._sub && objExo(o, x0, y0)) continue; // (placed objects: props.js)
    if (o.wait && (o.x < -hw || o.x > hw || o.y < -hh || o.y > hh)) { o.x = clamp(o.x, -hw, hw); o.y = clamp(o.y, -hh, hh); dec = true; } // (one held back that reaches the wall decays there: it would have inside)
    if (d.res && !dec && !W.ultra && !deepSlow()) continue; // (a held resonance: only flies) (ultra-realistic: resonances fly and decay on the clock, with their own mean lives, ħ/Γ)
    if (o.x < -hw || o.x > hw || o.y < -hh || o.y > hh) {
      const kept = d.atom || d.xat || d.hyp || d.hypo || d.remnant || d.muonium || d.ps || d.pn || ((o.sp === 'mu-' || o.sp === 'mu+' || o.sp === 'K-' || H_STOP.has(o.sp)) && o.KE < 2 * MU_STOP);
      if (kept && W.wall === 'wrap') { if (Math.abs(o.x) > hw) o.x -= Math.sign(o.x) * 2 * hw; if (Math.abs(o.y) > hh) o.y -= Math.sign(o.y) * 2 * hh; } // (a periodic box: across, as atoms go (the trail is drawn across the edge as theirs is); muonic hydrogen left the box there, its energy escaped, 1.26 bug fix)
      else if (!(kept && W.wall === 'reflect')) { exoLeaves(o); continue; } // (a slow muon would stop in the wall's matter: kept in instead)
      else if (Math.abs(o.x) > hw) { o.x = Math.sign(o.x) * (2 * hw - Math.abs(o.x)); o.ux = -o.ux; } // (muonic hydrogen, slow and neutral, bounces off the walls as atoms do)
      if (Math.abs(o.y) > hh) { o.y = Math.sign(o.y) * (2 * hh - Math.abs(o.y)); o.uy = -o.uy; }
      if (o._xq && W.wall === 'reflect') xqWallFix(o); // (1.40.1)
    }
    if (d.ps && !dec && clock > 0 && psMatter(o, clock)) continue; // (positronium in matter: pick-off, spin conversion, 1.27)
    if (o.spin && RP.mu) muSpinTurn(o, clock * h / dt / o.gam); // (μSR: the μ⁺'s spin precesses, in its own time, up to its decay, 1.27)
    if (dec) { if (d.hyp) hypDecay(o); else decayExo(o); continue; }
    if (o.xb) { if (o.caught && !inDetector(W.collider || {}, o.x, o.y)) { o.fate = 'stopped in the detector'; exoLeaves(o, 'qObj'); } continue; } // (a beam's: in the ring's vacuum; thrown out of the beam, the detector stops it)
    if (o._sub) o._sub = false; // (hypoFly met everything on its way already)
    else if (d.dark && darkStep(o, d, x0, y0, 0, h)) continue; // (1.39, item 103)
    if (HYPO_HAD.has(o.sp) && !o.dead) hypoHadHits(o, x0, y0, 0); // (1.39.6)
    const xa = RP.exo && XA_SPS.has(o.sp);
    if (xa) { if (xaStep(o)) continue; } // (the realistic-particle switch: caught at tens of eV into an orbit, 1.27)
    else {
    if (o.sp === 'mu-' && o.KE < MU_STOP && muStop(o)) continue;
    if (o.sp === 'K-' && o.KE < MU_STOP && kStop(o)) continue;
    if (H_STOP.has(o.sp) && o.KE < MU_STOP && hStop(o)) continue;
    }
    if (o.sp === 'mu+' && o.KE < MU_STOP && !o.muTried && muoniumForm(o)) continue;
    if (o.sp === 'mu+' && o.KE < MU_STORE && muToStore(o)) continue; // (slow: a bare μ⁺ among the atoms, pulled by every charge, 1.39.6 item 123)
    if (d.strong === undefined) d.strong = strongExo(o.sp);
    if (d.strong && !(xa && o.KE < MU_STOP) && exoHits(o, x0, y0)) continue; // (slowing on below 2 keV to its capture, 1.27: no nuclear hits at the enlarged reach, 0.35 Å, which would end most pions and kaons on the way; at the nucleus's true size a slow one meets a nucleus in flight about once in 10⁹)
    if (d.atom) muAtomScatter(o, x0, y0);
    if (d.atom && clock > 0) { if (d.anti) ccRun(o, () => muAtomTick(o, clock), { pre: 'Muon-catalysed fusion (antimatter): ' }); else muAtomTick(o, clock); } // (antimatter's mirror, 1.39.6)
    if (RP.exo && d.atom && !o.dead && clock > 0) { if (d.anti) ccRun(o, () => xaTransfer(o, clock)); else xaTransfer(o, clock); } // (its muon to a heavier atom beside it, 1.27)
  }
  if (W.step % 8 === 0 || W.exo.length > MAX_EXO) { let j = 0; for (const o of W.exo) if (!o.dead) W.exo[j++] = o; W.exo.length = j; }
  return nXb;
}
function flyExo(o, h) {
  const x0 = o.x, y0 = o.y;
  if (o._xq) xqFly(o, h, exoDrift); else exoDrift(o, h); // (slow and charged: pulled on its way, 1.40.1)
  exoTrack(o);
  if (o.q && o.v > 0) exoIonize(o, x0, y0); // (charged: it ionizes what it passes, and slows)
  if (o.q && o.v > 0 && !o.dead) exoScatter(o, x0, y0); // (and is turned a little by every nucleus it passes, 1.15)
}
function exoDrift(o, h) {
  const mu = o.m / PHYS.AMU_MEV;
  let rem = h;
  for (let k = 0; k < 64 && rem > 1e-15; k++) {
    let s = rem, om = 0;
    if (o.q) { const B = Bfield(o.x, o.y, null); if (B) { om = o.q * B * PHYS.LOR / (o.gam * mu); if (Math.abs(om) * s > 0.2) s = 0.2 / Math.abs(om); } }
    if (om) [o.ux, o.uy] = turn2(o.ux, o.uy, -om * s / 2);
    o.x += o.ux * o.v * s; o.y += o.uy * o.v * s;
    if (om) [o.ux, o.uy] = turn2(o.ux, o.uy, -om * s / 2);
    rem -= s;
  }
}
function exoTrack(o) {
  const t = o.trk, n = t.pts.length;
  if (t.pz) { if (Math.abs(t.pts[n - 2] - o.x) + Math.abs(t.pts[n - 1] - o.y) + Math.abs(t.pz[t.pz.length - 1] - o.z) > 0.4) { t.pts.push(o.x, o.y); t.pz.push(o.z); if (t.ts) { t.ts.push(W.rt); t.tt.push(W.t); } if (t.pts.length > 800) trkThin(t); } t.upd = W.rt; return; } // (3-D, 1.24)
  if (Math.abs(t.pts[n - 2] - o.x) + Math.abs(t.pts[n - 1] - o.y) > 0.4) { t.pts.push(o.x, o.y); if (t.ts) { t.ts.push(W.rt); t.tt.push(W.t); } if (t.pts.length > 800) trkThin(t); }
  t.upd = W.rt;
}
/* ---- 3-D (1.24; the owner: "the rest of the particles in 3-D, like pions and such"). Unstable particles (pions, kaons,
   muons, hyperons …) fly in depth (o.z, o.uz): straight, or turned about the magnetic field's axis (B3U, as the flat
   flight turns them about z); they ionize the atoms they pass and are scattered by their nuclei along a line in 3-D
   (exoIonize3, exoScatter3, the flat game's rules); they leave through the six faces, and decay in flight or at rest.
   Since 1.25 every event works on four-momenta [E, px, py, pz] in a 3-D world (the helpers at the top of this file take
   either length): a decay's products from 3-D phase space (phaseSpace3, GENBOD with its weights; 1.24 turned the flat
   phase space's plane to a random orientation), boosted to the lab (boost3), so energy and momentum are kept exactly in
   three directions and a decay at rest is isotropic. The nuclear side as in the flat game (1.25): a stopped μ⁻ makes a
   muonic atom (muonic hydrogen flies, scatters, moves to heavier isotopes and fuses; in a heavier atom it decays in orbit
   or is captured by the nucleus), a stopped K⁻, π⁻, Σ⁻, Ξ⁻ or Ω⁻ is absorbed by a nucleus (a nuclear star, sometimes a
   hypernucleus), a slow μ⁺ may take an electron (muonium, an atom in MD), and strongly interacting particles meet the
   nuclei on their path (hadronHit, exoHits3). */
const B3U = { x: ['uy', 'uz'], y: ['uz', 'ux'], z: ['ux', 'uy'] };
function boost3(E, px, py, pz, bx, by, bz, g0) { // (g0: as boost's, 1.26)
  const b2 = bx * bx + by * by + bz * bz;
  if (!(b2 > 1e-30)) return [E, px, py, pz];
  const g = g0 && b2 > 0.9999 ? g0 : 1 / Math.sqrt(1 - b2), bp = bx * px + by * py + bz * pz, k = ((g - 1) * bp / b2 - g * E);
  return [g * (E - bp), px + k * bx, py + k * by, pz + k * bz];
}
/* spawnItems with four-momenta [E, px, py, pz] at (x, y, z). */
function spawnItems3(items, moms, x, y, z) {
  const made = { ps: [], xs: [], rays: [], lost: 0, z3: z };
  for (let i = 0; i < items.length; i++) {
    const it = items[i], P = moms[i], m = massOf(it);
    if (P.length < 4) { PS3.flat++; P[3] = 0; } // (a flat four-momentum reaching the 3-D world: a path not yet in 3-D; counted for the tests, 1.25)
    const pm = Math.sqrt(P[1] * P[1] + P[2] * P[2] + P[3] * P[3]);
    let ux, uy, uz;
    if (pm > 1e-12) { ux = P[1] / pm; uy = P[2] / pm; uz = P[3] / pm; } else { const u = rndDir(); ux = u[0]; uy = u[1]; uz = u[2]; }
    const K = Math.max(0, P[0] - m) * MEV, ox = x + ux * 0.08, oy = y + uy * 0.08, oz = z + uz * 0.08;
    if (it.t === 'g' || it.t === 'v') { if (it.t === 'g') pairAdd(_evTag, 'g', P); made.rays.push([it, P[0] * MEV, ux, uy, uz]); continue; }
    if (it.t === 'x' ? W.exo.length >= MAX_EXO : W.parts.length >= MAX_PARTS) { made.lost += P[0] * MEV; chargeTo(itemQ(it), 'qOut'); continue; } // (and its charge, 1.27 bug 15)
    if (it.Z > Z_MAX) { made.lost += P[0] * MEV; chargeTo(itemQ(it), 'qOut'); continue; }
    // (antinucleons and antinuclei: made here in depth since 1.29 item 57, antimatter now being in 3-D; they left the books as escaped energy before)
    if (it.t === 'x' && it.sp === 'Mu') { const q = addMuonium(ox, oy, K, ux, uy, it.ne === undefined ? 1 : it.ne, oz, uz); made.ps.push(q); continue; } // (muonium: an atom in MD, in depth, 1.25; ne 0: a bare μ⁺, 1.39.6)
    if (it.t === 'x') { const o = addExo(it.sp, ox, oy, K, ux, uy, it.m, oz, uz); if (it.ewAx) o.ewAx = it.ewAx; made.xs.push(o); pairNote(o); continue; }
    if (it.t === 'e') pairAdd(_evTag, it.q < 0 ? 'e-' : 'e+', P); // (1.39.3 item 116)
    const q = it.t === 'e' ? addLepton(it.q < 0 ? ELEC : POS, ox, oy, 0, 0, oz) : addNuc(it.Z, it.N, it.ne || 0, ox, oy, 0, 0, it.anti, oz);
    setMotion(q, K, ux, uy, 0, 0, uz);
    if (!q.trk && K > 2000) startTrack(q);
    made.ps.push(q);
  }
  return made;
}
function decayExo3(o) {
  if (XP[o.sp].bsm) { bsmDecay(o); return; } // (an R-hadron, a black hole: 1.39.1 item 108)
  if (!XP[o.sp].dec.length) { exoLeaves(o); return; } // (a stable one, 1.39: none come here)
  if (XP[o.sp].ew) { ewDecay(o); return; } // (W and Z bosons, 1.27)
  if (XP[o.sp].ps) { psDecay(o); return; } // (positronium, 1.27)
  if (o.spin && RP.mu && o.sp === 'mu+') { muExoDecay(o); return; } // (μSR, 1.27)
  const d = XP[o.sp], toks = pickBr(RP.res ? resOpen(o) : d.dec), items = toks.map(item); // (1.27, as decayExo)
  if (RP.res) resItems(items, o.m);
  const ms = items.map(massOf);
  const vs = phaseSpace(o.m, ms); // (3-D phase space, 1.25; 1.24 turned the flat one's plane at random)
  if (!vs) { exoLeaves(o); return; }
  const b = o.v / PHYS.C, bx = b * o.ux, by = b * o.uy, bz = b * o.uz;
  const S = nucBegin([]);
  o.dead = true;
  const keepTag = _evTag, keepRoot = _evRoot; _evTag = o.ev; _evRoot = o.root || o.ev;
  const made = spawnItems3(items, vs.map(v => boost3(v[0], v[1], v[2], v[3], -bx, -by, -bz, o.gam)), o.x, o.y, o.z); // (its γ itself: from 1 − β² it kept ~10⁻⁶ of itself at γ ≈ 10⁵, the products of a PeV event's debris 0.1–0.9 MeV off over their decays, 1.26)
  _evTag = keepTag; _evRoot = keepRoot;
  polPS0(o, items, made); // (Photon polarization: π⁰, η → 2γ at right angles, 1.27 item 27)
  closeEvent(S, made, o.x, o.y, o.KE + o.m * MEV, o.m * MEV);
  W.count.decay++;
  const txt = `${o.lab} → ${summarize(items)}`, life = d.tau * o.gam;
  o.fate = `decayed: ${txt}`;
  flash(o.x, o.y, d.col, EXO_QUIET.has(o.sp) ? 2 : 3.5, 0.35, o.z);
  tally(items, [], `Decay in flight: ${txt}`);
  if (!EXO_QUIET.has(o.sp)) {
    nucEvent('pdecay', o.x, o.y, `Decay in flight: ${txt}`, [{ x: o.x, y: o.y, k: 'x', rd: 0.12, lbl: o.lab }], `mean life ${fmtTime(d.tau)}, ${fmtTime(life)} at its speed${boostTag()}`);
    log('nuc', `Decay in flight: ${txt} (mean life ${fmtTime(d.tau)}, γ = ${fmtNum(o.gam, 3)})`);
  } else log('nuc', `Decay: ${txt}`);
}
function flyExo3(o, h) {
  const x0 = o.x, y0 = o.y, z0 = o.z;
  if (o._xq) xqFly(o, h, exoDrift3); else exoDrift3(o, h); // (1.40.1)
  exoTrack(o);
  if (o.q && o.v > 0) exoIonize3(o, x0, y0, z0);
  if (o.q && o.v > 0 && !o.dead) exoScatter3(o, x0, y0, z0);
}
function exoDrift3(o, h) {
  const mu = o.m / PHYS.AMU_MEV, P = B3U[W.Bax3] || B3U.z, a = P[0], c = P[1];
  let rem = h;
  for (let k = 0; k < 64 && rem > 1e-15; k++) {
    let s = rem, om = 0;
    if (o.q) { const B = Bfield3(o.x, o.y, o.z); if (B) { om = o.q * B * PHYS.LOR / (o.gam * mu); if (Math.abs(om) * s > 0.2) s = 0.2 / Math.abs(om); } }
    if (om) [o[a], o[c]] = turn2(o[a], o[c], -om * s / 2);
    o.x += o.ux * o.v * s; o.y += o.uy * o.v * s; o.z += o.uz * o.v * s;
    if (om) [o[a], o[c]] = turn2(o[a], o[c], -om * s / 2);
    rem -= s;
  }
}
/* The atoms within R of the segment (x0, y0, z0) → (x1, y1, z1), nearest the start first: [t, atom, distance]. */
const _hits3 = [];
function segTargets3(x0, y0, z0, x1, y1, z1, R, filter) {
  _hits3.length = 0;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L2 = dx * dx + dy * dy + dz * dz;
  if (!(L2 > 0)) return _hits3;
  const lo = [Math.min(x0, x1) - R, Math.min(y0, y1) - R, Math.min(z0, z1) - R], hi = [Math.max(x0, x1) + R, Math.max(y0, y1) + R, Math.max(z0, z1) + R];
  const test = (p) => {
    if (p.dead || p.x < lo[0] || p.x > hi[0] || p.y < lo[1] || p.y > hi[1] || p.z < lo[2] || p.z > hi[2] || !filter(p)) return;
    const px = p.x - x0, py = p.y - y0, pz = p.z - z0, t = (px * dx + py * dy + pz * dz) / L2;
    if (t < 0 || t >= 1) return;
    const ex = px - t * dx, ey = py - t * dy, ez = pz - t * dz, b2 = ex * ex + ey * ey + ez * ez;
    if (b2 < R * R) _hits3.push([t, p, Math.sqrt(b2)]);
  };
  // (bug fix 9 after 1.25: the cells the segment's box covers, not every particle; plus what the grid does not hold:
  // nuclei flying fast or in radiation flight since the lists were made, and particles made since)
  gridEnsure();
  // (1.39.1: a flag changed since the lists were made, a death or a nucleus turning fast or slow, used to mean every
  // particle was tested here, for the rest of the step: in a crowd of unstable particles the first ionization of a
  // step did it. It was never needed: gridEnsure builds the grid again, at the positions as they are, whenever a flag
  // has changed (its mark counts _flagGen), over the particles that were slow when the lists were made; those fast or
  // in radiation flight then are in _fastNuc and _radNuc, those made since in _late; and every caller asks for nuclei.)
  if (G.n <= 32 || !(G.cd > 0)) for (const p of W.parts) test(p);
  else {
    const m = SKIN_F, cx = (v) => Math.floor((v + G.hx) / G.cw), cy = (v) => Math.floor((v + G.hy) / G.ch), cz = (v) => Math.floor((v + G.hz) / G.cd), L = G.list;
    gridWalk3(cx(lo[0] - m), cy(lo[1] - m), cx(hi[0] + m), cy(hi[1] + m), cz(lo[2] - m), cz(hi[2] + m), (i) => { test(L[i]); });
    for (const p of _fastNuc) test(p);
    for (const p of _radNuc) test(p);
    for (const p of _late) test(p);
    if (_hits3.length > 1) { const seen = new Set(); let j = 0; for (const h of _hits3) if (!seen.has(h[1])) { seen.add(h[1]); _hits3[j++] = h; } _hits3.length = j; }
  }
  if (_hits3.length > 1) _hits3.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
  return _hits3;
}
/* (1.25) The nuclei along a particle's path this step, found once and shared by its ionization, scattering and nuclear
   hits (the three asked the same question of every atom: ~20 µs each at a thousand atoms); each takes those its filter
   keeps. Positions do not change between the three, and no nucleus is made between them. */
const _seg3 = { o: null, step: -1, k: '', hits: [] };
function segFor3(o, x0, y0, z0, filter) {
  const k = `${x0},${y0},${z0},${o.x},${o.y},${o.z}`;
  if (_seg3.o !== o || _seg3.step !== W.step || _seg3.k !== k) { _seg3.o = o; _seg3.step = W.step; _seg3.k = k; _seg3.hits = segTargets3(x0, y0, z0, o.x, o.y, o.z, 1.0, (t) => t.k === NUC && t.Z > 0 && !t.rad).slice(); } // (not a nucleus in radiation flight (a 3-D collider's, 1.36): its motion is its stored energy and direction, which these stepped kicks do not touch; one met moved the books by up to 180 eV a pass)
  return _seg3.hits.filter(h => !h[1].dead && filter(h[1]));
}
function exoIonize3(o, x0, y0, z0) {
  const beta2 = Math.max(1e-8, (o.v / PHYS.C) ** 2), z2 = o.zEff ? o.zEff * o.zEff : o.q * o.q; // (zEff: a monopole's, gβ, 1.39)
  const hits = segFor3(o, x0, y0, z0, (t) => t.ne > 0);
  let lost = 0;
  const cpm = RP.cpm, sl = cpm ? Math.hypot(o.x - x0, o.y - y0, o.z - z0) : 0; // (charged particles in matter, 1.27)
  if (cpm) cpmSeg(o, o.KE, o.m * MEV, o.zEff || Math.abs(o.q), 0, o.ux, o.uy, o.uz, sl, (x0 + o.x) / 2, (y0 + o.y) / 2, (z0 + o.z) / 2, 1.0, true);
  for (const [t, tg, b] of hits) {
    if (tg.dead || tg.ne <= 0) continue;
    if (cpm) { CPM.K = o.KE; lost += cpmAtom(tg, b, 0.0047 * z2 * tg.ne / beta2 / (1 + (b / 0.4) * (b / 0.4)), x0 + (o.x - x0) * t, y0 + (o.y - y0) * t, z0 + (o.z - z0) * t); o.KE = CPM.K; if (W.nucWin) for (const m of molecule(tg)) m.nucProd = true; if (o.KE <= 1) break; continue; }
    const w = 1 / (1 + (b / 0.4) * (b / 0.4));
    const dE = Math.min(0.3 * o.KE, 0.0047 * z2 * tg.ne / beta2 * w);
    if (dE < 0.01) continue;
    o.KE -= dE; lost += dE;
    if (W.nucWin) for (const m of molecule(tg)) m.nucProd = true;
    const ie = ionizationCost(tg), n = turn3(o.ux, o.uy, o.uz, Math.PI / 2), nx = n[0], ny = n[1], nz = n[2]; // (square to the path, at a random azimuth)
    if (dE > ie && freeElectronCount() < MAX_FREE_E && W.parts.length < MAX_PARTS) { if (ejectElectron(tg, dE - ie, nx, ny, undefined, undefined, nz)) W.count.ionize++; else dumpHeat(dE, tg, tg); }
    else { const vn = tg.vx * nx + tg.vy * ny + tg.vz * nz, a = -vn + Math.sqrt(vn * vn + 2 * dE * tg.im); tg.vx += nx * a; tg.vy += ny * a; tg.vz += nz * a; updateFast(tg); } // (exactly dE, as fastStop3: 0.7·√(2dE/m) gave about half, 1.26)
    if (o.KE <= 1) break;
  }
  if (cpm && o.KE > 1) { CPM.K = o.KE; lost += cpmCkv(x0, y0, z0, sl); o.KE = CPM.K; } // (Cherenkov light, 1.27)
  if (lost > 0) { o.KE = Math.max(0.5, o.KE); exoSpeed(o); }
}
function exoScatter3(o, x0, y0, z0) {
  const hits = segFor3(o, x0, y0, z0, () => true);
  if (!hits.length) return;
  const mc2 = o.m * MEV, E = o.KE + mc2, pc = Math.sqrt(Math.max(0, o.KE * (o.KE + 2 * mc2))), pv = pc * pc / E;
  if (!(pv > 0)) return;
  for (const [, tg, b0] of hits) {
    if (tg.dead) continue;
    const b = Math.max(b0, 0.01), Zs = tg.Z, a = tg.ne > 0 ? 0.885 * 0.529177 / Math.cbrt(Zs) : Infinity;
    let th = 2 * PHYS.KE * Math.abs(o.q) * Zs / (b * pv) * (a === Infinity ? 1 : Math.exp(-b / a));
    if (!(th > 1e-7)) continue;
    th = Math.min(th, 0.3);
    const sx = tg.x - x0, sy = tg.y - y0, sz = tg.z - z0, sp = sx * o.ux + sy * o.uy + sz * o.uz; // (toward the nucleus, square to the path)
    let nx = sx - sp * o.ux, ny = sy - sp * o.uy, nz = sz - sp * o.uz; const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (nl < 1e-9) continue; nx /= nl; ny /= nl; nz /= nl;
    const q = (tg.anti ? -1 : 1) * Math.sign(o.q), sg = q < 0 ? 1 : -1, c = Math.cos(th), s_ = Math.sin(th); // (an opposite charge pulled toward it, a like one pushed away)
    const ux = o.ux * c + sg * nx * s_, uy = o.uy * c + sg * ny * s_, uz = o.uz * c + sg * nz * s_;
    const pU = pc / (PHYS.AMU_MEV * MEV) * PHYS.C, dpx = pU * (o.ux - ux), dpy = pU * (o.uy - uy), dpz = pU * (o.uz - uz);
    const vx = tg.vx + dpx / tg.m, vy = tg.vy + dpy / tg.m, vz = tg.vz + dpz / tg.m, dK = 0.5 * tg.m * (vx * vx + vy * vy + vz * vz - tg.vx * tg.vx - tg.vy * tg.vy - tg.vz * tg.vz);
    if (!(dK < o.KE - 1)) continue;
    tg.vx = vx; tg.vy = vy; tg.vz = vz; updateFast(tg);
    o.ux = ux; o.uy = uy; o.uz = uz; o.KE -= dK;
  }
  exoSpeed(o);
}
function moveExos3(dt, id0) {
  if (W.muBound && W.muBound.length) muBoundTick(dt); // (muonic atoms and muonium in 3-D, 1.25)
  if (W.muAtoms && W.muAtoms.length) muoniumTick(dt);
  for (let i = 0; i < W.exo.length; i++) { const o = W.exo[i]; if (!o.dead && XP[o.sp].res && !W.ultra && !deepSlow()) { if (exoHeld(o)) o.wait = true; else decayExo3(o); } }
  const n0 = W.exo.length;
  if (!n0) return 0;
  let nXb = 0; // (a beam's unstable particles moved: beamCollisions looks for their meetings when two are, as the flat game's count does)
  const clock = W.decayOn ? dt * PHYS.TU_S * W.warp : 0, H = [W.box.w / 2, W.box.h / 2, W.box.d / 2];
  const out = (o) => Math.abs(o.x) > H[0] || Math.abs(o.y) > H[1] || Math.abs(o.z) > H[2];
  for (let i = 0; i < n0; i++) {
    const o = W.exo[i];
    if (o.dead || (id0 !== undefined && o.id >= id0)) continue;
    if (o.sp === 'Pn') { if (o.pnT0 === undefined) o.pnT0 = W.t; if (W.t - o.pnT0 >= PN_T) { pnAnnih(o); continue; } } // (protonium: its spiral done, it annihilates; one from a save or undo, which keep no clock, starts its fall again, 1.28.3)
    let h = dt, dec = false;
    if (clock > 0) { const tl = XP[o.sp].tau * o.gam, P = 1 - Math.exp(-clock / tl); if (rnd() < P) { dec = true; h = dt * Math.min(1, -Math.log(1 - rnd() * P) * tl / clock); } }
    const d = XP[o.sp];
    if (dec && exoHeld(o)) { dec = false; h = dt; o.wait = true; }
    if (o.stop) h = 0; // (at rest: it waits for its decay)
    if (W.tool && W.tool.active && !o.xb && h > 0) exoPull(o, h); // (the Push/Pull tool, 1.39.6)
    if (W.gamma > 0 && h > 0) exoBath(o, h); // (the heat bath, 1.41.1 item 126)
    const x0 = o.x, y0 = o.y, z0 = o.z;
    if (o.xb) nXb++;
    if ((d.hypo || d.remnant) && !o.xb && W.wall !== 'open') { if (hypoFly(o, d, h)) continue; } // (kept in a closed box, in short steps, 1.39.1 item 105)
    else if (o.xb) moveExoBeam3(o, h); // (a collider's beam: through the magnets and cavities, 1.37 item 100b; it flew straight, as if they were not there)
    else if (h > 0) flyExo3(o, h);
    if (o.wait && out(o)) { o.x = clamp(o.x, -H[0], H[0]); o.y = clamp(o.y, -H[1], H[1]); o.z = clamp(o.z, -H[2], H[2]); dec = true; }
    if (d.res && !dec && !W.ultra && !deepSlow()) continue;
    if (out(o)) {
      const kept = d.atom || d.xat || d.hyp || d.hypo || d.remnant || d.ps || d.pn || ((o.sp === 'mu-' || o.sp === 'mu+' || o.sp === 'K-' || H_STOP.has(o.sp)) && o.KE < 2 * MU_STOP);
      if (kept && W.wall === 'wrap') { for (const [k, h] of [['x', H[0]], ['y', H[1]], ['z', H[2]]]) if (Math.abs(o[k]) > h) o[k] -= Math.sign(o[k]) * 2 * h; } // (a periodic box: across, as atoms go, 1.26 bug fix)
      else if (!(kept && W.wall === 'reflect')) { exoLeaves(o); continue; } // (as in the flat game: slow muons and muonic hydrogen kept in, 1.25)
      else if (Math.abs(o.x) > H[0]) { o.x = Math.sign(o.x) * (2 * H[0] - Math.abs(o.x)); o.ux = -o.ux; }
      if (Math.abs(o.y) > H[1]) { o.y = Math.sign(o.y) * (2 * H[1] - Math.abs(o.y)); o.uy = -o.uy; }
      if (Math.abs(o.z) > H[2]) { o.z = Math.sign(o.z) * (2 * H[2] - Math.abs(o.z)); o.uz = -o.uz; }
      if (o._xq && W.wall === 'reflect') xqWallFix(o); // (1.40.1)
    }
    if (d.ps && !dec && clock > 0 && psMatter(o, clock)) continue; // (1.27)
    if (o.spin && RP.mu) muSpinTurn(o, clock * (o.stop ? 1 : h / dt) / o.gam); // (1.27)
    if (dec) { if (d.hyp) hypDecay(o); else decayExo3(o); continue; }
    if (o.xb) { if (o.caught && !inDetector(W.collider || {}, o.x, o.y)) { o.fate = 'stopped in the detector'; exoLeaves(o, 'qObj'); } continue; } // (as in the flat game)
    // captures at rest and nuclear hits, as in the flat game (1.25): a stopped μ⁻ makes a muonic atom, K⁻ and π⁻, Σ⁻, Ξ⁻, Ω⁻ are
    // absorbed by a nucleus, a μ⁺ may take an electron (muonium); strongly interacting ones meet the nuclei on their path
    if (o._sub) o._sub = false; // (hypoFly met everything on its way already)
    else if (d.dark && darkStep(o, d, x0, y0, z0, h)) continue; // (1.39, item 103)
    if (HYPO_HAD.has(o.sp) && !o.dead) hypoHadHits(o, x0, y0, z0); // (1.39.6)
    const xa = RP.exo && XA_SPS.has(o.sp);
    if (xa) { if (xaStep(o)) continue; } // (the realistic-particle switch, 1.27)
    else {
    if (o.sp === 'mu-' && o.KE < MU_STOP && muStop(o)) continue;
    if (o.sp === 'K-' && o.KE < MU_STOP && kStop(o)) continue;
    if (H_STOP.has(o.sp) && o.KE < MU_STOP && hStop(o)) continue;
    }
    if (o.sp === 'mu+' && o.KE < MU_STOP && !o.muTried && muoniumForm(o)) continue;
    if (o.sp === 'mu+' && o.KE < MU_STORE && muToStore(o)) continue; // (slow: a bare μ⁺ among the atoms, pulled by every charge, 1.39.6 item 123)
    if (d.strong === undefined) d.strong = strongExo(o.sp);
    if (d.strong && !(xa && o.KE < MU_STOP) && exoHits3(o, x0, y0, z0)) continue; // (1.27: as in the flat game)
    if (d.atom) muAtomScatter3(o, x0, y0, z0);
    if (d.atom && clock > 0 && (d.anti ? ccRun(o, () => muAtomTick(o, clock), { pre: 'Muon-catalysed fusion (antimatter): ' }) : muAtomTick(o, clock))) continue; // (antimatter's mirror, 1.39.6)
    if (RP.exo && d.atom && !o.dead && clock > 0 && (d.anti ? ccRun(o, () => xaTransfer(o, clock)) : xaTransfer(o, clock))) continue; // (1.27)
    if (!o.stop && o.KE < MU_STOP && o.q && !xa) { // (with the switch: it slows on to its capture, 1.27) // (slowed in matter to a couple of keV and not caught: at rest here, its last keV given to the atoms about it as heat)
      const near = segTargets3(o.x - 1, o.y, o.z, o.x + 1, o.y, o.z, 3, (t) => t.k === NUC && t.Z > 0 && !t.dead)[0];
      if (near) { dumpHeat(o.KE, near[1], near[1]); o.KE = 0; exoSpeed(o); o.stop = true; }
    }
  }
  if (W.step % 8 === 0 || W.exo.length > MAX_EXO) { let j = 0; for (const o of W.exo) if (!o.dead) W.exo[j++] = o; W.exo.length = j; }
  return nXb;
}
/* ---- unstable particles as a collider's beams (1.15). Every charged particle that lives long enough to be steered can be
   a beam: muons and τ leptons, charged pions and kaons, the charged hyperons (Σ⁺, Σ⁻, Ξ⁻, Ω⁻), charmed and bottom mesons
   (D⁺, D⁺s, B⁺) and all their antiparticles. They stay in W.exo (so they decay on their own clocks, time dilated:
   a 1 GeV muon goes round some 10¹¹ times first, a τ a few thousand), and fly through the ring's magnets and cavities
   on the same leapfrog path as the beams of W.parts (radPath: engine.js), radiating as charges do (γ⁴: a muon 207⁴
   times less than an electron of the same energy). Marked xb; their speed is o.v, their mass o.m in MeV. */
function xbMark(o) { o.xb = true; o.rad = true; o.evId = 0; o.ox = o.x; o.oy = o.y; }
function moveExoBeam(o, h) {
  o.ox = o.x; o.oy = o.y;
  radPath(o, h, o.q, o.m / PHYS.AMU_MEV);
  o.x = _rp[0]; o.y = _rp[1];
  exoTrack(o);
}
/* (1.37, item 100b; the owner: "exotic particles in collider not affected by magnets") In 3-D a beam's unstable
   particles flew straight on (flyExo3), so a ring of muons or pions lost every one at the first bend: as moveRad does
   for the beams of W.parts, the ring's field (along z) turns (u_x, u_y), the path goes on along u_z. */
function moveExoBeam3(o, h) {
  o.ox = o.x; o.oy = o.y; o.oz = o.z;
  const uz = o.uz || 0, n = Math.sqrt(o.ux * o.ux + o.uy * o.uy + uz * uz); if (n > 0 && Math.abs(n - 1) > 1e-9) { o.ux /= n; o.uy /= n; o.uz = uz / n; }
  radPath(o, h, o.q, o.m / PHYS.AMU_MEV);
  o.x = _rp[0]; o.y = _rp[1]; o.z += (o.uz || 0) * _rpL;
  exoTrack(o);
}
const xbLab = (p) => (p.xb ? p.lab : speciesLabel(p));
const xbIn = (p) => { const t = xbTok(p); return t ? labelOf(item(t)) : xbLab(p); }; // (as the tally names it)
const xbGhost = (p) => (p.xb ? { x: p.x, y: p.y, z: p.z || 0, k: 'x', rd: 0.12, lbl: p.lab } : ghostOf(p)); // (z: 3-D's ghost rings, 1.27 bug 16)
const xbLepton = (p) => (p.xb ? !Q_CONTENT[p.sp] : p.k !== NUC);
function xbTok(p) { // a beam particle as a product token (null: a nucleus heavier than a nucleon, or an ion)
  if (p.xb) return p.sp;
  if (p.k === ELEC) return 'e-';
  if (p.k === POS) return 'e+';
  return p.Z + p.N === 1 && !p.ne ? (p.Z ? (p.anti ? 'pbar' : 'p') : (p.anti ? 'nbar' : 'n')) : null;
}
/* Close the books of a collision of two beam particles, either of them in W.exo: products from items with their lab
   four-momenta. */
function xbClose(a, b, items, moms, x, y, txt) {
  const parts = [a, b].filter(p => !p.xb), xs = [a, b].filter(p => p.xb);
  const S = nucBegin(parts);
  for (const p of parts) kill(p);
  let Ein = 0, mIn = 0;
  for (const o of xs) { Ein += o.KE + o.m * MEV; mIn += o.m * MEV; o.dead = true; o.fate = `collided: ${txt}`; }
  const made = spawnItems(items, moms, x, y, W.d3 ? _evZ3 : 0); // (3-D: at the depth fastMeet or exmHit set, 1.27 bug 6 and feature 24)
  closeEvent(S, made, x, y, Ein, mIn);
  return made;
}
/* Two beam particles meet in the detector, one or both of them unstable (beamHit hands them over). A lepton and its
   antilepton annihilate as e⁺e⁻ do (eeEvent: two γ rays, lepton pairs, hadrons, by their cross sections); a hadron
   and its antihadron annihilate into mesons; a hadron meets a nucleus as it would in matter (hadronHit: knocks out
   nucleons, strangeness exchange, absorption); two other hadrons, above the threshold, come through as leading
   particles with new hadrons made between them (inelastic as often as proton–proton collisions are at the same energy
   above their masses: about 80% of close passes at high energy). Anything else scatters off the other's charge. */
function xbHit(C, a, b, d, x, y, ex, ey) {
  const hit = (txt) => { C.hits = (C.hits || 0) + 1; C.last = txt; };
  const la = xbLab(a), lb = xbLab(b), ta = xbTok(a), tb = xbTok(b), R = rBeam(a, b), u = d / R;
  const lepA = xbLepton(a), lepB = xbLepton(b);
  if (ta && tb && conjTok(ta) === tb) {
    if (lepA) { eeEvent(a, b, x, y); return; } // (counts itself)
    const t = xbAnnihilate(a, b, x, y); if (t) { hit(t); return; }
  } else if (!lepA && !lepB && u < Math.sqrt(HIT_INEL)) {
    const o = a.xb ? a : b, tg = o === a ? b : a;
    if (!tg.xb && tg.k === NUC && !tg.anti && (strongExo(o.sp) || (XP[o.sp].heavy && Q_CONTENT[o.sp]))) { // (on a proton or a nucleus: as in matter; charm and bottom hadrons too, 1.37.2)
      const s0 = W.logSeq; _exoEvItems = null;
      hadronHit(o, tg, u);
      if (o.dead || tg.dead) {
        const txt = W.logSeq !== s0 && W.log.length ? W.log[W.log.length - 1].text : `${la} + ${lb}`;
        if (_exoEvItems) tally(_exoEvItems, [xbIn(a), xbIn(b)], txt);
        hit(txt); return;
      }
    } else if (ta && tb) { const t = xbInelastic(a, b, x, y); if (t) { hit(t); return; } }
  }
  if (a.dead || b.dead) return;
  const th = nuclearScatter(a, b, d, ex, ey, R);
  if (th !== null && th > 0.0175) {
    hit(`${la} + ${lb} scattered: ${(th * 180 / Math.PI).toFixed(0)}° in their own frame`);
    if (C.kind === 'ring') { a.caught = b.caught = true; a.beam = b.beam = null; }
  }
}
/* ---- Realistic particles: unstable particles meet each other (1.27, feature 24; Settings → Experimental → Realistic
   particles, RP.exm; approved with the owner's list). Before, an unstable particle (pion, kaon, muon, τ, hyperon, charmed
   or bottom hadron …) met atoms and nuclei only, and other unstable particles only as a collider's beams (beamCollisions):
   a π⁺ crossing a π⁻ passed through it. With this on, two of them in flight whose paths pass within reach during a step
   meet as two beam particles do (xbHit's rules, without a collider):
   - a lepton and its antilepton (μ⁺μ⁻, τ⁺τ⁻) annihilate as e⁺e⁻ does (eeEvent: two γ rays, lepton pairs, hadrons, by
     their cross sections at that √s);
   - a hadron and its antihadron (π⁺π⁻, K⁺K⁻, Λ Λ̄ …) annihilate into mesons (xbAnnihilate);
   - two other hadrons, above the threshold, come through with new hadrons made between them, as often as proton–proton
     collisions are inelastic at the same energy above their masses (xbInelastic; their inelastic share of the reach);
   - otherwise two charged ones turn each other by their charges (nuclearScatter; in the flat game only, as the beams').
   The reach is the game's for fast particles outside a collider: R_NN (0.35 Å, the enlarged nuclear radius) for the
   annihilations and strong collisions, 0.6 Å for the charges' turn; ultra-realistic mode keeps true sizes (two leptons
   inside 2.8 fm, hadrons inside 1 fm: almost never). Two products of one event never meet (their ev tag: they leave together),
   nor do resonances (they decay where they are made), exotic atoms, muonium, positronium, hypernuclei, a collider's
   beams (beamCollisions has them) or anything at rest. The books close as any collision's (xbClose). Off: nothing here
   runs, every setup as before, bit for bit. */
/* (1.34.1, the owner: "high energy collisions create this spam-annihilation of opposite pions, is that correct?") No: a
   PeV neutron on helium makes its hadrons in several collisions (the nucleons inside, the strings, the resonances'
   decays), each its own event, so the "one event's products" rule above let the pions of one jet, flying out side by
   side, meet each other again and again at the game's enlarged reach (0.35 Å, some 30,000 times a pion's true size):
   annihilations at √s barely above two pion masses, one after another. Now everything one cascade made (its root:
   the collision it began with, carried by every unstable particle and handed to its decays) never meets itself; what
   two different collisions made still meets. */
let _xbZ = 0;
const EXM = { n: 0, tried: 0, R_SC: 0.6 };
function exmFree(o) { const d = XP[o.sp]; return !o.dead && !o.xb && o.v > 0 && !d.res && !d.atom && !d.hyp && !d.muonium && !d.ps && !d.ew && !o.caught; }
/* Before the exotic particles move: where each starts its step. */
function exoMark() { for (const o of W.exo) { o._mx = o.x; o._my = o.y; o._mz = W.d3 ? o.z : 0; } }
/* After they move: every pair whose paths came within reach this step. */
function exoMeet() {
  const L = []; for (const o of W.exo) if (exmFree(o) && o._mx !== undefined) L.push(o);
  if (L.length < 2) return;
  const d3 = W.d3, Rs = W.ultra ? 1e-5 : EXM.R_SC, Rn = W.ultra ? 1e-5 : R_NN;
  for (let i = 0; i < L.length; i++) {
    const a = L[i]; if (a.dead) continue;
    for (let j = i + 1; j < L.length; j++) {
      const b = L[j]; if (b.dead || a.dead || (a.ev && a.ev === b.ev) || (a.root && a.root === b.root)) continue; // (one event's products: they leave together; an unstable particle's event is its ev tag, not evId; one cascade's, 1.34.1: below)
      const rx = b._mx - a._mx, ry = b._my - a._my, rz = b._mz - a._mz;
      if (Math.abs(rx) > 60 || Math.abs(ry) > 60 || Math.abs(rz) > 60) continue;
      const dx = (b.x - b._mx) - (a.x - a._mx), dy = (b.y - b._my) - (a.y - a._my), dz = d3 ? (b.z - b._mz) - (a.z - a._mz) : 0, L2 = dx * dx + dy * dy + dz * dz;
      let t = L2 > 0 ? -(rx * dx + ry * dy + rz * dz) / L2 : 0; const closing = t > 1; t = clamp(t, 0, 1);
      if (closing || t <= 0) continue; // (still closing in: a later step; t = 0: they were closest before this step)
      const ex = rx + t * dx, ey = ry + t * dy, ez = rz + t * dz, d = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (d >= Math.max(Rs, Rn)) continue;
      const x = a._mx + (a.x - a._mx) * t + ex / 2, y = a._my + (a.y - a._my) * t + ey / 2, z = d3 ? a._mz + (a.z - a._mz) * t + ez / 2 : 0;
      EXM.tried++; exmHit(a, b, d, x, y, z, ex, ey, Rn);
    }
  }
}
/* Two unstable particles at closest approach d: as beam particles meet (xbHit), without a collider. */
function exmHit(a, b, d, x, y, z, ex, ey, Rn) {
  const keep = [[a, a.rad], [b, b.rad]];
  for (const [o] of keep) { o.xb = true; o.rad = true; }
  _xbZ = z; if (W.d3) _evZ3 = z; const n0 = W.count.annih + W.count.decay; // (_evZ3: where xbClose puts the products, as fastMeet does)
  try {
    const ta = xbTok(a), tb = xbTok(b), lepA = xbLepton(a), lepB = xbLepton(b);
    if (ta && tb && conjTok(ta) === tb) {
      if (d < Rn) { if (lepA) eeEvent(a, b, x, y); else xbAnnihilate(a, b, x, y); }
    } else if (!lepA && !lepB && ta && tb && d < Rn * Math.sqrt(HIT_INEL)) xbInelastic(a, b, x, y);
    if (!a.dead && !b.dead && !W.d3 && d < EXM.R_SC) nuclearScatter(a, b, Math.max(d, 0.01), ex, ey, EXM.R_SC);
  } finally {
    _xbZ = 0;
    for (const [o, r] of keep) if (!o.dead) { o.xb = false; o.rad = r; }
  }
  if (a.dead || b.dead) EXM.n++;
  void n0;
}
/* A hadron and its antihadron (π⁺π⁻, K⁺K⁻, Σ⁺Σ̄⁻, D⁺D⁻, B⁺B⁻ …): every quark meets its antiquark, so what comes out
   carries no charge, strangeness, charm or baryon number: mesons, as from a proton and an antiproton (and above a few
   GeV, as two jets). Returns the caption, or null. */
function xbAnnihilate(a, b, x, y) {
  const P = add4(p4of(a), p4of(b)), M = mass4(P);
  const hq = M > 2500 && RP.res ? hfDraw(M, M, 0) : null, ew = ewDraw(M, M, 0, 'pbar', p4of(a), p4of(b)); // (1.27: hfDraw; ewDraw, W and Z above 82 GeV)
  const its = M > 2500 ? hadronize(M - ewM(ew), 0, -ewQ(ew), { hq }) : mesonState(M, 0);
  if (!its) return null;
  let items = its.map(item), moms = null;
  if (ew) items.push(ew);
  const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0];
  if (M > 5000 && items.length >= 3) {
    const A = toRest(p4of(a), bx, by, bz), L = Math.hypot(A[1], A[2]) || 1, ri = resonate(items, M), vs = jetMomenta(ri, M, A[1] / L, A[2] / L, { ptScale: 0.7 });
    if (vs) { items = ri; moms = vs; addString(x, y, A[1] / L, A[2] / L, items.length); }
  }
  if (!moms) moms = phaseSpace(M, items.map(massOf));
  if (!moms) return null;
  const la = xbLab(a), lb = xbLab(b), txt = `${la} + ${lb} → ${summarize(items)}`, sub = `annihilation, √s = ${fmtE(M * MEV)}`, gh = [xbGhost(a), xbGhost(b)];
  xbClose(a, b, items, moms.map(v => toLab(v, bx, by, bz)), x, y, txt);
  W.count.annih++;
  nucEvent('annih', x, y, txt, gh, sub); log('nuc', `Annihilation: ${txt} (${sub})`);
  flash(x, y, [255, 230, 180], 6, 0.6);
  tally(items, [xbIn(a), xbIn(b)], txt);
  return `${txt}, ${sub}`;
}
/* Two hadrons that are not each other's antiparticles, above the threshold: both come through (leading particles,
   keeping every quantum number they carried in) and the energy between them makes new hadrons (pions, kaon pairs, η …;
   above 5 GeV along strings stretched between the two). Inelastic as often as proton–proton collisions are at the same
   energy above the two masses (σ_inel/σ_tot, measured). Returns the caption, or null (they scatter instead). */
function xbInelastic(a, b, x, y) {
  const P = add4(p4of(a), p4of(b)), M = mass4(P), ia = item(xbTok(a)), ib = item(xbTok(b)), m0 = massOf(ia) + massOf(ib), Ex = M - m0;
  if (Ex < 160) return null;
  const Meq = 2 * 938.9 + Ex; // (proton–proton at the same energy above their masses)
  if (rnd() > nnTable(NN_INEL, Meq) / nnTable(NN_TOT, Meq)) return null;
  const hq = RP.res ? hfDraw(M, Ex, 0) : null, ew = ewDraw(M, Ex, 0, 'pp', p4of(a), p4of(b)); // (1.27: hfDraw; ewDraw, W and Z above 82 GeV)
  const h = hadronize(Ex - ewM(ew), 0, -ewQ(ew), { hq });
  if (!h || !h.length) return null;
  if (ew) h.push(ew);
  ia.lead = ib.lead = true;
  let items = [ia, ib].concat(h), moms = null;
  const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0], A = toRest(p4of(a), bx, by, bz), L = Math.hypot(A[1], A[2]) || 1;
  if (M > 5000 && items.length >= 3) { const ri = resonate(items, M), vs = jetMomenta(ri, M, A[1] / L, A[2] / L, { lead: (it) => !!it.lead, ptScale: 0.7 }); if (vs) { items = ri; moms = vs; addString(x, y, A[1] / L, A[2] / L, items.length); } }
  if (!moms) moms = items.length >= 3 ? jetMomenta(items, M, A[1] / L, A[2] / L, { lead: (it) => !!it.lead }) : phaseSpace(M, items.map(massOf));
  if (!moms) return null;
  const la = xbLab(a), lb = xbLab(b), txt = `${la} + ${lb} → ${summarize(items)}`, sub = `√s = ${fmtE(M * MEV)}: both come through, new hadrons between them`, gh = [xbGhost(a), xbGhost(b)];
  xbClose(a, b, items, moms.map(v => toLab(v, bx, by, bz)), x, y, txt);
  nucEvent('prod', x, y, txt, gh, sub); log('nuc', `Collision: ${txt} (${sub})`);
  flash(x, y, [255, 230, 180], 6, 0.6);
  tally(items, [xbIn(a), xbIn(b)], txt);
  return `${txt}, ${sub}`;
}
/* A strongly interacting particle's path this step against the nuclei it passes (where they are drawn): the first it
   comes within reach of, it meets (hadronHit). Returns true if it is gone. */
function exoHits(o, x0, y0) {
  if (o.dead || (o.x === x0 && o.y === y0)) return false;
  const hits = segTargets(x0, y0, o.x, o.y, 1.0, (t) => t.k === NUC && t.Z > 0 && !t.anti && !t.mu);
  for (const [, tg, b] of hits) {
    if (tg.dead || (o.ev && o.ev === tg.evId)) continue; // (made in the same event: it has already left that nucleus)
    const R = W.ultra ? (trueRfm(tg) + 0.7 + 2) * FM : Math.max(R_FUS, nucDrawR(tg) + 0.05); // (ultra: the nucleus and a meson at their true sizes)
    if (b >= R) continue;
    if (o.hitId === tg.id) continue; // (one pass, one encounter)
    o.hitId = tg.id;
    if (hadronHit(o, tg, b / R)) return true;
    if (o.dead) return true;
  }
  return false;
}
/* (3-D, 1.25) exoHits along a path in depth. */
function exoHits3(o, x0, y0, z0) {
  if (o.dead || (o.x === x0 && o.y === y0 && o.z === z0)) return false;
  const hits = segFor3(o, x0, y0, z0, (t) => !t.anti && !t.mu);
  for (const [, tg, b] of hits) {
    if (tg.dead || (o.ev && o.ev === tg.evId)) continue;
    const R = W.ultra ? (trueRfm(tg) + 0.7 + 2) * FM : Math.max(R_FUS, nucDrawR(tg) + 0.05);
    if (b >= R) continue;
    if (o.hitId === tg.id) continue;
    o.hitId = tg.id;
    if (hadronHit(o, tg, b / R)) return true;
    if (o.dead) return true;
  }
  return false;
}
function exoLeaves(o, where) { // its energy, mass included, leaves the books (it decays out there, into radiation)
  if (o.sp === 'axion') W.count.axOut = (W.count.axOut || 0) + 1; // (through the magnet unconverted: the helioscope's readout, 1.39.3 item 114)
  W.ledger.escaped += o.KE + o.m * MEV; W.ledger.nuc += o.m * MEV; chargeTo(XP[o.sp].q, where);
  o.dead = true; o.fate = o.fate || 'left the chamber';
}
const EXO_QUIET = new Set(['pi0', 'eta', 'rho0', 'rho+', 'rho-', 'omega', 'phi', 'Ks+', 'Ks-', 'Ks0', 'Ksb0', 'Dpp', 'Dp', 'D0', 'Dm', 'Dbmm', 'Dbm', 'Db0', 'Dbp']); // decays too common and too quick to caption each one
function decayExo(o) {
  if (XP[o.sp].bsm) { bsmDecay(o); return; } // (an R-hadron, a black hole: 1.39.1 item 108)
  if (!XP[o.sp].dec.length) { exoLeaves(o); return; } // (a stable one, 1.39: none come here)
  if (XP[o.sp].ew) { ewDecay(o); return; } // (W and Z bosons, 1.27)
  if (XP[o.sp].ps) { psDecay(o); return; } // (positronium, 1.27)
  if (o.spin && RP.mu && o.sp === 'mu+') { muExoDecay(o); return; } // (μSR, 1.27)
  const d = XP[o.sp], toks = pickBr(RP.res ? resOpen(o) : d.dec), items = toks.map(item); // (1.27: the channels open at its own mass)
  if (RP.res) resItems(items, o.m); // (resonances among the products: their masses drawn within what the decay leaves, 1.27)
  const ms = items.map(massOf);
  const vs = phaseSpace(o.m, ms);
  if (!vs) { exoLeaves(o); return; }
  const bx = o.v / PHYS.C * o.ux, by = o.v / PHYS.C * o.uy;
  const S = nucBegin([]);
  o.dead = true;
  const keepTag = _evTag, keepRoot = _evRoot; _evTag = o.ev; _evRoot = o.root || o.ev; // (its products belong to the collision that made it: the pair masses pair them with the rest)
  const made = spawnItems(items, vs.map(v => toLab(v, bx, by, 0, o.gam)), o.x, o.y); // (its γ itself, as decayExo3, 1.26)
  _evTag = keepTag; _evRoot = keepRoot;
  polPS0(o, items, made); // (Photon polarization: π⁰, η → 2γ at right angles, 1.27 item 27)
  closeEvent(S, made, o.x, o.y, o.KE + o.m * MEV, o.m * MEV);
  W.count.decay++;
  const txt = `${o.lab} → ${summarize(items)}`, life = d.tau * o.gam;
  o.fate = `decayed: ${txt}`;
  flash(o.x, o.y, d.col, EXO_QUIET.has(o.sp) ? 2 : 3.5, 0.35);
  tally(items, [], `Decay in flight: ${txt}`);
  if (!EXO_QUIET.has(o.sp)) {
    nucEvent('pdecay', o.x, o.y, `Decay in flight: ${txt}`, [{ x: o.x, y: o.y, k: 'x', rd: 0.12, lbl: o.lab }], `mean life ${fmtTime(d.tau)}, ${fmtTime(life)} at its speed${boostTag()}`);
    log('nuc', `Decay in flight: ${txt} (mean life ${fmtTime(d.tau)}, γ = ${fmtNum(o.gam, 3)})`);
  } else log('nuc', `Decay: ${txt}`);
}

/* ---- electron + positron. They annihilate into whatever the energy of their centre of mass, √s, allows, in
   proportion to the cross sections: two photons (2πα²/s·[ln(s/m²) − 1]), muon pairs above 211 MeV and τ pairs above
   3.55 GeV (4πα²/3s·β(3 − β²)/2), and hadrons: the ρ (π⁺π⁻), ω (π⁺π⁻π⁰) and φ (mostly kaon pairs) resonances, then
   R ≈ 2.2 times the muon-pair cross section above about 1.1 GeV (3.6 above the charm threshold; charm and bottom
   are shared out as light hadrons here). */
const ALPHA = 1 / 137.035999, GEV2NB = 389379.4;
function sigPt(s) { return 4 * Math.PI * ALPHA * ALPHA / (3 * s) * GEV2NB; } // s in GeV², σ in nb
function sigGG(s, mf) { const me = mf || PHYS.MEC2 / 1000; return 2 * Math.PI * ALPHA * ALPHA / s * Math.max(0.1, Math.log(s / (me * me)) - 1) * GEV2NB; }
function sigZpEE(s) { const M2 = (XP.Zp.m / 1000) ** 2, G = XP.Zp.w / 1000, d = s - M2; if (Math.abs(Math.sqrt(s) - XP.Zp.m / 1000) > 10 * G) return 0; return 12 * Math.PI * XP.Zp.dec[0][0] * s * G * G / (M2 * (d * d + M2 * G * G)) * GEV2NB; } // (1.39.3 item 112, nb)
function sigLQEE(s) { const b2 = 1 - 4 * (XP.LQ.m / 1000) ** 2 / s; return b2 > 0 ? sigPt(s) * 3 * (1 / 9) * b2 ** 1.5 / 4 : 0; } // (a scalar of charge ⅓ through the photon, nb)
function sigLL(s, m) { const b2 = 1 - 4 * m * m / s; if (!(b2 > 0)) return 0; return sigPt(s) * Math.sqrt(b2) * (3 - b2) / 2; }
function bwPeak(s, m, G, peak) { const m2 = m * m; return peak * m2 * G * G / ((s - m2) * (s - m2) + m2 * G * G); }
function hadronParts(s) {
  const W2 = Math.sqrt(s), mpi = 0.13957, out = { rho: 0, omega: 0, phi: 0, cont: 0 };
  if (s > 4 * mpi * mpi) { // the pion form factor: a ρ with an energy-dependent width
    const mr = 0.77526, b = Math.sqrt(1 - 4 * mpi * mpi / s), br = Math.sqrt(1 - 4 * mpi * mpi / (mr * mr)), G = 0.1491 * (mr / W2) * (b / br) ** 3;
    out.rho = sigPt(s) * 0.25 * b * b * b * mr ** 4 / ((s - mr * mr) ** 2 + mr * mr * G * G);
  }
  if (W2 > 0.42) out.omega = bwPeak(s, 0.78266, 0.00868, 1770);
  if (W2 > 0.99) out.phi = bwPeak(s, 1.019461, 0.004249, 4198);
  const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  out.cont = sigPt(s) * 2.2 * sm((W2 - 1.05) / 0.55);
  out.cc = W2 > 3.75 ? sigPt(s) * 1.4 : 0; out.bb = W2 > 10.6 ? sigPt(s) * 0.35 : 0; // (charm and bottom pairs: their own channels since 1.15)
  return out;
}
function eeEvent(a, b, x, y, noGG) { // (noGG: a positron in matter's partner, 1.27 bug 4: returns 'gg' and does nothing when it would be two γ rays; annFlight makes those)
  const Pa = p4of(a), Pb = p4of(b), P = add4(Pa, Pb), M = mass4(P), s = M * M / 1e6;
  const H = hadronParts(s), xb = a.xb || b.xb, ml = restE(a) / MEV / 1000; // (a muon and an antimuon, or a τ pair, in a collider's beams: 1.15)
  const neg = (p) => (p.xb ? p.q < 0 : p.k === ELEC), Pneg = neg(a) ? Pa : Pb;
  const ew = M > EW.EEMIN ? ewEE(s) : null; // (the Z, W pairs and Z pairs, above 10 GeV: below it nothing changes, 1.27)
  const isr = ew && RP.res ? eeISR(s, ml) : null; // (Resonance widths on: the Z's line shape with the beams' own radiation, 1.27 item 29)
  if (ew && W.zscan && W.zscan.run) W.zscan.tot = 0; // (the energy scan, item 31: this collision's total cross section, summed below)
  const bsmC = RP.bsm && M > 1e6 ? [[sigZpEE(s), 'Zp'], [sigLQEE(s), 'LQLQ']] : []; // (1.39.3 item 112)
  const ch = pickBr(bsmC.concat([[sigGG(s, xb ? ml : 0), 'gg'], [xb ? sigLL(s, PHYS.MEC2 / 1000) : 0, 'ee'], [sigLL(s, XP['mu-'].m / 1000), 'mm'], [sigLL(s, XP['tau-'].m / 1000), 'tt'], [H.rho, 'rho'], [H.omega, 'omega'], [H.phi, 'phi'], [H.cont, 'cont'], [H.cc, 'cc'], [H.bb, 'bb']].concat(ew ? [[ew.Z, 'Z'], [ew.WW, 'WW'], [ew.ZZ, 'ZZ'], [ew.ZH, 'ZH']] : []).map(c => { if (c[1] === 'Z' && isr) c[0] = isr.Z; if (ew && W.zscan && W.zscan.run) W.zscan.tot += Math.max(0, c[0]); return c; }))); // (isr: the Z's σ with the beams' radiation, 1.27 item 29)
  let toks = null, ang = null, zf = null, isrV = null, isrS = 0, isrE = 0;
  const lep = ew ? ewAng(ewAfb(s, -1, -0.5)) : (c) => (1 + c * c) / 2; // (above 10 GeV the lepton pairs' forward–backward asymmetry from the γ–Z interference, 1.27)
  if (ch === 'mm') { toks = ['mu-', 'mu+']; ang = lep; }
  else if (ch === 'ee') { toks = ['e-', 'e+']; ang = (c) => (1 + c * c) / 2; }
  else if (ch === 'tt') { toks = ['tau-', 'tau+']; ang = lep; }
  else if (ch === 'Z' && isr) { const r = isrDraw(s, isr), e = ewAxis(toRest(Pneg, P[1] / P[0], P[2] / P[0], (P[3] || 0) / P[0])), Mz = M * Math.sqrt(1 - r); isrS = s * (1 - r); // (a beam radiated x of √s first: the Z at √s' = √s·√(1 − x), the photon along its beam, 1.27 item 29)
    if (r > 0) { const sg = rnd() < 0.5 ? 1 : -1; toks = [{ t: 'x', sp: 'Z0', m: Mz }, 'g']; isrV = twoBody(M, Mz, 0, ...e.map(c => -sg * c)); isrE = (M - Mz * Mz / M) / 2; } else toks = [{ t: 'x', sp: 'Z0', m: M }]; }
  else if (ch === 'Z' && Math.abs(M / 1000 - EW.MZ) <= 10 * EW.GZ) toks = [{ t: 'x', sp: 'Z0', m: M }]; // (the Z peak: one Z, its mass the collision's √s, at rest in their frame; it decays at once, ewDecay, 1.27)
  else if (ch === 'Z') { zf = ewFinal('Z0', M, ewAxis(toRest(Pneg, P[1] / P[0], P[2] / P[0], (P[3] || 0) / P[0])), s); if (zf) toks = zf.items; } // (off the peak, past M ± 10Γ: what a Z would decay into, made directly, 1.27)
  else if (ch === 'WW' || ch === 'ZZ') { // (a pair, each its own mass from its width, flying apart at random; 1.27)
    const [s1, s2] = ch === 'WW' ? ['W+', 'W-'] : ['Z0', 'Z0'], m1 = bwMassRel(s1, M - (XP[s2].m - 10 * XP[s2].w) - 0.01), m2 = m1 ? bwMassRel(s2, M - m1 - 0.01) : null;
    if (m2) toks = [{ t: 'x', sp: s1, m: m1 }, { t: 'x', sp: s2, m: m2 }];
    if (m2 && ch === 'WW' && RP.res) { const e = ewAxis(toRest(Pneg, P[1] / P[0], P[2] / P[0], (P[3] || 0) / P[0])), u = ewDir(e, wwAng(s, m1, m2)); isrV = twoBody(M, m1, m2, ...u.map(c => -c)); } // (the W⁻ forward along the e⁻, 1.27 item 29)
  }
  else if (ch === 'ZH') { // (Higgs-strahlung: a Z and a Higgs boson, the Z at λ sin²θ + 8M_Z²/s to the beams, 1.27 feature 25)
    const m1 = bwMassRel('Z0', M - (XP.H0.m - 10 * XP.H0.w) - 0.01), m2 = m1 ? bwMassRel('H0', M - m1 - 0.01) : null;
    if (m2) { toks = [{ t: 'x', sp: 'Z0', m: m1 }, { t: 'x', sp: 'H0', m: m2 }]; const e = ewAxis(toRest(Pneg, P[1] / P[0], P[2] / P[0], (P[3] || 0) / P[0])); isrV = twoBody(M, m1, m2, ...ewDir(e, zhAng(s))); }
  }
  else if (ch === 'Zp') toks = [{ t: 'x', sp: 'Zp', m: M }]; // (1.39.3 item 112: the Z′ as a resonance, at rest in their frame; it decays at once as the Z does)
  else if (ch === 'LQLQ') { toks = [{ t: 'x', sp: 'LQ', m: XP.LQ.m }, { t: 'x', sp: 'LQb', m: XP.LQ.m }]; ang = (c) => 1 - c * c; } // (scalars: sin²θ)
  else if (ch === 'rho') { toks = ['pi+', 'pi-']; ang = (c) => 1 - c * c; }
  else if (ch === 'omega') toks = pickBr([[0.893, ['pi+', 'pi-', 'pi0']], [0.084, ['pi0', 'g']], [0.015, ['pi+', 'pi-']]]);
  else if (ch === 'phi') toks = pickBr([[0.492, ['K+', 'K-']], [0.34, ['K0L', 'K0S']], [0.154, ['pi+', 'pi-', 'pi0']], [0.013, ['eta', 'g']]]);
  else if (ch === 'cont') toks = hadronize(M, 0, 0, {});
  else if (ch === 'cc' || ch === 'bb') { // a heavy quark pair: two charm (or bottom) mesons, back to back, with light hadrons from what energy is left
    const pair = ch === 'cc' ? pickBr([[0.44, ['Dc0', 'Dcb0']], [0.36, ['Dc+', 'Dc-']], [0.2, ['Ds+', 'Ds-']]]) : pickBr([[0.5, ['B+', 'B-']], [0.5, ['B0', 'Bb0']]]);
    const mp = XP[pair[0]].m + XP[pair[1]].m, rest = M - mp;
    toks = rest > 400 ? pair.concat(hadronize(rest - 100, 0, 0, {}) || []) : pair;
  }
  if (ew && W.zscan && W.zscan.run) { W.zscan.last = { rs: M / 1000, tot: W.zscan.tot, z: ch === 'Z', had: zf ? !!zf.qq : false }; W.zscan.rec.push(W.zscan.last); } // (the energy scan's record of this collision, 1.27 item 31)
  let items = toks ? toks.map(item) : null;
  if (!items || (ch !== 'Z' && ch !== 'Zp' && items.reduce((t, it) => t + massOf(it), 0) >= M - 0.01)) { // two γ rays
    if (noGG) return 'gg';
    if (!xb) { annihilateInFlight(a, b, x, y); return; }
    items = [item('g'), item('g')]; ang = null;
  }
  const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0];
  let vs;
  let jet = null, jet3 = null;
  if ((ch === 'cont' || ch === 'cc' || ch === 'bb') && M > 2500 && items.length >= 3) { // above a few GeV: two jets back to back, at 1 + cos²θ to the beams (spin-½ quarks)
    const e = toRest(Pneg, bx, by, bz), en = Math.hypot(e[1], e[2]) || 1;
    if (W.d3) { // (3-D, 1.36: the quarks' axis over the sphere, 1 + cos²θ to the electron's direction, a random azimuth; it was drawn in the plane, so the jets of a 3-D collider all lay in it)
      const u = unit3(e); let c = 0; for (let k = 0; k < 60; k++) { c = 2 * rnd() - 1; if (rnd() < (1 + c * c) / 2) break; }
      const d = turn3(u[0], u[1], u[2], Math.acos(c)); jet3 = [d[0], d[1], d[2]]; jet = [d[0], d[1]];
    } else {
    let th = 0; for (let k = 0; k < 60; k++) { th = rnd() * 2 * Math.PI; if (rnd() < (1 + Math.cos(th) ** 2) / 2) break; }
    jet = turn2(e[1] / en, e[2] / en, th);
    }
  }
  if (isrV && items.length === 2) vs = isrV; // (1.27 item 29)
  else if (zf) { vs = zf.vs; if (zf.jet) addString(x, y, zf.jet[0], zf.jet[1], items.length); } // (1.27)
  else {
  if (jet) { const ri = resonate(items, M), v2 = jetMomenta(ri, M, jet[0], jet[1], jet3 ? { ptScale: 0.7, ax3: jet3 } : { ptScale: 0.7 }); if (v2) { items = ri; vs = v2; } else vs = jetMomenta(items, M, jet[0], jet[1], jet3 ? { ax3: jet3 } : {}); } // (born partly as resonances)
  if (jet && vs) addString(x, y, jet[0], jet[1], items.length);
  else if (ang && items.length === 2 && W.d3) { // (1.27 bug 16) in 3-D over the sphere: cos θ to the electron's direction by the same weight, a random azimuth (they were drawn in the plane, flat four-momenta, PS3.flat)
    const e = toRest(Pneg, bx, by, bz), a = unit3(e);
    let c = 0; for (let k = 0; k < 60; k++) { c = 2 * rnd() - 1; if (rnd() < ang(c)) break; }
    const d = turn3(a[0], a[1], a[2], Math.acos(c));
    vs = twoBody(M, massOf(items[0]), massOf(items[1]), d[0], d[1], d[2]);
  } else if (ang && items.length === 2) { // a pair: the angle to the beams as for a photon (1 + cos²θ) or a ρ (sin²θ)
    const e = toRest(Pneg, bx, by, bz), en = Math.hypot(e[1], e[2]) || 1;
    let th = 0; for (let k = 0; k < 60; k++) { th = rnd() * 2 * Math.PI; if (rnd() < ang(Math.cos(th))) break; }
    const [ux, uy] = turn2(e[1] / en, e[2] / en, th);
    vs = twoBody(M, massOf(items[0]), massOf(items[1]), ux, uy);
  } else vs = phaseSpace(M, items.map(massOf));
  }
  const ins = neg(a) ? [xbLab(a), xbLab(b)] : [xbLab(b), xbLab(a)];
  const txt = `${ins[0]} + ${ins[1]} → ${summarize(items)}`, sub = `√s = ${fmtE(M * MEV)}`;
  const gh = [xbGhost(a), xbGhost(b)];
  const made = xbClose(a, b, items, vs.map(v => toLab(v, bx, by, bz)), x, y, txt);
  if (ch === 'LQLQ') bsmLink(made.xs); // (1.39.3 item 112)
  if (ch === 'Z') { const e = toRest(Pneg, bx, by, bz), ax = ewAxis(e); for (const o of made.xs) if (o.sp === 'Z0') { o.ewAx = ax; o.ewS = isrS || s; if (W.zscan && W.zscan.run) o.zsc = W.zscan.last; } } // (isrS: A_FB at the Z's own √s'; zsc: the scan's record, its decay says if hadrons, 1.27 items 29, 31) // (its decay's angles: to the electron's direction, A_FB at its √s, 1.27)
  W.count.annih++;
  nucEvent('prod', x, y, txt, gh, ch === 'Z' ? `${sub}: ${zf ? 'through a Z, off its peak' : 'the Z peak (91.19 GeV, 2.50 GeV wide)'}${isrE ? `; a beam radiated ${fmtE(isrE * MEV)} first (the Z at ${fmtE(M * Math.sqrt(isrS / s) * MEV)})` : ''}` : ch === 'ZH' ? `${sub}: Higgs-strahlung, a Z gives off a Higgs boson (${fmtNum(sigZH(s) * 1000, 3)} pb here)` : sub);
  log('nuc', `Annihilation in flight: ${txt} (${sub})`);
  flash(x, y, [255, 230, 180], 6, 0.6);
  tally(items, [xbIn(a), xbIn(b)], txt);
  if (W.collider) { W.collider.hits = (W.collider.hits || 0) + 1; W.collider.last = `${txt}, ${sub}`; }
}

/* ---- hadrons from a fireball. Charges are settled by moving single particles one step (π⁻ → π⁰ → π⁺, n → p, …) */
const QSET = { N: [0, 1], Nb: [-1, 0], pi: [-1, 0, 1], Kp: [0, 1], Km: [-1, 0] };
function flexTok(f) {
  if (f.k === 'N') return f.q ? 'p' : 'n';
  if (f.k === 'Nb') return f.q ? 'pbar' : 'nbar';
  if (f.k === 'pi') return f.q > 0 ? 'pi+' : f.q < 0 ? 'pi-' : 'pi0';
  if (f.q) return f.k === 'Kp' ? 'K+' : 'K-';
  return rnd() < 0.5 ? 'K0S' : 'K0L'; // a neutral kaon is seen as the short- or the long-lived one
}
function repairCharge(fx, Q) {
  let D = Q; for (const f of fx) D -= f.q;
  for (let g = 0; D !== 0 && g < 2000; g++) {
    const s = Math.sign(D), c = fx.filter(f => QSET[f.k].includes(f.q + s));
    if (!c.length) return false;
    c[Math.floor(rnd() * c.length)].q += s; D -= s;
  }
  return D === 0;
}
/* A fireball of invariant mass M (MeV), baryon number B and charge Q (no strangeness) turned into hadrons: B nucleons
   (now and then one of them a Λ, with a kaon), pions, now and then a kaon pair, an η or a nucleon–antinucleon pair,
   as the energy allows. Pions: a Poisson number, about 1 + 2.3·(E/GeV)^0.6 for the energy E left over (half of it
   where baryons lead), close to what e⁺e⁻ and proton–proton collisions give; in a nuclear fireball (opts.clusters:
   its energy per nucleon, MeV) about 0.65 per participant per GeV above 60 MeV, as heavy-ion collisions give, and
   its nucleons partly coalesce into d, t, ³He and α. Returns items, or null. */
function hadronize(M, B, Q, opts = {}) {
  if (B < 0) { const r = hadronize(M, -B, -Q, opts); return r && r.map(conjItem); }
  const mN = 938.9, nuc = opts.clusters !== undefined;
  for (let tries = 0; tries < 30; tries++) {
    const fx = [], fixed = [];
    let mass = 0;
    const pP = opts.pFrac !== undefined ? opts.pFrac : B > 0 ? clamp(Q / B, 0, 1) : 0.5;
    for (let i = 0; i < B; i++) { fx.push({ k: 'N', q: rnd() < pP ? 1 : 0 }); mass += mN; }
    if (opts.hq) mass += hfInto(opts.hq, fx, fixed, mN); // (charm or bottom from the collision, Realistic particles 5, 1.27: hfDraw)
    const free = () => M - mass, sc = (e0, e1) => clamp((free() - e0) / e1, 0, 1);
    const xs = nuc ? 0.15 : 1; // (strangeness and pairs are rare in a nuclear fireball's many soft collisions)
    if (B > 0 && fx.some(f => f.k === 'N') && free() > 177 + 494 + 50 && rnd() < 0.07 * xs * sc(700, 1500)) { fx.splice(fx.findIndex(f => f.k === 'N'), 1); fixed.push('Lam'); fx.push({ k: 'Kp', q: rnd() < 0.5 ? 1 : 0 }); mass += 177 + 495; }
    if (free() > 2 * 495 + 50 && rnd() < 0.12 * xs * sc(1000, 1500)) { fx.push({ k: 'Kp', q: rnd() < 0.5 ? 1 : 0 }, { k: 'Km', q: rnd() < 0.5 ? -1 : 0 }); mass += 990; }
    if (free() > 2 * mN + 60 && rnd() < 0.05 * xs * sc(1900, 3000)) { fx.push({ k: 'N', q: rnd() < 0.5 ? 1 : 0 }, { k: 'Nb', q: rnd() < 0.5 ? -1 : 0 }); mass += 2 * mN; }
    if (free() > 548 + 40 && rnd() < 0.06 * xs * sc(600, 1000)) { fixed.push('eta'); mass += 548; }
    const mean = nuc ? B * 0.65 * Math.max(0, opts.clusters - 60) / 1000 : 1 + 2.3 * Math.pow(Math.max(0, free()) * (B > 0 ? 0.5 : 1) / 1000, 0.6);
    const mesons = fx.filter(f => f.k === 'Kp' || f.k === 'Km').length + fixed.filter(t => t === 'eta').length;
    const nMin = Math.max(opts.minMeson && !mesons ? 1 : 0, fx.length + fixed.length < 2 ? 2 - fx.length - fixed.length : 0);
    let n = Math.max(poisson(mean), nMin);
    const roomFor = (k) => mass + k * 138 <= M - 3 * Math.sqrt(k + fx.length + fixed.length + 1);
    while (n > nMin && !roomFor(n)) n--;
    if (!roomFor(n) && !(n === 0 && mass < M - 1)) continue;
    for (let i = 0; i < n; i++) { const r = rnd(); fx.push({ k: 'pi', q: r < 1 / 3 ? -1 : r < 2 / 3 ? 0 : 1 }); }
    if (!repairCharge(fx, opts.hq ? Q - fixed.reduce((t, k) => t + XP[k].q, 0) : Q)) continue; // (the heavy hadrons' charges: the light ones make up the rest, 1.27)
    const out = fixed.map(item);
    for (const f of fx) out.push(item(flexTok(f)));
    if (nuc) coalesce(out, opts.clusters);
    if (out.length < 2 || out.reduce((t, it) => t + massOf(it), 0) >= M - 0.5) continue;
    return out;
  }
  return null;
}
/* Nucleons of a nuclear fireball bind into light nuclei, more of them the cooler it is. */
function coalesce(out, eps) {
  const f = clamp(1.15 - eps / 45, 0.05, 0.85);
  const at = (Z, N) => out.findIndex(it => it.t === 'A' && !it.anti && it.Z === Z && it.N === N);
  let np = 0, nn = 0;
  for (const it of out) if (it.t === 'A' && !it.anti && it.Z + it.N === 1) { if (it.Z) np++; else nn++; }
  const tries = np + nn;
  for (let g = 0; g < tries; g++) {
    if (rnd() > f * 0.5) continue;
    const r = rnd();
    const mk = r < 0.35 && np >= 2 && nn >= 2 ? [2, 2] : r < 0.55 && np >= 1 && nn >= 2 ? [1, 2] : r < 0.7 && np >= 2 && nn >= 1 ? [2, 1] : np >= 1 && nn >= 1 ? [1, 1] : null;
    if (!mk) break;
    for (let i = 0; i < mk[0]; i++) out.splice(at(1, 0), 1);
    for (let i = 0; i < mk[1]; i++) out.splice(at(0, 1), 1);
    np -= mk[0]; nn -= mk[1];
    out.push({ t: 'A', Z: mk[0], N: mk[1], anti: false });
  }
}
/* Mesons from a nucleon and an antinucleon annihilating (invariant mass M, net charge Q): about five pions at rest
   (38% of them neutral), a few more at higher energy; 6% of the time a kaon pair; now and then an η. */
function mesonState(M, Q) {
  for (let tries = 0; tries < 40; tries++) {
    const fx = [], fixed = [];
    let mass = 0;
    if (M > 2 * 495 + 80 && rnd() < 0.06) { fx.push({ k: 'Kp', q: rnd() < 0.5 ? 1 : 0 }, { k: 'Km', q: rnd() < 0.5 ? -1 : 0 }); mass += 990; }
    if (M > 548 + 300 && rnd() < 0.04) { fixed.push('eta'); mass += 548; }
    const nMin = Math.max(Math.abs(Q), 2 - fx.length - fixed.length, 0);
    const n = clamp(Math.round(5.0 * Math.pow(M / 1877, 0.3) - (mass > 0 ? 1.8 : 0) + gauss()), nMin, Math.floor((M - mass - 20) / 138));
    if (n < nMin) continue;
    for (let i = 0; i < n; i++) fx.push({ k: 'pi', q: rnd() < 0.38 ? 0 : rnd() < 0.5 ? 1 : -1 });
    if (!repairCharge(fx, Q)) continue;
    const out = fixed.map(item).concat(fx.map(f => item(flexTok(f))));
    if (out.length >= 2 && out.reduce((t, it) => t + massOf(it), 0) < M - 1) return out;
  }
  return null;
}
/* Mesons from a nucleon–antinucleon annihilation inside a nucleus or at the wall, carrying E (eV) in all (what the
   books gave), the pair moving at (vx, vy) (Å/tu), net charge Q. */
function mesonBurst(x, y, E, vx, vy, Q, z = 0, vz = 0) { // (z, vz: 3-D, 1.29 item 57)
  const d3 = W.d3, bx = vx / PHYS.C, by = vy / PHYS.C, bz = d3 ? vz / PHYS.C : 0, g = 1 / Math.sqrt(Math.max(1e-12, d3 ? 1 - bx * bx - by * by - bz * bz : 1 - bx * bx - by * by)), M = E / MEV / g;
  const toks = mesonState(M, Q) || mesonState(M, 0);
  if (!toks) { if (d3) { emitPhoton(x, y, E / 2, undefined, undefined, { z }); emitPhoton(x, y, E / 2, undefined, undefined, { z }); } else { emitPhoton(x, y, E / 2); emitPhoton(x, y, E / 2); } return []; }
  const items = toks.map(item), vs = phaseSpace(M, items.map(massOf));
  const S = nucBegin([]);
  const made = d3 ? spawnItems(items, vs.map(v => toLab(v, bx, by, bz)), x, y, z) : spawnItems(items, vs.map(v => toLab(v, bx, by)), x, y);
  closeEvent(S, made, x, y, E, 0);
  flash(x, y, [215, 175, 255], 7, 0.7);
  return items;
}
/* A nucleon meets an antinucleon (bare, in flight): they annihilate into mesons, or, above its threshold, now and
   then exchange charge instead (p p̄ → n n̄), or make a Λ Λ̄ pair. Exact relativistic kinematics. */
/* (1.27 bug 5) Antinucleon–nucleon cross sections (mb) against the antinucleon's momentum on a nucleon at rest (GeV/c):
   [p_lab, σ_tot, σ_el, σ_ann], p̄p as the PDG's compilations show them (read from memory of the PDG plots, to be checked;
   the Tevatron's √s = 1.96 TeV is p_lab 2.05×10⁶: σ_tot 78, σ_el 18, so σ_inel 60, CDF/D0), the same for p̄n and n̄p
   (isospin and the Pomeranchuk limit: within 10% above 0.5 GeV/c). Annihilation leads at low momentum, falls as about
   1/p above 10 GeV/c; the rest of σ_tot − σ_el is production with both baryons surviving (as pp). */
const NBAR_X = [[0.1, 480, 180, 280], [0.3, 230, 85, 105], [0.5, 160, 60, 78], [1, 115, 40, 55], [2, 90, 28, 33], [5, 68, 16, 13], [10, 56, 12, 6.5],
  [20, 50, 10, 3.5], [100, 43, 7.5, 0.9], [1e3, 41.5, 7, 0.1], [1.6e5, 62, 13, 0], [1.7e6, 75, 17, 0], [2.05e6, 78, 18, 0], [1e8, 100, 25, 0]];
function nbarX(pl) {
  const T = NBAR_X; if (pl <= T[0][0]) return T[0].slice(1);
  for (let i = 1; i < T.length; i++) if (pl <= T[i][0]) { const a = T[i - 1], b = T[i], f = Math.log(pl / a[0]) / Math.log(b[0] / a[0]); return [1, 2, 3].map(k => a[k] + f * (b[k] - a[k])); }
  return T[T.length - 1].slice(1);
}
function nnbarEvent(a, b, x, y) {
  const P = add4(p4of(a, true), p4of(b, true)), M = mass4(P);
  const Q = (a.anti ? -a.Z : a.Z) + (b.anti ? -b.Z : b.Z);
  let toks = null;
  const ew = ewDraw(M, M, 0, 'pbar', p4of(a.anti ? a : b, true)); // (W and Z above 82 GeV, the antinucleon's antiquark, 1.27)
  if (ew) { const h = hadronize(M - ew.m, 0, Q - ewQ(ew), {}); if (h) toks = h.concat([ew]); }
  if (!toks) { // (1.27 bug 5) annihilation, production with both baryons surviving, or elastic scattering, by the measured cross sections
    const mN = 0.9389, Eb = (M * M / 1e6 - 2 * mN * mN) / (2 * mN), pl = Math.sqrt(Math.max(0, Eb * Eb - mN * mN)), [st, se, sa] = nbarX(pl);
    const prod = M > 2 * M_N + XP.pi0.m + 1, u = rnd() * (prod ? st : sa + se); // (below the pion threshold: annihilation or elastic, charge exchange left with annihilation's n̄n below)
    if (u >= sa) {
      if (u >= sa + (prod ? st - se - sa : 0)) { const As = toRest(p4of(a, true), P[1] / P[0], P[2] / P[0], (P[3] || 0) / P[0]); return diffract(a, b, pmag(As), 1.6); }
      const t = nbarSurvive(a, b, x, y, P, M, Q); if (t) return t;
    }
  }
  if (toks) { /* (a W or Z) */ } else if (Q === 0 && a.Z + b.Z === 2 && M > 2 * M_N + 0.5 && rnd() < 0.1 * Math.exp(-(M - 1877) / 1500)) toks = ['n', 'nbar'];
  else if (Q === 0 && M > 2 * XP.Lam.m + 30 && rnd() < 0.015) toks = ['Lam', 'Lamb'];
  if (!toks) toks = mesonState(M, Q);
  if (!toks) return null;
  W.count.annih++;
  return doReaction(a, b, toks.map(item), P, M, x, y, 'annih', `${fmtE(M * MEV)} in their own frame`);
}

/* (1.27 bug 5) An antinucleon and a nucleon that collide inelastically without annihilating: both baryons go on, as in
   pp (the game's nucleon–nucleon production: mesons from the fireball, strings along the beams with the baryons leading
   above 5 GeV). */
function nbarSurvive(a, b, x, y, P, M, Q) {
  const bt = (p) => (p.anti ? (p.Z ? 'pbar' : 'nbar') : (p.Z ? 'p' : 'n')), base = [item(bt(a)), item(bt(b))];
  const Qb = (a.anti ? -a.Z : a.Z) + (b.anti ? -b.Z : b.Z), mesons = hadronize(M - massOf(base[0]) - massOf(base[1]), 0, Q - Qb, { minMeson: 1 });
  if (!mesons) return null;
  let items = base.concat(mesons.map(item));
  if (M > 5000 && items.length >= 3) {
    const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0], A = toRest(p4of(a, true), bx, by, bz), L = Math.hypot(A[1], A[2]) || 1;
    const ri = resonate(items, M), vs = jetMomenta(ri, M, A[1] / L, A[2] / L, { lead: isBaryonItem, ptScale: 0.7, ax3: unit3(A) }); if (vs) items = ri;
    if (vs) { addString(x, y, A[1] / L, A[2] / L, items.length); return finishReaction(a, b, items, vs.map(v => toLab(v, bx, by, bz)), x, y, 'prod', `√s = ${fmtE(M * MEV)}: strings along the beams, no annihilation`); }
  }
  return doReaction(a, b, items, P, M, x, y, 'prod', `√s = ${fmtE(M * MEV)}, no annihilation`);
}
/* ---- nucleon + nucleon above the pion threshold. Inelastic cross section (mb) against the beam energy a fixed-target
   machine would need (T_lab, GeV): measured proton–proton values. */
const NN_INEL = [[0.29, 0], [0.35, 0.6], [0.4, 1.5], [0.5, 3.5], [0.6, 7], [0.8, 16], [1, 21], [1.5, 24.5], [2, 26], [3, 28], [5, 29.5], [10, 30.5], [30, 31], [100, 32]];
const NN_TOT = [[0.29, 25], [0.5, 25], [0.8, 40], [1, 47], [2, 47], [3, 44], [5, 42], [10, 40], [30, 39], [100, 39]];
function nnTable(tab, M) {
  const m = 938.9, T = Math.max(1e-4, (M * M - 4 * m * m) / (2 * m) / 1000);
  if (T <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (T <= tab[i][0]) { const [t0, v0] = tab[i - 1], [t1, v1] = tab[i]; return v0 + Math.log(T / t0) / Math.log(t1 / t0) * (v1 - v0); }
  return tab[tab.length - 1][1];
}
/* Just above the threshold one pion is made: p p → d π⁺ (most likely at first), p p π⁰, p n π⁺ (through the Δ
   resonance); higher up, the fireball's statistical decay (hadronize): more pions, kaons with a Λ or in pairs,
   η, and above 3.75 GeV antiprotons. */
const DSTAR_F = 1.7 / 23; // (the d*'s share of np's inelastic cross section at its peak, 1.29 item 61)
function nnInelastic(a, b, x, y, P, M) {
  const anti = !!a.anti, Q = a.Z + b.Z, Ex = M - nucMeV(a.Z, a.N) - nucMeV(b.Z, b.N);
  if (Ex < 140) return null;
  let toks = null;
  const hq = RP.res ? hfDraw(M, M, 2) : null; // (charm or bottom at their measured share of the inelastic cross section, Realistic particles 5, 1.27)
  const ew = ewDraw(M, M, 2, 'pp', p4of(a, true), p4of(b, true)); // (a W or Z above 82 GeV, 1.27)
  const bsm = !hq && !ew && !anti && a.Z + a.N === 1 && b.Z + b.N === 1 && Q >= 1 ? bsmDraw(M, Ex) : null; // (hypothetical particles, 1.39.3 item 112)
  // (1.29 item 61) The hexaquark candidate d*(2380) in neutron–proton collisions, as WASA-at-COSY saw it: a Breit–Wigner
  // bump in the isoscalar np channels at √s = 2380 MeV (Γ 70), its share of the inelastic cross section at the peak about
  // 1.7 mb of 23 (σ(np → d π⁰π⁰) 0.27 mb and its isospin partners and pn ππ channels; from memory of the WASA papers,
  // 2011–2014, to be checked). Away from the bump (more than 5 widths) no number is drawn, so nothing else changes.
  if (!hq && !ew && !bsm && !anti && Q === 1 && a.Z + a.N === 1 && b.Z + b.N === 1 && !a.ne && !b.ne && XP.dstar && Math.abs(M - XP.dstar.m) < 5 * XP.dstar.w) {
    const g = XP.dstar.w / 2, u = M - XP.dstar.m;
    if (rnd() < DSTAR_F * g * g / (u * u + g * g)) { W.count.dstar = (W.count.dstar || 0) + 1; return doReaction(a, b, [{ t: 'x', sp: 'dstar', m: M - 1e-6 }], P, M, x, y, 'prod', `√s = ${fmtE(M * MEV)}: the d*(2380) dibaryon`); }
  }
  if (!hq && !ew && !bsm && (Ex < 290 || rnd() > clamp((Ex - 290) / 500, 0, 0.85))) {
    const D = 0.15 + 3.5 * clamp((Ex - 200) / 350, 0, 1), dw = 2.0 * Math.exp(-Ex / 250); // (measured: d π⁺ leads below ~400 MeV, the Δ (p n π⁺) above)
    const C = Q === 2 ? [[dw, ['d', 'pi+']], [0.5, ['p', 'p', 'pi0']], [D, ['p', 'n', 'pi+']]]
      : Q === 1 ? [[dw * 0.6, ['d', 'pi0']], [0.35, ['p', 'p', 'pi-']], [0.35, ['n', 'n', 'pi+']], [D * 0.7, ['p', 'n', 'pi0']]]
        : [[dw, ['d', 'pi-']], [0.5, ['n', 'n', 'pi0']], [D, ['p', 'n', 'pi-']]];
    const ok = C.filter(([, ts]) => ts.map(item).reduce((t, it) => t + massOf(it), 0) < M - 0.5);
    if (ok.length) toks = pickBr(ok);
  }
  let items = toks ? toks.map(item) : hadronize(M - ewM(ew) - (bsm ? bsm.m : 0), 2 - (bsm ? bsm.B : 0), Q - ewQ(ew) - (bsm ? bsm.q : 0), { pFrac: Q / 2, minMeson: 1, hq });
  if (!items) return null;
  if (anti) items = items.map(conjItem);
  if (ew) { if (anti) ew.sp = XP[ew.sp].cc; items.push(ew); }
  const n0x = W.exo.length; if (bsm) items.push(...bsm.items);
  if (!toks && M > 5000 && items.length >= 3) { // high energy: strings stretched along the beams, the two baryons leading
    const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0], A = toRest(p4of(a, true), bx, by, bz), L = Math.hypot(A[1], A[2]) || 1;
    const ri = resonate(items, M), vs = jetMomenta(ri, M, A[1] / L, A[2] / L, { lead: isBaryonItem, ptScale: 0.7, ax3: unit3(A) }); if (vs) items = ri;
    if (vs) { addString(x, y, A[1] / L, A[2] / L, items.length); const r = finishReaction(a, b, items, vs.map(v => toLab(v, bx, by, bz)), x, y, 'prod', `√s = ${fmtE(M * MEV)}: strings along the beams${bsmNote(bsm)}`); if (bsm) bsmLink(W.exo.slice(n0x)); return r; }
  }
  const r = doReaction(a, b, items, P, M, x, y, 'prod', `√s = ${fmtE(M * MEV)}${bsmNote(bsm)}`); if (bsm) bsmLink(W.exo.slice(n0x)); return r;
}

/* ---- nuclei meet. A pass within reach (u: its distance as a fraction of the reach) is mapped onto real impact
   parameters b as an area, b = R√u, out to R = max(the nuclei's contact distance, 30·K), K being half their distance
   of closest approach (so where their charges dominate, the edge of the reach scatters by about 4°). Below the
   Coulomb barrier they don't touch (they may tunnel: tryFusion). Above it, a pass with b inside the grazing distance
   b_g = R_B·√(1 − V_B/E) touches, and they react:
     light systems (A ≤ 16): the compound system breaks up statistically into nucleons and light nuclei (Fermi breakup)
     a nucleon or light nucleus on a nucleus, or two nuclei with energy to spare below ~15 MeV per nucleon: complete
       fusion, then the compound nucleus cools (compoundDecay); heavy pairs (Z₁Z₂ above ~1,700) mostly re-separate
       before they fuse (quasi-fission), and glancing passes exchange nucleons and part again (deep-inelastic)
     above ~25–40 MeV per nucleon: the overlapping parts (participants) form a fireball that bursts into nucleons,
       light nuclei and, with energy enough, pions; the rest of each nucleus (a spectator) flies on, hot, and
       evaporates (abrasion–ablation; for a nucleon on a nucleus, spallation)
   and at high energy about a third of touching passes are diffraction (nuclear elastic scattering at a small angle).
   Returns a caption if something happened (the nuclei may survive it: diffraction), else null. */
const HIT_COUL = 30;
const DIFF_SHARE = 0.35; // (of the nucleus–nucleus passes that could react above 25 MeV a nucleon, the share that diffracts instead: the outermost)
function nuclearEncounter(a, b, u, x, y, z, bfm) { // (bfm: the impact parameter in fm, when the caller has it: heavyCapture, 1.36.2)
  _evZ3 = z === undefined ? b.z || 0 : z; // (3-D: where in depth its products start, 1.25)
  if (a.mu || b.mu) return false; // (muonium's nucleus is a muon: it feels no strong force, 1.12)
  if (a.dead || b.dead || a.k !== NUC || b.k !== NUC || opp(a, b)) return null;
  if (W.parts.length > MAX_PARTS - 400) return null; // (no room left for products)
  const A1 = a.Z + a.N, A2 = b.Z + b.N, Z1 = a.Z, Z2 = b.Z, anti = !!a.anti;
  const Pa = p4of(a, true), Pb = p4of(b, true), P = add4(Pa, Pb), M = mass4(P), Ecm = M - nucMeV(Z1, a.N) - nucMeV(Z2, b.N);
  if (!(Ecm > 0.001)) return null;
  const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0], As = toRest(Pa, bx, by, bz), Bs0 = toRest(Pb, bx, by, bz)[0], ps = pmag(As);
  if (!(ps > 0)) return null;
  const vrel = ps / As[0] + ps / Bs0, K = Z1 * Z2 ? 1.44 * Z1 * Z2 / (ps * vrel) : 0;
  const Rc = 1.2 * (Math.cbrt(A1) + Math.cbrt(A2)), bTop = W.ultra ? ultraReach(a, b) / FM : Math.max(Rc, HIT_COUL * K), b3 = bfm !== undefined ? bfm : bTop * (W.ultra || W.d3 ? clamp(u, 0, 1) : Math.sqrt(clamp(u, 0, 1))); // (ultra: the pass's own distance) (the flat game's passes, spread along a line, are spread over the nucleus's disc by the square root; a 3-D pass's distance is spread over that disc already, so it is taken as it is: with the root, a 3-D hit came out off centre, b³ uniform instead of b², 1.26 bug fix)
  if (A1 === 1 && A2 === 1) { // two nucleons: inelastic inside √(σ_inel/π), diffraction out to √(σ_tot/π)
    if (b3 < Math.sqrt(nnTable(NN_INEL, M) / (10 * Math.PI))) return nnInelastic(a, b, x, y, P, M);
    if (Ecm > 20 && b3 < Math.sqrt(nnTable(NN_TOT, M) / (10 * Math.PI))) return diffract(a, b, ps, 1.6);
    return null;
  }
  const RB = Rc + 1.6, VB = 1.44 * Z1 * Z2 / RB;
  if (Ecm <= VB) return null;
  const A = A1 + A2;
  if (A <= 16 && Ecm < 4 && Z1 * Z2 > 0) return null; // light nuclei near their barrier: the known fusion reactions (tryFusion)
  const bg = RB * Math.sqrt(1 - VB / Ecm);
  if (b3 >= bg) return null;
  const eps = Ecm * A / (A1 * A2); // relative kinetic energy per nucleon
  if (eps > 25 && (W.ultra && !W.d3 ? b3 / Math.min(bg, bTop) : (b3 / Math.min(bg, bTop)) ** 2) > 1 - DIFF_SHARE) return diffract(a, b, ps, RB); // (the outer 35% of the passes that reach here diffract, as the two-nucleon passes do outside their inelastic core; it was a 35% draw at any distance, so a head-on 1 PeV α on α passed through one time in three, turned by 10⁻⁹ rad, 1.26 bug fix)
  const items = [], moms = [];
  let kind = 'reaction', sub;
  let dtFused = false, slow = false;
  if (XF.nucl && !anti && A1 <= 16 && A2 <= 16 && eps < 150 && fusionKey(a, b) !== '1_1+1_2' && xnCollide(a, b, Pa, P, M, b3, anti, items, moms)) { // (Experimental: nucleons inside nuclei, 1.34 item 92: xforces.js)
    sub = `nucleon by nucleon at ${fmtE(Ecm * MEV)} in their own frame: ${XN.last.n} pieces after ${Math.round(XN.last.t)} fm/c`;
  } else if (A <= 16 && eps < 150) {
    // D–T keeps its measured fusion cross section here too (gamowP): ⁴He + n as often as that gives, and otherwise
    // only the other ways apart (rather than ⁴He + n as often as phase space alone would make it, many times too often)
    let keep = null;
    if (fusionKey(a, b) === '1_1+1_2') {
      const key = (fr) => fr.map(([z, n]) => z + '_' + n).sort().join('+'), fus = new Set(fusionChannels(a, b).map(c => key(c.prods)));
      dtFused = rnd() < gamowP(a, b, Ecm * MEV).P;
      keep = (pt) => fus.has(key(pt.list.map(i => FBF[i]))) === dtFused;
    }
    if (!fermiInto(Z1 + Z2, a.N + b.N, M, P, anti, items, moms, keep)) return null;
    if (dtFused) { kind = 'fusion'; sub = `fusion at ${fmtE(Ecm * MEV)} in their own frame`; } else sub = `breakup at ${fmtE(Ecm * MEV)} in their own frame`;
  } else if (A <= 16 || eps >= 40 || (eps >= 15 && rnd() < (eps - 15) / 25)) {
    _qgpLast = null; _incLast = null;
    const one = A1 === 1 ? a : A2 === 1 ? b : null, many = one === a ? b : a;
    const inc = INC_ON && !W.d3 && !anti && one && many.Z + many.N > 16 && eps >= 40 && eps < 10000 && cascadeInto(one, many, one === a ? Pa : Pb, one === a ? Pb : Pa, b3, items, moms); // (Experimental: the intranuclear cascade)
    if (inc === 'pass') return null;
    if (!inc && !fragmentInto(a, b, Pa, Pb, b3, anti, items, moms)) { if (A <= 16 || eps >= 40) return null; slow = true; } // (between 15 and 40 MeV a nucleon, a fireball with no consistent outcome (too little energy for its spectators' excitation) is the slow side's compound nucleus or exchange below; it was nothing, so a head-on α on gold at 100 MeV passed through one time in three, 1.26 bug fix)
    else {
      sub = `${Math.min(A1, A2) === 1 ? 'spallation' : 'fragmentation'}, ${fmtE(eps * MEV)} per nucleon` + (_incLast ? `: a cascade of ${_incLast.coll} collisions, ${_incLast.out} out fast, ${fmtE(_incLast.Ex * MEV)} left to boil off` : '');
      if (_qgpLast) { const g = _qgpLast; kind = 'qgp'; sub = `quark–gluon plasma: ${g.Bp} nucleons melted at √s_NN = ${fmtE(g.sNN * MEV)}, froze out into ${g.n.toLocaleString('en-US')} hadrons`; addQGP(x, y, g.n, g.sNN, g.Bp); }
    }
  } else slow = true;
  if (slow) {
    const ZZ = Z1 * Z2, light = Math.min(A1, A2) <= 4, pCN = light ? 1 : 1 / (1 + Math.exp((ZZ - 1700) / 120));
    if ((light || b3 < 0.75 * bg) && rnd() < pCN) {
      const Zc = Z1 + Z2, Nc = a.N + b.N;
      compoundDecay(Zc, Nc, M, P, anti, items, moms, 0);
      kind = 'fusion'; sub = `compound nucleus ${nucSymA(Zc, Nc, anti)}* at ${fmtE((M - nucMeV(Zc, Nc)) * MEV)} excitation`;
    } else {
      if (!binaryInto(a, b, M, P, Pa, anti, items, moms, Ecm, VB, ZZ > 1200)) return null;
      sub = ZZ > 1200 ? 'quasi-fission: they part before fusing' : 'deep-inelastic: nucleons exchanged';
    }
  }
  const out = finishReaction(a, b, items, moms, x, y, kind, sub);
  if (dtFused) W.count.fusion++;
  return out;
}
/* Diffraction: nuclear elastic scattering at about λ/R (ħc/(p·R)). */
function diffract(a, b, ps, R) {
  const th = gauss() * 197.327 / (ps * R), la = partLabel(a), lb = partLabel(b);
  elasticTurn(a, b, th);
  return `${la} + ${lb}: nuclear elastic scattering, ${Math.abs(th * 180 / Math.PI).toFixed(1)}°`;
}
/* Turn two particles' relative momentum by th in their own frame (exact relativistic kinematics; energy and momentum
   kept, the books settled for any bond broken). */
function elasticTurn(a, b, th) {
  if (W.d3) { elasticTurn3(a, b, th); return; }
  const S = nucBegin([a, b]);
  const ma = restE(a) / MEV, mb = restE(b) / MEV, Pa = p4of(a), Pb = p4of(b), E = Pa[0] + Pb[0], bx = (Pa[1] + Pb[1]) / E, by = (Pa[2] + Pb[2]) / E;
  const As = toRest(Pa, bx, by), Bs = toRest(Pb, bx, by), [qx, qy] = turn2(As[1], As[2], th);
  for (const [p, V, m] of [[a, toLab([As[0], qx, qy], bx, by), ma], [b, toLab([Bs[0], -qx, -qy], bx, by), mb]]) {
    const pm = Math.hypot(V[1], V[2]) || 1, K = Math.max(1e-6, (V[0] - m) * MEV);
    if (p.bonds.length && K > 20) for (const bd of p.bonds.slice()) removeBond(bd);
    setMotion(p, K, V[1] / pm, V[2] / pm);
  }
  settleKE(S, 0, [a, b]);
}
/* (3-D, 1.25) The same with the depth: the relative momentum turned by th about an axis across it, at a random azimuth. */
function elasticTurn3(a, b, th) {
  const S = nucBegin([a, b]);
  const ma = restE(a) / MEV, mb = restE(b) / MEV, Pa = p4of(a), Pb = p4of(b), E = Pa[0] + Pb[0], bx = (Pa[1] + Pb[1]) / E, by = (Pa[2] + Pb[2]) / E, bz = (Pa[3] + Pb[3]) / E;
  const As = toRest(Pa, bx, by, bz), Bs = toRest(Pb, bx, by, bz);
  let qx, qy, qz;
  // (3-D collider, 1.36: a glancing turn of a beam particle stays in the ring's plane, as nuclearScatter3's; a larger one takes it off the orbit)
  if ((a.beam || b.beam) && Math.abs(th) <= 0.0175) { const c = Math.cos(th), s = Math.sin(th); qx = As[1] * c - As[2] * s; qy = As[1] * s + As[2] * c; qz = As[3]; }
  else { const q = turn3(As[1], As[2], As[3], Math.abs(th)); qx = q[0]; qy = q[1]; qz = q[2]; if (W.collider && W.collider.kind === 'ring') for (const p of [a, b]) if (p.beam) { p.caught = true; p.beam = null; } }
  for (const [p, V, m] of [[a, toLab([As[0], qx, qy, qz], bx, by, bz), ma], [b, toLab([Bs[0], -qx, -qy, -qz], bx, by, bz), mb]]) {
    const pm = Math.sqrt(V[1] * V[1] + V[2] * V[2] + V[3] * V[3]) || 1, K = Math.max(1e-6, (V[0] - m) * MEV);
    if (p.bonds.length && K > 20) for (const bd of p.bonds.slice()) removeBond(bd);
    setMotion(p, K, V[1] / pm, V[2] / pm, 0, 0, V[3] / pm);
    if (W.collider) flatBeam(p);
  }
  settleKE(S, 0, [a, b]);
}
/* Kinematics in hand (items, moms): the reactants go, the products come, the books close, the event is shown. */
function doReaction(a, b, items, P, M, x, y, kind, sub) {
  const vs = phaseSpace(M, items.map(massOf));
  if (!vs) return null;
  const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0];
  return finishReaction(a, b, items, vs.map(v => toLab(v, bx, by, bz)), x, y, kind, sub);
}
/* (1.27 bug 10) An event that remakes a muonic atom's nucleus (a reaction, a neutron's (n,p) or (n,α), fission) leaves the
   muon bound to the new nucleus with the most charge, as in nature (it took the old atom's record away with it before:
   muBoundTick's "atom gone", 37 of 64 muonic lead atoms ended early by the neutrons of their neighbours' captures). Its
   binding is the new nucleus's (MU_EB, or the exotic atoms' xaLevel of 1s), its lifetime follows from the new Z and N
   (muRates in muBoundTick), and the change of the bound muon's mass, δ = m_old − m_new, enters the event's books as the
   muon's mass does when it decays (closeEvent's Ein and mIn, or Qm and the nuclear ledger for settleKE's events): the
   products' motion takes it. Returns δ (eV); no product with Z ≥ 2: 0, the muon left to muBoundTick as before. */
function muCarry(olds, ps) {
  let d = 0;
  for (const o of olds) {
    const B = o && o.muB; if (!B) continue;
    let q = null; for (const p of ps) if (p && p.k === NUC && !p.dead && !p.anti && p.Z >= 2 && !p.muB && (!q || p.Z > q.Z || (p.Z === q.Z && p.N > q.N))) q = p;
    if (!q) continue;
    if (B.zx > 1 || (B.mus && B.mus.length > 1)) { // (several, 1.40.1: their bindings in the new nucleus, as many as it can hold; any past that leave with what they had)
      const k = Math.min(muList(B).length, q.Z - 1), sq = xaSq(B.sp || 'mu-'), mus = [];
      for (let j = 0; j < k; j++) mus.push({ Eb: j ? muLevelK(sq, q.Z, q.N, j) : xaLevel(sq, q.Z, q.N, 1), n: MU_SH(j), n0: muList(B)[j].n0 || 0 });
      const lost = muList(B).slice(k).reduce((a, u) => a + MU_M * MEV - u.Eb, 0); if (lost) { W.ledger.escaped += lost; W.ledger.nuc += lost; }
      q.muB = muSum(Object.assign({}, B), mus); q.m = atomMass(q); q.im = 1 / q.m; refresh(q); enforceValence(q, null);
      d += B.m - lost - q.muB.m; o.muB = null;
      const i = W.muBound.indexOf(o); if (i >= 0) W.muBound[i] = q; else W.muBound.push(q);
      continue;
    }
    const Eb = B.zx ? xaLevel(B.sp || 'mu-', q.Z, q.N, 1) : MU_EB(q.Z) * MEV;
    q.muB = Object.assign({}, B, { m: MU_M * MEV - Eb, Eb }); if (B.zx) { q.muB.n = 1; q.muB.mus = [{ Eb, n: 1, n0: B.n0 || 0 }]; }
    q.m = atomMass(q); q.im = 1 / q.m; if (B.zx) { refresh(q); enforceValence(q, null); }
    d += B.m - q.muB.m; o.muB = null;
    const i = W.muBound.indexOf(o); if (i >= 0) W.muBound[i] = q; else W.muBound.push(q);
  }
  return d;
}
function finishReaction(a, b, items, moms, x, y, kind, sub) {
  const gh = [ghostOf(a), ghostOf(b)], ins = [partLabel(a), partLabel(b)], ne = a.ne + b.ne, anti = !!a.anti;
  const partners = [];
  for (const n of [a, b]) for (const bd of n.bonds) partners.push(other(bd, n));
  const S = nucBegin([a, b]);
  // (the chain-reaction map, 1.11: a neutron from a fission that scatters or knocks out neutrons passes its family on to
  // the neutrons that come out, and is not counted as ended)
  const nIn = [a, b].find(q => q.k === NUC && q.Z === 0 && !q.anti && q.kFis !== undefined), nOut = nIn && items.some(it => it.Z === 0 && it.N === 1 && !it.anti);
  const fk = nIn ? nIn.kFis : undefined, fg = nIn ? nIn.kGen : undefined; if (nOut) nIn.kFis = undefined;
  kill(a); kill(b);
  const z = W.d3 ? _evZ3 : 0; // (3-D, 1.25)
  const made = spawnItems(items, moms, x, y, z);
  if (nOut) for (const q of made.ps) if (q.k === NUC && q.Z === 0 && !q.anti) { q.kFis = fk; if (fg !== undefined) q.kGen = fg; }
  if (ne > 0) { // the atoms' electrons (positrons, for antimatter) stay with the new nuclei, heaviest first; any over go free
    let left = ne;
    for (const q of made.ps.filter(q => q.k === NUC && q.Z > 0).sort((p, q) => q.Z - p.Z)) { if (left <= 0) break; const k = Math.min(left, q.Z); q.ne = k; left -= k; refresh(q); }
    for (let i = 0; i < left && W.parts.length < MAX_PARTS; i++) { const [ux, uy, uz = 0] = rdir(); const e = addLepton(anti ? POS : ELEC, x + 0.3 * ux, y + 0.3 * uy, 0, 0, z + 0.3 * uz); setMotion(e, 2 + 8 * rnd(), ux, uy, 0, 0, uz); made.ps.push(e); } // (uz: 3-D, 1.25)
  }
  const dmu = (a.muB || b.muB) ? muCarry([a, b], made.ps) : 0; // (a muonic atom's muon stays with the new nucleus, 1.27 bug 10)
  relink(partners.filter(q => !q.dead));
  closeEvent(S, made, x, y, dmu, dmu);
  const outs = items.filter(it => it.t !== 'g' && it.t !== 'v').map(labelOf).sort();
  const same = outs.length === 2 && outs.join() === ins.slice().sort().join(); // the same two nuclei came out
  if (same) { kind = 'reaction'; sub = items.some(it => it.t === 'g') ? 'nuclear inelastic scattering: one was left excited and gave off γ rays' : 'nuclear elastic scattering'; }
  const txt = `${ins[0]} + ${ins[1]} → ${summarize(items)}`;
  nucEvent(kind, x, y, txt, gh, sub, undefined, z);
  log('nuc', `${txt}${sub ? ` (${sub})` : ''}`);
  flash(x, y, [255, 225, 170], same ? 1.5 : 6, same ? 0.35 : 0.7, z); // (a scattering only a small mark)
  W.count.nreact++;
  tally(items, ins, txt);
  return txt;
}

/* ---- a quark pulled out by hand (the Inspect tab's quark view). The flux tube between it and the rest stretches at
   about 1 GeV per fm until, about a fermi out, it snaps: its energy (RIP_E, put in by the hand, like the Spark tool's)
   makes a quark–antiquark pair. The pulled quark leaves with one of them as a meson; the other takes its place, so the
   hadron left can be another one (a proton becomes a neutron when a u is pulled and the pair is d d̄). In the chamber:
   a nucleon in a nucleus changes in place, the nucleus left with a hole (some MeV of excitation) that it sheds as it
   can (evaporation, break-up, γ rays); a hyperon (Λ, Σ, Ξ, Ω) does not stay but flies off; a Δ decays at once to a
   nucleon and a pion. All of it with exact masses and momenta, in the hadron's own frame. */
const RIP_E = 900; // MeV
const RIP_B = { duu: ['p'], ddu: ['n'], uuu: ['p', 'pi+'], ddd: ['n', 'pi-'], dsu: ['Lam'], suu: ['Sig+'], dds: ['Sig-'], ssu: ['Xi0'], dss: ['Xi-'], sss: ['Omg-'] };
function ripTokens(content) { // quark content (capitals: antiquarks) → what it comes out as
  const qs = [...content], up = (c) => c === c.toUpperCase();
  if (qs.length === 3) { const t = RIP_B[qs.map(c => c.toLowerCase()).sort().join('')]; return t ? (up(qs[0]) ? t.map(conjTok) : t.slice()) : null; }
  const q = qs.find(c => !up(c)), a = qs.find(up);
  if (qs.length !== 2 || !q || !a) return null;
  const k = q + a;
  return [k === 'uU' || k === 'dD' ? 'pi0' : k === 'sS' ? 'eta' : k === 'uD' ? 'pi+' : k === 'dU' ? 'pi-' : k === 'uS' ? 'K+' : k === 'sU' ? 'K-' : rnd() < 0.5 ? 'K0S' : 'K0L'];
}
const RIP_NUC = { p: 1, n: 1, pbar: 1, nbar: 1 };
/* tg: { p, which } a nucleon ('p' or 'n') of a nucleus or atom in W.parts, or { o } an unstable hadron in flight.
   rest, meson: the quark contents left and pulled away. Returns { txt, sel, selX } or null if it cannot happen. */
function quarkRip(tg, rest, meson) {
  const R1 = ripTokens(rest), M1 = ripTokens(meson);
  if (!R1 || !M1) return null;
  const items = [], moms = [];
  if (tg.o) {
    const o = tg.o;
    if (o.dead || !XP[o.sp] || W.exo.indexOf(o) < 0) return null;
    const toks = [...R1, ...M1], its = toks.map(item), K = o.KE / MEV, pm = Math.sqrt(Math.max(0, K * (K + 2 * o.m))), E = o.m + K;
    const Ms = o.m + RIP_E, vs = phaseSpace(Ms, its.map(massOf));
    if (!vs) return null;
    const bx = pm * o.ux / E, by = pm * o.uy / E, bz = W.d3 ? pm * o.uz / E : 0; // (bz: 3-D, 1.25)
    its.forEach((it, i) => { items.push(it); moms.push(toLab(vs[i], bx, by, bz)); });
    const x = o.x, y = o.y, txt = `${o.lab} → ${summarize(items)}`, S = nucBegin([]);
    o.dead = true; o.fate = 'pulled apart by hand: ' + txt;
    const made = spawnItems(items, moms, x, y, o.z);
    closeEvent(S, made, x, y, (Ms * E / o.m) * MEV, o.m * MEV);
    return ripDone(x, y, txt, [o.lab], items, made, R1[0], o.z);
  }
  const p = tg.p;
  if (!p || p.dead || p.k !== NUC || p.Z + p.N < 1) return null;
  const anti = !!p.anti, pulledP = tg.which === 'p';
  let Z = p.Z - (pulledP ? 1 : 0), N = p.N - (pulledP ? 0 : 1);
  if (Z < 0 || N < 0) return null;
  const fly = M1.slice();
  if (RIP_NUC[R1[0]]) { if (R1[0] === 'p' || R1[0] === 'pbar') Z++; else N++; fly.push(...R1.slice(1)); } else fly.push(...R1);
  const A = Z + N, Ex = A >= 2 ? 15 * rnd() : 0, mres = A ? nucMeV(Z, N) + Ex : 0;
  const P = p4of(p, true), m0 = nucMeV(p.Z, p.N), Ms = m0 + RIP_E, fits = fly.map(item);
  const vs = phaseSpace(Ms, A ? [mres, ...fits.map(massOf)] : fits.map(massOf));
  if (!vs) return null;
  const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0];
  let j = 0;
  const li = fits.findIndex(it => it.t === 'x' && it.sp === 'Lam'); // (a Λ too slow to leave the nucleus stays in it: a hypernucleus)
  if (A >= 2 && li >= 0 && !anti && hypCatch(Z, N, mres, vs[0], vs[li + 1], bx, by, items, moms, bz)) {
    fits.forEach((it, k) => { if (k !== li) { items.push(it); moms.push(toLab(vs[k + 1], bx, by, bz)); } });
  } else {
    if (A) residualInto(Z, N, mres, toLab(vs[j++], bx, by, bz), anti, items, moms);
    for (const it of fits) { items.push(it); moms.push(toLab(vs[j++], bx, by, bz)); }
  }
  const x = p.x, y = p.y, z = p.z, gh = [ghostOf(p)], ins = [partLabel(p)], ne = p.ne, partners = [];
  for (const bd of p.bonds) partners.push(other(bd, p));
  const txt = `${ins[0]} → ${summarize(items)}`, S = nucBegin([p]);
  kill(p);
  const made = spawnItems(items, moms, x, y, z); // (z: 3-D, 1.25)
  if (ne > 0) { // its electrons stay with the nuclei left, heaviest first; any over go free
    let left = ne;
    for (const q of made.ps.filter(q => q.k === NUC && q.Z > 0).sort((a, b) => b.Z - a.Z)) { if (left <= 0) break; const k = Math.min(left, q.Z); q.ne = k; left -= k; refresh(q); }
    for (let i = 0; i < left && W.parts.length < MAX_PARTS; i++) { const [ux, uy, uz = 0] = rdir(); const e = addLepton(anti ? POS : ELEC, x + 0.3 * ux, y + 0.3 * uy, 0, 0, z + 0.3 * uz); setMotion(e, 2 + 8 * rnd(), ux, uy, 0, 0, uz); made.ps.push(e); } // (uz: 3-D, 1.25)
  }
  relink(partners.filter(q => !q.dead));
  closeEvent(S, made, x, y, (Ms - m0) * (P[0] / m0) * MEV, 0);
  nucEvent('reaction', x, y, txt, gh, 'a quark pulled out by hand', undefined, z);
  return ripDone(x, y, txt, ins, items, made, RIP_NUC[R1[0]] ? null : R1[0], z);
}
function ripDone(x, y, txt, ins, items, made, hyp, z = 0) { // (z: the event's caption and flash at its depth in 3-D; they were put at z = 0, 1.26 sweep)
  log('nuc', `${txt} (a quark pulled out by hand)`);
  flash(x, y, [255, 200, 160], 4, 0.6, z);
  W.count.nreact++;
  tally(items, ins, txt);
  const xo = hyp ? made.xs.find(o => o.sp === hyp) : null;
  const nucs = made.ps.filter(q => q.k === NUC).sort((a, b) => (b.Z + b.N) - (a.Z + a.N));
  return { txt, selX: xo ? { kind: 'exo', o: xo } : null, sel: xo ? null : nucs[0] || null };
}

/* ---- a hot nucleus cools. Statistical model (Weisskopf for particles, Bohr–Wheeler for fission), level density
   a = A/8 MeV⁻¹: each channel's weight goes as g·μ·A^⅔·T²·e^(2√(aU)), U being the residue's excitation at most
   (the excitation, less the separation energy and the Coulomb barrier), T = √(U/a); d, t and ³He form less readily
   (suppressed). The particle takes a kinetic energy from the evaporation spectrum ε·e^(−ε/T); the last of the
   excitation leaves as γ rays. Exact masses throughout: every step is a two-body decay of the excited nucleus. */
const EVAP = [[0, 1, 2, 1], [1, 0, 2, 1], [2, 2, 1, 1], [1, 1, 3, 0.06], [1, 2, 2, 0.02], [2, 1, 2, 0.02]]; // Z, N, spin states, suppression
function fissionBarrier(Z, A) { // liquid drop (Myers and Swiatecki), with the shell corrections that hold actinides and superheavies together
  const I = (A - 2 * Z) / A, k = 1 - 1.7826 * I * I, x = Z * Z / A / (50.883 * k), Es = 17.9439 * k * Math.pow(A, 2 / 3);
  const f = x >= 1 ? 0 : x > 2 / 3 ? 0.83 * (1 - x) ** 3 : 0.38 * (0.75 - x);
  return Z >= 88 ? Math.max(Es * f, Z <= 100 ? 6 : 5.5) : Es * f;
}
function compoundDecay(Z, N, Ms, P, anti, items, moms, depth) {
  for (let step = 0; step < 160; step++) {
    const A = Z + N;
    if (Z < 1 || A < 2) break;
    if (Z > Z_MAX && fissionInto(Z, N, Ms, P, anti, items, moms, depth)) return; // past the last element nothing holds together: it splits at once
    const mgs = nucMeV(Z, N), Es = Ms - mgs;
    if (Es < 1e-4) break;
    if (A <= 16) { if (fermiInto(Z, N, Ms, P, anti, items, moms)) return; break; }
    const lw = [], ch = [];
    for (const [z, n, g, f] of EVAP) {
      const Zr = Z - z, Nr = N - n, Ar = Zr + Nr;
      if (Zr < 1 || Nr < 0 || Ar < 2) continue;
      const mx = nucMeV(z, n), mr = nucMeV(Zr, Nr), V = z ? 0.85 * 1.44 * z * Zr / (1.5 * (Math.cbrt(Ar) + Math.cbrt(z + n))) : 0, U = Ms - mx - mr - V;
      if (!(U > 0.01)) continue;
      const ar = Ar / 8;
      lw.push(Math.log(g * f * (z + n) * Math.pow(Ar, 2 / 3) * U / ar) + 2 * Math.sqrt(ar * U)); ch.push([z, n, mx, mr, U, ar]);
    }
    if (Z >= 70 && depth < 1) {
      const Uf = Es - fissionBarrier(Z, A), af = 1.05 * A / 8, s2 = Uf > 0 ? 2 * Math.sqrt(af * Uf) : 0;
      if (s2 > 1) { lw.push(Math.log(10 / (2 * af) * (s2 - 1)) + s2); ch.push('f'); }
    }
    if (!ch.length) break;
    const top = Math.max(...lw);
    const c = pickBr(lw.map((l, i) => [Math.exp(l - top), ch[i]]));
    if (c === 'f') { if (fissionInto(Z, N, Ms, P, anti, items, moms, depth)) return; break; }
    const [z, n, mx, mr, U, ar] = c, T = Math.sqrt(U / ar);
    let eps = -1;
    for (let t = 0; t < 30 && !(eps >= 0 && eps <= U); t++) eps = -T * Math.log(Math.max(1e-300, rnd() * rnd()));
    if (!(eps >= 0 && eps <= U)) eps = U * rnd();
    const Mr = mr + (U - eps), u = rdir(), [v1, v2] = twoBody(Ms, mx, Mr, ...u), bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0];
    items.push({ t: 'A', Z: z, N: n, anti }); moms.push(toLab(v1, bx, by, bz));
    P = toLab(v2, bx, by, bz); Ms = Mr; Z -= z; N -= n;
  }
  gammaOut(Z, N, Ms, P, anti, items, moms);
}
/* The residue: what is left of its excitation leaves as a few γ rays. */
function gammaOut(Z, N, Ms, P, anti, items, moms) {
  const mgs = nucMeV(Z, N);
  for (let k = 1; Ms - mgs > 1e-4 && k <= 3; k++) {
    const Es = Ms - mgs, Mi = k < 3 && Es > 3 ? mgs + Es * (0.3 + 0.4 * rnd()) : mgs;
    const u = rdir(), [vg, vr] = twoBody(Ms, 0, Mi, ...u), bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0];
    items.push({ t: 'g' }); moms.push(toLab(vg, bx, by, bz));
    P = toLab(vr, bx, by, bz); Ms = Mi;
  }
  items.push({ t: 'A', Z, N, anti }); moms.push(P);
}
/* Fission of a hot nucleus: asymmetric for actinides with little excitation, symmetric otherwise; the fragments' total
   kinetic energy from Viola's systematics (0.1189 Z²/A^⅓ + 7.3 MeV); the rest of the energy heats them, and they
   cool in turn (prompt neutrons). */
function fissionInto(Z, N, Ms, P, anti, items, moms, depth) {
  const A = Z + N, Es = Ms - nucMeV(Z, N);
  for (let t = 0; t < 12; t++) {
    const A1 = clamp(Math.round(Z >= 88 && Es < 18 ? FISSION.light * A / 236 + gauss() * FISSION.sigma : A / 2 + gauss() * 0.065 * A), 20, A - 20);
    const Z1 = clamp(Math.round(Z * A1 / A + gauss() * 0.6), 8, Z - 8), N1 = A1 - Z1, Z2 = Z - Z1, N2 = A - A1 - Z2;
    if (N1 < 0 || N2 < 0) continue;
    const m1 = nucMeV(Z1, N1), m2 = nucMeV(Z2, N2), avail = Ms - m1 - m2;
    if (!(avail > 1)) continue;
    const TKE = Math.min(0.1189 * Z * Z / Math.cbrt(A) + 7.3, 0.9 * avail), Ex = avail - TKE, E1 = Ex * A1 / A;
    const u = rdir(), [v1, v2] = twoBody(Ms, m1 + E1, m2 + Ex - E1, ...u), bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0];
    compoundDecay(Z1, N1, m1 + E1, toLab(v1, bx, by, bz), anti, items, moms, depth + 1);
    compoundDecay(Z2, N2, m2 + Ex - E1, toLab(v2, bx, by, bz), anti, items, moms, depth + 1);
    return true;
  }
  return false;
}
/* Light systems break up all at once into nucleons and light nuclei (Fermi's model): each way of splitting (Z, N) into
   the bound light nuclei below is weighed by its phase space in two dimensions, (S/(2πħ)²)^(n−1)·(2π)^(n−1)/Γ(n−1)·
   Πg/G·(Πm/M)·E^(n−2) for n fragments with kinetic energy E, spin states g and G the permutations of identical ones,
   S the area of a disc of radius 1.4·A^⅓ fm, doubled. */
const FBF = [[0, 1, 2], [1, 0, 2], [1, 1, 3], [1, 2, 2], [2, 1, 2], [2, 2, 1], [3, 3, 3], [3, 4, 4], [4, 3, 4], [4, 5, 4], [5, 5, 7], [5, 6, 4], [6, 6, 1], [6, 7, 2], [7, 7, 3], [7, 8, 2], [8, 8, 1]];
const _fbCache = new Map();
function fermiParts(Z, N) {
  const key = Z * 100 + N;
  let out = _fbCache.get(key);
  if (out) return out;
  const lists = [];
  const rec = (z, n, start, list) => {
    if (!z && !n) { if (list.length >= 2) lists.push(list.slice()); return; }
    if (list.length >= 7 || lists.length > 6000) return;
    for (let i = start; i < FBF.length; i++) { const [fz, fn] = FBF[i]; if (fz <= z && fn <= n) { list.push(i); rec(z - fz, n - fn, i, list); list.pop(); } }
  };
  rec(Z, N, 0, []);
  out = lists.map(list => {
    let lg = 0, sm = 0, lm = 0; const cnt = {};
    for (const i of list) { const [fz, fn, g] = FBF[i], m = nucMeV(fz, fn); lg += Math.log(g) + Math.log(m); sm += m; lm += Math.log(m); cnt[i] = (cnt[i] || 0) + 1; }
    for (const c of Object.values(cnt)) lg -= lnFact(c);
    return { list, lg, sm, lm, n: list.length }; // (lm: Σ ln m alone, for the 3-D weights, 1.25)
  });
  _fbCache.set(key, out);
  return out;
}
function fermiInto(Z, N, Ms, P, anti, items, moms, keep) { // keep(pt): which ways apart are allowed (all, if not given)
  const A = Z + N, R = 1.4 * Math.cbrt(A), c0 = Math.log(2 * Math.PI * R * R / (4 * Math.PI * Math.PI * 197.327 * 197.327) * 2 * Math.PI);
  const opts = [];
  if (W.d3) { // (3-D, 1.25: Fermi's weights in three dimensions, (V/(2πħ)³)^(n−1)·(2π)^(3(n−1)/2)/Γ(3(n−1)/2)·Πg/G·(Πm/M)^(3/2)·E^((3n−5)/2), V the volume of a ball of radius 1.4·A^⅓ fm, doubled)
    const c3 = Math.log(2 * 4 / 3 * Math.PI * R * R * R / Math.pow(2 * Math.PI * 197.327, 3) * Math.pow(2 * Math.PI, 1.5));
    for (const pt of fermiParts(Z, N)) { const E = Ms - pt.sm, n = pt.n; if (E > 0 && (!keep || keep(pt))) opts.push([(n - 1) * c3 + (pt.lg - pt.lm) + 1.5 * (pt.lm - Math.log(Ms)) - lnGamma(1.5 * (n - 1)) + (1.5 * n - 2.5) * Math.log(E), pt]); }
  } else
  for (const pt of fermiParts(Z, N)) { const E = Ms - pt.sm; if (E > 0 && (!keep || keep(pt))) opts.push([(pt.n - 1) * c0 + pt.lg - Math.log(Ms) - lnFact(Math.max(0, pt.n - 2)) + (pt.n - 2) * Math.log(E), pt]); }
  if (!opts.length) return false;
  const top = Math.max(...opts.map(o => o[0])), pt = pickBr(opts.map(([l, p]) => [Math.exp(l - top), p]));
  const its = pt.list.map(i => ({ t: 'A', Z: FBF[i][0], N: FBF[i][1], anti })), vs = phaseSpace(Ms, its.map(massOf));
  if (!vs) return false;
  const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0];
  its.forEach((it, i) => { items.push(it); moms.push(toLab(vs[i], bx, by, bz)); });
  return true;
}
/* Deep-inelastic collisions and quasi-fission: the touching nuclei exchange nucleons (a few, or towards equal masses
   when they stay together long enough), their motion is damped, and they part again, hot, near the Coulomb energy
   of the two touching fragments. */
function binaryInto(a, b, M, P, Pa, anti, items, moms, Ecm, VB, quasi) {
  const Z1 = a.Z, A1 = a.Z + a.N, ZT = a.Z + b.Z, NT = a.N + b.N, AT = ZT + NT;
  const bx = P[1] / P[0], by = P[2] / P[0], bz = (P[3] || 0) / P[0], d = toRest(Pa, bx, by, bz), dn = pmag(d) || 1;
  for (let t = 0; t < 12; t++) {
    const kap = quasi ? 0.3 + 0.7 * rnd() : 0.3 * rnd();
    const Af = clamp(Math.round(A1 + kap * (AT / 2 - A1) + gauss() * Math.sqrt(1 + kap * AT / 15)), 4, AT - 4);
    const Zf = clamp(Math.round(Z1 + (Af - A1) * ZT / AT + gauss() * 0.7), 2, ZT - 2), Nf = Af - Zf, Zg = ZT - Zf, Ng = NT - Nf;
    if (Nf < 0 || Ng < 0 || Nf > 2 * Zf + 6 || Ng > 2 * Zg + 6 || Zf > Nf + 3 || Zg > Ng + 3 || Zf > Z_MAX || Zg > Z_MAX) continue;
    const mf = nucMeV(Zf, Nf), mg = nucMeV(Zg, Ng), avail = M - mf - mg;
    if (!(avail > 0.5)) continue;
    const Vc = 1.44 * Zf * Zg / (1.2 * (Math.cbrt(Af) + Math.cbrt(AT - Af)) + 2);
    const TKE = Math.min(0.95 * avail, quasi ? Vc * (0.85 + 0.25 * rnd()) : Vc + Math.max(0, Ecm - VB) * (0.15 + 0.6 * rnd()));
    const Ex = avail - TKE, Ef = Ex * Af / AT;
    const u = turnU(d.slice(1).map(c => c / dn), (rnd() - 0.5) * (quasi ? 2.4 : 0.9)); // (3-D: turned about an axis across it, 1.25)
    const [v1, v2] = twoBody(M, mf + Ef, mg + Ex - Ef, ...u);
    compoundDecay(Zf, Nf, mf + Ef, toLab(v1, bx, by, bz), anti, items, moms, 0);
    compoundDecay(Zg, Ng, mg + Ex - Ef, toLab(v2, bx, by, bz), anti, items, moms, 0);
    return true;
  }
  return false;
}
/* The fraction of disc 1 (radius R1) inside disc 2 (radius R2) at centre distance d: the overlap of two nuclei seen
   along the beam. */
function lensFrac(R1, R2, d) {
  if (d >= R1 + R2) return 0;
  if (d <= Math.abs(R1 - R2)) return R1 <= R2 ? 1 : R2 * R2 / (R1 * R1);
  const a1 = Math.acos(clamp((d * d + R1 * R1 - R2 * R2) / (2 * d * R1), -1, 1)), a2 = Math.acos(clamp((d * d + R2 * R2 - R1 * R1) / (2 * d * R2), -1, 1));
  const area = R1 * R1 * a1 + R2 * R2 * a2 - 0.5 * Math.sqrt(Math.max(0, (-d + R1 + R2) * (d + R1 - R2) * (d - R1 + R2) * (d + R1 + R2)));
  return area / (Math.PI * R1 * R1);
}
/* Participants and spectators. The part of each nucleus that overlaps the other (a nucleon: all of it, striking a
   column of the other about 0.35 per fm long) forms a fireball with all the energy of the collision but what the
   spectators carry on with at their nucleus's speed, heated by 13–30 MeV per nucleon torn away. */
let _qgpLast = null; // (the last plasma made: for the caption)
function fragmentInto(a, b, Pa, Pb, b3, anti, items, moms) {
  const sd = [a, b].map((p, i) => ({ Z: p.Z, N: p.N, A: p.Z + p.N, P: i ? Pb : Pa, R: 1.2 * Math.cbrt(p.Z + p.N) }));
  for (const [s, o] of [[sd[0], sd[1]], [sd[1], sd[0]]]) {
    if (s.A === 1) s.ap = 1;
    else if (o.A === 1) s.ap = clamp(Math.round(1 + 0.35 * 2 * Math.sqrt(Math.max(0, s.R * s.R - b3 * b3)) + 0.7 * gauss()), 1, s.A);
    else { const f = lensFrac(s.R, o.R, b3); s.ap = clamp(Math.round(s.A * f + gauss() * Math.sqrt(s.A * f * (1 - f) + 0.25)), 1, s.A); }
    s.zp = s.ap === s.A ? s.Z : clamp(Math.round(s.Z * s.ap / s.A + gauss() * Math.sqrt(0.25 * s.ap)), Math.max(0, s.ap - s.N), Math.min(s.Z, s.ap));
    s.Zs = s.Z - s.zp; s.Ns = s.N - (s.ap - s.zp);
    if (s.Zs < 1 && s.Ns > 0) { s.ap = s.A; s.zp = s.Z; s.Zs = 0; s.Ns = 0; } // (no protons left to hold the rest together: it all takes part)
  }
  const Bp = sd[0].ap + sd[1].ap, Qp = sd[0].zp + sd[1].zp;
  // (a W or Z, 1.27: by the binary nucleon collisions in it, about a·b/min(a, b)^⅔ for a and b participants (p + A: b;
  // central Au + Au: 1,150, Glauber's 1,050), at √s_NN; drawn once, only above 82 GeV)
  const sNN0 = mass4(add4(Pa.map(c => c / sd[0].A), Pb.map(c => c / sd[1].A)));
  const ew = sNN0 > EW.HMIN ? ewDraw(sNN0, Infinity, 0, 'pp', Pa, Pb, sd[0].ap * sd[1].ap / Math.pow(Math.max(1, Math.min(sd[0].ap, sd[1].ap)), 2 / 3)) : null;
  if (ew && anti) ew.sp = XP[ew.sp].cc;
  const hv = RP.res && sNN0 > HF_THR.cc * 1000 ? hfNucl(sNN0, sd[0].ap * sd[1].ap / Math.pow(Math.max(1, Math.min(sd[0].ap, sd[1].ap)), 2 / 3)) : []; // (charm and bottom by the binary collisions, 1.27 item 28)
  let hB = 0, hQ = 0, hM = 0; for (const t of hv) { hB += XP[t].B || 0; hQ += XP[t].q; hM += XP[t].m; }
  for (let att = 0; att < 4; att++) {
    let F = add4(Pa, Pb);
    for (const s of sd) {
      s.Ps = null;
      if (s.Zs + s.Ns < 1) continue;
      s.Ex = s.Zs + s.Ns >= 2 ? Math.min(s.ap * (13 + 17 * rnd()), 8 * (s.Zs + s.Ns)) * Math.pow(0.4, att) : 0;
      s.Ms = nucMeV(s.Zs, s.Ns) + s.Ex;
      const k = s.Ms / mass4(s.P);
      s.Ps = W.d3 ? s.P.map(c => c * k) : [s.P[0] * k, s.P[1] * k, s.P[2] * k]; // (3-D: four components, 1.25)
      F = W.d3 ? F.map((c, i) => c - s.Ps[i]) : [F[0] - s.Ps[0], F[1] - s.Ps[1], F[2] - s.Ps[2]];
    }
    if (!(F[0] > 0)) continue;
    const MF = mass4(F), epsP = (MF - Bp * 938.9) / Bp;
    if (!(epsP > 0)) continue;
    const fx = F[1] / F[0], fy = F[2] / F[0], fz = (F[3] || 0) / F[0], Ab = toRest(Pa, fx, fy, fz), Lb = Math.hypot(Ab[1], Ab[2]) || 1, bax = Ab[1] / Lb, bay = Ab[2] / Lb, ax3 = unit3(Ab); // (the beams' axis, in the fireball's frame; ax3: in 3-D, 1.25)
    let fb, vs;
    const hvOn = hv.length && Bp - hB >= 0 && hM < 0.5 * (MF - Bp * 938.9 - 300 - (ew ? ew.m : 0)), mh = hvOn ? hM : 0, bh = hvOn ? hB : 0, qh = hvOn ? hQ : 0; // (the heavy hadrons, when the fireball can make them and keep half its energy, 1.27 item 28)
    if (epsP >= QGP.eps && Bp >= QGP.minA) { // the overlap melts into a quark–gluon plasma, which freezes out into hadrons
      const ewOn = ew && MF > ew.m + Bp * 938.9 + 300; // (a W or Z with the plasma's hadrons: they share what it leaves, its charge taken from theirs, 1.27)
      const sNN = 2 * (epsP + 938.9), q = qgpHadrons(MF - (ewOn ? ew.m : 0) - mh, Bp - bh, Qp - (ewOn ? (anti ? -1 : 1) * ewQ(ew) : 0) - qh, sNN);
      if (!q) continue;
      fb = anti ? q.items.map(conjItem) : q.items;
      if (ewOn) fb.push(ew);
      if (hvOn) for (const t of hv) fb.push(item(anti ? conjTok(t) : t));
      { const ri = fb.length <= 4000 ? resonate(fb, MF) : fb, v2 = jetMomenta(ri, MF, bax, bay, { thermal: true, ax3 }); if (v2) { fb = ri; vs = v2; } else vs = jetMomenta(fb, MF, bax, bay, { thermal: true, ax3 }); }
      if (!vs) continue;
      for (let i = fb.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [fb[i], fb[j]] = [fb[j], fb[i]]; [vs[i], vs[j]] = [vs[j], vs[i]]; } // (shuffled: if not all fit in the chamber, those that do are a fair sample)
      _qgpLast = { n: q.items.length, sNN, muB: q.muB, Bp }; // (the hadrons it froze into: resonances counted as what they become)
    } else {
      const ewOn = ew && MF > ew.m + Bp * 938.9 + 300; // (a W or Z made: the rest from what it leaves, 1.27)
      fb = hadronize(MF - (ewOn ? ew.m : 0) - mh, anti ? -(Bp - bh) : Bp - bh, (anti ? -(Qp - qh) : Qp - qh) - (ewOn ? ewQ(ew) : 0), { pFrac: Qp / Bp, clusters: epsP });
      if (!fb) continue;
      if (ewOn) fb.push(ew);
      if (hvOn) for (const t of hv) fb.push(item(anti ? conjTok(t) : t)); // (1.27 item 28)
      vs = null;
      if (epsP > 2000 && fb.length >= 3) { const ri = resonate(fb, MF), v2 = jetMomenta(ri, MF, bax, bay, { lead: isBaryonItem, ptScale: 0.7, ax3 }); if (v2) { fb = ri; vs = v2; } } // (high energy: along the beams, as strings stretch)
      if (!vs) vs = phaseSpace(MF, fb.map(massOf));
      if (!vs) continue;
    }
    fb.forEach((it, i) => { items.push(it); moms.push(toLab(vs[i], fx, fy, fz)); });
    for (const s of sd) if (s.Ps) compoundDecay(s.Zs, s.Ns, s.Ms, s.Ps, anti, items, moms, 0);
    return true;
  }
  return false;
}

/* ---- the intranuclear cascade (Settings → Experimental, 1.08): a nucleon striking a nucleus (A > 16) at 40 MeV to
   10 GeV a nucleon is followed collision by collision through it, instead of the participant fireball above. In the
   nucleus's own frame its nucleons sit at random in a disc of radius 1.2·A^⅓ fm (the world is flat) and move with
   Fermi momenta up to 260 MeV/c. A fast particle meets the first nucleon whose distance from its path is inside
   ρ₀σ/2n (n the nucleons per fm² of the flat nucleus, ρ₀ = 0.16 fm⁻³: so the mean free path is nuclear matter's,
   1/(ρ₀σ), about 1.5 fm, and not the much shorter one of nucleons packed into a disc) (σ the nucleon–nucleon cross section at their energy: the measured tables above 290 MeV, 25 + 4500·(1/T −
   1/290) mb below, about the mean of pp and np); the pair scatters (elastic, forward-peaked when fast) or, with the
   inelastic share of σ and energy enough, makes a pion; an outcome that would put a nucleon inside the Fermi sea is
   forbidden (Pauli blocking) and the particle flies on. Struck nucleons cascade in turn. A nucleon reaching the
   surface leaves if it has more than 45 MeV (the depth of the well it climbs out of, given up; the projectile gained
   it falling in), and stays otherwise;
   pions leave. What is left is the residual nucleus, with exactly the energy and momentum that did not leave: its
   excitation is what the cascade deposited, and it cools as any (compoundDecay: neutrons, protons, α, fission).
   Returns 'pass' if it goes through without meeting a nucleon (twice running: nothing happens), false (the fireball
   model is used) if no consistent outcome turns up in a few tries. */
let INC_ON = false;
const INC_PF = 260, INC_U = 45, INC_MN = 938.9;
function incSigma(sqs) { // mb: nucleon–nucleon total, by the pair's invariant mass
  const T = Math.max(1, (sqs * sqs - 4 * INC_MN * INC_MN) / (2 * INC_MN));
  return T >= 290 ? nnTable(NN_TOT, sqs) : 25 + 4500 * (1 / T - 1 / 290);
}
function cascadeInto(proj, targ, Pp, Pt, b3, items, moms) {
  const Zt = targ.Z, Nt = targ.N, At = Zt + Nt, R = 1.2 * Math.cbrt(At), Ptot = add4(Pp, Pt);
  const tx = Pt[1] / Pt[0], ty = Pt[2] / Pt[0], tz = (Pt[3] || 0) / Pt[0], P0 = toRest(Pp, tx, ty, tz), p0 = Math.hypot(P0[1], P0[2]);
  if (!(p0 > 0)) return false;
  const cu = P0[1] / p0, su = P0[2] / p0; // (the cascade is worked out with the projectile along +x, then turned back)
  const back = (E, kx, ky) => toLab([E, kx * cu - ky * su, kx * su + ky * cu], tx, ty, tz);
  let passed = 0;
  for (let att = 0; att < 6; att++) {
    const nx = new Float64Array(At), ny = new Float64Array(At), kx = new Float64Array(At), ky = new Float64Array(At), isP = new Uint8Array(At), hit = new Uint8Array(At);
    for (let i = 0; i < At; i++) {
      const r = R * Math.sqrt(rnd()), t = 2 * Math.PI * rnd(), k = INC_PF * Math.sqrt(rnd()), s = 2 * Math.PI * rnd();
      nx[i] = r * Math.cos(t); ny[i] = r * Math.sin(t); kx[i] = k * Math.cos(s); ky[i] = k * Math.sin(s); isP[i] = i < Zt ? 1 : 0;
    }
    // the moving particles: [x, y, kx, ky, m, kind ('N' or a pion), charge, last nucleon met]
    const T0 = Math.hypot(INC_MN, p0) - INC_MN + INC_U, pIn = Math.sqrt(T0 * (T0 + 2 * INC_MN)); // (falling into the well it gains its depth, as it gives it up again leaving)
    const mv = [{ x: -R - 0.5, y: (rnd() < 0.5 ? -1 : 1) * Math.min(b3, R), kx: pIn, ky: 0, m: INC_MN, nuc: true, q: proj.Z, last: -1 }];
    const out = []; let nColl = 0, ok = true;
    const rMfp = 0.16 / 10 / (2 * At / (Math.PI * R * R)); // (a nucleon is met within σ·rMfp of the path: the mean free path of nuclear matter, 1/(ρ₀σ), ρ₀ = 0.16 fm⁻³, in a nucleus laid flat)
    while (mv.length && ok) {
      const c = mv.pop(), kk = Math.hypot(c.kx, c.ky);
      if (!(kk > 0)) { if (c.nuc) continue; ok = false; break; }
      const ux = c.kx / kk, uy = c.ky / kk, E1 = Math.hypot(c.m, kk);
      // the surface ahead
      const bq = c.x * ux + c.y * uy, cq = c.x * c.x + c.y * c.y - R * R, disc = bq * bq - cq, sExit = disc > 0 ? -bq + Math.sqrt(disc) : 0;
      let best = -1, bs = sExit, sig = 0;
      if (c.nuc && nColl < 400) for (let j = 0; j < At; j++) {
        if (hit[j] || j === c.last) continue;
        const rx = nx[j] - c.x, ry = ny[j] - c.y, s = rx * ux + ry * uy; if (s <= 0 || s >= bs) continue;
        const d = Math.abs(rx * uy - ry * ux), E2 = Math.hypot(INC_MN, kx[j], ky[j]), sqs = mass4([E1 + E2, c.kx + kx[j], c.ky + ky[j]]), sg = incSigma(sqs);
        if (d < sg * rMfp) { best = j; bs = s; sig = sg; }
      }
      if (best < 0) { // at the surface: out, or caught
        if (!c.nuc) { out.push(c); continue; }
        const T = E1 - c.m;
        if (T > INC_U) { const k2 = Math.sqrt(Math.max(0, (T - INC_U) * (T - INC_U + 2 * c.m))); out.push({ ...c, kx: ux * k2, ky: uy * k2 }); }
        continue; // (too slow to climb out: it stays, and its energy heats the residual nucleus)
      }
      const j = best, cx = c.x + ux * bs, cy = c.y + uy * bs, E2 = Math.hypot(INC_MN, kx[j], ky[j]);
      const Pp2 = [E1 + E2, c.kx + kx[j], c.ky + ky[j]], sqs = mass4(Pp2), bx = Pp2[1] / Pp2[0], by = Pp2[2] / Pp2[0], bz = (Pp2[3] || 0) / Pp2[0];
      const A1 = toRest([E1, c.kx, c.ky], bx, by, bz), pcm = Math.hypot(A1[1], A1[2]);
      let fin; // [[m, kx, ky (frame of the nucleus), nucleon?, charge]]
      const qTot = c.q + isP[j];
      if (rnd() < nnTable(NN_INEL, sqs) / sig && sqs > 2 * INC_MN + 140) { // a pion made
        const opts = [-1, 0, 1].filter(qp => qTot - qp >= 0 && qTot - qp <= 2), qp = opts[Math.floor(rnd() * opts.length)], mp = qp ? 139.57 : 134.98;
        const vs = phaseSpace(sqs, [INC_MN, INC_MN, mp]); if (!vs) { c.x = cx; c.y = cy; c.last = j; mv.push(c); continue; }
        const nP = qTot - qp, q1 = nP >= 1 ? 1 : 0, q2 = nP - q1;
        fin = vs.map((v, i) => { const L = toLab(v, bx, by, bz); return [i < 2 ? INC_MN : mp, L[1], L[2], i < 2, i === 0 ? q1 : i === 1 ? q2 : qp]; });
      } else { // elastic: isotropic when slow, forward when fast (diffraction off a nucleon, about 1 fm)
        const th = pcm < 300 ? 2 * Math.PI * rnd() : gauss() * 197.327 / (pcm * 1.0), cs = Math.cos(th), sn = Math.sin(th);
        const qx = A1[1] * cs - A1[2] * sn, qy = A1[1] * sn + A1[2] * cs, ea = Math.hypot(c.m, pcm), eb = Math.hypot(INC_MN, pcm);
        const L1 = toLab([ea, qx, qy], bx, by, bz), L2 = toLab([eb, -qx, -qy], bx, by, bz);
        fin = [[c.m, L1[1], L1[2], c.nuc, c.q], [INC_MN, L2[1], L2[2], true, isP[j]]];
      }
      if (fin.some(f => f[3] && Math.hypot(f[1], f[2]) < INC_PF)) { c.x = cx; c.y = cy; c.last = j; mv.push(c); continue; } // (Pauli: blocked; it flies on from there)
      hit[j] = 1; nColl++;
      for (const [m, fx, fy, nuc, q] of fin) mv.push({ x: cx, y: cy, kx: fx, ky: fy, m, nuc, q, last: j });
    }
    if (!nColl) { if (++passed >= 2) return 'pass'; continue; } // (it went through without meeting a nucleon: nuclear matter is not opaque)
    if (!ok) continue;
    // what left, in the lab; the residual takes exactly the rest
    let Zr = Zt + proj.Z, Ar = At + 1, Pr = Ptot.slice(); const its = [], ms = [];
    for (const o of out) {
      const E = Math.hypot(o.m, o.kx, o.ky), L = back(E, o.kx, o.ky);
      its.push(o.nuc ? { t: 'A', Z: o.q, N: 1 - o.q, anti: false } : item(o.q > 0 ? 'pi+' : o.q < 0 ? 'pi-' : 'pi0')); ms.push(L);
      Pr = [Pr[0] - L[0], Pr[1] - L[1], Pr[2] - L[2]]; Zr -= o.q; if (o.nuc) Ar--;
    }
    const Nr = Ar - Zr;
    if (Ar < 1 || Zr < 0 || Nr < 0 || !(Pr[0] > 0)) continue;
    const Mr = mass4(Pr), Ex = Mr - nucMeV(Zr, Nr);
    if (!(Ex >= 0) || Ex > 15 * Ar + 50) continue; // (no consistent residual: draw again)
    for (let i = 0; i < its.length; i++) { items.push(its[i]); moms.push(ms[i]); }
    residualInto(Zr, Nr, Mr, Pr, false, items, moms);
    _incLast = { coll: nColl, out: its.length, Ex, Zr, Ar };
    return true;
  }
  return false;
}
let _incLast = null;
/* ---- reach. A nucleus is hit where it is drawn: the nucleus view draws it with every nucleon 0.045 Å across (the
   nuclear scale enlarged, as everything nuclear here), so its radius is 0.045·r(A), r(A) the packed cluster's radius
   in nucleon radii; a pass inside the sum of two radii (and never less than the reaches set for light nuclei) is a
   nuclear encounter, mapped onto real impact parameters as above. */
function nucDrawR(p) { if (p.k !== NUC) return 0; const A = p.Z + p.N; return 0.045 * (A <= 1 ? 1.12 : Math.sqrt((A - 0.5) / 0.82) + 1.12); }
function nucReach(a, b) { return W.ultra ? ultraReach(a, b) : Math.max(a.Z === 0 || b.Z === 0 ? R_NN : R_FUS, nucDrawR(a) + nucDrawR(b)); }
/* ---- the ultra-realistic mode (W.ultra, 1.03): nothing enlarged. A nucleus is 1.2·A^⅓ fm across in radius (1 fm =
   10⁻⁵ Å), and a pass meets it at its true distance: inside the two radii and the reach of the strong force (2 fm),
   and, for a neutron, its wavelength ƛ = ħ/p as well (4.55 fm/√(E/MeV): 0.29 Å for a thermal neutron, which is why
   slow neutrons are caught so much more readily than fast ones). Passes are mapped onto impact parameters one to one
   (nuclearEncounter), not stretched over the enlarged reach. */
const FM = 1e-5; // Å per fm
function trueRfm(p) { if (p.k !== NUC) return 0; const A = p.Z + p.N; return A <= 1 ? 0.88 : 1.2 * Math.cbrt(A); }
function relKE(a, b) { const ka = keOf(a), kb = keOf(b), ma = bMu(a), mb = bMu(b); return (ka * mb + kb * ma) / (ma + mb); } // eV, about: their relative motion's energy
function ultraReach(a, b) {
  let R = trueRfm(a) + trueRfm(b) + 2;
  if (a.Z === 0 || b.Z === 0) R += 4.55 / Math.sqrt(Math.max(1e-3, relKE(a, b)) * 1e-6);
  return R * FM;
}

/* ---- Realistic particles 5: resonance widths and heavy flavour (1.27, Experimental: Settings → Experimental → Realistic
   particles → Resonance widths and heavy flavour; approved by the owner, 2026-11-05). Off (RP.res false), nothing here
   runs and every setup is as before, bit for bit. On:
   - Widths. Every resonance made (ρ, ω, φ, K*, Δ, J/ψ, Υ: in collisions by resonate, placed, fired, pasted, or among a
     decay's products) has its mass drawn from the relativistic Breit–Wigner of its measured width, dN/ds ∝
     1/((s − M²)² + M²Γ²) with s = m², cut below at its lowest decay threshold and above at M + 5Γ (or what the event
     leaves for it): ρ⁰ 775.26 MeV, Γ 149.1 MeV, so ρ⁰ masses spread from 280 MeV (two pions) up, about 150 MeV at half
     height. Before (and still with the switch off) collisions drew a Cauchy in m cut at ±3Γ, and placing gave the
     table's mass (the exotic sweep's "own mass" was only the collisions' draw kept through saves). It decays into the
     channels open at its own mass, its products' energies following from it, and the event that made it paid for that
     mass exactly (closeEvent). Its mean life stays ħ/Γ (Ultra-realistic: on the clock).
   - Heavy flavour. A hadron collision (nucleon–nucleon, a pion or antinucleon on a nucleon, the collider's hadron beams)
     above the charm threshold makes a cc̄ pair with the measured share σ(cc̄)/σ_inel at its √s (HF_SIG, HF_INEL), a bb̄
     pair with σ(bb̄)/σ_inel; each quark becomes a hadron at the measured fragmentation fractions (HF_FRAG: D⁰, D⁺, D⁺s,
     Λc⁺; B⁺, B⁰, B⁰s, Λb⁰), and a small share of the pairs is a J/ψ or an Υ(1S) instead (HF_ONIA). They are made in
     the event as any hadron (the books exact), fly with their mean lives (D⁰ 0.41 ps, B 1.5 ps: 120–450 μm at rest, far
     out of a box of nanometres; most leave it before they decay unless decay is sped up) and the collider's list shows
     them. One pair at most an event (at LHC energies several cc̄ pairs are made in one collision now and then). */
Object.assign(RP, { res: false, nuc: false }); // (part 5 and part 6's switches, 1.27: ui.js applySettings)
function resThr(sp) { const d = XP[sp]; if (d._thr === undefined) d._thr = Math.min(...d.dec.map(([, ps]) => ps.reduce((t, x) => t + massOf(item(x)), 0))); return d._thr; }
function bwMassRel(sp, hi = Infinity) { // (MeV; null if nothing fits under hi)
  const d = XP[sp], M = d.m, G = d.w, lo = d.ew ? M - 10 * G : resThr(sp) + 0.01, top = Math.min(M + (d.ew ? 10 : 5) * G, hi); // (a W or Z: within M ± 10Γ, the window the measured cross sections count, 66–116 GeV for the Z, 1.27)
  if (!(G > 0) || !(top > lo)) return null;
  const MG = M * G, a0 = Math.atan((lo * lo - M * M) / MG), a1 = Math.atan((top * top - M * M) / MG);
  return clamp(Math.sqrt(M * M + MG * Math.tan(a0 + rnd() * (a1 - a0))), lo, top);
}
const resPlaceMass = (sp) => ((RP.res || (XP[sp] && XP[sp].ew)) && XP[sp] && XP[sp].res ? bwMassRel(sp) || undefined : undefined); // (placed, fired or pasted: its own mass; a W or Z always, switch or not: they only exist with their widths, 1.27)
function resOpen(o) { const d = XP[o.sp]; if (!d.res) return d.dec; const L = d.dec.filter(([, ps]) => ps.reduce((t, x) => t + massOf(item(x)), 0) < o.m - 0.01); return L.length ? L : d.dec; }
function resItems(items, M) {
  for (const it of items) {
    if (it.t !== 'x' || !XP[it.sp].res || it.m) continue;
    let rest = 0; for (const j of items) if (j !== it) rest += j.t === 'x' && XP[j.sp].res && !j.m ? resThr(j.sp) : massOf(j);
    const m = bwMassRel(it.sp, M - rest - 0.01); if (m) it.m = m;
  }
}
/* Heavy-quark pairs in hadron collisions. σ in µb against √s in GeV, measured (from memory of the compilations, no
   network here: worth a check): cc̄ — 17.3 GeV 3.6 (NA49/NA60 era fixed target), 27.4 GeV 15 (NA27), 41.6 GeV 49 (HERA-B),
   200 GeV 600 (STAR 797, PHENIX 567), 2.76 TeV 4,800 and 7 TeV 8,500 (ALICE); bb̄ — 38.8 GeV 0.0057 (E789), 41.6 GeV 0.012
   (HERA-B), 200 GeV 1.3 (STAR), 1.96 TeV 80 (CDF, extrapolated to all rapidities), 7 TeV 280 and 13 TeV 495 (LHCb). Below
   the lowest point the cross section is brought to zero at the threshold as (1 − √s_thr/√s)⁴ (no measurement there that
   I know of); above the highest, the last slope in log–log. σ_inel(pp) in mb: 30 at 5 GeV to 78.1 at 13 TeV (PDG,
   TOTEM). The share of the pairs that are a J/ψ (about 0.5%: σ(J/ψ) ≈ 3 µb at 200 GeV, about 45 µb at 7 TeV) or an Υ(1S)
   (about 0.2%) from the same experiments. Fragmentation fractions (e⁺e⁻ and ep, Lisovyi et al. 2016; PDG's LEP b
   fractions): c → D⁰ 0.609, D⁺ 0.240, D⁺s 0.080, Λc⁺ 0.062; b → B⁻ 0.407, B̄⁰ 0.407, B̄⁰s 0.101, Λb⁰ 0.085. */
const HF_SIG = { cc: [[17.3, 3.6], [27.4, 18], [41.6, 49], [200, 600], [2760, 4800], [7000, 8500]], bb: [[38.8, 0.0057], [41.6, 0.0158], [200, 3.75], [1960, 80], [7000, 280], [13000, 495]] }; // (1.27 bug 17: checked against d'Enterria et al.'s compilation, arXiv:2605.16019, Tables I–II: NA27 cc̄ 18 µb (it had 15), HERA-B bb̄ 15.8 nb (it had 12), PHENIX bb̄ 3.75 µb at 200 GeV, STAR 4.0 (it had 1.3); the others agree)
const HF_THR = { cc: 5.09, bb: 11.84 }; // (GeV: N + Λc + D̄, N + Λb + B, the lowest ways a nucleon pair can make the pair)
const HF_INEL = [[5, 30], [10, 31], [20, 32.5], [41.6, 34], [200, 42], [546, 48], [1800, 60], [7000, 73.1], [13000, 78.1]];
const HF_ONIA = { cc: 0.005, bb: 0.002 };
const HF_FRAG = { c: [[0.6086, 'Dc0'], [0.2404, 'Dc+'], [0.0802, 'Ds+'], [0.0623, 'Lc+']], b: [[0.408, 'B-'], [0.408, 'Bb0'], [0.100, 'Bsb0'], [0.084, 'Lb0']] }; // (1.27 bug 17: b fractions in Z decays, PDG 2020 (HFLAV): 40.8, 40.8, 10.0, 8.4%; it had 40.7, 40.7, 10.1, 8.5)
const HF_MIN = { cc: 2 * 1864.84, bb: 2 * 5279.3, jpsi: 3096.9, ups: 9460.4 };
function hfLog(tab, x) {
  let i = 1; while (i < tab.length - 1 && x > tab[i][0]) i++;
  const [x0, y0] = tab[i - 1], [x1, y1] = tab[i];
  return y0 * Math.pow(y1 / y0, Math.log(x / x0) / Math.log(x1 / x0));
}
function hfSigma(k, g) { // µb at √s = g GeV
  const T = HF_SIG[k], thr = HF_THR[k];
  if (!(g > thr)) return 0;
  return g < T[0][0] ? T[0][1] * Math.pow((1 - thr / g) / (1 - thr / T[0][0]), 4) : hfLog(T, g);
}
function hfShare(g) { const inel = (g < HF_INEL[0][0] ? HF_INEL[0][1] : hfLog(HF_INEL, g)) * 1000; return { cc: Math.min(0.5, hfSigma('cc', g) / inel), bb: Math.min(0.2, hfSigma('bb', g) / inel) }; }
function hfDraw(rs, avail, B) { // rs: the collision's √s (MeV); avail: the energy the hadrons are made from; B: the baryons among them
  const g = rs / 1000; if (!(g > HF_THR.cc)) return null;
  const f = hfShare(g), u = rnd();
  const k = u < f.bb ? (rnd() < HF_ONIA.bb ? 'ups' : 'bb') : u < f.bb + f.cc ? (rnd() < HF_ONIA.cc ? 'jpsi' : 'cc') : null;
  return k && avail > HF_MIN[k] + Math.max(0, B) * 938.9 + 300 ? k : null;
}
function hfToks(hq) { return hq === 'jpsi' ? ['Jpsi'] : hq === 'ups' ? ['Ups'] : hq === 'cs' ? [pickBr(HF_FRAG.c)] : [pickBr(HF_FRAG[hq[0]]), conjTok(pickBr(HF_FRAG[hq[0]]))]; } // (cs: a W⁺'s c s̄, a charmed hadron and a kaon, 1.27)
/* (1.27, item 28: Resonance widths and heavy flavour on) Charm and bottom from a nucleus–nucleus (or nucleon–nucleus)
   fireball: each of its ncoll binary nucleon collisions makes a pair at the share measured per collision at √s_NN
   (hfShare), so the pairs are Poisson with mean ncoll × share (central Pb + Pb at 2.76 TeV: ~1,700 collisions × 0.077,
   about 130 cc̄ pairs over all angles, as the measured σ_cc̄ × N_coll). Shadowing, energy loss in the plasma and
   recombination are left out (written down). The hadrons' tokens, matter's (the caller conjugates for antimatter). */
function hfNucl(sNN, ncoll) {
  const g = sNN / 1000; if (!(g > HF_THR.cc)) return [];
  const f = hfShare(g), ncc = poisson(ncoll * f.cc), nbb = poisson(ncoll * f.bb), out = [];
  for (let i = 0; i < ncc; i++) out.push(...hfToks(rnd() < HF_ONIA.cc ? 'jpsi' : 'cc'));
  for (let i = 0; i < nbb; i++) out.push(...hfToks(rnd() < HF_ONIA.bb ? 'ups' : 'bb'));
  return out;
}
function hfInto(hq, fx, fixed, mN) { // the heavy hadrons into hadronize's fixed list; a heavy baryon takes a nucleon's place (or brings an antinucleon)
  const hs = hfToks(hq);
  let m = 0;
  for (const t of hs) {
    const d = XP[t]; fixed.push(t); m += d.m;
    if (d.B > 0) { const k = fx.findIndex(f => f.k === 'N'); if (k >= 0) { fx.splice(k, 1); m -= mN; } else { fx.push({ k: 'Nb', q: 0 }); m += mN; } }
    else if (d.B < 0) { fx.push({ k: 'N', q: 0 }); m += mN; }
  }
  if (hq === 'cs') { fx.push({ k: 'Kp', q: rnd() < 0.5 ? 1 : 0 }); m += 495; } // (the s̄'s kaon, K⁺ or K⁰)
  return m;
}

/* ---- W and Z bosons: the electroweak force's carriers (1.27; the owner, 2026-11-06: "Just add it"). Always on, no
   switch: they can only be made above √s ≈ 80–90 GeV, and below that nothing here runs or draws a random number, so every
   setup that stays below is as before, bit for bit.
   - The particles (XP): W⁺ and W⁻ 80,369.2 MeV, Γ 2,085 MeV; Z⁰ 91,187.6 MeV, Γ 2,495.2 MeV; mean lives ħ/Γ, 3.2 and
     2.6×10⁻²⁵ s, so they decay where they are made (as the ρ, res). Electromagnetism and the weak force are one force
     above about 100 GeV; the W and Z are heavy (the photon massless) because of the Higgs field. A W or Z's own mass is
     drawn from the relativistic Breit–Wigner of part 5 (bwMassRel) whether that switch is on or not (they only exist with
     their widths), within M ± 10Γ (the window the measured cross sections count: 66–116 GeV for the Z); made at the Z
     peak in e⁺e⁻, a Z's mass is the collision's √s.
   - Decays (ewDecay, ewFinal): measured branching fractions (PDG 2024): W → eν 10.71%, μν 10.63%, τν 11.38%, hadrons
     67.41% (a ud̄ or cs̄ pair, about half each: EW_HAD); Z → e⁺e⁻ 3.363%, μ⁺μ⁻ 3.366%, τ⁺τ⁻ 3.370%, νν̄ 20.00% (three
     kinds, a third each: the invisible width, from which LEP counted three light neutrinos), hadrons 69.91% (bb̄ R_b =
     0.2163 of them, cc̄ R_c = 0.1721, the rest u, d, s). A quark pair becomes hadrons through the game's own string
     (hadronize, then jetMomenta along the pair's axis, two jets back to back, as e⁺e⁻ → hadrons), charm and bottom at
     their fragmentation fractions (hfInto); a W's cs̄ as a charmed hadron and a kaon. Angles: a W made in a hadron
     collision has its spin along the beam its antiquark came from (the antiproton's at the Tevatron, a meson's; in pp a
     beam at random, the sea's), and the weak force acts on left-handed particles only (V − A): its charged lepton comes
     out as (1 + cos θ)² to that spin for ℓ⁺, (1 − cos θ)² for ℓ⁻. A Z from e⁺e⁻ gives its fermion pair 1 + cos²θ +
     (8/3)·A_FB·cos θ to the electron's direction, A_FB from the γ–Z interference at its √s (ewAfb: −0.2 at 88 GeV, +0.016
     on the peak, +0.1 at 94 GeV for muons); from hadrons 1 + cos²θ to the beams; their jets 1 + cos²θ (from e⁺e⁻) or at
     random. A W pair's W decay at random (their spins not followed). In the flat game the angles are in the plane.
   - e⁺e⁻ (eeEvent, above √s = 10 GeV; below it the Z's share is under 10⁻³ and nothing is drawn): the Z as an s-channel
     resonance, σ(s) = σ⁰·sΓ²/((s − M²)² + s²Γ²/M²), σ⁰ = 12π·B(ee)/M² = 59.4 nb (hadrons 41.5 nb on the peak, μμ 2.00 nb;
     Born level: the beams' own radiation, which takes the measured peak down to 30 nb, is left out). The photon's
     channels stay as they were; the γ–Z interference is left out of the totals (under 0.3% of them from 88 to 94 GeV)
     but shapes the lepton pairs' A_FB. W⁺W⁻ above 2M_W = 160.7 GeV and ZZ above 2M_Z = 182.4 GeV (EW_WW, EW_ZZ: LEP2's
     measurements, 16–17 pb and about 1 pb at 189–207 GeV; above, the theory curves).
   - Hadron collisions (ewDraw: nucleon–nucleon, p̄p in flight, a meson or antinucleon on a nucleon, the collider's hadron
     beams, a nuclear fireball by its binary collisions): W and Z by quark–antiquark annihilation (Drell–Yan) at σ(√s)/σ_inel,
     σ·B measured (EW_PP): p̄p 0.63 TeV (UA2), 1.8 and 1.96 TeV (CDF, D0); pp 0.5 TeV (STAR, PHENIX), 7 and 13 TeV (ATLAS,
     CMS); below the first point brought to zero at the threshold as (1 − √s_thr/√s)ⁿ (a shape, not a measurement). At
     the Tevatron a W is made in one collision in 2.4 million, a Z in one in 8 million: at real rates never seen in a run.
     RP.ewX multiplies them, for the tests only.
   Not built: neutrinos meeting matter through W and Z exchange (10⁻³⁸ cm² at GeV: a neutrino crosses the Earth); the Higgs
   boson (125 GeV; at the LHC mostly by gluon fusion, about 50 pb at 13 TeV, one collision in 10⁹); e⁺e⁻ → Zγ (radiative
   return) and the beams' radiation. Values from memory (no network here): see PERF-NOTES. */
RP.ewX = 1;
const EW = { MZ: 91.1880, GZ: 2.4955, MW: 80.3692, SW2: 0.23153, BEE: 0.033632, BLNU: 0.1086, BLL: 0.033658, EEMIN: 10000, HMIN: 82300 }; // (1.27 bug 17: M_Z, Γ_Z from PDG 2024, it had 91.1876, 2.4952) (GeV; sin²θ_W effective; B(W → ℓν) and B(Z → ℓℓ) for one lepton kind; the gates in MeV)
const EW_HAD = { 'W+': [[0.3407, 'ud'], [0.3334, 'cs']], Z0: [[0.15121, 'bb'], [0.12032, 'cc'], [0.42758, 'uds']] };
EW_HAD.Zp = EW_HAD.Z0; // (a sequential Z′ decays as the Z, 1.39.1 item 108)
const EW_QQ = { ud: 'u d̄', cs: 'c s̄', bb: 'b b̄', cc: 'c c̄', uds: 'u ū, d d̄ or s s̄' }, EW_QQB = { ud: 'd ū', cs: 's c̄' };
const EW_WW = [[161.3, 3.7], [172.1, 12.0], [182.7, 15.9], [188.6, 16.3], [195.5, 16.9], [206.6, 17.1], [250, 15.4], [350, 11.3], [500, 7.6], [1000, 2.9]]; // pb against √s (GeV)
const EW_ZZ = [[182.7, 0.26], [188.6, 0.66], [195.5, 0.90], [206.6, 1.05], [250, 1.1], [500, 0.6], [1000, 0.25]];
const EW_PP = { // σ·B (nb) against √s (GeV): W → ℓν for one lepton kind (W⁺ and W⁻ together), Z → ℓℓ (66–116 GeV); n: the threshold shape's power
  pbar: { W: [[630, 0.68], [1800, 2.49], [1960, 2.75], [7000, 10.4], [13000, 20.6]], Z: [[630, 0.066], [1800, 0.231], [1960, 0.256], [7000, 0.97], [13000, 1.98]], n: 8 }, // (above the Tevatron as pp: the sea's antiquarks lead there)
  pp: { W: [[500, 0.150], [7000, 10.4], [13000, 20.6]], Z: [[500, 0.0080], [7000, 0.97], [13000, 1.98]], n: 16 },
};
const EW_PLUS = [[500, 0.78], [7000, 0.59], [13000, 0.574]]; // (pp: W⁺'s share of the W's, W⁺/W⁻ = 3.5, 1.45, 1.35)
function ewTab(tab, x, thr) { // a measured curve (log–log between points, the last slope above); from the threshold to the first point as the pair's velocity
  if (!(x > thr)) return 0;
  if (x < tab[0][0]) { const b = (v) => Math.sqrt(Math.max(0, 1 - thr * thr / (v * v))); return tab[0][1] * b(x) / b(tab[0][0]); }
  return hfLog(tab, x);
}
function ewSigPP(tab, g, thr, n) { return !(g > thr) ? 0 : g < tab[0][0] ? tab[0][1] * Math.pow((1 - thr / g) / (1 - thr / tab[0][0]), n) : hfLog(tab, g); }
/* e⁺e⁻ at s (GeV²): the Z's, W⁺W⁻'s and ZZ's cross sections (nb). */
function ewEE(s) {
  const M2 = EW.MZ * EW.MZ, G = EW.GZ, D = (s - M2) * (s - M2) + s * s * G * G / M2, rs = Math.sqrt(s);
  return { Z: 12 * Math.PI * EW.BEE / M2 * GEV2NB * s * G * G / D, WW: ewTab(EW_WW, rs, 2 * EW.MW) / 1000, ZZ: ewTab(EW_ZZ, rs, 2 * EW.MZ) / 1000, ZH: sigZH(s) }; // (ZH: the Higgs boson, 1.27 feature 25)
}
/* (1.27, item 29: Resonance widths and heavy flavour on) The beams' own radiation (initial-state radiation): before they
   annihilate, the electron or positron gives off photons along its path, so the collision happens at √s' = √s·√(1 − x),
   x the share radiated, drawn from the Kuraev–Fadin radiator with soft photons summed to all orders: G(x) = βx^(β−1)(1 +
   δ) − β(1 − x/2), β = (2α/π)(ln(s/mₑ²) − 1) (0.108 at the Z), δ = ¾β + (α/π)(π²/3 − ½) (Kuraev and Fadin 1985). The Z's
   cross section is the Born one smeared over it: σ(s) = ∫G(x)σ_Born(s(1 − x))dx, which takes the peak from 41.5 nb
   (hadrons) to about 30.5 (measured at LEP: 30.4–30.5 nb at 91.2 GeV, from memory), moves it about 0.1 GeV up and
   raises the high side, where collisions radiate back down onto the peak (radiative return). The photon channels (γγ,
   μμ and the rest through a photon, 2–3% of the collisions at the Z) keep their Born values; x < 1 MeV/(√s/2) is left
   unradiated (the shift is under 1 MeV). */
const ISR = { n: 600 };
function isrPar(s, m) { const b = 2 * ALPHA / Math.PI * (Math.log(s / (m * m)) - 1); return { b, d: 0.75 * b + ALPHA / Math.PI * (Math.PI * Math.PI / 3 - 0.5) }; }
function eeISR(s, m = PHYS.MEC2 / 1000) { // (m: the beams' lepton mass, GeV: a muon collider's beams radiate less, β 0.061 at the Z)
  if (ISR.s === s && ISR.m === m) return ISR.r;
  const { b, d } = isrPar(s, m), n = ISR.n, sZ = (q) => ewEE(q).Z;
  let A = 0, B = 0;
  for (let i = 0; i <= n; i++) { // Simpson: (1 + δ)∫σ(s(1 − t^(1/β)))dt (the singular part, x = t^(1/β)) − β∫(1 − x/2)σ(s(1 − x))dx
    const w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2, t = i / n, x = Math.pow(t, 1 / b);
    A += w * (x < 1 ? sZ(s * (1 - x)) : 0); B += w * (t < 1 ? (1 - t / 2) * sZ(s * (1 - t)) : 0);
  }
  const r = { Z: ((1 + d) * A - b * B) / (3 * n), b, d, pk: 1.001 * sZ(EW.MZ * EW.MZ) };
  ISR.s = s; ISR.m = m; ISR.r = r; return r;
}
/* x for one collision that made a Z: from G(x)σ_Born(s(1 − x)), by rejection; 0 below 1 MeV of photon energy. */
function isrDraw(s, r) {
  let x = 0;
  for (let k = 0; k < 5000; k++) {
    x = Math.pow(rnd(), 1 / r.b);
    if (rnd() * r.pk < (1 - Math.pow(x, 1 - r.b) * (1 - x / 2) / (1 + r.d)) * ewEE(s * (1 - x)).Z) break;
  }
  return x * Math.sqrt(s) / 2 < 0.001 ? 0 : x;
}
/* (1.27, item 29: Resonance widths on) e⁺e⁻ → W⁺W⁻: the W⁻ goes forward along the e⁻, as the t-channel neutrino exchange
   makes it, with the odds 1/(−t) = 1/(s/2·(1 − β cos θ) − (m₁² + m₂²)/2) (θ the W⁻'s angle to the e⁻, β its speed in the
   pair's frame: its leading term). At 200 GeV forward : backward ≈ 15 : 1 at the poles; LEP2 measured dσ/dcos θ rising
   steeply toward the e⁻'s direction (about 10–20 times at the ends; ALEPH, DELPHI, L3, OPAL 2004, from memory). */
function wwAng(s, m1, m2) {
  const S = s * 1e6, q = breakupQ(Math.sqrt(S), m1, m2), E2 = Math.sqrt(m2 * m2 + q * q), bt = q / E2, c0 = (m1 * m1 + m2 * m2) / 2, mt = (c) => S / 2 * (1 - bt * c) * (2 * E2 / Math.sqrt(S)) - c0;
  const lo = mt(1); return (c) => lo / mt(c);
}
/* The forward–backward asymmetry of e⁺e⁻ → f f̄ at s (GeV²), photon and Z (Born): f's charge q and weak isospin t3. */
function ewAfb(s, q, t3) {
  const sw = EW.SW2, k = 1 / (4 * sw * (1 - sw)), M2 = EW.MZ * EW.MZ, G = EW.GZ, D = (s - M2) * (s - M2) + s * s * G * G / M2;
  const re = k * s * (s - M2) / D, x2 = k * k * s * s / D, ve = -0.5 + 2 * sw, ae = -0.5, vf = t3 - 2 * q * sw, af = t3;
  const C1 = q * q - 2 * q * ve * vf * re + (ve * ve + ae * ae) * (vf * vf + af * af) * x2, C2 = -2 * q * ae * af * re + 4 * ve * ae * vf * af * x2; // (the electron's charge −1)
  return C1 > 0 ? 0.75 * C2 / C1 : 0;
}
const ewAxis = (P) => { const L = pmag(P) || 1; return P.length > 3 ? [P[1] / L, P[2] / L, P[3] / L] : [P[1] / L, P[2] / L]; };
const ewAng = (A) => (c) => (1 + c * c + 8 / 3 * A * c) / (2 + 8 / 3 * Math.abs(A)); // (1 + cos²θ + (8/3)A cos θ, at most 1)
/* A direction about the axis ax (2 or 3 numbers) with acc(cos θ) ≤ 1 its relative odds (flat: in the plane; 3-D: over the
   sphere); none: at random. */
function ewDir(ax, acc) {
  if (!ax || !acc) return rdir();
  for (let k = 0; k < 60; k++) {
    if (ax.length > 2) { const c = 2 * rnd() - 1; if (rnd() < acc(c)) return turnU(ax, Math.acos(c)); }
    else { const th = rnd() * 2 * Math.PI; if (rnd() < acc(Math.cos(th))) return turn2(ax[0], ax[1], th); }
  }
  return ax.slice();
}
/* What a W or Z of mass M (MeV) decays into, in its own frame: { items, vs, qq, jet } or null. ax: its spin's axis (a W
   from hadrons), or the beams' (a Z: from e⁺e⁻ along the electron, s its √s² in GeV² for A_FB). */
function ewFinal(sp, M, ax, s) {
  const d = XP[sp], base = sp === 'W-' ? 'W+' : sp, ch = pickBr(d.dec.concat(EW_HAD[base]));
  if (typeof ch !== 'string') { // a lepton pair (or neutrinos)
    const items = ch.map(item), m1 = massOf(items[0]), m2 = massOf(items[1]);
    if (!(m1 + m2 < M)) return null;
    let acc = null;
    if (ax && d.q) acc = d.q > 0 ? (c) => (1 + c) * (1 + c) / 4 : (c) => (1 - c) * (1 - c) / 4; // (V − A: ℓ⁺ along the W's spin, ℓ⁻ against it)
    else if (ax) { const f = items[0]; acc = ewAng(s > 0 ? (f.t === 'v' ? ewAfb(s, 0, 0.5) : ewAfb(s, -1, -0.5)) : 0); }
    const u = ewDir(ax, acc);
    return { items, vs: twoBody(M, m1, m2, ...u), qq: null, jet: null };
  }
  let its = hadronize(M, 0, d.q ? 1 : 0, { hq: ch === 'uds' || ch === 'ud' ? null : ch }); // (a W⁻: a W⁺'s, mirrored)
  if (!its) return null;
  if (d.q < 0) its = its.map(conjItem);
  const ja = ewDir(ax, ax && !d.q ? (c) => (1 + c * c) / 2 : null), a3 = ja.length > 2 ? ja : undefined;
  const ri = resonate(its, M), v2 = jetMomenta(ri, M, ja[0], ja[1], { ptScale: 0.7, ax3: a3 });
  let vs = v2;
  if (v2) its = ri; else vs = jetMomenta(its, M, ja[0], ja[1], { ax3: a3 });
  if (!vs) vs = phaseSpace(M, its.map(massOf));
  return vs ? { items: its, vs, qq: d.q < 0 ? EW_QQB[ch] : EW_QQ[ch], jet: ja } : null;
}
/* A W or Z decays (decayExo, decayExo3): in its own frame, then boosted to where it flies; the books as any decay. */
function ewDecay(o) {
  const d = XP[o.sp], f = o.sp === 'H0' ? hFinal(o.m) : ewFinal(o.sp, o.m, o.ewAx || null, o.ewS || 0); // (the Higgs boson's own, 1.27)
  if (!f) { exoLeaves(o); return; }
  if (o.zsc) o.zsc.had = !!f.qq; // (the energy scan: this Z went to hadrons, 1.27 item 31)
  const b = o.v / PHYS.C, bx = b * o.ux, by = b * o.uy, bz = W.d3 ? b * o.uz : 0, z = W.d3 ? o.z : 0;
  const S = nucBegin([]);
  o.dead = true;
  const keepTag = _evTag, keepRoot = _evRoot; _evTag = o.ev; _evRoot = o.root || o.ev;
  const made = spawnItems(f.items, f.vs.map(v => toLab(v, bx, by, bz, o.gam)), o.x, o.y, z);
  _evTag = keepTag; _evRoot = keepRoot;
  closeEvent(S, made, o.x, o.y, o.KE + o.m * MEV, o.m * MEV);
  W.count.decay++;
  if (f.jet) addString(o.x, o.y, f.jet[0], f.jet[1], f.items.length);
  const txt = f.qq ? `${o.lab} → ${f.qq}: two jets, ${f.items.length} hadrons` : `${o.lab} → ${summarize(f.items)}${f.note ? ` (${f.note})` : ''}`;
  o.fate = `decayed: ${txt}`;
  flash(o.x, o.y, d.col, 4.5, 0.5, z);
  tally(f.items, [], `Decay: ${txt}`);
  const inv = f.items.every(it => it.t === 'v');
  nucEvent('pdecay', o.x, o.y, `Decay: ${txt}`, [{ x: o.x, y: o.y, k: 'x', rd: 0.12, lbl: o.lab }], `${fmtNum(o.m / 1000, 4)} GeV, mean life ${fmtTime(d.tau)}: it decays where it is made${inv ? '; nothing seen (invisible: the 20% that counted three neutrino kinds)' : ''}`, undefined, z);
  log('nuc', `Decay: ${txt} (its mass ${fmtNum(o.m / 1000, 5)} GeV, mean life ${fmtTime(d.tau)})`);
}
/* A hadron collision at √s = rs (MeV) makes a W or Z (Drell–Yan) at the measured σ/σ_inel (EW_PP; kind 'pp' or 'pbar':
   a valence antiquark there, an antinucleon or a meson), n binary nucleon collisions in it (a nuclear fireball); avail:
   the energy the hadrons are made from, B the baryons among them. Pa (Pb): the four-momenta of the beam(s) an antiquark
   comes from. Returns the item ({ t: 'x', sp, m, ewAx }) or null; no draw below EW.HMIN. */
function ewDraw(rs, avail, B, kind, Pa, Pb, n = 1) {
  if (!(rs > EW.HMIN)) return null;
  const g = rs / 1000, T = EW_PP[kind], inel = hfLog(HF_INEL, g) * 1e6, f = n * RP.ewX / inel; // (σ_inel in nb)
  const pW = ewSigPP(T.W, g, 82.3, T.n) / EW.BLNU * f, pZ = ewSigPP(T.Z, g, 93.1, T.n) / EW.BLL * f, pH = ewSigPP(H_PP, g, HG.thr, 16) * f; // (pH: the Higgs boson, 1.27 feature 25)
  const u = rnd(); if (!(u < pW + pZ + pH)) return null;
  if (u >= pW + pZ) { const m = bwMassRel('H0'); return m && avail > m + Math.max(0, B) * 938.9 + 300 ? { t: 'x', sp: 'H0', m } : null; } // (spin 0: no axis)
  const sp = u < pW ? (rnd() < (kind === 'pp' ? hfLog(EW_PLUS, Math.max(500, g)) : 0.5) ? 'W+' : 'W-') : 'Z0';
  const m = bwMassRel(sp);
  if (!m || !(avail > m + Math.max(0, B) * 938.9 + 300)) return null;
  return { t: 'x', sp, m, ewAx: ewAxis(Pb && rnd() < 0.5 ? Pb : Pa) };
}
const ewQ = (ew) => (ew ? XP[ew.sp].q : 0), ewM = (ew) => (ew ? ew.m : 0);
/* (1.39.3 item 112) Hypothetical particles made in the colliders (Settings → Experimental → Realistic particles: "Hypothetical
   particles in colliders", off by default). Proton–proton: a Z′ (SSM, 6 TeV), a leptoquark pair or a single leptoquark
   (u g → LQ e⁺, coupling λ = 1 assumed), a microscopic black hole (12 TeV, M_D 9 TeV), each from its cross section at
   13 TeV scaled to √s by a parton-luminosity shape L(τ) = (1 − √τ)¹⁰/τ, τ = M²/s (about: the LHC's 13 → 14 TeV and FCC's
   100 TeV within a factor of two); the black hole's as its geometric πr² (15 pb) × (1 − √τ)¹⁰. Real rates (in the
   ultra-realistic mode) are about 10⁻¹⁵ of the collisions: none in a session; otherwise shown BSM.boost = 10¹² times more
   often, labelled so. Electron–positron: the Z′ as a resonance (12π B_ee/M² at its peak: 14 pb, so it wins there, at its
   real rate) and leptoquark pairs through the photon (σ_pt · 3 · Q² · β³/4), drawn among the other channels at their real
   cross sections: no boost. No number is drawn with the switch off, so nothing else changes. */
const BSM = { boost: 1e12, s13: { Zp: 0.15, LQ: 0.04, LQs: 0.6 }, bhGeo: 15000 }; // (fb at √s = 13 TeV; the black hole's πr² in fb)
function bsmLum(M, rs) { const t = (M / rs) ** 2; return t >= 1 ? 0 : (1 - Math.sqrt(t)) ** 10 / t; }
function bsmSig(sp, rs) { // (fb)
  if (sp === 'BH') { const t = (XP.BH.m / rs) ** 2; return t >= 1 ? 0 : BSM.bhGeo * (1 - Math.sqrt(t)) ** 10; }
  const M = sp === 'LQ' ? 2 * XP.LQ.m : sp === 'LQs' ? XP.LQ.m : XP.Zp.m;
  return BSM.s13[sp] * bsmLum(M, rs) / bsmLum(M, 1.3e7);
}
/* A proton–proton collision at √s = rs (MeV), avail to make things from: returns { items, m, q, B, sp } or null. */
function bsmDraw(rs, avail) {
  if (!RP.bsm || !(rs > 2.2e6)) return null;
  const inel = hfLog(HF_INEL, rs / 1000) * 1e12, f = (W.ultra ? 1 : BSM.boost) / inel; // (σ_inel in fb)
  const ch = [['Zp', bsmSig('Zp', rs) * f], ['LQ', bsmSig('LQ', rs) * f], ['LQs', bsmSig('LQs', rs) * f], ['BH', bsmSig('BH', rs) * f]];
  const tot = ch.reduce((t, c) => t + c[1], 0); if (!(tot > 0)) return null;
  let u = rnd() * Math.max(1, tot / 0.5); if (!(u < tot)) return null; // (at most half the collisions, where the boost would pass that)
  let sp = ch[0][0]; for (const [k, p] of ch) { if (u < p) { sp = k; break; } u -= p; }
  let out = null;
  if (sp === 'Zp') { const m = bwMassRel('Zp'); if (m) out = { items: [{ t: 'x', sp: 'Zp', m }], m, q: 0, B: 0 }; }
  else if (sp === 'LQ') { const m = XP.LQ.m; out = { items: [{ t: 'x', sp: 'LQ', m }, { t: 'x', sp: 'LQb', m }], m: 2 * m, q: 0, B: 0 }; }
  else if (sp === 'LQs') { const m = XP.LQ.m; out = { items: [{ t: 'x', sp: 'LQs', m }, item('e+'), { t: 'x', sp: 'qRem' }], m: m + XP.qRem.m + 0.511, q: 1, B: 1 }; }
  else out = { items: [{ t: 'x', sp: 'BH' }], m: XP.BH.m, q: 0, B: 0 };
  if (!out || !(avail > out.m + 2 * 938.9 + 300)) return null;
  out.sp = sp; W.count.bsm = (W.count.bsm || 0) + 1;
  return out;
}
function bsmNote(b) { return b ? `; a hypothetical ${b.sp === 'Zp' ? 'Z′' : b.sp === 'BH' ? 'black hole' : b.sp === 'LQs' ? 'single leptoquark' : 'leptoquark pair'}, made ${W.ultra ? 'at its real rate' : '10¹² times more often than its real rate (Settings)'}` : ''; }
/* Links what bsmDraw made once it is spawned: a leptoquark to its antiparticle, a single one to the proton's remnant. */
function bsmLink(xs) {
  const lq = xs.filter(o => !o.dead && (o.sp === 'LQ' || o.sp === 'LQb') && !o.pair);
  for (const o of lq) if (!o.pair) { const b = lq.find(q => q !== o && !q.pair && q.sp === XP[o.sp].cc); if (b) { o.pair = b; b.pair = o; } }
  const s = xs.find(o => !o.dead && o.sp === 'LQs' && !o.rem), r = xs.find(o => !o.dead && o.sp === 'qRem' && !o.lq);
  if (s && r) { s.rem = r; r.lq = s; }
}
/* (The palette, Inspect and the Data tab: a W or Z's decays, the hadrons as quark pairs.) */
function ewDecList(sp) { if (sp === 'H0') return hDecList(); const d = XP[sp], base = sp === 'W-' ? 'W+' : sp; return d.dec.map(([b, ps]) => [b, ps.map(t => labelOf(item(t))).join(' ')]).concat(EW_HAD[base].map(([b, k]) => [b, `${d.q < 0 ? EW_QQB[k] : EW_QQ[k]} (hadrons)`])); }

/* ---- The Higgs boson (1.27, feature 25; approved with the owner's list, 2026-11-06). The field's particle: a ripple in
   the Higgs field, whose value everywhere gives the W, Z, quarks and charged leptons their masses (the game takes those
   masses as measured numbers: the field itself is the same everywhere and nothing in a box would follow it). Always on,
   no switch: it is made only above √s ≈ 125 GeV (and in e⁺e⁻ above 216 GeV), so below that nothing here runs or draws a
   random number.
   - The particle (XP.H0): 125.2 GeV (ATLAS and CMS: 125.2 ± 0.1, from memory), Γ 4.07 MeV (the Standard Model's, from
     memory; measured 3.2 +2.4 −1.7 MeV from off-shell production), mean life ħ/Γ = 1.6×10⁻²² s: it decays where it is
     made. Spin 0: its decays go every way alike.
   - Decays (the LHC Higgs Cross Section Working Group's, for 125 GeV): b b̄ 58.2%, W W* 21.4%, two gluons 8.2%, τ τ 6.3%,
     c c̄ 2.9%, Z Z* 2.6%, γ γ 0.23%, Z γ 0.15%, μ μ 0.022%. A quark or gluon pair: two jets of hadrons by the game's own
     string (hadronize, as a Z's). W W* and Z Z*: 125 GeV is too little for two real W (161) or Z (182), so one is real
     (its mass from its width) and the other virtual, lighter, its mass m drawn from dΓ/dm² ∝ √λ(λ + 12x₁x₂)/((m² −
     M_V²)² + M_V²Γ_V²) (x = m²/M_H², λ the two-body function: the standard form for H → VV*); the two then decay as any W
     or Z of their mass (ewDecay): H → ZZ* → four leptons, one way it was found.
   - Made: in hadron collisions (ewDraw, beside the W and Z), mostly by two gluons fusing, at the measured total σ/σ_inel
     (H_PP: all modes together, gluon fusion about 88% of it at the LHC; the others, W/Z fusion and with a W, Z or tt̄, are
     not made as such); and in e⁺e⁻ above M_Z + M_H = 216.4 GeV as e⁺e⁻ → Z H (Higgs-strahlung, its Born cross section:
     sigZH). LEP reached 209 GeV, and could not make it. */
const HG = { thr: 125.2, GF: 1.1663788e-5 }; // (GeV; G_F, GeV⁻²)
const H_HAD = [[0.582, 'bb'], [0.029, 'cc'], [0.082, 'glu'], [0.214, 'WW'], [0.026, 'ZZ'], [0.0015, 'Zg']];
const H_LAB = { bb: 'b b̄', cc: 'c c̄', glu: 'two gluons', WW: 'W⁺ W⁻, one virtual', ZZ: 'Z⁰ Z⁰, one virtual', Zg: 'Z⁰ γ' };
/* σ(pp → H + anything) in nb against √s in GeV, all production modes (LHC Higgs Cross Section Working Group): 7 TeV 17.5 pb,
   8 TeV 22.3, 13 TeV 55.6 (gluon fusion 48.6), 14 TeV 61.6 (from memory); the Tevatron's p̄p at 1.96 TeV about 1.2 pb (gluon
   fusion leads there too, so pp and p̄p alike). Below 1.96 TeV brought to zero at 125.2 GeV as (1 − M_H/√s)¹⁶ (a shape, not
   a measurement). Real rate at 13 TeV: one collision in about 1.4 billion. */
const H_PP = [[1960, 0.0012], [7000, 0.0175], [8000, 0.0223], [13000, 0.0556], [14000, 0.0616]];
/* e⁺e⁻ → Z H at s (GeV²), nb (Born): G_F²M_Z⁴/(96πs)·(v_e² + a_e²)·√λ(λ + 12M_Z²/s)/(1 − M_Z²/s)², v_e = −1 + 4 sin²θ_W,
   a_e = −1: 0.238 pb at 250 GeV (about 0.20 measured at a Higgs factory with the beams' radiation), 0 below 216.4. */
function sigZH(s) {
  const MZ = EW.MZ, MH = XP.H0.m / 1000, a = (MH + MZ) * (MH + MZ) / s; if (!(a < 1)) return 0;
  const lam = (1 - a) * (1 - (MH - MZ) * (MH - MZ) / s), z = MZ * MZ / s, ve = -1 + 4 * EW.SW2;
  return HG.GF * HG.GF * MZ * MZ * MZ * MZ / (96 * Math.PI * s) * (ve * ve + 1) * Math.sqrt(lam) * (lam + 12 * z) / ((1 - z) * (1 - z)) * GEV2NB;
}
/* The Z's angle to the electron in e⁺e⁻ → ZH: λ sin²θ + 8M_Z²/s (relative odds, at most 1). */
function zhAng(s) {
  const MZ = EW.MZ, MH = XP.H0.m / 1000, lam = Math.max(0, (1 - (MH + MZ) * (MH + MZ) / s) * (1 - (MH - MZ) * (MH - MZ) / s)), k = 8 * MZ * MZ / s;
  return (c) => (lam * (1 - c * c) + k) / (lam + k);
}
/* A virtual W or Z's mass (MeV) beside a real one of mass m1, from a Higgs of mass M: dΓ/dm² as above, by rejection. */
function hVirt(M, m1, V) {
  const d = XP[V], MV = d.m, G = d.w, lo = 1000, hi = M - m1 - 1; if (!(hi > lo)) return null;
  const x1 = m1 * m1 / (M * M), f = (m) => { const x2 = m * m / (M * M), l = (1 - x1 - x2) * (1 - x1 - x2) - 4 * x1 * x2; return l > 0 ? Math.sqrt(l) * (l + 12 * x1 * x2) * 2 * m / ((m * m - MV * MV) ** 2 + MV * MV * G * G) : 0; };
  let top = 0; for (let k = 0; k <= 200; k++) top = Math.max(top, f(lo + (hi - lo) * k / 200));
  for (let k = 0; k < 4000; k++) { const m = lo + rnd() * (hi - lo); if (rnd() * 1.2 * top <= f(m)) return m; }
  return lo + 0.5 * (hi - lo);
}
/* What a Higgs boson of mass M (MeV) decays into, in its own frame: { items, vs, qq, jet, note } or null. */
function hFinal(M) {
  const ch = pickBr(XP.H0.dec.concat(H_HAD)), u = rdir();
  if (typeof ch !== 'string') { const items = ch.map(item), m1 = massOf(items[0]), m2 = massOf(items[1]); return m1 + m2 < M ? { items, vs: twoBody(M, m1, m2, ...u), qq: null, jet: null } : null; }
  if (ch === 'WW' || ch === 'ZZ' || ch === 'Zg') {
    const on = ch === 'WW' ? (rnd() < 0.5 ? 'W+' : 'W-') : 'Z0', off = ch === 'WW' ? (on === 'W+' ? 'W-' : 'W+') : 'Z0';
    const m1 = bwMassRel(on, M - (ch === 'Zg' ? 1 : 1001)); if (!m1) return null;
    if (ch === 'Zg') return { items: [{ t: 'x', sp: 'Z0', m: m1 }, item('g')], vs: twoBody(M, m1, 0, ...u), qq: null, jet: null };
    const m2 = hVirt(M, m1, on); if (!m2) return null;
    return { items: [{ t: 'x', sp: on, m: m1 }, { t: 'x', sp: off, m: m2 }], vs: twoBody(M, m1, m2, ...u), qq: null, jet: null, note: `one of them virtual, ${fmtNum(m2 / 1000, 3)} GeV` };
  }
  let its = hadronize(M, 0, 0, { hq: ch === 'glu' ? null : ch }); if (!its) return null;
  const a3 = u.length > 2 ? u : undefined, ri = resonate(its, M), v2 = jetMomenta(ri, M, u[0], u[1], { ptScale: 0.7, ax3: a3 });
  let vs = v2; if (v2) its = ri; else vs = jetMomenta(its, M, u[0], u[1], { ax3: a3 });
  if (!vs) vs = phaseSpace(M, its.map(massOf));
  return vs ? { items: its, vs, qq: H_LAB[ch], jet: u } : null;
}
/* (The palette, Inspect and the Data tab: the Higgs boson's decays.) */
function hDecList() { return XP.H0.dec.map(([b, ps]) => [b, ps.map(t => labelOf(item(t))).join(' ')]).concat(H_HAD.map(([b, k]) => [b, k === 'bb' || k === 'cc' || k === 'glu' ? `${H_LAB[k]} (hadrons)` : H_LAB[k]])); }

/* ---- Realistic particles 6: nuclear spin, γ lines and neutron cross sections (1.27, Experimental: Settings →
   Experimental → Realistic particles → Nuclear spin, γ lines and neutron cross sections; approved by the owner,
   2026-11-05). Off (RP.nuc false), nothing here runs and every setup is as before, bit for bit. Data are measured values
   as I know them (no network here: NNDC/ENSDF, Stone's table of nuclear moments 2005, Mughabghab's Atlas of neutron
   resonances; each worth a check, PERF-NOTES lists them). On:
   - Spin (NUC_SPIN). Each nucleus has its ground-state spin I and magnetic moment μ (in nuclear magnetons μN); nuclei
     with even Z and even N have none (I = 0, no exception); others not in the table say so. Its gyromagnetic ratio
     γ/2π = μ/(I·h)·μN = 7.6226 MHz/T × μ/I (¹H 42.577, ¹³C 10.708, the neutron −29.16). In a magnetic field B it
     precesses at the Larmor frequency f = |γ/2π|·B. NMR (nmrPulse, nmrTick): a 90° pulse tips the spins of every
     nucleus of one kind in the box into the plane; each then turns at the Larmor frequency of the field where it is
     (Bfield: the Lab's field and the magnets), step by step on the simulation's clock, and the free-induction signal is
     their sum; its frequency is read from the signal's phase over the time since the pulse (nmrRead). At 1 T one turn of
     a proton takes 23.5 ns, two million steps: the readout measures the phase it has turned so far. Not modelled: the
     Zeeman energy (μB, 9×10⁻⁸ eV for a proton at 1 T, the pulse's radio wave pays it; not in the books), chemical shifts
     and spin–spin couplings, relaxation (T₁, T₂).
   - γ lines (GL_FEED, GL_LEV, GL_CAP, GL_ISO). A decay that feeds an excited level of its daughter (β⁻, β⁺, EC, α) gives
     its particle the energy less the level's, and the level gives off its measured cascade of γ lines; a line converts
     (its energy to an atomic electron, less that shell's binding, then the shell's X-rays) with its measured
     coefficient α at α/(1 + α), only while the atom has electrons; an isomer keeps its energy (out of the books' nuclear
     ledger until it decays) and decays on the decay clock with its half-life. A neutron capture gives off the measured
     cascade of the compound nucleus: its low lines exactly, the primary γ what is left (the capture energy less the
     recoils). ¹⁰B(n,α)⁷Li leaves ⁷Li at 478 keV 94% of the time. Elsewhere (no data) as before: one γ for a capture,
     the decay's particles taking all. The γ rays carry their momentum (the nucleus recoils).
   - Neutron cross sections (NXS). A neutron meeting a nucleus: capture, fission, (n,p), (n,α), (n,t) and elastic
     scattering in the shares of their measured cross sections at its energy (thermal values, 1/v for the absorptions
     below the resonances, the big resonances as single-level Breit–Wigner shapes; scattering constant), joining the
     present table's fast shares from 1 keV to 100 keV. In the normal view nuclei are met as they are drawn, enlarged:
     a neutron meets each about as often, and the cross sections decide what the meeting does (their shares). With
     Ultra-realistic on (true sizes), a nucleus is met inside its measured cross section (in 3-D √(σ_tot/π) in radius; in the
     flat game a width σ_tot/1.2 Å, NXS_H), so the rates themselves are measured (¹⁰B absorbs thermal neutrons 11,600 times
     as readily as ¹H). */
const NUC_SPIN = { // 'Z_N': [2I, μ (μN)]
  '0_1': [1, -1.91304], '1_0': [1, 2.79285], '1_1': [2, 0.857438], '1_2': [1, 2.97896], '2_1': [1, -2.12762], '3_3': [2, 0.822047], '3_4': [3, 3.25644],
  '4_5': [3, -1.1778], '5_5': [6, 1.80064], '5_6': [3, 2.68865], '6_7': [1, 0.702412], '7_7': [2, 0.403761], '7_8': [1, -0.283189], '8_9': [5, -1.89379],
  '9_10': [1, 2.628868], '10_11': [3, -0.661797], '11_12': [3, 2.217522], '12_13': [5, -0.85545], '13_14': [5, 3.641507], '14_15': [1, -0.55529],
  '15_16': [1, 1.13160], '16_17': [3, 0.643821], '17_18': [3, 0.821874], '17_20': [3, 0.684124], '19_20': [3, 0.391466], '19_21': [8, -1.298100],
  '19_22': [3, 0.214870], '20_23': [7, -1.31727], '21_24': [7, 4.756487], '22_25': [5, -0.78848], '22_27': [7, -1.10417], '23_28': [7, 5.1487],
  '24_29': [3, -0.47454], '25_30': [5, 3.4532], '26_31': [1, 0.09062], '27_32': [7, 4.627], '27_33': [10, 3.799], '28_33': [3, -0.75002],
  '29_34': [3, 2.2273], '29_36': [3, 2.3817], '30_37': [5, 0.875479], '34_43': [1, 0.53506], '35_44': [3, 2.106400], '35_46': [3, 2.270562],
  '37_48': [5, 1.35302], '37_50': [3, 2.75131], '38_49': [9, -1.0936], '39_50': [1, -0.1374154], '42_53': [5, -0.9142], '43_56': [9, 5.6847],
  '45_58': [1, -0.08840], '47_60': [1, -0.11368], '47_62': [1, -0.130691], '48_63': [1, -0.594886], '48_65': [1, -0.622301], '50_69': [1, -1.04728],
  '53_74': [5, 2.813273], '54_75': [1, -0.7779763], '54_77': [3, 0.6918619], '55_78': [7, 2.582025], '55_82': [7, 2.8413], '64_91': [3, -0.2591],
  '64_93': [3, -0.3399], '78_117': [1, 0.60952], '79_118': [3, 0.145746], '80_119': [1, 0.5058855], '81_124': [1, 1.6382134], '82_125': [1, 0.592583],
  '83_126': [9, 4.1103], '92_143': [7, -0.38], '94_145': [1, 0.203],
};
const MUN_MHZ = 7.6225932; // μN/h, MHz per tesla
function nucSpin(Z, N) { // { I, mu, f: γ/2π (MHz/T) } or null (not in the table)
  const d = NUC_SPIN[Z + '_' + N];
  if (d) return { I: d[0] / 2, mu: d[1], f: MUN_MHZ * d[1] / (d[0] / 2) };
  return Z % 2 === 0 && N % 2 === 0 ? { I: 0, mu: 0, f: 0 } : null;
}
const spinTxt = (I) => (I % 1 ? `${Math.round(2 * I)}/2` : String(I)).replace(/^1\/2$/, '½');
function nmrPulse(Z, N) { // a 90° pulse on every nucleus of the kind (Z, N) in the box
  const s = nucSpin(Z, N); if (!s || !s.mu) return null;
  const ps = W.parts.filter(p => !p.dead && p.k === NUC && p.Z === Z && p.N === N && !p.anti && !p.mu);
  for (const p of ps) p.nph = 0;
  W.nmr = { Z, N, f: s.f, ps, t: 0, re: ps.length, im: 0, arg: 0, B: 0, n0: ps.length };
  return W.nmr;
}
function nmrTick(dt) { // the spins turn (each at the Larmor frequency of its own field) and the signal is their sum
  const G = W.nmr, h = dt * PHYS.TU_S, w = -2 * Math.PI * G.f * 1e6 * h; // (a positive moment turns clockwise about B)
  let re = 0, im = 0, B = 0, n = 0;
  for (const p of G.ps) { if (p.dead || p.Z !== G.Z || p.N !== G.N) continue; const b = Bfield(p.x, p.y, p); p.nph += w * b; re += Math.cos(p.nph); im += Math.sin(p.nph); B += b; n++; }
  let d = Math.atan2(im, re) - Math.atan2(G.im, G.re); if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
  G.arg += d; G.re = re; G.im = im; G.t += h; G.B = n ? B / n : 0; G.n = n;
}
function nmrRead() { const G = W.nmr; if (!G || !(G.t > 0)) return null; return { f: Math.abs(G.arg) / (2 * Math.PI * G.t), B: G.B, amp: G.n ? Math.hypot(G.re, G.im) / G.n : 0, n: G.n, t: G.t, Z: G.Z, N: G.N }; }

/* γ lines (keV), ENSDF as I know it. GL_FEED: a decaying parent 'Z_N' → [share, the daughter's level fed (keV), the
   daughter's mode it applies to] (the rest to the ground state); GL_LEV: a nucleus 'Z_N' → { level: [[share, [lines in
   order]], …] }; GL_ISO: an isomer 'Z_N' → [level (keV), half-life (s)]; GL_CONV: 'Z_N:line' → α (total conversion
   coefficient); GL_SHELL: Z → [K, L] binding (keV); GL_CAP: the nucleus a capture makes 'Z_N' → [[share, lines]], 'P'
   the primary γ (what is left), 'S' the same split in two. */
const GL_FEED = {
  '27_33': [[0.9988, 2505.692], [0.0012, 1332.508]], // ⁶⁰Co β⁻ → ⁶⁰Ni
  '55_82': [[0.9436, 661.659]], // ¹³⁷Cs β⁻ → ¹³⁷ᵐBa
  '11_11': [[0.9994, 1274.537]], // ²²Na β⁺/EC → ²²Ne
  '19_21': [[0.9953, 1460.851, 'ec']], // ⁴⁰K EC → ⁴⁰Ar (its β⁻ to the ground state)
  '53_78': [[0.896, 364.490], [0.072, 636.989], [0.021, 722.911]], // ¹³¹I β⁻ → ¹³¹Xe
  '42_57': [[0.876, 142.683]], // ⁹⁹Mo β⁻ → ⁹⁹ᵐTc
  '95_146': [[0.846, 59.541], [0.131, 102.959]], // ²⁴¹Am α → ²³⁷Np
  '88_138': [[0.0595, 186.211]], // ²²⁶Ra α → ²²²Rn
  '11_13': [[0.9994, 4122.889]], // ²⁴Na β⁻ → ²⁴Mg
  '13_15': [[1, 1778.969]], // ²⁸Al β⁻ → ²⁸Si
  '25_31': [[0.566, 846.770], [0.279, 2657.565], [0.146, 2959.92]], // ⁵⁶Mn β⁻ → ⁵⁶Fe
  '27_30': [[0.998, 136.474]], // ⁵⁷Co EC → ⁵⁷Fe
  '7_9': [[0.66, 6129.89], [0.048, 7116.85]], // ¹⁶N β⁻ → ¹⁶O
};
const GL_LEV = {
  '28_32': { 2505.692: [[1, [1173.228, 1332.492]]], 1332.508: [[1, [1332.492]]] },
  '56_81': { 661.659: [[1, [661.657]]] },
  '10_12': { 1274.537: [[1, [1274.537]]] },
  '18_22': { 1460.851: [[1, [1460.820]]] },
  '54_77': { 364.490: [[1, [364.490]]], 636.989: [[1, [636.989]]], 722.911: [[1, [722.911]]] },
  '43_56': { 142.683: [[1, [2.1726, 140.511]]] },
  '93_144': { 59.541: [[1, [59.541]]], 102.959: [[1, [43.420, 59.541]]] },
  '86_136': { 186.211: [[1, [186.211]]] },
  '12_12': { 4122.889: [[1, [2754.007, 1368.626]]] },
  '14_14': { 1778.969: [[1, [1778.969]]] },
  '26_30': { 846.770: [[1, [846.770]]], 2657.565: [[1, [1810.726, 846.770]]], 2959.92: [[1, [2113.092, 846.770]]] },
  '26_31': { 136.474: [[0.893, [122.061, 14.413]], [0.107, [136.474]]] },
  '8_8': { 6129.89: [[1, [6128.63]]], 7116.85: [[1, [7115.15]]] },
  '3_4': { 477.603: [[1, [477.603]]] },
};
const GL_ISO = { '56_81': [661.659, 153.12], '43_56': [142.683, 21624.1] }; // ¹³⁷ᵐBa 2.552 min, ⁹⁹ᵐTc 6.0067 h
const GL_CONV = { '56_81:661.657': 0.1124, '43_56:140.511': 0.1218, '43_56:2.1726': 1e9, '93_144:59.541': 1.15, '93_144:43.42': 25, '86_136:186.211': 0.69, '26_31:14.413': 8.2, '26_31:122.061': 0.024, '64_94:79.51': 5.9, '64_94:181.94': 0.32, '48_66:558.46': 0.0055 };
const GL_SHELL = { 26: [7.112, 0.845], 43: [21.044, 3.043], 48: [26.711, 4.018], 56: [37.441, 5.989], 64: [50.239, 8.376], 86: [98.404, 18.049], 93: [118.678, 21.757] };
const GL_CAP = {
  '1_1': [[1, ['P']]], // ¹H(n,γ): one 2,224.6 keV γ (less its recoil)
  '6_7': [[0.68, ['P']], [0.32, ['P', 1261.8]]], // ¹²C(n,γ)¹³C: 4,945 keV, or 3,684 + 1,262 (a third)
  '7_8': [[0.143, ['P']], [0.107, ['P', 5269.2]], [0.145, ['P', 3677.7, 5269.2]], [0.166, ['P', 6322.4]], [0.196, ['P', 5297.8]], [0.093, ['P', 7299.0]], [0.042, ['P', 8310.2]]], // ¹⁴N(n,γ)¹⁵N: 10.83 MeV straight to the ground state (14%), else through the levels at 5.27, 5.30, 6.32, 7.30, 8.31 MeV
  '48_66': [[0.52, ['S', 558.46]], [0.14, ['S', 651.26, 558.46]], [0.08, ['S', 805.9, 558.46]], [0.26, ['S']]], // ¹¹³Cd(n,γ)¹¹⁴Cd: 558 keV in about 3 of 4
  '64_94': [[0.6, ['S', 181.94, 79.51]], [0.3, ['S', 79.51]], [0.1, ['S']]], // ¹⁵⁷Gd(n,γ)¹⁵⁸Gd: 79.5 keV (mostly converted), 181.9 keV
};
function glCascade(Z, N, lev) { const L = GL_LEV[Z + '_' + N]; const c = L && L[lev]; return c ? pickBr(c) : null; }
function glFeed(Z, N, mode) { // the level of the daughter a decay feeds: { lev (keV), lines, iso } or null (the ground state, or no data)
  const F = GL_FEED[Z + '_' + N]; if (!F) return null;
  const dZ = { 'b-': 1, 'b+': -1, ec: -1, a: -2 }[mode], dN = { 'b-': -1, 'b+': 1, ec: 1, a: -2 }[mode];
  if (dZ === undefined) return null;
  let u = rnd();
  for (const [sh, lev, only] of F) {
    if (only && only !== mode) continue;
    u -= sh; if (u >= 0) continue;
    const Zd = Z + dZ, Nd = N + dN, iso = GL_ISO[Zd + '_' + Nd];
    if (iso && Math.abs(iso[0] - lev) < 1e-6) return { lev, iso: true, t12: iso[1], Z: Zd, N: Nd };
    const lines = glCascade(Zd, Nd, lev); return lines ? { lev, lines, Z: Zd, N: Nd } : null;
  }
  return null;
}
function glDir() { if (W.d3) { const u = rndDir(); return [u[0], u[1], u[2]]; } const t = rnd() * 2 * Math.PI; return [Math.cos(t), Math.sin(t), 0]; }
/* The lines of a cascade from nucleus p (now Z, N): each converts (its atom's electron, rnd against α) or is a γ ray
   whose momentum recoils the nucleus. The electrons are made at once; the rays are returned to be sent off after the
   books are read (what they meet is then outside the event, as every event's photons): [[E (eV), ux, uy, uz], …].
   'P' / 'S' (a capture's primary γ: eP keV its estimate, for the recoil) are filled by glFire with what the books
   leave; fill: the last line is left open too (an isomer's), as a ray ('P') or, converted, as its electron (rays.fillE). */
function glPrep(p, lines, eP = 0, fill = false) {
  const rays = [], k = PHYS.MEV_C_TO_SIM / 1e6, Z = p.Z, N = p.N;
  const kick = (E, d) => { p.vx -= E * k / p.m * d[0]; p.vy -= E * k / p.m * d[1]; if (W.d3) p.vz -= E * k / p.m * d[2]; updateFast(p); }; // (its momentum E/c: the nucleus recoils)
  let prev = null; // (the γ before, for a cascade's angular correlation: Photon polarization on, 1.27 item 27)
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i], last = fill && i === lines.length - 1, ac = RP.pol && prev ? GL_ACORR[Z + '_' + N + ':' + prev[0]] : null, prev0 = prev && prev[1]; prev = null;
    if (L === 'P' || L === 'S') { const d = glDir(); kick(eP * 1e3, d); rays.push([L, ...d]); continue; }
    const E = L * 1e3, a = GL_CONV[Z + '_' + N + ':' + L], sh = GL_SHELL[Z];
    if (a && sh && p.ne > 0 && rnd() < a / (1 + a)) { // converted: an electron of the K shell if the line can free one, else the L shell, else an outer one
      const B = (L > sh[0] ? sh[0] : L > sh[1] ? sh[1] : 0) * 1e3, d = glDir(); // (an outer shell's: its binding, a few eV, is in the atom's own books)
      p.ne--; refresh(p);
      if (W.parts.length < MAX_PARTS) { const e = addLepton(ELEC, p.x + d[0] * 0.2, p.y + d[1] * 0.2, 0, 0, (p.z || 0) + d[2] * 0.2); setMotion(e, Math.max(1, E - B), d[0], d[1], p.vx, p.vy, d[2], p.vz || 0); (rays.elecs || (rays.elecs = [])).push(e); if (last) rays.fillE = e; }
      if (B > sh[1] * 1e3 + 1) rays.push([(sh[0] - sh[1]) * 1e3, ...glDir()], [sh[1] * 1e3, ...glDir()]); // (the K hole refilled: a Kα, then the L shell's line)
      else if (B > 1e3) rays.push([B, ...glDir()]);
      continue;
    }
    const d = ac ? glCorrDir(prev0, ac) : glDir(); kick(E, d); rays.push([last ? 'P' : E, ...d]); prev = [L, d];
  }
  return rays;
}
/* (1.27, item 27: Photon polarization on) γ–γ angular correlations: after the line named, the next γ of the cascade
   leaves at θ to the first with the odds W(θ) = 1 + A₂P₂(cos θ) + A₄P₄(cos θ). ⁶⁰Ni's 1,173 → 1,332 keV (4⁺ → 2⁺ → 0⁺,
   both E2): A₂ = 0.1020, A₄ = 0.0091 (the theory's 0.1020 and 0.0091, measured alike since Brady and Deutsch 1950;
   from memory), the same as 1 + 0.125 cos²θ + 0.0417 cos⁴θ: 1.167 times as likely back to back (or along) as at 90°.
   In 3-D over the sphere; in the flat game in the plane, the angle a ring of detectors in the plane would see. */
const GL_ACORR = { '28_32:1173.228': [0.1020, 0.0091] };
function glCorrDir(d0, [A2, A4]) {
  const Wc = (c) => { const c2 = c * c; return 1 + A2 * (1.5 * c2 - 0.5) + A4 * (35 * c2 * c2 - 30 * c2 + 3) / 8; }, Wm = 1 + Math.abs(A2) + Math.abs(A4);
  for (let k = 0; k < 200; k++) {
    if (W.d3) { const c = 2 * rnd() - 1; if (rnd() * Wm < Wc(c)) { const t = turnU([d0[0], d0[1], d0[2]], Math.acos(c)); return [t[0], t[1], t[2]]; } }
    else { const th = 2 * Math.PI * rnd(); if (rnd() * Wm < Wc(Math.cos(th))) { const t = turn2(d0[0], d0[1], th); return [t[0], t[1], 0]; } }
  }
  return glDir();
}
const glSum = (rays) => rays.reduce((t, r) => t + (typeof r[0] === 'number' ? r[0] : 0), 0);
function glFire(rays, x, y, z, p, rest) { // rest: what the books leave for the open rays ('P', 'S') or the open electron (eV). Returns the γ energies sent
  const open = rays.filter(r => typeof r[0] !== 'number').length, out = [];
  if (!open && rays.fillE && !rays.fillE.dead) { const e = rays.fillE, v = Math.hypot(e.vx, e.vy, e.vz || 0) || 1; setMotion(e, Math.max(1, keOf(e) + rest), e.vx / v, e.vy / v, 0, 0, (e.vz || 0) / v, 0); }
  for (const r of rays) {
    let E = r[0];
    if (E === 'S') { const f = 0.3 + 0.4 * rnd(), d = glDir(); emitPhoton(x, y, rest / open * f, d[0], d[1], { src: p, z, uz: d[2] }); out.push(rest / open * f); E = rest / open * (1 - f); }
    else if (E === 'P') E = rest / open;
    emitPhoton(x, y, E, r[1], r[2], { src: p, z, uz: r[3] }); out.push(E);
  }
  return out;
}
function nxCapture(T, S, E0, x, y, z) { // a neutron captured (T now the compound nucleus, at the pair's velocity): its measured cascade (null: no data, as before)
  const cap = GL_CAP[T.Z + '_' + T.N]; if (!cap) return null;
  const lines = pickBr(cap), fixed = lines.reduce((t, l) => t + (typeof l === 'number' ? l : 0), 0), nOpen = lines.filter(l => typeof l !== 'number').length || 1, eP = (E0 / 1e3 - fixed) / nOpen;
  if (!(eP > 1)) return null;
  const rays = glPrep(T, lines, eP), k = PHYS.MEV_C_TO_SIM / 1e3;
  if (0.5 * T.m * (eP * k / T.m) ** 2 > 20) for (const bd of T.bonds.slice()) removeBond(bd); // (the primary's recoil breaks its bonds, as before)
  updateFast(T);
  const Qm = nucMassLoss(S), out = glFire(rays, x, y, z, T, nucLeft(S, Qm) - glSum(rays));
  W.ledger.nuc += Qm;
  return out.sort((u, v) => v - u);
}
/* An isomer (p.iso: { lev (keV), t12 (s), Z, N }) decays on the decay clock (decayStep) by its transition to the ground state. */
function isoStep(p, dtNuc) {
  if (!(dtNuc > 0)) return;
  const I = p.iso;
  if (p.Z !== I.Z || p.N !== I.N || p.anti) { delete p.iso; return; } // (changed by some other event: its energy went with that one)
  if (!(rnd() < 1 - Math.exp(-LN2 / I.t12 * dtNuc))) return;
  const lines = glCascade(p.Z, p.N, I.lev) || [I.lev], x = p.x, y = p.y, z = p.z || 0, lbl = nucSym(p.Z, p.N), ml = isoLabel(p), ne0 = p.ne;
  const S = nucBegin([p]); delete p.iso;
  W.ledger.nuc += I.lev * 1e3; W.count.decay++;
  const rays = glPrep(p, lines, 0, true);
  glFire(rays, x, y, z, p, nucLeft(S, I.lev * 1e3) - glSum(rays));
  const txt = `Isomeric transition: ${ml} → ${lbl} + ${p.ne < ne0 ? 'e⁻' : 'γ'}`;
  log('nuc', `${txt} (${fmtE(I.lev * 1e3)}, ${lines.map(l => fmtE(l * 1e3)).join(' + ')})`); nucEvent('decay', x, y, txt, [ghostOf(p)], `${fmtE(I.lev * 1e3)}, half-life ${fmtTime(I.t12)}${boostTag()}`, undefined, z);
}
const isoLabel = (p) => `${sup(p.Z + p.N)}ᵐ${ELEMENTS[p.Z].sym}`;
function glKeep(p, gl) { // a decay's fed level: its isomer keeps the energy, or its lines are made ready (the caller reads the books, then glFire)
  if (gl.iso) { p.iso = { lev: gl.lev, t12: gl.t12, Z: p.Z, N: p.N }; W.ledger.nuc -= gl.lev * 1e3; return { rays: [], sum: 0, iso: gl.lev * 1e3, txt: ` (to ${isoLabel(p)}, ${fmtE(gl.lev * 1e3)})` }; }
  const rays = glPrep(p, gl.lines);
  return { rays, sum: glSum(rays), iso: 0, txt: gl.lines.map(l => ` + γ ${fmtE(l * 1e3)}`).join('') };
}

/* Neutron cross sections (barns at 0.0253 eV, Mughabghab's Atlas / ENDF as I know them): s scattering (free atom; 1.27
   bug 17: checked against NIST's table (Sears, Neutron News 3, 29, 1992; ncnr.nist.gov/resources/n-lengths), the bound
   σ times (A/(A+1))²: 19 of them had the bound value or were off by more than 5%, now the free one; the absorption
   values agree), c (n,γ), f fission, p (n,p), a (n,α), t (n,t); r: a resonance [E₀ (eV), Γ (eV), share of the thermal capture it
   carries (1: all of it, the rest 1/v), its peak (n,γ) σ (b) when the thermal value is mostly 1/v]. */
const NXS = {
  '1_0': { s: 20.49, c: 0.3326 }, '1_1': { s: 3.39, c: 0.000519 }, '2_1': { s: 3.36, p: 5333 }, '3_3': { s: 0.71, t: 940, c: 0.039 }, '3_4': { s: 1.07, c: 0.0454 },
  '4_5': { s: 6.15, c: 0.0076 }, '5_5': { s: 2.56, a: 3837, c: 0.5 }, '5_6': { s: 5.0, c: 0.0055 }, '6_6': { s: 4.75, c: 0.00353 }, '6_7': { s: 4.17, c: 0.00137 },
  '7_7': { s: 10.05, c: 0.075, p: 1.83 }, '7_8': { s: 4.57, c: 0.000024 }, '8_8': { s: 3.75, c: 0.00019 }, '8_9': { s: 3.6, a: 0.257, c: 0.00054 },
  '9_10': { s: 3.62, c: 0.0096 }, '11_12': { s: 3.01, c: 0.53 }, '12_12': { s: 3.71, c: 0.053 }, '13_14': { s: 1.4, c: 0.231 }, '14_14': { s: 1.98, c: 0.177 },
  '15_16': { s: 3.11, c: 0.172 }, '16_16': { s: 0.93, c: 0.53 }, '17_18': { s: 20.6, c: 43.6, p: 0.44 }, '20_20': { s: 2.76, c: 0.41 }, '26_30': { s: 12.4, c: 2.59 },
  '27_32': { s: 5.6, c: 37.18 }, '28_30': { s: 26.1, c: 4.6 }, '29_34': { s: 5.2, c: 4.5 }, '48_65': { s: 12.4, c: 20600, r: [0.178, 0.113, 1] },
  '49_66': { s: 2.6, c: 202, r: [1.457, 0.075, 0, 28000] }, '54_81': { s: 4, c: 2.65e6, r: [0.084, 0.112, 1] }, '62_87': { s: 200, c: 40140, r: [0.0973, 0.0637, 1] },
  '64_91': { s: 65.1, c: 60900, r: [0.0268, 0.108, 1] }, '64_93': { s: 1044, c: 254000, r: [0.0314, 0.107, 1] }, '79_118': { s: 7.9, c: 98.65, r: [4.906, 0.1524, 0, 27200] },
  '82_126': { s: 11.5, c: 0.00049 }, '90_142': { s: 13.0, c: 7.35 }, '92_141': { s: 12.7, f: 531, c: 45.5 }, '92_143': { s: 13.9, f: 585.1, c: 98.7 },
  '92_146': { s: 8.8, c: 2.68, r: [6.674, 0.0245, 0, 22500] }, '94_145': { s: 7.9, f: 747.4, c: 270.7 }, '94_147': { s: 11, f: 1012, c: 361 },
};
const NXS_T = 0.0253, NXS_LO = 1e3, NXS_HI = 1e5; // (eV: thermal; the measured shares up to 1 keV, the fast table's from 100 keV)
function nxsBW(r, E) { return Math.sqrt(r[0] / E) * (r[1] * r[1] / 4) / ((E - r[0]) ** 2 + r[1] * r[1] / 4); } // (single-level shape, 1 at its peak)
function nxsAt(d, E) { // σ (b) by channel at E (eV)
  const v = Math.sqrt(NXS_T / Math.max(1e-6, E)), o = { s: d.s, c: 0, f: (d.f || 0) * v, p: (d.p || 0) * v, a: (d.a || 0) * v, t: (d.t || 0) * v };
  if (d.r) { const r = d.r, pk = r[2] ? d.c * r[2] / nxsBW(r, NXS_T) : r[3], res = pk * nxsBW(r, E), resT = pk * nxsBW(r, NXS_T); o.c = res + Math.max(0, d.c - resT) * v; }
  else o.c = d.c * v;
  return o;
}
function nxsShares(Z, N, E, X) { // the shares of a meeting (null: no data, the present table decides)
  const d = NXS[Z + '_' + N]; if (!d) return null;
  const sh = (o) => { const tot = o.s + o.c + o.f + o.p + o.a + o.t; return { pf: o.f / tot, pc: o.c / tot, pnp: o.p / tot, pna: o.a / tot, pnt: o.t / tot }; };
  const lo = sh(nxsAt(d, Math.min(E, NXS_LO)));
  if (E <= NXS_LO) return lo;
  const fast = X ? { pf: X.fis ? (X.fisThr && E < X.fisThr ? 0 : X.fis[1]) : 0, pc: X.cap ? X.cap[1] : 0, pnp: X.np ? X.np[1] : 0, pna: X.na ? X.na[1] : 0, pnt: X.nt ? X.nt[1] : 0 } : { pf: 0, pc: Math.min(lo.pc, 0.004), pnp: 0, pna: 0, pnt: 0 };
  const g = clamp(Math.log(E / NXS_LO) / Math.log(NXS_HI / NXS_LO), 0, 1), out = {};
  for (const k in lo) out[k] = lo[k] + (fast[k] - lo[k]) * g;
  return out;
}
function nxsSigma(Z, N, E) { const d = NXS[Z + '_' + N]; if (!d) return 0; const o = nxsAt(d, Math.min(E, NXS_LO)); return o.s + o.c + o.f + o.p + o.a + o.t; }
function nxsReach(n, T) { // true size (Ultra-realistic): met inside the measured cross section, √(σ/π) (1 b = 10⁻⁸ Å²); else the present reach
  const v = W.d3 ? [T.vx, T.vy, T.vz] : velOf(T), dx = n.vx - v[0], dy = n.vy - v[1], dz = W.d3 ? n.vz - v[2] : 0, E = 0.5 * PHYS.MN * (dx * dx + dy * dy + dz * dz), sg = E < NXS_HI ? nxsSigma(T.Z, T.N, E) : 0;
  return sg > 0 ? Math.min(0.9, W.d3 ? Math.sqrt(sg * 1e-8 / Math.PI) : sg * 1e-8 / (2 * NXS_H)) : nucReach(n, T);
}
const NXS_H = 1.2; // (Å: the flat game as a slab this thick, the strip light meets atoms in (rayInteract: 0.6 Å each side); a nucleus of cross section σ then blocks a width σ/NXS_H of it on average, so the flat game's rates go as σ, as in space, 1.27)
function capDone(T, lbl, gh, x, y, z, gs) { // (the capture's log and counts, its lines named)
  const txt = `Neutron capture: ${lbl} + n → ${nucSym(T.Z, T.N)} + ${gs.length > 1 ? gs.length + ' γ' : 'γ'}`;
  W.count.ncap++; flash(x, y, [200, 220, 255], 3, 0.4, z);
  log('nuc', `${txt} (${gs.map(e => fmtE(e)).join(' + ')})`);
  nucEvent('capture', x, y, txt, gh, `γ lines ${gs.map(e => fmtE(e)).join(', ')}`, undefined, z);
  chainEdge(T.Z, T.N - 1, T.Z, T.N, 'ncap', T.anti);
  noteMade([{ Z: T.Z, N: T.N, anti: !!T.anti }], [], txt);
  return true;
}

/* ---- Realistic particles 7: photon polarization and the Klein–Nishina Compton angles (1.27, Experimental: Settings →
   Experimental → Realistic particles → Photon polarization; approved by the owner, 2026-11-05). Off (RP.pol false),
   nothing here runs and every setup is as before, bit for bit. On:
   - A photon carries its linear polarization as a unit vector across its direction (opts.pol, kept on its ray or flight
     for Inspect): [px, py, pz]. In the flat game the photon's direction lies in the plane, so its polarization is an
     angle ψ between the plane's own direction across the ray (p̂ = k̂ × ẑ, "in the plane") and ẑ ("across the plane",
     out of the screen): pol = cos ψ·p̂ + sin ψ·ẑ. The game's plane is the plane of incidence of every mirror and prism
     face and the scattering plane of every Compton event, so p and s are exactly "in the plane" and "across" it. A
     photon from an unpolarized source (thermal and atomic light, γ lines, bremsstrahlung, everything not named below)
     carries no vector: unpolarized; a direction is drawn at random (ψ uniform, or uniform round its direction in 3-D)
     the moment something acts on its polarization, which is the same statistics as an unpolarized beam. Set: the Light
     tool and its lasers (linear, in the plane or across it, or unpolarized; 3-D: vertical or horizontal), Compton
     scattering, the polarizer, a mirror's or prism face's reflection, and the two γ of an e⁺e⁻ annihilation into two
     photons (free pairs, at walls and atoms, para-positronium and pick-off): each unpolarized alone, the pair's
     polarizations at right angles. That is the classical picture of the entangled pair (Wheeler 1946; Pryce and Ward
     1947): a definite perpendicular pair per event gives the right single-photon statistics but a weaker correlation
     between the two photons' Compton scatterings than the quantum state's (at 82°, 1.63 against 2.85 for the ratio of
     perpendicular to parallel coincidences; Bohm and Aharonov 1957; measured 2.0 by Wu and Shaknov 1950, with their
     wide detectors). Circular and elliptical polarization are not carried (a real vector holds linear only).
   - Compton scattering (rpCompton) follows Klein–Nishina with the polarization: dσ/dΩ = ½r₀²(E′/E)²[E′/E + E/E′ −
     2 sin²θ cos²φ] (summed over the outgoing polarizations; φ the angle between the scattering plane and the incoming
     polarization), E′ = E/(1 + (E/mₑc²)(1 − cos θ)) exactly (mₑc² = 510,998.95 eV); at low energy Thomson's 1 − sin²θ cos²φ
     (unpolarized: (1 + cos²θ)/2). The outgoing polarization: along the incoming one's part across the new direction
     (ε₁) or at right angles to it (ε₂), weighted as dσ/dΩ ∝ E′/E + E/E′ − 2 + 4(ε·ε′)² (Heitler; the choice Geant4's
     polarized Compton makes). Drawn by one proposal in proportion to E′/E (invertible: in cos θ in 3-D, in θ round the
     circle in the flat game) and one acceptance of (r² + 1 − 2r(ε·n̂)²)/2, r = E′/E, at least ½ on average at every
     energy. In the flat game the photon scatters within the plane: the angle θ round the circle has the Klein–Nishina
     law at the plane's φ (cos φ = the polarization's in-plane part): what a ring of detectors in the plane sees, as the
     μSR positrons (part 4); and since an in-plane polarized photon scatters into the plane less often than one
     polarized across it, the flat game's rate for a polarized photon is the game's times knPlaneW (2/3 to 4/3 at low
     energy; unpolarized ×1). The electron leaves along the momentum the photon gave it (E·k̂ − E′·k̂′), with the energy as
     before (what the photon lost less the binding). The rate is the game's (a γ ray of 100 keV or more meets an atom's
     electrons at 1.2% each): kept, though Klein–Nishina's total cross section falls with energy (to 0.74 of Thomson's
     at 100 keV, 0.43 at 511 keV, 0.12 at 5 MeV): written down for the owner.
   - Optics (flat game; props.js): a mirror and a beam splitter's reflection mirror the vector (an ideal metal: s and p
     both kept, linear stays linear), passing a splitter or a lens keeps it (the lens's in-plane part turns with the ray);
     a prism's faces reflect part of the light by Fresnel's equations for its polarization (r_s, r_p; n of F2 flint), so
     at Brewster's angle (tan θ_B = n: 58° for this glass at 589 nm) the reflected light is all s, across the plane, and
     light polarized in the plane passes without reflection; a total reflection inside keeps the vector (its phase
     shifts, which make it elliptical, are not carried). The polarizer (an object, with this switch on): a sheet with its
     axis at an angle α from the plane; a photon passes with probability (ε·â)², â the axis's part across the ray (Malus's
     law, cos²), and leaves polarized along â; else it is absorbed. */
RP.pol = false; // (Experimental → Realistic particles → Photon polarization; ui.js applySettings)
RP.ray = false;
RP.exm = false;
RP.pwave = false; // (Experimental → Realistic particles → Photons as waves, 1.27 feature 19: props.js waveSlit, pold.js waveBragg; the flat game) // (Experimental → Realistic particles → Unstable particles meet each other, 1.27 feature 24: exoMeet) // (Experimental → Realistic particles → Rayleigh scattering, 1.27: pold.js ryTry)
/* A random linear polarization across the direction (ux, uy, uz): flat, ψ uniform between p̂ = (uy, −ux, 0) and ẑ. */
function polRand(ux, uy, uz) {
  if (!W.d3) { const a = rnd() * Math.PI, c = Math.cos(a); return [uy * c, -ux * c, Math.sin(a)]; }
  const t = Math.abs(ux) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let ax = uy * t[2] - uz * t[1], ay = uz * t[0] - ux * t[2], az = ux * t[1] - uy * t[0]; const L = Math.hypot(ax, ay, az); ax /= L; ay /= L; az /= L;
  const bx = uy * az - uz * ay, by = uz * ax - ux * az, bz = ux * ay - uy * ax, a = rnd() * Math.PI, c = Math.cos(a), s = Math.sin(a);
  return [c * ax + s * bx, c * ay + s * by, c * az + s * bz];
}
/* The part of e across u, made a unit vector (null when e is along u). */
function polAcross(e, ux, uy, uz) {
  const d = e[0] * ux + e[1] * uy + e[2] * uz, x = e[0] - d * ux, y = e[1] - d * uy, z = e[2] - d * uz, L = Math.hypot(x, y, z);
  return L > 1e-9 ? [x / L, y / L, z / L] : null;
}
/* Mirrored across a surface of normal (nx, ny, 0): a reflection's polarization (an ideal mirror: ε − 2(ε·n)n). */
function polMirror(e, nx, ny) { const d = e[0] * nx + e[1] * ny; return [e[0] - 2 * d * nx, e[1] - 2 * d * ny, e[2]]; }
/* Flat game: the polarization's parts in the plane (along p̂ = k̂ × ẑ) and across it, and back. */
function polPS(e, ux, uy) { return [e[0] * uy - e[1] * ux, e[2]]; }
function polFromPS(c, s, ux, uy) { const L = Math.hypot(c, s) || 1; return [uy * c / L, -ux * c / L, s / L]; }
/* Klein–Nishina: a photon of energy E along u with polarization e scattered by a free electron at rest. Returns
   [r = E′/E, n̂ (3), ε′ (3)]. Proposal ∝ r (3-D: 1 + κ(1 − μ) = (1 + 2κ)^v, φ uniform; flat: θ = 2 atan(tan(πw − π/2)/√(1 + 2κ))),
   accepted with (r² + 1 − 2r(ε·n̂)²)/2. e null: unpolarized. In the flat game its ψ is then drawn afresh with each
   proposal, so (ψ, θ) come from the joint law and θ from the unpolarized one, (1 + cos²θ) at low energy: an in-plane
   polarized photon scatters into the plane half as often as one polarized across it, so the ψ of those that do is not
   uniform (drawing ψ first and θ after would give (1 + 2cos²θ)/2). In 3-D the total is the same for every ε. */
function knScatter(E, ux, uy, uz, e) {
  const k = E / ME_C2, d3 = W.d3, lg = Math.log1p(2 * k), sq = Math.sqrt(1 + 2 * k), un = !e;
  if (un) e = polRand(ux, uy, uz);
  const wx = uy * e[2] - uz * e[1], wy = uz * e[0] - ux * e[2], wz = ux * e[1] - uy * e[0]; // (u × ε: with ε, the frame across u)
  let r = 1, nx = ux, ny = uy, nz = uz, en = 0;
  for (let it = 0; it < 1000; it++) {
    let ct, st, cx, cy, cz; // (cx…: the unit vector across u the scattered photon leans toward)
    if (un && !d3 && it) e = polRand(ux, uy, uz);
    if (d3) { ct = 1 - Math.expm1(rnd() * lg) / k; st = Math.sqrt(Math.max(0, 1 - ct * ct)); const ph = 2 * Math.PI * rnd(), cf = Math.cos(ph), sf = Math.sin(ph); cx = cf * e[0] + sf * wx; cy = cf * e[1] + sf * wy; cz = cf * e[2] + sf * wz; }
    else { const th = 2 * Math.atan(Math.tan(Math.PI * (rnd() - 0.5)) / sq); ct = Math.cos(th); st = Math.sin(th); cx = -uy; cy = ux; cz = 0; }
    r = 1 / (1 + k * (1 - ct));
    nx = ct * ux + st * cx; ny = ct * uy + st * cy; nz = ct * uz + st * cz;
    en = e[0] * nx + e[1] * ny + e[2] * nz;
    if (rnd() * 2 < r * r + 1 - 2 * r * en * en) break;
  }
  const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L; if (!d3) nz = 0;
  let e1 = polAcross(e, nx, ny, nz) || polRand(nx, ny, nz); // (ε₁: the incoming polarization's part across the new direction)
  const w2 = r + 1 / r - 2, w1 = w2 + 4 * (1 - en * en);
  if (rnd() * (w1 + w2) >= w1) e1 = [ny * e1[2] - nz * e1[1], nz * e1[0] - nx * e1[2], nx * e1[1] - ny * e1[0]]; // (ε₂ = n̂ × ε₁)
  return [r, nx, ny, nz, e1];
}
/* Compton scattering with the switch on (compton, compton3: engine.js): the angles and the new polarization from
   Klein–Nishina; the energies and their books as before. */
function rpCompton(p, E, ux, uy, uz, pol) {
  if (p.dead || p.ne === 0) return;
  if (!W.d3) uz = 0;
  const [r, nx, ny, nz, e1] = knScatter(E, ux, uy, uz, pol ? polAcross(pol, ux, uy, uz) : null);
  const Ep = E * r, Te = E - Ep;
  let qx = E * ux - Ep * nx, qy = E * uy - Ep * ny, qz = E * uz - Ep * nz; const qL = Math.hypot(qx, qy, qz);
  if (qL > 0) { qx /= qL; qy /= qL; qz /= qL; } else { qx = ux; qy = uy; qz = uz; }
  const KEe = Te - ionizationCost(p);
  if (KEe > 0.05 && ejectElectron(p, KEe, qx, qy, undefined, undefined, W.d3 ? qz : 0)) W.count.ionize++; else dumpHeat(Te, p, p);
  emitPhoton(p.x, p.y, Ep, nx, ny, W.d3 ? { depth: 2, src: p, uz: nz, pol: e1 } : { depth: 2, src: p, pol: e1 });
}
/* The flat game's Compton rate for a polarized photon against an unpolarized one's (rayInteract): in the plane it
   scatters at ∫f(θ, ψ)dθ = A − 2cos²ψ·B, A = ∫(r³ + r)dθ, B = ∫r² sin²θ dθ round the circle, unpolarized A − B; so
   across the plane (ψ = 90°) ×4/3 and in it ×2/3 at low energy. Simpson's rule, 64 intervals. In 3-D it is 1. */
function knPlaneW(E, pol, ux, uy) {
  if (!pol) return 1;
  const k = E / ME_C2, c = polPS(pol, ux, uy)[0], n = 64; let A = 0, B = 0;
  for (let i = 0; i <= n; i++) { const th = Math.PI * i / n, r = 1 / (1 + k * (1 - Math.cos(th))), w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2, s = Math.sin(th); A += w * (r * r * r + r); B += w * r * r * s * s; }
  return (A - 2 * c * c * B) / (A - B);
}
/* The two γ of an e⁺e⁻ pair annihilating (twoGamma, para-positronium): each unpolarized, the two at right angles. */
function polPair(u1, u2) {
  const a = polRand(u1[0], u1[1], u1[2] || 0);
  const c = [u1[1] * a[2] - (u1[2] || 0) * a[1], (u1[2] || 0) * a[0] - u1[0] * a[2], u1[0] * a[1] - u1[1] * a[0]]; // (u₁ × ε₁: across both when they fly back to back)
  return [a, polAcross(c, u2[0], u2[1], u2[2] || 0) || polRand(u2[0], u2[1], u2[2] || 0)];
}
/* (1.27, item 27) A pseudoscalar meson's two photons (π⁰ → γγ, η → γγ): their polarizations at right angles, as an
   annihilation pair's (the amplitude goes as k·(ε₁ × ε₂): Yang 1950; for π⁰ shown by the planes of its double Dalitz
   pairs, Plano et al. 1959). Only with the switch on; nothing drawn otherwise. */
function polPS0(o, items, made) {
  if (!RP.pol || (o.sp !== 'pi0' && o.sp !== 'eta') || items.length !== 2 || made.rays.length !== 2 || made.rays[0][0].t !== 'g' || made.rays[1][0].t !== 'g') return;
  const P = polPair(made.rays[0].slice(2), made.rays[1].slice(2)); made.rays[0].pol = P[0]; made.rays[1].pol = P[1];
}
/* Inspect's line: the photon's polarization. */
function polText(o) {
  if (!o.pol) return 'unpolarized (each photon’s own direction is drawn at random when something acts on it)';
  const e = o.pol;
  if (!W.d3 || o.z0 === undefined) {
    const L = Math.hypot(o.x1 - o.x0, o.y1 - o.y0) || 1, [c, s] = polPS(e, (o.x1 - o.x0) / L, (o.y1 - o.y0) / L), a = Math.round(Math.atan2(Math.abs(s), Math.abs(c)) * 180 / Math.PI);
    return a <= 1 ? 'linear, in the plane (across its path)' : a >= 89 ? 'linear, across the plane (out of the screen)' : `linear, at ${a}° from the plane`;
  }
  const v = Math.round(Math.acos(Math.min(1, Math.abs(e[1]))) * 180 / Math.PI);
  return `linear, along (${e.map(q => q.toFixed(2)).join(', ')}), ${v}° from vertical`;
}
