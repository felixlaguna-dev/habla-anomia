import { describe, it, expect } from 'vitest';
import {
  getGeoBank,
  toPseudoWord,
  generateGeoSessionPlan,
  buildGeoOptions,
  geoQuestionKey,
  highlightRegionIds,
  acceptedAnswers,
} from './geo-session';
import { getGeoEntity, geoName } from './geo-data';
import { GEO_MAP_WORLD } from './geo-paths-world';
import { GEO_MAP_SPAIN } from './geo-paths-spain';
import type { GeoEntity, LocaleNames } from '$lib/types/geo-types';

const world = getGeoBank('world-map');
const spain = getGeoBank('spain-map');

/** Tiny synthetic bank for deterministic distractor-preference tests. */
function entity(
  id: string,
  kind: GeoEntity['kind'],
  difficulty: GeoEntity['difficulty'],
  es: string,
  parentId?: string,
  capitals?: string[]
): GeoEntity {
  const names: LocaleNames = { es, ca: es, eu: es, en: es };
  return { id, kind, names, difficulty, parentId, capitals, mapRegionId: id };
}

describe('buildGeoOptions', () => {
  it('returns the answer plus same-kind distractors', () => {
    const esp = getGeoEntity('country-esp')!;
    for (let i = 0; i < 20; i++) {
      const options = buildGeoOptions(esp, world, 'es');
      expect(options).toHaveLength(4);
      expect(options).toContain('España');
    }
  });

  it('never offers sibling accepted capitals in the same round', () => {
    const zaf = getGeoEntity('capital-zaf')!; // Pretoria / Ciudad del Cabo / Bloemfontein
    for (let i = 0; i < 20; i++) {
      const options = buildGeoOptions(zaf, world, 'es');
      expect(options).toContain('Pretoria');
      expect(options).not.toContain('Ciudad del Cabo');
      expect(options).not.toContain('Bloemfontein');
    }
    const bol = getGeoEntity('capital-bol')!; // Sucre / La Paz
    for (let i = 0; i < 20; i++) {
      const options = buildGeoOptions(bol, world, 'es');
      expect(options).toContain('Sucre');
      expect(options).not.toContain('La Paz');
    }
  });

  it('prefers same-parent, nearby-tier, non-shared-prefix distractors', () => {
    // Same-parent pool has exactly three non-prefix-sharing candidates.
    const bank: GeoEntity[] = [
      entity('a', 'country', 2, 'España', 'continent-europe'),
      entity('b', 'country', 2, 'Eslovaquia', 'continent-europe'),
      entity('c', 'country', 2, 'Eslovenia', 'continent-europe'),
      entity('d', 'country', 2, 'Portugal', 'continent-europe'),
      entity('f', 'country', 2, 'Perú', 'continent-south-america'),
    ];
    const options = buildGeoOptions(bank[0], bank, 'es');
    // Portugal (same parent) and Perú (no shared prefix) beat both prefix
    // sharers; at most one of Eslovaquia/Eslovenia fills the last slot.
    expect(options).toEqual(expect.arrayContaining(['España', 'Portugal', 'Perú']));
    const prefixSharers = options.filter((o) => o === 'Eslovaquia' || o === 'Eslovenia');
    expect(prefixSharers.length).toBeLessThanOrEqual(1);
  });

  it('respects same-parent preference statistically', () => {
    const esp = getGeoEntity('country-esp')!;
    let sameContinent = 0;
    const europeIds = new Set(
      world.filter((e) => e.kind === 'country' && e.parentId === 'continent-europe').map((e) => e.id)
    );
    for (let i = 0; i < 60; i++) {
      for (const opt of buildGeoOptions(esp, world, 'es').slice()) {
        const match = world.find(
          (e) => e.kind === 'country' && geoName(e, 'es') === opt && e.id !== 'country-esp'
        );
        if (match && europeIds.has(match.id)) sameContinent++;
      }
    }
    // 3 distractors × 60 rounds = 180 picks; same-parent candidates are ~40 of
    // 167 countries, so unbiased picking would land ~25% (~44). Expect a clear
    // majority of European distractors.
    expect(sameContinent).toBeGreaterThan(100);
  });

  it('falls back gracefully when the pool is smaller than the count', () => {
    const tiny = [
      entity('a', 'continent', 1, 'Europa'),
      entity('b', 'continent', 1, 'Asia'),
    ];
    const options = buildGeoOptions(tiny[0], tiny, 'es');
    expect(options).toHaveLength(2);
    expect(options).toContain('Europa');
  });
});

describe('generateGeoSessionPlan', () => {
  it('serves almost only tier-1 at level 1.0 (the 2-3 gap drills continents)', () => {
    for (const bank of [world, spain]) {
      let tier1 = 0;
      let total = 0;
      for (let i = 0; i < 30; i++) {
        const words = generateGeoSessionPlan(bank, 1.0, 10, [], 'es');
        for (const w of words) {
          total++;
          if (w.difficulty === 1) tier1++;
        }
      }
      // The stretched ladder leaves a 2-3 gap below the country tiers, so at
      // level 1.0 the nearest competitor (tier 4) carries ~0.001 weight.
      expect(tier1 / total).toBeGreaterThan(0.95);
    }
  });

  it('reaches the country/capital tiers at level 5.0', () => {
    for (const bank of [world, spain]) {
      let high = 0;
      let total = 0;
      for (let i = 0; i < 30; i++) {
        const words = generateGeoSessionPlan(bank, 5.0, 10, [], 'es');
        for (const w of words) {
          total++;
          if (w.difficulty >= 4) high++;
        }
      }
      // At max level the tier-1 weight is ~0: almost everything is 4–7.
      expect(high / total).toBeGreaterThan(0.9);
    }
  });

  it('prioritizes SM-2-due ids and never exceeds the session length', () => {
    const due = ['capital-zaf', 'continent-europe', 'province-vi', 'country-xxx'];
    const words = generateGeoSessionPlan(world, 5.0, 10, due, 'es');
    expect(words.map((w) => w.id)).toContain('capital-zaf');
    expect(words.map((w) => w.id)).toContain('continent-europe');
    expect(words).toHaveLength(10);
    // At a high level every tier pool is deep, so no repeats are needed.
    expect(new Set(words.map((w) => w.id)).size).toBe(10);
    // Ids outside the bank are ignored.
    expect(words.map((w) => w.id)).not.toContain('country-xxx');
  });

  it('maps entities to pseudo-words that never look seeded', () => {
    const w = toPseudoWord(getGeoEntity('country-esp')!, 'en');
    expect(w.id).toBe('country-esp');
    expect(w.word).toBe('Spain');
    expect(w.categories).toEqual([]);
    expect(w.has_image).toBe(false);
    expect(w.difficulty).toBe(4);
    expect(w.language).toBe('en');
    const wEu = toPseudoWord(getGeoEntity('country-esp')!, 'eu');
    expect(wEu.word).toBe('Espainia');
  });
});

describe('acceptedAnswers', () => {
  const LOCALES = ['es', 'ca', 'eu', 'en'] as const;

  it('accepts the localized display name for EVERY entity in EVERY locale', () => {
    // Regression: capitals[] holds Spanish spellings — in en, "Vienna" was
    // rejected because the list only contained "Viena" (84 world entities
    // were unanswerable in en before this).
    for (const bank of [world, spain]) {
      for (const e of bank) {
        for (const lang of LOCALES) {
          const accepted = acceptedAnswers(e, lang);
          expect(accepted, `${e.id}/${lang}`).toContain(geoName(e, lang).toLowerCase());
        }
      }
    }
  });

  it('accepts sibling spellings for multi-capital countries', () => {
    expect(acceptedAnswers(getGeoEntity('capital-zaf')!, 'es')).toEqual(
      expect.arrayContaining(['ciudad del cabo', 'bloemfontein'])
    );
  });
});

describe('geoQuestionKey', () => {
  it('keys each kind to its prompt', () => {
    expect(geoQuestionKey(getGeoEntity('continent-europe')!, 'es').key).toBe(
      'exercises.world_map.prompt_continent'
    );
    expect(geoQuestionKey(getGeoEntity('country-esp')!, 'es').key).toBe(
      'exercises.world_map.prompt_country'
    );
    const cap = geoQuestionKey(getGeoEntity('capital-esp')!, 'ca');
    expect(cap.key).toBe('exercises.world_map.prompt_capital');
    expect(cap.params?.name).toBe('Espanya');
    expect(geoQuestionKey(getGeoEntity('community-madrid')!, 'es').key).toBe(
      'exercises.spain_map.prompt_community'
    );
    expect(geoQuestionKey(getGeoEntity('province-vi')!, 'es').key).toBe(
      'exercises.spain_map.prompt_province'
    );
    const pCap = geoQuestionKey(getGeoEntity('capital-province-ss')!, 'en');
    expect(pCap.key).toBe('exercises.spain_map.prompt_capital');
    expect(pCap.params?.name).toBe('Gipuzkoa');
  });
});

describe('highlightRegionIds', () => {
  it('splits Russia per continent: Europe owns the west half only', () => {
    const europe = highlightRegionIds(getGeoEntity('continent-europe')!, GEO_MAP_WORLD);
    const asia = highlightRegionIds(getGeoEntity('continent-asia')!, GEO_MAP_WORLD);
    expect(europe).toContain('rus-w');
    expect(europe).not.toContain('rus-e');
    expect(asia).toContain('rus-e');
    expect(asia).not.toContain('rus-w');
  });

  it('highlights the whole Russia pair for the country question', () => {
    expect(highlightRegionIds(getGeoEntity('country-rus')!, GEO_MAP_WORLD)).toEqual([
      'rus-w',
      'rus-e',
    ]);
  });

  it('resolves communities through their provinces', () => {
    expect(highlightRegionIds(getGeoEntity('community-canarias')!, GEO_MAP_SPAIN).sort()).toEqual(
      ['gc', 'tf']
    );
    expect(
      highlightRegionIds(getGeoEntity('community-pais-vasco')!, GEO_MAP_SPAIN).sort()
    ).toEqual(['bi', 'ss', 'vi']);
  });

  it('resolves capitals to the parent shape', () => {
    expect(highlightRegionIds(getGeoEntity('capital-esp')!, GEO_MAP_WORLD)).toEqual(['esp']);
    expect(highlightRegionIds(getGeoEntity('capital-province-bi')!, GEO_MAP_SPAIN)).toEqual(['bi']);
  });
});
