#!/usr/bin/env node
// Generates src/lib/data/anatomy/skeleton-paths.ts from a public-domain
// skeleton drawing on Wikimedia Commons.
//
//   npm run generate:skeleton
//
// Source (downloaded once into scripts/.geo-cache/, pinned by SHA-256 because
// Commons files can be overwritten in place):
//   https://commons.wikimedia.org/wiki/File:Human_skeleton_front_-_no_labels.svg
//   "diagram of a human female skeleton", 2008-11-23, by Mikael Häggström,
//   derived from "Human skeleton front.svg" by Mariana Ruiz Villarreal
//   (LadyofHats).
// Licence statement on the file page (read 2026-12-23), verbatim:
//   "I, the copyright holder of this work, release this work into the public
//   domain. This applies worldwide. In some countries this may not be legally
//   possible; if so: I grant anyone the right to use this work for any
//   purpose, without any conditions, unless such conditions are required by
//   law."
// Credit line: Skeleton illustration: Mariana Ruiz Villarreal (LadyofHats),
//   no-labels version by Mikael Häggström. Public domain, via Wikimedia
//   Commons. Modified.
//
// The SVG is untrusted input: it is tokenized as text, never rendered or
// evaluated, and only M/C/Z path commands made of plain numbers get through.
//
// Mapping decisions:
//   - Outlines vs shading. In this drawing every bone outline is filled AND
//     stroked; everything else is shading, gradients or loose detail lines.
//     Only outlines are kept: flat colour comes from the renderer's theme.
//     The nose is shading painted over a gap between the skull outlines, so
//     dropping it leaves a real opening. The back walls of the eye sockets
//     are outlines; they go to the context region so the sockets stay visible
//     as sockets when the skull is highlighted.
//   - Every outline must belong to a region below, and every region must get
//     its expected number of outlines, or the script fails.
//   - Left and right sides merge into one region per bone.
//   - Cartilage: a surface that caps one bone (femoral head and condyles,
//     humeral head and trochlea) or joins parts of one structure (discs,
//     pubic symphysis) is part of that region — a femur without its head
//     would be the wrong shape. Cartilage that joins two different bones is
//     context: costal (ribs–sternum) and acromioclavicular (clavicle–scapula,
//     although the source files it under Scapula).
//   - The spine is one region: the drawing carries the column behind the
//     sternum too (all but the level hidden by the manubrium), and the bank
//     asks for it as one word. Sacrum and coccyx are asked separately and
//     stay separate regions.
//   - The carpals are held back from the bank, so they are context too.
//   - Zoom views of limbs frame one side only (the viewer's right, where the
//     forearm bones do not cross and the hand is spread): a box around both
//     hands would be as wide as the whole figure and enlarge nothing. Hand
//     and foot get their own views for the same reason.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, 'scripts', '.geo-cache');
const OUT_DIR = path.join(ROOT, 'src', 'lib', 'data', 'anatomy');
const OUT_FILE = 'skeleton-paths.ts';

const SOURCE = {
  url: 'https://upload.wikimedia.org/wikipedia/commons/d/df/Human_skeleton_front_-_no_labels.svg',
  file: 'human-skeleton-front-no-labels.svg',
  sha256: 'c8d5c3f208deac302ab3f7d70c0f499719c53de865f47df264d21f9e298cbc72',
};

/**
 * Region → source ids, in drawing order (later regions paint over earlier).
 * Source groups nest, and an outline goes to its nearest listed id: g1097 sits
 * inside g845, so its cartilage leaves the ribs. `outlines` is how many a
 * region must end up with; without it, losing such an inner id would silently
 * hand its shapes back to the enclosing bone.
 */
const REGIONS = {
  tarsals: { outlines: 12, from: ['TarsalsLeft', 'TarsalsRight'] },
  metatarsals: { outlines: 10, from: ['MetatarsalsLeft', 'MetatarsalsRight'] },
  'phalanges-foot': { outlines: 20, from: ['PhalangesFootLeft', 'PhalangesFootRight'] },
  fibula: { outlines: 2, from: ['FibulaLeft', 'FibulaRight'] },
  tibia: { outlines: 2, from: ['TibiaLeft', 'TibiaRight'] },
  // g447 = the rear part of the girdle (ischium).
  pelvis: { outlines: 3, from: ['g447', 'PelvicGirdle'] },
  // g3760 = right femur. path479/path513 = condyles, path481/path499 = heads.
  femur: {
    outlines: 6,
    from: ['g3760', 'FemurLeft', 'path479', 'path481', 'path499', 'path513'],
  },
  patella: { outlines: 2, from: ['PatellaLeft', 'PatellaRight'] },
  coccyx: { outlines: 1, from: ['Coccyx'] },
  sacrum: { outlines: 1, from: ['Sacrum'] },
  scapula: { outlines: 2, from: ['Scapula'] },
  // path1679/g1753 = trochleas.
  humerus: { outlines: 6, from: ['HumerusLeft', 'HumerusRight', 'path1679', 'g1753'] },
  // g845 = ribs 2–12, g1609 = first pair.
  ribs: { outlines: 24, from: ['g845', 'g1609'] },
  // The loose paths are the vertebrae and discs behind the sternum.
  spine: {
    outlines: 47,
    from: [
      'CervicalVertebrae', 'ThoracicVertebrae', 'LumbarVertebrae',
      'path387', 'path389', 'path391', 'path395', 'path399', 'path401',
      'path403', 'path407', 'path639', 'path1115',
    ],
  },
  ulna: { outlines: 2, from: ['UlnaLeft', 'UlnaRight'] },
  radius: { outlines: 2, from: ['RadiusLeft', 'RadiusRight'] },
  // Costal cartilage (g1097 + the first pair's loose pieces), the cartilage
  // between clavicle and scapula (path569/path571), carpals, and the back
  // walls of the eye sockets (path1440/path1442).
  context: {
    outlines: 32,
    from: [
      'g1097', 'path1611', 'path1613', 'path1615', 'path1631',
      'path569', 'path571', 'CarpalsLeft', 'CarpalsRight', 'path1440', 'path1442',
    ],
  },
  metacarpals: { outlines: 10, from: ['MetacarpalsLeft', 'MetacarpalsRight'] },
  'phalanges-hand': { outlines: 28, from: ['PhalangesLeft', 'PhalangesRight'] },
  sternum: { outlines: 2, from: ['Manubrium', 'Sternum'] },
  clavicle: { outlines: 2, from: ['ClavicleLeft', 'ClavicleRight'] },
  // g1297 = lower teeth.
  mandible: { outlines: 15, from: ['Mandible', 'g1297'] },
  cranium: { outlines: 29, from: ['Cranium'] },
};

const GROUPS = { phalanges: ['phalanges-hand', 'phalanges-foot'] };

/** Zoom view → the regions it frames. */
const VIEWS = {
  head: { regions: ['cranium', 'mandible'] },
  trunk: { regions: ['scapula', 'clavicle', 'sternum', 'ribs', 'spine'] },
  pelvis: { regions: ['pelvis', 'sacrum', 'coccyx'] },
  arm: { regions: ['humerus', 'ulna', 'radius'], oneSide: true },
  hand: { regions: ['metacarpals', 'phalanges-hand'], oneSide: true },
  leg: { regions: ['femur', 'patella', 'tibia', 'fibula'] },
  foot: { regions: ['tarsals', 'metatarsals', 'phalanges-foot'], oneSide: true },
};

/** The body's midline in source units; one-sided views frame what lies right of it. */
const MIDLINE_X = 203;
/** Room around a view box for the highlight stroke, in source units. */
const VIEW_PAD = 5;

// ── Download / cache ───────────────────────────────────────────────────

function verified(bytes, onMismatch) {
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual === SOURCE.sha256) return bytes;
  throw new Error(`${onMismatch}\n  expected SHA-256 ${SOURCE.sha256}\n  got              ${actual}`);
}

async function loadSource() {
  const dest = path.join(CACHE, SOURCE.file);
  if (existsSync(dest)) {
    const cached = await readFile(dest);
    return verified(cached, `corrupt cache — delete this file and run again: ${dest}`).toString('utf8');
  }
  console.log(`downloading ${SOURCE.file} …`);
  // Wikimedia rejects requests without a descriptive user agent.
  const res = await fetch(SOURCE.url, {
    headers: { 'User-Agent': 'habla-anomia-generate-skeleton/1.0' },
  });
  if (!res.ok) throw new Error(`${res.status} fetching ${SOURCE.url}`);
  const bytes = verified(
    Buffer.from(await res.arrayBuffer()),
    `the download is not the pinned file (nothing was cached): ${SOURCE.url}`
  );
  await mkdir(CACHE, { recursive: true });
  await writeFile(dest, bytes);
  return bytes.toString('utf8');
}

// ── SVG parsing ────────────────────────────────────────────────────────

/** Every <path> with its style, data and id chain (own id first, then ancestors). */
function readPaths(svg) {
  const paths = [];
  const open = [];
  const tag = /<(\/?)([\w:-]+)((?:\s+[\w:-]+\s*=\s*"[^"]*")*)\s*(\/?)>/g;
  for (const [, closing, name, attributes, selfClosing] of svg.matchAll(tag)) {
    if (closing) {
      open.pop();
      continue;
    }
    const attr = Object.fromEntries(
      [...attributes.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map(([, key, value]) => [key, value])
    );
    if (attr.transform) throw new Error(`${attr.id}: transforms are not supported`);
    if (name === 'path') {
      paths.push({ d: attr.d, style: attr.style ?? '', ids: [attr.id, ...open.toReversed()] });
    }
    if (!selfClosing) open.push(attr.id);
  }
  return paths;
}

function isOutline({ style }) {
  const value = (property) => style.match(new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`))?.[1];
  return (value('fill') ?? 'none') !== 'none' && (value('stroke') ?? 'none') !== 'none';
}

/** Subpaths as point lists (start, then control/control/end triples). */
function parseSubpaths(d) {
  if (!/^[MCz\s\d.,-]*$/.test(d)) throw new Error(`unsupported path data: ${d.slice(0, 60)}`);
  return d
    .split('M')
    .slice(1)
    .map((sub) => {
      const numbers = sub.match(/-?\d*\.?\d+/g).map(Number);
      const points = [];
      for (let i = 0; i < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]]);
      if (points.length % 3 !== 1 || points.flat().some((v) => !Number.isFinite(v))) {
        throw new Error(`malformed path data: ${d.slice(0, 60)}`);
      }
      return { points, closed: sub.includes('z') };
    });
}

function signedArea(points) {
  let sum = 0;
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    sum += x * ny - nx * y;
  });
  return sum / 2;
}

/**
 * Give every outline the same winding. Overlapping outlines are concatenated
 * into one non-zero-filled path, where opposite windings would cancel into
 * holes. A path is flipped as a whole, so its own holes stay holes.
 */
function normalizeWinding(subpaths) {
  const areas = subpaths.map((s) => signedArea(s.points));
  const outer = areas.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
  if (outer >= 0) return subpaths;
  return subpaths.map((s) => ({ ...s, points: s.points.toReversed() }));
}

// ── Build ──────────────────────────────────────────────────────────────

const round1 = (v) => Math.round(v * 10) / 10;

/**
 * Path data with one-decimal coordinates. Curves are written relative to their
 * start point (a third smaller than absolute); offsets are taken between
 * already rounded points, so rounding never accumulates.
 */
function toPath(subpaths) {
  return subpaths
    .map(({ points, closed }) => {
      const rounded = points.map(([x, y]) => [round1(x), round1(y)]);
      const offsets = rounded.slice(1).map(([x, y], i) => {
        const [startX, startY] = rounded[i - (i % 3)];
        return `${round1(x - startX)} ${round1(y - startY)}`;
      });
      return `M${rounded[0].join(' ')}c${offsets.join(' ')}${closed ? 'z' : ''}`;
    })
    .join('')
    .replaceAll(' -', '-');
}

/** viewBox around subpaths; control points bound their curve, so nothing is cut. */
function viewBoxOf(subpaths) {
  const xs = subpaths.flatMap((s) => s.points.map(([x]) => x));
  const ys = subpaths.flatMap((s) => s.points.map(([, y]) => y));
  const x = Math.floor(Math.min(...xs) - VIEW_PAD);
  const y = Math.floor(Math.min(...ys) - VIEW_PAD);
  const right = Math.ceil(Math.max(...xs) + VIEW_PAD);
  const bottom = Math.ceil(Math.max(...ys) + VIEW_PAD);
  return `${x} ${y} ${right - x} ${bottom - y}`;
}

function buildSkeleton(svg) {
  const regionOf = new Map(
    Object.entries(REGIONS).flatMap(([region, { from }]) => from.map((id) => [id, region]))
  );
  const subpathsOf = Object.fromEntries(Object.keys(REGIONS).map((region) => [region, []]));
  const outlineCount = Object.fromEntries(Object.keys(REGIONS).map((region) => [region, 0]));
  const missing = new Set(regionOf.keys());

  for (const p of readPaths(svg).filter(isOutline)) {
    const sourceId = p.ids.find((id) => regionOf.has(id));
    if (!sourceId) throw new Error(`outline not assigned to any region: ${p.ids.join(' < ')}`);
    missing.delete(sourceId);
    const region = regionOf.get(sourceId);
    outlineCount[region] += 1;
    subpathsOf[region].push(...normalizeWinding(parseSubpaths(p.d)));
  }
  if (missing.size) throw new Error(`mapped ids without outlines: ${[...missing].join(', ')}`);
  for (const [region, { outlines }] of Object.entries(REGIONS)) {
    if (outlineCount[region] !== outlines) {
      throw new Error(`${region}: expected ${outlines} outlines, got ${outlineCount[region]}`);
    }
  }

  const views = Object.entries(VIEWS).map(([id, { regions, oneSide }]) => {
    const framed = regions
      .flatMap((region) => subpathsOf[region])
      .filter((s) => !oneSide || s.points[0][0] > MIDLINE_X);
    return [id, { viewBox: viewBoxOf(framed), regions }];
  });

  return {
    viewBox: viewBoxOf(Object.values(subpathsOf).flat()),
    // Neighbouring bones all overlap a little, so each one is its own layer.
    layers: Object.entries(subpathsOf).map(([region, subpaths]) => ({ [region]: toPath(subpaths) })),
    groups: GROUPS,
    views: Object.fromEntries(views),
  };
}

// ── Emission ───────────────────────────────────────────────────────────

const banner = `/**
 * ${OUT_FILE} — GENERATED by scripts/generate-skeleton.mjs. Do not edit by hand.
 *
 * Skeleton illustration: Mariana Ruiz Villarreal (LadyofHats), no-labels
 * version by Mikael Häggström. Public domain, via Wikimedia Commons. Modified.
 * https://commons.wikimedia.org/wiki/File:Human_skeleton_front_-_no_labels.svg
 *
 * One path per bone, both sides merged, stacked back to front. Region ids are
 * documented in src/lib/data/anatomy/bone-data.ts; \`context\` is scenery no
 * bone refers to. Import this module dynamically so the main bundle never
 * pays for it.
 */
`;

const skeleton = buildSkeleton(await loadSource());
const ts =
  banner +
  `import type { FigureData } from '$lib/types/figure-types';\n\n` +
  `export const SKELETON_FIGURE: FigureData = ${JSON.stringify(skeleton)};\n`;
await mkdir(OUT_DIR, { recursive: true });
await writeFile(path.join(OUT_DIR, OUT_FILE), ts);
console.log(
  `${OUT_FILE}: ${(Buffer.byteLength(ts) / 1024).toFixed(1)} KB, ` +
    `${skeleton.layers.length} regions, ${Object.keys(skeleton.views).length} views`
);
