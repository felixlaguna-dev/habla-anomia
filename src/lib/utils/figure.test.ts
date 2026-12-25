import { describe, it, expect } from 'vitest';
import {
  RING_BELOW, areApart, boxToViewBox, contains, cutTo, fit, highlightBoxes, intersection, layOut, markOf, regionIdsOf,
  ringBox, ringsFor, shapeBoxes, viewBoxToBox, viewsShowing, type Box, type Ring, type Room,
} from './figure';
import { BONES } from '$lib/data/anatomy/bone-data';
import { SKELETON_FIGURE } from '$lib/data/anatomy/skeleton-paths';
import { GEO_BANKS } from '$lib/data/geo/geo-data';
import { GEO_MAP_WORLD } from '$lib/data/geo/geo-paths-world';
import { GEO_MAP_SPAIN } from '$lib/data/geo/geo-paths-spain';
import { regionsOf } from '$lib/exercises/sources/figures';
import type { FigureData } from '$lib/types/figure-types';

const box = (left: number, top: number, right: number, bottom: number): Box => ({
  left, top, right, bottom,
});

describe('regions and views of an entity', () => {
  it('resolves a group to its members and a region to itself', () => {
    expect(regionIdsOf('phalanges', SKELETON_FIGURE)).toEqual(['phalanges-hand', 'phalanges-foot']);
    expect(regionIdsOf('femur', SKELETON_FIGURE)).toEqual(['femur']);
    expect(regionIdsOf('z', GEO_MAP_SPAIN)).toEqual(['z']);
  });

  it('finds the view of a country, and both views of the phalanges', () => {
    expect(viewsShowing(['lux'], GEO_MAP_WORLD)).toEqual(['europe']);
    expect(viewsShowing(regionIdsOf('phalanges', SKELETON_FIGURE), SKELETON_FIGURE)).toEqual(['hand', 'foot']);
  });

  it('finds none where the figure has no views', () => {
    expect(viewsShowing(['z'], GEO_MAP_SPAIN)).toEqual([]);
  });

  describe('with a frame of 0–10', () => {
    const square = (x: number, size = 2) => `M${x} 0L${x + size} 0L${x + size} ${size}Z`;
    const figure: FigureData = {
      viewBox: '-50 -50 100 100',
      layers: [{
        inside: square(4), beyond: square(30), across: square(9), west: square(6, 4), east: square(10, 6),
        neighbour: square(1), 'inside-and-far': square(4) + square(30),
      }],
      views: { v: { viewBox: '0 0 10 10', regions: ['inside', 'beyond', 'across', 'west', 'east', 'inside-and-far'] } },
    };
    it.each([
      [['inside'], ['v']],
      // A separate part may be left out; a part may not be cut.
      [['inside-and-far'], ['v']],
      [['across'], []],
      [['inside', 'across'], []],
      // The halves of one shape touch, so leaving out the far half is a cut.
      [['west'], ['v']],
      [['west', 'east'], []],
      // Visible, but the view is made for others.
      [['neighbour'], []],
    ])('%j → %j', (ids, expected) => {
      expect(viewsShowing(ids, figure)).toEqual(expected);
    });
  });
});

describe('view boxes', () => {
  it('turn into boxes and back', () => {
    expect(viewBoxToBox('10 -20 30 50')).toEqual(box(10, -20, 40, 30));
    expect(boxToViewBox(box(10, -20, 40, 30))).toBe('10 -20 30 50');
  });
});

describe('fit', () => {
  it('fills the width when there is height enough', () => {
    expect(fit(box(10, 20, 110, 70), { width: 200, height: 400 })).toEqual({
      scale: 2,
      visible: box(10, 20, 110, 70),
    });
  });

  it('shows more on both sides of a view too tall for its room', () => {
    expect(fit(box(300, 40, 400, 240), { width: 200, height: 100 })).toEqual({
      scale: 0.5,
      visible: box(150, 40, 550, 240),
    });
  });
});

describe('shapeBoxes', () => {
  it('reads the straight, absolute paths of the maps', () => {
    expect(shapeBoxes('M1 -2L4 -2L4 3ZM10 10L12 10L12 11Z')).toEqual([
      box(1, -2, 4, 3),
      box(10, 10, 12, 11),
    ]);
  });

  it('reads the curves of the skeleton, relative to the start of each curve', () => {
    // Second curve starts at (13, 20): offsets of the first must add up.
    expect(shapeBoxes('M10 20c1 0 2-1 3 0 0 5 1 5 1 7z')).toEqual([box(10, 19, 14, 27)]);
  });

  it('keeps every shape of every generated figure inside its viewBox', () => {
    for (const figure of [SKELETON_FIGURE, GEO_MAP_WORLD, GEO_MAP_SPAIN]) {
      const whole = viewBoxToBox(figure.viewBox);
      const ids = [...figure.layers, ...(figure.insets ?? []).map((i) => i.regions)].flatMap(Object.keys);
      const boxes = highlightBoxes(figure, ids);
      expect(boxes.length).toBeGreaterThanOrEqual(ids.length);
      for (const b of boxes) expect(intersection(b, whole)).toEqual(b);
    }
  });
});

describe('highlightBoxes', () => {
  it('collects regions from every layer and places inset regions in their frame', () => {
    const figure: FigureData = {
      viewBox: '0 0 100 100',
      layers: [{ back: 'M0 0L2 0L2 2Z' }, { front: 'M5 5L6 5L6 6Z' }],
      insets: [{
        id: 'i',
        frame: { x: 50, y: 50, w: 20, h: 20 },
        transform: { x: 50, y: 40, scale: 10 },
        regions: { islet: 'M0 1L2 1L2 3Z' },
      }],
    };
    expect(highlightBoxes(figure, ['front', 'islet', 'back'])).toEqual([
      box(5, 5, 6, 6), box(0, 0, 2, 2), box(50, 50, 70, 70),
    ]);
  });
});

describe('ringsFor', () => {
  const dot = (x: number, y: number, size = 4) => box(x, y, x + size, y + size);

  it('rings a highlight below the threshold and leaves a larger one alone', () => {
    expect(ringsFor([dot(100, 100, RING_BELOW - 1)], 1)).toHaveLength(1);
    expect(ringsFor([dot(100, 100, RING_BELOW)], 1)).toEqual([]);
  });

  it('judges the size on screen, not in figure units', () => {
    expect(ringsFor([dot(100, 100, 10)], 1)).toHaveLength(1);
    expect(ringsFor([dot(100, 100, 10)], 3)).toEqual([]);
  });

  it('leaves a long thin bone alone', () => {
    expect(ringsFor([box(100, 50, 106, 150)], 1)).toEqual([]);
  });

  it('centres the ring and keeps just clear of the corners, at any scale', () => {
    for (const scale of [0.5, 1, 4]) {
      const size = 20 / scale;
      const [ring] = ringsFor([dot(-100, 40, size)], scale);
      expect(ring.x).toBeCloseTo(-100 + size / 2);
      expect(ring.y).toBeCloseTo(40 + size / 2);
      const clearance = (ring.r - (size / 2) * Math.SQRT2) * scale;
      // The pulse reaches 3 px out and the halo 3 px in.
      expect(clearance).toBeGreaterThan(6);
      expect(clearance).toBeLessThan(9);
    }
  });

  it('leaves clear space around a dot', () => {
    const [ring] = ringsFor([dot(50, 50, 1)], 1);
    expect(ring.r * 2).toBeGreaterThan(RING_BELOW);
  });

  it('rings both halves of a pair', () => {
    expect(ringsFor([dot(50, 100, 12), dot(200, 100, 12)], 1)).toHaveLength(2);
  });

  it('merges two rings exactly when they would cross', () => {
    const { r } = ringsFor([dot(0, 0)], 1)[0];
    expect(ringsFor([dot(0, 0), dot(2 * r + 1, 0)], 1)).toHaveLength(2);
    const merged = ringsFor([dot(0, 0), dot(2 * r - 1, 0)], 1);
    expect(merged).toHaveLength(1);
    expect(merged[0].x).toBeCloseTo((2 * r - 1 + 4) / 2);
    expect(merged[0].r).toBeGreaterThan(r + 2);
  });

  it('merges on until no rings cross, whatever the order', () => {
    // The third dot is clear of the other two, but not of the ring around both.
    const dots = [dot(100, 100), dot(100, 126), dot(134, 113)];
    expect(ringsFor([dots[0], dots[2]], 1)).toHaveLength(2);
    expect(ringsFor([dots[1], dots[2]], 1)).toHaveLength(2);
    for (const order of [[0, 1, 2], [0, 2, 1], [2, 0, 1], [2, 1, 0]]) {
      const rings = ringsFor(order.map((i) => dots[i]), 1);
      expect(rings, order.join()).toHaveLength(1);
      expect(rings[0].x).toBeCloseTo(119);
    }
  });

  it('takes a row of nearly touching pieces for one long shape', () => {
    const row = (gap: number) => Array.from({ length: 6 }, (_, i) => dot(100, i * (4 + gap)));
    expect(ringsFor(row(2), 1)).toEqual([]);
    // Wide apart they are dots again, and need a ring.
    expect(ringsFor(row(8), 1)).toHaveLength(1);
  });

  it('gives a speck far from the main part no ring, but a lesser half its own', () => {
    expect(ringsFor([dot(50, 50, 12), dot(200, 150, 2)], 1)).toEqual(ringsFor([dot(50, 50, 12)], 1));
    expect(ringsFor([dot(50, 50, 12), dot(200, 150, 9)], 1)).toHaveLength(2);
  });

  it('takes a speck next to the main part into its ring', () => {
    const [ring, ...others] = ringsFor([dot(50, 50, 12), dot(72, 54, 2)], 1);
    expect(others).toEqual([]);
    expect(ring.x).toBe(62);
  });

  it('has nothing to do without a highlight', () => {
    expect(ringsFor([], 1)).toEqual([]);
  });
});

describe('layOut', () => {
  // A view away from the origin, twice as large on screen as in units.
  const view = box(500, -300, 600, -200);
  const room = { width: 200, height: 200 };

  it('draws the view as asked when the ring has room', () => {
    const drawing = layOut(view, room, [box(548, -252, 552, -248)]);
    expect(drawing.viewBox).toBe(view);
    expect(drawing.scale).toBe(2);
    expect(drawing.rings).toEqual([{ x: 550, y: -250, r: 7 }]);
  });

  it.each([
    ['left', box(500, -252, 502, -250), (b: Box) => b.left < 500 && b.right === 600],
    ['right', box(598, -252, 600, -250), (b: Box) => b.right > 600 && b.left === 500],
    ['top', box(550, -300, 552, -298), (b: Box) => b.top < -300 && b.bottom === -200],
    ['bottom', box(550, -202, 552, -200), (b: Box) => b.bottom > -200 && b.top === -300],
  ])('grows on the %s edge only, keeping the ring centred', (_, target, grew) => {
    const { viewBox, visible, scale, rings } = layOut(view, room, [target]);
    expect(grew(viewBox)).toBe(true);
    expect(rings).toHaveLength(1);
    expect(rings[0].x).toBeCloseTo((target.left + target.right) / 2);
    expect(rings[0].y).toBeCloseTo((target.top + target.bottom) / 2);
    expect(contains(visible, ringBox(rings[0], scale))).toBe(true);
  });

  it('counts the stroke and halo of the ring', () => {
    const b = ringBox({ x: 100, y: 200, r: 10 }, 2);
    expect(b).toEqual(box(88.5, 188.5, 111.5, 211.5));
  });

  it('ignores the parts of a highlight that the view does not show', () => {
    const inView = box(548, -252, 552, -248);
    // Large enough to need no ring, were it on show.
    expect(layOut(view, room, [inView, box(700, -300, 800, -200)]).rings).toHaveLength(1);
    expect(layOut(view, room, [box(700, -300, 702, -298)]).rings).toEqual([]);
  });

  it('counts what a tall view shows beside itself', () => {
    // 100 units of height in 200 px leave the drawing 100 units wider than asked.
    const wide = { width: 400, height: 200 };
    expect(layOut(view, wide, [box(620, -300, 640, -200)]).rings).toEqual([]);
    expect(layOut(view, wide, [box(620, -252, 624, -248)]).rings).toHaveLength(1);
  });

  it('settles even in a room too small for a ring', () => {
    expect(layOut(view, { width: 10, height: 10 }, [box(500, -300, 501, -299)]).rings).toHaveLength(1);
  });
});

/** Every entity of the three banks, in every view that shows it and in the whole figure. */
const SUBJECTS = [
  ...BONES.map((e) => ({ id: e.id, figure: SKELETON_FIGURE, regions: regionIdsOf(e.regionId, SKELETON_FIGURE) })),
  ...GEO_BANKS['world-map'].map((e) => ({ id: e.id, figure: GEO_MAP_WORLD, regions: regionsOf(e, GEO_BANKS['world-map'], GEO_MAP_WORLD) })),
  ...GEO_BANKS['spain-map'].map((e) => ({ id: e.id, figure: GEO_MAP_SPAIN, regions: regionsOf(e, GEO_BANKS['spain-map'], GEO_MAP_SPAIN) })),
];

/** The drawing of a figure on a 360 px phone and in a 155 px tile, alone and beside a locator. */
const ROOMS: Record<'phone' | 'tile', { whole: Room; view: Room }> = {
  phone: { whole: { width: 300, height: 340 }, view: { width: 230, height: 340 } },
  tile: { whole: { width: 143, height: 184 }, view: { width: 108, height: 184 } },
};

const draw = (figure: FigureData, regions: string[], size: keyof typeof ROOMS, view?: string) =>
  layOut(
    viewBoxToBox(view ? figure.views![view].viewBox : figure.viewBox),
    ROOMS[size][view ? 'view' : 'whole'],
    highlightBoxes(figure, regions)
  );

describe('every entity in every view, on a phone and in a tile', () => {
  it('names only regions and views that exist', () => {
    for (const { id, figure, regions } of SUBJECTS) {
      const existing = [...figure.layers, ...(figure.insets ?? []).map((i) => i.regions)].flatMap(Object.keys);
      expect(regions.length, id).toBeGreaterThan(0);
      for (const region of regions) expect(existing, id).toContain(region);
    }
    for (const figure of [SKELETON_FIGURE, GEO_MAP_WORLD, GEO_MAP_SPAIN]) {
      const existing = [...figure.layers, ...(figure.insets ?? []).map((i) => i.regions)].flatMap(Object.keys);
      const members = [...Object.values(figure.groups ?? {}), ...Object.values(figure.views ?? {}).map((v) => v.regions)];
      for (const region of members.flat()) expect(existing).toContain(region);
    }
  });

  const cases = SUBJECTS.flatMap((s) =>
    [undefined, ...viewsShowing(s.regions, s.figure)].flatMap((view) =>
      (['phone', 'tile'] as const).map((size) => ({ ...s, view, size }))
    )
  );

  it('centres each ring on what it holds, clear of it, whole and inside the drawing', () => {
    let ringed = 0;
    for (const { id, figure, regions, view, size } of cases) {
      const name = `${id} ${view ?? 'whole'} ${size}`;
      const { visible, scale, rings } = draw(figure, regions, size, view);
      const shapes = highlightBoxes(figure, regions).filter(
        (b) => b.left < visible.right && b.right > visible.left && b.top < visible.bottom && b.bottom > visible.top
      );
      /** Px from the ring's centre to a shape's farthest and nearest point. */
      const far = (ring: Ring, b: Box) => scale * Math.hypot(
        Math.max(ring.x - b.left, b.right - ring.x), Math.max(ring.y - b.top, b.bottom - ring.y));
      const near = (ring: Ring, b: Box) => scale * Math.hypot(
        Math.max(b.left - ring.x, 0, ring.x - b.right), Math.max(b.top - ring.y, 0, ring.y - b.bottom));

      expect(shapes.length, name).toBeGreaterThan(0);
      for (const ring of rings) {
        ringed++;
        const held = shapes.filter((b) => far(ring, b) < ring.r * scale);
        expect(held.length, name).toBeGreaterThan(0);
        const mid = (from: 'left' | 'top', to: 'right' | 'bottom') =>
          (Math.min(...held.map((b) => b[from])) + Math.max(...held.map((b) => b[to]))) / 2;
        expect(ring.x, name).toBeCloseTo(mid('left', 'right'), 6);
        expect(ring.y, name).toBeCloseTo(mid('top', 'bottom'), 6);
        // Stroke with halo is 6 px wide, and the pulse adds 3 to the shape: no
        // shape, inside or outside, may come under it.
        for (const b of shapes) {
          const clearance = held.includes(b) ? ring.r * scale - far(ring, b) : near(ring, b) - ring.r * scale;
          expect(clearance, name).toBeGreaterThan(6);
        }
        expect(ring.x - ring.r - 3 / scale, name).toBeGreaterThanOrEqual(visible.left);
        expect(ring.x + ring.r + 3 / scale, name).toBeLessThanOrEqual(visible.right);
        expect(ring.y - ring.r - 3 / scale, name).toBeGreaterThanOrEqual(visible.top);
        expect(ring.y + ring.r + 3 / scale, name).toBeLessThanOrEqual(visible.bottom);
      }
      rings.forEach((a, i) => rings.slice(i + 1).forEach((b) =>
        expect(Math.hypot(a.x - b.x, a.y - b.y), name).toBeGreaterThanOrEqual(a.r + b.r)));
    }
    expect(ringed).toBeGreaterThan(500);
  });

  const count = (figure: FigureData, regionId: string, size: 'phone' | 'tile', view?: string) =>
    draw(figure, regionIdsOf(regionId, figure), size, view).rings.length;

  it('marks tiny countries once and leaves large ones and continents alone', () => {
    for (const id of ['lux', 'cyp', 'fji', 'fra']) expect(count(GEO_MAP_WORLD, id, 'phone'), id).toBe(1);
    for (const id of ['bra', 'usa', 'rus', 'europe', 'oceania', 'antarctica']) {
      expect(count(GEO_MAP_WORLD, id, 'phone'), id).toBe(0);
    }
  });

  it('draws one ring around Malaysia and around the Canary Islands', () => {
    for (const size of ['phone', 'tile'] as const) {
      expect(count(GEO_MAP_WORLD, 'mys', size, 'asia'), size).toBe(1);
      const canarias = draw(GEO_MAP_SPAIN, ['gc', 'tf'], size);
      expect(canarias.rings, size).toHaveLength(1);
      const [ring] = canarias.rings;
      for (const b of highlightBoxes(GEO_MAP_SPAIN, ['gc', 'tf'])) {
        expect(contains(ringBox(ring, canarias.scale), b), size).toBe(true);
      }
    }
  });

  it('marks Ceuta and Melilla in their insets', () => {
    for (const id of ['ce', 'ml']) expect(count(GEO_MAP_SPAIN, id, 'phone'), id).toBe(1);
    expect(count(GEO_MAP_SPAIN, 'z', 'phone')).toBe(0);
  });

  it('rings the kneecaps apart when there is room, together when there is not', () => {
    expect(count(SKELETON_FIGURE, 'patella', 'phone', 'leg')).toBe(2);
    expect(count(SKELETON_FIGURE, 'patella', 'tile', 'leg')).toBe(1);
    expect(count(SKELETON_FIGURE, 'patella', 'phone')).toBe(1);
    expect(count(SKELETON_FIGURE, 'patella', 'tile')).toBe(1);
  });

  it('marks the coccyx, but no long bone', () => {
    expect(count(SKELETON_FIGURE, 'coccyx', 'phone', 'pelvis')).toBe(1);
    expect(count(SKELETON_FIGURE, 'fibula', 'phone', 'leg')).toBe(0);
    expect(count(SKELETON_FIGURE, 'spine', 'phone', 'trunk')).toBe(0);
  });
});

describe('options drawn side by side', () => {
  it('cuts a figure to a close-up, which has none of its own', () => {
    const leg = cutTo(SKELETON_FIGURE, 'leg');
    expect(leg.viewBox).toBe(SKELETON_FIGURE.views!.leg.viewBox);
    expect(leg.layers).toBe(SKELETON_FIGURE.layers);
    expect(leg.views).toBeUndefined();
    expect(cutTo(SKELETON_FIGURE)).toBe(SKELETON_FIGURE);
  });

  it('marks a large highlight by itself and a tiny one by its ring', () => {
    const [brazil] = [highlightBoxes(GEO_MAP_WORLD, ['bra'])].map((boxes) => boxes.reduce((a, b) => ({
      left: Math.min(a.left, b.left), top: Math.min(a.top, b.top),
      right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom),
    })));
    expect(markOf(cutTo(GEO_MAP_WORLD, 'south-america'), ['bra'])).toEqual(brazil);
    const luxembourg = markOf(cutTo(GEO_MAP_WORLD, 'europe'), ['lux']);
    expect(luxembourg.right - luxembourg.left).toBeGreaterThan(10); // degrees; the country is under one
  });

  it('ignores parts out of view', () => {
    const french = markOf(cutTo(GEO_MAP_WORLD, 'europe'), ['fra']);
    expect(french.left).toBeGreaterThan(-25); // French Guiana is at -54
  });

  it('tells places apart by the share of the area they have in common', () => {
    const a = box(0, 0, 10, 10);
    expect(areApart(a, box(20, 0, 30, 10))).toBe(true);
    expect(areApart(a, box(5.4, 0, 15.4, 10))).toBe(true); // 4.6 of 15.4
    expect(areApart(a, box(5.3, 0, 15.3, 10))).toBe(false); // 4.7 of 15.3
    expect(areApart(a, box(4, 4, 6, 6))).toBe(true); // Portugal beside Spain
  });

  it('measures at the smallest tile the grid draws: two columns, largest text (124 x 96 px)', () => {
    // In the close-up of South America the rings of Colombia and Venezuela share
    // two thirds of their box at that size, so the two are never offered together.
    const south = cutTo(GEO_MAP_WORLD, 'south-america');
    expect(areApart(markOf(south, ['col']), markOf(south, ['ven']))).toBe(false);
  });
});
