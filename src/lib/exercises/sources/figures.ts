import { FIGURE_RETURNS, WORD_RETURNS } from '$lib/engine/session-queue';
import { BONES, CONFUSABLE_BONES } from '$lib/data/anatomy/bone-data';
import { GEO_BANKS } from '$lib/data/geo/geo-data';
import type { Item, Language } from '$lib/types';
import type { BoneEntity, FigureData, GeoEntity } from '$lib/types/figure-types';
import { cutTo, regionIdsOf, viewsShowing } from '$lib/utils/figure';
import { placeQuestions } from './place';
import { sameName, soundCue, type FigureStimulus, type ItemSource } from './source';

type Entity = GeoEntity | BoneEntity;

export interface FigureBank {
  /** i18n key that describes the figure without naming what is highlighted. */
  label: string;
  entities: readonly Entity[];
  /** Pairs of ids whose names or places are easily swapped. */
  confusable?: readonly (readonly [string, string])[];
  /** The path data is heavy, so it stays out of the main bundle. */
  loadFigure: () => Promise<FigureData>;
}

export const FIGURE_BANKS = {
  world: {
    label: 'exercises.world_map.figure_label',
    entities: GEO_BANKS['world-map'],
    loadFigure: () => import('$lib/data/geo/geo-paths-world').then((m) => m.GEO_MAP_WORLD),
  },
  spain: {
    label: 'exercises.spain_map.figure_label',
    entities: GEO_BANKS['spain-map'],
    loadFigure: () => import('$lib/data/geo/geo-paths-spain').then((m) => m.GEO_MAP_SPAIN),
  },
  skeleton: {
    label: 'exercises.skeleton.figure_label',
    entities: BONES,
    confusable: CONFUSABLE_BONES,
    loadFigure: () => import('$lib/data/anatomy/skeleton-paths').then((m) => m.SKELETON_FIGURE),
  },
} satisfies Record<string, FigureBank>;

/** `{name}` is the entity's parent: a capital is asked for by its country. */
const NAME_PROMPTS: Record<Entity['kind'], string> = {
  continent: 'exercises.world_map.prompt_continent',
  country: 'exercises.world_map.prompt_country',
  capital: 'exercises.world_map.prompt_capital',
  community: 'exercises.spain_map.prompt_community',
  province: 'exercises.spain_map.prompt_province',
  'province-capital': 'exercises.spain_map.prompt_capital',
  bone: 'exercises.skeleton.prompt_bone',
};

/** A map or the skeleton: name the highlighted part, or find the part that is named. */
export function figureSource(bank: FigureBank, figure: FigureData, language: Language): ItemSource<Item, FigureStimulus> {
  const nameOf = (entity: Entity) => entity.names[language];
  const byId = new Map(bank.entities.map((entity) => [entity.id, entity]));
  const parentOf = ({ parentId }: Entity) => (parentId ? byId.get(parentId) : undefined);
  /** From the parent outwards: a capital's country, then its continent. */
  const ancestorsOf = (entity: Entity): Entity[] => {
    const parent = parentOf(entity);
    return parent ? [parent, ...ancestorsOf(parent)] : [];
  };
  /** A capital has none of its own: it is drawn as its country, so only its name can be asked for. */
  const hasPlace = (entity: Entity) => parentOf(entity)?.regionId !== entity.regionId;
  const regions = (entity: Entity) => regionsOf(entity, bank.entities, figure);
  const views = new Map(bank.entities.map((entity) => [entity, viewsShowing(regions(entity), figure)]));
  const viewsOf = (entity: Entity) => views.get(entity)!;
  const confusableWith = (id: string) =>
    (bank.confusable ?? []).filter((pair) => pair.includes(id)).map(([a, b]) => (a === id ? b : a));

  const items: Item[] = bank.entities.map((entity) => ({
    id: entity.id,
    word: nameOf(entity),
    difficulty: entity.difficulty,
    categories: [...ancestorsOf(entity).map(({ id }) => id), ...viewsOf(entity)],
    confusableWith: confusableWith(entity.id),
  }));
  const itemOf = new Map(bank.entities.map((entity, i) => [entity, items[i]]));

  const canBeCalled = (entity: Entity, name: string) =>
    [nameOf(entity), ...(entity.acceptedNames ?? [])].some((known) => sameName(known, name));
  /** Another kind would not answer the question. */
  const rivalsOf = (target: Entity) =>
    bank.entities.filter(
      (other) =>
        other.kind === target.kind &&
        // The same part of the figure would answer it as well: two capitals of one country.
        other.regionId !== target.regionId &&
        !canBeCalled(target, nameOf(other)) &&
        !canBeCalled(other, nameOf(target))
    );
  const placeQuestion = placeQuestions(figure, regions, viewsOf, rivalsOf);

  return {
    items,
    returns: ({ id }) => (hasPlace(byId.get(id)!) ? FIGURE_RETURNS : WORD_RETURNS),
    content({ id }, direction) {
      const entity = byId.get(id)!;
      const name = nameOf(entity);
      const parent = parentOf(entity);
      // The nearest one the prompt does not name: for a capital, the continent
      // or community and not its country or province.
      const whereabouts = ancestorsOf(entity).at(-1);
      const stimulus: FigureStimulus = {
        kind: 'figure',
        figure,
        label: { key: bank.label },
        regions: regions(entity),
      };
      const meaning = entity.description?.[language] ?? (whereabouts && {
        key: `exercises.figures.belongs_to.${whereabouts.kind}`,
        params: { name: nameOf(whereabouts) },
      });
      const cues = {
        ...(meaning && { meaning }),
        answer: name,
      };
      if (direction === 'name') {
        return {
          prompt: { key: NAME_PROMPTS[entity.kind], params: parent && { name: nameOf(parent) } },
          stimulus: { ...stimulus, view: viewsOf(entity)[0] },
          cues: { ...cues, ...soundCue(name) },
        };
      }
      if (!hasPlace(entity)) throw new Error(`${id} has no place of its own to ask for`);
      const view = placeQuestion(entity).view;
      return {
        // A label, not a sentence: some names would need an article or a plural verb.
        prompt: { key: 'exercises.figures.prompt_place', params: { name } },
        stimulus: { ...stimulus, view },
        // The question says the name, so there is no first syllable to help with.
        cues,
        drawOption: (option) => ({
          ...stimulus,
          figure: cutTo(figure, view),
          regions: regions(byId.get(option.id)!),
        }),
      };
    },
    foilPool({ id }, direction, chosen = []) {
      const target = byId.get(id)!;
      const foils = direction === 'name'
        ? rivalsOf(target)
        : placeQuestion(target).foils(chosen.map((item) => byId.get(item.id)!));
      return foils.map((entity) => itemOf.get(entity)!);
    },
  };
}

/**
 * The regions to highlight for an entity. One without a shape of its own (a
 * Spanish community) is drawn as the entities whose parent it is.
 */
export function regionsOf(entity: Entity, entities: readonly Entity[], figure: FigureData): string[] {
  const { regionId } = entity;
  const shapes = [...figure.layers, ...(figure.insets ?? []).map((inset) => inset.regions)];
  if (figure.groups?.[regionId] || shapes.some((regions) => regionId in regions)) {
    return regionIdsOf(regionId, figure);
  }
  return entities
    .filter((other) => other.parentId === entity.id)
    .flatMap((child) => regionsOf(child, entities, figure));
}
