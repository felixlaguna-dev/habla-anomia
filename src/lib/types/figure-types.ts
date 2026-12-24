// Types for the static figure data: maps (geography) and the skeleton (anatomy).

import type { Language } from '$lib/types';
export type { Language } from '$lib/types';

/** A text in the four app locales. A missing locale falls back to `es` (baked by `n()` in geo-data.ts). */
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
 * the figure shows.
 */
export interface FigureEntity<Kind extends string> {
  /** Stable, language-independent id — also the id of its Item. */
  id: string;
  kind: Kind;
  names: LocaleNames;
  /** The tier; each bank documents its own ladder. */
  difficulty: number;
  /**
   * Region (or group) id in the figure's generated path module. An entity with
   * no shape of its own is drawn as the entities whose parent it is.
   */
  regionId: string;
  /** The entity this one belongs to: country → continent, capital → country, province → community. */
  parentId?: string;
  /**
   * Other correct names, in any locale — accepted as answers, never offered as
   * distractors. The displayed `names` entry is always accepted, so it is not
   * repeated here; a name displayed in one locale is listed only when it is
   * also correct in another ("ulna" for cúbito). Absent when there are none.
   */
  acceptedNames?: string[];
  /**
   * What helps to retrieve the name: what it does or where it is. Without one,
   * the help is the entity it belongs to.
   */
  description?: LocaleNames;
}

/**
 * One askable geography fact. The tier ladder is stretched so the ramp drills
 * the simple concepts hard (see geo-data.ts header):
 * 1 = continents/communities · 4–5 = countries/provinces · 5.5–6 = capitals.
 * The gap below 4 keeps early levels serving continents almost exclusively.
 * Capital entities reuse their parent's region so the question highlights the
 * parent shape.
 */
export type GeoEntity = FigureEntity<GeoKind>;

/** One askable bone. Its body region is the figure view that frames it (see `viewsShowing`). */
export type BoneEntity = FigureEntity<'bone'> & { description: LocaleNames };

/**
 * Region paths keyed by region id (e.g. 'esp', 'femur'). Regions of one layer
 * never cover each other; at most they share a border.
 */
export type FigureLayer = Record<string, string>;

/**
 * Shared figure layout, emitted by scripts/generate-geo-maps.mjs and
 * scripts/generate-skeleton.mjs.
 */
export interface FigureInset {
  /** Inset id — the keyed-each key; frames carry no label (labels would leak answers). */
  id: string;
  /** Frame rectangle in the parent SVG's coordinate space. */
  frame: { x: number; y: number; w: number; h: number };
  /** Placement of the inset regions in the frame: scaled, then moved by x, y. */
  transform: { x: number; y: number; scale: number };
  regions: FigureLayer;
}

export interface FigureView {
  /** Replaces the figure's viewBox to show this part enlarged. */
  viewBox: string;
  /**
   * The regions this view is made for. Of a paired bone it may frame one side
   * only; a region too far-flung for it is not framed whole (see `viewsShowing`).
   */
  regions: string[];
}

export interface FigureData {
  /** SVG viewBox for the whole figure. */
  viewBox: string;
  /**
   * Main-frame regions as a stack of layers, back to front. A map is a single
   * layer; every bone is a layer of its own, because bones cover each other.
   */
  layers: FigureLayer[];
  /** Group ids → member region ids (world: continents + the Russia pair). */
  groups?: Record<string, string[]>;
  /** Extra frames (Canarias; Ceuta; Melilla) with their own zoomed regions. */
  insets?: FigureInset[];
  /** Close-ups: view id → a tighter viewBox on the same regions, and what it frames. */
  views?: Record<string, FigureView>;
}
