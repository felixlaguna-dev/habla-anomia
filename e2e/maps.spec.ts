import { test, expect, type Page } from '@playwright/test';
import { checkNoOverflow, gotoWithHydration, waitForDBSeed } from './helpers';

/** Asked by name ("¿Cuál es la capital de Francia?"), so a test knows the answer from the prompt. */
const CAPITALS: Record<string, { country: string; capital: string }> = {
  'capital-fra': { country: 'Francia', capital: 'París' },
  'capital-ita': { country: 'Italia', capital: 'Roma' },
  'capital-prt': { country: 'Portugal', capital: 'Lisboa' },
  'capital-egy': { country: 'Egipto', capital: 'El Cairo' },
  'capital-jpn': { country: 'Japón', capital: 'Tokio' },
  'capital-gbr': { country: 'Reino Unido', capital: 'Londres' },
};
const IDS = Object.keys(CAPITALS);
const FRANCE = ['capital-fra'];
const CARD = { interval: 3, ease_factor: 2.5 };

/** Longer than the time in which a second tap is taken for a slip. */
const SETTLE = 500;

type Row = Record<string, any>;

/** Runs in the page: the app's database, without going through the app. */
function store(page: Page, name: string, rows: Row[] = []): Promise<Row[]> {
  return page.evaluate(
    ([name, rows]) =>
      new Promise<Row[]>((resolve, reject) => {
        const open = indexedDB.open('habla-anomia');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(name, 'readwrite');
          const table = tx.objectStore(name);
          rows.forEach((row) => table.put(row));
          const all = table.getAll();
          tx.oncomplete = () => {
            db.close();
            resolve(all.result);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [name, rows] as [string, Row[]]
  );
}

/** A voice that says everything in 300 ms, or a browser without speech. */
async function installSpeech(page: Page, supported: boolean) {
  await page.addInitScript((supported) => {
    const said: string[] = ((window as any).said = []);
    let current: any = null;
    const speechSynthesis = {
      getVoices: () => [{ lang: 'es-ES', name: 'Test', voiceURI: 'test', localService: true }],
      addEventListener() {},
      removeEventListener() {},
      resume() {},
      get speaking() {
        return current !== null;
      },
      speak(utterance: any) {
        said.push(utterance.text);
        current = utterance;
        utterance.onstart?.();
        setTimeout(() => {
          if (current !== utterance) return;
          current = null;
          utterance.onend?.();
        }, 300);
      },
      cancel() {
        const cut = current;
        current = null;
        if (cut) setTimeout(() => cut.onerror?.({ error: 'interrupted' }));
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: supported ? speechSynthesis : undefined });
    (window as any).SpeechSynthesisUtterance = class {
      constructor(readonly text: string) {}
    };
  }, supported);
}

/** Opens the world map with a session of these items: all due, so all in it. */
async function startSession(page: Page, ids: string[], { speech = true } = {}) {
  await installSpeech(page, speech);
  await gotoWithHydration(page, './');
  await waitForDBSeed(page, 500);
  const yesterday = new Date();
  yesterday.setHours(0, 0, 0, 0);
  yesterday.setDate(yesterday.getDate() - 1);
  await store(
    page,
    'spacedRepetition',
    ids.map((word_id) => ({ word_id, language: 'es', ...CARD, next_review: yesterday }))
  );
  await store(page, 'settings', [{ key: 'session_length', value: ids.length }]);
  await page.goto('./exercises/world-map', { waitUntil: 'domcontentloaded' });
  await expect(button(page, 'La tengo')).toBeVisible();
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const controls = (page: Page) => page.locator('.controls');
/** The help or word on show; the others wait, invisible, in the same place. */
const panel = (page: Page) => page.locator('.panel:not(.waiting)');
const options = (page: Page) => page.locator('.option-button');
const prompt = (page: Page) => page.locator('.prompt p');
const said = (page: Page) => page.evaluate(() => (window as any).said as string[]);

/** Every action leaves the screen time to settle, as a patient does. */
async function press(page: Page, name: string | RegExp) {
  await expect(button(page, name)).toBeVisible();
  await page.waitForTimeout(SETTLE);
  await button(page, name).click();
}

async function current(page: Page) {
  const text = await prompt(page).innerText();
  const id = IDS.find((id) => text.includes(`capital de ${CAPITALS[id].country}?`))!;
  return { id, answer: CAPITALS[id].capital, isReturn: text.includes('Repaso') };
}

/** Taps any option that is wrong and still in play. */
async function tapWrong(page: Page, answer: string) {
  await page.waitForTimeout(SETTLE);
  const texts = await options(page).allInnerTexts();
  for (let i = 0; i < texts.length; i++) {
    if (texts[i].trim() !== answer && (await options(page).nth(i).isEnabled())) {
      await options(page).nth(i).click();
      return texts[i].trim();
    }
  }
  throw new Error('No wrong option left');
}

test.describe('map games: the naming flow', () => {
  test('asks to say the word before showing any option', async ({ page }) => {
    await startSession(page, FRANCE);
    await expect(panel(page)).toContainText('Di la palabra');
    await expect(button(page, 'No me sale')).toBeVisible();
    await expect(options(page)).toHaveCount(0);
    await expect(page.getByText('Saltar', { exact: true })).toHaveCount(0);
    expect(await said(page)).toEqual([]);
  });

  test('a clean success says the word, moves on by itself and moves the due card', async ({ page }) => {
    await startSession(page, FRANCE);
    await press(page, 'La tengo');
    await expect(panel(page)).toContainText('Elige la palabra');
    await press(page, 'París');
    await expect(panel(page)).toContainText('París');
    await expect(button(page, 'Siguiente')).toBeVisible();
    await expect(page.locator('.results-card')).toBeVisible();
    await expect(page.locator('.results-detail')).toContainText('1 / 1');
    expect(await said(page)).toEqual(['París']);

    const [attempt] = await store(page, 'attempts');
    expect(attempt).toMatchObject({
      word_id: 'capital-fra', exercise_type: 'world-map', direction: 'name', response: 'París',
      correct: true, self_report: 'have', wrong_taps: 0, cue_level_reached: 0,
    });
    expect(attempt.cue_level_used).toBeUndefined();
    expect(attempt.repeat).toBeUndefined();
    const [card] = await store(page, 'spacedRepetition');
    expect(card.interval).toBe(8); // 3 × 2.5
  });

  test('"No me sale" brings the first cue, ends on the whole word, waits, and counts as partial', async ({ page }) => {
    await startSession(page, FRANCE);
    await press(page, 'No me sale');
    await expect(panel(page)).toContainText('Continente: Europa');
    await press(page, 'París');
    await expect(button(page, 'Siguiente')).toBeVisible();
    await expect(panel(page)).toContainText('París');
    await page.waitForTimeout(4000);
    await expect(button(page, 'Siguiente')).toBeVisible();
    expect(await said(page)).toEqual(['Continente: Europa', 'París']);
    await press(page, 'Siguiente');
    await expect(page.locator('.results-detail')).toContainText('1 / 1');

    const [attempt] = await store(page, 'attempts');
    expect(attempt).toMatchObject({ correct: true, self_report: 'not', cue_level_used: 1, cue_level_reached: 1 });
    const [card] = await store(page, 'spacedRepetition');
    expect(card.interval).toBe(4);
  });

  test('wrong taps cross options out and bring more help, up to the answer', async ({ page }) => {
    await startSession(page, FRANCE);
    await press(page, 'La tengo');
    const count = await options(page).count();
    const first = await tapWrong(page, 'París');
    await expect(button(page, first)).toBeDisabled();
    await expect(panel(page)).toContainText('Continente: Europa');
    await expect(page.locator('.option-card.answer')).toHaveCount(0);

    for (let wrong = 2; wrong < count; wrong++) await tapWrong(page, 'París');
    await expect(page.locator('.option-card.crossed')).toHaveCount(count - 1);
    await expect(panel(page)).toContainText('Toca esta palabra');
    await expect(page.locator('.option-card.answer')).toContainText('París');
    await expect(button(page, 'Pista')).toHaveCount(0);

    await press(page, 'París');
    await press(page, 'Siguiente');
    await expect(page.locator('.results-detail')).toContainText('0 / 1');
    const [attempt] = await store(page, 'attempts');
    expect(attempt).toMatchObject({
      correct: false, response: first, self_report: 'have', wrong_taps: count - 1, cue_level_reached: 3,
    });
    const [card] = await store(page, 'spacedRepetition');
    expect(card.interval).toBe(1);
  });

  test('"Pista" goes through every cue: where it is, how it starts, the word', async ({ page }) => {
    await startSession(page, FRANCE);
    await press(page, 'La tengo');
    await press(page, 'Pista');
    await expect(panel(page)).toContainText('Continente: Europa');
    await press(page, 'Pista');
    await expect(panel(page)).toContainText('Pa…');
    await press(page, 'Pista');
    await expect(page.locator('.option-card.answer')).toContainText('París');
    await page.waitForTimeout(SETTLE);
    expect(await said(page)).toEqual(['Continente: Europa', 'Pa', 'París']);
  });

  test('options never move while help comes and goes', async ({ page }) => {
    await startSession(page, ['capital-gbr']);
    await store(page, 'settings', [{ key: 'text_size', value: 'xlarge' }]);
    await page.reload();
    await press(page, 'La tengo');
    const places = () =>
      page.locator('.option-card').evaluateAll((els) =>
        els.map((el) => {
          const { top, height } = el.getBoundingClientRect();
          return [Math.round(top + scrollY), Math.round(height)];
        })
      );
    const before = await places();
    await press(page, 'Pista');
    expect(await places()).toEqual(before);
    await tapWrong(page, 'Londres');
    expect(await places()).toEqual(before);
    await press(page, 'Pista');
    await expect(page.locator('.option-card.answer')).toBeVisible();
    expect(await places()).toEqual(before);
  });

  test('screen readers are told each question, each help and the final word, once', async ({ page }) => {
    await startSession(page, IDS);
    await page.evaluate(() => {
      const told: string[] = ((window as any).told = []);
      const region = document.querySelector('.exercise-shell [aria-live]')!;
      new MutationObserver(() => told.push(region.textContent!)).observe(region, {
        childList: true, characterData: true, subtree: true,
      });
    });
    const told = () => page.evaluate(() => (window as any).told.splice(0) as string[]);
    const invitation = 'Di la palabra, en voz alta o en tu cabeza.';

    const first = await current(page);
    await press(page, 'La tengo');
    await press(page, first.answer);
    await expect(prompt(page)).not.toContainText(CAPITALS[first.id].country);
    const second = await current(page);
    expect(await told()).toEqual([
      'Elige la palabra',
      first.answer,
      `¿Cuál es la capital de ${CAPITALS[second.id].country}?. ${invitation}`,
    ]);

    await press(page, 'No me sale');
    while (await button(page, 'Pista').isVisible()) await press(page, 'Pista');
    await press(page, second.answer);
    const sequence = await told();
    expect(sequence[0]).toMatch(/^Continente: /);
    expect(sequence.slice(-2)).toEqual([`Toca esta palabra. ${second.answer}`, second.answer]);
    expect(await page.locator('.exercise-shell [aria-live]').count()).toBe(1);
  });

  test('help and word can be heard again with the speak buttons off', async ({ page }) => {
    await startSession(page, FRANCE);
    await store(page, 'settings', [{ key: 'speak_buttons_enabled', value: false }]);
    await page.reload();
    await press(page, 'No me sale');
    await expect(page.locator('.option-card .speak-btn')).toHaveCount(0);
    await panel(page).getByRole('button', { name: 'Escuchar' }).click();
    await press(page, 'París');
    await expect.poll(() => said(page)).toContain('París');
    await panel(page).getByRole('button', { name: 'Escuchar' }).click();
    await expect.poll(() => said(page)).toEqual(['Continente: Europa', 'Continente: Europa', 'París', 'París']);
  });

  test('the second tap of a double tap does not answer for the patient', async ({ page }) => {
    await startSession(page, FRANCE);
    await page.waitForTimeout(SETTLE);
    await button(page, 'No me sale').click();
    await options(page).first().click();
    await expect(page.locator('.option-card.crossed')).toHaveCount(0);
    await expect(options(page).first()).toBeVisible();
  });

  test('works the same without speech', async ({ page }) => {
    await startSession(page, FRANCE, { speech: false });
    await press(page, 'La tengo');
    await press(page, 'Pista');
    await expect(panel(page)).toContainText('Continente: Europa');
    await press(page, 'París');
    await press(page, 'Siguiente');
    await expect(page.locator('.results-card')).toBeVisible();
  });

  test('without speech a clean success still moves on by itself', async ({ page }) => {
    await startSession(page, FRANCE, { speech: false });
    await press(page, 'La tengo');
    await press(page, 'París');
    await expect(page.locator('.results-card')).toBeVisible();
  });

  test('can be played with the keyboard alone', async ({ page }) => {
    await startSession(page, FRANCE);
    await page.waitForTimeout(SETTLE);
    await button(page, 'No me sale').focus();
    await page.keyboard.press('Enter');
    await expect(panel(page)).toContainText('Continente: Europa'); // not "La tengo"
    await expect(controls(page)).toBeFocused();
    await page.waitForTimeout(SETTLE);
    await page.keyboard.press('Enter');
    await expect(panel(page)).toContainText('Pa…');
    await page.waitForTimeout(SETTLE);
    const index = (await options(page).allInnerTexts()).findIndex((text) => text.trim() === 'París');
    await page.keyboard.press(String(index + 1));
    await expect(button(page, 'Siguiente')).toBeVisible();
    await page.waitForTimeout(SETTLE);
    await page.keyboard.press('Enter');
    await expect(page.locator('.results-card')).toBeVisible();
  });

  test('a missed item comes back as "Repaso", later, and leaves score and card alone', async ({ page }) => {
    test.setTimeout(90_000);
    await startSession(page, IDS);
    const order: string[] = [];
    let missed = '';
    while (await prompt(page).isVisible()) {
      const { id, answer, isReturn } = await current(page);
      const progress = await page.locator('.exercise-shell').innerText();
      expect(progress).toContain(`${new Set([...order, id]).size} de ${IDS.length}`);
      order.push(id);
      expect(isReturn).toBe(id === missed);
      await press(page, 'La tengo');
      if (!missed) {
        missed = id;
        await tapWrong(page, answer);
      }
      await press(page, answer);
      if (order.length === 1) await press(page, 'Siguiente');
      // The others are clean successes: the next question, or the results, come alone.
      const before = `capital de ${CAPITALS[id].country}?`;
      await expect(page.locator('body')).not.toContainText(before);
    }
    expect(order).toHaveLength(IDS.length + 1);
    expect(order.lastIndexOf(missed)).toBe(5); // after four others
    await expect(page.locator('.results-detail')).toContainText(`${IDS.length - 1} / ${IDS.length}`);

    const attempts = await store(page, 'attempts');
    expect(attempts.map((a) => a.word_id)).toEqual(order);
    expect(attempts.filter((a) => a.repeat).map((a) => [a.word_id, a.correct])).toEqual([[missed, true]]);
    const cards = await store(page, 'spacedRepetition');
    for (const card of cards) {
      expect(card.interval, card.word_id).toBe(card.word_id === missed ? 1 : 8);
    }
  });
});

test('Enter goes on after an answer even if a listen button had the focus', async ({ page }) => {
  await installSpeech(page, true);
  await gotoWithHydration(page, './');
  await waitForDBSeed(page, 500);
  await page.goto('./exercises/word-matching', { waitUntil: 'domcontentloaded' });
  const progress = page.locator('.exercise-shell');
  await expect(progress).toContainText('1 de 10');
  await page.locator('.speak-btn').first().focus();
  await page.keyboard.press('1');
  await expect(progress).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(progress).toContainText('2 de 10');
});

for (const width of [360, 412]) {
  for (const textSize of ['small', 'normal', 'large', 'xlarge']) {
    test(`options fit at ${width} px with ${textSize} text`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await gotoWithHydration(page, './');
      await waitForDBSeed(page, 500);
      await store(page, 'settings', [
        { key: 'text_size', value: textSize },
        { key: 'ui_language', value: 'eu' },
      ]);
      for (const type of ['world-map', 'picture-naming']) {
        await page.goto(`./exercises/${type}`, { waitUntil: 'domcontentloaded' });
        const start = button(page, 'Ez zait ateratzen');
        if (type === 'world-map') {
          await expect(start).toBeVisible();
          await page.waitForTimeout(SETTLE);
          await start.click();
        }
        await expect(options(page).first()).toBeVisible();
        const clipped = await page.locator('.option-card, .option-button, .attempt-button').evaluateAll((els) =>
          els
            .filter((el) => {
              const { left, right } = el.getBoundingClientRect();
              return left < 0 || right > innerWidth || el.scrollWidth > el.clientWidth + 1;
            })
            .map((el) => el.textContent)
        );
        expect(clipped, type).toEqual([]);
        expect(await checkNoOverflow(page)).toBe(true);
      }
    });
  }
}
