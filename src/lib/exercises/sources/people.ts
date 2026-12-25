// The personal faces deck, "Mi gente": a person is a photo kept on the device
// and what the helper wrote about them. Besides the name trial, the card asks
// who the person is (relationship or occupation) — the first step of a face.

import { WORD_RETURNS } from '$lib/engine/session-queue';
import type { Item, Person } from '$lib/types';
import type { Question } from '../questions';
import { nameKey, soundCue, type ItemSource, type PhotoStimulus } from './source';

/**
 * What any faces deck asks of a person: Mi gente's own people, or the bundled
 * famous ones. The relation is the relationship or the occupation.
 */
export interface FacePerson {
  id: string;
  name: string;
  relation: string;
  sex?: 'f' | 'm';
  /** Year of birth, when known: wrong names come from near the same age. */
  birth?: number;
}

/**
 * Common first names of older Spanish speakers, by sex: the wrong name options
 * when the deck itself has too few of the same kind.
 */
export const COMMON_NAMES: Readonly<Record<'f' | 'm', readonly string[]>> = {
  f: [
    'María', 'Carmen', 'Josefa', 'Antonia', 'Manuela', 'Pilar', 'Teresa', 'Rosa', 'Ana', 'Isabel',
    'Dolores', 'Concepción', 'Mercedes', 'Julia', 'Lucía', 'Francisca', 'Encarnación', 'Luisa',
    'Elena', 'Marta', 'Cristina', 'Sara', 'Laura', 'Sofía', 'Rocío', 'Paula', 'Silvia', 'Raquel',
    'Beatriz', 'Alicia', 'Amparo', 'Consuelo', 'Esperanza', 'Milagros', 'Soledad', 'Esther',
    'Lourdes', 'Begoña', 'Aurora', 'Victoria', 'Emilia', 'Celia', 'Irene', 'Ángela', 'Eva',
    'Susana', 'Patricia', 'Mónica', 'Yolanda', 'Natalia', 'Verónica', 'Rosario', 'Inés', 'Clara',
  ],
  m: [
    'José', 'Antonio', 'Manuel', 'Juan', 'Luis', 'Carlos', 'Francisco', 'Miguel', 'Pedro', 'Ángel',
    'Jesús', 'Rafael', 'Fernando', 'Andrés', 'Joaquín', 'Ramón', 'Santiago', 'Salvador', 'Vicente',
    'Emilio', 'Julián', 'Alberto', 'Enrique', 'Felipe', 'Gregorio', 'Ignacio', 'Jorge', 'Lorenzo',
    'Mario', 'Nicolás', 'Pablo', 'Roberto', 'Sergio', 'Tomás', 'Víctor', 'Alfonso', 'Arturo',
    'Daniel', 'David', 'Domingo', 'Eduardo', 'Esteban', 'Gonzalo', 'Guillermo', 'Hugo', 'Iván',
    'Jaime', 'Javier', 'Leandro', 'Marcos', 'Martín', 'Mateo', 'Óscar', 'Ricardo', 'Rubén',
    'Samuel', 'Sebastián', 'Simón', 'Teodoro',
  ],
};

/** Relationships and occupations a personal relation may be confused with when the deck is small. */
export const COMMON_RELATIONS: readonly string[] = [
  'Tu hijo', 'Tu hija', 'Tu nieto', 'Tu nieta', 'Tu hermano', 'Tu hermana', 'Tu padre', 'Tu madre',
  'Tu esposo', 'Tu esposa', 'Tu primo', 'Tu prima', 'Tu sobrino', 'Tu sobrina', 'Tu cuñado',
  'Tu cuñada', 'Tu amigo', 'Tu amiga', 'Tu vecino', 'Tu vecina',
];

/**
 * The source of a faces exercise over the given people. `photoUrl` gives the
 * shown URL of a person's photo (an object URL made by the caller from the blob,
 * or the file of a famous portrait).
 */
export function peopleSource<P extends FacePerson>(
  people: readonly P[],
  photoUrl: (person: P) => string
): ItemSource<Item, PhotoStimulus> {
  const items: Item[] = people.map((person) => ({
    id: person.id,
    word: person.name,
    difficulty: 1,
    categories: [person.relation],
  }));
  const byId = new Map(people.map((person) => [person.id, person]));
  const of = (item: Item) => byId.get(item.id)!;
  // Wrong names built once, so that the foil chooser meets the same items it saw before.
  const synthetic = (names: readonly string[]): Item[] =>
    names.map((word) => ({ id: `name-${nameKey(word)}`, word, difficulty: 1, categories: [] }));
  const builtin: Record<'f' | 'm' | 'any', Item[]> = {
    f: synthetic(COMMON_NAMES.f),
    m: synthetic(COMMON_NAMES.m),
    any: synthetic([...COMMON_NAMES.f, ...COMMON_NAMES.m]),
  };

  return {
    items,
    returns: () => WORD_RETURNS,
    content: (item) => {
      const person = byId.get(item.id);
      // A wrong name from the common list is only ever an option: no photo, no help of its own.
      if (!person) {
        return {
          prompt: { key: 'exercises.faces.what_name' },
          stimulus: { kind: 'photo', url: '' },
          cues: { answer: item.word },
        };
      }
      return {
        prompt: { key: 'exercises.faces.what_name' },
        stimulus: { kind: 'photo', url: photoUrl(person) },
        cues: { meaning: person.relation, ...soundCue(person.name), answer: person.name },
      };
    },
    questions: (item): Question[] => {
      const person = of(item);
      return [
        {
          prompt: { key: 'exercises.faces.who_is' },
          answer: person.relation,
          wrong: otherRelations(people, person),
        },
      ];
    },
    foilPool: (item) => {
      const person = byId.get(item.id)!;
      const kind = person.sex ?? 'any';
      const sameKind = (kind === 'any' ? people : people.filter((other) => other.sex === kind)).filter(
        (other) => other.id !== person.id && nameKey(other.name) !== nameKey(person.name)
      );
      // Known ages: the wrong names come from near the same age (the closest eight).
      let deck = sameKind;
      if (person.birth !== undefined) {
        const dated = sameKind.filter((other): other is P & { birth: number } => other.birth !== undefined);
        if (dated.length >= 3) {
          deck = [...dated]
            .sort((a, b) => Math.abs(a.birth - person.birth!) - Math.abs(b.birth - person.birth!))
            .slice(0, 8);
        }
      }
      const itemsOf = deck.map((other) => items.find((i) => i.id === other.id)!);
      // The common names only pad a small deck; a large one keeps to its own.
      if (itemsOf.length >= 3) return itemsOf;
      const taken = new Set([nameKey(person.name), ...itemsOf.map((i) => nameKey(i.word))]);
      return [...itemsOf, ...builtin[kind].filter((i) => !taken.has(nameKey(i.word)))];
    },
  };
}

/** Three other relationships: other people's first, then the built-in list. */
function otherRelations(people: readonly FacePerson[], person: FacePerson): string[] {
  const seen = new Set([nameKey(person.relation)]);
  const out: string[] = [];
  for (const pool of [people.map((other) => other.relation), COMMON_RELATIONS]) {
    for (const relation of pool) {
      const key = nameKey(relation);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(relation);
      if (out.length === 3) return out;
    }
  }
  return out;
}
