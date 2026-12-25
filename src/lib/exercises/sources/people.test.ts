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

  it('picks wrong names of the same sex and near the same age when birth years are known', () => {
    const famous = peopleSource(
      [
        { id: 'a', name: 'Ana Uno', relation: 'Cantante', sex: 'f' as const, birth: 1940 },
        { id: 'b', name: 'Berta Dos', relation: 'Cantante', sex: 'f' as const, birth: 1943 },
        { id: 'c', name: 'Carla Tres', relation: 'Actriz', sex: 'f' as const, birth: 1945 },
        { id: 'd', name: 'Dora Cuatro', relation: 'Actriz', sex: 'f' as const, birth: 1948 },
        { id: 'e', name: 'Elsa Cinco', relation: 'Actriz', sex: 'f' as const, birth: 1975 },
        { id: 'f', name: 'Fina Seis', relation: 'Actriz', sex: 'f' as const, birth: 1980 },
        { id: 'g', name: 'Gema Siete', relation: 'Actriz', sex: 'f' as const, birth: 1941 },
        { id: 'h', name: 'Hilda Ocho', relation: 'Actriz', sex: 'f' as const, birth: 1950 },
        { id: 'i', name: 'Inés Nueve', relation: 'Actriz', sex: 'f' as const, birth: 1939 },
        { id: 'k', name: 'Karla Once', relation: 'Actriz', sex: 'f' as const, birth: 1944 },
        { id: 'l', name: 'Laura Doce', relation: 'Actriz', sex: 'f' as const, birth: 1946 },
        { id: 'j', name: 'Juan Diez', relation: 'Actor', sex: 'm' as const, birth: 1942 },
      ],
      (p) => p.id
    );
    const names = famous.foilPool(famous.items[0], 'name').map((i) => i.word);
    expect(names).not.toContain('Juan Diez'); // a man
    // The closest eight women by age (1939-1950), not the 1975 and 1980 births.
    expect(names).not.toContain('Elsa Cinco');
    expect(names).not.toContain('Fina Seis');
    expect(names).toContain('Berta Dos');
    expect(names.length).toBe(8);
  });

  it('works with one person and no sex given', () => {
    const solo = peopleSource([{ ...people[0], sex: undefined }], (p) => `blob:${p.id}`);
    expect(buildFoils(solo.items[0], solo, 1, 'name', seededRandom(1))).toHaveLength(2);
    expect(solo.questions!(solo.items[0])[0].wrong).toHaveLength(3);
  });
});
