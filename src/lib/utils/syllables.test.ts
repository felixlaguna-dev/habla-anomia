import { describe, it, expect } from 'vitest';
import { WORDS_ES } from '$lib/data/words-es';
import { firstSyllable, hasAmbiguousSyllableCount, rhymeOf, rhymes, stressedSyllableIndex, syllabify, syllableSounds } from './syllables';

/** Hand-checked divisions, grouped by the rule they exercise. */
const DIVISIONS: Record<string, string> = {
  'open syllables': 'ca-sa me-sa pa-ta-ta to-ma-te te-lé-fo-no a-ni-llo o-so u-va',
  'digraphs': `cho-co-la-te le-che mo-chi-la llu-via cue-llo ca-ba-llo lla-ve pe-rro gui-ta-rra
    ca-rre-ti-lla que-so quin-ce es-qui-na par-que ci-güe-ña gue-rra si-guien-te ju-gue-te an-gui-la
    dis-tin-guir guí-a a-quí`,
  'inseparable onsets': `li-bro pro-fe-sor a-brir tra-ba-jo cua-tro dra-gón ma-dre cre-ma es-cri-bir
    gra-ni-zo a-gri-cul-tor fre-sa co-fre pla-to tem-plo blu-sa ha-blar cla-vo te-cla glo-bo re-gla
    flor in-flar`,
  'separable pairs': `at-las at-le-ta puer-ta cam-po ac-ción lec-tor a-lar-ma rit-mo ap-to in-no-var
    pe-ren-ne ob-je-to dig-no is-la is-ra-el al-re-de-dor hon-ra ad-mi-rar al-ha-ja in-ha-lar
    des-ha-cer ad-he-si-vo`,
  'three consonants': `trans-por-te cons-ta ist-mo sols-ti-cio pers-pi-caz obs-tá-cu-lo cons-cien-cia
    som-bre-ro in-glés com-prar es-tre-lla an-cla hom-bro es-drú-ju-la ham-bre abs-ten-ción`,
  'four consonants': 'ins-tru-men-to cons-truir abs-trac-to obs-truir ads-cri-bir trans-cri-bir mons-truo',
  'word edges': 'psi-có-lo-go pan sal tren ve-loz bí-ceps ro-bots clubs',
  'falling diphthongs': `ai-re pei-ne boi-na jau-la eu-ro-pa vo-lei-bol cau-sa bai-lar a-cei-te
    deu-da au-tor`,
  'rising diphthongs': `via-je pie piel miel ra-dio ciu-dad viu-da a-gua a-bue-lo cuo-ta rui-do bui-tre
    je-sui-ta cuí-da-te vein-tiún a-vión lim-piar cam-bió hue-vo hue-so nue-ve ti-bia guion hui`,
  'triphthongs': 'lim-piáis a-ve-ri-guáis miau buey u-ru-guay hioi-des',
  'three vowels that are not a triphthong': `ma-la-ui pa-ra-no-ia ha-wa-ia-no biz-ka-ia le-io-a
    gua-ia-na a-le-lu-ia zu-ia huí-a re-huí-a ha-wai-i`,
  'ü': 'pin-güi-no ver-güen-za pa-ra-güe-ro lin-güís-ti-ca an-ti-güe-dad de-sa-güe',
  'hiatus of strong vowels': `a-é-re-o te-a-tro po-e-ta ca-er le-er zo-o-ló-gi-co mi-cro-on-das hé-ro-e
    lí-ne-a crá-ne-o mu-se-o ca-ca-o le-ón o-cé-a-no pa-e-lla to-a-lla a-e-ro-puer-to ca-no-a`,
  'hiatus with a stressed weak vowel': `pa-ís dí-a ba-úl ma-íz ra-íz rí-o o-ír re-ír grú-a tran-ví-a
    san-dí-a ju-dí-a po-li-cí-a re-ú-ne ar-co-í-ris le-í-a-mos pú-a son-re-í`,
  'equal weak vowels': 'chi-i-ta ti-i-to',
  'h between vowels, hiatus': `al-mo-ha-da a-ho-ra za-na-ho-ria bú-ho co-he-te al-co-hol a-za-har
    ba-hí-a pro-hí-be a-hín-co ve-hí-cu-lo re-hén a-hí ni-hi-lis-mo`,
  'h between vowels, diphthong': 'prohi-bir ahi-ja-do de-sahu-cio cohi-bir rehu-sar sahu-me-rio ahu-mar',
  'hu/hi + vowel opens a syllable': `ca-ca-hue-te vi-hue-la ma-ri-hua-na chi-hua-hua a-hue-car re-huir
    des-hie-lo des-hue-sar`,
  'y': `rey buey ley muy hoy y ma-yo re-yes pla-ya yo-gur a-yer ca-rey con-voy jer-sey pa-ra-guay
    a-yu-dar yer-no`,
  'x': 'e-xa-men ta-xi ex-tran-je-ro tex-to o-xí-ge-no ex-ca-var ex-hi-bir có-xis sa-xo-fón ex-ce-len-te',
  'mixed': `mur-cié-la-go es-ter-nón pe-ro-né is-quion fa-lan-ge
    hú-me-ro cla-ví-cu-la vér-te-bra es-tó-ma-go bi-ci-cle-ta he-li-cóp-te-ro in-te-rrup-tor
    ar-chi-pié-la-go sub-te-rrá-ne-o ar-qui-tec-to en-fer-me-ro pe-rió-di-co`,
};
const words = (table: string) => table.trim().split(/\s+/);

describe('syllabify', () => {
  it('is checked against at least 150 distinct words', () => {
    expect(new Set(Object.values(DIVISIONS).flatMap(words)).size).toBeGreaterThanOrEqual(150);
  });

  describe.each(Object.entries(DIVISIONS))('%s', (_, table) => {
    it.each(words(table))('%s', (division) => {
      expect(syllabify(division.replaceAll('-', '')).join('-')).toBe(division);
    });
  });

  it('divides every word of a name and drops what separates them', () => {
    expect(syllabify('columna vertebral')).toEqual(['co', 'lum', 'na', 'ver', 'te', 'bral']);
    expect(syllabify('Vitoria-Gasteiz')).toEqual(['Vi', 'to', 'ria', 'Gas', 'teiz']);
  });

  it('ignores case and Unicode composition', () => {
    expect(syllabify('PINGÜINO')).toEqual(['PIN', 'GÜI', 'NO']);
    expect(syllabify('país'.normalize('NFD'))).toEqual(['pa', 'ís']);
  });

  it('returns nothing for text without letters', () => {
    expect(syllabify('')).toEqual([]);
    expect(syllabify(' - 12')).toEqual([]);
  });
});

describe('stressedSyllableIndex', () => {
  it.each([
    // written accent
    ['murciélago', 1], ['país', 1], ['día', 0], ['búho', 0], ['aéreo', 1], ['bíceps', 0], ['cuídate', 0],
    ['cafè', 1], // grave, as in Catalan
    // vowel, n or s → penultimate
    ['casa', 0], ['zanahoria', 2], ['examen', 1], ['atlas', 0], ['lluvia', 0], ['aeropuerto', 3],
    // anything else, including y and consonant groups → last
    ['ciudad', 1], ['Malaui', 1], ['reloj', 1], ['prohibir', 1], ['convoy', 1], ['Paraguay', 2], ['robots', 1],
    // one syllable
    ['pan', 0], ['tos', 0], ['rey', 0],
    // names: the last word carries the stress that ends the phrase
    ['columna vertebral', 5], ['Estados Unidos', 4],
  ] as const)('%s → %i', (word, index) => {
    expect(stressedSyllableIndex(word)).toBe(index);
  });

  it('is -1 when there are no syllables', () => {
    expect(stressedSyllableIndex('')).toBe(-1);
  });
});

describe('rhymeOf', () => {
  it.each([
    ['perro', 'erro'], ['ciudad', 'ad'], ['puerta', 'erta'], ['murciélago', 'elago'], ['día', 'ia'],
    ['aire', 'aire'], ['ruido', 'ido'], ['viuda', 'uda'], ['rey', 'ei'], ['muy', 'ui'], ['queso', 'eso'],
    ['pingüino', 'ino'], ['búho', 'uo'], ['cigüeña', 'eña'], ['leche', 'eche'], ['reloj de pulsera', 'era'],
    ['GPS', ''],
  ])('%s → %s', (word, rhyme) => {
    expect(rhymeOf(word)).toBe(rhyme);
  });
});

describe('rhymes', () => {
  it.each([
    ['gato', 'pato'], ['puerta', 'cubierta'], ['corazón', 'balón'], ['rey', 'ley'],
    ['nube', 'tuve'], // b = v
    ['gallo', 'mayo'], // ll = y
    ['cabeza', 'pereza'], ['dice', 'felice'], ['paces', 'capaces'],
    ['hace', 'kamikaze'], // c before e, i = z
    ['dirige', 'fije'], // g before e, i = j
    ['rico', 'kiko'], ['saque', 'ataque'], // c = qu = k
    ['búho', 'dúo'], // silent h
    ['tos', 'dos'], ['vio', 'bebió'], // the written accent is not a sound
  ])('%s / %s', (a, b) => {
    expect(rhymes(a, b)).toBe(true);
  });

  it.each([
    ['perro', 'pero'], ['perro', 'destiempo'], ['gato', 'gata'],
    ['casa', 'caza'], ['peces', 'meses'], // Spain keeps s and c/z apart
    ['desagüe', 'pague'], ['caña', 'cana'], ['cocuy', 'aquí'], ['vaca', 'vaga'],
    ['GPS', 'PVC'], ['', ''],
  ])('not %s / %s', (a, b) => {
    expect(rhymes(a, b)).toBe(false);
  });
});

describe('hasAmbiguousSyllableCount', () => {
  it.each(['radiador', 'piano', 'construir', 'diapasón', 'viaje', 'guion', 'jesuita', 'viuda',
    'buhardilla', 'Santiago de Compostela'])('%s: may be spoken with a hiatus', (word) => {
    expect(hasAmbiguousSyllableCount(word)).toBe(true);
  });

  it.each([
    'casa', 'país', 'teatro', 'peine', 'queso', 'guitarra', 'día', '', 'GPS', 'muy',
    'puerta', 'diente', // ie and ue
    'farmacia', 'armario', 'agua', // after the stress
  ])('%s: not ambiguous', (word) => {
    expect(hasAmbiguousSyllableCount(word)).toBe(false);
  });
});

describe('firstSyllable', () => {
  it.each([
    ['Estados Unidos', 'Es'], ['Vitoria-Gasteiz', 'Vi'], ['A Coruña', 'A'], ['columna vertebral', 'co'],
    ['África', 'Á'], ['CIUDAD', 'CIU'], ['  reloj', 're'], ['', ''],
    // best effort outside Spanish
    ['Gipuzkoa', 'Gi'], ['Shakespeare', 'Sha'], ['kranioa', 'kra'], ['Çelik', 'Çe'], ['Lluís', 'Lluís'],
    ['raïm', 'ra'], ['plàtan', 'plà'], ['cançó', 'can'], ['col·legi', 'col'], ['L’Hospitalet', 'L’Hos'],
    ['València', 'Va'], ['Zürich', 'Zü'], ['GPS', 'GPS'],
  ])('%s → %s', (name, syllable) => {
    expect(firstSyllable(name)).toBe(syllable);
  });

  it.each(['l·l', 'è', 'ñ', '’', '東京', 'Łódź', '🙂', 'Aaiiuu', 'hhh', 'qu', 'gu'])(
    'does not throw on %s', (name) => {
      expect(() => [firstSyllable(name), stressedSyllableIndex(name), rhymeOf(name)]).not.toThrow();
    }
  );
});

describe('word bank', () => {
  it('loses no letters', () => {
    for (const { word } of WORDS_ES) {
      expect(syllabify(word).join('')).toBe(word.replace(/[ -]/g, ''));
    }
  });

  /**
   * Every bank word whose `phonetic.syllables` differs from the computed count,
   * divided by hand under the RAE rules. The stored count is wrong in all of
   * them. GPS has no syllables to compute: it is one indivisible written unit,
   * read letter by letter (ge-pe-e-se, 4), and the bank stores 3.
   */
  const ADJUDICATED = `
    pá-ja-ro ti-bu-rón a-zú-car ca-la-ba-cín ma-íz ce-re-a-les ra-dia-dor as-pi-ra-do-ra ca-mi-se-ta
    re-loj-de-pul-se-ra pa-ti-ne-te po-li-cí-a cons-truir re-ír a-e-ro-puer-to ar-co-í-ris a-li-ca-te
    ro-cí-o se-quí-a co-mi-sa-rí-a ca-rre-ti-lla-e-le-va-do-ra au-to-bús-es-co-lar dia-pa-són
    ca-len-da-rio GPS cas-ti-llo-de-a-re-na ce-men-te-rio dic-cio-na-rio mi-cros-co-pio te-les-co-pio`;

  it('contains the adjudicated words with exactly these syllables', () => {
    const computed = new Set(WORDS_ES.map((w) => syllabify(w.word).join('-')));
    expect(words(ADJUDICATED).filter((division) => !computed.has(division))).toEqual([]);
  });

  it('agrees with the hand-typed syllable count of every other word', () => {
    const adjudicated = new Set(words(ADJUDICATED));
    const unexpected = WORDS_ES
      .map((w) => ({ division: syllabify(w.word), stored: w.phonetic.syllables }))
      .filter(({ division, stored }) => division.length !== stored)
      .map(({ division }) => division.join('-'))
      .filter((division) => !adjudicated.has(division));
    expect(unexpected).toEqual([]);
  });
});

it('syllableSounds spells what is heard: silent h, b/v, hard and soft c and g', () => {
  expect(syllableSounds('hoja')).toEqual(['o', 'ja']);
  expect(syllableSounds('Vaca')).toEqual(syllableSounds('baca'));
  expect(syllableSounds('queso')).toEqual(['ke', 'so']);
  expect(syllableSounds('África')[0]).toBe(syllableSounds('Asia')[0]);
  expect(syllableSounds('gente')[0]).toBe(syllableSounds('jengibre')[0]);
  expect(syllableSounds('')).toEqual([]);
});
