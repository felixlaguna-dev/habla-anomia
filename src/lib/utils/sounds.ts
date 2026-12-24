/**
 * Sound effects using the Web Audio API.
 * Generates tones programmatically — no audio files needed.
 */

import { getAllSettings } from '$lib/db';

let audioCtx: AudioContext | null = null;

// Cached so we don't hit IndexedDB on every answer tap. Refreshed at exercise
// start (see refreshSoundSetting) — null means "not loaded yet".
let cachedSoundEnabled: boolean | null = null;

function getContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    // Resume if suspended (autoplay policy)
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

let ctxAsked = false;

/**
 * Build the audio context inside the page's first tap rather than inside the
 * first chime. Creating it can stall for a moment (seconds, in a headless test
 * browser on a machine without sound output), and the first chime always comes
 * right after an answer, where such a stall lands on the patient and can eat
 * the chime. Safe to call any number of times.
 */
export function unlockSoundOnFirstTap(): void {
  if (ctxAsked || typeof window === 'undefined') return;
  ctxAsked = true;
  window.addEventListener('click', () => getContext(), { capture: true, once: true });
}

/**
 * Re-read `sound_enabled` from the DB and cache it. Call once when an exercise
 * mounts so the setting is current for the whole session without per-tap reads.
 */
export async function refreshSoundSetting(): Promise<void> {
  unlockSoundOnFirstTap();
  try {
    const settings = await getAllSettings();
    cachedSoundEnabled = settings?.sound_enabled ?? true;
  } catch {
    cachedSoundEnabled = true;
  }
}

async function isSoundEnabled(): Promise<boolean> {
  if (cachedSoundEnabled === null) {
    await refreshSoundSetting();
  }
  return cachedSoundEnabled ?? true;
}

/**
 * Play a single tone. Resolves when it has ended.
 */
function playTone(frequency: number, durationMs: number, type: OscillatorType, startDelayMs: number = 0): Promise<void> {
  const ctx = getContext();
  if (!ctx) return Promise.resolve();

  const oscillator = ctx.createOscillator();
  const gainNode = ctx.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, ctx.currentTime + startDelayMs / 1000);

  gainNode.gain.setValueAtTime(0.3, ctx.currentTime + startDelayMs / 1000);
  gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + (startDelayMs + durationMs) / 1000);

  oscillator.connect(gainNode);
  gainNode.connect(ctx.destination);

  const startTime = ctx.currentTime + startDelayMs / 1000;
  oscillator.start(startTime);
  oscillator.stop(startTime + durationMs / 1000);
  // By the clock, not `onended`: a suspended context never ends anything.
  return new Promise((resolve) => setTimeout(resolve, startDelayMs + durationMs));
}

// Musical note frequencies
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const A3 = 220.00;

/**
 * Play a pleasant ascending chime for correct answers (C5 → E5, sine wave).
 * Resolves when it has ended, so that speech can follow it; at once if it is off.
 */
export async function playCorrectSound(): Promise<void> {
  if (!(await isSoundEnabled())) return;
  playTone(C5, 200, 'sine', 0);
  await playTone(E5, 200, 'sine', 200);
}

/**
 * Play a gentle low buzz for incorrect answers (A3, triangle wave).
 */
export async function playIncorrectSound(): Promise<void> {
  if (!(await isSoundEnabled())) return;
  playTone(A3, 300, 'triangle', 0);
}

/**
 * Play a celebratory 3-note ascending chime for exercise completion (C5 → E5 → G5).
 */
export async function playCompleteSound(): Promise<void> {
  if (!(await isSoundEnabled())) return;
  playTone(C5, 200, 'sine', 0);
  playTone(E5, 200, 'sine', 250);
  playTone(G5, 400, 'sine', 500);
}
