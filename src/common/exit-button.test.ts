import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXIT_HOLD_MS, createExitButton } from './exit-button';
import { WATCH_MS } from './long-press';

function fire(el: Element, type: string) {
  el.dispatchEvent(new Event(type, { bubbles: true }));
}

describe('createExitButton', () => {
  let onExit: Mock<() => void>;
  let button: HTMLButtonElement;

  beforeEach(() => {
    vi.useFakeTimers();
    onExit = vi.fn();
    button = createExitButton(onExit);
    // 実際の画面と同じく、ボタンは document の中に置く（画面に無いボタンでは終えない）
    document.body.replaceChildren(button);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('holds for 1.5 seconds', () => {
    expect(EXIT_HOLD_MS).toBe(1500);
  });

  it('calls onExit once after EXIT_HOLD_MS of holding', () => {
    fire(button, 'pointerdown');
    vi.advanceTimersByTime(EXIT_HOLD_MS - 1);
    expect(onExit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onExit).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('does not call onExit when released at 1499ms', () => {
    fire(button, 'pointerdown');
    vi.advanceTimersByTime(EXIT_HOLD_MS - 1);
    fire(button, 'pointerup');
    vi.advanceTimersByTime(5000);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('exits after holding Enter or Space for EXIT_HOLD_MS (key repeats do not restart it)', () => {
    const key = (type: string, k: string, repeat = false) =>
      button.dispatchEvent(
        new KeyboardEvent(type, { key: k, repeat, bubbles: true, cancelable: true }),
      );
    key('keydown', 'Enter');
    vi.advanceTimersByTime(EXIT_HOLD_MS - 1);
    key('keydown', 'Enter', true);
    expect(onExit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onExit).toHaveBeenCalledTimes(1);
    key('keyup', 'Enter');
    key('keydown', ' ');
    vi.advanceTimersByTime(EXIT_HOLD_MS);
    expect(onExit).toHaveBeenCalledTimes(2);
  });

  it('still exits when another key (Shift) is released while Enter is held', () => {
    const key = (type: string, k: string) =>
      button.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
    key('keydown', 'Enter');
    vi.advanceTimersByTime(500);
    key('keyup', 'Shift');
    vi.advanceTimersByTime(EXIT_HOLD_MS - 500);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('does not exit by keyboard on a short press, when focus leaves, or on other keys', () => {
    const key = (type: string, k: string) =>
      button.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
    key('keydown', 'Enter');
    vi.advanceTimersByTime(EXIT_HOLD_MS - 1);
    key('keyup', 'Enter');
    key('keydown', ' ');
    vi.advanceTimersByTime(EXIT_HOLD_MS - 1);
    button.dispatchEvent(new Event('blur'));
    key('keydown', 'a');
    vi.advanceTimersByTime(EXIT_HOLD_MS * 3);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('does not exit when the screen changes during a hold and the finger lifts outside the button', () => {
    document.body.replaceChildren(button);
    fire(button, 'pointerdown');
    vi.advanceTimersByTime(500);
    // 画面が替わり、ボタンが外れた。指を離した pointerup は、外れたボタンには届かない
    button.remove();
    fire(document.body, 'pointerup');
    // 「つづける」で、同じボタンが画面に戻る
    document.body.replaceChildren(button);
    vi.advanceTimersByTime(EXIT_HOLD_MS * 2);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('does not exit while the button is off the screen, even if the hold timer runs out', () => {
    document.body.replaceChildren(button);
    fire(button, 'pointerdown');
    button.remove();
    vi.advanceTimersByTime(EXIT_HOLD_MS * 2);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('does not exit when Enter is held, the screen changes, and the key is released elsewhere', () => {
    document.body.replaceChildren(button);
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    vi.advanceTimersByTime(500);
    button.remove();
    document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    document.body.replaceChildren(button);
    vi.advanceTimersByTime(EXIT_HOLD_MS * 2);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('does not exit when the button leaves the screen and comes back during a pointer hold', () => {
    fire(button, 'pointerdown');
    vi.advanceTimersByTime(500);
    document.body.replaceChildren(); // 区切りの画面などに替わった
    vi.advanceTimersByTime(300);
    document.body.replaceChildren(button); // 同じボタンが戻った
    vi.advanceTimersByTime(EXIT_HOLD_MS * 2);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('does not exit when the button leaves the screen and comes back during a key hold', () => {
    const key = (type: string, k: string) =>
      button.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
    key('keydown', 'Enter');
    vi.advanceTimersByTime(500);
    document.body.replaceChildren();
    vi.advanceTimersByTime(300);
    document.body.replaceChildren(button);
    vi.advanceTimersByTime(EXIT_HOLD_MS * 2);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('can exit with a new pointer hold after a hold was cancelled by the button leaving', () => {
    fire(button, 'pointerdown');
    document.body.replaceChildren(); // 押している間に外れた
    vi.advanceTimersByTime(WATCH_MS * 2); // 監視が取り消す
    document.body.replaceChildren(button);
    vi.advanceTimersByTime(EXIT_HOLD_MS * 2);
    expect(onExit).not.toHaveBeenCalled();
    fire(button, 'pointerdown'); // 新しい長押し
    vi.advanceTimersByTime(EXIT_HOLD_MS);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('can exit with a new key hold after a hold was cancelled by the button leaving', () => {
    const key = (type: string, k: string) =>
      button.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
    key('keydown', 'Enter');
    document.body.replaceChildren();
    vi.advanceTimersByTime(WATCH_MS * 2);
    document.body.replaceChildren(button);
    vi.advanceTimersByTime(EXIT_HOLD_MS * 2);
    expect(onExit).not.toHaveBeenCalled();
    key('keydown', 'Enter');
    vi.advanceTimersByTime(EXIT_HOLD_MS);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('is a labelled button with the exit glyph', () => {
    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.className).toBe('exit-button');
    expect(button.textContent).toBe('⏏');
    expect(button.getAttribute('aria-label')).toBe('おわる（ながおし）');
  });
});
