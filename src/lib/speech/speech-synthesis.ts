// Web Speech API — Speech Synthesis (Text-to-Speech) abstraction
// Uses slower default rate (0.8) suitable for elderly users / therapy context.

/**
 * Voice-name substrings that are known to sound good in Spanish.
 * Used as a tie-breaker when auto-selecting a voice: if one voice name
 * contains one of these tokens it is preferred over a generic match.
 * "Monica" and "Paulina" are the Apple/Google high-quality es voices.
 */
const PREFERRED_VOICE_NAMES = [
  'Google',
  'Microsoft',
  'Monica',
  'Paulina',
] as const;

/** An utterance that has not started after this long is taken as not coming. */
const START_TIMEOUT_MS = 3000;

/**
 * Longest that saying a text can take, from its start: some browsers never report
 * the end. Nearly twice what a normal voice needs (about 70 ms per letter).
 */
const longestDuration = (text: string, rate: number) => 1000 + (text.length * 130) / rate;

let isUnlocking = false;

/**
 * Safari on iPhone and iPad refuses to speak until the page has spoken inside a
 * tap, and most of what we say comes a moment after one. So the first tap of the
 * page says a silent blank. Safe to call any number of times.
 */
export function unlockSpeechOnFirstTap(): void {
  if (isUnlocking || !SpeechSynthesisService.isSupported()) return;
  isUnlocking = true;
  const unlock = () => {
    const blank = new SpeechSynthesisUtterance(' ');
    blank.volume = 0;
    window.speechSynthesis.speak(blank);
  };
  // While capturing: before the tapped control says something of its own.
  window.addEventListener('click', unlock, { capture: true, once: true });
}

export class SpeechSynthesisService {
  private synthesis: SpeechSynthesis | null = null;
  private currentRate: number = 0.8;
  private currentPitch: number = 1.0;
  private currentVoiceUri: string | null = null;
  private voicesReady: Promise<void>;
  /** Counts speak and stop calls, so that a request still waiting for voices knows it is stale. */
  private latest = 0;

  constructor() {
    this.synthesis = typeof window !== 'undefined' ? window.speechSynthesis || null : null;

    // Voices may not be loaded immediately — especially on Safari / Chrome mobile
    // Create a promise that resolves when voices are available
    let resolveVoices: () => void;
    this.voicesReady = new Promise<void>((resolve) => {
      resolveVoices = resolve;
    });

    const { synthesis } = this; // the listener may outlive this service
    if (!synthesis || synthesis.getVoices().length > 0) {
      resolveVoices!();
      return;
    }
    const onVoicesChanged = () => {
      if (synthesis.getVoices().length === 0) return;
      resolveVoices!();
      synthesis.removeEventListener('voiceschanged', onVoicesChanged);
    };
    synthesis.addEventListener('voiceschanged', onVoicesChanged);
    // Fallback timeout — some browsers never fire voiceschanged
    setTimeout(() => resolveVoices!(), 3000);
  }

  // --- Public API ---

  static isSupported(): boolean {
    return typeof window !== 'undefined' && !!window.speechSynthesis;
  }

  /**
   * Pick the best available voice for a BCP-47 language tag.
   *
   * Uses a numeric priority score so one sort replaces a multi-tier filter chain.
   * Higher score wins; ties are broken alphabetically by voice name for determinism.
   *
   * Score weights (additive):
   *   +60  exact lang match (e.g. "es-ES")
   *   +30  lang-prefix match (e.g. "es" — always present when exact matches)
   *    +6  localService (avoids network-dependent remote voices)
   *    +3  preferred engine name (Google, Microsoft, Monica, Paulina)
   *
   * Returns null when no voice matches even the prefix.
   */
  selectBestVoice(language: string): SpeechSynthesisVoice | null {
    if (!this.synthesis) return null;
    const voices = this.synthesis.getVoices();
    if (voices.length === 0) return null;

    const langPrefix = language.split('-')[0];

    const scored = voices
      .filter((v) => v.lang === language || v.lang.startsWith(langPrefix))
      .map((v) => ({
        v,
        score:
          (v.lang === language ? 60 : 0) +
          (v.lang.startsWith(langPrefix) ? 30 : 0) +
          (v.localService ? 6 : 0) +
          (PREFERRED_VOICE_NAMES.some((n) => v.name.includes(n)) ? 3 : 0),
      }))
      .sort((a, b) => b.score - a.score || a.v.name.localeCompare(b.v.name));

    return scored[0]?.v ?? null;
  }

  /**
   * Speak the given text aloud, instead of whatever is being said. Resolves when
   * it is over: true if it was said to the end, false if it was cut short or the
   * device could not say it.
   *
   * @param voiceOverride If provided, use this voiceURI for this utterance only
   *   (does not change the persisted preference — used for per-voice preview).
   */
  async speak(text: string, language: string = 'es-ES', voiceOverride?: string | null): Promise<boolean> {
    if (!this.synthesis) return false;
    const request = ++this.latest;

    // Cancel any ongoing speech
    this.synthesis.cancel();

    // Wait for voices to be loaded
    await this.voicesReady;
    if (request !== this.latest) return false;

    return new Promise<boolean>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language;
      utterance.rate = this.currentRate;
      utterance.pitch = this.currentPitch;

      // Voice resolution: per-call override → user preference → auto-select.
      const voices = this.synthesis!.getVoices();
      const uri = voiceOverride || this.currentVoiceUri;
      const chosen =
        (uri ? voices.find((v) => v.voiceURI === uri) : undefined) ??
        this.selectBestVoice(language);

      if (chosen) {
        utterance.voice = chosen;
      }

      // Chrome quirk: long utterances can pause after ~15s unless resume() is
      // called now and then.
      const keepAlive = setInterval(() => this.synthesis?.resume(), 10000);
      // A device with no usable voice may never report anything at all.
      let giveUp = setTimeout(() => finish(false), START_TIMEOUT_MS);
      const finish = (saidToTheEnd: boolean) => {
        clearInterval(keepAlive);
        clearTimeout(giveUp);
        resolve(saidToTheEnd);
      };
      utterance.onstart = () => {
        clearTimeout(giveUp);
        giveUp = setTimeout(() => finish(true), longestDuration(text, utterance.rate));
      };
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false); // also when cut short by cancel()

      this.synthesis!.speak(utterance);
    });
  }

  /** Stop any currently active speech. */
  stop(): void {
    this.latest++;
    this.synthesis?.cancel();
  }

  setRate(rate: number): void {
    this.currentRate = Math.max(0.1, Math.min(2.0, rate));
  }

  getRate(): number {
    return this.currentRate;
  }

  setPitch(pitch: number): void {
    this.currentPitch = Math.max(0.1, Math.min(2.0, pitch));
  }

  /**
   * Set the preferred voice by its voiceURI.
   * Pass null/empty to revert to automatic selection.
   */
  setVoiceUri(uri: string | null): void {
    this.currentVoiceUri = uri || null;
  }

  /** Wait for the voices list to be populated (resolves immediately if already loaded). */
  waitForVoices(): Promise<void> {
    return this.voicesReady;
  }

  /**
   * Subscribe to voice-list changes. The callback fires when the browser
   * populates or updates the voice list (voiceschanged event).
   * Returns an unsubscribe function.
   */
  onVoicesChanged(callback: () => void): () => void {
    if (!this.synthesis) return () => {};
    const handler = () => callback();
    this.synthesis.addEventListener('voiceschanged', handler);
    return () => this.synthesis?.removeEventListener('voiceschanged', handler);
  }

  /** Get available voices filtered by language prefix (e.g. 'es' matches 'es-ES', 'es-MX'). */
  getVoices(language: string): SpeechSynthesisVoice[] {
    const langPrefix = language.split('-')[0];
    return (this.synthesis?.getVoices() || []).filter((v) =>
      v.lang.startsWith(langPrefix)
    );
  }

  destroy(): void {
    this.stop();
    this.synthesis = null;
  }
}
