import { describe, it, expect } from 'vitest';
import { GEO_BANKS, getGeoEntity, GEO_ENTITIES } from './geo-data';
import { GEO_MAP_WORLD } from './geo-paths-world';
import { GEO_MAP_SPAIN } from './geo-paths-spain';
import { WORDS_ES } from '$lib/data/words-es';
import type { GeoEntity } from '$lib/types/geo-types';

const world = GEO_BANKS['world-map'];
const spain = GEO_BANKS['spain-map'];

const allRegionsIn = (map: typeof GEO_MAP_WORLD) => {
  const ids = new Set(Object.keys(map.regions));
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
    // Ceuta/Melilla are tier-2 question targets with no parent community.
    expect(getGeoEntity('province-ce')?.difficulty).toBe(2);
    expect(getGeoEntity('province-ml')?.difficulty).toBe(2);
    expect(getGeoEntity('province-ce')?.parentId).toBeUndefined();
    expect(getGeoEntity('province-ml')?.parentId).toBeUndefined();
  });

  it('has 17 communities, all tier 1', () => {
    const communities = spain.filter((e) => e.kind === 'community');
    expect(communities).toHaveLength(17);
    for (const c of communities) expect(c.difficulty).toBe(1);
  });

  it('gives every entity exactly one valid tier', () => {
    for (const e of [...world, ...spain]) {
      expect([1, 2, 3, 4, 5], e.id).toContain(e.difficulty);
    }
  });

  it('resolves every parentId to an existing entity', () => {
    for (const e of [...world, ...spain]) {
      if (e.parentId) {
        expect(getGeoEntity(e.parentId), `${e.id} -> ${e.parentId}`).toBeDefined();
      }
    }
  });

  it('resolves every mapRegionId to real path data', () => {
    const worldRegions = allRegionsIn(GEO_MAP_WORLD);
    const worldKeys = new Set([...worldRegions, ...Object.keys(GEO_MAP_WORLD.groups ?? {})]);
    const spainRegions = allRegionsIn(GEO_MAP_SPAIN);
    for (const e of world) {
      expect(worldKeys, e.id).toContain(e.mapRegionId);
    }
    for (const e of spain) {
      if (e.kind === 'community') continue; // resolved via provinces below
      expect(spainRegions, e.id).toContain(e.mapRegionId);
    }
  });

  it('gives every community at least one province whose regions exist', () => {
    const spainRegions = allRegionsIn(GEO_MAP_SPAIN);
    for (const c of spain.filter((e) => e.kind === 'community')) {
      const provinces = spain.filter((e) => e.kind === 'province' && e.parentId === c.id);
      expect(provinces.length, c.id).toBeGreaterThan(0);
      for (const p of provinces) {
        expect(spainRegions, p.id).toContain(p.mapRegionId);
      }
    }
  });

  it('keeps capital entities with non-empty accepted-capital lists', () => {
    for (const e of [...world, ...spain]) {
      if (e.kind === 'capital' || e.kind === 'province-capital') {
        expect(e.capitals, e.id).toBeDefined();
        expect(e.capitals!.length, e.id).toBeGreaterThan(0);
        // The displayed Spanish name is always an accepted answer.
        expect(e.capitals!, e.id).toContain(e.names.es);
      }
    }
  });

  it('covers every country with tier 2 or 3 and capitals with 4 or 5', () => {
    for (const e of world) {
      if (e.kind === 'country') expect([2, 3]).toContain(e.difficulty);
      if (e.kind === 'capital') expect([4, 5]).toContain(e.difficulty);
    }
    for (const e of spain) {
      if (e.kind === 'province') expect([2, 3]).toContain(e.difficulty);
      if (e.kind === 'province-capital') expect([4, 5]).toContain(e.difficulty);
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

  it('names the multi-capital edge cases', () => {
    const zaf = getGeoEntity('capital-zaf');
    expect(zaf?.capitals).toEqual(['Pretoria', 'Ciudad del Cabo', 'Bloemfontein']);
    const bol = getGeoEntity('capital-bol');
    expect(bol?.capitals).toEqual(['Sucre', 'La Paz']);
  });
});

describe('geo-data exports', () => {
  it('exports every entity exactly once', () => {
    const ids = GEO_ENTITIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
