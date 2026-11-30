// Paper Path: a route between two city neighborhoods as a pop-up paper diorama - RIDE EDITION.
// Paper spec: BRIEF SoHo -> Flatiron (NYC), daytime, side-view paper theatre. STOCK warm cream cardstock.
// PALETTE ground #e6dcc2 (pale map cream), lead brick/terracotta family, accents red ink #c8452d + teal #6f9a94,
// ink #4a3428, shadow amber. LIGHT warm key from the west, day. LENS fov 30, low side camera that rides with a
// paper taxi: landmarks slide past in pass order, on the side of the road they really are on.
// GROUND a printed street map: roads as ink, parks green, water teal, the route a bold red ribbon with cream dashes.
// LAYOUT stage-flat facades flank the route corridor (one near row on the camera side, two rows on the far side);
// hand-built landmark cutouts stand at the roadside; little paper people and street trees on the sidewalks.
// MOTION the world folds up flat->standing in route order on load; a paper taxi drives the route on a loop and the
// camera rides beside it. LIFE paper people, swaying trees. SOUND none.
import * as THREE from 'three';
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { prismFold, makeCard } from 'papercraft/lib/paperkit-3d.js';
import { createHarness } from './harness.js';

const Q = new URLSearchParams(location.search);
const stat = (t) => { const el = document.getElementById('loadstat'); if (el) el.textContent = t; };
window.onerror = (m) => { stat('error: ' + m); };

const C = {
  ground: '#e6dcc2', road: '#d9cdaf', roadInk: '#b3a284', park: '#a9b98a', parkD: '#8fa172', water: '#7fb3a8',
  route: '#c8452d', routeEdge: '#f4e8ca', ink: '#4a3428', cream: '#f6ead2', stone: '#ddd2b8', gold: '#d9a03a',
  corridor: '#dcc9a0',
  fams: [
    { wall: '#c08a5e', win: '#f3e6c8' }, { wall: '#a5714f', win: '#f3e6c8' }, { wall: '#8fa39a', win: '#3f4a44' },
    { wall: '#c7b299', win: '#4a3428' }, { wall: '#9a8f7f', win: '#f3e6c8' }, { wall: '#b3766b', win: '#f3e6c8' },
  ],
};

const DIR = Q.get('dir') === 'reverse' ? 'reverse' : 'forward';
stat('reading the map');
const data = await (await fetch(DIR === 'forward' ? 'data/soho-flatiron.json' : 'data/flatiron-soho.json')).json();
const lib = await (await fetch('data/nyc-library.json')).json();

// ---- coordinates: baked metres (origin at data.origin) -> world units -------------------------------------------
const { lat0, lon0 } = data.origin;
const toMetres = (lat, lon) => [(lon - lon0) * 111320 * Math.cos(lat0 * Math.PI / 180), -(lat - lat0) * 110540];
const landmarks = lib.landmarks.map((L) => { const [x, z] = toMetres(L.lat, L.lon); return { ...L, mx: x, mz: z }; });

let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
const eat = (x, z) => { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); };
data.route.forEach(([x, z]) => eat(x, z));
landmarks.forEach((L) => eat(L.mx, L.mz));
const spanM = Math.max(maxx - minx, maxz - minz);
const S = 100 / spanM;                       // world units per metre
const W = (x) => x * S, WZ = (z) => z * S;
const route = data.route.map(([x, z]) => [W(x), WZ(z)]);
landmarks.forEach((L) => { L.x = W(L.mx); L.z = WZ(L.mz); });

// route geometry helpers: arc-length table, nearest point, point at distance
const segs = [];
let routeLen = 0;
for (let i = 0; i < route.length - 1; i++) { const [ax, az] = route[i], [bx, bz] = route[i + 1]; segs.push([ax, az, bx, bz, routeLen]); routeLen += Math.hypot(bx - ax, bz - az); }
function onRoute(x, z) { // nearest point on the route: distance, signed side, distance along
  let best = { d: 1e9, side: 1, along: 0, nx: 0, nz: 0 };
  for (const [ax, az, bx, bz, cum] of segs) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    let t = L2 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0; t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d) { const cr = dx * (z - az) - dz * (x - ax); best = { d, side: cr >= 0 ? 1 : -1, along: cum + Math.sqrt(L2) * t, nx: px, nz: pz }; }
  }
  return best;
}
function routeAt(along) { // position + unit tangent at arc distance
  const a = Math.max(0, Math.min(routeLen - 1e-6, along));
  for (const [ax, az, bx, bz, cum] of segs) {
    const len = Math.hypot(bx - ax, bz - az);
    if (a <= cum + len) { const t = (a - cum) / len; return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / len, tz: (bz - az) / len }; }
  }
  const [ax, az, bx, bz] = segs[segs.length - 1]; const len = Math.hypot(bx - ax, bz - az);
  return { x: bx, z: bz, tx: (bx - ax) / len, tz: (bz - az) / len };
}

// landmarks move to the roadside for the ride: same pass order, same side of the road, standing on the sidewalk line
for (const L of landmarks) {
  const r = onRoute(L.x, L.z);
  L.along = r.along; L.side = r.side;
  const p = routeAt(r.along);
  const px = -p.tz, pz = p.tx;                       // left-of-travel unit perpendicular
  L.nx = p.x; L.nz = p.z;
  const off = L.kind === 'park' ? 9.0 : (r.side > 0 ? 8.0 : 6.8);   // camera-side pieces pass close: the foreground whoosh
  L.x = p.x + px * r.side * off; L.z = p.z + pz * r.side * off;
  L.yawFace = Math.atan2(px * r.side, pz * r.side);                 // every piece faces the camera side, like a stage flat
}

// world bounds from the baked extents
const bx0 = minx * S - (spanM * S) * 0.08, bx1 = maxx * S + (spanM * S) * 0.08;
const bz0 = minz * S - (spanM * S) * 0.08, bz1 = maxz * S + (spanM * S) * 0.08;
const inB = (x, z, m = 0) => x > bx0 - m && x < bx1 + m && z > bz0 - m && z < bz1 + m;
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const roads = [];
for (const r of data.roads) {
  const pts = r.pts.map(([x, z]) => [W(x), WZ(z)]);
  if (!pts.some(([x, z]) => inB(x, z))) continue;
  roads.push({ cls: r.cls, major: MAJOR.has(r.cls), pts });
}
const roadSegs = [];   // keep-out / gap logic uses the major streets only
for (const r of roads) if (r.major) for (let i = 0; i < r.pts.length - 1; i++) roadSegs.push([...r.pts[i], ...r.pts[i + 1]]);
const distRoad = (x, z) => {
  let m = 1e9;
  for (const [ax, az, bx, bz] of roadSegs) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    let t = L2 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0; t = Math.max(0, Math.min(1, t));
    m = Math.min(m, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return m;
};
const inPoly = (x, z, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const parks = data.parks.map((r) => r.map(([x, z]) => [W(x), WZ(z)])).filter((r) => r.length > 2 && r.some(([x, z]) => inB(x, z, 2)));
const water = data.water.map((r) => r.map(([x, z]) => [W(x), WZ(z)])).filter((r) => r.length > 2 && r.some(([x, z]) => inB(x, z, 2)));
const inPark = (x, z) => parks.some((r) => inPoly(x, z, r));
const inWater = (x, z) => water.some((r) => inPoly(x, z, r));

// ---- harness -----------------------------------------------------------------------------------------------------
const gw = bx1 - bx0, gd = bz1 - bz0;
const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
const startS = route[0];
const dist = 15;                                   // the ride camera works close; print resolution scales off this
const H = createHarness({
  ground: C.ground,
  bounds: { x0: bx0, x1: bx1, z0: bz0, z1: bz1 },
  view: { pitch: 16, dist, target: [startS[0], 1, startS[1]], yaw: 0, fov: 38 },
  light: { shadowExtent: 60, distance: 90, mapSize: Q.has('capture') ? 2048 : 4096 },
  lens: { hazeStart: 12, hazeEnd: 46, hazeAmount: 0.32, taps: Q.has('capture') ? 20 : 40 },
  subject: [startS[0], startS[1]],
  crossTurn: 24,
});
const popup = H.popup;
let seedN = 7;
const rnd = P2.rng(20261128);

// ---- the printed ground: a paper street map ----------------------------------------------------------------------
stat('printing the map');
const ROAD_W = { motorway: 2.6, trunk: 2.6, primary: 2.2, secondary: 1.8, tertiary: 1.4, residential: 1.0, unclassified: 1.0, living_street: 0.9, pedestrian: 1.1 };
H.printGround(({ g, ppu, X, Z, rnd: grind, washes, torn }) => {
  washes(['#dcccA6', '#dcc9a0', '#e0d2ae', '#d8caa4', '#e4d8b8']);
  for (const ring of parks) { torn(ring, C.park); torn(ring.map(([x, z]) => [x * 0.995 + cx * 0.005, z * 0.995 + cz * 0.005]), P2.rgba(C.parkD, 0.4), 'rgba(0,0,0,0)'); }
  for (const ring of water) torn(ring, C.water);
  // roads: the minor streets as faint map ink, the major ones as pale strips with an ink edge
  for (const r of roads) {
    if (r.major) continue;
    g.strokeStyle = P2.rgba(C.roadInk, 0.35); g.lineWidth = 0.3 * ppu; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); r.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke();
  }
  for (const r of roads) {
    if (!r.major) continue;
    const w = (ROAD_W[r.cls] || 1.4) * ppu;
    g.strokeStyle = P2.rgba(C.road, 0.95); g.lineWidth = w;
    g.beginPath(); r.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke();
    g.strokeStyle = P2.rgba(C.roadInk, 0.55); g.lineWidth = 0.09 * ppu; g.stroke();
  }
  // the walked corridor: a pale sidewalk band, then the torn cream strip, the red ribbon, the cream dashed centre
  const path = () => { g.beginPath(); route.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); };
  g.strokeStyle = P2.rgba(C.corridor, 0.6); g.lineWidth = 9.5 * ppu; g.lineCap = 'round'; g.lineJoin = 'round'; path(); g.stroke();
  g.strokeStyle = C.routeEdge; g.lineWidth = 3.6 * ppu; path(); g.stroke();
  g.strokeStyle = P2.rgba(C.route, 0.92); g.lineWidth = 2.9 * ppu; path(); g.stroke();
  g.strokeStyle = P2.rgba(C.cream, 0.85); g.lineWidth = 0.22 * ppu; g.setLineDash([0.85 * ppu, 0.7 * ppu]); path(); g.stroke(); g.setLineDash([]);
});

// ---- piece printers -----------------------------------------------------------------------------------------------
stat('folding paper');
const stonePrint = (col) => (P) => { P.fill(col); P.marks('brick', { color: P2.shade(col, -0.3), alpha: 0.4, size: 0.07 }); P.innerShade(P2.shade(col, -0.55), { alpha: 0.35, blurPx: 8 }); };
const bannerPrint = (text, bg, fg, mode = 'none') => (P) => {
  P.fill(bg);
  P.draw((g2, { box }) => {
    g2.fillStyle = fg; g2.font = `bold ${(box.h * 0.52).toFixed(2)}px Georgia, serif`; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.save(); g2.translate(box.x0 + box.w / 2, box.y0 + box.h * 0.55);   // gate flags face the ride with their 180-rotated lid: pre-compensate
    if (mode === 'rot') g2.rotate(Math.PI); else if (mode === 'flipY') g2.scale(1, -1); else if (mode === 'flipX') g2.scale(-1, 1);
    g2.fillText(text, 0, 0); g2.restore();
  });
  P.innerShade(P2.shade(bg, -0.5), { alpha: 0.3, blurPx: 6 });
};
const rect = (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
const prism = (fp, h, paints, o = {}) => prismFold(fp, { h, roof: 'flat', paper: H.paper, seed: seedN += 13, center: true, print: { pxPerUnit: 26, ...o.print }, paints, ...o });

// a facade sheet: one 9x12 print per colour family with windows on a fixed unit grid; stage-flat cards are cut from
// it with no second print (UVs stay in sheet units, so any cut keeps the grid)
const SHEET_W = 9, SHEET_H = 12;
const sheetPrint = (fam) => (P) => {
  P.fill(fam.wall);
  P.draw((g2, { box }) => {
    const u = box.w / SHEET_W;   // px per shape unit
    const win = (ux, vy, uw, vh, col) => { g2.fillStyle = col; g2.fillRect(box.x0 + ux * u, box.y0 + vy * u, uw * u, vh * u); };
    for (let f = 0; f < 7; f++) {
      const vy = 1.1 + f * 1.6;
      for (let k = 0; k < 5; k++) {
        const ux = 0.9 + k * 1.7;
        win(ux - 0.08, vy - 0.08, 1.06, 1.12, P2.rgba(C.cream, 0.5));          // pale frame
        win(ux, vy, 0.9, 0.96, P2.rgba(fam.win, 0.92));                        // the window
        win(ux, vy + 0.42, 0.9, 0.12, P2.rgba(P2.shade(fam.win, -0.4), 0.5));  // sash
      }
    }
    win(0, 0, SHEET_W, 0.55, P2.rgba(P2.shade(fam.wall, -0.35), 0.9));          // the shopfront band
    win(3.9, 0, 1.2, 0.55, P2.rgba(C.ink, 0.65));                               // a door
  });
  P.marks('dot', { color: P2.shade(fam.wall, -0.4), alpha: 0.2, size: 0.05 });
  P.innerShade(P2.shade(fam.wall, -0.6), { alpha: 0.32, blurPx: 9 });
};
const facadeSheets = C.fams.slice(0, 4).map((fam) => {
  const m = makeCard([[0, 0], [SHEET_W, 0], [SHEET_W, SHEET_H], [0, SHEET_H]], { paint: sheetPrint(fam), paper: H.paper, seed: seedN += 11, pxPerUnit: 34, folds: [] });
  return m.material;
});
function facadeCut(mats, w, h, xoff, yoff, style = 'flat') {  // cut a w x h card from a printed sheet, no new print
  let pts = [[xoff, yoff], [xoff + w, yoff]];
  if (style === 'step') {   // a stepped parapet, like a setback roofline
    const s = Math.min(1.0, h * 0.18), e = w * 0.2;
    pts.push([xoff + w, yoff + h - s], [xoff + w - e, yoff + h - s], [xoff + w - e, yoff + h], [xoff + e, yoff + h], [xoff + e, yoff + h - s], [xoff, yoff + h - s]);
  } else if (style === 'peak') {   // a gabled top, like the little tiled-roof houses in the reference
    pts.push([xoff + w, yoff + h * 0.7], [xoff + w / 2, yoff + h], [xoff, yoff + h * 0.7]);
  } else pts.push([xoff + w, yoff + h], [xoff, yoff + h]);
  pts.push([xoff, yoff]);
  const m = makeCard(pts, { materials: mats });
  m.geometry.translate(-(xoff + w / 2), -yoff, 0);
  return m;
}

const tankOutline = (w, h) => [[-w * 0.3, 0], [w * 0.3, 0], [w * 0.34, h * 0.16], [w * 0.42, h * 0.2], [w * 0.42, h * 0.72], [w * 0.3, h * 0.8], [0, h], [-w * 0.3, h * 0.8], [-w * 0.42, h * 0.72], [-w * 0.42, h * 0.2], [-w * 0.34, h * 0.16]];
const tankPaint = (P) => {
  P.fill('#8a6a48');
  P.draw((g2, { box }) => {
    g2.strokeStyle = P2.rgba('#5d452c', 0.7); g2.lineWidth = box.w * 0.012;
    for (let k = 1; k < 6; k++) { g2.beginPath(); g2.moveTo(box.x0 + box.w * k / 6, box.y0 + box.h * 0.2); g2.lineTo(box.x0 + box.w * k / 6, box.y0 + box.h * 0.78); g2.stroke(); }   // the staves
    g2.strokeStyle = P2.rgba('#3f2e1c', 0.8); g2.lineWidth = box.w * 0.02;
    for (const fy of [0.3, 0.62]) { g2.beginPath(); g2.moveTo(box.x0 + box.w * 0.08, box.y0 + box.h * fy); g2.lineTo(box.x0 + box.w * 0.92, box.y0 + box.h * fy); g2.stroke(); }   // the hoops
    g2.fillStyle = '#6b4f33'; g2.beginPath();   // the cone cap
    g2.moveTo(box.x0 + box.w * 0.2, box.y0 + box.h * 0.8); g2.lineTo(box.x0 + box.w / 2, box.y0 + box.h); g2.lineTo(box.x0 + box.w * 0.8, box.y0 + box.h * 0.8); g2.closePath(); g2.fill();
  });
  P.marks('dot', { color: '#5d452c', alpha: 0.25, size: 0.05 });
  P.innerShade('#3f2e1c', { alpha: 0.35, blurPx: 6 });
};

// ---- the stage-flat city along the route corridor -------------------------------------------------------------------
const keepOut = landmarks.map((L) => [L.x, L.z, L.kind === 'park' ? 13 : 7.5]);
function nearKeep(x, z) { return keepOut.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr); }
stat('raising the city');
{
  const stepU = 5.6;
  for (let a = 2; a < routeLen - 2; a += stepU * (0.85 + rnd() * 0.3)) {
    const p = routeAt(a);
    const px = -p.tz, pz = p.tx;
    const frac = a / routeLen;                          // SoHo low-rise grows toward Midtown
    for (const side of [-1, 1]) {
      const rows = side === 1 ? [4.6] : [-5.6, -10.6];  // a low shelf on the camera side, full streets on the far side
  const low = side === 1;
      for (const off of rows) {
        if (rnd() < (low ? 0.38 : 0.16)) continue;               // gaps, like missing teeth in the cardboard
        const x = p.x + px * off + (rnd() - 0.5) * 0.7, z = p.z + pz * off + (rnd() - 0.5) * 0.7;
        if (nearKeep(x, z) || inPark(x, z) || inWater(x, z)) continue;
        if (distRoad(x, z) < 1.1 && rnd() < 0.7) continue;   // a cross street opens a gap
        const w = low ? 2.6 + rnd() * 1.8 : 4.2 + rnd() * 3.4;
        const h = low ? 1.8 + rnd() * 1.0 : Math.min(11.5, 5.5 + frac * 5 + rnd() * 2.2);
        const mats = facadeSheets[Math.floor(rnd() * facadeSheets.length)];
        const style = low ? (rnd() < 0.45 ? 'peak' : rnd() < 0.5 ? 'step' : 'flat') : (rnd() < 0.35 ? 'step' : 'flat');
        const card = facadeCut(mats, Math.min(w, SHEET_W - 0.5), Math.min(h, SHEET_H - 0.3), rnd() * (SHEET_W - Math.min(w, SHEET_W - 0.5)), 0, style);
        const yaw = Math.atan2(px, pz);                         // every flat faces the camera side, theatre-style
        const grp = new THREE.Group(); grp.add(card);
        let topH = h;
        if (!low && style !== 'peak' && rnd() < 0.32) {   // a rooftop water tank, the classic NYC silhouette
          const tw = 1.1 + rnd() * 0.4, th = 1.3 + rnd() * 0.4;
          const tank = makeCard(tankOutline(tw, th), { paint: tankPaint, paper: H.paper, seed: seedN += 3, pxPerUnit: 46, folds: [] });
          tank.position.set((rnd() - 0.5) * w * 0.4, Math.min(h, SHEET_H - 0.3) - (style === 'step' ? 0 : 0), 0);
          grp.add(tank); topH = h + th * 0.9;
        }
        popup(null, null, { node: grp, height: topH, x, z, yaw, order: 1 + a / 9 });
      }
    }
  }
}

// ---- trees: flat cutouts with scalloped canopies ------------------------------------------------------------------
const treeOutline = (w, h) => { const p = [[-w * 0.06, 0], [w * 0.06, 0], [w * 0.06, h * 0.3]]; for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; p.push([Math.cos(a) * w / 2 * (1 + 0.08 * Math.sin(a * 5 + 1)), h * 0.3 + Math.sin(a) * h * 0.7 * (1 + 0.06 * Math.sin(a * 7))]); } p.push([-w * 0.06, h * 0.3]); return p; };
const treePaint = (leaf) => (P) => { P.gradient(P2.shade(leaf, 0.12), P2.shade(leaf, -0.18), 0.6); P.marks('dot', { color: P2.shade(leaf, -0.4), alpha: 0.5, size: 0.06 }); P.marks('dot', { color: P2.shade(leaf, 0.3), alpha: 0.5, size: 0.05 }); P.innerShade(P2.shade(leaf, -0.6), { alpha: 0.35, blurPx: 7 }); };
function tree(x, z, scale = 1, order = 3) {
  const leaf = ['#86a35e', '#95ab60', '#7b9a5f'][Math.floor(rnd() * 3)];
  const h = (2.6 + rnd() * 1.2) * scale, w = h * 0.86;
  const r = onRoute(x, z), p = routeAt(r.along);
  popup(treeOutline(w, h), treePaint(leaf), { x, z, yaw: Math.atan2(-p.tz, p.tx), sway: 0.6, order });   // a single cutout, facing the camera side
}
for (const ring of parks) {
  let area = 0, px = 0, pz = 0;
  for (let i = 0; i < ring.length; i++) { const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length]; area += x1 * z2 - x2 * z1; px += ring[i][0]; pz += ring[i][1]; }
  area = Math.abs(area / 2); px /= ring.length; pz /= ring.length;
  const n = Math.min(12, Math.max(3, Math.round(area / 22)));
  for (let k = 0, tries = 0; k < n && tries < 60; tries++) {
    const x = px + (rnd() - 0.5) * Math.sqrt(area) * 1.6, z = pz + (rnd() - 0.5) * Math.sqrt(area) * 1.6;
    if (!inPoly(x, z, ring) || onRoute(x, z).d < 3.4) continue;
    k++; tree(x, z);
  }
}
// street trees along the corridor
for (let a = 4; a < routeLen - 4; a += 8 + rnd() * 4) {
  if (rnd() < 0.6) continue;
  const p = routeAt(a); const px = -p.tz, pz = p.tx; const side = rnd() < 0.5 ? 1 : -1;
  const x = p.x + px * side * 4.1, z = p.z + pz * side * 4.1;
  if (nearKeep(x, z) || inPark(x, z) || inWater(x, z)) continue;
  tree(x, z, 0.55, 1 + a / 9);
}

// ---- little paper people on the sidewalks --------------------------------------------------------------------------
const personOutline = () => {
  const p = [[-0.17, 0], [0.17, 0], [0.13, 0.52]];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; p.push([Math.cos(a) * 0.16, 0.62 + Math.sin(a) * 0.17]); }
  p.push([-0.13, 0.52]);
  return p;
};
const PERSON_COLS = ['#b03a2e', '#2e8079', '#d9a03a', '#4a5f8a', '#7d9a58'];
const personSheets = PERSON_COLS.map((col) => {
  const m = makeCard(personOutline(), {
    paint: (P) => { P.draw((g2, { box }) => {
      const u = box.w / 0.34;
      g2.fillStyle = col; g2.fillRect(box.x0, box.y0, box.w, 0.62 * u);                       // the coat
      g2.fillStyle = '#e8b98f'; g2.beginPath(); g2.arc(box.x0 + box.w / 2, box.y0 + 0.70 * u, 0.15 * u, 0, Math.PI * 2); g2.fill();  // the head
      g2.fillStyle = P2.rgba(C.ink, 0.8); g2.fillRect(box.x0 + box.w / 2 - 0.14 * u, box.y0 + 0.78 * u, 0.28 * u, 0.06 * u);   // hair
    }); },
    paper: H.paper, seed: seedN += 3, pxPerUnit: 90, folds: [],
  });
  return m.material;
});
const POUT = personOutline();
for (let a = 5; a < routeLen - 4; a += 6.5 + rnd() * 5) {
  if (rnd() < 0.4) continue;
  const p = routeAt(a); const px = -p.tz, pz = p.tx; const side = rnd() < 0.5 ? 1 : -1;
  const x = p.x + px * side * (3.6 + rnd() * 0.9), z = p.z + pz * side * (3.6 + rnd() * 0.9);
  if (nearKeep(x, z) || inPark(x, z) || inWater(x, z)) continue;
  const mats = personSheets[Math.floor(rnd() * personSheets.length)];
  const card = makeCard(POUT, { materials: mats });
  const g = new THREE.Group(); g.add(card);
  const s = 1.05 + rnd() * 0.25; g.scale.setScalar(s);
  popup(null, null, { node: g, height: 0.95 * s, x, z, yaw: rnd() * Math.PI * 2, order: 1 + a / 9 });
}

// ---- rooftop water tanks + lamp posts: the small shaped pieces that sell the street ----------------------------------------------------------
function lampPost(x, z, yaw, order) {
  const g = new THREE.Group();
  const pole = prism([[ -0.05, -0.05], [0.05, -0.05], [0.05, 0.05], [-0.05, 0.05]], 1.85, { wall: (P) => P.fill('#2c2620'), roof: (P) => P.fill('#2c2620') });
  const arm = prism([[ -0.04, -0.04], [0.04, -0.04], [0.04, 0.04], [-0.04, 0.04]], 0.5, { wall: (P) => P.fill('#2c2620'), roof: (P) => P.fill('#2c2620') });
  arm.rotation.z = Math.PI / 2; arm.position.set(0.25, 1.85, 0);
  const head = makeCard([[-0.14, 0], [0.14, 0], [0.18, 0.09], [0.11, 0.2], [-0.11, 0.2], [-0.18, 0.09]], {
    paint: (P) => { P.fill('#f2d488'); P.draw((g2, { box }) => { g2.fillStyle = P2.rgba('#2c2620', 0.9); g2.fillRect(box.x0, box.y0 + box.h * 0.78, box.w, box.h * 0.22); }); P.innerShade('#c9a44a', { alpha: 0.45, blurPx: 4 }); },
    paper: H.paper, seed: seedN += 3, pxPerUnit: 60, folds: [],
  });
  head.position.set(0.5, 1.62, 0);   // hangs from the arm's end
  g.add(pole, arm, head);
  popup(null, null, { node: g, height: 2.05, x, z, yaw, order });
}
for (let a = 5, side = 1; a < routeLen - 3; a += 7.5 + rnd() * 2.5, side = -side) {
  const p = routeAt(a); const px = -p.tz, pz = p.tx;
  const x = p.x + px * side * 3.35, z = p.z + pz * side * 3.35;
  if (nearKeep(x, z) || inPark(x, z) || inWater(x, z)) continue;
  lampPost(x, z, Math.atan2(px * side, pz * side) + Math.PI, 1 + a / 9);   // the lamp leans over the road
}

// ---- the landmarks: hand-built paper pieces, in pass order ----------------------------------------------------------
stat('raising the landmarks');
const orderOf = (L, k = 0) => 2 + L.along / 10 + k * 0.3;
function flagCard(text, w, h, bg, fg, mode) { return makeCard(rect(w, h), { paint: bannerPrint(text, bg, fg, mode), paper: H.paper, seed: seedN += 7, pxPerUnit: 60, folds: [] }); }
function banner(L, y) {   // a small printed flag on a pole, naming the place
  const g = new THREE.Group();
  const pole = prism([[ -0.07, -0.07], [0.07, -0.07], [0.07, 0.07], [-0.07, 0.07]], y, { wall: (P) => P.fill(C.ink), roof: (P) => P.fill(C.ink) });
  const flag = flagCard(L.banner || L.name.toUpperCase().slice(0, 14), Math.max(2.6, (L.banner || L.name).length * 0.34), 0.95, C.cream, C.ink, 'flipY');
  flag.position.set(0, y - 0.9, 0.09);
  g.add(pole, flag);
  return g;
}
function place(L, node, height, { dy = 0 } = {}) {
  const g = new THREE.Group();
  node.position.y = dy; g.add(node);
  const b = L.banner ? banner(L, height + 2.2) : null;
  if (b) { b.position.set(0, 0, 0); g.add(b); }
  const yaw = L.yawFace ?? Math.atan2(L.nx - L.x, L.nz - L.z);    // face the camera, like a stage flat
  (window.__looks = window.__looks || []).push({ x: L.x, z: L.z, yaw, kind: L.kind, h: height });
  popup(null, null, { node: g, height: height + (b ? 2.2 : 0), x: L.x, z: L.z, yaw, order: orderOf(L) });
}
const stoneP = { wall: stonePrint(C.stone), roof: stonePrint(P2.shade(C.stone, -0.15)) };
const facadePrint = (fam, tall) => (P) => {
  P.fill(fam.wall);
  P.draw((g2, { box }) => {
    const cols = 3, rows = tall ? 6 : 3;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      g2.fillStyle = P2.rgba(fam.win, 0.9);
      g2.fillRect(box.x0 + box.w * (0.16 + c * 0.26), box.y0 + box.h * (0.14 + r * (0.78 / rows)), box.w * 0.15, box.h * (0.4 / rows));
    }
  });
  P.innerShade(P2.shade(fam.wall, -0.55), { alpha: 0.35, blurPx: 8 });
};
const roofPrint = (fam) => (P) => { P.fill(P2.shade(fam.wall, -0.3)); P.marks('stripe', { color: P2.shade(fam.wall, -0.5), alpha: 0.35, size: 0.09 }); };

const BUILDERS = {
  flatiron(L) {
    // the wedge, cut as a flat silhouette with a printed limestone facade: the prow faces the road
    const fp = [[-5.2, 0], [5.2, 0], [5.2, 9.5], [4.2, 11.2], [-4.4, 11.2], [-5.2, 9.6]];
    const card = makeCard(fp, {
      paint: (P) => {
        P.fill('#e3d7bd');
        P.draw((g2, { box }) => {
          const u = box.w / 10.4;
          for (let f = 0; f < 9; f++) for (let k = 0; k < 8; k++) {
            g2.fillStyle = 'rgba(90,70,50,0.75)';
            g2.fillRect(box.x0 + (0.8 + k * 1.15) * u, box.y0 + (0.9 + f * 1.12) * u, 0.62 * u, 0.72 * u);
          }
          g2.fillStyle = P2.rgba(P2.shade('#e3d7bd', -0.4), 0.8);
          for (const vy of [2.6, 6.8]) g2.fillRect(box.x0, box.y0 + vy * u, box.w, 0.18 * u);   // the cornice lines
        });
        P.marks('brick', { color: P2.shade('#e3d7bd', -0.25), alpha: 0.25, size: 0.06 });
        P.innerShade(P2.shade('#e3d7bd', -0.6), { alpha: 0.35, blurPx: 9 });
      },
      paper: H.paper, seed: seedN += 5, pxPerUnit: 34, folds: [],
    });
    const g = new THREE.Group(); g.add(card);
    return { node: g, height: 11.2 };
  },
  arch(L) {
    // a stone card with the arch cut through it
    const hole = [];
    for (let i = 0; i <= 16; i++) { const a = Math.PI - (i / 16) * Math.PI; hole.push([Math.cos(a) * 1.9, 3.1 + Math.sin(a) * 1.9]); }
    const archHole = new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y)));
    const shapePts = [[-3.4, 0], [3.4, 0], [3.4, 5.6], [2.6, 6.9], [-2.6, 6.9], [-3.4, 5.6]];
    const card = makeCard(shapePts, {
      paint: (P) => { stonePrint(C.stone)(P); P.draw((g2, { box }) => {
        const u = box.w / 6.8;
        g2.fillStyle = P2.rgba(P2.shade(C.stone, -0.45), 0.7);
        g2.fillRect(box.x0, box.y0 + 5.4 * u, box.w, 0.2 * u);                                   // the lintel line
        for (const sx of [-2.6, 2.6]) g2.fillRect(box.x0 + box.w / 2 + sx * u - 0.5 * u, box.y0 + 0.2 * u, 1.0 * u, 0.5 * u);  // plinths
      }); },
      paper: H.paper, seed: seedN += 5, pxPerUnit: 40, folds: [], holes: [hole],
    });
    const g = new THREE.Group(); g.add(card);
    return { node: g, height: 6.9 };
  },
  billboard(L) {
    const g = new THREE.Group();
    for (const sd of [-1, 1]) { const p = prism([[ -0.16, -0.16], [0.16, -0.16], [0.16, 0.16], [-0.16, 0.16]], 6.2, { wall: (P) => P.fill('#6b5138'), roof: (P) => P.fill('#6b5138') }); p.position.x = sd * 2.5; g.add(p); }
    const panel = prism([[ -3.4, -0.25], [3.4, -0.25], [3.4, 0.25], [-3.4, 0.25]], 3.8, {
      wall: (P) => {
        P.fill(C.cream);
        P.draw((g2, { box }) => {
          g2.save(); g2.translate(box.x0 + box.w / 2, box.y0 + box.h / 2); g2.scale(1, -1); g2.translate(-(box.x0 + box.w / 2), -(box.y0 + box.h / 2));   // prism walls render flipped vertically
          g2.fillStyle = C.route; g2.font = `bold ${Math.round(box.h * 0.44)}px Georgia, serif`; g2.textAlign = 'center'; g2.textBaseline = 'middle';
          g2.fillText('SOHO', box.x0 + box.w / 2, box.y0 + box.h * 0.42);
          g2.fillStyle = '#2e8079'; g2.fillRect(box.x0 + box.w * 0.18, box.y0 + box.h * 0.72, box.w * 0.64, box.h * 0.1);
          g2.restore();
        });
        P.marks('dot', { color: '#8a6f52', alpha: 0.18, size: 0.05 });
        P.innerShade('#3a2010', { alpha: 0.3, blurPx: 8 });
      },
      roof: (P) => P.fill('#6b5138'),
    });
    panel.position.y = 6.0; g.add(panel);
    return { node: g, height: 9.8 };
  },
  cafe(L) {
    const g = new THREE.Group();
    const fam = { wall: '#9a4f3a', win: '#f3e6c8' };
    g.add(prism([[ -1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]], 3.4, {
      wall: (P) => { facadePrint(fam, false)(P); P.draw((g2, { box }) => {
        g2.save(); g2.translate(box.x0 + box.w / 2, box.y0 + box.h / 2); g2.scale(1, -1); g2.translate(-(box.x0 + box.w / 2), -(box.y0 + box.h / 2));   // prism walls render flipped vertically (same as billboard)
        g2.fillStyle = '#2f4a38'; g2.fillRect(box.x0 + box.w * 0.08, box.y0 + box.h * 0.21, box.w * 0.84, box.h * 0.13);   // flipY: 0.21 here lands at 0.66-0.79 on the wall
        g2.fillStyle = C.gold; g2.font = `bold ${(box.h * 0.1).toFixed(2)}px Georgia, serif`; g2.textAlign = 'center'; g2.textBaseline = 'middle';   // font px is in shape units; no Math.round (rounds to 0)
        g2.fillText('FANELLI', box.x0 + box.w / 2, box.y0 + box.h * 0.275);
        g2.restore();
      }); },
      roof: roofPrint(fam),
    }, { print: { pxPerUnit: 64 } }));
    const awn = prism([[ -1.5, -0.45], [1.5, -0.45], [1.5, 0.45], [-1.5, 0.45]], 0.16, {
      wall: (P) => { P.fill('#b03a2e'); P.marks('stripe', { color: C.cream, alpha: 0.75, size: 0.3, width: 2.4 }); },
      roof: (P) => { P.fill('#b03a2e'); P.marks('stripe', { color: C.cream, alpha: 0.75, size: 0.3, width: 2.4 }); },
    });
    awn.position.set(0, 1.75, 1.9); g.add(awn);
    return { node: g, height: 3.4 };
  },
  museum(L) {
    const g = new THREE.Group();
    const fam = { wall: '#e8a0b4', win: '#f6ead2' };
    g.add(prism([[ -1.9, -1.9], [1.9, -1.9], [1.9, 1.9], [-1.9, 1.9]], 3.8, {
      wall: (P) => { facadePrint(fam, false)(P); P.marks('dot', { color: '#c8452d', alpha: 0.6, size: 0.08 }); P.marks('dot', { color: '#2e8079', alpha: 0.5, size: 0.07 }); },
      roof: (P) => { P.fill('#f0bcc8'); P.marks('dot', { color: '#c8452d', alpha: 0.55, size: 0.1 }); },
    }));
    const cone = makeCard([[0, 2.2], [-0.9, 0], [0.9, 0]], { paint: (P) => { P.fill('#d9a03a'); P.draw((g2, { box }) => { g2.fillStyle = '#f0bcc8'; g2.beginPath(); g2.arc(box.x0 + box.w / 2, box.y0 + 2, box.w * 0.52, Math.PI, 0); g2.fill(); }); }, paper: H.paper, seed: seedN += 5, folds: ['bottom'] });
    cone.position.y = 3.8; g.add(cone);
    return { node: g, height: 6 };
  },
  singer(L) {
    const g = new THREE.Group();
    const fam = { wall: '#8fa39a', win: '#f3e6c8' };
    g.add(prism([[ -1.5, -1.8], [1.5, -1.8], [1.5, 1.8], [-1.5, 1.8]], 6.6, {
      wall: (P) => { facadePrint(fam, true)(P); P.draw((g2, { box }) => { g2.strokeStyle = P2.rgba(C.cream, 0.6); g2.lineWidth = 2; for (const fx of [0.25, 0.5, 0.75]) { g2.beginPath(); g2.moveTo(box.x0 + box.w * fx, box.y0 + box.h * 0.1); g2.lineTo(box.x0 + box.w * fx, box.y0 + box.h * 0.9); g2.stroke(); } }); },
      roof: roofPrint(fam),
    }));
    return { node: g, height: 6.6 };
  },
  castiron(L) {
    const g = new THREE.Group();
    const fam = { wall: '#4f6a5a', win: '#e8dcc0' };
    g.add(prism([[ -1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]], 5.2, {
      wall: (P) => { facadePrint(fam, true)(P); P.marks('stripe', { color: P2.shade('#4f6a5a', 0.25), alpha: 0.5, size: 0.06, angle: Math.PI / 2 }); },
      roof: roofPrint(fam),
    }));
    return { node: g, height: 5.2 };
  },
  flagstaff(L) {
    const g = new THREE.Group();
    g.add(prism([[ -0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]], 0.7, stoneP));
    const pole = prism([[ -0.08, -0.08], [0.08, -0.08], [0.08, 0.08], [-0.08, 0.08]], 7.2, { wall: (P) => P.fill('#8a6f52'), roof: (P) => P.fill('#8a6f52') });
    pole.position.y = 0.7; g.add(pole);
    const star = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.24 : 0.6; star.push([Math.cos(a) * r, 0.75 + Math.sin(a) * r]); }
    const st = makeCard(star, { paint: (P) => { P.fill(C.gold); P.marks('dot', { color: P2.shade(C.gold, -0.4), alpha: 0.4, size: 0.1 }); }, paper: H.paper, seed: seedN += 3, folds: [] });
    st.position.y = 7.6; g.add(st);
    return { node: g, height: 8.6 };
  },
  park(L) {
    // the green is printed on the ground; the piece is a small fountain and a ring of trees
    const g = new THREE.Group();
    const basin = prism([[ -1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]], 0.5, {
      wall: stonePrint(C.stone).wall, roof: (P) => { P.fill('#7fb3a8'); P.marks('dot', { color: '#f6ead2', alpha: 0.5, size: 0.08 }); },
    });
    g.add(basin);
    const jet = prism([[ -0.14, -0.14], [0.14, -0.14], [0.14, 0.14], [-0.14, 0.14]], 1.1, { wall: (P) => P.fill('#a8d0c8'), roof: (P) => P.fill('#f6ead2') });
    jet.position.y = 0.5; g.add(jet);
    return { node: g, height: 1.6 };
  },
};
for (const L of landmarks) {
  const b = BUILDERS[L.kind];
  if (!b) continue;
  const { node, height } = b(L);
  place(L, node, height);
  if (L.kind === 'park') { for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + rnd(); tree(L.x + Math.cos(a) * (3.4 + rnd() * 1.6), L.z + Math.sin(a) * (3.4 + rnd() * 1.6), 1.15, orderOf(L)); } }
}

// ---- the start and end gates -----------------------------------------------------------------------------------------
function gate(at, name) {
  const [ex, ez] = at === route[0] ? route[1] : route[route.length - 2];
  const ang = Math.atan2(at[0] - ex, at[1] - ez);         // the gate spans the road, facing outward
  const g = new THREE.Group();
  for (const sd of [-1, 1]) { const p = prism([[ -0.18, -0.18], [0.18, -0.18], [0.18, 0.18], [-0.18, 0.18]], 4.6, { wall: (P) => P.fill(C.ink), roof: (P) => P.fill(C.ink) }); p.position.x = sd * 2.6; g.add(p); }
  const start = at === route[0];
  const f1 = flagCard(name, 5.2, 1.4, C.route, C.cream, 'flipY');   // both gate lids render flipped vertically for the ride camera
  f1.position.set(0, 3.2, 0.06);
  (window.__gates = window.__gates || []).push({ x: at[0], z: at[1], ang, start });
  g.add(f1);
  popup(null, null, { node: g, height: 5.2, x: at[0], z: at[1], yaw: ang, order: at === route[0] ? 0.5 : routeLen / 9 });
}
gate(route[0], DIR === 'forward' ? 'SOHO' : 'FLATIRON');
gate(route[route.length - 1], DIR === 'forward' ? 'FLATIRON' : 'SOHO');

// ---- the paper taxi and the ride camera -------------------------------------------------------------------------------
stat('starting the taxi');
const taxi = new THREE.Group();
{
  const taxiWall = (P) => {
    P.fill('#e8b83a');
    P.draw((g2, { box }) => {
      g2.fillStyle = P2.rgba(C.ink, 0.85);
      for (let k = 0; k < 8; k++) { if (k % 2) g2.fillRect(box.x0 + box.w * (k / 8), box.y0 + box.h * 0.52, box.w / 8, box.h * 0.12); }  // the checker band
      g2.fillStyle = P2.rgba(C.ink, 0.75);
      g2.beginPath(); g2.arc(box.x0 + box.w * 0.2, box.y0 + box.h * 0.97, box.h * 0.2, Math.PI, 0); g2.fill();                        // wheel arches
      g2.beginPath(); g2.arc(box.x0 + box.w * 0.8, box.y0 + box.h * 0.97, box.h * 0.2, Math.PI, 0); g2.fill();
    });
    P.marks('dot', { color: P2.shade('#e8b83a', -0.4), alpha: 0.25, size: 0.05 });
    P.innerShade(P2.shade('#e8b83a', -0.6), { alpha: 0.3, blurPx: 7 });
  };
  const body = prism([[ -0.85, -1.9], [0.85, -1.9], [0.85, 1.9], [-0.85, 1.9]], 1.05, { wall: taxiWall, roof: (P) => P.fill('#e8b83a') });
  taxi.add(body);
  const cab = prism([[ -0.75, -1.0], [0.75, -1.0], [0.75, 1.0], [-0.75, 1.0]], 0.8, {
    wall: (P) => { P.fill('#e8b83a'); P.draw((g2, { box }) => { g2.fillStyle = P2.rgba('#3a4a52', 0.9); g2.fillRect(box.x0 + box.w * 0.06, box.y0 + box.h * 0.2, box.w * 0.88, box.h * 0.6); }); },
    roof: (P) => P.fill('#e8b83a'),
  });
  cab.position.y = 1.05; taxi.add(cab);
  const sign = flagCard('TAXI', 0.85, 0.32, C.cream, C.ink, 'flipY');
  sign.position.y = 1.85; taxi.add(sign);
  H.scene.add(taxi);
}

const RIDE_T = 85;                                     // seconds for the full ride
const T0 = 0;
window.__rideS = Q.has('s') ? Number(Q.get('s')) : null;   // settable at runtime for frame captures
window.__ride = { RIDE_T };
H.setCameraController((time, dt, { camera, target, shadowAt }) => {
  const s = window.__rideS != null ? window.__rideS : ((((time + T0) / RIDE_T) % 1) + 1) % 1;
  const p = routeAt(s * routeLen);
  const px = -p.tz, pz = p.tx;                          // left of travel: the camera rides on this side
  taxi.position.set(p.x, 0.02 + Math.sin(time * 7 + s * 40) * 0.035, p.z);
  taxi.rotation.y = Math.atan2(p.tx, p.tz);
  taxi.rotation.z = Math.sin(time * 5.2) * 0.025;
  camera.position.set(p.x - p.tx * 6.5 + px * 12.5, 6.2 + Math.sin(time * 0.8) * 0.2, p.z - p.tz * 6.5 + pz * 12.5);
  const lx = p.x + p.tx * 4.0 - px * 2.5, lz = p.z + p.tz * 4.0 - pz * 2.5;
  camera.lookAt(lx, 1.2, lz);
  target.set(lx, 1.2, lz);
  if (typeof shadowAt === 'function') shadowAt(p.x, p.z);
});

// ---- UI --------------------------------------------------------------------------------------------------------------
const names = DIR === 'forward' ? ['SoHo', 'Flatiron'] : ['Flatiron', 'SoHo'];
document.getElementById('routelabel').innerHTML = `${names[0]} <b>&rarr;</b> ${names[1]} &middot; ${(data.lengthM / 1609).toFixed(1)} mi`;
document.getElementById('pinslabel').innerHTML = `<span class="dot">&#9679;</span> your pin: Fanelli Cafe`;
document.getElementById('flip').onclick = () => { location.search = `?dir=${DIR === 'forward' ? 'reverse' : 'forward'}`; };
document.getElementById('refold').onclick = () => window.__papercraft?.restart();

H.start();
stat('');
document.getElementById('loading').classList.add('done');
// capture fast path: settle the rise deterministically in one step instead of playing it in real time
if (Q.has('capture') && window.__papercraft) { window.__papercraft.restart(); window.__papercraft.step(3.2); }
