/**
 * Pure session helpers for the map exercises — no DB, no DOM, fully testable.
 *
 * The trick that keeps the engine unduplicated: geo entities are mapped to
 * pseudo-Words (`id` == GeoEntity.id), so the runner page, results screen,
 * attempts, SM-2, retry-mistakes and updateDifficultyAfterSession all work
 * unchanged. The generator branch in session-generator.ts feeds these helpers;
 * geo sessions come purely from the static banks and work on a fresh DB.
 */

import type { GeoEntity, GeoMapData } from '$lib/types/geo-types';
import type { ExerciseType, Language, Word } from '$lib/types';
import { GEO_BANKS, getGeoEntity, geoName, type MapExerciseType } from './geo-data';
import { wordDifficultyWeight, weightedPickIndex } from '$lib/engine/adaptive-difficulty';
import { shuffleArray } from '$lib/utils/shuffle';

/** The static entity bank of a map exercise (empty for non-map types). */
export function getGeoBank(exerciseType: ExerciseType | MapExerciseType): readonly GeoEntity[] {
  return (GEO_BANKS as Record<string, readonly GeoEntity[]>)[exerciseType] ?? [];
}

/** Map a geo entity to the pseudo-Word shape every exercise consumes. */
export function toPseudoWord(entity: GeoEntity, language: Language): Word {
  return {
    id: entity.id,
    word: geoName(entity, language),
    categories: [],
    language,
    image_url: '',
    has_image: false,
    definition: '',
    features: { category: '', function: '', location: '', properties: '', associations: '' },
    phonetic: { first_sound: '', syllables: 1, rhyming_word: '', first_phonemes: '' },
    difficulty: entity.difficulty,
    tags: [],
  };
}

/**
 * Build a geo session: SM-2-due entities first (bypass the difficulty cap,
 * exactly like due words), then a Gaussian-weighted fill around `level`.
 * Callers sort the result easy-to-hard (session-generator.sortByDifficulty).
 */
export function generateGeoSessionPlan(
  bank: readonly GeoEntity[],
  level: number,
  wordCount: number,
  dueIds: readonly string[],
  language: Language
): Word[] {
  const bankIds = new Set(bank.map((e) => e.id));
  const taken = new Set<string>();
  const chosen: GeoEntity[] = [];

  for (const id of dueIds) {
    if (chosen.length >= wordCount) break;
    if (!bankIds.has(id) || taken.has(id)) continue;
    taken.add(id);
    chosen.push(getGeoEntity(id)!);
  }

  // Repeat until full: a pass can drop slots to dried-out tiers (e.g. all
  // seven continents taken); the next pass re-weights over what remains.
  while (chosen.length < wordCount) {
    const before = chosen.length;
    takeWeightedByTier(bank, level, wordCount - chosen.length, taken, chosen);
    if (chosen.length === before) break; // bank exhausted
  }

  return chosen.map((e) => toPseudoWord(e, language));
}

/**
 * Fill a session from the bank, tier-aware.
 *
 * weightedSampleByDifficulty weights ENTITIES, which assumes roughly balanced
 * pools per difficulty — true for the word bank, false here (7 continents vs
 * 167 countries vs 120 capitals). Weighting entities directly would drown the
 * continents statistically even at level 1.0. Instead we weight the five
 * TIERS with the very same Gaussian weight function (no new difficulty
 * machinery — the same σ and level semantics), then draw an unused entity
 * uniformly within the chosen tier. A dried-out tier drops out of the draw,
 * so its slots flow to the neighbouring tiers naturally.
 */
function takeWeightedByTier(
  bank: readonly GeoEntity[],
  level: number,
  count: number,
  taken: Set<string>,
  chosen: GeoEntity[]
): void {
  const byTier = new Map<number, { unused: GeoEntity[]; used: GeoEntity[] }>();
  const bucketOf = (e: GeoEntity) => {
    let b = byTier.get(e.difficulty);
    if (!b) {
      b = { unused: [], used: [] };
      byTier.set(e.difficulty, b);
    }
    return b;
  };
  for (const e of bank) {
    const b = bucketOf(e);
    if (taken.has(e.id)) b.used.push(e);
    else b.unused.push(e);
  }
  // One tier per slot, drawn with the same Gaussian weight function (per-slot
  // draws, i.e. with replacement across slots — the tier distribution is the
  // point, not entity uniqueness). A tier whose entities are all taken stays
  // in the draw and REPEATS one — with only seven continents, a level-1
  // session must drill continents again rather than leaking country
  // questions to fill the session.
  for (let i = 0; i < count; i++) {
    const available = [...byTier.entries()].filter(
      ([, b]) => b.unused.length > 0 || b.used.length > 0
    );
    if (available.length === 0) break;
    const pick = weightedPickIndex(available.map(([t]) => wordDifficultyWeight(t, level)));
    const bucket = available[pick][1];
    if (bucket.unused.length > 0) {
      const entity = bucket.unused.splice(Math.floor(Math.random() * bucket.unused.length), 1)[0];
      taken.add(entity.id);
      bucket.used.push(entity);
      chosen.push(entity);
    } else {
      // Dry tier: repeat one of its taken entities. It is already in `used`
      // (and `taken`) — re-pushing would bias future repeat picks.
      chosen.push(bucket.used[Math.floor(Math.random() * bucket.used.length)]);
    }
  }
}

/**
 * Every accepted answer spelling for an entity in a session: the localized
 * display name plus (for capitals) all sibling spellings in `capitals`, which
 * hold the Spanish forms — e.g. Vienna (en display) is accepted alongside the
 * canonical "Viena".
 */
export function acceptedAnswers(entity: GeoEntity, language: Language): string[] {
  const display = geoName(entity, language).toLowerCase();
  return [...new Set([display, ...(entity.capitals ?? []).map((c) => c.toLowerCase())])];
}

/** i18n prompt for an entity; capital questions name the parent shape. */
export function geoQuestionKey(
  entity: GeoEntity,
  language: Language
): { key: string; params?: Record<string, string> } {
  switch (entity.kind) {
    case 'continent':
      return { key: 'exercises.world_map.prompt_continent' };
    case 'country':
      return { key: 'exercises.world_map.prompt_country' };
    case 'capital':
      return {
        key: 'exercises.world_map.prompt_capital',
        params: { name: parentName(entity, language) },
      };
    case 'community':
      return { key: 'exercises.spain_map.prompt_community' };
    case 'province':
      return { key: 'exercises.spain_map.prompt_province' };
    case 'province-capital':
      return {
        key: 'exercises.spain_map.prompt_capital',
        params: { name: parentName(entity, language) },
      };
  }
}

function parentName(entity: GeoEntity, language: Language): string {
  const parent = entity.parentId ? getGeoEntity(entity.parentId) : undefined;
  // Capital entities always have a resolvable parent (tested invariant).
  return geoName(parent!, language);
}

/**
 * Build the 4-option multiple choice for an entity (answer + 3 distractors).
 *
 * Distractors are same-kind entities, preferring same parent (same continent /
 * community) and nearby tier, and — when the same-parent pool allows it —
 * avoiding names that share the answer's first letters (España/Eslovaquia/
 * Eslovenia). Sibling accepted capitals (Pretoria vs Ciudad del Cabo) are never
 * offered in the same round.
 */
export function buildGeoOptions(
  answer: GeoEntity,
  bank: readonly GeoEntity[],
  language: Language,
  count = 3
): string[] {
  const answerName = geoName(answer, language);
  const answerLower = answerName.toLowerCase();
  const forbidden = new Set<string>((answer.capitals ?? []).map((c) => c.toLowerCase()));

  // Precompute each candidate's display name + score exactly once (the sort
  // comparator would otherwise recompute them ~n·log n times per question).
  // Two shared initial letters (Es-paña / Es-lovaquia / Es-lovenia) is the
  // confusion signal for this audience — three would miss the canonical example.
  const sharesPrefix = (a: string, b: string) =>
    a.length > 2 && b.length > 2 && a.slice(0, 2).toLowerCase() === b.slice(0, 2).toLowerCase();

  type Scored = { entity: GeoEntity; name: string; score: number };
  const candidates: Scored[] = [];
  for (const e of bank) {
    if (e.kind !== answer.kind || e.id === answer.id) continue;
    const name = geoName(e, language);
    const lower = name.toLowerCase();
    if (lower === answerLower || forbidden.has(lower)) continue;
    if (e.capitals?.some((c) => c.toLowerCase() === answerLower)) continue;
    // Sibling capitals of the same country never co-appear.
    if (answer.kind === 'capital' && e.parentId === answer.parentId) continue;
    candidates.push({
      entity: e,
      name,
      score:
        (e.parentId === answer.parentId ? 0 : 100) +
        Math.abs(e.difficulty - answer.difficulty) * 10 +
        // Prefix-sharers rank below every non-sharer, even cross-parent ones —
        // the confusion cost beats the proximity gain.
        (sharesPrefix(name, answerName) ? 500 : 0),
    });
  }

  // Shuffle first: the subsequent stable sort keeps a random order within each
  // preference class, so sessions vary while distractor quality holds.
  const distractors = shuffleArray(candidates)
    .sort((a, b) => a.score - b.score)
    .slice(0, count)
    .map((c) => c.name);

  return shuffleArray([answerName, ...distractors]);
}

/**
 * Region ids to highlight for an entity on its map. World continents/`rus`
 * resolve through generated groups (the Urals split means Europe/Asia own
 * different halves of Russia); Spanish communities resolve through their
 * member provinces.
 */
export function highlightRegionIds(entity: GeoEntity, map: GeoMapData): string[] {
  if (map.groups?.[entity.mapRegionId]) return map.groups[entity.mapRegionId];
  if (entity.kind === 'community') {
    return getGeoBank('spain-map')
      .filter((e) => e.kind === 'province' && e.parentId === entity.id)
      .map((e) => e.mapRegionId);
  }
  return [entity.mapRegionId];
}
