import { test, expect, type Page } from '@playwright/test';
import { gotoWithHydration, waitForDBSeed } from './helpers';
import {
  SETTLE, button, installSpeech, options, panel, press, prompt, said, startSession as start, store, tapWrong,
} from './naming-flow';

/**
 * Picture naming on the shared trial view: the photo, "La tengo" / "No me sale",
 * word options with the definition and the first syllable as help, the whole
 * word, and missed words coming back as "Repaso".
 */
const WORDS = {
  perro: 'es-animal-001',
  comer: 'es-action-001',
  rojo: 'es-color-001',
  feliz: 'es-emotion-001',
  destornillador: 'es-tool-003',
} as const;

/** The definition of each word, which the options phase keeps (hidden) in its help panel. */
const MEANING: Record<string, string> = {
  'es-animal-001': 'Animal doméstico mamífero, fiel compañero del ser humano.',
  'es-action-001': 'Acción de ingerir alimentos.',
  'es-color-001': 'Color del fuego y de la sangre.',
  'es-emotion-001': 'Que siente alegría y satisfacción.',
  'es-tool-003': 'Herramienta para apretar o aflojar tornillos.',
};
const ANSWER: Record<string, string> = {
  'es-animal-001': 'perro',
  'es-action-001': 'comer',
  'es-color-001': 'rojo',
  'es-emotion-001': 'feliz',
  'es-tool-003': 'destornillador',
};
const IDS = Object.keys(MEANING);

const startSession = (page: Page, ids: string[], opts?: { speech?: boolean }) =>
  start(page, 'picture-naming', ids, opts);

const photo = (page: Page) => page.locator('.photo img');

/** The word of the item on show, told by the definition in its (hidden) help panel. */
async function currentId(page: Page): Promise<string> {
  const meaning = (await page.locator('.panel.meaning .text').textContent())?.trim();
  return IDS.find((id) => MEANING[id] === meaning)!;
}

test.describe('picture naming: the naming flow', () => {
  test('asks to say the word before showing any option, over its photo', async ({ page }) => {
    await startSession(page, [WORDS.perro]);
    await expect(panel(page)).toContainText('Di la palabra');
    await expect(button(page, 'No me sale')).toBeVisible();
    await expect(options(page)).toHaveCount(0);
    await expect(photo(page)).toHaveAttribute('src', /\/images\/words\/perro\.webp$/);
    expect(await photo(page).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(await said(page)).toEqual([]);
  });

  test('a clean success says the word, moves on by itself and moves the due card', async ({ page }) => {
    await startSession(page, [WORDS.perro]);
    await press(page, 'La tengo');
    await expect(panel(page)).toContainText('Elige la palabra');
    await press(page, 'perro');
    await expect(panel(page)).toContainText('perro');
    await expect(button(page, 'Siguiente')).toBeVisible();
    await expect(page.locator('.results-card')).toBeVisible();
    await expect(page.locator('.results-detail')).toContainText('1 / 1');
    expect(await said(page)).toEqual(['perro']);

    const [attempt] = await store(page, 'attempts');
    expect(attempt).toMatchObject({
      word_id: 'es-animal-001', exercise_type: 'picture-naming', direction: 'name', response: 'perro',
      correct: true, self_report: 'have', wrong_taps: 0, cue_level_reached: 0,
    });
    expect(attempt.repeat).toBeUndefined();
    const [card] = await store(page, 'spacedRepetition');
    expect(card.interval).toBe(8); // 3 × 2.5
  });

  test('"No me sale" brings the definition, ends on the whole word, waits, and counts as partial', async ({ page }) => {
    await startSession(page, [WORDS.perro]);
    await press(page, 'No me sale');
    await expect(panel(page)).toContainText('Animal doméstico mamífero');
    await press(page, 'perro');
    await expect(button(page, 'Siguiente')).toBeVisible();
    await expect(panel(page)).toContainText('perro');
    await page.waitForTimeout(4000);
    await expect(button(page, 'Siguiente')).toBeVisible();
    await press(page, 'Siguiente');
    await expect(page.locator('.results-detail')).toContainText('1 / 1');

    const [attempt] = await store(page, 'attempts');
    expect(attempt).toMatchObject({ correct: true, self_report: 'not', cue_level_used: 1, cue_level_reached: 1 });
    const [card] = await store(page, 'spacedRepetition');
    expect(card.interval).toBe(4);
  });

  test('wrong taps cross options out and bring more help, up to the answer', async ({ page }) => {
    await startSession(page, [WORDS.perro]);
    await press(page, 'La tengo');
    const count = await options(page).count();
    const first = await tapWrong(page, 'perro');
    await expect(button(page, first)).toBeDisabled();
    await expect(panel(page)).toContainText('Animal doméstico mamífero');

    for (let wrong = 2; wrong < count; wrong++) await tapWrong(page, 'perro');
    // Only the right option is left: the answer comes up on its own.
    await expect(page.locator('.option-card.crossed')).toHaveCount(count - 1);
    await expect(panel(page)).toContainText('Toca esta palabra');
    await expect(page.locator('.option-card.answer')).toContainText('perro');
    await expect(button(page, 'Pista')).toHaveCount(0);

    await press(page, 'perro');
    await press(page, 'Siguiente');
    await expect(page.locator('.results-detail')).toContainText('0 / 1');
    const [attempt] = await store(page, 'attempts');
    expect(attempt).toMatchObject({
      correct: false, response: first, self_report: 'have', wrong_taps: count - 1, cue_level_reached: 3,
    });
    const [card] = await store(page, 'spacedRepetition');
    expect(card.interval).toBe(1);
  });

  test('a missed word comes back as "Repaso", later, and leaves score and card alone', async ({ page }) => {
    test.setTimeout(120_000);
    await startSession(page, IDS);
    let missed = '';
    for (let i = 0; i < IDS.length; i++) {
      await expect(page.locator('.exercise-shell')).toContainText(`${i + 1} de ${IDS.length}`);
      await press(page, 'La tengo');
      const id = await currentId(page);
      if (i === 0) {
        await tapWrong(page, ANSWER[id]);
        await press(page, ANSWER[id]);
        await expect(button(page, 'Siguiente')).toBeVisible();
        await press(page, 'Siguiente');
        missed = id;
      } else {
        await press(page, ANSWER[id]);
        if (i < IDS.length - 1) {
          await expect(page.locator('.exercise-shell')).toContainText(`${i + 2} de ${IDS.length}`);
        }
      }
    }
    // The missed word comes back after four others, still at the last first presentation.
    await expect(page.locator('.prompt')).toContainText('Repaso');
    await expect(page.locator('.exercise-shell')).toContainText(`${IDS.length} de ${IDS.length}`);
    await press(page, 'La tengo');
    expect(await currentId(page)).toBe(missed);
    await press(page, ANSWER[missed]);
    await expect(page.locator('.results-card')).toBeVisible();
    await expect(page.locator('.results-detail')).toContainText(`${IDS.length - 1} / ${IDS.length}`);

    const attempts = await store(page, 'attempts');
    expect(attempts).toHaveLength(IDS.length + 1);
    const returns = attempts.filter((a) => a.repeat);
    expect(returns.map((a) => [a.word_id, a.direction, a.correct])).toEqual([[missed, 'name', true]]);
    const cards = await store(page, 'spacedRepetition');
    for (const card of cards) {
      expect(card.interval, card.word_id).toBe(card.word_id === missed ? 1 : 8);
    }
  });

  test('the photo keeps its size and place through every phase', async ({ page }) => {
    await startSession(page, [WORDS.perro]);
    const box = () => photo(page).evaluate((img) => {
      const { x, y, width, height } = img.getBoundingClientRect();
      return [x, y, width, height].map(Math.round);
    });
    const before = await box();
    expect(before[2]).toBe(before[3]); // square, as every photo of the bank
    await press(page, 'La tengo');
    expect(await box()).toEqual(before);
    await press(page, 'Pista');
    expect(await box()).toEqual(before);
    await press(page, 'Pista');
    expect(await box()).toEqual(before);
    await press(page, 'perro');
    expect(await box()).toEqual(before);
  });

  test('a photo that fails to load is not asked: nothing recorded, moves on', async ({ page }) => {
    await page.route('**/images/words/**', (route) => route.abort());
    await installSpeech(page, true);
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    const yesterday = new Date();
    yesterday.setHours(0, 0, 0, 0);
    yesterday.setDate(yesterday.getDate() - 1);
    await store(page, 'spacedRepetition', [WORDS.perro, WORDS.comer].map((word_id) => ({
      word_id, language: 'es', interval: 3, ease_factor: 2.5, next_review: yesterday,
    })));
    await store(page, 'settings', [{ key: 'session_length', value: 2 }]);
    await page.goto('./exercises/picture-naming', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.panel.photo-failed')).toContainText('No se ha podido cargar la foto');
    await expect(page.locator('.photo-missing')).toBeVisible();
    await expect(button(page, 'La tengo')).toHaveCount(0);
    await expect(options(page)).toHaveCount(0);
    await page.waitForTimeout(SETTLE);
    expect(await store(page, 'attempts')).toEqual([]);
    await press(page, 'Siguiente');
    await expect(page.locator('.panel.photo-failed')).toContainText('No se ha podido cargar la foto');
    await press(page, 'Siguiente');

    // Nothing could be asked: the session ends saying so, and no card moved.
    await expect(page.locator('.results-detail')).toContainText('No se ha podido cargar ninguna foto');
    expect(await store(page, 'attempts')).toEqual([]);
    const cards = await store(page, 'spacedRepetition');
    expect(cards.map((c) => [c.word_id, c.interval]).sort()).toEqual([
      ['es-action-001', 3], ['es-animal-001', 3],
    ]);
  });

  test('category practice asks only about that category', async ({ page }) => {
    await installSpeech(page, true);
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    await store(page, 'settings', [{ key: 'session_length', value: 3 }]);
    await page.goto('./exercises/picture-naming?category=actions', { waitUntil: 'domcontentloaded' });
    await expect(button(page, 'La tengo')).toBeVisible();
    await expect(prompt(page)).toContainText('¿Qué acción es esta?');
  });
});
