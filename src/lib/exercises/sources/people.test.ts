import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../../tests/random';
import { buildFoils } from '$lib/engine/foils';
import type { Person } from '$lib/types';
import { COMMON_NAMES, peopleSource } from './people';

const photo = () => new Blob(['x'], { type: 'image/jpeg' });
const people: Person[] = [
  { id: 'person-1', name: 'María', relation: 'Tu hija', sex: 'f', photo: photo(), created_at: 1 },
  { id: 'person-2', name: 'Javier', relation: 'Tu nieto', sex: 'm', photo: photo(), created_at: 2 },
  { id: 'person-3', name: 'Carmen', relation: 'Tu vecina', sex: 'f', photo: photo(), created_at: 3 },
];
const source = peopleSource(people, (p) => `blob:${p.id}`);

describe('the people source (Mi gente)', () => {
  it('shows the photo and asks the name, helped by the relation and the first syllable', () => {
    const maria = source.items[0];
    const { prompt, stimulus, cues } = source.content(maria, 'name');
    expect(prompt).toEqual({ key: 'exercises.faces.what_name' });
    expect(stimulus).toEqual({ kind: 'photo', url: 'blob:person-1' });
    expect(cues).toEqual({ meaning: 'Tu hija', sound: 'Ma', answer: 'María' });
  });

  it('asks who the person is with three other relations, another person first', () => {
    const [question] = source.questions!(source.items[0]);
    expect(question.prompt).toEqual({ key: 'exercises.faces.who_is' });
    expect(question.answer).toBe('Tu hija');
    expect(question.wrong).toHaveLength(3);
    expect(question.wrong).toContain('Tu nieto');
    expect(question.wrong).toContain('Tu vecina');
    expect(new Set([question.answer, ...question.wrong].map((r) => r.toLowerCase())).size).toBe(4);
  });

  it('offers wrong names of the same sex only: the deck first, then the common names', () => {
    const maria = source.items[0];
    const names = source.foilPool(maria, 'name').map((i) => i.word);
    expect(names).toContain('Carmen');
    expect(names).not.toContain('Javier');
    expect(names).not.toContain('María');
    expect(names.every((n) => n === 'Carmen' || (COMMON_NAMES.f as readonly string[]).includes(n))).toBe(true);
    expect(source.foilPool(source.items[1], 'name').map((i) => i.word)).not.toContain('María');
  });

  it('builds name foils that never repeat the name or start like it', () => {
    const maria = source.items[0];
    for (const level of [1, 3, 5]) {
      const foils = buildFoils(maria, source, level, 'name', seededRandom(level));
      expect(foils).toHaveLength(level === 1 ? 2 : 3);
      for (const foil of foils) {
        expect(foil.word.toLowerCase()).not.toBe('maría');
        expect(foil.word.toLowerCase().startsWith('ma')).toBe(false);
      }
    }
  });

  it('works with one person and no sex given', () => {
    const solo = peopleSource([{ ...people[0], sex: undefined }], (p) => `blob:${p.id}`);
    expect(buildFoils(solo.items[0], solo, 1, 'name', seededRandom(1))).toHaveLength(2);
    expect(solo.questions!(solo.items[0])[0].wrong).toHaveLength(3);
  });
});
