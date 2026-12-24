import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import { resolve, join } from 'path';
import { WORDS_ES, WORDS_ES_VERSION } from './words-es';
import { CATEGORIES } from '$lib/types';

const VALID_CATEGORIES = new Set<string>(CATEGORIES);
const STATIC_DIR = resolve(process.cwd(), 'static');

/**
 * Word-bank dataset integrity suite.
 *
 * Each test iterates all 522 words internally and reports every offender in the
 * assertion message. This keeps the suite at ~10 test nodes (fast) while still
 * pin-pointing exactly which word(s) fail.
 */

describe('WORDS_ES dataset integrity', () => {
  it('has a positive version number', () => {
    expect(WORDS_ES_VERSION).toBeGreaterThan(0);
  });

  it('has at least 520 words', () => {
    expect(WORDS_ES.length).toBeGreaterThanOrEqual(520);
  });

  it('every word has a unique id', () => {
    const ids = WORDS_ES.map(w => w.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect([...new Set(dupes)], `duplicate ids: ${[...new Set(dupes)].join(', ')}`).toHaveLength(0);
  });

  it('every word.word is non-empty', () => {
    const bad = WORDS_ES.filter(w => !w.word || w.word.trim() === '').map(w => w.id);
    expect(bad, `empty word strings: ${bad.join(', ')}`).toHaveLength(0);
  });

  it('every word has non-empty categories with valid Category values', () => {
    const bad: string[] = [];
    for (const word of WORDS_ES) {
      if (!word.categories || word.categories.length === 0) {
        bad.push(`${word.id}: empty categories`);
        continue;
      }
      for (const cat of word.categories) {
        if (!VALID_CATEGORIES.has(cat)) {
          bad.push(`${word.id}: invalid category "${cat}"`);
        }
      }
    }
    expect(bad, `invalid categories:\n${bad.join('\n')}`).toHaveLength(0);
  });

  it('no word is borderline in a category it is tagged with, or in one that does not exist', () => {
    const bad = WORDS_ES.filter(w => w.borderline?.some(c => !VALID_CATEGORIES.has(c) || w.categories.includes(c)));
    expect(bad.map(w => w.id)).toEqual([]);
  });

  it('every word belongs to the category its features name', () => {
    const bad = WORDS_ES.filter(w => !(w.categories as string[]).includes(w.features.category));
    expect(bad.map(w => `${w.id}: ${w.features.category}`)).toEqual([]);
  });

  it('every word has language "es"', () => {
    const bad = WORDS_ES.filter(w => w.language !== 'es').map(w => `${w.id}: lang="${w.language}"`);
    expect(bad, `wrong language:\n${bad.join('\n')}`).toHaveLength(0);
  });

  it('every word has difficulty 1–5', () => {
    const bad = WORDS_ES.filter(w => w.difficulty < 1 || w.difficulty > 5).map(w => `${w.id}: difficulty=${w.difficulty}`);
    expect(bad, `invalid difficulty:\n${bad.join('\n')}`).toHaveLength(0);
  });

  it('every word has phonetic.syllables ≥ 1', () => {
    const bad = WORDS_ES.filter(w => w.phonetic.syllables < 1).map(w => `${w.id}: syllables=${w.phonetic.syllables}`);
    expect(bad, `invalid syllables:\n${bad.join('\n')}`).toHaveLength(0);
  });

  it('every word has a non-empty definition', () => {
    const bad = WORDS_ES.filter(w => !w.definition || w.definition.trim() === '').map(w => w.id);
    expect(bad, `empty definitions: ${bad.join(', ')}`).toHaveLength(0);
  });

  it('no category contains the same word twice', () => {
    const seen = new Map<string, string>();
    const bad: string[] = [];
    for (const w of WORDS_ES) {
      for (const cat of w.categories) {
        const key = `${cat}: ${w.word}`;
        const first = seen.get(key);
        if (first) bad.push(`${key} (${first}, ${w.id})`);
        else seen.set(key, w.id);
      }
    }
    expect(bad, `duplicate words:\n${bad.join('\n')}`).toHaveLength(0);
  });

  it('no definition gives its own word away, nor a derived form or an accepted name', () => {
    // Accent- and case-insensitive. A derived form shares the first four letters
    // of a name token ("lavar" for lavadora, "cabeza" for cabello); an accepted
    // name counts as itself with an ending ("ventanas", "cocinar").
    const tokens = (s: string) =>
      s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const bad: string[] = [];
    for (const w of WORDS_ES) {
      const def = tokens(w.definition);
      for (const t of tokens(w.word).filter((t) => t.length >= 3)) {
        const stem = t.slice(0, 4);
        const hit = def.find((x) => x.startsWith(stem));
        if (hit) bad.push(`${w.id} "${w.word}": "${hit}" in "${w.definition}"`);
      }
      for (const name of w.accepted_names ?? []) {
        for (const t of tokens(name).filter((t) => t.length >= 3)) {
          const hit = def.find((x) => x === t || x.startsWith(t));
          if (hit) bad.push(`${w.id} "${w.word}" accepted "${name}": "${hit}" in "${w.definition}"`);
        }
      }
    }
    expect(bad, `definitions giving the answer away:\n${bad.join('\n')}`).toHaveLength(0);
  });

  it('every word with a sentence has the blank marker "_____"', () => {
    const bad = WORDS_ES
      .filter(w => w.sentence && !w.sentence.includes('_____'))
      .map(w => `${w.id}: "${w.sentence}"`);
    expect(bad, `sentences missing blank marker:\n${bad.join('\n')}`).toHaveLength(0);
  });

  it('every word image file exists on disk (unless has_image=false)', () => {
    const missing = WORDS_ES
      .filter(w => w.has_image !== false)
      .filter(w => !existsSync(join(STATIC_DIR, w.image_url)))
      .map(w => `${w.id} → ${w.image_url}`);
    expect(missing, `missing image files:\n${missing.join('\n')}`).toHaveLength(0);
  });

  it('pins the reviewed opposite pairs', () => {
    // Adding a pair here is a deliberate claim that it is a true antonym, not
    // merely a related or contrasting word (candado/llave, gemelo/gemela).
    const pairs = WORDS_ES.filter(w => w.opposite).map(w => `${w.word}/${w.opposite}`);
    expect(pairs.sort()).toEqual([
      'aburrido/divertido',
      'blanco/negro',
      'calor/frío',
      'cansado/descansado',
      'cerrar/abrir',
      'construir/destruir',
      'cortar/unir',
      'dormir/despertar',
      'encender/apagar',
      'feliz/triste',
      'frío/calor',
      'hablar/callar',
      'limpiar/ensuciar',
      'negro/blanco',
      'nervioso/tranquilo',
      'sequía/inundación',
      'sereno/alterado',
      'temeroso/valiente',
      'tranquilo/nervioso',
      'triste/feliz',
    ]);
  });

  it('accepted names are words of the bank, marked once, and not synonyms already', () => {
    const texts = new Set(WORDS_ES.map(w => w.word));
    const synonyms = new Set(WORDS_ES.flatMap(w => (w.synonyms ?? []).map(s => `${w.word}/${s}`)));
    const pairs = WORDS_ES.flatMap(w => (w.accepted_names ?? []).map(name => [w.word, name]));
    const marked = pairs.map(pair => [...pair].sort().join('/'));
    expect(pairs.filter(([a, b]) => a === b || !texts.has(b))).toEqual([]);
    expect(pairs.filter(([a, b]) => synonyms.has(`${a}/${b}`) || synonyms.has(`${b}/${a}`))).toEqual([]);
    expect(marked.filter((pair, i) => marked.indexOf(pair) !== i)).toEqual([]);
  });

  it('enough words have opposites and synonyms for the opposites-synonyms exercise', () => {
    const withOpposite = WORDS_ES.filter(w => w.opposite && w.opposite !== '').length;
    const withSynonyms = WORDS_ES.filter(w => w.synonyms && w.synonyms.length > 0).length;
    // Enough different words for a short session.
    expect(withOpposite, 'need ≥ 3 words with opposites').toBeGreaterThanOrEqual(3);
    expect(withSynonyms, 'need ≥ 3 words with synonyms').toBeGreaterThanOrEqual(3);
  });
});
