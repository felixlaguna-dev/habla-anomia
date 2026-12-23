import { describe, it, expect } from 'vitest';
import { WORDS_ES } from '$lib/data/words-es';
import { targetDifficultyFromAccuracy } from '$lib/engine/adaptive-difficulty';
import { pickByLevel } from '$lib/engine/selection';
import ca from '$lib/i18n/ca.json';
import es from '$lib/i18n/es.json';
import type { Item, Language, Word } from '$lib/types';
import { FIGURE_BANKS, figureSource, regionsOf, type FigureBank } from './figures';
import type { ItemSource, Message } from './source';
import { classOf, wordSource } from './words';

const load = async (bank: FigureBank, language: Language = 'es') =>
  figureSource(bank, await bank.loadFigure(), language);
const world = await load(FIGURE_BANKS.world);
const spain = await load(FIGURE_BANKS.spain);
const skeleton = await load(FIGURE_BANKS.skeleton);
const words = wordSource(WORDS_ES);

const find = <T extends Item>(source: ItemSource<T>, id: string) => source.items.find((i) => i.id === id)!;
const byWord = (word: string): Word => WORDS_ES.find((w) => w.word === word)!;
const say = ({ key, params = {} }: Message, messages: object = es) =>
  key.split('.')
    .reduce((node: any, part) => node[part], messages)
    .replace(/\{(\w+)\}/g, (_: string, name: string) => params[name]);

describe('the word source', () => {
  it('shows the photo, and helps with the definition, the first syllable and the word', () => {
    const gato = byWord('gato');
    const { prompt, stimulus, cues } = words.content(gato, 'name');
    expect(say(prompt)).toBe(es.exercises.picture_naming.what_is_this);
    expect(stimulus).toEqual({ kind: 'photo', url: gato.image_url });
    expect(cues).toEqual({ meaning: gato.definition, sound: 'ga', answer: 'gato' });
    expect(say(words.content(byWord('correr'), 'name').prompt)).toBe(es.exercises.picture_naming.what_action);
    expect(words.returns).toEqual(['name', 'name']);
  });

  it.each([
    ['pollo', 'gallina'], // synonym on one side only
    ['sombrero', 'gorra'],
    ['pájaro', 'loro'], // accepted name
    ['hijo', 'hermano'],
    ['esposo', 'esposa'],
    ['negro', 'gato'], // the photo of a black cat
  ])('never opposes %s and %s', (a, b) => {
    expect(words.foilPool(byWord(a))).not.toContain(byWord(b));
    expect(words.foilPool(byWord(b))).not.toContain(byWord(a));
  });

  it('has accepted names only within a class: the others are never opposed anyway', () => {
    const crossing = WORDS_ES.flatMap((w) => (w.accepted_names ?? []).map((name) => [w, byWord(name)]))
      .filter(([a, b]) => classOf(a) !== classOf(b));
    expect(crossing.map((pair) => pair.map((w) => w.word))).toEqual([]);
  });

  it('never opposes two words that are written the same', () => {
    const [fruit, colour] = WORDS_ES.filter((w) => w.word === 'naranja');
    expect(words.foilPool(fruit)).not.toContain(colour);
  });
});

describe('the figures source', () => {
  it('asks for the name of the highlighted part', () => {
    const paris = world.content(find(world, 'capital-fra'), 'name');
    expect(say(paris.prompt)).toBe('¿Cuál es la capital de Francia?');
    expect(paris.stimulus).toEqual({ kind: 'figure', regions: ['fra'], view: 'europe' });
    expect(paris.cues).toMatchObject({ sound: 'Pa', answer: 'París' });
    expect(world.returns).toEqual(['place', 'name']);
  });

  it('shows the first of the close-ups made for it, or the whole figure', () => {
    const view = (source: ItemSource, id: string) => {
      const { stimulus } = source.content(find(source, id), 'name');
      return stimulus.kind === 'figure' ? stimulus.view : 'not a figure';
    };
    expect(view(skeleton, 'bone-phalanges')).toBe('hand'); // hand and foot
    expect(view(skeleton, 'bone-tibia')).toBe('leg');
    expect(view(world, 'country-rus')).toBeUndefined();
  });

  it('asks for the place of a named part', () => {
    expect(say(skeleton.content(find(skeleton, 'bone-ribs'), 'place').prompt)).toBe('Encuentra: costillas');
  });

  it('says where it is, without repeating the prompt, when it belongs somewhere', () => {
    const whereabouts = (source: ItemSource, id: string) => {
      const { meaning } = source.content(find(source, id), 'name').cues;
      return meaning && say(meaning as Message);
    };
    expect(whereabouts(world, 'country-fra')).toBe('Continente: Europa');
    expect(whereabouts(world, 'capital-fra')).toBe('Continente: Europa');
    expect(whereabouts(spain, 'province-bi')).toBe('Comunidad: País Vasco');
    expect(whereabouts(spain, 'capital-province-bi')).toBe('Comunidad: País Vasco');
    expect(whereabouts(world, 'continent-asia')).toBeUndefined();
    expect(whereabouts(skeleton, 'bone-tibia')).toBeUndefined();
  });

  it('names items and prompts in the language asked for', async () => {
    const source = await load(FIGURE_BANKS.world, 'ca');
    expect(find(source, 'country-esp').word).toBe('Espanya');
    expect(say(source.content(find(source, 'capital-esp'), 'name').prompt, ca)).toContain('Espanya');
  });

  it('has a prompt, a highlight and a name for every item, both ways', () => {
    for (const source of [world, spain, skeleton]) {
      for (const it of source.items) {
        for (const direction of ['name', 'place'] as const) {
          const { prompt, stimulus, cues } = source.content(it, direction);
          expect(say(prompt), it.id).not.toMatch(/undefined|\{/);
          expect(stimulus.kind === 'figure' && stimulus.regions.length, it.id).toBeGreaterThan(0);
          if (cues.meaning) expect(say(cues.meaning as Message), it.id).toMatch(/^(Continente|Comunidad): \p{L}/u);
          expect(cues.sound, it.id).toBeTruthy();
          expect(cues.answer, it.id).toBe(it.word);
        }
      }
    }
  });

  it('relates what lies together: same continent, same community, same part of the body', () => {
    expect(find(world, 'country-fra').categories).toContain('continent-europe');
    expect(find(world, 'capital-fra').categories).toEqual(
      expect.arrayContaining(['country-fra', 'continent-europe'])
    );
    expect(find(spain, 'province-bi').categories).toEqual(['community-pais-vasco']);
    expect(find(skeleton, 'bone-phalanges').categories).toEqual(['hand', 'foot']);
    expect(skeleton.items.every((i) => i.categories.length > 0)).toBe(true);
  });

  it('marks confusable bones both ways', () => {
    expect(find(skeleton, 'bone-tibia').confusableWith).toEqual(['bone-fibula']);
    expect(find(skeleton, 'bone-fibula').confusableWith).toEqual(['bone-tibia']);
  });

  it('opposes only entities of the same kind, and no other right answer', async () => {
    for (const source of [world, spain, skeleton]) {
      for (const it of source.items) {
        const foils = source.foilPool(it);
        expect(foils).not.toContain(it);
        expect(foils.length, it.id).toBeGreaterThan(5);
      }
    }
    const capitals = world.foilPool(find(world, 'capital-fra'));
    expect(capitals.every((i) => i.id.startsWith('capital-'))).toBe(true);

    // A second capital of one country, and one that shares an accepted name.
    const names = (es: string) => ({ es, ca: es, eu: es, en: es });
    const capital = (id: string, name: string, regionId: string, acceptedNames?: string[]) =>
      ({ id, kind: 'capital', names: names(name), difficulty: 6, regionId, acceptedNames }) as const;
    const entities = [
      capital('a', 'Pretoria', 'zaf', ['Bloemfontein']),
      capital('b', 'Ciudad del Cabo', 'zaf'),
      capital('c', 'Bloemfontein', 'esp'),
      capital('d', 'París', 'fra'),
    ];
    const source = figureSource({ ...FIGURE_BANKS.world, entities }, world.figure, 'es');
    expect(source.foilPool(source.items[0]).map((i) => i.word)).toEqual(['París']);
    expect(source.foilPool(source.items[2]).map((i) => i.word)).toEqual(['Ciudad del Cabo', 'París']);
  });
});

describe('regionsOf', () => {
  const regions = (bank: FigureBank, source: typeof world, id: string) =>
    regionsOf(bank.entities.find((e) => e.id === id)!, bank.entities, source.figure);

  it('splits Russia per continent and joins it for the country', () => {
    expect(regions(FIGURE_BANKS.world, world, 'continent-europe')).toContain('rus-w');
    expect(regions(FIGURE_BANKS.world, world, 'continent-europe')).not.toContain('rus-e');
    expect(regions(FIGURE_BANKS.world, world, 'continent-asia')).toContain('rus-e');
    expect(regions(FIGURE_BANKS.world, world, 'country-rus')).toEqual(['rus-w', 'rus-e']);
  });

  it('draws a community as its provinces and a capital as the shape it belongs to', () => {
    expect(regions(FIGURE_BANKS.spain, spain, 'community-canarias').sort()).toEqual(['gc', 'tf']);
    expect(regions(FIGURE_BANKS.spain, spain, 'community-pais-vasco').sort()).toEqual(['bi', 'ss', 'vi']);
    expect(regions(FIGURE_BANKS.world, world, 'capital-esp')).toEqual(['esp']);
  });
});

it('every item is within reach of the best level practice leads to', () => {
  const best = targetDifficultyFromAccuracy(100) - 0.01; // approached, never passed
  for (const { items } of [words, world, spain, skeleton] as ItemSource[]) {
    expect(pickByLevel(items, best, Infinity)).toHaveLength(items.length);
  }
});

it('a beginner gets continents and communities only', () => {
  for (const source of [world, spain]) {
    expect(new Set(pickByLevel(source.items, 1, Infinity).map((i) => i.difficulty))).toEqual(new Set([1]));
  }
});
