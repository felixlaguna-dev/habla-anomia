import { test, expect, type Page } from '@playwright/test';
import { gotoWithHydration, waitForDBSeed } from './helpers';
import { SETTLE, button, options, panel, press, prompt, store } from './naming-flow';

/**
 * Sound work on the shared trial view: questions about the word's sound (first
 * sound, syllable count, a rhyme) computed from the spelling, over the photo,
 * then the primed naming trial — at most partial, existing due card only.
 */
const GATO = 'es-animal-002';
const SOL = 'es-nature-003';
const CAMION = 'es-vehicle-008';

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

/** One card (interval 3, due yesterday) and a session of `length` items. */
async function startSound(page: Page, cardIds: string[], length: number) {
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
  await page.goto('./exercises/phonological-cueing', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.prompt p')).toBeVisible();
}

const promptText = async (page: Page) => (await page.locator('.prompt p').innerText()).replace(/\s+/g, ' ').trim();
const atNaming = async (page: Page) => (await promptText(page)).includes('Ahora intenta nombrarlo');

/** Answers the question on show without knowing the word: taps the first option in play until it settles. */
async function answerGenerically(page: Page) {
  const before = await promptText(page);
  for (let tries = 0; tries < 6; tries++) {
    await page.waitForTimeout(SETTLE);
    await page.locator('.option-button:not([disabled])').first().click();
    await page.waitForTimeout(1000); // the beat, then the next question or the naming attempt
    if ((await promptText(page)) !== before) return;
  }
  throw new Error('the question did not settle');
}

async function passQuestions(page: Page) {
  while (!(await atNaming(page))) await answerGenerically(page);
  await expect(button(page, 'La tengo')).toBeVisible();
}

async function nameAndNext(page: Page, word: string) {
  await press(page, 'La tengo');
  await expect(panel(page)).toContainText('Elige la palabra');
  await press(page, word);
  await expect(button(page, 'Siguiente')).toBeVisible();
  await press(page, 'Siguiente');
}

test.describe('sound work: sound questions, then primed naming', () => {
  test('asks gato its first sound, its syllable count and a rhyme over the photo, then names it', async ({ page }) => {
    test.setTimeout(180_000);
    await startSound(page, [GATO], 2);
    let gatoSeen = false;
    for (let i = 0; i < 2; i++) {
      await expect(page.locator('.exercise-shell')).toContainText(`${i + 1} de 2`);
      const word = await wordOnShow(page);
      await expect(page.locator('.photo img')).toBeVisible();
      await expect(button(page, 'La tengo')).toHaveCount(0);
      await expect(page.locator('.attempt-button')).toHaveCount(0);
      await expect(button(page, 'Pista')).toHaveCount(0);
      if (word.word === 'gato') {
        gatoSeen = true;
        await expect(prompt(page)).toContainText('¿Con qué sonido empieza?');
        const sound = (await options(page).allInnerTexts()).map((t) => t.trim());
        expect(sound).toContain('ga');
        await press(page, 'ga');
        await expect(prompt(page)).toContainText('¿Cuántas sílabas tiene?');
        const counts = (await options(page).allInnerTexts()).map((t) => t.trim());
        expect(counts).toContain('dos');
        await press(page, 'dos');
        await expect(prompt(page)).toContainText('¿Cuál rima con esta palabra?');
        const rhymeOptions = (await options(page).allInnerTexts()).map((t) => t.trim());
        const partner = rhymeOptions.find((t) => ['plato', 'zapato', 'silbato'].includes(t))!;
        expect(partner).toBeTruthy();
        await press(page, partner);
      } else {
        await passQuestions(page);
      }
      await expect(prompt(page)).toContainText('Ahora intenta nombrarlo');
      await nameAndNext(page, word.word);
    }
    expect(gatoSeen).toBe(true);
    await expect(page.locator('.results-card')).toBeVisible();
    await expect(page.locator('.results-detail')).toContainText('2 / 2');

    const attempts = await store(page, 'attempts');
    expect(attempts).toHaveLength(2);
    for (const attempt of attempts) {
      expect(attempt).toMatchObject({
        exercise_type: 'phonological-cueing', direction: 'name', correct: true,
        self_report: 'have', wrong_taps: 0, cue_level_reached: 0,
      });
    }
    // Primed naming: the due card moves as a partial (3 -> 4); the unseen word
    // named after its questions gets no first card.
    const cards = await store(page, 'spacedRepetition');
    expect(cards.map((c) => [c.word_id, c.interval])).toEqual([[GATO, 4]]);
  });

  test('a wrong sound is crossed out and the patient tries again without a cue', async ({ page }) => {
    test.setTimeout(180_000);
    await startSound(page, [GATO], 2);
    for (let i = 0; i < 2; i++) {
      const word = await wordOnShow(page);
      if (word.word === 'gato') {
        await expect(prompt(page)).toContainText('¿Con qué sonido empieza?');
        const texts = (await options(page).allInnerTexts()).map((t) => t.trim());
        const wrong = texts.find((t) => t !== 'ga')!;
        await press(page, wrong);
        await expect(page.locator('.option-card.crossed')).toHaveCount(1);
        await expect(button(page, wrong)).toBeDisabled();
        await expect(prompt(page)).toContainText('¿Con qué sonido empieza?');
        await expect(button(page, 'Pista')).toHaveCount(0);
        await press(page, 'ga');
        await expect(prompt(page)).toContainText('¿Cuántas sílabas tiene?');
        await expect(page.locator('.option-card.crossed')).toHaveCount(0);
        return;
      }
      // The unseen word may come first: play it through to reach gato.
      await passQuestions(page);
      await nameAndNext(page, word.word);
    }
    throw new Error('gato was not in the session');
  });

  test('a monosyllable is not asked its first sound; an ambiguous count is not asked', async ({ page }) => {
    test.setTimeout(180_000);
    await startSound(page, [SOL], 2);
    let solSeen = false;
    for (let i = 0; i < 2; i++) {
      const word = await wordOnShow(page);
      if (word.word === 'sol') {
        solSeen = true;
        // One syllable: the first sound would be the word itself, so it starts at the count.
        await expect(prompt(page)).toContainText('¿Cuántas sílabas tiene?');
        const counts = (await options(page).allInnerTexts()).map((t) => t.trim());
        expect(counts).toContain('uno');
        await press(page, 'uno');
        await expect(prompt(page)).toContainText('¿Cuál rima con esta palabra?');
        await passQuestions(page);
      } else {
        await passQuestions(page);
      }
      await nameAndNext(page, word.word);
    }
    expect(solSeen).toBe(true);
    await expect(page.locator('.results-detail')).toContainText('2 / 2');
  });

  test('a word whose spoken syllable count is ambiguous is asked its sound and rhyme, not its count', async ({ page }) => {
    test.setTimeout(180_000);
    await startSound(page, [CAMION], 2);
    let camionSeen = false;
    for (let i = 0; i < 2; i++) {
      const word = await wordOnShow(page);
      if (word.word === 'camión') {
        camionSeen = true;
        const prompts: string[] = [];
        while (!(await atNaming(page))) {
          prompts.push(await promptText(page));
          await answerGenerically(page);
        }
        expect(prompts.some((p) => p.includes('¿Con qué sonido empieza?'))).toBe(true);
        expect(prompts.some((p) => p.includes('¿Cuál rima con esta palabra?'))).toBe(true);
        expect(prompts.some((p) => p.includes('¿Cuántas sílabas tiene?'))).toBe(false);
        await expect(button(page, 'La tengo')).toBeVisible();
      } else {
        await passQuestions(page);
      }
      await nameAndNext(page, word.word);
    }
    expect(camionSeen).toBe(true);
    await expect(page.locator('.results-detail')).toContainText('2 / 2');
  });

  test('a missed word returns as "Repaso" with no questions, leaving the score and the card alone', async ({ page }) => {
    test.setTimeout(300_000);
    const cards5 = [GATO, SOL, CAMION, 'es-animal-001', 'es-action-001'];
    await startSound(page, cards5, 5);
    let missed = '';
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      await expect(page.locator('.exercise-shell')).toContainText(`${i + 1} de 5`);
      const word = await wordOnShow(page);
      await passQuestions(page);
      await press(page, 'La tengo');
      await expect(panel(page)).toContainText('Elige la palabra');
      if (i === 0) {
        missed = word.word;
        const texts = (await options(page).allInnerTexts()).map((t) => t.trim());
        await press(page, texts.find((t) => t !== word.word)!);
      }
      await press(page, word.word);
      await expect(button(page, 'Siguiente')).toBeVisible();
      await press(page, 'Siguiente');
      seen.push(word.id);
    }
    await expect(page.locator('.prompt')).toContainText('Repaso');
    await expect(prompt(page)).toContainText('Ahora intenta nombrarlo');
    await expect(button(page, 'La tengo')).toBeVisible();
    await expect(options(page)).toHaveCount(0);
    const word = await wordOnShow(page);
    expect(word.word).toBe(missed);
    await nameAndNext(page, word.word);
    await expect(page.locator('.results-card')).toBeVisible();
    await expect(page.locator('.results-detail')).toContainText('4 / 5');

    const attempts = await store(page, 'attempts');
    expect(attempts).toHaveLength(6);
    const returns = attempts.filter((a) => a.repeat);
    expect(returns.map((a) => [a.word_id, a.direction, a.correct])).toEqual([[word.id, 'name', true]]);
    const cards = await store(page, 'spacedRepetition');
    for (const card of cards) {
      const expected = card.word_id === word.id ? 1 : seen.includes(card.word_id) ? 4 : 3;
      expect(card.interval, card.word_id).toBe(expected);
    }
  });
});
