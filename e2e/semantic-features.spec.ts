import { test, expect, type Page } from '@playwright/test';
import { gotoWithHydration, waitForDBSeed } from './helpers';
import { SETTLE, button, options, panel, press, prompt, startSession, store } from './naming-flow';

/**
 * Semantic features on the shared trial view: three feature questions over the
 * photo (function, properties, associations), then the primed naming trial —
 * at most partial, moving an existing due card only, never creating one.
 */
const IDS = ['es-animal-001', 'es-action-001', 'es-color-001', 'es-emotion-001', 'es-tool-003'];

const PROMPTS = {
  function: '¿Para qué sirve?',
  properties: '¿Cómo es? (color, forma, tamaño)',
  associations: '¿Con qué lo asocias?',
} as const;
type Field = keyof typeof PROMPTS;
const FIELDS: Field[] = ['function', 'properties', 'associations'];

/** Runs in the page: all rows of a table, without going through the app. */
function rows(page: Page, table: string): Promise<Record<string, any>[]> {
  return page.evaluate(
    (table) =>
      new Promise<Record<string, any>[]>((resolve, reject) => {
        const open = indexedDB.open('habla-anomia');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction(table).objectStore(table).getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result);
          };
          all.onerror = () => reject(all.error);
        };
      }),
    table
  );
}

/** The word on show: its photo's file names it in the bank. */
async function wordOnShow(page: Page): Promise<Record<string, any>> {
  const src = (await page.locator('.photo img').getAttribute('src'))!;
  const file = decodeURIComponent(src.split('/').pop()!);
  const word = (await rows(page, 'words')).find((w) => w.image_url.split('/').pop() === file);
  if (!word) throw new Error(`no word for photo ${file}`);
  return word;
}

/** Cards for these items (interval 3, due yesterday) and a session of `length`. */
async function startSemantic(page: Page, cardIds: string[], length: number) {
  await gotoWithHydration(page, './');
  await waitForDBSeed(page, 500);
  const yesterday = new Date();
  yesterday.setHours(0, 0, 0, 0);
  yesterday.setDate(yesterday.getDate() - 1);
  await store(
    page,
    'spacedRepetition',
    cardIds.map((word_id) => ({ word_id, language: 'es', interval: 3, ease_factor: 2.5, next_review: yesterday }))
  );
  await store(page, 'settings', [{ key: 'session_length', value: length }]);
  await page.goto('./exercises/semantic-features', { waitUntil: 'domcontentloaded' });
  await expect(prompt(page)).toBeVisible();
}

/** Answers the question on show with the word's right value and waits for the next step. */
async function answerQuestion(page: Page, word: Record<string, any>, field: Field) {
  await expect(prompt(page)).toContainText(PROMPTS[field]);
  await press(page, word.features[field]);
  await expect(prompt(page)).not.toContainText(PROMPTS[field]);
}

/** The three questions, the attempt, and the naming trial of the item on show. */
async function playItem(page: Page, { miss = false } = {}) {
  const word = await wordOnShow(page);
  for (const field of FIELDS) await answerQuestion(page, word, field);
  await expect(button(page, 'La tengo')).toBeVisible();
  await expect(prompt(page)).toContainText('Ahora intenta nombrarlo');
  await press(page, 'La tengo');
  await expect(panel(page)).toContainText('Elige la palabra');
  if (miss) await press(page, await firstWrong(page, word.word));
  await press(page, word.word);
  await expect(button(page, 'Siguiente')).toBeVisible();
  return word;
}

async function firstWrong(page: Page, answer: string): Promise<string> {
  const texts = (await options(page).allInnerTexts()).map((t) => t.trim());
  return texts.find((t) => t !== answer) ?? texts[0];
}

test.describe('semantic features: questions, then primed naming', () => {
  test('asks its three feature questions over the photo before any naming', async ({ page }) => {
    await startSemantic(page, ['es-animal-001'], 2);
    const word = await wordOnShow(page);
    await expect(prompt(page)).toContainText(PROMPTS.function);
    await expect(page.locator('.photo img')).toBeVisible();
    await expect(button(page, 'La tengo')).toHaveCount(0);
    await expect(page.locator('.attempt-button')).toHaveCount(0);
    await expect(options(page)).toHaveCount(4);
    const texts = (await options(page).allInnerTexts()).map((t) => t.trim());
    expect(texts).toContain(word.features.function);
    await expect(page.locator('.option-card.crossed')).toHaveCount(0);
  });

  test('a wrong feature is crossed out and the patient tries again; the right one moves on', async ({ page }) => {
    await startSemantic(page, ['es-animal-001'], 2);
    const word = await wordOnShow(page);
    const texts = (await options(page).allInnerTexts()).map((t) => t.trim());
    const wrong = texts.find((t) => t !== word.features.function)!;
    const box = () =>
      page.locator('.photo img').evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      });
    const before = await box();
    await press(page, wrong);
    await expect(page.locator('.option-card.crossed')).toHaveCount(1);
    await expect(button(page, wrong)).toBeDisabled();
    await expect(prompt(page)).toContainText(PROMPTS.function);
    await expect(button(page, 'Pista')).toHaveCount(0);
    expect(await box()).toEqual(before);

    await press(page, word.features.function);
    await expect(prompt(page)).toContainText(PROMPTS.properties);
    await expect(page.locator('.option-card.crossed')).toHaveCount(0);
  });

  test('after the three questions the naming trial opens; a clean first tap moves the due card to partial only', async ({ page }) => {
    test.setTimeout(180_000);
    await startSemantic(page, ['es-animal-001'], 2);
    const seen: string[] = [];
    for (let i = 0; i < 2; i++) {
      await expect(page.locator('.exercise-shell')).toContainText(`${i + 1} de 2`);
      const word = await playItem(page);
      seen.push(word.id);
      await press(page, 'Siguiente');
    }
    await expect(page.locator('.results-card')).toBeVisible();
    await expect(page.locator('.results-detail')).toContainText('2 / 2');
    expect(seen).toContain('es-animal-001');

    const attempts = await store(page, 'attempts');
    expect(attempts.map((a) => a.word_id).sort()).toEqual([...seen].sort());
    for (const attempt of attempts) {
      expect(attempt).toMatchObject({
        exercise_type: 'semantic-features', direction: 'name', correct: true,
        self_report: 'have', wrong_taps: 0, cue_level_reached: 0,
      });
      expect(attempt.repeat).toBeUndefined();
    }
    // The due card moves as a partial (3 -> 4); the unseen word, named after its
    // questions, gets no first card.
    const cards = await store(page, 'spacedRepetition');
    expect(cards.map((c) => [c.word_id, c.interval])).toEqual([['es-animal-001', 4]]);
  });

  test('a missed word returns as "Repaso" with no questions, leaving the score and the card alone', async ({ page }) => {
    test.setTimeout(240_000);
    await startSemantic(page, IDS, 5);
    let missed = '';
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      await expect(page.locator('.exercise-shell')).toContainText(`${i + 1} de 5`);
      const word = await playItem(page, { miss: i === 0 });
      if (i === 0) missed = word.id;
      seen.push(word.id);
      await press(page, 'Siguiente');
    }
    // The missed word comes back after four others, as a plain naming trial.
    await expect(page.locator('.prompt')).toContainText('Repaso');
    await expect(page.locator('.exercise-shell')).toContainText('5 de 5');
    await expect(prompt(page)).toContainText('Ahora intenta nombrarlo');
    await expect(button(page, 'La tengo')).toBeVisible();
    await expect(options(page)).toHaveCount(0);
    const word = await wordOnShow(page);
    expect(word.id).toBe(missed);
    await press(page, 'La tengo');
    await press(page, word.word);
    await expect(page.locator('.results-card')).toBeVisible();
    await expect(page.locator('.results-detail')).toContainText('4 / 5');

    const attempts = await store(page, 'attempts');
    expect(attempts).toHaveLength(6);
    const returns = attempts.filter((a) => a.repeat);
    expect(returns.map((a) => [a.word_id, a.direction, a.correct])).toEqual([[missed, 'name', true]]);
    // The missed word's card lapsed (3 -> 1); the others met today, 3 -> 4; cards
    // of words not in the session stay where they were.
    const cards = await store(page, 'spacedRepetition');
    for (const card of cards) {
      const expected = card.word_id === missed ? 1 : seen.includes(card.word_id) ? 4 : 3;
      expect(card.interval, card.word_id).toBe(expected);
    }
  });
});
