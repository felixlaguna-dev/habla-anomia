/**
 * Pure geometry of the figures (maps and skeleton) — no DOM, fully testable.
 * Figure.svelte measures its drawing and asks this module what is in view and
 * which highlights are too small to find without a ring.
 */
import type { FigureData } from '$lib/types/figure-types';

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The px a drawing may take: its full width, and at most this height. */
export interface Room {
  width: number;
  height: number;
}

/** A circle in figure units. */
export interface Ring {
  x: number;
  y: number;
  r: number;
}

/**
 * A highlight whose longer side is shorter than this many CSS px gets a ring.
 * 24 px is the smallest target WCAG 2.2 (SC 2.5.8) expects people to hit, so
 * anything smaller needs help to be found. The longer side counts, because a
 * long thin bone is easy to find.
 */
export const RING_BELOW = 24;
/** Shapes less than this many px apart look like one: the stroke's mean width. */
const FUSED_GAP = 4;
/** Smallest ring radius, in px: leaves clear space around a dot-sized highlight. */
const RING_MIN_RADIUS = 14;
/** From a highlight to the middle of its ring's stroke, in px: clears the
 *  pulsing stroke (3) and the inner half of the halo (3). */
const RING_GAP = 7;
/** Half the ring's stroke with its halo (see Figure.svelte), in px. */
const RING_EDGE = 3;
/** Highlighted parts shorter than this share of the longest one get no ring of their own. */
const MINOR_PART = 0.5;
/** Room left between a ring and the edge of the drawing, in px. */
const RING_ROOM = 1;

// ── Regions and views ──────────────────────────────────────────────────

/** The regions an entity's `regionId` stands for: a group's members, or itself. */
export function regionIdsOf(regionId: string, figure: FigureData): string[] {
  return figure.groups?.[regionId] ?? [regionId];
}

/**
 * The close-up views made for any of these regions, in the figure's order. A
 * view may leave out a separate part of the highlight (the other hand, French
 * Guiana), but one whose frame would cut through a part is no use: Russia has
 * none, nor has Europe as a whole. Two for the phalanges (hand, foot); without
 * any, the whole figure is the view.
 */
export function viewsShowing(regionIds: readonly string[], figure: FigureData): string[] {
  const parts = join(highlightBoxes(figure, regionIds), touches);
  return Object.entries(figure.views ?? {})
    .filter(([, view]) => regionIds.some((id) => view.regions.includes(id)))
    .filter(([, view]) => {
      const frame = viewBoxToBox(view.viewBox);
      return parts.every((part) => contains(frame, part) || !overlaps(frame, part));
    })
    .map(([id]) => id);
}

/** The figure as one of its close-ups shows it; without one, the whole figure. */
export const cutTo = (figure: FigureData, view?: string): FigureData =>
  view ? { ...figure, viewBox: figure.views![view].viewBox, views: undefined } : figure;

// ── Boxes ──────────────────────────────────────────────────────────────

export function viewBoxToBox(viewBox: string): Box {
  const [x, y, width, height] = viewBox.split(' ').map(Number);
  return { left: x, top: y, right: x + width, bottom: y + height };
}

export const boxToViewBox = (b: Box) => `${b.left} ${b.top} ${width(b)} ${height(b)}`;

const width = (b: Box) => b.right - b.left;
const height = (b: Box) => b.bottom - b.top;
const longerSide = (b: Box) => Math.max(width(b), height(b));

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const touches = (a: Box, b: Box) =>
  a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;

export const contains = (outer: Box, inner: Box) =>
  inner.left >= outer.left && inner.right <= outer.right &&
  inner.top >= outer.top && inner.bottom <= outer.bottom;

const union = (a: Box, b: Box): Box => ({
  left: Math.min(a.left, b.left),
  top: Math.min(a.top, b.top),
  right: Math.max(a.right, b.right),
  bottom: Math.max(a.bottom, b.bottom),
});

export const intersection = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});

/**
 * What a drawing shows of a viewBox: px per figure unit, and the visible part
 * of the figure. The drawing is as wide as its room and as tall as the viewBox
 * asks, up to the room's height; then it shows more on both sides.
 */
export function fit(viewBox: Box, room: Room): { scale: number; visible: Box } {
  const scale = Math.min(room.width / width(viewBox), room.height / height(viewBox));
  const spare = (room.width / scale - width(viewBox)) / 2;
  return {
    scale,
    visible: { ...viewBox, left: viewBox.left - spare, right: viewBox.right + spare },
  };
}

/**
 * One box per closed shape of a generated region path. The generators write
 * two forms: "Mx yLx y…Z" (maps) and "Mx yc…z" with curves relative to their
 * start (skeleton). Control points bound a curve, so nothing sticks out.
 */
export function shapeBoxes(d: string): Box[] {
  return d
    .split('M')
    .slice(1)
    .map((shape) => {
      const [start, curves = ''] = shape.split('c');
      const numbers = (s: string) => (s.match(/-?[\d.]+/g) ?? []).map(Number);
      const points = numbers(start);
      let [x, y] = points;
      numbers(curves).forEach((offset, i, offsets) => {
        if (i % 2 === 1) return;
        points.push(x + offset, y + offsets[i + 1]);
        if (i % 6 === 4) {
          x += offset;
          y += offsets[i + 1];
        }
      });
      const xs = points.filter((_, i) => i % 2 === 0);
      const ys = points.filter((_, i) => i % 2 === 1);
      return {
        left: Math.min(...xs),
        top: Math.min(...ys),
        right: Math.max(...xs),
        bottom: Math.max(...ys),
      };
    });
}

/** The boxes of every shape of these regions, insets included, in figure units. */
export function highlightBoxes(figure: FigureData, regionIds: readonly string[]): Box[] {
  const main = { regions: Object.assign({}, ...figure.layers), transform: { x: 0, y: 0, scale: 1 } };
  return [main, ...(figure.insets ?? [])].flatMap(({ regions, transform: { x, y, scale } }) =>
    regionIds
      .filter((id) => id in regions)
      .flatMap((id) => shapeBoxes(regions[id]))
      .map((b) => ({
        left: b.left * scale + x,
        top: b.top * scale + y,
        right: b.right * scale + x,
        bottom: b.bottom * scale + y,
      }))
  );
}

// ── Rings ──────────────────────────────────────────────────────────────

/** The circle around a box, all in px. */
function circleAround(b: Box): Ring {
  return {
    x: (b.left + b.right) / 2,
    y: (b.top + b.bottom) / 2,
    r: Math.max(RING_MIN_RADIUS, Math.hypot(width(b), height(b)) / 2 + RING_GAP),
  };
}

/** Joins boxes until no two of them count as one. */
function join(boxes: readonly Box[], areOne: (a: Box, b: Box) => boolean): Box[] {
  const parts: Box[] = [];
  for (let part of boxes) {
    for (;;) {
      const i = parts.findIndex((other) => areOne(part, other));
      if (i < 0) break;
      part = union(part, parts.splice(i, 1)[0]);
    }
    parts.push(part);
  }
  return parts;
}

/** Closer than the highlight's stroke is wide: vertebrae, toes, an archipelago. */
const looksLikeOne = (a: Box, b: Box) =>
  a.left - b.right < FUSED_GAP && b.left - a.right < FUSED_GAP &&
  a.top - b.bottom < FUSED_GAP && b.top - a.bottom < FUSED_GAP;

const ringsCross = (a: Box, b: Box) => {
  const [p, q] = [circleAround(a), circleAround(b)];
  return Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r;
};

/**
 * Rings for a highlight that is hard to find at this scale (px per unit): one
 * centred on each of its separate parts (both kneecaps), or one around several
 * whose rings would cross. None when any part is large enough to notice. Specks
 * far from the main part (French Guiana next to France) get none: a ring there
 * would mislead.
 */
export function ringsFor(boxes: readonly Box[], scale: number): Ring[] {
  const inPx = boxes.map((b) => ({
    left: b.left * scale,
    top: b.top * scale,
    right: b.right * scale,
    bottom: b.bottom * scale,
  }));
  const parts = join(inPx, looksLikeOne);
  const longest = Math.max(...parts.map(longerSide));
  if (longest >= RING_BELOW) return [];

  const mainParts = parts.filter((part) => longerSide(part) >= longest * MINOR_PART);
  return join(parts, ringsCross)
    .filter((group) => mainParts.some((part) => contains(group, part)))
    .map(circleAround)
    .map(({ x, y, r }) => ({ x: x / scale, y: y / scale, r: r / scale }));
}

/** The square a ring takes up, stroke and halo included, plus `extra` px. */
export function ringBox({ x, y, r }: Ring, scale: number, extra = 0): Box {
  const reach = r + (RING_EDGE + extra) / scale;
  return { left: x - reach, top: y - reach, right: x + reach, bottom: y + reach };
}

/**
 * Lays out a drawing of `viewBox` in its room, with the rings its highlight
 * needs. A ring is always centred on what it marks, so when one would cross the
 * edge the drawing grows to include it. Growing makes the drawing smaller on
 * screen, which makes rings larger in figure units, so it takes a few rounds;
 * the limit only matters in a room too small for a ring.
 */
export function layOut(
  viewBox: Box,
  room: Room,
  highlight: readonly Box[]
): { viewBox: Box; scale: number; visible: Box; rings: Ring[] } {
  const MAX_ROUNDS = 20;
  const asked = fit(viewBox, room);
  const inView = highlight.filter((b) => overlaps(b, asked.visible));
  for (let grown = viewBox, round = 1; ; round++) {
    const drawing = fit(grown, room);
    const rings = ringsFor(inView, drawing.scale);
    const fits = rings.every((ring) => contains(drawing.visible, ringBox(ring, drawing.scale)));
    if (fits || round === MAX_ROUNDS) return { viewBox: grown, ...drawing, rings };
    grown = rings.map((ring) => ringBox(ring, drawing.scale, RING_ROOM)).reduce(union, grown);
  }
}

// ── Options drawn side by side ─────────────────────────────────────────

/**
 * Room for the drawing in the smallest option, in px: measured in the app at
 * 360 px wide with the largest text (two columns; the largest text shrinks it
 * most through the rem paddings). The option grid never draws a tile smaller
 * (see OptionGrid.svelte): options are always two columns, never three stacked.
 */
const SMALLEST_TILE: Room = { width: 124, height: 96 };
/** Two marks that share more than this part of the area they cover look like the same place. */
const SAME_PLACE = 0.3;

/** The box, in figure units, of what catches the eye in a small drawing: the highlight, or its rings. */
export function markOf(figure: FigureData, regionIds: readonly string[]): Box {
  const highlight = highlightBoxes(figure, regionIds);
  const { rings, scale, visible } = layOut(viewBoxToBox(figure.viewBox), SMALLEST_TILE, highlight);
  const marks = rings.length > 0
    ? rings.map((ring) => ringBox(ring, scale))
    : highlight.filter((box) => overlaps(box, visible));
  return marks.reduce(union);
}

/** Whether two marks of the same drawing can be told apart at a glance. */
export function areApart(a: Box, b: Box): boolean {
  const area = (box: Box) => width(box) * height(box);
  const shared = overlaps(a, b) ? area(intersection(a, b)) : 0;
  return shared <= SAME_PLACE * (area(a) + area(b) - shared);
}
