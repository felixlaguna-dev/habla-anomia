// Shared text-to-speech helper for exercises.
//
// Wraps SpeechSynthesisService so the ~20-line init/destroy/setRate/speak block
// is not copy-pasted into every exercise. `isSpeaking` is reactive so templates
// can disable speak buttons while an utterance is in flight.

import { SpeechSynthesisService, unlockSpeechOnFirstTap } from '$lib/speech/speech-synthesis';
import type { Language } from '$lib/types';

/** Map an app language code to a BCP-47 tag the Web Speech API understands. */
export function speechLangFor(language: Language): string {
  switch (language) {
    case 'ca':
      return 'ca-ES';
    case 'eu':
      return 'eu-ES';
    case 'en':
      return 'en-US';
    default:
      return 'es-ES';
  }
}

/**
 * How a request to speak ended: said to the end, cut short (or not begun) because
 * of other speech, or impossible on this device.
 */
export type SpeechOutcome = 'finished' | 'interrupted' | 'unavailable';

/**
 * Create a TTS controller bound to the calling component's lifecycle.
 *
 * Call `init()` in onMount (return `destroy()` from it), keep the rate in sync
 * via an `$effect`, and `speak()` on demand. The controller is a plain object;
 * `isSpeaking` is exposed as a getter so it stays reactive in templates.
 */
export function useTts() {
  let isSpeaking = $state(false);
  let synthesis: SpeechSynthesisService | null = null;
  let currentRate = 0.8;
  // Generation token: incremented on cancel/destroy so a stale speak()'s
  // finally block can't clobber isSpeaking after a new utterance started.
  let generation = 0;

  function init(): void {
    if (SpeechSynthesisService.isSupported()) {
      synthesis = new SpeechSynthesisService();
      synthesis.setRate(currentRate);
      unlockSpeechOnFirstTap();
    }
  }

  function destroy(): void {
    generation++;
    synthesis?.destroy();
    synthesis = null;
    isSpeaking = false;
  }

  /** Cancel any speech in progress or about to start, and reset state. */
  function cancel(): void {
    generation++;
    synthesis?.stop();
    isSpeaking = false;
  }

  function setRate(rate: number): void {
    currentRate = rate;
    synthesis?.setRate(rate);
  }

  function setVoiceUri(uri: string | null): void {
    synthesis?.setVoiceUri(uri);
  }

  /** Speak, unless something is already being said. */
  async function speak(text: string | undefined, lang: string): Promise<SpeechOutcome> {
    if (!synthesis || !text) return 'unavailable';
    if (isSpeaking) return 'interrupted';
    isSpeaking = true;
    const gen = generation;
    try {
      const saidToTheEnd = await synthesis.speak(text, lang);
      if (gen !== generation) return 'interrupted';
      return saidToTheEnd ? 'finished' : 'unavailable';
    } finally {
      // Only clear if this utterance is still the current one — a cancel()
      // or newer speak() bumps generation and owns the flag.
      if (gen === generation) isSpeaking = false;
    }
  }

  /** Speak instead of whatever is being said: now, or as soon as `after` is over. */
  async function say(text: string, lang: string, after?: Promise<void>): Promise<SpeechOutcome> {
    cancel();
    if (after) {
      const gen = generation;
      await after;
      if (gen !== generation) return 'interrupted';
    }
    return speak(text, lang);
  }

  return {
    init,
    destroy,
    cancel,
    setRate,
    setVoiceUri,
    speak,
    say,
    get isSpeaking(): boolean {
      return isSpeaking;
    },
  };
}
