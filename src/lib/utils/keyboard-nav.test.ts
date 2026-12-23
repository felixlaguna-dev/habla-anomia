import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keyboardNav, type KeyboardNavParams } from './keyboard-nav';

let press: (key: string, target?: object, repeat?: boolean) => boolean;
const body = { tagName: 'BODY' };
const inside = { tagName: 'BUTTON' };
const outside = { tagName: 'BUTTON' };
const link = { tagName: 'A' };

function use(params: Partial<KeyboardNavParams>) {
  const node = { contains: (el: object) => el === inside, setAttribute: () => {} };
  keyboardNav(node as unknown as HTMLElement, {
    getFeedbackState: () => 'none',
    optionCount: 3,
    onSelectOption: () => {},
    onConfirm: () => {},
    ...params,
  });
}

beforeEach(() => {
  vi.stubGlobal('document', {
    addEventListener: (_: string, handle: (e: object) => void) => {
      /** Returns whether the browser's own reaction was prevented. */
      press = (key, target = body, repeat = false) => {
        let prevented = false;
        handle({ key, target, repeat, preventDefault: () => (prevented = true) });
        return prevented;
      };
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('keyboardNav', () => {
  it('Enter confirms, except on a focused button, which it activates', () => {
    const onConfirm = vi.fn();
    use({ onConfirm });
    expect(press('Enter')).toBe(true);
    expect(press('Enter', inside)).toBe(false);
    expect(press('Enter', outside)).toBe(false);
    expect(press('Enter', link)).toBe(false);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('a held Enter counts once, wherever the focus went meanwhile', () => {
    const onConfirm = vi.fn();
    use({ onConfirm });
    expect(press('Enter', body, true)).toBe(true);
    expect(press('Enter', inside, true)).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('numbers choose options from anywhere in the exercise', () => {
    const onSelectOption = vi.fn();
    use({ onSelectOption });
    press('2');
    press('3', inside);
    press('1', outside);
    press('4');
    expect(onSelectOption.mock.calls).toEqual([[1], [2]]);
  });

  it('Space asks for help, except on a focused button', () => {
    const onToggleHint = vi.fn();
    use({ onToggleHint });
    expect(press(' ', inside)).toBe(false);
    expect(onToggleHint).not.toHaveBeenCalled();
    expect(press(' ')).toBe(true);
    expect(onToggleHint).toHaveBeenCalledTimes(1);
  });

  it('an answered question takes no more options or help, but goes on', () => {
    const [onSelectOption, onToggleHint, onConfirm] = [vi.fn(), vi.fn(), vi.fn()];
    use({ getFeedbackState: () => 'incorrect', onSelectOption, onToggleHint, onConfirm });
    press('1');
    press(' ');
    press('Enter');
    expect(onSelectOption).not.toHaveBeenCalled();
    expect(onToggleHint).not.toHaveBeenCalled();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('an inactive exercise takes no keys', () => {
    const [onSelectOption, onConfirm, onSkip] = [vi.fn(), vi.fn(), vi.fn()];
    use({ isActive: false, onSelectOption, onConfirm, onSkip });
    for (const key of ['1', 'Enter', 'Escape']) expect(press(key)).toBe(false);
    for (const handler of [onSelectOption, onConfirm, onSkip]) expect(handler).not.toHaveBeenCalled();
  });

  it('Escape skips where that is possible', () => {
    const onSkip = vi.fn();
    use({ onSkip });
    expect(press('Escape')).toBe(true);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('Escape does nothing where there is nothing to skip', () => {
    use({});
    expect(press('Escape')).toBe(false);
  });
});
