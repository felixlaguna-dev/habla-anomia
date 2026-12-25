#!/usr/bin/env node
// Generates src/lib/data/geo/geo-paths-world.ts and geo-paths-spain.ts from
// Natural Earth vector data (https://www.naturalearthdata.com — PUBLIC DOMAIN,
// no attribution required).
//
//   node scripts/generate-geo-maps.mjs
//
// Sources (downloaded once into scripts/.geo-cache/):
//   - ne_110m_admin_0_countries.geojson   (world countries)
//   - ne_10m_admin_1_states_provinces.geojson (Spanish provinces; the 10m set
//     is the only Natural Earth level that carries all 50 Spanish provinces
//     plus Ceuta and Melilla as separate units)
//
// World map decisions:
//   - Equirectangular projection (x = lon, y = -lat). A world SVG needs no
//     area-faithfulness, and equirect keeps the generator dependency-free.
//   - Latitude clamp [-60, 85]: turns Antarctica into the familiar bottom
//     sliver instead of a Mercator-distorted band.
//   - Europe and Asia must be independently highlightable, but Natural Earth
//     assigns ALL of Russia to "Europe" as one polygon. Instead of dissolving
//     continent groups (which would need a polygon-union library), the script
//     splits Russia into two regions ('rus-w' / 'rus-e') at the conventional
//     Europe/Asia boundary — Ural meridian 60°E down to the Caspian, then a
//     diagonal to the Bosphorus (26°E, 40.5°N), then south — and each
//     continent group lists its member country regions. The split is done by
//     clipping against convex pieces (Sutherland–Hodgman), because the
//     boundary's Caspian "elbow" makes each half non-convex as a whole; the
//     two halves are each tiled by convex pieces that share edges exactly.
//   - Russia keeps ONE question identity ('country-rus' highlights the
//     groups.rus pair) while continent highlights pick the right half.
//   - Named close-up views, one per continent but Antarctica, for figures too
//     small to show the whole world (see CONTINENT_WINDOWS).
//
// Spain map decisions:
//   - No close-up views: provinces are of similar size and the whole map stays
//     readable in a small tile, where the figure rings a small highlight.
//   - 52 regions keyed by their ISO 3166-2 suffix (ES-VI → 'vi').
//   - Canarias, Ceuta and Melilla are drawn as zoomed inset frames (the
//     Spanish-school-map convention) so tiny regions stay answerable; every
//     other province renders in the main frame.
//
// Simplification: Visvalingam–Whyatt effective-area simplification with a
// per-map threshold, then coordinate quantization (world: 1 decimal ≈ 11 km;
// Spain: 2 decimals ≈ 1.1 km). Target: < ~150 KB per generated module.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, 'scripts', '.geo-cache');
const OUT_DIR = path.join(ROOT, 'src', 'lib', 'data', 'geo');

const SOURCES = {
  world: {
    url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson',
    file: 'ne_110m_admin_0_countries.geojson',
  },
  spain: {
    url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson',
    file: 'ne_10m_admin_1_states_provinces.geojson',
  },
};

// ── Geometry primitives ────────────────────────────────────────────────

const area2 = (a, b, c) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

const ringArea = (ring) => {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
};

/**
 * Visvalingam–Whyatt: repeatedly remove the vertex whose triangle with its
 * neighbours has the smallest effective area, while that area is below
 * `threshold`. Recomputes fresh each round (O(n²)) — at these ring sizes the
 * simple loop beats a linked list and cannot leave stale areas behind.
 * Rings are treated as open (last point ≠ first); never drops below 4 points.
 */
function visvalingam(ring, threshold) {
  let pts = ring.slice();
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
    pts = pts.slice(0, -1);
  }
  while (pts.length > 4) {
    let minI = -1;
    let minA = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const next = pts[(i + 1) % pts.length];
      const a = Math.abs(area2(prev, pts[i], next)) / 2;
      if (a < minA) {
        minA = a;
        minI = i;
      }
    }
    if (minA >= threshold) break;
    pts.splice(minI, 1);
  }
  return pts;
}

const lerp = (a, b, t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];

/** Sutherland–Hodgman clip of a ring against a convex polygon. */
function clipRingConvex(ring, clip) {
  let output = ring;
  for (let i = 0; i < clip.length; i++) {
    if (output.length === 0) break;
    const A = clip[i];
    const B = clip[(i + 1) % clip.length];
    const input = output;
    output = [];
    for (let j = 0; j < input.length; j++) {
      const P = input[j];
      const Q = input[(j + 1) % input.length];
      const pin = area2(A, B, P) >= 0;
      const qin = area2(A, B, Q) >= 0;
      if (pin) output.push(P);
      if (pin !== qin) output.push(lerp(P, Q, area2(A, B, P) / (area2(A, B, P) - area2(A, B, Q))));
    }
  }
  return output;
}

/** Ring bbox in [minX, minY, maxX, maxY]. */
const bbox = (ring) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
};

/**
 * Split a ring at the antimeridian when consecutive vertices wrap (> 180°
 * apart in longitude) — otherwise SVG fills the wrap segment as one giant
 * polygon, painting a band across the whole map (Russia's far-east ring mixes
 * x=180 and x=−179 vertices). Each half closes on its own dateline edge.
 */
function splitAtDateline(ring) {
  const wraps = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    if (Math.abs(b[0] - a[0]) > 180) wraps.push(i);
  }
  if (wraps.length === 0) return [ring];

  // Cut the ring into open chains at each wrap, interpolating the crossing
  // point at ±180 on both sides.
  const chains = [];
  let chain = [ring[0]];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    if (Math.abs(b[0] - a[0]) > 180) {
      const t = (180 - a[0]) / (b[0] - a[0]);
      const y = a[1] + t * (b[1] - a[1]);
      const east = a[0] > 0 ? 180 : -180;
      const west = -east;
      chain.push([east, y]);
      chains.push(chain);
      chain = [[west, y]];
    } else if (i + 1 < ring.length) {
      chain.push(b);
    }
  }
  chains.push(chain);
  return chains.filter((c) => c.length >= 3);
}

/** Quantize + dedupe consecutive duplicates; drops rings that collapse. */
function quantize(ring, decimals) {
  const f = 10 ** decimals;
  const out = [];
  for (const [x, y] of ring) {
    const qx = Math.round(x * f) / f;
    const qy = Math.round(y * f) / f;
    const last = out[out.length - 1];
    if (!last || last[0] !== qx || last[1] !== qy) out.push([qx, qy]);
  }
  if (out.length > 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) out.pop();
  }
  return out.length >= 3 ? out : null;
}

/** SVG path string for a list of rings (y = -lat already applied). */
function toPath(rings) {
  let d = '';
  for (const ring of rings) {
    d += `M${ring.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
  }
  return d;
}

// ── Download / cache ───────────────────────────────────────────────────

async function loadGeoJSON(key) {
  await mkdir(CACHE, { recursive: true });
  const { url, file } = SOURCES[key];
  const dest = path.join(CACHE, file);
  if (!existsSync(dest)) {
    console.log(`downloading ${file} …`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} fetching ${url}`);
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(await readFile(dest, 'utf8'));
}

// ── World ──────────────────────────────────────────────────────────────

// Convex tiling of the two halves split by the Europe/Asia boundary
// (60°E meridian → Caspian elbow (60,47) → Bosphorus diagonal to (26,40.5)
// → 26°E meridian). Pieces within a half share edges exactly, so clipping a
// country against each piece tiles the result without overlap.
const WEST_PIECES = [
  [[-180, 47], [60, 47], [60, 85], [-180, 85]],
  [[26, 40.5], [26, 47], [60, 47]],
  [[26, -90], [26, 40.5], [60, 47], [60, -90]],
];
const EAST_PIECES = [
  [[60, 47], [60, 85], [190, 85], [190, 47]],
  [[26, 40.5], [60, 47], [190, 47], [190, 40.5]],
  [[26, -90], [190, -90], [190, 40.5], [26, 40.5]],
];
/** Visvalingam effective-area thresholds (deg²) tuned for recognizability vs size. */
const WORLD_SIM = 0.012;
const SPAIN_SIM = 0.0018;
/** Inset regions render zoomed, so they survive a finer threshold. */
const SPAIN_INSET_SIM = 0.00004;

/** Ensure a clip polygon is CCW so "left of edge" == inside. */
const ccw = (poly) => (ringArea(poly) < 0 ? [...poly].reverse() : poly);
for (const pieces of [WEST_PIECES, EAST_PIECES]) {
  for (let i = 0; i < pieces.length; i++) pieces[i] = ccw(pieces[i]);
}
// Lat clamp: keeps a recognisable upper band of Antarctica (its peninsula
// reaches −63°, the coast lies around −70°).
const WORLD_LAT_CLIP = ccw([[-180.5, -71], [180.5, -71], [180.5, 85.5], [-180.5, 85.5]]);

const CONTINENT_GROUP = {
  Europe: 'europe',
  Asia: 'asia',
  Africa: 'africa',
  Oceania: 'oceania',
  Antarctica: 'antarctica',
  'South America': 'south-america',
  'North America': 'north-america',
};

/**
 * Close-up window per continent, in degrees, margin included: what people look
 * at, not everything that belongs to it. Russia (cut at 45°E in Europe, at 57°N
 * in Asia) and Greenland are left out, because they would shrink all the other
 * countries; they are shown on the whole map. So is Antarctica: a strip two
 * thirds as wide as the world gains nothing from a close-up.
 */
const CONTINENT_WINDOWS = {
  europe: { west: -25, south: 34, east: 45, north: 72 },
  asia: { west: 25, south: -12, east: 147, north: 57 },
  africa: { west: -20, south: -37, east: 53, north: 39 },
  oceania: { west: 111, south: -49, east: 180.6, north: 1 },
  'south-america': { west: -83, south: -57, east: -33, north: 14 },
  'north-america': { west: -173, south: 6, east: -51, north: 84 },
};

async function buildWorld() {
  const gj = await loadGeoJSON('world');
  const regions = {};
  const groups = {
    europe: [], asia: [], africa: [], oceania: [], antarctica: [],
    'south-america': [], 'north-america': [],
  };

  for (const f of gj.features) {
    const p = f.properties;
    const iso = (p.ISO_A3_EH && p.ISO_A3_EH !== '-99' ? p.ISO_A3_EH : p.ADM0_A3).toLowerCase();
    const continent = CONTINENT_GROUP[p.CONTINENT];
    if (!continent) continue; // "Seven seas" leftovers (French Southern Lands)

    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const rings = [];
    for (const poly of polys) {
      const clipped = clipRingConvex(poly[0], WORLD_LAT_CLIP);
      if (clipped.length >= 3) rings.push(clipped);
    }

    if (iso === 'rus') {
      // Split at the Urals. The far-east piece west of the antimeridian is
      // stored at lon ≈ -180; shift it +360 so the east pieces' frame reaches
      // it, then shift back after clipping.
      const shift = (pt) => (pt[0] < -150 ? [pt[0] + 360, pt[1]] : pt);
      const unshift = (pt) => (pt[0] > 180 ? [pt[0] - 360, pt[1]] : pt);
      const west = [];
      const east = [];
      for (const ring of rings) {
        const shifted = ring.map(shift);
        for (const piece of WEST_PIECES) {
          const c = clipRingConvex(shifted, piece).map(unshift);
          if (c.length >= 3) west.push(c);
        }
        for (const piece of EAST_PIECES) {
          const c = clipRingConvex(shifted, piece).map(unshift);
          if (c.length >= 3) east.push(c);
        }
      }
      regions['rus-w'] = toPath(finishRings(west, WORLD_SIM, 1));
      regions['rus-e'] = toPath(finishRings(east, WORLD_SIM, 1));
      groups.europe.push('rus-w');
      groups.asia.push('rus-e');
      groups.rus = ['rus-w', 'rus-e'];
      continue;
    }

    regions[iso] = toPath(finishRings(rings, WORLD_SIM, 1));
    groups[continent].push(iso);
  }

  const views = Object.fromEntries(
    Object.entries(CONTINENT_WINDOWS).map(([id, { west, south, east, north }]) => [
      id,
      { viewBox: `${west} ${-north} ${east - west} ${north - south}`, regions: groups[id] },
    ])
  );

  return {
    viewBox: '-180.6 -85.6 361.2 157.2',
    layers: [regions],
    groups,
    views,
  };
}

// ── Spain ──────────────────────────────────────────────────────────────

// Inset layout constants (units = degrees, y = -lat).
const INSET_DEFS = [
  { id: 'canarias', regionIds: ['gc', 'tf'], frameW: 4.6, frameH: 1.95 },
  { id: 'ceuta', regionIds: ['ce'], frameW: 1.5, frameH: 1.1 },
  { id: 'melilla', regionIds: ['ml'], frameW: 1.5, frameH: 1.3 },
];
const INSET_COL_W = 5.0;
const INSET_GAP = 0.55;
const PAD = 0.35;

async function buildSpain() {
  const insetIds = new Set(INSET_DEFS.flatMap((d) => d.regionIds));
  const gj = await loadGeoJSON('spain');
  const raw = {};
  for (const f of gj.features) {
    const code = f.properties.iso_3166_2;
    if (!code || !code.startsWith('ES-')) continue;
    const id = code.slice(3).toLowerCase();
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    raw[id] = polys.map((poly) => poly[0]).filter((r) => r.length >= 3);
  }
  const expected = 52;
  if (Object.keys(raw).length !== expected) {
    throw new Error(`expected ${expected} Spanish admin-1 units, got ${Object.keys(raw).length}`);
  }

  const mainIds = Object.keys(raw).filter((id) => !insetIds.has(id));

  // Simplify main-frame provinces once to find the shared main bbox.
  const simplified = {};
  for (const [id, rings] of Object.entries(raw)) {
    const inset = insetIds.has(id);
    simplified[id] = finishRings(rings, inset ? SPAIN_INSET_SIM : SPAIN_SIM, 2);
  }

  const [m0x, m0y, m1x, m1y] = bbox(mainIds.flatMap((id) => simplified[id].flat()));
  // y = -lat: the north edge is the most negative y (m0y), the south edge m1y.
  const mainW = m1x - m0x;
  const mainH = m1y - m0y;
  const topY = m0y;

  const colX = m1x + PAD + INSET_GAP;
  const viewBox = `${round6(m0x - PAD)} ${round6(topY - PAD)} ${round6(mainW + PAD * 2 + INSET_GAP + INSET_COL_W)} ${round6(mainH + PAD * 2)}`;

  const regions = {};
  for (const id of mainIds) regions[id] = toPath(simplified[id]);

  const insets = INSET_DEFS.map((def, i) => {
    const rings = def.regionIds.flatMap((id) => simplified[id].flat());
    const [r0x, r0y, r1x, r1y] = bbox(rings);
    const w = r1x - r0x;
    const h = r1y - r0y;
    const frameW = def.frameW;
    const frameH = def.frameH;
    const fx = colX + (INSET_COL_W - frameW) / 2;
    const fy = topY + PAD + i * (frameH + INSET_GAP);
    const s = Math.min(frameW / w, frameH / h);
    // Fit preserving aspect: center the scaled region in the frame.
    const tx = fx + (frameW - w * s) / 2;
    const ty = fy + (frameH - h * s) / 2;
    return {
      id: def.id,
      frame: { x: round6(fx), y: round6(fy), w: round6(frameW), h: round6(frameH) },
      transform: { x: round6(tx - r0x * s), y: round6(ty - r0y * s), scale: round6(s) },
      regions: Object.fromEntries(
        def.regionIds.map((id) => [id, toPath(simplified[id])])
      ),
    };
  });

  return { viewBox, layers: [regions], insets };
}

// ── Shared finishing ───────────────────────────────────────────────────

function finishRings(rings, visThreshold, decimals) {
  const finished = [];
  for (const ring of rings) {
    for (const piece of splitAtDateline(ring)) {
      const simplified = visvalingam(piece, visThreshold);
      const q = quantize(simplified.map(([lon, lat]) => [lon, -lat]), decimals);
      if (q) finished.push(q);
    }
  }
  // Keep the largest ring if everything got too small (a region never
  // disappears entirely).
  if (finished.length === 0 && rings.length > 0) {
    let best = rings[0];
    let bestA = -1;
    for (const r of rings) {
      const a = Math.abs(ringArea(r));
      if (a > bestA) { bestA = a; best = r; }
    }
    const q = quantize(best.map(([lon, lat]) => [lon, -lat]), decimals);
    if (q) finished.push(q);
  }
  return finished;
}

const round6 = (v) => Math.round(v * 1e6) / 1e6;

// ── Emission ───────────────────────────────────────────────────────────

function moduleBanner(name, sourceNote) {
  return `/**
 * ${name} — GENERATED by scripts/generate-geo-maps.mjs. Do not edit by hand.
 *
 * Source: Natural Earth (${sourceNote}), public domain.
 * Simplified (Visvalingam–Whyatt) and quantized SVG path data, one path per
 * region. Region ids are documented in src/lib/data/geo/geo-data.ts.
 * This module is dynamically imported ONLY from the map exercises so the
 * main bundle never pays for it.
 */
`;
}

async function emit(fileName, constName, sourceNote, data) {
  const ts =
    moduleBanner(fileName, sourceNote) +
    `import type { FigureData } from '$lib/types/figure-types';\n\n` +
    `export const ${constName}: FigureData = ${JSON.stringify(data)};\n`;
  await writeFile(path.join(OUT_DIR, fileName), ts);
  const insets = (data.insets ?? []).length;
  console.log(
    `${fileName}: ${ts.length / 1024} KB, ${data.layers.flatMap(Object.keys).length} regions` +
      (insets ? `, ${insets} insets` : '')
  );
}

async function emitWorld() {
  await emit('geo-paths-world.ts', 'GEO_MAP_WORLD', '110m admin-0 countries', await buildWorld());
}

async function emitSpain() {
  await emit('geo-paths-spain.ts', 'GEO_MAP_SPAIN', '10m admin-1 states/provinces (ES)', await buildSpain());
}

// Independent sources and outputs — build both concurrently.
await Promise.all([emitWorld(), emitSpain()]);
