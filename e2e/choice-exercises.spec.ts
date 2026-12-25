import { test, expect, type Page } from '@playwright/test';
import { gotoWithHydration, waitForDBSeed } from './helpers';
import { SETTLE, installSpeech, said, store } from './naming-flow';

/**
 * The six choice exercises on the shared trial: word matching, opposites and
 * synonyms, category sorting, odd one out, listen and choose, true or false.
 * A clean first tap is a choice attempt (right, no cue, no wrong tap), moves no
 * card and goes on by itself once the word is said. A wrong tap crosses that
 * option out, marks the right one — which still has to be tapped — and the
 * reveal then waits for "Siguiente".
 */

type WordRow = Record<string, any>;

/** Category labels of the Spanish UI, to read the bins and statements back. */
const CATEGORY_LABELS: Record<string, string> = {
  Animales: 'animals',
  Alimentos: 'food',
  Naturaleza: 'nature',
  'Partes del cuerpo': 'body-parts',
  Ropa: 'clothing',
  Colores: 'colors',
  Emociones: 'emotions',
  Familia: 'family',
  Hogar: 'household',
  Lugares: 'places',
  Profesiones: 'professions',
  Herramientas: 'tools',
  Vehículos: 'vehicles',
  Clima: 'weather',
  Acciones: 'actions',
  Escuela: 'school',
  Tecnología: 'technology',
  Deportes: 'sports',
  Música: 'music',
  Juguetes: 'toys',
};

/** Same rule as engine/category-relations.ts: the categories that take in others are nature's. */
const TAKES_IN: Record<string, string[]> = { nature: ['animals', 'weather', 'food'] };
const couldBelongTo = (word: WordRow, category: string) =>
  word.categories.includes(category) ||
  (TAKES_IN[category] ?? []).some((c) => word.categories.includes(c)) ||
  (word.borderline ?? []).includes(category);

const options = (page: Page) => page.locator('.option-button, .card-button, .answer-btn, .category-btn');
const cards = (page: Page) => page.locator('.option-card, .image-card, .answer-btn, .category-card');
const crossed = (page: Page) => page.locator('.option-card.crossed, .image-card.crossed, .answer-btn.crossed, .category-card.crossed');
const marked = (page: Page) =>
  page.locator('.option-card.answer, .image-card.answer, .answer-btn.answer, .category-card.answer');
const revealed = (page: Page) =>
  page.locator('.option-card.correct, .image-card.correct, .answer-btn.correct, .category-card.correct-btn');
const next = (page: Page) => page.getByRole('button', { name: 'Siguiente', exact: true });
const progress = (page: Page) => page.locator('.exercise-shell');

async function open(page: Page, slug: string) {
  await installSpeech(page, true);
  await gotoWithHydration(page, './');
  await waitForDBSeed(page, 500);
  await page.goto(`./exercises/${slug}`, { waitUntil: 'domcontentloaded' });
  await expect(options(page).first()).toBeVisible();
  await page.waitForTimeout(SETTLE);
}

const words = (page: Page): Promise<WordRow[]> => store(page, 'words');

/** Indexes of the right options of the round on show, read from the page and the word bank. */
type Answers = { right: number[]; total: number };

const rightAnswers: Record<string, (page: Page) => Promise<Answers>> = {
  'word-matching': async (page) => {
    const word = (await page.locator('.prompt-text').innerText()).trim();
    const texts = (await options(page).allInnerTexts()).map((t) => t.trim());
    // Two words of the bank can share a name (naranja the fruit, the colour): the definition on show says which.
    const asked = (await words(page)).filter((w) => w.word === word);
    const right = texts.flatMap((t, i) => (asked.some((w) => t === w.definition.trim()) ? [i] : []));
    return { right, total: texts.length };
  },
  'opposites-synonyms': async (page) => {
    const prompt = (await page.locator('.prompt-text').innerText()).trim();
    const word = prompt.match(/'([^']+)'/)?.[1] ?? '';
    const opposite = prompt.includes('opuesto');
    const texts = (await options(page).allInnerTexts()).map((t) => t.trim().toLowerCase());
    const asked = (await words(page)).filter((w) => w.word === word);
    const right = texts.flatMap((text, i) => {
      const valid = asked.some((w) =>
        opposite
          ? text === w.opposite.trim().toLowerCase()
          : w.synonyms.some((s: string) => s.trim().toLowerCase() !== word.toLowerCase() && s.trim().toLowerCase() === text)
      );
      return valid ? [i] : [];
    });
    return { right, total: texts.length };
  },
  'category-sorting': async (page) => {
    const src = (await page.locator('.item-card img').getAttribute('src')) ?? '';
    const target = (await words(page)).find((w) => src.endsWith(w.image_url))!;
    const bins = (await page.locator('.category-card .btn-text').allInnerTexts()).map((t) => t.trim());
    const right = bins.flatMap((label, i) => (couldBelongTo(target, CATEGORY_LABELS[label]) ? [i] : []));
    return { right, total: bins.length };
  },
  'odd-one-out': async (page) => {
    const srcs = await page.locator('.card-button img').evaluateAll((els) =>
      els.map((el) => el.getAttribute('src') ?? '')
    );
    const bank = await words(page);
    const shown = srcs.map((src) => bank.find((w) => src.endsWith(w.image_url))!);
    const right = shown.flatMap((card, i) => {
      const others = shown.filter((_, j) => j !== i);
      const shared = others[0].categories.filter((c: string) => others.every((o) => o.categories.includes(c)));
      return shared.some((c: string) => !couldBelongTo(card, c)) ? [i] : [];
    });
    return { right, total: srcs.length };
  },
  'listen-choose': async (page) => {
    // The word is the spoken stimulus: the first thing said on arrival.
    const word = (await said(page))[0];
    const bank = await words(page);
    const srcs = await page.locator('.card-button img').evaluateAll((els) =>
      els.map((el) => el.getAttribute('src') ?? '')
    );
    const right = srcs.flatMap((src, i) => (bank.some((w) => w.word === word && src.endsWith(w.image_url)) ? [i] : []));
    return { right, total: srcs.length };
  },
  'yes-no': async (page) => {
    const src = (await page.locator('.stimulus-area img').getAttribute('src')) ?? '';
    const target = (await words(page)).find((w) => src.endsWith(w.image_url))!;
    const statement = (await page.locator('.statement-text:not(.waiting)').innerText()).trim();
    const value = statement.replace(/^(Es de la categoría|Se encuentra en|Su función es): /, '');
    const isTrue = statement.startsWith('Es de la categoría')
      ? CATEGORY_LABELS[value] === target.features.category
      : value === target.features[statement.startsWith('Se encuentra') ? 'location' : 'function'].trim();
    const labels = await options(page).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
    const wanted = isTrue ? 'Sí' : 'No';
    return { right: labels.flatMap((l, i) => (l.trim() === wanted ? [i] : [])), total: labels.length };
  },
  associations: async (page) => {
    // The cue chips name the word's associations: the answer is the word whose bank entry has them all.
    const cues = (await page.locator('.cues .cue').allInnerTexts()).map((t) => t.trim().toLowerCase());
    const texts = (await options(page).allInnerTexts()).map((t) => t.trim());
    const bank = await words(page);
    const right = texts.flatMap((text, i) => {
      const matches = bank.some((w) => {
        if (w.word.trim() !== text) return false;
        const own = w.features.associations.split(',').map((item: string) => item.trim().toLowerCase());
        return cues.every((cue) => own.includes(cue));
      });
      return matches ? [i] : [];
    });
    return { right, total: texts.length };
  },
  actions: async (page) => {
    // The cue chips are who and what: the answer is the verb whose who and what they are.
    const cues = (await page.locator('.cues .cue').allInnerTexts()).map((t) => t.trim());
    const texts = (await options(page).allInnerTexts()).map((t) => t.trim());
    const bank = await words(page);
    const right = texts.flatMap((text, i) =>
      bank.some((w) => w.action && w.word.trim() === text && w.action.who === cues[0] && w.action.what === cues[1])
        ? [i]
        : []
    );
    return { right, total: texts.length };
  },
};

const EXERCISES = [
  { slug: 'word-matching', title: 'Relacionar palabras' },
  { slug: 'opposites-synonyms', title: 'Opuestos y sinónimos' },
  { slug: 'category-sorting', title: 'Clasificar por categorías' },
  { slug: 'odd-one-out', title: 'El intruso' },
  { slug: 'listen-choose', title: 'Escucha y elige' },
  { slug: 'yes-no', title: 'Verdadero o falso' },
  { slug: 'associations', title: 'Asociaciones' },
  { slug: 'actions', title: 'Acciones' },
];

for (const { slug } of EXERCISES) {
  test.describe(`${slug}: the choice trial`, () => {
    test('a clean first tap is a choice attempt, moves no card, and goes on by itself', async ({ page }) => {
      await open(page, slug);
      const cardsBefore = await store(page, 'spacedRepetition');
      const { right } = await rightAnswers[slug](page);
      expect(right.length, 'a right option is on show').toBeGreaterThan(0);

      await options(page).nth(right[0]).click();
      await expect(revealed(page).first()).toBeVisible();
      await expect(progress(page)).toContainText('2 de 10', { timeout: 10_000 });

      const attempts = await store(page, 'attempts');
      expect(attempts).toHaveLength(1);
      expect(attempts[0]).toMatchObject({
        exercise_type: slug,
        correct: true,
        cue_level_reached: 0,
        wrong_taps: 0,
      });
      expect(attempts[0].cue_level_used ?? 0).toBe(0);
      expect(attempts[0].response_time_ms).toBeGreaterThanOrEqual(0);
      expect(await store(page, 'spacedRepetition')).toEqual(cardsBefore);
    });

    test('a wrong tap crosses it, marks the right one, and the reveal waits for "Siguiente"', async ({ page }) => {
      await open(page, slug);
      const { right, total } = await rightAnswers[slug](page);
      const wrong = [...Array(total).keys()].find((i) => !right.includes(i));
      expect(wrong, 'a wrong option is on show').toBeDefined();

      await options(page).nth(wrong!).click();
      await expect(crossed(page)).toHaveCount(1);
      await expect(marked(page)).toHaveCount(right.length);
      await expect(revealed(page)).toHaveCount(0);
      await expect(next(page)).toHaveCount(0);

      // the marked answer still has to be tapped
      await page.waitForTimeout(SETTLE);
      await marked(page).first().click();
      await expect(revealed(page)).toHaveCount(right.length);
      await expect(next(page)).toBeVisible();

      // however long the speech takes, it waits for Siguiente
      await page.waitForTimeout(2500);
      await expect(next(page)).toBeVisible();
      await expect(progress(page)).toContainText('1 de 10');

      const [attempt] = await store(page, 'attempts');
      expect(attempt).toMatchObject({
        exercise_type: slug,
        correct: false,
        wrong_taps: 1,
        cue_level_reached: 3,
      });
      expect(attempt.cue_level_used ?? 0).toBe(0);

      await next(page).click();
      await expect(progress(page)).toContainText('2 de 10');
    });
  });
}

test('listen-choose: the word is heard on arrival, unwritten until it is out, then shown and said', async ({ page }) => {
  await open(page, 'listen-choose');
  const word = (await said(page))[0];
  expect(word, 'the spoken word is the stimulus').toBeTruthy();
  const target = (await words(page)).find((w) => w.word === word)!;
  await expect(page.locator('.word-panel .word')).toBeHidden();
  await expect(page.locator('.card-label')).toHaveCount(0);

  const { right, total } = await rightAnswers['listen-choose'](page);
  const wrong = [...Array(total).keys()].find((i) => !right.includes(i))!;
  await options(page).nth(wrong).click();
  await expect(page.locator('.word-panel .word')).toBeVisible();
  await expect(page.locator('.word-panel .word')).toHaveText(target.word);
  await expect.poll(async () => (await said(page)).at(-1)).toBe(target.word);

  await page.waitForTimeout(SETTLE);
  await marked(page).first().click();
  await expect(revealed(page).first()).toBeVisible();
  await expect(page.locator('.word-panel .word')).toBeVisible();
  await expect.poll(async () => (await said(page)).filter((s) => s === target.word).length).toBeGreaterThanOrEqual(3);
});

test('yes-no: the statement is written and a listen button reads it aloud', async ({ page }) => {
  await open(page, 'yes-no');
  const statement = (await page.locator('.statement-text:not(.waiting)').innerText()).trim();
  expect(statement).not.toBe('');
  await expect(options(page)).toHaveCount(2);
  const before = (await said(page)).length;
  await page.locator('.statement-card .speak-btn').click();
  await expect.poll(async () => (await said(page)).slice(before)).toContain(statement);
});

test('category-sorting: the word being sorted is written, spoken and can be heard again', async ({ page }) => {
  await open(page, 'category-sorting');
  const word = (await page.locator('.word-label').innerText()).trim();
  expect(word).not.toBe('');
  expect(await said(page)).toContain(word);
  const before = (await said(page)).length;
  await page.locator('.stimulus .speak-btn').click();
  await expect.poll(async () => (await said(page)).slice(before)).toContain(word);
});

test('odd-one-out: the answer names the category the other three share', async ({ page }) => {
  await open(page, 'odd-one-out');
  const { right } = await rightAnswers['odd-one-out'](page);
  await options(page).nth(right[0]).click();
  const explained = page.locator('.explained-panel .explained');
  await expect(explained).toBeVisible();
  await expect(explained).toContainText('El intruso es');
  await expect(explained).toContainText('de la categoría:');
  await expect(cards(page)).toHaveCount(4);
});
