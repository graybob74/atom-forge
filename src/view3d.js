'use strict';
/* ============================================================================
   Atom Forge — the 3-D view (stage 2): a perspective camera on a 3-D world (W.d3), and its drawing
   The camera (R.cam3) orbits a target point (the box's centre unless panned): yaw about the vertical, pitch above or
   below the horizon, a distance and a vertical field of view. yaw = pitch = 0 looks down −z with x to the right and y
   up, as the flat view does. Each frame cam3Update turns it into a basis (C3: eye, right, up, forward), a focal length
   in pixels and the depths the box spans (for the depth buffer's range and the fade with distance).
   render() hands a 3-D world to render3d: the background and the box's far edges (with a faint grid on its far faces)
   on the canvas under the WebGL layer, the atoms, bonds and glows on the layer (gl.js: depth-tested, the atoms and the
   bonds each one draw call a pass: cores, then antialiased edges; lit as spheres and cylinders by a light fixed in the
   world, LIGHT3), and the near edges, labels, badges and rings on the canvas above. Without WebGL 2 (or with it
   switched off) everything goes on the one canvas, the atoms sorted far to near and each drawn after its half of each
   bond, shaded alike (litSprite3, cylStops3). Picking (pick3) takes the atom whose drawn disc is under the pointer that is nearest the camera.
   Tools that take a point in the chamber (stage 3) get a point in depth: the atom under the pointer's, or failing one,
   where the pointer's line of sight meets the plane through the camera's target square to the view (ptr3, s2w3); a
   drag stays on the plane square to the view through where it began (s2wPlane). The Heat and Erase brushes act on what
   is seen under them, all the way through (the cone from the eye, toolCone3).
   ========================================================================== */
const CAM3 = { yaw: 0.6, pitch: 0.4, fov: 40 * Math.PI / 180 }; // the view a 3-D world starts with (and Fit goes back to)
R.cam3 = { yaw: CAM3.yaw, pitch: CAM3.pitch, dist: 80, fov: CAM3.fov, tx: 0, ty: 0, tz: 0 };
const C3 = { ex: 0, ey: 0, ez: 80, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: -1, F: 500, D: 80, hw: 0, hh: 0, near: 0.05, far: 200, fog0: 0, fog1: 1, fogK: 0.5, fogc: [6, 10, 16], lx: 0, ly: 0, lz: 1, L: [0, 0, 1] };
/* The key light's direction (toward the light, unit), fixed in the world: mostly from above, so the tops of the balls are
   lit from any side; from the starting view it comes from the upper left and in front, where the flat ball's highlight
   is (gl.js: LIT3, lit3). C3.lx … is it in view space (x right, y up, z toward the eye) for this frame. */
const LIGHT3 = (() => { const v = [-0.35, 0.85, 0.4], l = Math.hypot(v[0], v[1], v[2]); return v.map(c => c / l); })();
/* Settings → 3-D (display and camera only; set by applySettings in ui.js): the field of view (degrees), the projection
   (orthographic: the eye moved far back along the same line with a field of view of 1°, the distance scaled so that the
   target plane keeps its size: sizes then change less than 1% across a 30 Å box, and every path that projects, picks
   or draws in 3-D works unchanged), how strongly far things fade into the background, the box (edges and the far
   faces' grid, edges only, none), the axis marker, and labels on the front atoms only or on all. */
const V3 = { fov: 40, ortho: false, fog: 0.55, box: 'grid', axes: true, lbl: 'front' };
const ORTHO_FOV = Math.PI / 180;
const CAM3_PITCH = 1.55; // (just short of straight down or up: the basis needs a horizon)
/* The camera of this frame, from R.cam3 and the view's size. Also sets R.s to the pixels per Å at the target's depth,
   for the code that sizes things by the zoom (the scale bar, pick margins, the tools' brushes). */
function cam3Update() {
  const c = R.cam3;
  if (!(c.pitch >= -CAM3_PITCH)) c.pitch = -CAM3_PITCH; else if (c.pitch > CAM3_PITCH) c.pitch = CAM3_PITCH;
  if (!(c.dist > 0)) c.dist = 80;
  c.fov = V3.fov * Math.PI / 180;
  const fe = V3.ortho ? ORTHO_FOV : c.fov, D = V3.ortho ? c.dist * Math.tan(c.fov / 2) / Math.tan(fe / 2) : c.dist; // (orthographic: the eye far back, D)
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
  C3.ex = c.tx + D * cp * sy; C3.ey = c.ty + D * sp; C3.ez = c.tz + D * cp * cy; C3.D = D;
  C3.fx = -cp * sy; C3.fy = -sp; C3.fz = -cp * cy;
  C3.rx = cy; C3.ry = 0; C3.rz = -sy;
  C3.ux = -sy * sp; C3.uy = cp; C3.uz = -cy * sp;
  C3.F = (R.h / 2) / Math.tan(fe / 2); C3.hw = R.w / 2; C3.hh = R.h / 2;
  R.s = C3.F / D;
  const hx = W.box.w / 2, hy = W.box.h / 2, hz = (W.box.d || W.box.h) / 2;
  let z0 = Infinity, z1 = -Infinity;
  for (let k = 0; k < 8; k++) {
    const z = ((k & 1 ? hx : -hx) - C3.ex) * C3.fx + ((k & 2 ? hy : -hy) - C3.ey) * C3.fy + ((k & 4 ? hz : -hz) - C3.ez) * C3.fz;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  C3.near = Math.max(W.ultra ? 1e-8 : 0.05, 0.005 * D); // (ultra-realistic: the camera comes in to nuclear sizes)
  C3.far = Math.max(z1, D) * 2 + 20; // (beyond it, depth is held at the far end: nothing is cut off)
  C3.fog0 = Math.max(C3.near, z0); C3.fog1 = Math.max(C3.fog0 + 1, z1); C3.fogK = V3.fog;
  C3.fogc = hexc(CHAMBER.bg0);
  const [Lx, Ly, Lz] = LIGHT3;
  C3.lx = Lx * C3.rx + Ly * C3.ry + Lz * C3.rz; C3.ly = Lx * C3.ux + Ly * C3.uy + Lz * C3.uz; C3.lz = -(Lx * C3.fx + Ly * C3.fy + Lz * C3.fz);
  C3.L[0] = C3.lx; C3.L[1] = C3.ly; C3.L[2] = C3.lz;
}
/* A world point on the screen: o = [x, y (CSS px), view depth (Å)]; false when it is behind the camera. */
function proj3(x, y, z, o) {
  const dx = x - C3.ex, dy = y - C3.ey, dz = z - C3.ez, zc = dx * C3.fx + dy * C3.fy + dz * C3.fz;
  o[2] = zc;
  if (!(zc > C3.near)) return false;
  o[0] = C3.hw + C3.F * (dx * C3.rx + dy * C3.ry + dz * C3.rz) / zc; o[1] = C3.hh - C3.F * (dx * C3.ux + dy * C3.uy + dz * C3.uz) / zc;
  return true;
}
/* The placing plane (1.24, asked for by the owner: "a better system for more accurate placing and firing in 3d"): the
   plane square to the view that tools put things on, P3.off Å beyond the camera's target along the view (0: through
   the target, as in 1.23). Shift + wheel or the Place tool's Depth slider move it; it is drawn while placing (a faint
   grid where it cuts the box, a ghost of the item and a line down to the floor, drawPlace3). P3.shown: until when the
   grid stays up after the plane is moved with another tool. */
const P3 = { off: 0, shown: 0 };
function plane3Pt() { const c = R.cam3; cam3Update(); const o = P3.off; return [c.tx + o * C3.fx, c.ty + o * C3.fy, c.tz + o * C3.fz]; }
function plane3Lim() { return 0.5 * Math.hypot(W.box.w, W.box.h, W.box.d || W.box.h) + 2; } // (the plane can be put anywhere across the box)
function plane3Set(off) { cam3Update(); const L = plane3Lim(); P3.off = clamp(off, Math.max(-L, -(C3.D - 2 * C3.near - 0.5)), L); P3.shown = (W.rt || 0) + 1.5; return P3.off; }
function plane3Text() { const o = P3.off; return Math.abs(o) < 0.05 ? 'at the centre' : `${fmtNum(Math.abs(o), 2)} Å ${o > 0 ? 'farther' : 'nearer'}`; }
/* The world point under a screen point on the placing plane. Always finite. */
function s2w3(px, py) { return s2wPlane(px, py, plane3Pt()); }
/* Where the Place tool puts an item (1.24): against the surface of the atom under the pointer, on the side the pointer
   meets (the near side: where its line of sight enters the atom's ball, out along the surface there by the two sizes),
   or failing an atom, on the placing plane. Returns [x, y, z, atom or null]. */
function place3At(px, py, spec) {
  const p = pick3(px, py, 0);
  if (!p || p.k !== NUC || p.Z === 0) { const w = s2w3(px, py); return [w[0], w[1], w[2], null]; }
  const r = ray3(px, py, [0, 0, 0]), L = Math.hypot(r[0], r[1], r[2]), ux = r[0] / L, uy = r[1] / L, uz = r[2] / L;
  const cx = p.x - C3.ex, cy = p.y - C3.ey, cz = p.z - C3.ez, tc = cx * ux + cy * uy + cz * uz; // (along the line, the nearest approach to the centre)
  const a = Math.max(0.3, rd3(p)), dx = ux * tc - cx, dy = uy * tc - cy, dz = uz * tc - cz, d2 = dx * dx + dy * dy + dz * dz, back = Math.sqrt(Math.max(0, a * a - d2));
  let nx = dx - back * ux, ny = dy - back * uy, nz = dz - back * uz; const nl = Math.hypot(nx, ny, nz); // (the surface's normal where the line enters; at the very centre, toward the eye)
  if (nl < 1e-6) { nx = -ux; ny = -uy; nz = -uz; } else { nx /= nl; ny /= nl; nz /= nl; }
  const sep = (p.ne > 0 ? Math.max(0.8, 0.5 * (p.el && p.el.uffR || 3)) : 0.6) + (spec ? specSize(spec) : 1); // (contact: the two items' sizes, as placements are spaced)
  return [p.x + nx * sep, p.y + ny * sep, p.z + nz * sep, p];
}
/* Fire from the camera (1.24, the owner's choice): from the eye toward the pointer, first-person style, or straight at
   the atom under it. A projectile starts at the eye when the eye is inside the box, else where the line of sight enters
   the box (1 Å in). Returns { o: start, u: unit direction, at: the atom aimed at or null }, or null when the line of
   sight misses the box. */
function fire3From(px, py) {
  const r = ray3(px, py, [0, 0, 0]), L = Math.hypot(r[0], r[1], r[2]); let u = [r[0] / L, r[1] / L, r[2] / L];
  const E = [C3.ex, C3.ey, C3.ez], H = [W.box.w / 2 - 1, W.box.h / 2 - 1, (W.box.d || W.box.h) / 2 - 1];
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) { // (the slabs: where the line is inside the box)
    if (Math.abs(u[k]) < 1e-12) { if (Math.abs(E[k]) > H[k]) return null; continue; }
    let a = (-H[k] - E[k]) / u[k], b = (H[k] - E[k]) / u[k]; if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (!(t0 <= t1)) return null;
  const o = [E[0] + u[0] * t0, E[1] + u[1] * t0, E[2] + u[2] * t0];
  const p = pick3(px, py, 0), at = p && !p.dead && p.k === NUC && p.Z > 0 ? p : null;
  if (at) { const dx = at.x - o[0], dy = at.y - o[1], dz = at.z - o[2], d = Math.hypot(dx, dy, dz); if (d > 1e-6) u = [dx / d, dy / d, dz / d]; } // (straight at it)
  return { o, u, at };
}
/* The pointer's line of sight (not normalised: its part along the view direction is 1). */
function ray3(px, py, o) {
  cam3Update(); // (the camera as it is now: it may have turned since the last frame)
  const a = (px - C3.hw) / C3.F, b = (py - C3.hh) / C3.F;
  o[0] = C3.fx + a * C3.rx - b * C3.ux; o[1] = C3.fy + a * C3.ry - b * C3.uy; o[2] = C3.fz + a * C3.rz - b * C3.uz;
  return o;
}
/* Where the pointer's line of sight meets the plane square to the view through the point P. */
function s2wPlane(px, py, P) {
  const r = ray3(px, py, [0, 0, 0]), d = Math.max(C3.near, (P[0] - C3.ex) * C3.fx + (P[1] - C3.ey) * C3.fy + (P[2] - C3.ez) * C3.fz);
  return [C3.ex + d * r[0], C3.ey + d * r[1], C3.ez + d * r[2]];
}
/* The point a tool acts at: the centre of the atom under the pointer (nearest the camera), or the target plane's. */
function ptr3(px, py) {
  const p = pick3(px, py, 0);
  return p ? [p.x, p.y, p.z || 0] : s2w3(px, py);
}
/* The Heat and Erase tools' reach: the cone from the eye through the pointer whose cross-section at the target plane is
   the brush, radius R (inTool3 in the engine takes it). */
function toolCone3(px, py, rad) {
  const r = ray3(px, py, [0, 0, 0]), L = Math.sqrt(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]);
  return [C3.ex, C3.ey, C3.ez, r[0] / L, r[1] / L, r[2] / L, rad / (C3.D * L)]; // (the target plane is D along the view, D·L along this line)
}
/* The camera back to its starting angles, centred on the box and far enough off to see all of it. */
function cam3Fit() {
  const c = R.cam3;
  c.yaw = CAM3.yaw; c.pitch = CAM3.pitch; c.fov = V3.fov * Math.PI / 180; c.tx = 0; c.ty = 0; c.tz = 0;
  if (W.collider) { c.yaw = 0.35; c.pitch = 1.05; } // (a collider's machine lies in the middle plane, which the usual view faces nearly square on, so it looked flat: from above at a slant it lies like a ring on a table, 1.36)
  const rb = 0.5 * Math.hypot(W.box.w, W.box.h, W.box.d || W.box.h), aspect = R.w > 0 && R.h > 0 ? R.w / R.h : 1.5;
  const half = Math.min(c.fov / 2, Math.atan(Math.tan(c.fov / 2) * aspect));
  c.dist = rb / Math.sin(half) * 0.9;
  // (the page's bars over the chamber: the camera pulled back so the box fits between them, its target kept at the
  // middle; it went under the particle bar and the tool bar, bug B15, 1.30)
  const m = viewInsets(0);
  if (R.h > 0 && R.w > 0) { const k = Math.min((R.h - 2 * Math.max(m.t, m.b)) / R.h, (R.w - 2 * Math.max(m.l, m.r)) / R.w); if (k > 0.3 && k < 1) c.dist /= k; }
  if (W.collider) c.dist *= 0.8; // (the machine, flat in its plane, seen at a slant: closer, so it fills the view)
  cam3Update();
}
/* How big a particle is drawn in 3-D (Å, before the atom-size setting). A lone ion is drawn on the atoms' own scale
   (0.3 + 0.28·r) from 0.7 of its ionic radius (1.23.2, the owner: "just draw ions smaller"; display only): Cl⁻ 0.65 Å,
   a little larger than a Cl atom (0.58), not 1.09; Na⁺ 0.50, a little smaller than a Na atom (0.76), not 0.61; anions
   (0.56–0.73) still bigger than cations (0.39–0.57, Cs⁺ 0.63). In a crowd of waters an anion's ball had been two to
   three times its neighbours' and covered them. Everything else as in the flat game (p.rd); the flat game unchanged. */
function rd3(p) { return p.ionic && p.ionR > 0 ? 0.3 + 0.2 * p.ionR : p.rd; }
function cam3Orbit(dpx, dpy) { const c = R.cam3; c.yaw -= dpx * 0.008; c.pitch = clamp(c.pitch + dpy * 0.008, -CAM3_PITCH, CAM3_PITCH); }
function cam3Pan(dpx, dpy) {
  const c = R.cam3, k = (C3.D || c.dist) / (C3.F || 500);
  c.tx += (-dpx * C3.rx + dpy * C3.ux) * k; c.ty += (-dpx * C3.ry + dpy * C3.uy) * k; c.tz += (-dpx * C3.rz + dpy * C3.uz) * k;
}
/* The camera's nearest approach to its target: half an ångström, or in the ultra-realistic mode 2·10⁻⁵ Å (2 fm), where a
   proton fills a third of the view, as the flat game's deepest zoom (1.26 sweep: it stopped at 0.5 Å in 3-D). */
function cam3Min() { return W.ultra ? 2e-5 : 0.5; }
function cam3Zoom(f) { const c = R.cam3; if (f > 0) c.dist = clamp(c.dist / f, cam3Min(), 1e6); cam3Update(); }
function cam3Follow(p) { const c = R.cam3; c.tx = p.x; c.ty = p.y; c.tz = p.z || 0; }

/* ---------- picking */
/* The particle whose drawn disc is under (px, py), the nearest the camera; failing that, the one whose disc's edge is
   nearest, within extra pixels. */
function pick3(px, py, extra = 6) {
  cam3Update();
  const o = [0, 0, 0];
  let hit = null, hz = Infinity, near = null, nd = Infinity;
  for (const p of W.parts) {
    if (p.dead || !proj3(p.x, p.y, p.z, o)) continue;
    const sc = C3.F / o[2], r = p.k === NUC ? (p.Z === 0 ? freeR(FREE_N_R, sc) : p.ne === 0 && p.Z + p.N === 1 ? freeR(p.rd * FREE_P_K, sc) : Math.max(2.4, Math.max(rd3(p), 0.2) * sc)) : lepR(1.25 * sc); // (free nucleons and leptons half their old size, 1.39.6)
    const d = Math.hypot(o[0] - px, o[1] - py);
    if (d <= r) { if (o[2] < hz) { hz = o[2]; hit = p; } }
    else if (d - r < extra && d - r < nd) { nd = d - r; near = p; }
  }
  return hit || near;
}

/* ---------- drawing */
let _pv = new Float32Array(0); // per slot this frame: screen x, y, view depth, radius in px (−1: not drawn)
const _p3a = [0, 0, 0], _p3b = [0, 0, 0];
/* A segment between two world points, cut where it passes behind the camera; false when none of it is in front. */
function seg3(ax, ay, az, bx, by, bz, A, B) {
  const za = (ax - C3.ex) * C3.fx + (ay - C3.ey) * C3.fy + (az - C3.ez) * C3.fz, zb = (bx - C3.ex) * C3.fx + (by - C3.ey) * C3.fy + (bz - C3.ez) * C3.fz, n = C3.near * 1.01;
  if (za < n && zb < n) return false;
  if (za < n) { const t = (n - za) / (zb - za); ax += (bx - ax) * t; ay += (by - ay) * t; az += (bz - az) * t; }
  else if (zb < n) { const t = (n - zb) / (za - zb); bx += (ax - bx) * t; by += (ay - by) * t; bz += (az - bz) * t; }
  return proj3(ax, ay, az, A) && proj3(bx, by, bz, B);
}
/* The box: an edge is near (drawn over the atoms) when either face it bounds faces the camera, else far (under them);
   the far faces carry a faint grid when the grid is on. */
function drawBox3(ctx, front) {
  const hx = W.box.w / 2, hy = W.box.h / 2, hz = W.box.d / 2, H = [hx, hy, hz], E = [C3.ex, C3.ey, C3.ez];
  const faces = (ax, s) => s * E[ax] > H[ax]; // (the face of axis ax on side s faces the camera)
  const A = _p3a, B = _p3b, P = [0, 0, 0], Q = [0, 0, 0];
  if (V3.box === 'off') return; // (Settings → 3-D: no box drawn)
  ctx.save();
  if (!front && R.view.grid && V3.box === 'grid') { // the grid on the far faces
    // (each face's spacing from how big an ångström looks at that face's distance, not from the flat zoom (R.s): close in,
    // in a 20 000 Å box, R.s asked for 0.5 Å lines on faces 10 000 Å away, thousands of them a pixel apart, a bright
    // haze; 1.33. And never more than 200 lines a face each way.)
    ctx.strokeStyle = 'rgba(130,170,210,0.07)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      if (faces(ax, s)) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      P[0] = P[1] = P[2] = 0; P[ax] = s * H[ax];
      const dep = Math.max(C3.near, (P[0] - C3.ex) * C3.fx + (P[1] - C3.ey) * C3.fy + (P[2] - C3.ez) * C3.fz), sp = C3.F / dep;
      let step = 10; while (step * sp < 36) step *= 2; while (step * sp > 160 && step > 0.5) step /= 2;
      while (2 * Math.max(H[u], H[v]) / step > 200) step *= 2;
      for (const [a, b] of [[u, v], [v, u]]) for (let t = Math.ceil(-H[a] / step) * step; t <= H[a] + 1e-9; t += step) {
        if (Math.abs(Math.abs(t) - H[a]) < 1e-6) continue; // (the edges themselves are drawn as edges)
        P[ax] = s * H[ax]; Q[ax] = s * H[ax]; P[a] = t; Q[a] = t; P[b] = -H[b]; Q[b] = H[b];
        if (seg3(P[0], P[1], P[2], Q[0], Q[1], Q[2], A, B)) { ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); }
      }
    }
    ctx.stroke();
  }
  ctx.strokeStyle = front ? CHAMBER.box : 'rgba(150,185,220,0.22)'; ctx.lineWidth = W.wall === 'reflect' ? 1.5 : 1;
  if (W.wall === 'wrap') ctx.setLineDash([6, 5]); else if (W.wall === 'open') ctx.setLineDash([2, 6]);
  const boxPer = W.wall === 'wrap' ? 11 : W.wall === 'open' ? 8 : 0;
  ctx.beginPath();
  for (let ax = 0; ax < 3; ax++) { // the four edges along each axis
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      if ((faces(u, su) || faces(v, sv)) !== front) continue;
      P[ax] = -H[ax]; Q[ax] = H[ax]; P[u] = Q[u] = su * H[u]; P[v] = Q[v] = sv * H[v];
      if (seg3(P[0], P[1], P[2], Q[0], Q[1], Q[2], A, B) && clipLine(A[0], A[1], B[0], B[1], boxPer)) { ctx.moveTo(_cl[0], _cl[1]); ctx.lineTo(_cl[2], _cl[3]); } // (cut to the view: a dashed edge seen from inside the box, 1.39.1)
    }
  }
  ctx.stroke();
  ctx.restore();
}
/* The placing plane's distance from the camera, bottom left over the axes (1.33.1, the owner: "a placing plane distance
   from camera in the bottom left"), while the Place tool is chosen: along the line of sight, the camera's distance to its
   target and the plane's offset from there. */
function drawPlaneDist3(ctx) {
  cam3Update(); const d = (C3.D || R.cam3.dist) + P3.off, y = R.h - 58 - chamberBottomInset() - (V3.axes ? 46 : 0);
  ctx.save(); ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const t = `Placing plane ${fmtNum(Math.max(0, d), d < 10 ? 2 : 3)} Å from the camera`, w = ctx.measureText(t).width;
  ctx.fillStyle = 'rgba(16,27,36,0.7)'; ctx.beginPath(); ctx.roundRect(10, y - 10, w + 12, 20, 5); ctx.fill();
  ctx.fillStyle = 'rgba(214,226,238,0.92)'; ctx.fillText(t, 16, y);
  ctx.restore();
}
/* The world's axes, small, in a corner (which way x, y and z point from here). */
function drawAxes3(ctx) {
  const x0 = 34, y0 = R.h - 58 - chamberBottomInset(), L = 20; // (above the tool's options bar, 1.23.2)
  ctx.save(); ctx.lineWidth = 1.5; ctx.font = '600 10px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const ax = [['x', 1, 0, 0, '#ff7a6b'], ['y', 0, 1, 0, '#7ee08a'], ['z', 0, 0, 1, '#6ba8ff']];
  ax.sort((a, b) => (a[1] * C3.fx + a[2] * C3.fy + a[3] * C3.fz) < (b[1] * C3.fx + b[2] * C3.fy + b[3] * C3.fz) ? 1 : -1); // (the one pointing away first)
  for (const [n, x, y, z, c] of ax) {
    const sx = x * C3.rx + y * C3.ry + z * C3.rz, sy = -(x * C3.ux + y * C3.uy + z * C3.uz);
    ctx.strokeStyle = c; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + sx * L, y0 + sy * L); ctx.stroke();
    ctx.fillText(n, x0 + sx * (L + 8), y0 + sy * (L + 8));
  }
  // the applied fields (1.24): B along its axis, E along its direction, each an arrow beside the axes with its letter
  const fld = [];
  if (W.Bz) { const u = AX3[W.Bax3] || AX3.z, s = W.Bz > 0 ? 1 : -1; fld.push(['B', u[0] * s, u[1] * s, u[2] * s, W.Bz > 0 ? '#ff7a6b' : '#6ba8ff']); }
  const E = Math.hypot(W.Ex || 0, W.Ey || 0, W.Ez || 0); if (E > 0) fld.push(['E', W.Ex / E, W.Ey / E, (W.Ez || 0) / E, '#ffd678']);
  fld.forEach(([n, x, y, z, c], k) => {
    const cx = x0 + 70 + 52 * k, sx = x * C3.rx + y * C3.ry + z * C3.rz, sy = -(x * C3.ux + y * C3.uy + z * C3.uz);
    ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - sx * L * 0.8, y0 - sy * L * 0.8); ctx.lineTo(cx + sx * L * 0.8, y0 + sy * L * 0.8); ctx.stroke();
    const l = Math.hypot(sx, sy);
    if (l > 0.15) { const ux = sx / l, uy = sy / l, ex = cx + sx * L * 0.8, ey = y0 + sy * L * 0.8; ctx.beginPath(); ctx.moveTo(ex + ux * 5, ey + uy * 5); ctx.lineTo(ex - uy * 4, ey + ux * 4); ctx.lineTo(ex + uy * 4, ey - ux * 4); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(cx, y0, 4, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillText(n, cx + 14, y0 - 16);
  });
  ctx.restore();
}
function fog3(z) { return clamp((z - C3.fog0) / Math.max(1e-3, C3.fog1 - C3.fog0), 0, 1) * C3.fogK; }
/* Canvas 2D's lit balls: one sprite a colour for the light as it falls this frame (the view-space light rounded to
   1/40, so a turning camera remakes them every few degrees), shaded pixel by pixel as gl.js's ball shader shades. */
const LIT_R = 32; // (the sprite's radius, CSS px; drawn scaled to each ball)
const _lit3 = { key: '', dpr: 0, by: new Map() };
function litSprite3(col) {
  const L = C3.L, q = [Math.round(L[0] * 40), Math.round(L[1] * 40), Math.round(L[2] * 40)], key = q.join(',');
  if (_lit3.key !== key || _lit3.dpr !== R.dpr) { _lit3.by.clear(); _lit3.key = key; _lit3.dpr = R.dpr; }
  let sp = _lit3.by.get(col); if (sp) return sp;
  const dpr = R.dpr, size = Math.ceil((2 * LIT_R + 4) * dpr), c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), im = g.createImageData(size, size), D = im.data, mid = size / 2, rp = LIT_R * dpr;
  const ql = Math.hypot(q[0], q[1], q[2]) || 1, Lq = [q[0] / ql, q[1] / ql, q[2] / ql], [cr, cg, cb] = hexc(col), o = [0, 0, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const qx = x + 0.5 - mid, qy = y + 0.5 - mid, d = Math.sqrt(qx * qx + qy * qy), a = clamp(rp + 0.5 - d, 0, 1);
    if (a <= 0) continue;
    const m = Math.max(d, rp), sx = qx / m, sy = qy / m;
    lit3(sx, -sy, Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy)), Lq, cr / 255, cg / 255, cb / 255, o);
    const k = 4 * (y * size + x); D[k] = Math.round(o[0] * 255); D[k + 1] = Math.round(o[1] * 255); D[k + 2] = Math.round(o[2] * 255); D[k + 3] = Math.round(a * 255);
  }
  g.putImageData(im, 0, 0);
  sp = { c, size: size / dpr };
  _lit3.by.set(col, sp);
  return sp;
}
/* Canvas 2D's bonds: a lane's colours across its width (CYL_S: −1 one edge, 1 the other), as gl.js's bond shader shades
   the cylinder: (dx, dy, dz) the bond in the world, (nx, ny) the screen's direction square to it, f the depth fade;
   mid: only the middle one (CYL_S[3]), for a lane too thin to show the shading across it. */
const CYL_S = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1];
const _cyl = [[0, 0, 0], CYL_S.map(() => '')];
function cylStops3(col, dx, dy, dz, nx, ny, f, mid) {
  let ax = dx * C3.rx + dy * C3.ry + dz * C3.rz, ay = dx * C3.ux + dy * C3.uy + dz * C3.uz, az = -(dx * C3.fx + dy * C3.fy + dz * C3.fz);
  const la = Math.hypot(ax, ay, az) || 1; ax /= la; ay /= la; az /= la;
  let vx = -az * ax, vy = -az * ay, vz = 1 - az * az; const lv = Math.hypot(vx, vy, vz);
  if (lv > 1e-4) { vx /= lv; vy /= lv; vz /= lv; } else { vx = 0; vy = 0; vz = 1; }
  const [cr, cg, cb] = hexc(col), fc = C3.fogc, o = _cyl[0], out = _cyl[1];
  for (let j = mid ? 3 : 0; j < (mid ? 4 : CYL_S.length); j++) {
    const s = CYL_S[j], h = Math.sqrt(Math.max(0, 1 - s * s));
    let px = s * nx + h * vx, py = -s * ny + h * vy, pz = h * vz; const l = Math.hypot(px, py, pz) || 1;
    lit3(px / l, py / l, pz / l, C3.L, cr / 255, cg / 255, cb / 255, o);
    out[j] = `rgb(${Math.round(o[0] * 255 * (1 - f) + fc[0] * f)},${Math.round(o[1] * 255 * (1 - f) + fc[1] * f)},${Math.round(o[2] * 255 * (1 - f) + fc[2] * f)})`;
  }
  return out;
}
const ELEM_SYM = (p) => (p.mu ? 'Mu' : p.anti ? barSym(p.el.sym) : elSym(p)); // (elSym: an exotic atom's own symbol, 1.27)
/* (1.26 sweep: the owner, "the particle view doesn't work in 3d", "ultra-realistic mode doesn't work in 3d") How atoms
   are drawn besides the lit balls: the particle view ('nuc': nucleons and electrons, V), shells ('on'), orbitals ('orb')
   and the ultra-realistic mode's true sizes ('ultra'); '' for the lit balls (Auto and Spheres). Each is the flat game's
   own picture, facing the camera at the particle's place and sized for its distance (R.s set to the scale there for the
   flat drawing code), on Canvas 2D, far to near. Before, the 3-D view drew lit balls whatever was chosen. */
function det3() { const v = R.view.bohr; return W.ultra ? 'ultra' : v === 'nuc' || v === 'orb' || v === 'on' ? v : ''; }
/* (1.31, item 70, the owner: "are 3d particle view atoms just flat items that face you?") Near the camera an atom in
   the particle, shell and orbital views is drawn in 3-D: its nucleons packed in a ball that turns with the camera, its
   electrons on tilted circular orbits (an ellipse from the side, the far half behind the nucleus), and its orbitals'
   cloud seen as it is, the density summed along each line of sight through the atom (a p orbital pointing at you a round
   blob, from the side its two lobes). Far away (nucleons under 2.5 px, shells under 12 px, clouds under 40 px) the flat pictures stay: the
   same at that size and far cheaper. Display only. */
const NUC3_MIN = 2.5; // (nucleon radius, px, from which a nucleus is drawn in 3-D: smaller, the flat sprite looks the same and costs less)
const _nuc3 = new Map();
function nucPos3(Z, N) { // nucleon places in a ball of unit-radius nucleons (packing 0.74), protons by the flat sprite's shuffle
  const A = Z + N, key = Z * 1000 + N; let P = _nuc3.get(key); if (P) return P;
  if (_nuc3.size > 400) _nuc3.clear();
  const Rb = A <= 1 ? 0 : Math.cbrt(A / 0.74) - 0.9, order = [];
  for (let k = 0; k < A; k++) { const h = Math.sin((k + 1) * 12.9898 + Z * 78.233 + N * 37.719) * 43758.5453; order.push([h - Math.floor(h), k]); }
  order.sort((u, v) => u[0] - v[0]); const prot = new Uint8Array(A); for (let j = 0; j < Math.min(Z, A); j++) prot[order[j][1]] = 1;
  P = [];
  for (let k = 0; k < A; k++) { // radius by the cube root of the count inside (even filling), direction on a Fibonacci sphere
    const rr = A === 1 ? 0 : Rb * Math.cbrt((k + 0.5) / A), cz = 1 - 2 * (k + 0.5) / A, sz = Math.sqrt(Math.max(0, 1 - cz * cz)), th = k * 2.39996;
    P.push([rr * sz * Math.cos(th), rr * sz * Math.sin(th), rr * cz, prot[k] === 1]);
  }
  P.rn = A <= 1 ? 1 : Rb + 1; _nuc3.set(key, P); return P;
}
const _q3 = [];
/* A nucleus of nucleon radius b px at (x, y), turned as the camera sees it, far nucleons first. Returns its radius. */
function nucleus3(ctx, x, y, Z, N, b, anti) {
  const P = nucPos3(Z, N), n = P.length, pc = anti ? PBAR_COL : P_COL, nc = anti ? NBAR_COL : N_COL;
  _q3.length = 0;
  for (let k = 0; k < n; k++) { const q = P[k]; _q3.push([b * (q[0] * C3.rx + q[1] * C3.ry + q[2] * C3.rz), -b * (q[0] * C3.ux + q[1] * C3.uy + q[2] * C3.uz), q[0] * C3.fx + q[1] * C3.fy + q[2] * C3.fz, q[3]]); }
  _q3.sort((u, v) => v[2] - u[2]); // (far first: depth along the camera's forward)
  const sp = ballSprite(pc, b * 1.12), sn = ballSprite(nc, b * 1.12);
  for (const q of _q3) drawSprite(q[3] ? sp : sn, x + q[0], y + q[1]);
  return b * P.rn;
}
/* The unit circle of shell i of atom id in space (a fixed tilt for each, so the shells cross at angles). */
function shellBasis3(i, id) {
  const a = 0.5 + 0.95 * i + (id % 7) * 0.31, b = 1.3 * i + (id % 11) * 0.57; // (the normal's polar and azimuthal angles)
  const nx = Math.sin(a) * Math.cos(b), ny = Math.sin(a) * Math.sin(b), nz = Math.cos(a);
  let ex = -ny, ey = nx, ez = 0; const l = Math.hypot(ex, ey) || 1; ex /= l; ey /= l; if (l < 1e-6) { ex = 1; ey = 0; }
  return [ex, ey, ez, ny * ez - nz * ey, nz * ex - nx * ez, nx * ey - ny * ex]; // e1, and e2 = n × e1
}
/* A point of that circle at angle th and radius R0 px: screen offset and depth (positive: beyond the nucleus). */
function ring3(B, th, R0, o) {
  const c = Math.cos(th), s = Math.sin(th), vx = c * B[0] + s * B[3], vy = c * B[1] + s * B[4], vz = c * B[2] + s * B[5];
  o[0] = R0 * (vx * C3.rx + vy * C3.ry + vz * C3.rz); o[1] = -R0 * (vx * C3.ux + vy * C3.uy + vz * C3.uz); o[2] = vx * C3.fx + vy * C3.fy + vz * C3.fz; return o;
}
const _r3 = [0, 0, 0];
/* Shells' electrons (and, for the shells view, the rings) on tilted orbits: the far side (side < 0) or the near (> 0). */
function shells3(ctx, p, x, y, radii, counts, er, side, rings, rate) {
  const sp = ballSprite(p.anti ? POS_COL : E_COL, er);
  for (let i = 0; i < radii.length; i++) {
    const R0 = radii[i], ne = counts[i], B = shellBasis3(i, p.id || 0);
    if (rings) { // the ring's half on this side, as short strokes
      ctx.strokeStyle = 'rgba(160,200,240,0.28)'; ctx.lineWidth = 1; ctx.beginPath(); let pen = false;
      for (let j = 0; j <= 32; j++) { ring3(B, j * Math.PI / 16, R0, _r3); const on = side < 0 ? _r3[2] >= 0 : _r3[2] < 0; if (on) { if (pen) ctx.lineTo(x + _r3[0], y + _r3[1]); else ctx.moveTo(x + _r3[0], y + _r3[1]); pen = true; } else pen = false; }
      ctx.stroke();
    }
    if (!ne) continue;
    const w = rate(i);
    for (let k = 0; k < ne; k++) { ring3(B, W.at * w + k * 2 * Math.PI / ne + i * 0.7 + (p.id || 0), R0, _r3); if ((_r3[2] >= 0) === (side < 0)) drawSprite(sp, x + _r3[0], y + _r3[1]); }
  }
}
/* The particle view's atom in 3-D (as drawNucView): nucleus and its own electrons. (1.34.3, the owner: "electron shells in
   particle view just follow the camera", "in 3d particle view its only 3d if you're up close": far from the camera, with
   its nucleons under 2.5 px, an atom was the flat picture, its electrons circling in the screen's plane whichever way
   the camera looked. Now the electrons keep their tilted orbits fixed in space at every distance; only the nucleus, once
   its nucleons are that small, is the flat sprite (flatNuc), which looks the same there.) */
function nucView3(ctx, p, x, y, r, flatNuc) {
  const b = nucleonR(), own = Math.max(0, p.ne - p.used), nsp = flatNuc ? nucleusSprite(p.Z, p.N, b, p.anti) : null, rn = flatNuc ? nsp.rn : b * nucPos3(p.Z, p.N).rn;
  let radii = [], counts = [], er = electronR();
  if (own > 0) {
    const sh = shellCounts(p.Z, own), nF = Math.max(sh.length, shellCounts(p.Z, Math.max(p.Z, p.ne)).length);
    const rIn = rn + 1.5 * er + 1, rOut = Math.max(r * 1.05, rIn + (nF - 1) * 2.2 * er);
    for (let i = 0; i < sh.length; i++) { radii.push(nF === 1 ? rOut : rIn + (rOut - rIn) * i / (nF - 1)); counts.push(sh[i]); }
  }
  const rate = (i) => (1.1 / (i + 1)) * (p.id % 2 ? 1 : -1);
  shells3(ctx, p, x, y, radii, counts, er, -1, false, rate);
  if (flatNuc) drawSprite(nsp, x, y); else nucleus3(ctx, x, y, p.Z, p.N, b, p.anti);
  shells3(ctx, p, x, y, radii, counts, er, 1, false, rate);
}
/* The shells view's atom in 3-D (as drawBohr): its glow, tilted rings with their electrons, a small nucleus. */
function bohr3(ctx, p, x, y, r, col) {
  const sh = shellCounts(p.Z, p.ne), nS = sh.length, [cr, cg, cb] = hexc(col);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.25); g.addColorStop(0, `rgba(${cr},${cg},${cb},0.30)`); g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, Math.PI * 2); ctx.fill();
  const rn = clamp(r * 0.2, 3, 22), radii = [], counts = [];
  for (let i = 0; i < nS; i++) { radii.push(rn + 4 + (r * 1.12 - rn - 4) * (i + 1) / nS); counts.push(sh[i]); }
  const er = clamp(r * 0.045, 1.6, 4), rate = (i) => (0.8 / (i + 1)) * (p.id % 2 ? 1 : -1);
  shells3(ctx, p, x, y, radii, counts, er, -1, true, rate);
  const A = p.Z + p.N; if (A > 0) nucleus3(ctx, x, y, p.Z, p.N, rn / nucPos3(p.Z, p.N).rn, p.anti);
  shells3(ctx, p, x, y, radii, counts, er, 1, true, rate);
  if (p.muB) muOrbit(ctx, p, x, y, rn); // (its muon, as in the flat shells view, 1.39.6)
  if (R.view.labels) { ctx.font = '600 12px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = CHAMBER.text; ctx.textAlign = 'center'; ctx.fillText(nucSymA(p.Z, p.N, p.anti) + (p.q ? sup((Math.abs(p.q) > 1 ? Math.abs(p.q) : '') + (p.q > 0 ? '+' : '-')) : ''), x, y + r * 1.25 + 12); }
}
/* The orbitals' angular forms in space (real spherical harmonics squared, of a unit vector): at z = 0 the flat game's
   ORB_ANG (orbitals.js), in the same order of m. */
const ORB_ANG3 = [
  [() => 1 / PI4],
  [(x) => 3 / PI4 * x * x, (x, y, z) => 3 / PI4 * z * z, (x, y) => 3 / PI4 * y * y],
  [(x, y) => 15 / PI4 * x * x * y * y, (x, y, z) => 15 / PI4 * x * x * z * z, (x, y, z) => 15 / PI4 * y * y * z * z, (x, y, z) => 5 / (4 * PI4) * (3 * z * z - 1) ** 2, (x, y) => 15 / (4 * PI4) * (x * x - y * y) ** 2],
  [(x, y) => 35 / (8 * PI4) * x * x * (x * x - 3 * y * y) ** 2, (x, y, z) => 7 / (4 * PI4) * z * z * (5 * z * z - 3) ** 2, (x, y, z) => 105 / (4 * PI4) * z * z * (x * x - y * y) ** 2, (x, y, z) => 105 / PI4 * x * x * y * y * z * z,
    (x, y, z) => 21 / (8 * PI4) * x * x * (5 * z * z - 1) ** 2, (x, y, z) => 21 / (8 * PI4) * y * y * (5 * z * z - 1) ** 2, (x, y) => 35 / (8 * PI4) * y * y * (3 * x * x - y * y) ** 2],
];
const _orb3 = new Map(); let _orb3Px = 0;
/* An atom's cloud as seen from the camera's direction (yaw and pitch to 10°): N × N pixels over ±O.rmax, each the
   density summed through the atom along the line of sight, coloured by subshell as in the flat picture. */
function orbSprite3(O, Z, ne, N, force) {
  const c = R.cam3, qy = Math.round(c.yaw / 0.1745), qp = Math.round(c.pitch / 0.1745), key = `${Z}|${ne}|${N}|${qy}|${qp}`;
  let sp = _orb3.get(key); if (sp) return sp;
  if (!force && !(R.orbBudget > 0)) return null;
  R.orbBudget -= N * N * 20; // (one a frame at most: 96 px about 10 ms)
  const yaw = qy * 0.1745, pit = qp * 0.1745, cp = Math.cos(pit), spp = Math.sin(pit), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const f = [-cp * sy, -spp, -cp * cy], rr = [cy, 0, -sy], uu = [-sy * spp, cp, -cy * spp];
  const half = O.rmax, h = 2 * half / N, T = 16, dt = 2 * half / T, subs = O.subs, ns = subs.length;
  const img = new Float32Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = (i + 0.5 - N / 2) * h, bb = (N / 2 - j - 0.5) * h; if (a * a + bb * bb > half * half) continue;
    let tot = 0, cr = 0, cg = 0, cb = 0;
    for (let t = 0; t < T; t++) {
      const w = (t + 0.5) * dt - half, X = a * rr[0] + bb * uu[0] + w * f[0], Y = a * rr[1] + bb * uu[1] + w * f[1], Zc = a * rr[2] + bb * uu[2] + w * f[2], r = Math.sqrt(X * X + Y * Y + Zc * Zc);
      if (r > half) continue; const ux = r > 0 ? X / r : 1, uy = r > 0 ? Y / r : 0, uz = r > 0 ? Zc / r : 0;
      for (let k = 0; k < ns; k++) { const sb = subs[k], v = orbR2(sb, r, sb.env); if (!(v > 0)) continue; const A = ORB_ANG3[sb.l]; let an = 0; for (let m = 0; m < sb.occ.length; m++) if (sb.occ[m]) an += sb.occ[m] * A[m](ux, uy, uz); const d = v * an; tot += d; const rgb = ORB_RGB[sb.l]; cr += d * rgb[0]; cg += d * rgb[1]; cb += d * rgb[2]; }
    }
    const o = (j * N + i) * 4; img[o] = tot > 0 ? cr / tot : 0; img[o + 1] = tot > 0 ? cg / tot : 0; img[o + 2] = tot > 0 ? cb / tot : 0; img[o + 3] = tot;
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), id = g.createImageData(N, N);
  const ref = ORB_K * O.ref * Math.max(0.2, O.rvis) * 1.8 / dt; // (as the flat picture: scaled to the valence shell's density, here summed through about its thickness; the core a bright point)
  for (let k = 0; k < N * N; k++) { const q = img[k * 4 + 3] / ref; id.data[k * 4] = img[k * 4]; id.data[k * 4 + 1] = img[k * 4 + 1]; id.data[k * 4 + 2] = img[k * 4 + 2]; id.data[k * 4 + 3] = 255 * (1 - Math.exp(-q * q)); }
  g.putImageData(id, 0, 0);
  if (_orb3Px > 6e6) for (const [k, v] of _orb3) { _orb3Px -= v.width * v.height; _orb3.delete(k); if (_orb3Px < 3e6) break; }
  _orb3Px += N * N; _orb3.set(key, cv); return cv;
}
/* The orbitals view's atom in 3-D (as drawOrbitalAtom): returns the cloud's visible radius, or 0 to draw it flat. */
function orbital3(ctx, p, x, y) {
  const O = orbitalSet(p.Z, p.ne), D = 2 * O.rmax * R.s, rv = Math.max(4, O.rvis * R.s);
  if (D < 40) return 0; // (small: the flat picture)
  const N = clamp(Math.ceil(Math.max(32, D * R.dpr * 0.5) / 16) * 16, 32, 96), sp = orbSprite3(O, p.Z, p.ne, N);
  if (!sp) return 0;
  ctx.globalCompositeOperation = 'screen'; ctx.drawImage(sp, x - D / 2, y - D / 2, D, D); ctx.globalCompositeOperation = 'source-over';
  drawSprite(ballSprite(p.anti ? PBAR_COL : P_COL, clamp(0.05 * R.s, 1.2, 4)), x, y);
  return rv;
}
/* One particle in a detailed mode at (x, y), depth z, ball radius r (px); false: draw it as a lit ball. */
function drawDet3(ctx, p, x, y, z, r, col, rt, det) {
  const s0 = R.s; R.s = C3.F / z;
  try {
    if (det === 'ultra') return ultraOne3(ctx, p, x, y, r, rt, col);
    if (p.k !== NUC) { drawLepton(ctx, p, x, y, det); return true; }
    if (det === 'nuc') {
      if ((p.Z === 0 || p.ne === 0) && p.Z + p.N > 1 && nucleonR() >= NUC3_MIN && !p.muB) { // (near: a bare nucleus's nucleons in a turning ball, 1.31 item 70)
        const rn3 = nucleonR() * nucPos3(p.Z, p.N).rn;
        if (!R.lite) { ctx.globalCompositeOperation = 'lighter'; drawSprite(glowSprite(p.anti ? [190, 120, 255] : [255, 110, 90], Math.max(7, rn3 * 3.2)), x, y, 0.35); ctx.globalCompositeOperation = 'source-over'; }
        nucleus3(ctx, x, y, p.Z, p.N, nucleonR(), p.anti); return true;
      }
      if (p.Z === 0 || p.ne === 0) { // a free nucleon (a neutron, the same size as those in nuclei) or a bare nucleus, every nucleon shown, with a faint halo
        const nsp = nucleusSprite(p.Z, p.N, nucleonR(), p.anti);
        if (!R.lite) { ctx.globalCompositeOperation = 'lighter'; drawSprite(glowSprite(p.Z === 0 ? [150, 165, 185] : p.anti ? [190, 120, 255] : [255, 110, 90], Math.max(p.Z === 0 ? 6 : 7, nsp.rn * (p.Z === 0 ? 4 : 3.2))), x, y, p.Z === 0 ? 0.3 : 0.4); ctx.globalCompositeOperation = 'source-over'; }
        drawSprite(nsp, x, y); if (p.muB) muOrbit(ctx, p, x, y, nsp.rn); return true; // (a bare muonic nucleus: its muon, as in the flat view, 1.28.1)
      }
      if (!p.mu && !p.muB) { nucView3(ctx, p, x, y, r, nucleonR() < NUC3_MIN); return true; } // (in 3-D at every distance, 1.34.3: the electrons on their tilted orbits; the nucleus a flat sprite once its nucleons are under 2.5 px, where it looks the same)
      drawNucView(p, x, y, r, rt); return true;
    }
    if (p.Z === 0 || p.ne === 0) return false;
    if (det === 'on') { if (r < 12) return false; if (!p.mu) bohr3(ctx, p, x, y, r, col); else drawBohr(ctx, p, x, y, r, rt, col); return true; } // (tilted rings in 3-D, 1.31 item 70) // (shells on an atom under 12 px are unreadable: a lit ball; a box of 1,000 waters drew its shells in 180 ms, headless)
    const rv = orbital3(ctx, p, x, y) || drawOrbitalAtom(ctx, p, x, y); // (near: the cloud as seen from the camera, 1.31 item 70)
    if (lblOn(p) && rv >= 12) { ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = CHAMBER.dim; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(speciesLabel(p), x, y + rv + 9); }
    return true;
  } finally { R.s = s0; }
}
/* The ultra-realistic mode in 3-D (as drawUltraParts): a free lepton a point, a neutron or a bare nucleus at its true
   size (1.2·A^⅓ fm, a dot below a pixel), an atom its ball (or shells, orbitals) until that is larger than the view, then
   a faint wash, with its nucleus at its true size at the centre. The camera may come in to a few fm (cam3Zoom). */
function ultraOne3(ctx, p, x, y, r, rt, col) {
  const diag = Math.hypot(R.w, R.h);
  if (p.k !== NUC) { ctx.fillStyle = p.k === ELEC ? E_COL : POS_COL; ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5); return true; }
  const rn = trueRfm(p) * FM * R.s;
  if (p.Z === 0 || p.ne === 0) { ultraNucleus(ctx, x, y, rn, p.Z, p.N, p.anti, diag, p.id || 0); if (rn > 7 && lblOn(p)) smallTag(ctx, speciesLabel(p), x, y + rn + 9); return true; }
  if (r <= 1500) {
    const v = R.view.bohr;
    if (v === 'orb') drawOrbitalAtom(ctx, p, x, y, true);
    else if (v === 'on' || v === 'nuc') drawBohr(ctx, p, x, y, r, rt, col, rn);
    else { const sp = litSprite3(col), k = r / LIT_R; ctx.drawImage(sp.c, x - sp.size * k / 2, y - sp.size * k / 2, sp.size * k, sp.size * k); labelOne3(ctx, p, x, y, r, col); }
  } else { // inside the atom's electron cloud: a faint wash of its colour
    const c = hexc(col); ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.10)`;
    if (Math.hypot(x - R.w / 2, y - R.h / 2) + diag / 2 < r) ctx.fillRect(0, 0, R.w, R.h); else { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  }
  if (rn >= 0.5) { ultraNucleus(ctx, x, y, rn, p.Z, p.N, p.anti, diag, p.id || 0); if (rn > 7 && lblOn(p)) smallTag(ctx, nucSym(p.Z, p.N), x, y + rn + 9); }
  return true;
}
/* The particle view's bonds (as drawBondPairs): each bond's shared electrons between its two nuclei, drawn with the
   nearer of its atoms (so after the farther one), sized for the bond's middle. */
function bondPairs3(ctx, p, pb, z) {
  const A = _p3c, B = _p3d, s0 = R.s, wrap = W.wall === 'wrap';
  for (const bd of pb) {
    const q = bd.a === p ? bd.b : bd.a; if (q.dead || !bd.order) continue;
    if (wrap && (Math.abs(q.x - p.x) > W.box.w / 2 || Math.abs(q.y - p.y) > W.box.h / 2 || Math.abs(q.z - p.z) > W.box.d / 2)) continue;
    if (!proj3(q.x, q.y, q.z, B) || B[2] < z || (B[2] === z && q.id < p.id)) continue; // (the nearer atom draws it: the farther one first)
    if (!proj3(bd.a.x, bd.a.y, bd.a.z, A) || !proj3(bd.b.x, bd.b.y, bd.b.z, B)) continue;
    R.s = C3.F / (0.5 * (A[2] + B[2]));
    bondPair(ctx, bd, A[0], A[1], B[0], B[1]);
  }
  R.s = s0;
}

function render3d(rt) {
  R.time = rt;
  const dpr = R.dpr, det = det3();
  R.gl = !!R.cvbg && typeof glReady === 'function' && glReady() && !det; // (the particle view, shells, orbitals and true sizes: Canvas 2D, as the flat game draws them, 1.26 sweep)
  _colFrame++;
  if (typeof glShow === 'function') glShow(R.gl);
  cam3Update();
  const gl = R.gl, hi = S.hi;
  if (gl) { glBegin(); glSlotsPrepare(); glSlotPositions3(hi); }
  let ctx = gl ? R.ctxbg : R.ctx;
  R.ctx = ctx;
  ctx.save(); // (each canvas is left as found: the flat drawing counts on state carried from frame to frame)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = ctx.createRadialGradient(R.w / 2, R.h / 2, 0, R.w / 2, R.h / 2, Math.max(R.w, R.h) * 0.75);
  bg.addColorStop(0, CHAMBER.bg1); bg.addColorStop(1, CHAMBER.bg0);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, R.w, R.h);
  drawBox3(ctx, false);
  // every particle projected once: where it is on the screen, how deep, how big
  if (_pv.length < hi * 4) _pv = new Float32Array(Math.max(hi, 1024) * 4);
  const V = _pv, o = _p3a, parts = W.parts, F = C3.F, pad = 60, as = R.as, lite = R.lite;
  const vis = [];
  for (let j = 0; j < parts.length; j++) {
    const p = parts[j], i = p.i, b = 4 * i;
    V[b + 3] = -1;
    if (p.dead || !proj3(p.x, p.y, p.z, o)) continue;
    const sc = F / o[2];
    const r = p.k !== NUC ? lepR(sc) : p.Z === 0 ? freeR(FREE_N_R, sc) : p.ne === 0 ? (p.Z + p.N === 1 ? freeR(p.rd * FREE_P_K * as, sc) : Math.max(2.6, p.rd * as * sc)) : Math.max(2.4, rd3(p) * as * sc); // (1.39.6)
    const cut = pad + (det ? Math.min(r, 4 * (R.w + R.h)) : 0); // (a near atom drawn larger than the view, its centre off the screen, still covers it: the true sizes' wash)
    if (o[0] < -cut || o[1] < -cut || o[0] > R.w + cut || o[1] > R.h + cut) continue;
    V[b] = o[0]; V[b + 1] = o[1]; V[b + 2] = o[2]; V[b + 3] = r;
    vis.push(p);
  }
  const eCol = hexc(E_COL), pCol = hexc(POS_COL), wrap = W.wall === 'wrap', hbw = W.box.w / 2, hbh = W.box.h / 2, hbd = W.box.d / 2;
  // glows: hot atoms and light given off (as in the flat view), and the free leptons' and bare nuclei's
  const glowsOf = (p, b, put) => {
    if (p.k === NUC && p.ne > 0 && !(p.tLocal > 900) && !(p.glow > 0.02)) return; // (most atoms: none)
    const sc = F / V[b + 2];
    if (p.k === NUC && p.ne > 0 && p.tLocal > 900 && !p.fast) put(clamp(rd3(p) * as * sc * 3.2, 6, 48), blackbodyRGB(p.tLocal), clamp((p.tLocal - 900) / 4000, 0, 0.7));
    if (p.glow > 0.02 && p.glowC) put(clamp(rd3(p) * as * sc * 5, 10, 32), p.glowC, p.glow);
    if (p.k !== NUC) put(clamp(V[b + 3] * 4.5, 7, 28), p.k === ELEC ? eCol : pCol, p.rad ? 1 : 0.55);
    else if (p.ne === 0 && p.Z > 0) put(V[b + 3] * 3.2, p.anti ? [190, 120, 255] : [255, 110, 90], 0.35);
  };
  const ballCol = (p) => (p.k === ELEC ? E_COL : p.k !== NUC ? POS_COL : p.Z === 0 ? N_COL : p.ne === 0 ? (p.anti ? '#be78ff' : '#ff6e5a') : atomColor(p));
  if (gl) {
    glBegin3();
    if (BO.any) glBondsBuild(W.bonds.concat(boDrawBonds()), -(R.boGen = (R.boGen || 0) + 1)); else glBondsBuild(W.bonds, W.topo); // (quantum bonds' orders, drawn from this step's, as the flat view does, 1.24)
    for (const p of vis) {
      const b = 4 * p.i;
      if (!lite && (p.k !== NUC || p.ne === 0 || p.tLocal > 900 || p.glow > 0.02)) glowsOf(p, b, (r, c, a) => glGlow3(V[b], V[b + 1], V[b + 2], r, c, a));
      if (p.k !== NUC) glBall3(V[b], V[b + 1], V[b + 2], lite ? V[b + 3] * 1.2 : V[b + 3], p.k === ELEC ? eCol : pCol);
      else if (p.Z > 0 && p.ne === 0) glBall3(V[b], V[b + 1], V[b + 2], V[b + 3], hexc(ballCol(p)));
    }
    for (const e of exoBalls3()) { if (!lite) glGlow3(e.x, e.y, e.z, e.g, e.c, e.ga); glBall3(e.x, e.y, e.z, e.r, e.c); } // (unstable particles as balls in depth, 1.34.2)
    glFlush3(C3, hi, [0.065, 0.11, 0.7, 2, wrap]); glEnd3(); // (atoms and neutrons from the slot textures, bonds, these balls; then glows)
    ctx.restore();
    R.ctx = ctx = R.cv.getContext('2d'); ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, R.w, R.h);
    drawBox3(ctx, true);
    _occ3.vis = vis; _occ3.built = false;
    drawUnder3(ctx, rt);
    drawLabels3(ctx, vis);
  } else {
    // Canvas 2D: far to near, each atom after its halves of its bonds, so nearer things cover farther ones
    vis.sort((a, b) => V[4 * b.i + 2] - V[4 * a.i + 2]);
    if (!lite) { ctx.globalCompositeOperation = 'lighter'; for (const p of vis) { const b = 4 * p.i; glowsOf(p, b, (r, c, a) => drawSprite(glowSprite(c, r), V[b], V[b + 1], a)); } ctx.globalCompositeOperation = 'source-over'; }
    const fc = CHAMBER.bg0;
    ctx.lineCap = 'round';
    const exs = exoBalls3().sort((a, b) => b.z - a.z); let ek = 0; // (unstable particles as balls in depth among the atoms, far to near, 1.34.2)
    const exoTo = (z) => { for (; ek < exs.length && exs[ek].z > z; ek++) exoBall2d3(ctx, exs[ek]); };
    let boB = null; if (BO.any) { boB = new Map(); for (const bd of boDrawBonds()) if (bd.fade >= 0.5 || det !== 'nuc') for (const a of [bd.a, bd.b]) { let l = boB.get(a); if (!l) boB.set(a, l = []); l.push(bd); } } // (quantum bonds' orders, 1.24)
    for (const p of vis) {
      const b = 4 * p.i, x = V[b], y = V[b + 1], z = V[b + 2], r = V[b + 3], col = ballCol(p), pb = boB && boB.get(p) ? p.bonds.concat(boB.get(p)) : p.bonds;
      if (ek < exs.length) exoTo(z);
      if (det === 'nuc') { if (p.k === NUC && pb.length) bondPairs3(ctx, p, pb, z); } // (the particle view: a bond is its shared electrons, drawn with the nearer atom)
      else if (p.k === NUC && pb.length) for (const bd of pb) { // this atom's half of each bond
        const q = bd.a === p ? bd.b : bd.a, c = 4 * q.i;
        if (q.dead) continue;
        const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
        if (wrap && (Math.abs(dx) > hbw || Math.abs(dy) > hbh || Math.abs(dz) > hbd)) continue;
        let qx, qy, qz;
        if (V[c + 3] >= 0) { qx = V[c]; qy = V[c + 1]; qz = V[c + 2]; } else if (proj3(q.x, q.y, q.z, _p3b)) { qx = _p3b[0]; qy = _p3b[1]; qz = _p3b[2]; } else continue;
        const mx = (x + qx) / 2, my = (y + qy) / 2, zm = 0.75 * z + 0.25 * qz, sc = F / zm;
        const L = Math.hypot(mx - x, my - y) || 1, nx = -(my - y) / L, ny = (mx - x) / L;
        const ar = !!bd.arom, n = ar ? 2 : bd.order, wm = n > 1 ? 0.7 : 1, hw = Math.min(W.ultra ? 3 : 1e9, Math.max(0.7, 0.065 * sc)), off = Math.min(W.ultra ? 8 : 1e9, Math.max(2, 0.11 * sc)); // (ultra-realistic: a bond is not a rod; zoomed in to nuclei, a thin line, as in the flat game)
        const stretch = clamp((Math.sqrt(dx * dx + dy * dy + dz * dz) - bd.r0) / (bd.rb || 1.5), 0, 1), al = (0.95 - stretch * 0.6) * (bd.fade === undefined ? 1 : bd.fade); // (fade, 1.40.1)
        const thin = hw * wm < 1.5, stops = cylStops3(atomColor(p), dx, dy, dz, nx, ny, fog3(zm), thin); // (thin: one colour, the middle's)
        for (let k = 0; k < n; k++) {
          const of = (k - (n - 1) / 2) * off, wq = ar && k === 1 ? 0.7 * clamp((bd.fo || 1.5) - 1, 0.1, 1) : wm, w = hw * wq;
          if (thin) ctx.strokeStyle = stops[3];
          else { // (across the lane: a cylinder's shading)
            const gr = ctx.createLinearGradient(x + nx * (of - w), y + ny * (of - w), x + nx * (of + w), y + ny * (of + w));
            for (let j = 0; j < CYL_S.length; j++) gr.addColorStop((CYL_S[j] + 1) / 2, stops[j]);
            ctx.strokeStyle = gr;
          }
          ctx.globalAlpha = al; ctx.lineWidth = 2 * w;
          ctx.beginPath(); ctx.moveTo(x + nx * of, y + ny * of); ctx.lineTo(mx + nx * of, my + ny * of); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (det && drawDet3(ctx, p, x, y, z, r, col, rt, det)) continue;
      const rr = p.k !== NUC && lite ? r * 1.2 : r, sp = litSprite3(col), k = rr / LIT_R; // (one sprite a colour, scaled)
      ctx.drawImage(sp.c, x - sp.size * k / 2, y - sp.size * k / 2, sp.size * k, sp.size * k);
      const f = fog3(z);
      if (f > 0.02) { ctx.globalAlpha = f; ctx.fillStyle = fc; ctx.beginPath(); ctx.arc(x, y, rr + 0.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      if (p.k === NUC && p.ne > 0) labelOne3(ctx, p, x, y, r, col);
    }
    exoTo(-Infinity);
    drawBox3(ctx, true);
    _occ3.vis = vis; _occ3.built = false;
    drawUnder3(ctx, rt);
  }
  drawMeasure3(ctx);
  if (R.view.rays) { drawLight3(ctx, rt); drawPhotonLabels(rt); } // (light, 1.24; its labels, as the flat view's, 1.34.1)
  if (PI.on && PI.n) drawRings3(ctx); // (quantum nuclei's beads in depth: bug fix 8 after 1.25)
  drawExos3(ctx); // (unstable particles, 1.24)
  drawFlashes3(ctx, rt);
  drawQGP3(ctx); // (a quark–gluon plasma at its depth, 1.25)
  drawEvents3(ctx, rt);
  drawMarks3(ctx);
  if (!R.menu) { drawMagnets3(ctx); drawLasers3(ctx); drawPlace3(ctx); } // (magnets; the placing plane, the ghost, Fire's aim from the camera, 1.24)
  drawOverlay3(ctx);
  if (V3.axes && !R.menu) drawAxes3(ctx); // (not behind the main menu)
  if (!R.menu && UI.tool === 'place') drawPlaneDist3(ctx); // (the placing plane's distance, 1.33.1)
  drawScaleBar();
  if (XN.last) xnDraw(R.ctx); // (Experimental: nucleons inside nuclei, 1.34 item 92)
  ctx.restore();
}
/* An atom's symbol and charge badge, as the flat view draws them. */
function labelOne3(ctx, p, x, y, r, col) {
  if (lblOn(p) && r >= 8.5) label(ctx, ELEM_SYM(p), x, y, r, luminance(col) > 150 ? '#16202b' : '#f1f5f9');
  if (p.q !== 0 && r >= 5 && badgeOn(p)) chargeBadge(ctx, p.q, x + r * 0.78, y - r * 0.78, r);
}
/* Labels over the WebGL layer: only for atoms whose centre no nearer atom covers (found through a coarse grid of the
   drawn discs), far ones first so the nearer go on top. */
function drawLabels3(ctx, vis) {
  const V = _pv, cand = [];
  for (const p of vis) { if (p.k !== NUC || p.ne === 0) continue; const r = V[4 * p.i + 3]; if ((r >= 8.5 && lblOn(p)) || (p.q !== 0 && r >= 5 && badgeOn(p))) cand.push(p); }
  if (!cand.length) return;
  const CS = 48, gw = Math.ceil((R.w + 120) / CS) + 1, gh = Math.ceil((R.h + 120) / CS) + 1, grid = new Map();
  for (const q of vis) {
    const b = 4 * q.i, r = V[b + 3]; if (r < 3) continue;
    const c0 = Math.max(0, Math.floor((V[b] - r + 60) / CS)), c1 = Math.min(gw - 1, Math.floor((V[b] + r + 60) / CS)), r0 = Math.max(0, Math.floor((V[b + 1] - r + 60) / CS)), r1 = Math.min(gh - 1, Math.floor((V[b + 1] + r + 60) / CS));
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) { const k = cy * gw + cx; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(q); }
  }
  cand.sort((a, b) => V[4 * b.i + 2] - V[4 * a.i + 2]);
  for (const p of cand) {
    const b = 4 * p.i, x = V[b], y = V[b + 1], z = V[b + 2];
    const l = grid.get(Math.floor((y + 60) / CS) * gw + Math.floor((x + 60) / CS));
    let hidden = false;
    if (l && V3.lbl !== 'all') for (const q of l) { if (q === p) continue; const c = 4 * q.i; if (V[c + 2] < z && Math.hypot(V[c] - x, V[c + 1] - y) < V[c + 3] * 0.8) { hidden = true; break; } }
    if (!hidden) labelOne3(ctx, p, x, y, V[b + 3], atomColor(p));
  }
}
/* Selection, hover and the names from Identify molecules, at the projected places. */
function drawMarks3(ctx) {
  const o = _p3a, F = C3.F;
  const ring = (p) => (proj3(p.x, p.y, p.z, o) ? Math.max(6, (p.k === NUC ? rd3(p) : 0.15) * F / o[2]) : -1);
  if (R.msel.size) {
    ctx.save(); ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.fillStyle = 'rgba(255,209,102,0.35)'; ctx.lineWidth = 1.5;
    const many = R.msel.size > 2500;
    ctx.beginPath();
    for (const p of R.msel) { if (p.dead) continue; const r = ring(p); if (r < 0) continue; const rr = Math.max(4, r - 2) + (many ? 1 : 3); ctx.moveTo(o[0] + rr, o[1]); ctx.arc(o[0], o[1], rr, 0, Math.PI * 2); }
    if (many) ctx.fill(); else ctx.stroke();
    ctx.restore();
  }
  if (R.molTags.length) {
    const now = W.rt; let live = 0;
    ctx.save(); ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of R.molTags) {
      const left = t.until - now; if (left <= 0 || t.p.dead) continue; live++;
      const r = ring(t.p); if (r < 0) continue;
      const x = o[0], y = o[1] - r - 10;
      ctx.globalAlpha = Math.min(1, left / 1.5); const w = ctx.measureText(t.text).width + 10;
      ctx.fillStyle = 'rgba(16,27,36,0.78)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 8, w, 16, 4); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.fillText(t.text, x, y);
    }
    ctx.restore();
    if (!live) R.molTags.length = 0;
  }
  for (const p of [R.sel, R.hover]) {
    if (!p || p.dead) continue;
    const r = ring(p); if (r < 0) continue;
    ctx.save(); ctx.strokeStyle = p === R.sel ? '#ffd166' : 'rgba(255,255,255,0.6)'; ctx.lineWidth = p === R.sel ? 2 : 1;
    ctx.setLineDash(p === R.sel ? [] : [3, 3]);
    ctx.beginPath(); ctx.arc(o[0], o[1], r + 5, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}
/* What the tools show while used (a brush, the Grab tool's line, an aim, a selection box), where the tools act. */
function drawOverlay3(ctx) {
  const A = _p3a, B = _p3b, F = C3.F, g = W.grab;
  ctx.save();
  const gq = g && (g.p && !g.p.dead ? g.p : g.exo && !g.exo.dead ? g.exo : null); // (an exotic particle held, 1.28.1)
  if (gq && proj3(gq.x, gq.y, gq.z || 0, A)) {
    const rr = Math.max(7, (gq.k === NUC ? rd3(gq) : 0.15) * F / A[2] + 5);
    ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(A[0], A[1], rr, 0, Math.PI * 2); ctx.stroke();
    if (proj3(g.x, g.y, g.z === undefined ? gq.z || 0 : g.z, B)) { ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.setLineDash([]); }
  }
  const o = R.overlay;
  if (o) {
    ctx.strokeStyle = o.color || 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
    if (o.brush && proj3(o.x, o.y, o.z || 0, A)) { ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(A[0], A[1], Math.max(3, o.brush * F / A[2]), 0, Math.PI * 2); ctx.stroke(); }
    if (o.aim && seg3(o.aim.x0, o.aim.y0, o.aim.z0 || 0, o.aim.x1, o.aim.y1, o.aim.z1 || 0, A, B)) {
      ctx.setLineDash([]); ctx.strokeStyle = o.aim.color || 'rgba(255,209,102,0.85)'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L; // (an arrowhead, and what is fired)
      ctx.beginPath(); ctx.moveTo(B[0] + ux * 8, B[1] + uy * 8); ctx.lineTo(B[0] - uy * 5, B[1] + ux * 5); ctx.lineTo(B[0] + uy * 5, B[1] - ux * 5); ctx.fill();
      if (o.aim.text) { ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(o.aim.text, A[0] + 10, A[1] - 8); }
    }
    if (o.box3) { // the Select tool's box, on the screen (it takes the atoms drawn inside it)
      const [x0, y0, x1, y1] = o.box3;
      ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.fillStyle = 'rgba(255,209,102,0.08)'; ctx.beginPath(); ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); ctx.fill(); ctx.stroke();
    } else if (o.box) {
      const [x0, y0, x1, y1] = o.box, pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.fillStyle = 'rgba(255,209,102,0.08)'; ctx.beginPath();
      let ok = true; pts.forEach(([x, y], k) => { if (!proj3(x, y, 0, A)) ok = false; else if (k) ctx.lineTo(A[0], A[1]); else ctx.moveTo(A[0], A[1]); });
      if (ok) { ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
  }
  ctx.restore();
}
/* The placing plane, drawn (1.24): a faint grid where the plane cuts the box and its outline, then the ghost of what the
   Place tool would put down (R.overlay.place3: its atoms on the plane, faint, in their colours; ringed when it goes
   against an atom's surface) with a dashed line straight down to the box's floor and a small ring there, so its depth
   reads against the box. Fire's aim from the camera: a crosshair, and a ring on the atom it would go straight at. */
function plane3Poly(P) { // where the plane through P square to the view cuts the box: the corners, in order round it
  const H = [W.box.w / 2, W.box.h / 2, (W.box.d || W.box.h) / 2], f = [C3.fx, C3.fy, C3.fz], c = P[0] * f[0] + P[1] * f[1] + P[2] * f[2], pts = [];
  for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; if (Math.abs(f[ax]) < 1e-12) continue;
    for (const su of [-1, 1]) for (const sv of [-1, 1]) { const q = [0, 0, 0]; q[u] = su * H[u]; q[v] = sv * H[v]; q[ax] = (c - q[u] * f[u] - q[v] * f[v]) / f[ax]; if (Math.abs(q[ax]) <= H[ax] + 1e-9) pts.push(q); } }
  if (pts.length < 3) return [];
  let mx = 0, my = 0, mz = 0; for (const q of pts) { mx += q[0]; my += q[1]; mz += q[2]; } mx /= pts.length; my /= pts.length; mz /= pts.length;
  const ang = (q) => Math.atan2((q[0] - mx) * C3.ux + (q[1] - my) * C3.uy + (q[2] - mz) * C3.uz, (q[0] - mx) * C3.rx + (q[1] - my) * C3.ry + (q[2] - mz) * C3.rz);
  return pts.sort((a, b) => ang(a) - ang(b));
}
function drawPlace3(ctx) {
  const o = R.overlay, pl = o && o.place3, fa = o && o.fire3, showGrid = !!pl || (o && o.plane3) || (W.rt || 0) < P3.shown;
  if (!showGrid && !fa) return;
  const A = _p3a, B = _p3b, F = C3.F;
  ctx.save();
  if (showGrid) {
    const P = plane3Pt(), poly = plane3Poly(P);
    if (poly.length >= 3) {
      const depth = Math.max(C3.near, (P[0] - C3.ex) * C3.fx + (P[1] - C3.ey) * C3.fy + (P[2] - C3.ez) * C3.fz), sp = F / depth;
      let step = 10; while (step * sp < 30) step *= 2; while (step * sp > 120 && step > 0.5) step /= 2;
      const H = [W.box.w / 2, W.box.h / 2, (W.box.d || W.box.h) / 2], R3 = [C3.rx, C3.ry, C3.rz], U3 = [C3.ux, C3.uy, C3.uz];
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const q of poly) { const a = (q[0] - P[0]) * R3[0] + (q[1] - P[1]) * R3[1] + (q[2] - P[2]) * R3[2], b = (q[0] - P[0]) * U3[0] + (q[1] - P[1]) * U3[1] + (q[2] - P[2]) * U3[2]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      const line = (S, D, len) => { // a grid line through S along D, cut to the box (the slabs)
        let t0 = -len, t1 = len;
        for (let k = 0; k < 3; k++) { if (Math.abs(D[k]) < 1e-12) { if (Math.abs(S[k]) > H[k]) return; continue; } let a = (-H[k] - S[k]) / D[k], b = (H[k] - S[k]) / D[k]; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
        if (t1 - t0 < 1e-6) return;
        if (seg3(S[0] + D[0] * t0, S[1] + D[1] * t0, S[2] + D[2] * t0, S[0] + D[0] * t1, S[1] + D[1] * t1, S[2] + D[2] * t1, A, B)) { ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); }
      };
      const len = 2 * plane3Lim() + 4;
      ctx.strokeStyle = 'rgba(255,209,102,0.13)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let a = Math.ceil(a0 / step) * step; a <= a1; a += step) line([P[0] + a * R3[0], P[1] + a * R3[1], P[2] + a * R3[2]], U3, len);
      for (let b = Math.ceil(b0 / step) * step; b <= b1; b += step) line([P[0] + b * U3[0], P[1] + b * U3[1], P[2] + b * U3[2]], R3, len);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,209,102,0.42)'; ctx.lineWidth = 1.2; ctx.beginPath(); let ok = true;
      poly.forEach((q, k) => { if (!proj3(q[0], q[1], q[2], A)) ok = false; else if (k) ctx.lineTo(A[0], A[1]); else ctx.moveTo(A[0], A[1]); });
      if (ok) { ctx.closePath(); ctx.stroke(); }
    }
  }
  if (pl && proj3(pl.x, pl.y, pl.z, A)) {
    const sc = F / A[2], hy = W.box.h / 2, hx = W.box.w / 2, hz = (W.box.d || W.box.h) / 2;
    if (Math.abs(pl.x) <= hx && Math.abs(pl.z) <= hz && pl.y > -hy && seg3(pl.x, pl.y, pl.z, pl.x, -hy, pl.z, A, B)) { // the drop line, and a ring on the floor
      ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); let ok = true; for (let k = 0; k <= 20; k++) { const th = k / 20 * 2 * Math.PI; if (!proj3(pl.x + 0.8 * Math.cos(th), -hy, pl.z + 0.8 * Math.sin(th), B)) { ok = false; break; } if (k) ctx.lineTo(B[0], B[1]); else ctx.moveTo(B[0], B[1]); }
      if (ok) ctx.stroke();
      proj3(pl.x, pl.y, pl.z, A);
    }
    const sp = pl.spec, atoms = sp && sp.kind === 'mol' && MOLECULES[sp.mol] ? MOLECULES[sp.mol].atoms : null;
    ctx.globalAlpha = 0.45;
    if (atoms && atoms.length <= 400) { // (a molecule: its atoms as drawn in the flat library, on the plane facing you; placed, it is turned at random)
      let mx = 0, my = 0; for (const a of atoms) { mx += a[1]; my += a[2]; } mx /= atoms.length; my /= atoms.length;
      const as = R.as || 1;
      for (const a of atoms) { const Z = SYM2Z[a[0]], el = ELEMENTS[Z], r = Math.max(1.5, (0.3 + 0.28 * (el.rc || 1)) * as * sc), x = A[0] + (a[1] - mx) * sc, y = A[1] - (a[2] - my) * sc;
        ctx.fillStyle = el.color || '#ccc'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    } else {
      const r = sp && sp.kind === 'atom' && !sp.bare ? Math.max(3, (0.3 + 0.28 * (ELEMENTS[sp.Z].rc || 1)) * (R.as || 1) * sc) : sp && sp.kind === 'mol' ? Math.max(4, molRadius(sp.mol) * sc) : Math.max(3, 0.25 * sc);
      ctx.fillStyle = sp ? specColor(sp) : '#ffd166'; ctx.beginPath(); ctx.arc(A[0], A[1], r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (pl.at && !pl.at.dead && proj3(pl.at.x, pl.at.y, pl.at.z, B)) { ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(B[0], B[1], Math.max(6, rd3(pl.at) * (R.as || 1) * F / B[2]) + 3, 0, Math.PI * 2); ctx.stroke(); }
  }
  if (fa) {
    const [x, y] = fa.px; ctx.strokeStyle = fa.at ? 'rgba(255,110,90,0.95)' : 'rgba(255,209,102,0.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x - 3, y); ctx.moveTo(x + 3, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x, y + 9); ctx.stroke();
    if (fa.at && !fa.at.dead && proj3(fa.at.x, fa.at.y, fa.at.z, A)) { const r = Math.max(7, rd3(fa.at) * (R.as || 1) * F / A[2]) + 4; ctx.beginPath(); ctx.arc(A[0], A[1], r, 0, Math.PI * 2); ctx.stroke(); }
    if (fa.text) { ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = ctx.strokeStyle; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(fa.text, x + 12, y - 10); }
  }
  ctx.restore();
}
/* Quantum nuclei in 3-D: each atom's ring of beads (offsets PI.ox, oy, oz from its centre) through the camera, as the
   flat drawRings draws them (once an Å is 30 px or more where the atom is); they were not drawn in 3-D. */
function drawRings3(ctx) {
  cam3Update();
  const P = PI.P, cap = PI.cap, L = PI.list, c = [0, 0, 0], b = [0, 0, 0], pts = [];
  ctx.save();
  for (let a = 0; a < PI.n; a++) {
    const i = L[a], p = S.obj[i]; if (!p || p.dead || !proj3(p.x, p.y, p.z, c)) continue;
    const sc = C3.F / c[2]; if (sc < 30 || c[0] < -20 || c[1] < -20 || c[0] > R.w + 20 || c[1] > R.h + 20) continue;
    pts.length = 0;
    for (let k = 0; k < P; k++) { const o = k * cap + i; if (!proj3(p.x + PI.ox[o], p.y + PI.oy[o], p.z + (PI.oz ? PI.oz[o] : 0), b)) { pts.length = 0; break; } pts.push(b[0], b[1]); }
    if (!pts.length) continue;
    const rb = clamp(0.035 * sc, 1, 4);
    ctx.globalAlpha = 1 - 0.8 * fog3(c[2]); // (the farther, the fainter, as the fog dims the atoms) ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let k = 0; k <= P; k++) { const j = (k % P) * 2; k ? ctx.lineTo(pts[j], pts[j + 1]) : ctx.moveTo(pts[j], pts[j + 1]); }
    ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let k = 0; k < P; k++) { ctx.beginPath(); ctx.arc(pts[2 * k], pts[2 * k + 1], rb, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}
/* Light in 3-D (1.24): rays (W.rays) and photons in flight (W.flights) along their lines in depth, as the flat view draws
   them (drawRays, drawFlights): a ray's line grows at c on the simulation's clock and fades once it has arrived; a photon
   in flight is a 4 Å streak behind a bright head. Lines with no depth (z0 undefined) lie at z = 0. */
function drawLight3(ctx, rt) {
  if (!W.rays.length && !W.flights.length) return;
  const A = _p3c, B = _p3d, life = 0.45;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = W.rays.length - 1; i >= 0; i--) {
    const r = W.rays[i], m = rayFrac(r);
    if (m >= 1 && r.ta === undefined) r.ta = rt;
    const k = r.ta === undefined ? 0 : (rt - r.ta) / life;
    if (k > 1) { W.rays.splice(i, 1); continue; }
    const a = (1 - k) * (r.nu ? 0.35 : 0.85), z0 = r.z0 || 0, z1 = r.z1 === undefined ? z0 : r.z1;
    const hx = r.x0 + (r.x1 - r.x0) * m, hy = r.y0 + (r.y1 - r.y0) * m, hz = z0 + (z1 - z0) * m;
    if (!seg3(r.x0, r.y0, z0, hx, hy, hz, A, B)) { r.alpha = 0; continue; } // (not on the screen: no label, 1.34.1)
    r.hx = B[0]; r.hy = B[1]; r.sx = A[0]; r.sy = A[1]; r.alpha = a;
    ctx.strokeStyle = rgba(r.c, a * 0.5); ctx.lineWidth = r.E >= 1e5 ? 1.2 : 1.6;
    if (r.nu) ctx.setLineDash([1, 5]); else if (r.E >= 1e5) ctx.setLineDash([6, 4]); else ctx.setLineDash([]);
    if (clipLine(A[0], A[1], B[0], B[1], r.nu ? 6 : r.E >= 1e5 ? 10 : 0)) { ctx.beginPath(); ctx.moveTo(_cl[0], _cl[1]); ctx.lineTo(_cl[2], _cl[3]); ctx.stroke(); } // (cut to the view, 1.39.1: see clipLine)
    if (!r.nu) { ctx.setLineDash([]); drawSprite(glowSprite(r.c, 7), B[0], B[1], a); }
  }
  ctx.setLineDash([]);
  for (const f of W.flights) {
    const d = Math.min(f.len, (W.t - f.t0) * PHYS.C), L = f.len || 1, d0 = Math.max(0, d - 4);
    if (d < 0) continue;
    const z0 = f.z0 || 0, z1 = f.z1 === undefined ? z0 : f.z1;
    if (!seg3(f.x0 + (f.x1 - f.x0) * d0 / L, f.y0 + (f.y1 - f.y0) * d0 / L, z0 + (z1 - z0) * d0 / L, f.x0 + (f.x1 - f.x0) * d / L, f.y0 + (f.y1 - f.y0) * d / L, z0 + (z1 - z0) * d / L, A, B)) continue;
    const g = ctx.createLinearGradient(A[0], A[1], B[0], B[1]); g.addColorStop(0, rgba(f.c, 0)); g.addColorStop(1, rgba(f.c, 0.9));
    ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    drawSprite(glowSprite(f.c, 9), B[0], B[1], 1);
  }
  ctx.restore();
}
/* Unstable particles in flight in 3-D (1.24): as the flat view draws them (drawExos), a glow, a small ball (charged) or
   ring (neutral) and the name, at their depth; their tracks are trails (drawTracks3). */
/* (1.34.2, the owner: "is every exotic particle rendered in 3d, or is it just a 2d disc that faces the camera?" It was a
   flat dot and glow of fixed size drawn over everything.) An unstable particle (pion, kaon, muon, hyperon …) is a shaded
   ball at its depth, 0.15 Å across in the picture's scale (as a free electron is drawn 0.12), smaller with distance, with
   its glow (brighter for a charged one), drawn among the atoms so that a nearer atom covers it (the WebGL layer's depth
   test; on Canvas 2D in their far-to-near order); its label is hidden with it. The pictures that show what is inside
   (the particle view's quarks, positronium's and the exotic atoms' orbits) are drawn as before. */
function exoR3(z) { return Math.max(2.2, 0.15 * C3.F / z); }
function exoBalls3() {
  const out = []; if (!W.exo.length) return out;
  const A = _p3c;
  for (const o of W.exo) {
    if (o.dead || o._pic3 || !proj3(o.x, o.y, o.z || 0, A)) continue;
    const x = A[0], y = A[1], z = A[2]; if (x < -30 || y < -30 || x > R.w + 30 || y > R.h + 30) continue;
    const bar = plainHadron(o.sp), r = bar ? hadronR(o, C3.F / z) : isHeavyLep(o.sp) ? lepR(C3.F / z) * LEP_HEAVY : exoR3(z), c = bar ? hadronCol(o.sp) : XP[o.sp].col; // (a baryon as a nucleon is, purple, 1.39.6)
    out.push({ o, x, y, z, r, c, g: clamp(r * (bar ? 3.2 : 4.5), 7, 34), ga: bar ? 0.4 : o.q ? 0.8 : 0.45 });
  }
  return out;
}
function exoBall2d3(ctx, e) { // (Canvas 2D: its glow, its ball, the depth fog over it)
  if (!R.lite) { ctx.globalCompositeOperation = 'lighter'; drawSprite(glowSprite(e.c, e.g), e.x, e.y, e.ga); ctx.globalCompositeOperation = 'source-over'; }
  const hx = _xpHex[e.o.sp] || (_xpHex[e.o.sp] = '#' + e.c.map(v => v.toString(16).padStart(2, '0')).join('')), sp = litSprite3(hx), k = e.r / LIT_R; // (a baryon's purple, 1.39.6)
  ctx.drawImage(sp.c, e.x - sp.size * k / 2, e.y - sp.size * k / 2, sp.size * k, sp.size * k);
  const f = fog3(e.z); if (f > 0.02) { ctx.globalAlpha = f; ctx.fillStyle = CHAMBER.bg0; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 0.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
}
function drawExos3(ctx) {
  if (!W.exo.length) return;
  const A = _p3c;
  ctx.save(); ctx.font = '600 10px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  { const B = [0, 0, 0]; for (const o of W.exo) { // (a leptoquark's colour link, as in the flat view, 1.39.4)
    const t = o.dead ? null : o.sp === 'LQ' ? o.pair : o.sp === 'LQs' ? o.rem : null; if (!t || t.dead || !proj3(o.x, o.y, o.z || 0, A)) continue; const ax = A[0], ay = A[1]; if (!proj3(t.x, t.y, t.z || 0, B)) continue;
    ctx.strokeStyle = rgba(XP[o.sp].col, 0.55); ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.setLineDash([]);
  } }
  R.pic3 = C3; // (the pictures in depth, with the camera's axes, 1.39.4)
  try { for (const o of W.exo) {
    if (o.dead || !proj3(o.x, o.y, o.z || 0, A)) continue;
    const x = A[0], y = A[1]; if (x < -30 || y < -30 || x > R.w + 30 || y > R.h + 30) continue;
    const c = XP[o.sp].col;
    if (R.view.bohr === 'nuc') { // (the particle view, as the flat view: a hadron's quarks, a hypernucleus's Λ, a muonic atom's orbit, at the scale where it is, 1.26 sweep)
      const s0 = R.s, hx = _xpHex[o.sp] || (_xpHex[o.sp] = '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')); R.s = C3.F / A[2];
      let top = 0; try { top = exoInside(ctx, o, x, y, c, hx); } finally { R.s = s0; }
      if (top) { o._pic3 = true; ctx.fillStyle = rgba(c, 0.95); ctx.fillText(o.lab, x, y - top - 3); continue; }
    } else { // (the exotic atoms at their depth's scale, as the flat view, 1.28.1)
      const hx = _xpHex[o.sp] || (_xpHex[o.sp] = '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')), top = plainHadron(o.sp) ? 0 : exoAtomPic(ctx, o, x, y, c, hx, C3.F / A[2]) || (() => { const s0 = R.s; R.s = C3.F / A[2]; try { return exoInsideMin(ctx, o, x, y, c, hx); } finally { R.s = s0; } })(); // (1.39.4: its parts, as in the flat view)
      if (top) { o._pic3 = true; ctx.fillStyle = rgba(c, 0.95); ctx.fillText(o.lab, x, y - top - 2); continue; }
    }
    o._pic3 = false; // (drawn as a ball in depth, among the atoms: exoBalls3; here its label, unless an atom in front hides it)
    if (!_occ3.built) occBuild3();
    if (occHidden3(x, y, A[2])) continue;
    if (plainHadron(o.sp)) { const r = hadronR(o, C3.F / A[2]), t = hadronSym(o); ctx.font = `600 ${Math.round(clamp(r * 0.95, 8, 30))}px "Hanken Grotesk", system-ui, sans-serif`; const fits = r > 9 && ctx.measureText(t).width < 1.8 * r; if (fits) label(ctx, t, x, y, r, '#1b1430'); ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; if (fits) continue; { ctx.fillStyle = rgba(hadronCol(o.sp), 0.95); ctx.fillText(o.lab, x, y - r - 3); } continue; } // (1.39.6)
    const r = exoR3(A[2]); ctx.fillStyle = rgba(c, 0.95); ctx.fillText(o.lab, x, y - r - 3);
  } } finally { R.pic3 = null; }
  ctx.restore();
}
/* Magnets in 3-D (1.24): each a ball (dashed outline, a faint glow, N red / S blue) with an arrow through it along the
   field's axis (W.Bax3; N: its field along +axis), and its strength above it. The Magnet tool's ghost likewise. */
const AX3 = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
function drawMagnet3(ctx, x, y, z, Rm, B, ghost) {
  const A = _p3a, Bp = _p3b; if (!proj3(x, y, z, A)) return;
  const r = Rm * C3.F / A[2], col = B >= 0 ? [255, 96, 86] : [86, 140, 255];
  ctx.save();
  if (!ghost) { const g = ctx.createRadialGradient(A[0], A[1], r * 0.2, A[0], A[1], r * 1.6); g.addColorStop(0, rgba(col, 0.16)); g.addColorStop(0.6, rgba(col, 0.07)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(A[0], A[1], r * 1.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = rgba(col, ghost ? 0.5 : 0.6); ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(A[0], A[1], r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  const u = AX3[W.Bax3] || AX3.z, s = B >= 0 ? 1 : -1, L = 0.8 * Rm;
  if (seg3(x - s * u[0] * L, y - s * u[1] * L, z - s * u[2] * L, x + s * u[0] * L, y + s * u[1] * L, z + s * u[2] * L, A, Bp)) {
    ctx.strokeStyle = rgba(col, 0.85); ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(Bp[0], Bp[1]); ctx.stroke();
    const dx = Bp[0] - A[0], dy = Bp[1] - A[1], l = Math.hypot(dx, dy);
    if (l > 4) { const ux = dx / l, uy = dy / l; ctx.beginPath(); ctx.moveTo(Bp[0] + ux * 6, Bp[1] + uy * 6); ctx.lineTo(Bp[0] - uy * 4, Bp[1] + ux * 4); ctx.lineTo(Bp[0] + uy * 4, Bp[1] - ux * 4); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(Bp[0], Bp[1], 3.5, 0, Math.PI * 2); ctx.stroke(); } // (end on: ⊙)
  }
  if (!ghost && proj3(x, y, z, A)) { ctx.font = '600 12px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = rgba(col, 0.9); ctx.textAlign = 'center'; ctx.fillText((B >= 0 ? 'N ' : 'S ') + fmtTesla(Math.abs(B)), A[0], A[1] - r - 8); }
  ctx.restore();
}
/* Lasers left on in 3-D (as the flat drawSources): the beam faintly to where it leaves the box and a small housing at its
   start, its colour the light's, so a laser can be seen and erased there (1.26 sweep: nothing was drawn). */
function drawLasers3(ctx) {
  if (!W.lasers.length) return;
  const A = _p3a, B = _p3b;
  ctx.save();
  for (const L of W.lasers) {
    const z0 = L.z0 || 0, uz = L.uz || 0, c = photonColor(L.E), t = rayExit3(L.x0, L.y0, z0, L.ux, L.uy, uz);
    if (seg3(L.x0, L.y0, z0, L.x0 + L.ux * t, L.y0 + L.uy * t, z0 + uz * t, A, B)) { ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.22)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); }
    if (!proj3(L.x0, L.y0, z0, A)) continue;
    ctx.fillStyle = 'rgba(70,80,95,0.9)'; ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(A[0], A[1], 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
function drawMagnets3(ctx) {
  for (const m of W.magnets) drawMagnet3(ctx, m.x, m.y, m.z || 0, m.R, m.B, false);
  const o = R.overlay; if (o && o.ghostMagnet) drawMagnet3(ctx, o.x, o.y, o.z || 0, o.ghostMagnet.R, o.ghostMagnet.B, true);
}
/* ---------- overlays (stage 3): trails, hydrogen bonds and ionic contacts, the Measure tool, flashes and events */
/* Under the labels: particle trails (with each point's depth), hydrogen bonds and ionic contacts, faded with depth. */
function drawUnder3(ctx, rt) {
  if (W.zones.length || (W.collider && W.collider.dets && W.collider.dets.length)) drawZones3(ctx);
  if (R.view.tracks && W.tracks.length) drawTracks3(ctx, rt);
  if (R.view.hbonds) drawHBonds3(ctx);
  if (R.view.ionic) drawIonic3(ctx);
}
/* The accelerator in 3-D (1.36): its zones lie about the middle plane (z = 0), where their fields act (Bfield3, within
   ZONE_HZ3 of it). Drawn as a real machine is built, round the beam (the owner, 2026-11-18: "it looks 2d", then "in a
   real accelerator isnt everything cylindrical"): every element a cylinder along the beam's path, its surface faces
   lit by the scene's light, faint enough to see the beam inside, sorted far to near: the bending magnets curved
   along the orbit, the focusing magnets and kickers short cylinders, the RF cavities rows of round cells (each a bulge
   of the pipe), the separators a tank round their plates; the beam pipe a thin tube; each detector a barrel round
   the collision point along the beam; a fixed target a block. The flat view's colours and labels; seen from above, as
   the flat game shows it, each cylinder is the rectangle drawn there. */
const ZONE_R3 = { dipole: 5.5, quad: 4.5, cavity: 3.2, kicker: 3.5, sep: 4 }; // (each kind's drawn radius, Å, within the field's ZONE_HZ3)
function drawZones3(ctx) {
  const C = W.collider, o = _p3c, faces = [], lines = [], N = 14, L3 = LIGHT3;
  const pr = (x, y, z) => (proj3(x, y, z, o) ? [o[0], o[1], o[2]] : null);
  const arc = (cx, cy, r, a0, a1, n) => { const P = []; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; P.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return P; };
  const shade = (col, nx, ny, nz, a) => { const k = 0.5 + 0.5 * Math.max(0, nx * L3[0] + ny * L3[1] + nz * L3[2]); return `rgba(${Math.round(col[0] * k)},${Math.round(col[1] * k)},${Math.round(col[2] * k)},${a})`; };
  // a cylinder along the path P (points in the plane), radius rad(t) along it (t from 0 to 1): rings of N points round it,
  // the faces between them; the end rings and the top and bottom lines drawn
  const cyl = (P, rad, col, a = 0.22) => {
    const rings = [];
    for (let k = 0; k < P.length; k++) {
      const p0 = P[Math.max(0, k - 1)], p1 = P[Math.min(P.length - 1, k + 1)], tx = p1[0] - p0[0], ty = p1[1] - p0[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl, r = rad(k / (P.length - 1)), R = [];
      for (let q = 0; q < N; q++) { const th = 2 * Math.PI * q / N, c = Math.cos(th), sn = Math.sin(th); R.push([P[k][0] + nx * r * c, P[k][1] + ny * r * c, r * sn, nx * c, ny * c, sn]); }
      rings.push(R);
    }
    for (let k = 1; k < rings.length; k++) for (let q = 0; q < N; q++) {
      const A = rings[k - 1][q], B = rings[k - 1][(q + 1) % N], Cc = rings[k][(q + 1) % N], D = rings[k][q];
      faces.push({ p: [A, B, Cc, D], f: shade(col, (A[3] + B[3]) / 2, (A[4] + B[4]) / 2, (A[5] + B[5]) / 2, a), s: null });
    }
    for (const R of [rings[0], rings[rings.length - 1]]) { lines.push({ p: R.concat([R[0]]), s: rgba(col, 0.6), w: 1 }); faces.push({ p: R, f: rgba(col, a * 0.8), s: null }); }
    for (const q of [Math.round(N / 4), Math.round(3 * N / 4)]) lines.push({ p: rings.map(R => R[q]), s: rgba(col, 0.45), w: 1 }); // (the top and bottom lines along it)
  };
  const box = (P, h, col) => { // a block: the outline P extruded to ±h
    const top = P.map(([x, y]) => [x, y, h]), bot = P.map(([x, y]) => [x, y, -h]);
    faces.push({ p: top, f: rgba(col, 0.2), s: rgba(col, 0.6) }, { p: bot, f: rgba(col, 0.1), s: rgba(col, 0.35) });
    for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; faces.push({ p: [[a[0], a[1], h], [b[0], b[1], h], [b[0], b[1], -h], [a[0], a[1], -h]], f: rgba(col, 0.12), s: rgba(col, 0.3) }); }
  };
  const tube = (P, r, col) => { // the beam pipe: its two walls above and below, and rings across it
    lines.push({ p: P.map(([x, y]) => [x, y, r]), s: col, w: 1 }, { p: P.map(([x, y]) => [x, y, -r]), s: col, w: 1 });
    let acc = 0;
    for (let k = 1; k < P.length; k++) {
      const [x0, y0] = P[k - 1], [x1, y1] = P[k], L = Math.hypot(x1 - x0, y1 - y0); if (!(L > 0)) continue;
      acc += L; if (acc < 9 && k < P.length - 1) continue; acc = 0;
      const nx = -(y1 - y0) / L, ny = (x1 - x0) / L, R = []; for (let q = 0; q <= 12; q++) { const t = q * Math.PI / 6; R.push([x1 + nx * r * Math.cos(t), y1 + ny * r * Math.cos(t), r * Math.sin(t)]); }
      lines.push({ p: R, s: col, w: 0.8 });
    }
  };
  const line = (x0, y0, x1, y1, n) => { const P = []; for (let k = 0; k <= n; k++) P.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]); return P; };
  for (const g of (C && C.pipes) || []) if (!g.hide) tube(g.arc ? arc(g.cx, g.cy, g.r, g.a0, g.a1, Math.max(8, Math.round(Math.abs(g.a1 - g.a0) * g.r / 4))) : [[g.x0, g.y0], [g.x1, g.y1]], 1.2, 'rgba(190,205,225,0.32)');
  for (const l of (C && C.injLines) || []) tube([[l[0], l[1]], [l[2], l[3]]], 1.2, 'rgba(190,205,225,0.3)');
  const mids = {}, labels = [];
  for (const z of W.zones) {
    const r = ZONE_R3[z.kind] || 3.5;
    if (z.kind === 'dipole' && z.ring) {
      const col = z.B >= 0 ? [255, 110, 100] : [100, 145, 255];
      let a0, a1; if (z.ahalf !== undefined) { a0 = z.amid - z.ahalf; a1 = z.amid + z.ahalf; } else { a0 = z.half === 1 ? 0 : Math.PI; a1 = z.half ? a0 + Math.PI : a0 + 2 * Math.PI; }
      cyl(arc(z.cx, z.cy, z.R0 || 0.5 * (z.r0 + z.r1), a0, a1, Math.max(4, Math.round((a1 - a0) * 10))), () => r, col);
      if (z.ahalf !== undefined) { const k = z.beam || '-', m = mids[k] || (mids[k] = { x: 0, y: 0, n: 0, B: z.B }); m.x += z.cx; m.y += z.cy; m.n++; }
      else labels.push([z.cx, z.cy - z.r1 - 6, 0, `bending magnets ${fmtTesla(Math.abs(z.B))}`, rgba(col, 0.9)]);
      continue;
    }
    const c = Math.cos(z.ang || 0), sn = Math.sin(z.ang || 0), hw = z.w / 2, hh = z.h / 2;
    const col = z.kind === 'cavity' ? [255, 200, 90] : z.kind === 'quad' ? (z.K < 0 ? [110, 160, 255] : [160, 120, 255]) : z.kind === 'kicker' ? [90, 220, 190] : z.kind === 'sep' ? [120, 210, 255] : z.B >= 0 ? [255, 110, 100] : [100, 145, 255];
    const P = line(z.cx - hw * c, z.cy - hw * sn, z.cx + hw * c, z.cy + hw * sn, z.kind === 'cavity' ? Math.max(8, Math.round(z.w / 1.2)) : 2);
    if (z.kind === 'cavity') { const cells = Math.max(2, Math.round(z.w / 4)); cyl(P, (t) => r + 2.2 * Math.abs(Math.sin(Math.PI * cells * t)), col, 0.2); } // (a row of round cells, each a bulge of the pipe)
    else if (z.kind === 'dipole' || z.kind === 'quad' || z.kind === 'kicker' || z.kind === 'sep') cyl(P, () => r, col, z.kind === 'sep' ? 0.1 : 0.22);
    const tag = z.kind === 'cavity' ? (z.Vamp !== undefined || z.rfS !== undefined ? (z.Vamp > 0 && z.E !== 0 ? `RF ${fmtVolt(z.Vamp)}` : 'RF (off)') : `${z.label || 'cavity'} ${fmtVolt(Math.abs(z.E) * z.w)}`)
      : z.kind === 'quad' ? (z.K === undefined ? 'focusing' : '') : z.kind === 'kicker' ? 'kicker' : z.kind === 'sep' ? 'separator' : '';
    const minor = z.kind === 'sep' || z.kind === 'kicker' || z.kind === 'quad';
    if (tag && minor) { const a = pr(z.cx - hw * c, z.cy - hw * sn, 0), b = pr(z.cx + hw * c, z.cy + hw * sn, 0); if (!a || !b || Math.hypot(a[0] - b[0], a[1] - b[1]) < 40) continue; } // (the small parts named only when near enough to read)
    if (tag) labels.push([z.cx, z.cy, r + 5, tag, rgba(col, 0.9)]);
    void hh;
  }
  for (const m of Object.values(mids)) labels.push([m.x / m.n, m.y / m.n, 0, `bending magnets ${m.B >= 0 ? '⊙' : '⊗'} ${fmtTesla(Math.abs(m.B))}`, rgba(m.B >= 0 ? [255, 110, 100] : [100, 145, 255], 0.85)]);
  for (const d of (C && C.dets) || []) {
    if (d.box) { box([[d.box[0], d.box[2]], [d.box[1], d.box[2]], [d.box[1], d.box[3]], [d.box[0], d.box[3]]], Math.min(d.lab === 'target' ? 7 : 8, 0.5 * (d.box[1] - d.box[0]) + 2), d.lab === 'target' ? [200, 205, 215] : [235, 242, 250]); labels.push([(d.box[0] + d.box[1]) / 2, Math.max(d.box[2], d.box[3]), 9, d.lab || 'detector', 'rgba(235,242,250,0.75)']); continue; }
    // a barrel round the collision point, along the beam there (the nearest straight of beam pipe)
    let ux = 1, uy = 0, best = Infinity;
    for (const g of (C && C.pipes) || []) if (!g.arc && !g.hide) { const dd = segDist(d.x, d.y, g); if (dd < best) { best = dd; const L = Math.hypot(g.x1 - g.x0, g.y1 - g.y0) || 1; ux = (g.x1 - g.x0) / L; uy = (g.y1 - g.y0) / L; } }
    cyl(line(d.x - ux * d.r, d.y - uy * d.r, d.x + ux * d.r, d.y + uy * d.r, 4), () => d.r, [235, 242, 250], 0.07);
    labels.push([d.x, d.y, d.r + 4, C.kind === 'ring' ? 'detector' : 'collision point', 'rgba(235,242,250,0.8)']);
  }
  // faces far to near, then the lines and labels
  const pf = [];
  for (const f of faces) { const q = []; let z = 0, ok = true; for (const v of f.p) { const w = pr(v[0], v[1], v[2]); if (!w) { ok = false; break; } q.push(w); z += w[2]; } if (ok) pf.push([z / q.length, q, f]); }
  pf.sort((a, b) => b[0] - a[0]);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = 1;
  for (const [, q, f] of pf) { ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (let k = 1; k < q.length; k++) ctx.lineTo(q[k][0], q[k][1]); ctx.closePath(); ctx.fillStyle = f.f; ctx.fill(); if (f.s) { ctx.strokeStyle = f.s; ctx.stroke(); } }
  for (const l of lines) {
    ctx.beginPath(); let on = false;
    for (const v of l.p) { const w = pr(v[0], v[1], v[2]); if (!w) { on = false; continue; } if (on) ctx.lineTo(w[0], w[1]); else ctx.moveTo(w[0], w[1]); on = true; }
    ctx.strokeStyle = l.s; ctx.lineWidth = l.w; ctx.setLineDash(l.dash || []); ctx.stroke();
  }
  ctx.setLineDash([]); ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [x, y, z, t, col] of labels) { const w = pr(x, y, z); if (!w) continue; ctx.fillStyle = col; ctx.fillText(t, w[0], w[1]); }
  ctx.restore();
}
const _p3c = [0, 0, 0], _p3d = [0, 0, 0];
function drawTracks3(ctx, rt) {
  const win = trailWindow(), simClock = trailSim(), now = simClock ? W.t : rt, A = _p3c, B = _p3d;
  const hbw = W.box.w / 2, hbh = W.box.h / 2, hbd = W.box.d / 2;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = W.tracks.length - 1; i >= 0; i--) {
    const t = W.tracks[i], T = simClock ? t.tt : t.ts;
    const idle = T && T.length ? now - T[T.length - 1] : rt - t.upd;
    if (idle > (T ? win : Math.min(win, 1.6))) { W.tracks.splice(i, 1); continue; }
    if (T) { let k = 0; while (k < T.length - 2 && now - T[k] > win) k++; if (k) trkDrop(t, k); }
    const pts = t.pts, pz = t.pz; if (pts.length < 4) continue;
    ctx.strokeStyle = rgba(t.c, clamp(1 - idle / win, 0, 1) * 0.85); ctx.lineWidth = t.w; ctx.setLineDash(t.dash ? [3, 4] : []);
    ctx.beginPath();
    for (let k = 2; k < pts.length; k += 2) {
      const x0 = pts[k - 2], y0 = pts[k - 1], x1 = pts[k], y1 = pts[k + 1], z0 = pz ? pz[(k >> 1) - 1] || 0 : 0, z1 = pz ? pz[k >> 1] || 0 : 0;
      if (Math.abs(x1 - x0) > hbw || Math.abs(y1 - y0) > hbh || Math.abs(z1 - z0) > hbd) continue; // (a jump through a periodic wall)
      if (seg3(x0, y0, z0, x1, y1, z1, A, B) && clipLine(A[0], A[1], B[0], B[1], t.dash ? 7 : 0)) { ctx.moveTo(_cl[0], _cl[1]); ctx.lineTo(_cl[2], _cl[3]); } // (cut to the view, 1.39.1)
    }
    ctx.stroke();
  }
  ctx.restore();
}
/* A hydrogen bond (as the flat view draws one): a polar H 1.5–2.3 Å from an N, O or F with a lone pair, not its own
   partner; found through a coarse grid of the acceptors, so a box of liquid costs little. */
function drawHBonds3(ctx) {
  if (R.s < 3) return;
  const H = [], cs = 2.4, grid = new Map(), key = (i, j, k) => (i * 4096 + j) * 4096 + k;
  for (const p of W.parts) {
    if (p.dead || p.k !== NUC) continue;
    if (p.polarH) H.push(p);
    else if ((p.Z === 7 || p.Z === 8 || p.Z === 9) && p.ne > 0 && p.lp > 0) { const k = key(Math.floor(p.x / cs) + 2048, Math.floor(p.y / cs) + 2048, Math.floor(p.z / cs) + 2048); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(p); }
  }
  if (!H.length || !grid.size) return;
  ctx.save(); ctx.strokeStyle = 'rgba(140,200,255,0.45)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath();
  for (const h of H) {
    const d = h.bonds[0] ? other(h.bonds[0], h) : null, ci = Math.floor(h.x / cs) + 2048, cj = Math.floor(h.y / cs) + 2048, ck = Math.floor(h.z / cs) + 2048;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) {
      const l = grid.get(key(i, j, k)); if (!l) continue;
      for (const a of l) {
        if (a === d) continue;
        const dx = a.x - h.x, dy = a.y - h.y, dz = a.z - h.z, r2 = dx * dx + dy * dy + dz * dz;
        if (r2 < 1.5 * 1.5 || r2 > 2.3 * 2.3) continue;
        occLine3(ctx, h.x, h.y, h.z, a.x, a.y, a.z);
      }
    }
  }
  ctx.stroke(); ctx.restore();
}
/* Lines drawn on the overlay after the atoms (hydrogen bonds, ionic contacts) hidden where a ball is in front of them
   (1.23.1+: they were drawn over every atom). The line is followed in pieces about 2 px long; a piece shows where no
   ball's front surface is nearer than the line there (the ends lie inside their own atoms, so they start at the balls'
   edges as a bond does). The balls drawn this frame are binned on the screen once, when a line first asks. */
const _occ3 = { vis: null, built: false, cell: 32, map: new Map() }, _p3e = [0, 0, 0];
function occBuild3() {
  const o = _occ3, V = _pv, cs = o.cell; o.map.clear(); o.built = true;
  if (!o.vis) return;
  for (const p of o.vis) {
    const b = 4 * p.i, r = V[b + 3]; if (r < 0) continue;
    const i0 = Math.floor((V[b] - r) / cs), i1 = Math.floor((V[b] + r) / cs), j0 = Math.floor((V[b + 1] - r) / cs), j1 = Math.floor((V[b + 1] + r) / cs);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4096) continue; // (a ball filling the screen: the camera is inside the crowd)
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 65536 + j; let l = o.map.get(k); if (!l) o.map.set(k, l = []); l.push(b); }
  }
}
function occHidden3(x, y, d) {
  const o = _occ3, l = o.map.get(Math.floor(x / o.cell) * 65536 + Math.floor(y / o.cell)); if (!l) return false;
  const V = _pv, F = C3.F;
  for (const b of l) {
    const r = V[b + 3], dx = x - V[b], dy = y - V[b + 1], q = (dx * dx + dy * dy) / (r * r);
    if (q >= 1) continue;
    if (d > V[b + 2] - (r * V[b + 2] / F) * Math.sqrt(1 - q)) return true; // (the sphere's front surface there, in Å of depth)
  }
  return false;
}
/* Adds the visible pieces of the line a–b to the current path. */
function occLine3(ctx, ax, ay, az, bx, by, bz) {
  if (!_occ3.built) occBuild3();
  const A = _p3c, B = _p3d, P = _p3e;
  if (!seg3(ax, ay, az, bx, by, bz, A, B)) return;
  const n = Math.min(400, Math.max(2, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 2)));
  let open = false;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const ok = proj3(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, P) && !occHidden3(P[0], P[1], P[2]);
    if (ok) { if (open) ctx.lineTo(P[0], P[1]); else { ctx.moveTo(P[0], P[1]); open = true; } } else open = false;
  }
}
/* Ionic contacts (as drawIonic): a cation and an anion (lone ions or charged molecules) whose closest atoms touch. */
function drawIonic3(ctx) {
  const at = [], seen = new Set();
  for (const p of W.parts) {
    if (p.dead || p.k !== NUC || p.ne <= 0 || p.q === 0 || seen.has(p)) continue;
    const g = linked(p) ? molecule(p) : [p];
    let Q = 0; for (const a of g) { seen.add(a); Q += a.q; }
    if (Math.abs(Q) < 1) continue;
    for (const a of g) at.push({ p: a, g, Q });
  }
  if (at.length < 2) return;
  at.sort((a, b) => a.p.x - b.p.x);
  const best = new Map();
  for (let i = 0; i < at.length; i++) {
    const A = at[i], a = A.p, ra = 0.5 * a.ljR;
    for (let j = i + 1; j < at.length; j++) {
      const Bq = at[j], b = Bq.p, dx = b.x - a.x;
      if (dx > 8) break;
      if (A.Q * Bq.Q >= 0) continue;
      const r = Math.hypot(dx, b.y - a.y, b.z - a.z), reach = 1.3 * (ra + 0.5 * b.ljR);
      if (r > reach || r < 0.3) continue;
      const key = A.Q > 0 ? A.g[0].id + ':' + Bq.g[0].id : Bq.g[0].id + ':' + A.g[0].id, o = best.get(key);
      if (!o || r < o.r) best.set(key, { r, a, b, qq: Math.abs(A.Q * Bq.Q) });
    }
  }
  if (!best.size) return;
  ctx.save(); ctx.strokeStyle = R.cvd ? 'rgba(240,228,66,0.6)' : 'rgba(255,196,120,0.6)'; ctx.setLineDash([1.5, 3.5]); ctx.lineCap = 'round';
  for (const { a, b, qq } of best.values()) {
    ctx.lineWidth = clamp(0.8 + 0.35 * Math.sqrt(qq), 1, 2.6); ctx.beginPath(); occLine3(ctx, a.x, a.y, a.z, b.x, b.y, b.z); ctx.stroke();
  }
  ctx.restore();
}
/* The Measure tool's marks (as drawMeasure): the lines between the atoms picked, each with its length in space, and the
   angle in space at the middle atom of three (its arc drawn between the two lines as they appear). */
function drawMeasure3(ctx) {
  const m = (R.measure || []).filter(p => !p.dead); if (!m.length) return;
  const P = []; for (const p of m) { const o = [0, 0, 0]; if (!proj3(p.x, p.y, p.z || 0, o)) return; P.push(o); }
  const acc = cssVar('--accent') || '#6aa6ff';
  ctx.save(); ctx.lineWidth = 1.6; ctx.strokeStyle = acc; ctx.fillStyle = acc; ctx.setLineDash([5, 3]);
  ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.setLineDash([]);
  for (const [x, y, z] of P) { ctx.beginPath(); ctx.arc(x, y, Math.max(6, Math.min(18, 0.45 * C3.F / z)), 0, Math.PI * 2); ctx.stroke(); }
  const tag = (t, x, y) => { ctx.font = '600 12px ' + (cssVar('--font-data') || 'monospace'); const w = ctx.measureText(t).width + 10; ctx.fillStyle = 'rgba(8,14,22,0.82)'; ctx.fillRect(x - w / 2, y - 10, w, 20); ctx.fillStyle = '#eaf2ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y + 0.5); };
  for (let i = 0; i + 1 < m.length; i++) tag(fmtA(measureDist(m[i], m[i + 1])), (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2 - 14);
  if (m.length >= 3) {
    const [bx, by] = P[1], a1 = Math.atan2(P[0][1] - by, P[0][0] - bx), a2 = Math.atan2(P[2][1] - by, P[2][0] - bx), r = 28;
    let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    ctx.strokeStyle = acc; ctx.beginPath(); ctx.arc(bx, by, r, a1, a1 + d, d < 0); ctx.stroke();
    const am = a1 + d / 2; tag(measureAngle(m[0], m[1], m[2]).toFixed(1) + '°', bx + Math.cos(am) * (r + 22), by + Math.sin(am) * (r + 22));
  }
  ctx.restore();
}
/* Flashes (sparks, captures, light given off) at their place in depth, sized for their distance. */
function drawFlashes3(ctx, rt) {
  if (R.lite) { W.flashes.length = 0; return; }
  const o = _p3c;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = W.flashes.length - 1; i >= 0; i--) {
    const f = W.flashes[i], age = rt - f.t0;
    if (age > f.life) { W.flashes.splice(i, 1); continue; }
    if (!proj3(f.x, f.y, f.z || 0, o)) continue;
    const k = age / f.life, r = Math.min(Math.max(10, f.s * (C3.F / o[2]) * (0.6 + 1.6 * k)), 70 + 14 * f.s);
    drawSprite(glowSprite(f.c, r * (R.flashK < 1 ? 0.6 : 1)), o[0], o[1], (1 - k) * 0.9 * R.flashK);
  }
  ctx.restore();
}
/* (1.37, item 100a; the owner: "qgp draws in 3d mode but it looks 2d ... Don't have anything just face the camera render
   it in 3d fully") The drop as a body in space: its hot matter is a cloud of points through the ball (denser toward the
   middle), each a soft glow at its own place and depth, lit by the key light as its side of the ball faces it (lit3), so
   turning the view turns the lit side, the cloud shows its depth by parallax, and its edge is a ball's at any angle. Its
   quarks, antiquarks and gluons move about in the ball in three dimensions (a thermal walk, kept inside), join by colour
   at freeze-out with their nearest partners in space, and each set flies out along its own direction in space; all
   drawn back to front, the far ones dimmer. Display only, as the flat drop (the hadrons are made at the collision). */
function qgpInit3(g) {
  const rn = g.rn = qgpRand(Math.floor(g.x * 7919 + g.y * 104729 + (g.z || 0) * 15485863 + (g.t0 || 0) * 1e4) ^ Math.imul(g.n | 0, 2654435761));
  const ball = (k) => { for (;;) { const x = 2 * rn() - 1, y = 2 * rn() - 1, z = 2 * rn() - 1; if (x * x + y * y + z * z <= 1) return [x * k, y * k, z * k]; } };
  const dir = () => { const z = 2 * rn() - 1, t = 2 * Math.PI * rn(), s = Math.sqrt(1 - z * z); return [s * Math.cos(t), s * Math.sin(t), z]; };
  const P = [], nh = clamp(Math.round(Math.sqrt(g.n || 1) * 3.2), 8, 32), anti = (g.sNN || 0) > 20000 ? 0.4 : 0.15;
  const add = (cl, col, an, glu) => { const [x, y, z] = ball(0.75), [vx, vy, vz] = dir(); P.push({ x, y, z, vx, vy, vz, col, an, glu, cl }); };
  const C = [];
  for (let k = 0; k < nh; k++) {
    const bar = rn() < 0.18, [ux, uy, uz] = dir(); C.push({ ux, uy, uz, n: bar ? 3 : 2, sp: 0.9 + 0.8 * rn() });
    if (bar) { const an = rn() < anti; for (let c = 0; c < 3; c++) add(k, c, an, false); }
    else { const c = Math.floor(3 * rn()); add(k, c, false, false); add(k, c, true, false); }
  }
  for (let k = 0, ng = Math.round(nh * 0.9); k < ng; k++) { const c = Math.floor(3 * rn()); add(-1, c, false, (c + 1 + Math.floor(2 * rn())) % 3); }
  const M = []; for (let k = 0; k < 110; k++) { const [x, y, z] = ball(1), f = Math.sqrt(x * x + y * y + z * z); M.push({ x: x * (0.35 + 0.65 * f), y: y * (0.35 + 0.65 * f), z: z * (0.35 + 0.65 * f), w: 0.7 + 0.6 * rn() }); } // (the hot matter: a ball, a little denser inside)
  g.pp = P; g.cl = C; g.med = M; g.lastAge = g.age || 0; g.d3 = true;
}
function qgpGroup3(g) {
  g.grouped = true;
  const Q = g.pp.filter(q => q.glu === false); for (const q of Q) q.cl = -2;
  const C = [], d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2, rn = g.rn;
  const near = (q, ok) => { let best = null, bd = Infinity; for (const o of Q) if (o !== q && o.cl === -2 && ok(o)) { const d = d2(q, o); if (d < bd) { bd = d; best = o; } } return best; };
  for (const q of Q) {
    if (q.cl !== -2) continue;
    const m = near(q, o => o.an !== q.an && o.col === q.col);
    const b1 = near(q, o => o.an === q.an && o.col === (q.col + 1) % 3), b2 = b1 ? near(q, o => o !== b1 && o.an === q.an && o.col === (q.col + 2) % 3) : null;
    let set = null;
    if (m && (!b1 || !b2 || d2(q, m) <= 0.5 * (d2(q, b1) + d2(q, b2)) || rn() < 0.75)) set = [q, m];
    else if (b1 && b2) set = [q, b1, b2];
    if (!set) { q.cl = -3; continue; }
    const r = Math.hypot(q.x, q.y, q.z) || 1, j = () => (rn() - 0.5) * 0.8; let ux = q.x / r + j(), uy = q.y / r + j(), uz = q.z / r + j(); const L = Math.hypot(ux, uy, uz) || 1; ux /= L; uy /= L; uz /= L; // (outward from where it froze, as the flow carries it)
    const k = C.length; C.push({ ux, uy, uz, n: set.length, sp: 0.9 + 0.8 * rn() });
    for (const o of set) o.cl = k;
  }
  g.cl = C;
}
function qgpStep3(g) {
  const age = g.age || 0, dt = clamp(age - g.lastAge, 0, 0.05); g.lastAge = age;
  if (!(dt > 0)) return;
  const rn = g.rn, heat = Math.max(0, 1 - age / 1.4), sp = 0.25 + 1.1 * heat, F0 = 1.1, F1 = 1.45;
  if (age >= F0 && !g.grouped) qgpGroup3(g);
  if (age < F1) for (const C of g.cl) { C.mx = 0; C.my = 0; C.mz = 0; C.k = 0; }
  for (const q of g.pp) if (q.cl >= 0 && age < F1) { const C = g.cl[q.cl]; C.mx += q.x; C.my += q.y; C.mz += q.z; C.k++; }
  for (const C of g.cl) if (C.k) { C.mx /= C.k; C.my /= C.k; C.mz /= C.k; }
  for (const q of g.pp) {
    if (q.cl < 0 || age < F0) { // (free: a thermal walk in 3-D, its direction turned a little at random each frame)
      const k = 2.4 * dt * 8; q.vx += (rn() - 0.5) * k; q.vy += (rn() - 0.5) * k; q.vz += (rn() - 0.5) * k; const L = Math.hypot(q.vx, q.vy, q.vz) || 1; q.vx /= L; q.vy /= L; q.vz /= L;
      q.x += q.vx * sp * dt; q.y += q.vy * sp * dt; q.z += q.vz * sp * dt;
      const rr = Math.hypot(q.x, q.y, q.z); if (rr > 0.82) { const nx = q.x / rr, ny = q.y / rr, nz = q.z / rr, d = q.vx * nx + q.vy * ny + q.vz * nz; if (d > 0) { q.vx -= 2 * d * nx; q.vy -= 2 * d * ny; q.vz -= 2 * d * nz; } q.x = nx * 0.82; q.y = ny * 0.82; q.z = nz * 0.82; }
      continue;
    }
    const C = g.cl[q.cl], w = q.col * 2.1 + age * 9, ox = 0.06 * Math.cos(w), oy = 0.06 * Math.sin(w), oz = 0.06 * Math.sin(w + 1.3);
    if (age < F1) { const k = Math.min(1, dt * 6); q.x += (C.mx + ox - q.x) * k; q.y += (C.my + oy - q.y) * k; q.z += (C.mz + oz - q.z) * k; }
    else { if (C.ox === undefined) { C.ox = C.mx; C.oy = C.my; C.oz = C.mz; } const d = (age - F1) * C.sp * 1.6; q.x = C.ox + C.ux * d + ox; q.y = C.oy + C.uy * d + oy; q.z = C.oz + C.uz * d + oz; }
  }
}
const _qgpO = [0, 0, 0], _qgpC = [0, 0, 0];
function drawQGP3(ctx) {
  if (!W.qgp || !W.qgp.length) return;
  const o = _p3c, O = _qgpO, cc = _qgpC, F0 = 1.1, F1 = 1.45;
  ctx.save();
  for (let i = W.qgp.length - 1; i >= 0; i--) {
    const g = W.qgp[i], age = g.age || 0;
    if (age > 2.2) { W.qgp.splice(i, 1); continue; }
    if (!proj3(g.x, g.y, g.z || 0, o)) continue;
    if (!g.d3) qgpInit3(g);
    qgpStep3(g);
    const cx = o[0], cy = o[1], sc0 = C3.F / o[2], heat = Math.max(0, 1 - age / 1.4), a = age < 1.4 ? 1 : 1 - (age - 1.4) / 0.8;
    const Rw = qgpRadius(g), gz = g.z || 0; // (its radius in ångström, which the zoom scales: 1.37.1, item 101d)
    // the hot matter, lit: each point's place on the ball gives its normal, turned into view space
    const hr = 1, hg = (150 + 105 * heat) / 255, hb = (80 + 175 * heat * heat) / 255, med = [];
    for (const m of g.med) {
      if (!proj3(g.x + m.x * Rw, g.y + m.y * Rw, gz + m.z * Rw, O)) continue;
      const L = Math.hypot(m.x, m.y, m.z) || 1, nx = m.x / L, ny = m.y / L, nz = m.z / L;
      const vx = nx * C3.rx + ny * C3.ry + nz * C3.rz, vy = nx * C3.ux + ny * C3.uy + nz * C3.uz, vz = -(nx * C3.fx + ny * C3.fy + nz * C3.fz);
      lit3(vx, vy, vz, C3.L, hr, hg, hb, cc);
      med.push([O[2], O[0], O[1], 0.36 * Rw * C3.F / O[2], cc[0], cc[1], cc[2], m.w]);
    }
    med.sort((p, q) => q[0] - p[0]); // (far first)
    ctx.globalCompositeOperation = 'lighter';
    for (const [, x, y, rr, r, gg, b, w] of med) {
      const al = 0.16 * a * w, gr = ctx.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, `rgba(${Math.round(255 * r)},${Math.round(255 * gg)},${Math.round(255 * b)},${al.toFixed(3)})`); gr.addColorStop(1, `rgba(${Math.round(255 * r)},${Math.round(120 * gg)},${Math.round(60 * b)},0)`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, rr, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // its partons, back to front: size by their own depth, the far side dimmer (too small to show under 6 px across)
    const pts = [];
    if (Rw * sc0 >= 6) for (const q of g.pp) { if (!proj3(g.x + q.x * Rw, g.y + q.y * Rw, gz + q.z * Rw, O)) continue; pts.push({ q, x: O[0], y: O[1], z: O[2] }); }
    if (age >= F0) { // (the colour strings that hold each set, between its members in space)
      const k = clamp((age - F0) / 0.25, 0, 1), by = new Map();
      for (const p of pts) if (p.q.cl >= 0) { let l = by.get(p.q.cl); if (!l) by.set(p.q.cl, l = []); l.push(p); }
      ctx.strokeStyle = `rgba(255,240,220,${(0.6 * a * k).toFixed(3)})`; ctx.lineWidth = 1.2; ctx.beginPath();
      for (const l of by.values()) { ctx.moveTo(l[0].x, l[0].y); for (let j = 1; j < l.length; j++) ctx.lineTo(l[j].x, l[j].y); if (l.length > 2) ctx.closePath(); }
      ctx.stroke();
    }
    pts.sort((p, q) => q.z - p.z);
    const zr = Rw > 0 ? 1 / (2 * Rw) : 0;
    for (const p of pts) {
      const q = p.q, sc = C3.F / p.z, qr = clamp(Rw * sc / 24, 1.6, 6), front = clamp(0.5 - (p.z - o[2]) * zr, 0, 1), dk = 0.55 + 0.45 * front;
      if (q.glu !== false) {
        const ga = a * dk * (age < F0 ? 0.9 : Math.max(0, 1 - (age - F0) / 0.3)); if (ga <= 0.01) continue;
        const c1 = QGP_COL[q.col], c2 = QGP_ACOL[q.glu], rr = qr * 0.7;
        ctx.fillStyle = rgba(c1, ga); ctx.beginPath(); ctx.arc(p.x, p.y, rr, Math.PI / 2, 1.5 * Math.PI); ctx.fill();
        ctx.fillStyle = rgba(c2, ga); ctx.beginPath(); ctx.arc(p.x, p.y, rr, -Math.PI / 2, Math.PI / 2); ctx.fill();
        continue;
      }
      const qa = dk * (q.cl === -3 ? a * Math.max(0, 1 - (age - F0) / 0.3) : age < F1 ? a : a * Math.max(0, 1 - (age - F1) / 0.75));
      if (qa <= 0.01) continue;
      if (q.an) { ctx.fillStyle = `rgba(20,10,5,${(0.8 * qa).toFixed(3)})`; ctx.strokeStyle = rgba(QGP_ACOL[q.col], qa); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p.x, p.y, qr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1; }
      else { ctx.fillStyle = rgba(QGP_COL[q.col], qa); ctx.strokeStyle = `rgba(20,10,5,${(0.55 * qa).toFixed(3)})`; ctx.beginPath(); ctx.arc(p.x, p.y, qr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
    }
    if (R.view.labels !== false) {
      const r = Rw * sc0;
      ctx.font = '600 12px ' + (cssVar('--font-data') || 'monospace'); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const t = age < 1.2 ? 'quark–gluon plasma' : `→ ${g.n.toLocaleString('en-US')} hadrons`, w = ctx.measureText(t).width + 12, ty = cy - r - 8;
      ctx.fillStyle = `rgba(20,10,6,${(0.75 * a).toFixed(3)})`; ctx.fillRect(cx - w / 2, ty - 13, w, 18);
      ctx.fillStyle = `rgba(255,220,190,${a.toFixed(3)})`; ctx.fillText(t, cx, ty); ctx.textAlign = 'left';
    }
  }
  ctx.restore();
}
/* Events with a caption (as drawEvents): two rings where it happened, and the newest few captions with their second line
   and, for a decay, the close-up of its nucleus (Lab → View → Decay close-ups), kept clear of each other (1.26 sweep:
   the 3-D captions had the first line only, so the close-ups setting did nothing in 3-D). */
function drawEvents3(ctx, rt) {
  R.capRects = [];
  const evs = W.events; if (!evs.length) return;
  for (let i = evs.length - 1; i >= 0; i--) if (rt - evs[i].t0 > EV_LIFE || rt < evs[i].t0 - 0.5) evs.splice(i, 1);
  const o = _p3c, placed = uiRects();
  ctx.save();
  for (const e of evs) { // (1.27 bug 16) ghosts of what vanished or changed identity, dashed rings at their depth, as the flat view draws them
    const age = Math.max(0, rt - e.t0), kg = clamp(age / 2.2, 0, 1), c = EV_STYLE[e.kind] || EV_STYLE.decay; if (kg >= 1) continue;
    for (const g of e.ghosts) {
      if (!proj3(g.x, g.y, g.z === undefined ? e.z || 0 : g.z, o)) continue;
      const sc = C3.F / o[2], r0 = Math.max(5, (g.k === NUC ? Math.max(g.rd, 0.25) : 0.15) * sc), rr = r0 * (1 + 0.7 * kg); // (sc: pixels an ångström at its depth)
      ctx.globalAlpha = (1 - kg) * 0.95; ctx.setLineDash([3, 3]); ctx.strokeStyle = rgba(c, 1); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(o[0], o[1], rr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '600 11px "Azeret Mono", ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = rgba(c, 1); ctx.fillText(g.lbl, o[0], o[1] - rr - 3); ctx.globalAlpha = 1;
    }
  }
  const shown = evs.slice(-4), seenCap = new Set();
  for (let i = shown.length - 1; i >= 0; i--) {
    const e0 = shown[i], key = e0.text + '|' + (e0.sub || ''), dup = seenCap.has(key); seenCap.add(key); // (the same event again: one caption with its count, 1.30.1)
    const nRep = shown.filter(q => q.text + '|' + (q.sub || '') === key).length, e = nRep > 1 ? { ...e0, text: e0.text + '  ×' + nRep } : e0;
    if (!proj3(e.x, e.y, e.z || 0, o)) continue;
    const x = o[0], y = o[1], age = Math.max(0, rt - e.t0), c = EV_STYLE[e.kind] || EV_STYLE.decay;
    for (const d of [0, 0.3]) { const k = clamp((age - d) / 1.0, 0, 1); if (k <= 0 || k >= 1) continue; ctx.strokeStyle = rgba(c, (1 - k) * 0.85); ctx.lineWidth = 2.2 * (1 - k) + 0.6; ctx.beginPath(); ctx.arc(x, y, 5 + k * 46, 0, Math.PI * 2); ctx.stroke(); }
    const a = Math.min(1, age / 0.15) * clamp((EV_LIFE - age) / 1.2, 0, 1); if (a <= 0.01 || dup) continue;
    ctx.font = '600 12.5px "Hanken Grotesk", system-ui, sans-serif'; const w1 = ctx.measureText(e.text).width;
    const L = captionBox(ctx, e, x, y, w1, placed); if (!L) continue; // (shared with the flat view, 1.30 bug B11)
    const { bx, by, bw, bh, subs, ins } = L;
    ctx.globalAlpha = a; ctx.fillStyle = 'rgba(7,11,17,0.88)'; ctx.fillRect(bx, by, bw, bh); ctx.fillStyle = rgba(c, 1); ctx.fillRect(bx, by + 5, 3, bh - 10);
    if (ins) drawDecayInset(ctx, e, bx + 6 + ins / 2, by + bh / 2, ins / 2 - 3, age, c);
    const tx = bx + 9 + ins, ty = ins ? by + bh / 2 - 7 * Math.max(1, subs.length) : by + (subs.length ? 14 : bh / 2);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '600 12.5px "Hanken Grotesk", system-ui, sans-serif'; ctx.fillStyle = '#eef3f8'; ctx.fillText(e.text, tx, ty, bw - 18 - ins);
    if (subs.length) { ctx.font = '500 11px "Azeret Mono", ui-monospace, monospace'; ctx.fillStyle = rgba(c, 1); subs.forEach((l, j) => ctx.fillText(l, tx, ty + 15 * (j + 1), bw - 18 - ins)); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
if (typeof module !== 'undefined') module.exports = { render3d, cam3Update, cam3Fit, pick3, s2w3 };
