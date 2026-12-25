import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { BONES, CONFUSABLE_BONES } from './bone-data';
import { SKELETON_FIGURE } from './skeleton-paths';
import { GEO_ENTITIES } from '$lib/data/geo/geo-data';
import { WORDS_ES } from '$lib/data/words-es';
import { regionIdsOf, viewsShowing } from '$lib/utils/figure';

const { layers, views = {} } = SKELETON_FIGURE;
const regions = Object.assign({}, ...layers) as Record<string, string>;
const LOCALES = ['es', 'ca', 'eu', 'en'] as const;

const regionsOf = (regionId: string) => regionIdsOf(regionId, SKELETON_FIGURE);

describe('bone bank', () => {
  it('has the 21 bones of the three tiers, by Spanish name', () => {
    const tier = (t: number) => BONES.filter((b) => b.difficulty === t).map((b) => b.names.es);
    expect(tier(1)).toEqual([
      'cráneo', 'mandíbula', 'costillas', 'columna vertebral', 'clavícula', 'pelvis', 'fémur', 'rótula',
    ]);
    expect(tier(2)).toEqual(['esternón', 'omóplato', 'húmero', 'tibia']);
    expect(tier(4)).toEqual([
      'sacro', 'coxis', 'radio', 'cúbito', 'falanges', 'metacarpo', 'peroné', 'metatarso', 'tarso',
    ]);
    expect(BONES).toHaveLength(21);
  });

  it('uses ids that are unique across every bank sharing the id space of attempts and cards', () => {
    const ids = [...BONES, ...GEO_ENTITIES, ...WORDS_ES].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('refers to every region except the context, and to nothing else', () => {
    const referenced = BONES.flatMap((b) => regionsOf(b.regionId));
    const askable = Object.keys(regions).filter((id) => id !== 'context');
    expect(referenced.toSorted()).toEqual(askable.toSorted());
  });

  it('is shown enlarged in one view, except the phalanges (hand and foot)', () => {
    for (const b of BONES) {
      const expected = b.id === 'bone-phalanges' ? ['hand', 'foot'] : [expect.any(String)];
      expect(viewsShowing(regionsOf(b.regionId), SKELETON_FIGURE), b.id).toEqual(expected);
    }
    expect(viewsShowing(['coccyx'], SKELETON_FIGURE)).toEqual(['pelvis']);
    expect(viewsShowing(['tarsals'], SKELETON_FIGURE)).toEqual(['foot']);
  });

  /** "Còccix" and "coccix" look the same to a reader in a hurry. */
  const normalized = (name: string) =>
    name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

  it('names every bone in all four locales, without duplicates within a locale', () => {
    for (const locale of LOCALES) {
      const names = BONES.map((b) => normalized(b.names[locale]));
      for (const name of names) expect(name).not.toBe('');
      expect(new Set(names).size, locale).toBe(names.length);
    }
  });

  it('never shares a displayed or accepted name between bones, ignoring case and accents', () => {
    const owner = new Map<string, string>();
    for (const b of BONES) {
      for (const name of [...Object.values(b.names), ...(b.acceptedNames ?? [])].map(normalized)) {
        expect(owner.get(name) ?? b.id, name).toBe(b.id);
        owner.set(name, b.id);
      }
    }
  });

  it('accepts escápula for omóplato', () => {
    expect(BONES.find((b) => b.names.es === 'omóplato')?.acceptedNames).toContain('escápula');
  });

  it('marks the confusable neighbour pairs', () => {
    const byId = new Map(BONES.map((b) => [b.id, b]));
    const pairs = CONFUSABLE_BONES.map((pair) => pair.map((id) => byId.get(id)?.names.es));
    expect(pairs).toEqual([
      ['tibia', 'peroné'],
      ['radio', 'cúbito'],
      ['metacarpo', 'metatarso'],
    ]);
  });
});

describe('the descriptions, which help before the first syllable does', () => {
  const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const wordsOf = (text: string) => plain(text).match(/\p{L}+/gu) ?? [];
  /** "Bone", alone or as the ending of Basque names, says nothing about which. */
  const isGeneric = (word: string) => /^(huesos?|os|ossos|hezur\p{L}*|bones?)$/u.test(word);
  /**
   * What the words derived from a name keep of it: at most four letters
   * (costilla, costal), and nothing from its last vowel on, which may change
   * (fémur, femoral). The Basque article does not count (femurra).
   */
  const stemOf = (word: string) => {
    const bare = word.replace(/rra$/, 'r');
    const lastVowel = Math.max(...[...'aeiou'].map((vowel) => bare.lastIndexOf(vowel)));
    return bare.slice(0, Math.max(3, Math.min(4, lastVowel)));
  };
  const uses = (text: string, names: string[]) => {
    const stems = names.flatMap(wordsOf).filter((word) => !isGeneric(word)).map(stemOf);
    return wordsOf(text).filter((word) => stems.some((stem) => word.startsWith(stem)));
  };

  it('finds a name in any of its forms', () => {
    expect(uses('Junto al costado', ['costillas'])).toEqual(['costado']);
    expect(uses('Under one rib', ['ribs'])).toEqual(['rib']);
    expect(uses('El hueso sácro', ['hueso sacro'])).toEqual(['sacro']);
    expect(uses('Belaunaren aurrean', ['belaunezurra'])).toEqual(['belaunaren']);
    expect(uses('Es el hueso del muslo', ['hueso sacro'])).toEqual([]);
  });

  it.each([
    ['es', `craneal mandibular costal vertebral clavicular pélvico femoral rotuliano esternal escapular humeral
      tibial sacral coxal radial cubital falángico metacarpiano peroneo metatarsiano tarsiano`],
    ['ca', `cranial mandibular costal vertebral clavicular pelvià femoral rotular esternal escapular humeral
      tibial sacral coccigi radial cubital falàngic metacarpià peroneal metatarsià tarsià`],
    ['eu', `garezurreko barailako saihetseko bizkarreko klabikular pelbiko femoral belauneko bularreko eskapular
      besahezurreko tibial sakroko uzkornoko erradial kubital falangeko metakarpoko peroneko metatartsoko tartsoko`],
    ['en', `cranial mandibular rib spinal clavicular pelvic femoral patellar sternal scapular humeral
      tibial sacral coccygeal radial ulnar phalangeal metacarpal fibular metatarsal tarsal`],
  ] as const)('catches the word derived from each name (%s)', (locale, derived) => {
    const words = derived.split(/\s+/);
    expect(words).toHaveLength(BONES.length);
    BONES.forEach((b, i) => {
      expect(uses(`Es el ${words[i]}`, [b.names[locale], ...(b.acceptedNames ?? [])]), words[i]).toHaveLength(1);
    });
  });

  it.each(LOCALES)('are short, all different, and name no bone (%s)', (locale) => {
    const texts = BONES.map((b) => b.description[locale]);
    expect(new Set(texts).size).toBe(BONES.length);
    for (const b of BONES) {
      const text = b.description[locale];
      expect(text.length, text).toBeGreaterThan(10);
      expect(text.length, text).toBeLessThanOrEqual(45);
      expect(uses(text, [b.names[locale], ...(b.acceptedNames ?? [])]), text).toEqual([]);
      for (const other of BONES.filter((o) => o !== b)) {
        // Another bone's displayed name may be an option next to this description.
        expect(uses(text, [other.names[locale]]), `${text} / ${other.names[locale]}`).toEqual([]);
        for (const name of other.acceptedNames ?? []) {
          expect(` ${wordsOf(text).join(' ')} `, text).not.toContain(` ${wordsOf(name).join(' ')} `);
        }
      }
    }
  });
});

type Point = [number, number];
type Box = { left: number; top: number; right: number; bottom: number };

/** Each closed shape of a region ("Mx y" + relative curves), sampled as a polygon. */
function shapesOf(d: string): Point[][] {
  return d.split('M').slice(1).map((sub) => {
    const [move, curves] = sub.split('c');
    const numbers = (s: string) => s.match(/-?[\d.]+/g)!.map(Number);
    let [x, y] = numbers(move);
    const points: Point[] = [[x, y]];
    const offsets = numbers(curves);
    for (let i = 0; i < offsets.length; i += 6) {
      const [ax, ay, bx, by, cx, cy] = offsets.slice(i, i + 6);
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const [p, q, r] = [3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
        points.push([x + p * ax + q * bx + r * cx, y + p * ay + q * by + r * cy]);
      }
      x += cx;
      y += cy;
    }
    return points;
  });
}

function boxOf(points: Point[]): Box {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

function frameOf(viewBox: string): Box {
  const [x, y, width, height] = viewBox.split(' ').map(Number);
  return { left: x, top: y, right: x + width, bottom: y + height };
}

const centreX = (b: Box) => (b.left + b.right) / 2;
const centreY = (b: Box) => (b.top + b.bottom) / 2;
const inside = (a: Box, b: Box) =>
  a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
const overlap = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function areaOf(points: Point[]): number {
  const twice = points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - nx * y;
  }, 0);
  return Math.abs(twice) / 2;
}

/** Even-odd ray cast. */
function contains(polygon: Point[], [x, y]: Point): boolean {
  let within = false;
  polygon.forEach(([ax, ay], i) => {
    const [bx, by] = polygon[(i + 1) % polygon.length];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) within = !within;
  });
  return within;
}

const shapes = Object.fromEntries(Object.entries(regions).map(([id, d]) => [id, shapesOf(d)]));
const whole = (id: string) => boxOf(shapes[id].flat());

describe('generated skeleton figure', () => {
  it('emits only move, relative curve and close commands', () => {
    for (const [id, d] of Object.entries(regions)) {
      expect(d, id).toMatch(/^(M-?[\d.]+[ -][\d.]+c[\d. -]+z?)+$/);
    }
  });

  it('keeps every region inside the figure', () => {
    const figure = frameOf(SKELETON_FIGURE.viewBox);
    for (const id of Object.keys(regions)) expect(inside(whole(id), figure), id).toBe(true);
  });

  it('frames every region assigned to a view, never cutting through a bone', () => {
    // Limb views show one side, so the other side may lie fully outside.
    for (const [viewId, view] of Object.entries(views)) {
      const frame = frameOf(view.viewBox);
      for (const id of view.regions) {
        const visible = shapes[id].map(boxOf).filter((box) => overlap(box, frame));
        expect(visible.length, `${viewId}: ${id}`).toBeGreaterThan(0);
        for (const box of visible) expect(inside(box, frame), `${viewId}: ${id}`).toBe(true);
      }
    }
  });

  it('assigns every askable region to exactly one view', () => {
    const framed = Object.values(views).flatMap((v) => v.regions);
    const askable = Object.keys(regions).filter((id) => id !== 'context');
    expect(framed.toSorted()).toEqual(askable.toSorted());
  });

  it('stays within the 150 KB module budget', () => {
    const module = readFileSync(new URL('./skeleton-paths.ts', import.meta.url));
    expect(module.byteLength).toBeLessThanOrEqual(150 * 1024);
  });
});

describe('skeleton anatomy', () => {
  const MIDLINE = centreX(whole('spine'));
  const SIDES = ['viewer-left', 'viewer-right'] as const;
  const PAIRED = [
    'clavicle', 'scapula', 'ribs', 'humerus', 'ulna', 'radius', 'metacarpals', 'phalanges-hand',
    'femur', 'patella', 'tibia', 'fibula', 'tarsals', 'metatarsals', 'phalanges-foot',
  ];
  /** Smaller side's drawn area over the larger's. */
  const MIN_SIDE_RATIO = 0.8;
  const UNPAIRED = ['cranium', 'mandible', 'spine', 'sternum', 'pelvis', 'sacrum', 'coccyx'];

  type Side = (typeof SIDES)[number];
  const shapesOn = (id: string, side: Side) =>
    shapes[id].filter((s) => centreX(boxOf(s)) < MIDLINE === (side === 'viewer-left'));
  const half = (id: string, side: Side) => boxOf(shapesOn(id, side).flat());
  const lateral = (b: Box) => Math.abs(centreX(b) - MIDLINE);

  /** Asserts the regions follow each other from head to toe. */
  const expectDownwards = (boxes: [string, Box][]) => {
    for (let i = 1; i < boxes.length; i++) {
      const [[upperId, upper], [lowerId, lower]] = [boxes[i - 1], boxes[i]];
      expect(centreY(upper), `${upperId} above ${lowerId}`).toBeLessThan(centreY(lower));
    }
  };

  it('classifies every bone region as paired or on the midline', () => {
    const askable = Object.keys(regions).filter((id) => id !== 'context');
    expect([...PAIRED, ...UNPAIRED].toSorted()).toEqual(askable.toSorted());
  });

  it('draws every paired bone complete on both sides', () => {
    for (const id of PAIRED) {
      for (const side of SIDES) expect(shapesOn(id, side).length, `${id} ${side}`).toBeGreaterThan(0);
      // The sides are posed differently but alike in size, so a side reduced
      // to a fragment (a femur keeping its ends but not its shaft) fails.
      const [a, b] = SIDES.map((side) =>
        shapesOn(id, side).reduce((sum, shape) => sum + areaOf(shape), 0)
      );
      expect(Math.min(a, b) / Math.max(a, b), id).toBeGreaterThan(MIN_SIDE_RATIO);
    }
  });

  it.each([['ribs', 12], ['metacarpals', 5], ['phalanges-hand', 14], ['metatarsals', 5]])(
    'draws every one of the %s on each side (%i)',
    (id, count) => {
      for (const side of SIDES) expect(shapesOn(id, side), side).toHaveLength(count);
    }
  );

  it('centres every unpaired bone on the midline', () => {
    for (const id of UNPAIRED) expect(lateral(whole(id)), id).toBeLessThan(5);
  });

  it('orders the trunk from head to toe', () => {
    expectDownwards(
      ['cranium', 'mandible', 'clavicle', 'sternum', 'ribs', 'pelvis'].map((id) => [id, whole(id)])
    );
    expectDownwards(['spine', 'sacrum', 'coccyx'].map((id) => [id, whole(id)]));
    expect(whole('spine').bottom).toBeLessThan(whole('sacrum').bottom);
    expect(whole('coccyx').top).toBeGreaterThan(centreY(whole('sacrum')));
    // The girdle surrounds the sacrum, and the column runs from the jaw to it.
    expect(whole('pelvis').left).toBeLessThan(whole('sacrum').left);
    expect(whole('pelvis').right).toBeGreaterThan(whole('sacrum').right);
    expect(whole('spine').top).toBeLessThan(whole('mandible').bottom);
    expect(whole('spine').bottom).toBeGreaterThan(whole('sacrum').top);
  });

  it.each(SIDES)('places the bones of the shoulder and arm (%s)', (side) => {
    const at = (id: string) => half(id, side);
    expectDownwards(
      ['clavicle', 'scapula', 'humerus', 'ulna', 'metacarpals', 'phalanges-hand'].map((id) => [id, at(id)])
    );
    expect(lateral(at('scapula'))).toBeGreaterThan(lateral(at('ribs')));
    expect(at('scapula').bottom).toBeLessThan(at('ribs').bottom);

    // At the wrist the radius is on the thumb side, in any forearm pose. The
    // thumb's metacarpal is the one that ends highest.
    const thumb = shapesOn('metacarpals', side)
      .map(boxOf)
      .reduce((a, b) => (b.bottom < a.bottom ? b : a));
    const wristX = (id: string) => {
      const { top, bottom } = at(id);
      const end = shapesOn(id, side).flat().filter(([, y]) => y > bottom - (bottom - top) * 0.1);
      return centreX(boxOf(end));
    };
    expect(Math.abs(wristX('radius') - centreX(thumb))).toBeLessThan(
      Math.abs(wristX('ulna') - centreX(thumb))
    );
  });

  it.each(SIDES)('places the bones of the leg and foot (%s)', (side) => {
    const at = (id: string) => half(id, side);
    expectDownwards(
      ['femur', 'patella', 'tibia', 'tarsals', 'metatarsals', 'phalanges-foot'].map((id) => [id, at(id)])
    );
    expect(lateral(at('fibula'))).toBeGreaterThan(lateral(at('tibia')));
    expect(centreY(at('fibula'))).toBeGreaterThan(at('patella').bottom);
    expect(at('fibula').bottom).toBeLessThan(centreY(at('metatarsals')));
    // The kneecap covers the joint between femur and tibia.
    expect(at('patella').top).toBeLessThan(at('femur').bottom);
    expect(at('patella').bottom).toBeGreaterThan(at('tibia').top);
  });

  it('stacks overlapping bones in the order they lie, each in its own layer', () => {
    for (const layer of layers) expect(Object.keys(layer)).toHaveLength(1);
    const order = layers.flatMap((layer) => Object.keys(layer));
    const pairs: [under: string, over: string][] = [
      ['scapula', 'ribs'],
      ['ribs', 'sternum'],
      ['ribs', 'context'],
      ['spine', 'sternum'],
      ['spine', 'mandible'],
      ['spine', 'cranium'],
      ['mandible', 'cranium'],
      ['sacrum', 'spine'],
      ['pelvis', 'femur'],
      ['femur', 'patella'],
      ['tibia', 'patella'],
      ['scapula', 'context'],
      ['context', 'clavicle'],
      ['humerus', 'radius'],
      ['ulna', 'radius'],
    ];
    for (const [under, over] of pairs) {
      expect(order.indexOf(under), `${under} under ${over}`).toBeLessThan(order.indexOf(over));
    }
  });

  it('keeps cartilage, carpals and eye sockets as context', () => {
    const inContext = (box: Box) =>
      shapes.context.map(boxOf).filter((b) => contains([
        [box.left, box.top], [box.right, box.top], [box.right, box.bottom], [box.left, box.bottom],
      ], [centreX(b), centreY(b)])).length;

    for (const side of SIDES) {
      // Eight carpals per hand, minus the ones a front view hides.
      const wrist = { ...half('metacarpals', side), top: half('radius', side).bottom - 5 };
      expect(inContext(wrist), `carpals ${side}`).toBeGreaterThanOrEqual(5);

      const ribs = half('ribs', side);
      expect(inContext(ribs), `costal cartilage ${side}`).toBeGreaterThanOrEqual(5);
    }
    expect(inContext(whole('cranium')), 'eye sockets').toBe(2);
    expect(whole('ribs').bottom, 'no wrist in the ribs').toBeLessThan(whole('pelvis').top);
  });

  it('has no context shape hidden inside a bone', () => {
    for (const shape of shapes.context) {
      for (const id of Object.keys(regions).filter((r) => r !== 'context')) {
        const swallowed = shapes[id].some((bone) => shape.every((point) => contains(bone, point)));
        expect(swallowed, `context shape at ${shape[0]} inside ${id}`).toBe(false);
      }
    }
  });
});
