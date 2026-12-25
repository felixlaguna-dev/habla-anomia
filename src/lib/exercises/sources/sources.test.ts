import { describe, it, expect } from 'vitest';
import { WORDS_ES } from '$lib/data/words-es';
import { targetDifficultyFromAccuracy } from '$lib/engine/adaptive-difficulty';
import { pickByLevel } from '$lib/engine/selection';
import ca from '$lib/i18n/ca.json';
import es from '$lib/i18n/es.json';
import type { Direction, Item, Language, Word } from '$lib/types';
import type { FigureData } from '$lib/types/figure-types';
import { buildFoils } from '$lib/engine/foils';
import { openTrial } from '$lib/exercises/naming';
import { areApart, markOf } from '$lib/utils/figure';
import { seededRandom } from '../../../../tests/random';
import { rhymes, syllableSounds } from '$lib/utils/syllables';
import { FIGURE_BANKS, figureSource, regionsOf, type FigureBank } from './figures';
import { soundCue, type FigureStimulus, type ItemSource, type Message } from './source';
import { classOf, wordSource } from './words';

const load = async (bank: FigureBank, language: Language = 'es') =>
  figureSource(bank, await bank.loadFigure(), language);
const worldFigure = await FIGURE_BANKS.world.loadFigure();
const spainFigure = await FIGURE_BANKS.spain.loadFigure();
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
    expect(words.returns(gato)).toEqual(['name', 'name']);
  });

  it('with the sentence framing shows the sentence with its gap, and the same cues', () => {
    const sentences = wordSource(WORDS_ES, 'sentence');
    const perro = byWord('perro');
    const { prompt, stimulus, cues } = sentences.content(perro, 'name');
    expect(say(prompt)).toBe(es.exercises.sentence_completion.fill_blank);
    expect(stimulus).toEqual({ kind: 'text', text: 'El _____ juega en el parque con su pelota.' });
    expect(cues).toEqual({ meaning: perro.definition, sound: 'pe', answer: 'perro' });
    expect(() => sentences.content({ ...perro, sentence: '' }, 'name')).toThrow(/no sentence/);
  });

  it('with the semantic framing asks the three feature questions over the photo, then names it', () => {
    const semantic = wordSource(WORDS_ES, 'semantic');
    const perro = byWord('perro');
    const { prompt, stimulus, cues } = semantic.content(perro, 'name');
    expect(say(prompt)).toBe(es.exercises.semantic_features.now_name_it);
    expect(stimulus).toEqual({ kind: 'photo', url: perro.image_url });
    expect(cues).toEqual({ meaning: perro.definition, sound: 'pe', answer: 'perro' });
    const questions = semantic.questions!(perro);
    expect(questions.map((q) => say(q.prompt as Message))).toEqual([
      es.exercises.semantic_features.function_prompt,
      es.exercises.semantic_features.properties_prompt,
      es.exercises.semantic_features.associations_prompt,
    ]);
    expect(questions.map((q) => q.answer)).toEqual([
      perro.features.function, perro.features.properties, perro.features.associations,
    ]);
    for (const q of questions) {
      expect(q.wrong).toHaveLength(3);
      expect(new Set([q.answer, ...q.wrong].map((v) => v.trim().toLowerCase())).size, q.answer).toBe(4);
    }
    expect(wordSource(WORDS_ES).questions).toBeUndefined();
    expect(wordSource(WORDS_ES, 'sentence').questions).toBeUndefined();
  });

  it('with the sound framing asks the first sound, the syllable count and a rhyme over the photo, then names it', () => {
    const sound = wordSource(WORDS_ES, 'sound');
    const gato = byWord('gato');
    const { prompt, stimulus, cues } = sound.content(gato, 'name');
    expect(say(prompt)).toBe(es.exercises.phonological_cueing.now_name_it);
    expect(stimulus).toEqual({ kind: 'photo', url: gato.image_url });
    expect(cues).toEqual({ meaning: gato.definition, sound: 'ga', answer: 'gato' });

    const questions = sound.questions!(gato);
    expect(questions.map((q) => say(q.prompt as Message))).toEqual([
      es.exercises.phonological_cueing.first_sound_prompt,
      es.exercises.phonological_cueing.syllable_count_prompt,
      es.exercises.phonological_cueing.rhyme_prompt,
    ]);
    expect(questions[0].answer).toBe('ga');
    expect(questions[1].answer).toBe('dos');
    expect(rhymes('gato', questions[2].answer)).toBe(true);
    expect(WORDS_ES.map((w) => w.word)).toContain(questions[2].answer);
    expect(syllableSounds(questions[2].answer).join('')).not.toBe(syllableSounds('gato').join(''));
    for (const wrong of questions[2].wrong) expect(rhymes('gato', wrong)).toBe(false);
    for (const q of questions) {
      expect(q.wrong, q.answer).toHaveLength(3);
      expect(new Set([q.answer, ...q.wrong].map((v) => v.trim().toLowerCase())).size, q.answer).toBe(4);
    }
  });

  it('leaves out a sound question it cannot ask honestly, and still gives every word one', { timeout: 60_000 }, () => {
    const sound = wordSource(WORDS_ES, 'sound');
    const prompts = (word: Word) =>
      sound.questions!(word).map((q) => (q.prompt as Message).key.replace('exercises.phonological_cueing.', ''));
    // perro has no rhyming partner in the bank: first sound and syllable count only.
    expect(prompts(byWord('perro'))).toEqual(['first_sound_prompt', 'syllable_count_prompt']);
    // sol is one syllable: its first sound is the word itself.
    expect(prompts(byWord('sol'))).toEqual(['syllable_count_prompt', 'rhyme_prompt']);
    // pingüino has an ambiguous spoken count: no count question.
    expect(prompts(byWord('pingüino'))).not.toContain('syllable_count_prompt');
    for (const word of WORDS_ES) {
      const questions = sound.questions!(word);
      expect(questions.length, word.word).toBeGreaterThan(0);
      for (const q of questions) {
        expect(new Set([q.answer, ...q.wrong].map((v) => v.trim().toLowerCase())).size, `${word.word}: ${q.answer}`).toBe(4);
      }
    }
  });

  it('asks of a verb its action, of a feeling its emotion and of a colour its colour', () => {
    const promptOf = (word: Word) => say(words.content(word, 'name').prompt);
    expect(promptOf(byWord('correr'))).toBe(es.exercises.picture_naming.what_action);
    expect(promptOf(WORDS_ES.find((w) => w.categories.includes('emotions'))!)).toBe(es.exercises.picture_naming.what_feeling);
    expect(promptOf(WORDS_ES.find((w) => w.categories.includes('colors'))!)).toBe(es.exercises.picture_naming.what_colour);
    expect(promptOf(byWord('gato'))).toBe(es.exercises.picture_naming.what_is_this);
  });

  it.each([
    ['pollo', 'gallina'], // synonym on one side only
    ['sombrero', 'gorra'],
    ['pájaro', 'loro'], // accepted name
    ['hijo', 'hermano'],
    ['esposo', 'esposa'],
    ['negro', 'gato'], // the photo of a black cat
  ])('never opposes %s and %s', (a, b) => {
    expect(words.foilPool(byWord(a), 'name')).not.toContain(byWord(b));
    expect(words.foilPool(byWord(b), 'name')).not.toContain(byWord(a));
  });

  it('has accepted names only within a class: the others are never opposed anyway', () => {
    const crossing = WORDS_ES.flatMap((w) => (w.accepted_names ?? []).map((name) => [w, byWord(name)]))
      .filter(([a, b]) => classOf(a) !== classOf(b));
    expect(crossing.map((pair) => pair.map((w) => w.word))).toEqual([]);
  });

  it('never opposes two words that are written the same', () => {
    const [fruit, colour] = WORDS_ES.filter((w) => w.word === 'naranja');
    expect(words.foilPool(fruit, 'name')).not.toContain(colour);
  });
});

describe('the figures source', () => {
  it('asks for the name of the highlighted part', () => {
    const paris = world.content(find(world, 'capital-fra'), 'name');
    expect(say(paris.prompt)).toBe('¿Cuál es la capital de Francia?');
    expect(paris.stimulus).toEqual({
      kind: 'figure',
      figure: worldFigure,
      label: { key: 'exercises.world_map.figure_label' },
      regions: ['fra'],
      view: 'europe',
    });
    expect(paris.cues).toMatchObject({ sound: 'Pa', answer: 'París' });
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

  it('asks for the place of a named part, without the start of its name as help', () => {
    const { prompt, cues, stimulus } = world.content(find(world, 'country-fra'), 'place');
    expect(say(prompt)).toBe('Encuentra: Francia');
    expect(cues).toEqual({
      meaning: { key: 'exercises.figures.belongs_to.continent', params: { name: 'Europa' } },
      answer: 'Francia',
    });
    expect(stimulus).toMatchObject({ regions: ['fra'], view: 'europe' });
    expect(say(skeleton.content(find(skeleton, 'bone-ribs'), 'place').prompt)).toBe('Encuentra: costillas');
  });

  it('brings what was not named back as a place, except a capital, which has none', () => {
    for (const source of [world, spain, skeleton]) {
      for (const it of source.items) {
        const first = it.id.startsWith('capital-') ? 'name' : 'place';
        expect(source.returns(it), it.id).toEqual([first, 'name']);
        if (first === 'name') expect(() => source.content(it, 'place')).toThrow(/no place/);
      }
    }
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
  });

  it('helps with the description of an entity that has one, in the language of the names', async () => {
    const meaning = (source: ItemSource) => source.content(find(source, 'bone-cranium'), 'name').cues.meaning;
    expect(meaning(skeleton)).toBe('Protege el cerebro');
    expect(meaning(await load(FIGURE_BANKS.skeleton, 'ca'))).toBe('Protegeix el cervell');
    expect(skeleton.items.every((i) => typeof skeleton.content(i, 'name').cues.meaning === 'string')).toBe(true);
  });

  it('names items and prompts in the language asked for', async () => {
    const source = await load(FIGURE_BANKS.world, 'ca');
    expect(find(source, 'country-esp').word).toBe('Espanya');
    expect(say(source.content(find(source, 'capital-esp'), 'name').prompt, ca)).toContain('Espanya');
  });

  it('has a prompt, a highlight and a name for every item, both ways', () => {
    for (const source of [world, spain, skeleton]) {
      for (const it of source.items) {
        for (const direction of new Set(['name', ...source.returns(it)] as const)) {
          const { prompt, stimulus, cues } = source.content(it, direction);
          expect(say(prompt), it.id).not.toMatch(/undefined|\{/);
          if (stimulus.kind !== 'figure') throw new Error(`${it.id} is not in a figure`);
          expect(stimulus.regions.length, it.id).toBeGreaterThan(0);
          expect(say(stimulus.label)).toMatch(/resaltada$/);
          if (typeof cues.meaning === 'object') expect(say(cues.meaning), it.id).toMatch(/^(Continente|Comunidad): \p{L}/u);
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
        const foils = source.foilPool(it, 'name');
        expect(foils).not.toContain(it);
        expect(foils.length, it.id).toBeGreaterThan(5);
      }
    }
    const capitals = world.foilPool(find(world, 'capital-fra'), 'name');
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
    const source = figureSource({ ...FIGURE_BANKS.world, entities }, worldFigure, 'es');
    expect(source.foilPool(source.items[0], 'name').map((i) => i.word)).toEqual(['París']);
    expect(source.foilPool(source.items[2], 'name').map((i) => i.word)).toEqual(['Ciudad del Cabo', 'París']);
  });
});

describe('the sound cue', () => {
  it('is the first syllable, past an article', () => {
    const cue = (name: string) => soundCue(name).sound;
    expect(cue('Francia')).toBe('Fran');
    expect(cue('La Rioja')).toBe('Rio');
    expect(cue('El Cairo')).toBe('Cai');
    expect(cue('Las Palmas')).toBe('Pal');
    expect(cue('A Coruña')).toBe('Co');
    expect(cue("L'Hospitalet")).toBe('Hos');
    expect(cue('Laos')).toBe('La'); // no article
    expect(cue('ojo')).toBe('o');
  });

  it('is absent when it would be the whole name', () => {
    for (const name of ['pan', 'Chad', 'Minsk', 'La Paz']) expect(soundCue(name)).toEqual({});
  });

  it('never gives a name away, nor just its article, in any bank', () => {
    const none = (source: ItemSource) =>
      source.items.filter((item) => {
        const { sound, answer } = source.content(item, 'name').cues;
        if (sound) expect(answer.length, answer).toBeGreaterThan(sound.length);
        if (/^(el|la|los|las|a) /i.test(answer)) {
          expect(sound?.toLowerCase(), answer).not.toBe(answer.split(' ')[0].toLowerCase());
        }
        return !sound;
      }).map((item) => item.word);
    expect(none(world).sort()).toEqual(['Chad', 'Kiev', 'Minsk', 'Riad']);
    expect(none(spain)).toEqual([]);
    expect(none(skeleton)).toEqual([]);
    expect(none(words)).toHaveLength(14); // pan, sol, pez…
  });
});

describe('the options of a place question', () => {
  /** What the options show, for foils chosen at this level. */
  const ask = (source: ItemSource<Item, FigureStimulus>, id: string, level = 5) => {
    const target = find(source, id);
    const { stimulus, drawOption } = source.content(target, 'place');
    const options = [target, ...buildFoils(target, source, level, 'place', seededRandom(1))];
    return { view: stimulus.view, options, tiles: options.map((option) => drawOption!(option)) };
  };

  it('are all drawn on the same close-up', () => {
    const { view, options, tiles } = ask(world, 'country-fra');
    expect(view).toBe('europe');
    expect(new Set(tiles.map(({ figure }) => figure.viewBox))).toEqual(new Set([worldFigure.views!.europe.viewBox]));
    expect(tiles.map(({ regions }) => regions)).toEqual(options.map((o) => [o.id.replace('country-', '')]));
    // The close-up is the whole drawing: no locator beside it.
    expect(tiles.every((tile) => tile.view === undefined)).toBe(true);
  });

  it.each([
    [world, 'continent-africa'], // of which there is a close-up, but no two in one
    [world, 'country-rus'],
    [spain, 'community-galicia'],
    [spain, 'province-bi'],
    [skeleton, 'bone-cranium'], // only the jaw shares its close-up
    [skeleton, 'bone-tibia'], // too like the fibula
  ])('are drawn on the whole figure when no close-up has enough of them (%#)', (source, id) => {
    const { view, tiles } = ask(source, id);
    expect(view).toBeUndefined();
    const { figure } = source.content(find(source, id), 'name').stimulus;
    expect(tiles.map((tile) => tile.figure.viewBox)).toEqual(tiles.map(() => figure.viewBox));
  });

  it('never include two places that look the same, and are never too few', { timeout: 60_000 }, () => {
    for (const source of [world, spain, skeleton]) {
      for (const { id } of source.items.filter((it) => source.returns(it)[0] === 'place')) {
        const { tiles, options } = ask(source, id);
        const names = options.map((o) => o.word).join();
        expect(tiles, names).toHaveLength(4);
        const marks = tiles.map((tile) => markOf(tile.figure, tile.regions));
        marks.forEach((mark, i) =>
          marks.slice(i + 1).forEach((other) => expect(areApart(mark, other), names).toBe(true)));
      }
    }
  });

  it('leave out what looks like the ones already chosen', () => {
    const [spainItem, slovenia, croatia] = ['esp', 'svn', 'hrv'].map((id) => find(world, `country-${id}`));
    expect(world.foilPool(spainItem, 'place')).toEqual(expect.arrayContaining([slovenia, croatia]));
    expect(world.foilPool(spainItem, 'place', [slovenia])).not.toContain(croatia);
    expect(world.foilPool(spainItem, 'name', [slovenia])).toContain(croatia);
  });
});

describe('the meaning as help', () => {
  /** Whether it is offered for this item among these other options. */
  const isOffered = <T extends Item>(source: ItemSource<T>, target: T, foils: T[], direction: Direction = 'name') =>
    openTrial(
      { item: target, direction, pass: 0 }, { ...source, foilPool: () => foils } as ItemSource, 3, 0
    ).state.setup.hints.has('meaning');
  const countries = (...ids: string[]) => ids.map((id) => find(world, `country-${id}`));
  const [france] = countries('fra');

  it.each(['name', 'place'] as const)('of a country is its continent, if another is on offer (%s)', (direction) => {
    expect(isOffered(world, france, countries('esp', 'nor', 'grc'), direction)).toBe(false);
    expect(isOffered(world, france, countries('ken', 'jpn', 'bra'), direction)).toBe(true);
    expect(isOffered(world, france, countries('esp', 'nor', 'bra'), direction)).toBe(true);
  });

  it('of a bone is its description, always its own, for its name and for its place', () => {
    for (const bone of skeleton.items) {
      for (const direction of ['name', 'place'] as const) {
        for (const level of [1, 3, 5]) {
          const foils = buildFoils(bone, skeleton, level, direction, seededRandom(level));
          expect(isOffered(skeleton, bone, foils, direction), bone.word).toBe(true);
        }
      }
    }
    expect(skeleton.content(find(skeleton, 'bone-cranium'), 'place').cues)
      .toEqual({ meaning: 'Protege el cerebro', answer: 'cráneo' });
  });

  it('of a word is its definition, always its own', () => {
    for (const word of WORDS_ES.filter((_, i) => i % 10 === 0)) {
      const foils = buildFoils(word, words, 5, 'name', seededRandom(1));
      expect(isOffered(words, word, foils), word.word).toBe(true);
    }
  });
});

describe('regionsOf', () => {
  const regions = (bank: FigureBank, figure: FigureData, id: string) =>
    regionsOf(bank.entities.find((e) => e.id === id)!, bank.entities, figure);

  it('splits Russia per continent and joins it for the country', () => {
    expect(regions(FIGURE_BANKS.world, worldFigure, 'continent-europe')).toContain('rus-w');
    expect(regions(FIGURE_BANKS.world, worldFigure, 'continent-europe')).not.toContain('rus-e');
    expect(regions(FIGURE_BANKS.world, worldFigure, 'continent-asia')).toContain('rus-e');
    expect(regions(FIGURE_BANKS.world, worldFigure, 'country-rus')).toEqual(['rus-w', 'rus-e']);
  });

  it('draws a community as its provinces and a capital as the shape it belongs to', () => {
    expect(regions(FIGURE_BANKS.spain, spainFigure, 'community-canarias').sort()).toEqual(['gc', 'tf']);
    expect(regions(FIGURE_BANKS.spain, spainFigure, 'community-pais-vasco').sort()).toEqual(['bi', 'ss', 'vi']);
    expect(regions(FIGURE_BANKS.world, worldFigure, 'capital-esp')).toEqual(['esp']);
  });
});

it('every item is within reach of the best level practice leads to', { timeout: 60_000 }, () => {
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
