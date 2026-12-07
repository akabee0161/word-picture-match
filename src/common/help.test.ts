import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Help, createHelp } from './help';

describe('createHelp', () => {
  let help: Help;
  const button = () => help.querySelector<HTMLButtonElement>('.help-button');
  const dialog = () => help.querySelector<HTMLElement>('.help-dialog');
  const close = () => help.querySelector<HTMLButtonElement>('.help-close');

  beforeEach(() => {
    document.body.replaceChildren();
    help = createHelp();
    document.body.append(help);
  });

  afterEach(() => {
    // 開いたままのテストが、document のキー入力の待ち受けを残さないように
    if (dialog()?.hidden === false) close()?.click();
  });

  it('opens on pointerdown, and the click of the same press does not close it', () => {
    const down = new Event('pointerdown', { bubbles: true }) as Event & { button: number };
    down.button = 0;
    button()?.dispatchEvent(down);
    expect(dialog()?.hidden).toBe(false);
    button()?.click(); // 同じ押下の click
    expect(dialog()?.hidden).toBe(false);
  });

  it('closes when the finger is lifted on とじる, but not on pointerdown (so the same press cannot reach the start button behind)', () => {
    button()?.click();
    const pointer = (type: string) => {
      const e = new Event(type, { bubbles: true }) as Event & { button: number };
      e.button = 0;
      close()?.dispatchEvent(e);
    };
    pointer('pointerdown');
    expect(dialog()?.hidden).toBe(false);
    pointer('pointerup');
    expect(dialog()?.hidden).toBe(true);
  });

  it('shows only a small ? button at first, and the notice is hidden', () => {
    expect(button()?.textContent?.trim()).toBe('？');
    expect(button()?.getAttribute('aria-label')).toBe('ほごしゃの方へ');
    expect(dialog()?.hidden).toBe(true);
  });

  it('opens the notice for parents when ? is tapped, including the silent switch', () => {
    button()?.click();
    expect(dialog()?.hidden).toBe(false);
    expect(dialog()?.textContent).toContain('保護者の方へ');
    expect(dialog()?.textContent).toContain('消音ボタン');
  });

  it('closes only with the close button or Escape', () => {
    button()?.click();
    dialog()?.dispatchEvent(new Event('click', { bubbles: true })); // 背景のタッチでは閉じない
    expect(dialog()?.hidden).toBe(false);
    close()?.click();
    expect(dialog()?.hidden).toBe(true);
    button()?.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dialog()?.hidden).toBe(true);
  });

  it('does not play a voice or send the tap to the game behind it', () => {
    let reached = false;
    document.body.addEventListener('pointerdown', () => {
      reached = true;
    });
    button()?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(reached).toBe(false);
  });

  it('makes the screen behind it unreachable by Tab while open, and brings it back when closed', () => {
    const behind = document.createElement('button');
    document.body.append(behind);
    button()?.click();
    expect(behind.hasAttribute('inert')).toBe(true);
    expect(help.hasAttribute('inert')).toBe(false); // 説明の中は、Tab で動ける
    close()?.click();
    expect(behind.hasAttribute('inert')).toBe(false);
  });

  it('puts the focus on the close button when opened', () => {
    button()?.click();
    expect(document.activeElement).toBe(close());
  });

  it('names the dialog, so assistive technology can tell what it is for', () => {
    expect(dialog()?.getAttribute('aria-label')).toBe('保護者の方へ');
  });

  it('takes the ? button out of the tab order while open, and puts it back when closed', () => {
    button()?.click();
    expect(button()?.hasAttribute('inert')).toBe(true);
    close()?.click();
    expect(button()?.hasAttribute('inert')).toBe(false);
  });

  it('keeps Tab and Shift+Tab on the close button while open', () => {
    button()?.click();
    for (const shiftKey of [false, true]) {
      const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true });
      document.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(close());
    }
  });

  it('leaves Tab alone when closed', () => {
    const e = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    document.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });

  it('closeIfOpen closes an open notice, gives the screen behind back, and drops the key listener', () => {
    const sibling = document.createElement('button');
    document.body.append(sibling);
    button()?.click();
    expect(sibling.hasAttribute('inert')).toBe(true);
    help.closeIfOpen();
    expect(dialog()?.hidden).toBe(true);
    expect(sibling.hasAttribute('inert')).toBe(false);
    expect(button()?.hasAttribute('inert')).toBe(false);
    const e = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    document.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });

  it('closeIfOpen does nothing when the notice is closed', () => {
    help.closeIfOpen();
    expect(dialog()?.hidden).toBe(true);
  });

  it('stops holding Tab once the screen was replaced while the notice was open', () => {
    button()?.click();
    help.remove(); // 開いたまま、画面が置き換わった（タイトル画面に戻るなど）
    const e = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    document.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    const next = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    document.dispatchEvent(next);
    expect(next.defaultPrevented).toBe(false);
  });
});
