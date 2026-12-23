// Types for the static figure data: maps (geography) and the skeleton (anatomy).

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
 * One askable part of a figure — the shape every figure game shares, whatever
 * the figure shows. `mapRegionId` links it to the generated path data.
 */
export interface FigureEntity<Kind extends string> {
  /** Stable, language-independent id — doubles as the pseudo-Word id. */
  id: string;
  kind: Kind;
  names: LocaleNames;
  /** The tier; each bank documents its own ladder. */
  difficulty: number;
  /** Region (or group) id in the figure's generated path module. */
  mapRegionId: string;
}

/**
 * One askable geography fact. The tier ladder is stretched so the ramp drills
 * the simple concepts hard (see geo-data.ts header):
 * 1 = continents/communities · 4–5 = countries/provinces · 6–7 = capitals.
 * The gap below 4 keeps early levels serving continents almost exclusively.
 * Capital entities reuse their parent's region so the question highlights the
 * parent shape.
 */
export interface GeoEntity extends FigureEntity<GeoKind> {
  /** country → continent, capital → country, province → community. */
  parentId?: string;
  /**
   * ALL accepted spellings of this capital (Sudáfrica: Pretoria / Ciudad del
   * Cabo / Bloemfontein; Bolivia: Sucre / La Paz). The localized `names` entry
   * is the one displayed; siblings are never offered as distractors.
   */
  capitals?: string[];
}

/** One askable bone. Its body region is the figure view that frames it (see `boneViews`). */
export interface BoneEntity extends FigureEntity<'bone'> {
  /** Other correct names, in any locale — never offered as distractors. */
  acceptedNames: string[];
}

/**
 * Shared figure layout, emitted by scripts/generate-geo-maps.mjs and
 * scripts/generate-skeleton.mjs.
 */
export interface GeoMapInset {
  /** Inset id — the keyed-each key; frames carry no label (labels would leak answers). */
  id: string;
  /** Frame rectangle in the parent SVG's coordinate space. */
  frame: { x: number; y: number; w: number; h: number };
  /** Transform placing the inset regions into the frame. */
  transform: string;
  regions: Record<string, string>;
}

export interface GeoMapView {
  /** Replaces the figure's viewBox to show this part enlarged. */
  viewBox: string;
  /** Regions framed whole; of a paired region, at least one side. */
  regions: string[];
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
  /** Close-ups: view id → a tighter viewBox on the same regions, and what it frames. */
  views?: Record<string, GeoMapView>;
}
