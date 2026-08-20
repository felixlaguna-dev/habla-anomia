// Types for the static geography data (map-naming exercises).

import type { Language } from '$lib/types';
export type { Language } from '$lib/types';

/** The four app locales. A missing locale falls back to `es` (baked by `n()` in geo-data.ts). */
export type LocaleNames = Record<Language, string>;

export type GeoKind =
  | 'continent'
  | 'country'
  | 'capital'
  | 'community'
  | 'province'
  | 'province-capital';

/**
 * One askable geography fact. `difficulty` IS the tier (see geo-data.ts
 * header). `mapRegionId` links to the generated path data; capital entities
 * reuse their parent's region so the question highlights the parent shape.
 */
export interface GeoEntity {
  /** Stable, language-independent id — doubles as the pseudo-Word id. */
  id: string;
  kind: GeoKind;
  names: LocaleNames;
  /**
   * The tier, stretched so the ramp drills the simple concepts hard:
   * 1 = continents/communities · 4–5 = countries/provinces · 6–7 = capitals.
   * The gap below 4 keeps early levels serving continents almost exclusively.
   */
  difficulty: number;
  /** country → continent, capital → country, province → community. */
  parentId?: string;
  /**
   * ALL accepted spellings of this capital (Sudáfrica: Pretoria / Ciudad del
   * Cabo / Bloemfontein; Bolivia: Sucre / La Paz). The localized `names` entry
   * is the one displayed; siblings are never offered as distractors.
   */
  capitals?: string[];
  /** Region (or group) id in geo-paths-world.ts / geo-paths-spain.ts. */
  mapRegionId: string;
}

/** Shared viewBox + region/group/inset layout emitted by scripts/generate-geo-maps.mjs. */
export interface GeoMapInset {
  /** Inset id — the keyed-each key; frames carry no label (labels would leak answers). */
  id: string;
  /** Frame rectangle in the parent SVG's coordinate space. */
  frame: { x: number; y: number; w: number; h: number };
  /** Transform placing the inset regions into the frame. */
  transform: string;
  regions: Record<string, string>;
}

export interface GeoMapData {
  /** SVG viewBox for the whole figure. */
  viewBox: string;
  /** Main-frame region paths keyed by region id (e.g. 'esp', 'vi'). */
  regions: Record<string, string>;
  /** Group ids → member region ids (world: continents + the Russia pair). */
  groups?: Record<string, string[]>;
  /** Extra frames (Canarias; Ceuta; Melilla) with their own zoomed regions. */
  insets?: GeoMapInset[];
}
