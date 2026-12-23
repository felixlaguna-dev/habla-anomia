import { describe, it, expect } from 'vitest';
import { GEO_BANKS, GEO_ENTITIES } from './geo-data';
import { regionsOf } from '$lib/exercises/sources/figures';
import { GEO_MAP_WORLD } from './geo-paths-world';
import { GEO_MAP_SPAIN } from './geo-paths-spain';
import { WORDS_ES } from '$lib/data/words-es';
import { contains, highlightBoxes, viewBoxToBox, viewsShowing, type Box } from '$lib/utils/figure';
import type { GeoEntity } from '$lib/types/figure-types';

const world = GEO_BANKS['world-map'];
const spain = GEO_BANKS['spain-map'];

const entity = (id: string) => GEO_ENTITIES.find((e) => e.id === id);

const allRegionsIn = (map: typeof GEO_MAP_WORLD) => {
  const ids = new Set(map.layers.flatMap((layer) => Object.keys(layer)));
  for (const ins of map.insets ?? []) for (const id of Object.keys(ins.regions)) ids.add(id);
  return ids;
};

describe('geo-data integrity', () => {
  it('has exactly seven continents, all tier 1', () => {
    const continents = world.filter((e) => e.kind === 'continent');
    expect(continents).toHaveLength(7);
    for (const c of continents) expect(c.difficulty).toBe(1);
    const names = continents.map((c) => c.names.es);
    expect(names).toEqual(
      expect.arrayContaining(['Europa', 'Asia', 'África', 'Oceanía', 'Antártida', 'Sudamérica', 'Norteamérica'])
    );
  });

  it('has a 52-entity province pool: 50 provinces + Ceuta + Melilla', () => {
    const provinces = spain.filter((e) => e.kind === 'province');
    expect(provinces).toHaveLength(52);
    expect(provinces.map((p) => p.id)).toEqual(
      expect.arrayContaining(['province-ce', 'province-ml'])
    );
    // Ceuta/Melilla are memorable-tier question targets with no parent
    // community.
    expect(entity('province-ce')?.difficulty).toBe(4);
    expect(entity('province-ml')?.difficulty).toBe(4);
    expect(entity('province-ce')?.parentId).toBeUndefined();
    expect(entity('province-ml')?.parentId).toBeUndefined();
  });

  it('pins the capital of every province named differently from its capital', () => {
    // The other 40 provinces share their capital's name, so they get no entry.
    const capitals = spain
      .filter((e) => e.kind === 'province-capital')
      .map((e) => [e.parentId, e.names.es]);
    expect(capitals).toHaveLength(10);
    expect(Object.fromEntries(capitals)).toEqual({
      'province-vi': 'Vitoria-Gasteiz',
      'province-bi': 'Bilbao',
      'province-ss': 'Donostia-San Sebastián',
      'province-o': 'Oviedo',
      'province-s': 'Santander',
      'province-na': 'Pamplona',
      'province-pm': 'Palma',
      'province-gc': 'Las Palmas de Gran Canaria',
      'province-lo': 'Logroño',
      'province-cs': 'Castellón de la Plana',
    });
  });

  it('has 17 communities, all tier 1', () => {
    const communities = spain.filter((e) => e.kind === 'community');
    expect(communities).toHaveLength(17);
    for (const c of communities) expect(c.difficulty).toBe(1);
  });

  it('gives every entity exactly one valid tier', () => {
    // Stretched ladder: 1 · 4–5 · 5.5–6 (the 2–3 gap is the deliberate
    // "drill the simple concepts first" buffer).
    for (const e of [...world, ...spain]) {
      expect([1, 4, 5, 5.5, 6], e.id).toContain(e.difficulty);
    }
  });

  it('resolves every parentId to an existing entity', () => {
    for (const e of [...world, ...spain]) {
      if (e.parentId) {
        expect(entity(e.parentId), `${e.id} -> ${e.parentId}`).toBeDefined();
      }
    }
  });

  it('resolves every regionId to real path data', () => {
    const worldRegions = allRegionsIn(GEO_MAP_WORLD);
    const worldKeys = new Set([...worldRegions, ...Object.keys(GEO_MAP_WORLD.groups ?? {})]);
    const spainRegions = allRegionsIn(GEO_MAP_SPAIN);
    for (const e of world) {
      expect(worldKeys, e.id).toContain(e.regionId);
    }
    for (const e of spain) {
      if (e.kind === 'community') continue; // resolved via provinces below
      expect(spainRegions, e.id).toContain(e.regionId);
    }
  });

  it('gives every community at least one province whose regions exist', () => {
    const spainRegions = allRegionsIn(GEO_MAP_SPAIN);
    for (const c of spain.filter((e) => e.kind === 'community')) {
      const provinces = spain.filter((e) => e.kind === 'province' && e.parentId === c.id);
      expect(provinces.length, c.id).toBeGreaterThan(0);
      for (const p of provinces) {
        expect(spainRegions, p.id).toContain(p.regionId);
      }
    }
  });

  it('lists other correct names only for the multi-capital countries', () => {
    const accepted = GEO_ENTITIES.filter((e) => e.acceptedNames).map((e) => [e.id, e.acceptedNames]);
    // The displayed name is accepted anyway, so it is never repeated here.
    expect(Object.fromEntries(accepted)).toEqual({
      'capital-bdi': ['Bujumbura'],
      'capital-bol': ['La Paz'],
      'capital-lka': ['Sri Jayawardenapura Kotte'],
      'capital-zaf': ['Ciudad del Cabo', 'Bloemfontein'],
    });
  });

  it('covers every country with tier 4 or 5 and capitals with 5.5 or 6', () => {
    for (const e of world) {
      if (e.kind === 'country') expect([4, 5]).toContain(e.difficulty);
      if (e.kind === 'capital') expect([5.5, 6]).toContain(e.difficulty);
    }
    for (const e of spain) {
      if (e.kind === 'province') expect([4, 5]).toContain(e.difficulty);
      if (e.kind === 'province-capital') expect([5.5, 6]).toContain(e.difficulty);
    }
  });

  it('never leaks geo ids into the seeded word bank', () => {
    const geoIds = new Set([...world, ...spain].map((e) => e.id));
    const leaking = WORDS_ES.filter((w) => geoIds.has(w.id));
    expect(leaking).toEqual([]);
  });

  it('keeps the two banks disjoint by kind', () => {
    const worldKinds = new Set(world.map((e) => e.kind));
    const spainKinds = new Set(spain.map((e) => e.kind));
    expect([...worldKinds].filter((k) => spainKinds.has(k))).toEqual([]);
  });
});

describe('generated path data sanity', () => {
  /** All subpaths of a region, as coordinate arrays. */
  function subpaths(d: string): number[][][] {
    return d
      .split('M')
      .filter(Boolean)
      .map((sub) =>
        sub
          .replace('Z', '')
          .split('L')
          .map((pt) => pt.split(' ').map(Number))
      );
  }

  it('never leaves antimeridian wraps inside a subpath', () => {
    // Regression: Russia's far-east ring mixed x=180 and x=−179 vertices,
    // painting a spurious band across the whole Arctic.
    for (const [id, d] of GEO_MAP_WORLD.layers.flatMap((layer) => Object.entries(layer))) {
      for (const pts of subpaths(d)) {
        for (let i = 0; i < pts.length - 1; i++) {
          expect(Math.abs(pts[i + 1][0] - pts[i][0]), id).toBeLessThanOrEqual(180);
        }
      }
    }
  });

  it('places every inset region inside its frame', () => {
    // Regression: the inset transform Y anchor was wrong, so Canarias/Ceuta/
    // Melilla painted far outside the SVG canvas (invisible questions).
    for (const ins of GEO_MAP_SPAIN.insets ?? []) {
      const { x: tx, y: ty, scale: s } = ins.transform;
      // round6 rounding of the emitted transform can overshoot the frame by
      // ~1e-6 — tolerate that, nothing more.
      const EPSILON = 1e-3;
      for (const pts of subpaths(Object.values(ins.regions).join('M'))) {
        for (const [x, y] of pts) {
          const px = x * s + tx;
          const py = y * s + ty;
          expect(px, `${ins.id} x`).toBeGreaterThanOrEqual(ins.frame.x - EPSILON);
          expect(px, `${ins.id} x`).toBeLessThanOrEqual(ins.frame.x + ins.frame.w + EPSILON);
          expect(py, `${ins.id} y`).toBeGreaterThanOrEqual(ins.frame.y - EPSILON);
          expect(py, `${ins.id} y`).toBeLessThanOrEqual(ins.frame.y + ins.frame.h + EPSILON);
        }
      }
    }
  });
});

describe('continent close-ups', () => {
  const { views = {} } = GEO_MAP_WORLD;
  const viewsOf = (e: GeoEntity) => viewsShowing(regionsOf(e, world, GEO_MAP_WORLD), GEO_MAP_WORLD);
  const kind = (k: GeoEntity['kind']) => world.filter((e) => e.kind === k);

  it('has one for every continent but Antarctica', () => {
    const continents = kind('continent').map((e) => e.regionId);
    expect(Object.keys(views).toSorted()).toEqual(
      continents.filter((id) => id !== 'antarctica').toSorted()
    );
  });

  it('shows every country in the view of its continent, except Russia', () => {
    const elsewhere = kind('country').filter(
      (e) => viewsOf(e).join() !== e.parentId?.replace('continent-', '')
    );
    expect(elsewhere.map((e) => e.regionId)).toEqual(['rus']);
    expect(elsewhere.flatMap(viewsOf)).toEqual([]);
  });

  it('shows the continents that a view would cut on the whole map', () => {
    const whole = kind('continent').filter((e) => viewsOf(e).length === 0).map((e) => e.regionId);
    expect(whole.toSorted()).toEqual(['antarctica', 'asia', 'europe', 'north-america']);
  });

  it('frames the largest shape of every country it shows', () => {
    const area = (b: Box) => (b.right - b.left) * (b.bottom - b.top);
    for (const e of kind('country')) {
      const mainland = highlightBoxes(GEO_MAP_WORLD, regionsOf(e, world, GEO_MAP_WORLD))
        .reduce((a, b) => (area(b) > area(a) ? b : a));
      for (const id of viewsOf(e)) {
        expect(contains(viewBoxToBox(views[id].viewBox), mainland), `${id}: ${e.id}`).toBe(true);
      }
    }
  });
});

describe('geo-data exports', () => {
  it('exports every entity exactly once', () => {
    const ids = GEO_ENTITIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
