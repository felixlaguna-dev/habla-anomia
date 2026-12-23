/**
 * Static bone bank for the skeleton figure (skeleton-paths.ts).
 *
 * This file is pure data — no IndexedDB, no seeding, like geo-data.ts.
 *
 * `difficulty` is the tier, from how well Spaniards aged 60+ know the word
 * (Aguasvivas 2018) and how easily the bone is confused:
 *   1 = familiar word and place
 *   2 = known word, uncertain place
 *   3 = technical or confusable with a neighbour
 *
 * `mapRegionId` is a region id, except for the phalanges: one word for the
 * bones of both fingers and toes, so they resolve to a group of two regions.
 *
 * Held back: the carpus (only about half recognise the word) and calcaneus /
 * talus (not separable in a front view).
 *
 * Catalan names follow the Gran Diccionari de la llengua catalana. Basque names
 * follow the Elhuyar ZTH dictionary, preferring the form that also has an entry
 * in Euskaltzaindiaren Hiztegia. `ipurtezurra` is left out on purpose: it is
 * used for the sacrum but defined as the bone where the spine ends (coccyx).
 */
import type { BoneEntity, GeoMapData, LocaleNames } from '$lib/types/geo-types';

export const BONES: readonly BoneEntity[] = [
  // ── Tier 1 ──
  bone('cranium', 1, { es: 'cráneo', ca: 'crani', eu: 'garezurra', en: 'skull' }, ['kranioa', 'burezurra', 'cranium']),
  bone('mandible', 1, { es: 'mandíbula', ca: 'mandíbula', eu: 'baraila', en: 'jaw' }, ['maxilar inferior', 'maxil·lar inferior', 'mandible', 'jawbone']),
  bone('ribs', 1, { es: 'costillas', ca: 'costelles', eu: 'saihets-hezurrak', en: 'ribs' }),
  bone('spine', 1, { es: 'columna vertebral', ca: 'columna vertebral', eu: 'bizkarrezurra', en: 'spine' }, ['espina dorsal', 'raquis', 'backbone', 'vertebral column']),
  bone('clavicle', 1, { es: 'clavícula', ca: 'clavícula', eu: 'klabikula', en: 'collarbone' }, ['lepauztaia', 'clavicle']),
  bone('pelvis', 1, { es: 'pelvis', ca: 'pelvis', eu: 'pelbisa', en: 'pelvis' }),
  bone('femur', 1, { es: 'fémur', ca: 'fèmur', eu: 'femurra', en: 'femur' }, ['izterrezurra', 'thigh bone']),
  bone('patella', 1, { es: 'rótula', ca: 'ròtula', eu: 'belaunezurra', en: 'kneecap' }, ['patela', 'errotula', 'belaunburua', 'patella']),

  // ── Tier 2 ──
  bone('sternum', 2, { es: 'esternón', ca: 'estern', eu: 'bularrezurra', en: 'sternum' }, ['estèrnum', 'breastbone']),
  bone('scapula', 2, { es: 'omóplato', ca: 'omòplat', eu: 'eskapula', en: 'shoulder blade' }, ['escápula', 'escàpula', 'omoplatoa', 'sorbalda-hezurra', 'scapula']),
  bone('humerus', 2, { es: 'húmero', ca: 'húmer', eu: 'besahezurra', en: 'humerus' }, ['humeroa']),
  bone('tibia', 2, { es: 'tibia', ca: 'tíbia', eu: 'tibia', en: 'tibia' }, ['berna-hezurra', 'shin bone']),

  // ── Tier 3 ──
  bone('sacrum', 3, { es: 'sacro', ca: 'sacre', eu: 'sakroa', en: 'sacrum' }, ['hueso sacro', 'hezur sakroa', 'errain-hezurra']),
  bone('coccyx', 3, { es: 'coxis', ca: 'còccix', eu: 'uzkornoa', en: 'coccyx' }, ['cóccix', 'kokzixa', 'tailbone']),
  bone('radius', 3, { es: 'radio', ca: 'radi', eu: 'erradioa', en: 'radius' }),
  bone('ulna', 3, { es: 'cúbito', ca: 'cúbit', eu: 'kubitua', en: 'ulna' }, ['ulna']),
  bone('phalanges', 3, { es: 'falanges', ca: 'falanges', eu: 'falangeak', en: 'phalanges' }),
  bone('metacarpals', 3, { es: 'metacarpo', ca: 'metacarp', eu: 'metakarpoa', en: 'metacarpus' }),
  bone('fibula', 3, { es: 'peroné', ca: 'peroné', eu: 'peronea', en: 'fibula' }, ['fíbula', 'calf bone']),
  bone('metatarsals', 3, { es: 'metatarso', ca: 'metatars', eu: 'metatartsoa', en: 'metatarsus' }),
  bone('tarsals', 3, { es: 'tarso', ca: 'tars', eu: 'tartsoa', en: 'tarsus' }),
];

/**
 * Neighbours whose names or places are easily swapped. Keep a pair apart while
 * either bone is new; use it as a hard distractor once both are stable.
 */
export const CONFUSABLE_BONES: readonly (readonly [string, string])[] = [
  ['bone-tibia', 'bone-fibula'],
  ['bone-radius', 'bone-ulna'],
  ['bone-metacarpals', 'bone-metatarsals'],
];

/**
 * The close-up views that show a bone. The figure is the only record of this,
 * because its view boxes are computed from the regions they frame. The phalanges
 * have two views (hand and foot), every other bone one.
 */
export function boneViews(bone: BoneEntity, figure: GeoMapData): string[] {
  const regionIds = figure.groups?.[bone.mapRegionId] ?? [bone.mapRegionId];
  return Object.entries(figure.views ?? {})
    .filter(([, view]) => regionIds.some((id) => view.regions.includes(id)))
    .map(([id]) => id);
}

function bone(
  mapRegionId: string, difficulty: 1 | 2 | 3, names: LocaleNames, acceptedNames: string[] = []
): BoneEntity {
  return { id: `bone-${mapRegionId}`, kind: 'bone', names, difficulty, mapRegionId, acceptedNames };
}
