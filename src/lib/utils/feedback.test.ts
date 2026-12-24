import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playFeedback, refreshFeedbackSettings } from './feedback';
import { useTts } from './tts.svelte';

const settings = { sound_enabled: true, haptic_enabled: false };
vi.mock('$lib/db', () => ({ getAllSettings: async () => settings }));

/** Counts the tones; its clock never moves, as in a context the browser keeps suspended. */
class FakeAudio {
  static tones = 0;
  static built = 0;
  static state = 'running';
  constructor() {
    FakeAudio.built++;
  }
  get state() {
    return FakeAudio.state;
  }
  currentTime = 0;
  destination = {};
  resume = () => new Promise<void>(() => {});
  createGain = () => ({
    gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {},
  });
  createOscillator = () => ({
    frequency: { setValueAtTime() {} }, connect() {}, start: () => void FakeAudio.tones++, stop() {},
  });
}

const clicks: (() => void)[] = [];
const said: string[] = [];
/** Gives the right answer: the chime, and the word after it, as NamingExercise does. */
async function answer() {
  await refreshFeedbackSettings();
  const tts = useTts();
  tts.init();
  void tts.say('Francia', 'es-ES', playFeedback(true));
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  said.length = 0;
  clicks.length = 0;
  Object.assign(FakeAudio, { tones: 0, state: 'running', built: 0 });
  settings.sound_enabled = true;
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(readonly text: string) {} });
  vi.stubGlobal('window', {
    AudioContext: FakeAudio,
    addEventListener: (type: string, listener: () => void) => {
      if (type === 'click') clicks.push(listener);
    },
    speechSynthesis: {
      getVoices: () => [{ lang: 'es-ES', name: 'Monica' }],
      cancel() {},
      speak: ({ text }: { text: string }) => said.push(text),
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the word after a right answer', () => {
  it.each(['running', 'suspended'])('waits for the two notes of the chime (audio %s)', async (state) => {
    FakeAudio.state = state;
    await answer();
    expect(FakeAudio.tones).toBe(2);
    await vi.advanceTimersByTimeAsync(399);
    expect(said).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(said).toEqual(['Francia']);
  });

  it('comes at once with the sound effects off', async () => {
    settings.sound_enabled = false;
    await answer();
    expect(FakeAudio.tones).toBe(0);
    expect(said).toEqual(['Francia']);
  });

  it('builds the audio context on the first tap, not inside the first chime', async () => {
    vi.resetModules();
    const fresh = await import('./sounds');
    expect(FakeAudio.built).toBe(0);
    fresh.unlockSoundOnFirstTap();
    expect(clicks.length).toBeGreaterThan(0);
    clicks.forEach((tap) => tap());
    expect(FakeAudio.built).toBe(1);
    void fresh.playCorrectSound();
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeAudio.built).toBe(1);
  });
});
