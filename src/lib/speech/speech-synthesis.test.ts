import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTts } from '$lib/utils/tts.svelte';
import { SpeechSynthesisService } from './speech-synthesis';

class FakeUtterance {
  rate = 1;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
  constructor(readonly text: string) {}
}

/** A device that says one thing at a time; the test decides when it ends. */
class FakeSynthesis {
  voices: object[] = [{ lang: 'es-ES', name: 'Monica', voiceURI: 'monica' }];
  said: string[] = [];
  current?: FakeUtterance;
  private listener?: () => void;
  getVoices = () => this.voices;
  addEventListener = (_: string, listener: () => void) => (this.listener = listener);
  removeEventListener = () => {};
  resumed = 0;
  resume = () => void this.resumed++;
  get speaking() {
    return !!this.current;
  }
  speak(utterance: FakeUtterance) {
    this.said.push(utterance.text);
    this.current = utterance;
  }
  start() {
    this.current?.onstart?.();
  }
  cancel() {
    const cut = this.current;
    this.current = undefined;
    queueMicrotask(() => cut?.onerror?.());
  }
  end() {
    const { current } = this;
    this.current = undefined;
    current?.onstart?.();
    current?.onend?.();
  }
  loadVoices(voices: object[]) {
    this.voices = voices;
    this.listener?.();
  }
}

let device: FakeSynthesis;
const settle = () => vi.advanceTimersByTimeAsync(0);
const ready = () => {
  const tts = useTts();
  tts.init();
  return tts;
};

beforeEach(() => {
  vi.useFakeTimers();
  device = new FakeSynthesis();
  vi.stubGlobal('window', { speechSynthesis: device, addEventListener: () => {} });
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('say', () => {
  it('reports when the words were said to the end', async () => {
    const tts = ready();
    const outcome = tts.say('Francia', 'es-ES');
    await settle();
    device.end();
    expect(await outcome).toBe('finished');
    expect(tts.isSpeaking).toBe(false);
  });

  it('waits for the sound before it, which a newer request or cancel overtakes', async () => {
    const tts = ready();
    let chimeEnds = () => {};
    const chime = () => new Promise<void>((resolve) => (chimeEnds = resolve));
    const word = tts.say('Francia', 'es-ES', chime());
    await settle();
    expect(device.said).toEqual([]);
    chimeEnds();
    await settle();
    expect(device.said).toEqual(['Francia']);
    device.end();
    expect(await word).toBe('finished');

    const dropped = tts.say('Italia', 'es-ES', chime());
    tts.cancel();
    chimeEnds();
    expect(await dropped).toBe('interrupted');
    expect(device.said).toEqual(['Francia']);
  });

  it('takes the place of what is being said, which speak would not', async () => {
    const tts = ready();
    const cue = tts.say('Fran', 'es-ES');
    await settle();
    expect(await tts.speak('ignored', 'es-ES')).toBe('interrupted');
    const word = tts.say('Francia', 'es-ES');
    expect(await cue).toBe('interrupted');
    await settle();
    expect(tts.isSpeaking).toBe(true);
    device.end();
    expect(await word).toBe('finished');
    expect(device.said).toEqual(['Fran', 'Francia']);
  });

  it('is interrupted by cancel, and by leaving the exercise', async () => {
    for (const stop of ['cancel', 'destroy'] as const) {
      const tts = ready();
      const outcome = tts.say('Francia', 'es-ES');
      await settle();
      tts[stop]();
      expect(await outcome).toBe('interrupted');
    }
  });

  it('is unavailable without speech, and when the device fails or stays silent', async () => {
    const tts = ready();
    const failed = tts.say('Francia', 'es-ES');
    await settle();
    device.current!.onerror!();
    expect(await failed).toBe('unavailable');

    const silent = tts.say('Francia', 'es-ES');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await silent).toBe('unavailable');

    vi.stubGlobal('window', {});
    expect(await ready().say('Francia', 'es-ES')).toBe('unavailable');
  });
});

it('says only the last of several requests made while the voices load', async () => {
  device.voices = [];
  const service = new SpeechSynthesisService();
  const first = service.speak('Fran');
  const second = service.speak('Francia');
  device.loadVoices([{ lang: 'es-ES', name: 'Monica', voiceURI: 'monica' }]);
  expect(await first).toBe(false);
  await settle();
  device.end();
  expect(await second).toBe(true);
  expect(device.said).toEqual(['Francia']);
});

it('says nothing after being stopped or destroyed while the voices load', async () => {
  device.voices = [];
  const service = new SpeechSynthesisService();
  const request = service.speak('Francia');
  service.destroy();
  device.loadVoices([{ lang: 'es-ES', name: 'Monica', voiceURI: 'monica' }]);
  expect(await request).toBe(false);
  expect(device.said).toEqual([]);
});

describe('a device that never reports the end', () => {
  const LONG = 'Lugar donde se guardan y se prestan libros a las personas que los piden, con salas para leer.';
  /** How long after its start a text is taken as said. */
  async function wait(text: string, rate: number) {
    const service = new SpeechSynthesisService();
    service.setRate(rate);
    let result: boolean | undefined;
    service.speak(text).then((said) => (result = said));
    await settle();
    await vi.advanceTimersByTimeAsync(2000);
    device.start(); // a slow start is not a silent device
    let waited = 0;
    while (result === undefined && waited < 60_000) {
      await vi.advanceTimersByTimeAsync(100);
      waited += 100;
    }
    expect(result).toBe(true);
    return waited;
  }

  it('holds a short word up only briefly', async () => {
    const waited = await wait('Francia', 0.8);
    expect(waited).toBeGreaterThan(1500);
    expect(waited).toBeLessThan(3000);
  });

  it('gives a long text, or a slow voice, the time it takes', async () => {
    expect(await wait(LONG, 0.8)).toBeGreaterThan(LONG.length * 100);
    expect(await wait(LONG, 0.4)).toBeGreaterThan((await wait(LONG, 0.8)) * 1.8);
  });
});

it('keeps a long utterance from pausing, and stops once it is over', async () => {
  const said = new SpeechSynthesisService().speak('x'.repeat(300));
  await settle();
  device.start();
  await vi.advanceTimersByTimeAsync(25_000);
  expect(device.resumed).toBe(2);
  device.end();
  await said;
  await vi.advanceTimersByTimeAsync(25_000);
  expect(device.resumed).toBe(2);
});

describe('the first tap', () => {
  /** A page just loaded: nothing has been said on it yet. */
  const load = async (speechSynthesis: FakeSynthesis | undefined) => {
    const page = new EventTarget();
    vi.stubGlobal('window', Object.assign(page, { speechSynthesis }));
    vi.resetModules();
    const { unlockSpeechOnFirstTap } = await import('./speech-synthesis');
    return { page, unlockSpeechOnFirstTap };
  };

  it('says a silent blank inside it, once, however many exercises ask', async () => {
    const spoken = vi.spyOn(device, 'speak');
    const { page, unlockSpeechOnFirstTap } = await load(device);
    unlockSpeechOnFirstTap();
    unlockSpeechOnFirstTap();
    expect(device.said).toEqual([]);
    page.dispatchEvent(new Event('click'));
    expect(device.said).toEqual([' ']);
    expect(spoken.mock.calls[0][0]).toMatchObject({ volume: 0 });
    page.dispatchEvent(new Event('click'));
    unlockSpeechOnFirstTap();
    page.dispatchEvent(new Event('click'));
    expect(device.said).toEqual([' ']);
  });

  it('is left alone where there is no speech', async () => {
    const { page, unlockSpeechOnFirstTap } = await load(undefined);
    unlockSpeechOnFirstTap();
    expect(() => page.dispatchEvent(new Event('click'))).not.toThrow();
  });

  it('is waited for by every exercise that speaks', async () => {
    const { page } = await load(device);
    const { useTts } = await import('$lib/utils/tts.svelte');
    useTts().init();
    page.dispatchEvent(new Event('click'));
    expect(device.said).toEqual([' ']);
  });
});
