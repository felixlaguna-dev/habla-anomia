import { describe, it, expect } from 'vitest';
import es from './es.json';
import ca from './ca.json';
import eu from './eu.json';
import en from './en.json';

const LOCALES = { es, ca, eu, en };

function flatten(node: object, prefix = ''): Record<string, string> {
  return Object.entries(node).reduce<Record<string, string>>((out, [key, value]) => {
    const path = prefix + key;
    return Object.assign(out, typeof value === 'string' ? { [path]: value } : flatten(value, `${path}.`));
  }, {});
}

describe('locale files', () => {
  it('have identical key sets', () => {
    const expected = Object.keys(flatten(es)).sort();
    for (const [name, messages] of Object.entries(LOCALES)) {
      expect(Object.keys(flatten(messages)).sort(), name).toEqual(expected);
    }
  });

  it('put the word inside the opposites and synonyms questions', () => {
    for (const [name, { exercises }] of Object.entries(LOCALES)) {
      const { opposite_of, synonym_of } = exercises.opposites_synonyms;
      for (const question of [opposite_of, synonym_of]) {
        expect(question, name).toMatch(/^[^?]*'\{word\}'[^?]*\?$/);
      }
    }
  });
});
