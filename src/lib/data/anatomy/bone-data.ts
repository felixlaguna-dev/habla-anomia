/**
 * Static bone bank for the skeleton figure (skeleton-paths.ts).
 *
 * This file is pure data — no IndexedDB, no seeding, like geo-data.ts.
 *
 * `difficulty` is the tier, from how well Spaniards aged 60+ know the word
 * (Aguasvivas 2018) and how easily the bone is confused:
 *   1 = familiar word and place
 *   2 = known word, uncertain place
 *   4 = technical or confusable with a neighbour
 * The empty 3 is on purpose, like the gap in geo-data.ts: an item more than 2
 * above the patient's level is out of reach (engine/selection.ts). A new
 * patient, at level 1, starts with the twelve known words and meets the
 * technical ones on reaching level 2: after one session of 85% right, never
 * while sessions stay under 60%. Someone with a history in other exercises
 * starts at level 2 or above, so the technical ones may follow as soon as the
 * known ones have been introduced, whatever the score.
 *
 * `regionId` is a region id, except for the phalanges: one word for the
 * bones of both fingers and toes, so they resolve to a group of two regions.
 *
 * The descriptions are the help a patient gets before the first syllable: one
 * plain sentence on what the bone does or where it is, checked against OpenStax
 * Anatomy & Physiology 2e, chapters 7 and 8 (the coccyx and falls: Cleveland
 * Clinic). They must fit this bone only, as the drawing shows it, and never use
 * a word from its names, or from the names shown for the others
 * (bone-data.test.ts). Hence some detours, as with the Basque belaunezurra,
 * which is "knee bone": its description cannot say knee.
 *
 * Held back: the carpus (only about half recognise the word) and calcaneus /
 * talus (not separable in a front view).
 *
 * Catalan names follow the Gran Diccionari de la llengua catalana. Basque names
 * follow the Elhuyar ZTH dictionary, preferring the form that also has an entry
 * in Euskaltzaindiaren Hiztegia. `ipurtezurra` is left out on purpose: it is
 * used for the sacrum but defined as the bone where the spine ends (coccyx).
 */
import type { BoneEntity, LocaleNames } from '$lib/types/figure-types';

export const BONES: readonly BoneEntity[] = [
  // ── Tier 1 ──
  bone('cranium', 1, { es: 'cráneo', ca: 'crani', eu: 'garezurra', en: 'skull' }, {
    es: 'Protege el cerebro',
    ca: 'Protegeix el cervell',
    eu: 'Burmuina babesten du',
    en: 'Protects the brain',
  }, ['kranioa', 'burezurra', 'cranium']),
  bone('mandible', 1, { es: 'mandíbula', ca: 'mandíbula', eu: 'baraila', en: 'jaw' }, {
    es: 'Se mueve al masticar y al hablar',
    ca: 'Es mou en mastegar i en parlar',
    eu: 'Jatean eta hitz egitean mugitzen da',
    en: 'Moves when you chew and talk',
  }, ['maxilar inferior', 'maxil·lar inferior', 'mandible', 'jawbone']),
  bone('ribs', 1, { es: 'costillas', ca: 'costelles', eu: 'saihets-hezurrak', en: 'ribs' }, {
    es: 'Protegen el corazón y los pulmones',
    ca: 'Protegeixen el cor i els pulmons',
    eu: 'Bihotza eta birikak babesten dituzte',
    en: 'They protect the heart and lungs',
  }),
  bone('spine', 1, { es: 'columna vertebral', ca: 'columna vertebral', eu: 'bizkarrezurra', en: 'spine' }, {
    es: 'Recorre toda la espalda',
    ca: "Recorre tota l'esquena",
    eu: 'Zutik eusten digu, lepotik gerriraino',
    en: 'Keeps us upright, from neck to waist',
  }, ['espina dorsal', 'raquis', 'backbone', 'vertebral column']),
  bone('clavicle', 1, { es: 'clavícula', ca: 'clavícula', eu: 'klabikula', en: 'collarbone' }, {
    es: 'Va del cuello al hombro, por delante',
    ca: "Va del coll a l'espatlla, per davant",
    eu: 'Sorbaldatik eztarrira doa, aurrealdetik',
    en: 'Thin bone just below the neck, one each side',
  }, ['lepauztaia', 'clavicle']),
  bone('pelvis', 1, { es: 'pelvis', ca: 'pelvis', eu: 'pelbisa', en: 'pelvis' }, {
    es: 'Es el hueso de las caderas',
    ca: "És l'os dels malucs",
    eu: 'Aldakan dago, hankak lotzen diren tokian',
    en: 'Forms the hips, where the legs join',
  }),
  bone('femur', 1, { es: 'fémur', ca: 'fèmur', eu: 'femurra', en: 'femur' }, {
    es: 'Es el hueso más largo, el del muslo',
    ca: "És l'os més llarg, el de la cuixa",
    eu: 'Gorputzeko hezurrik luzeena da',
    en: 'The longest bone in the body',
  }, ['izterrezurra', 'thigh bone']),
  bone('patella', 1, { es: 'rótula', ca: 'ròtula', eu: 'belaunezurra', en: 'kneecap' }, {
    es: 'Protege la rodilla por delante',
    ca: 'Protegeix el genoll per davant',
    eu: 'Hanka tolesten den tokian, aurrealdean',
    en: 'In front of the joint where the leg bends',
  }, ['patela', 'errotula', 'belaunburua', 'patella']),

  // ── Tier 2 ──
  bone('sternum', 2, { es: 'esternón', ca: 'estern', eu: 'bularrezurra', en: 'sternum' }, {
    es: 'En el centro del pecho, por delante',
    ca: 'Al mig del pit, per davant',
    eu: 'Bihotzaren aurrean dago, erdian',
    en: 'In the middle of the chest, at the front',
  }, ['estèrnum', 'breastbone']),
  bone('scapula', 2, { es: 'omóplato', ca: 'omòplat', eu: 'eskapula', en: 'shoulder blade' }, {
    es: 'Hueso ancho y plano, detrás del hombro',
    ca: "Os ample i pla, darrere de l'espatlla",
    eu: 'Hezur zabal eta laua, atzealdean, goian',
    en: 'Wide, flat bone at the top of the back',
  }, ['escápula', 'escàpula', 'omoplatoa', 'sorbalda-hezurra', 'scapula']),
  bone('humerus', 2, { es: 'húmero', ca: 'húmer', eu: 'besahezurra', en: 'humerus' }, {
    es: 'Va del hombro al codo',
    ca: "Va de l'espatlla al colze",
    eu: 'Sorbaldatik ukondora doa',
    en: 'The bone of the upper arm',
  }, ['humeroa']),
  bone('tibia', 2, { es: 'tibia', ca: 'tíbia', eu: 'tibia', en: 'tibia' }, {
    es: 'Es el hueso de la espinilla',
    ca: 'Va del genoll al turmell, per davant',
    eu: 'Zangoko hezurrik lodiena da',
    en: 'The thick bone of the lower leg',
  }, ['berna-hezurra', 'shin bone']),

  // ── Tier 4 ──
  bone('sacrum', 4, { es: 'sacro', ca: 'sacre', eu: 'sakroa', en: 'sacrum' }, {
    es: 'Al final de la espalda, entre las caderas',
    ca: "Al final de l'esquena, entre els malucs",
    eu: 'Gerriaren azpian, bi aldaken artean',
    en: 'At the base of the back, between the hips',
  }, ['hueso sacro', 'hezur sakroa', 'errain-hezurra']),
  bone('coccyx', 4, { es: 'coxis', ca: 'còccix', eu: 'uzkornoa', en: 'coccyx' }, {
    es: 'Es pequeño y duele al caer sentado',
    ca: 'És petit i fa mal en caure assegut',
    eu: 'Txikia da; min ematen du eserita erortzean',
    en: 'Tiny; it hurts if you fall sitting down',
  }, ['cóccix', 'kokzixa', 'tailbone']),
  bone('radius', 4, { es: 'radio', ca: 'radi', eu: 'erradioa', en: 'radius' }, {
    es: 'En el antebrazo, del lado del pulgar',
    ca: "A l'avantbraç, a la banda del polze",
    eu: 'Ukondotik eskura, erpuruaren aldetik',
    en: 'In the forearm, on the thumb side',
  }),
  bone('ulna', 4, { es: 'cúbito', ca: 'cúbit', eu: 'kubitua', en: 'ulna' }, {
    es: 'En el antebrazo, del lado del meñique',
    ca: "A l'avantbraç, a la banda del dit petit",
    eu: 'Ukondotik eskura, hatz txikiaren aldetik',
    en: 'In the forearm, on the little finger side',
  }, ['ulna']),
  bone('phalanges', 4, { es: 'falanges', ca: 'falanges', eu: 'falangeak', en: 'phalanges' }, {
    es: 'Son los huesos de los dedos',
    ca: 'Són els ossos dels dits',
    eu: 'Hatzetako hezurrak dira',
    en: 'The bones of the fingers and toes',
  }),
  bone('metacarpals', 4, { es: 'metacarpo', ca: 'metacarp', eu: 'metakarpoa', en: 'metacarpus' }, {
    es: 'Está en la palma de la mano',
    ca: 'És al palmell de la mà',
    eu: 'Esku-ahurrean dago',
    en: 'In the palm of the hand',
  }),
  bone('fibula', 4, { es: 'peroné', ca: 'peroné', eu: 'peronea', en: 'fibula' }, {
    es: 'Hueso fino de la pierna, por fuera',
    ca: 'Os prim de la cama, per la part de fora',
    eu: 'Zangoko hezur mehea, kanpoaldean',
    en: 'The thin bone of the lower leg, outer side',
  }, ['fíbula', 'calf bone']),
  bone('metatarsals', 4, { es: 'metatarso', ca: 'metatars', eu: 'metatartsoa', en: 'metatarsus' }, {
    es: 'En mitad del pie, antes de los dedos',
    ca: 'Al mig del peu, abans dels dits',
    eu: 'Oinaren erdian, hatzetara iritsi aurretik',
    en: 'In the middle of the foot, before the toes',
  }),
  bone('tarsals', 4, { es: 'tarso', ca: 'tars', eu: 'tartsoa', en: 'tarsus' }, {
    es: 'Une la pierna con el resto del pie',
    ca: 'Uneix la cama amb la resta del peu',
    eu: 'Zangoa oinaren gainerakoarekin lotzen du',
    en: 'Joins the leg to the rest of the foot',
  }),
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

function bone(
  regionId: string, difficulty: 1 | 2 | 4, names: LocaleNames, description: LocaleNames, acceptedNames?: string[]
): BoneEntity {
  return { id: `bone-${regionId}`, kind: 'bone', names, difficulty, regionId, description, acceptedNames };
}
