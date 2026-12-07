import { beforeEach, describe, expect, it, vi } from 'vitest';
import { showTitle } from './screens';

describe('showTitle', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement('div');
  });

  it('shows one big start button that has only a picture, and the credits', () => {
    showTitle(root, {
      title: 'ゲームの題',
      credits: ['VOICEVOX:ずんだもん'],
      onStart: () => {},
    });
    const buttons = root.querySelectorAll('.start-button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.textContent?.trim()).toBe('▶');
    expect(buttons[0]?.getAttribute('aria-label')).toBe('はじめる');
    expect(root.textContent).toContain('ゲームの題');
    expect(root.textContent).toContain('VOICEVOX:ずんだもん');
  });

  it('shows a credit line with href as a link that opens in a new tab', () => {
    showTitle(root, {
      title: 't',
      credits: ['VOICEVOX:ずんだもん', { text: 'くわしい出典', href: 'credits.html' }],
      onStart: () => {},
    });
    const links = root.querySelectorAll('.credits a');
    expect(links).toHaveLength(1);
    expect(links[0]?.textContent).toBe('くわしい出典');
    expect(links[0]?.getAttribute('href')).toBe('credits.html');
    expect(links[0]?.getAttribute('target')).toBe('_blank');
    expect(links[0]?.getAttribute('rel')).toBe('noopener');
    // 字だけの行はリンクにならない
    expect(root.querySelectorAll('.credits p')).toHaveLength(2);
  });

  it('unlock is called inside the start tap, before onStart', () => {
    const order: string[] = [];
    showTitle(root, {
      title: 't',
      credits: [],
      unlock: () => order.push('unlock'),
      onStart: () => order.push('start'),
    });
    root.querySelector('button')?.click();
    // click() が返った時点で両方が済んでいる = タッチの処理の中で呼んでいる
    expect(order).toEqual(['unlock', 'start']);
  });

  it('starts even when unlock throws', () => {
    const onStart = vi.fn();
    showTitle(root, {
      title: 't',
      credits: [],
      unlock: () => {
        throw new Error('boom');
      },
      onStart,
    });
    root.querySelector('button')?.click();
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('does not start twice when the button is tapped twice', () => {
    const onStart = vi.fn();
    showTitle(root, { title: 't', credits: [], onStart });
    const button = root.querySelector('button');
    button?.click();
    button?.click();
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('starts when the finger is lifted (pointerup) without a click, and only once with the click that follows', () => {
    const onStart = vi.fn();
    const unlock = vi.fn();
    showTitle(root, { title: 't', credits: [], unlock, onStart });
    const button = root.querySelector<HTMLElement>('.start-button');
    const up = new Event('pointerup', { bubbles: true }) as Event & { button: number };
    up.button = 0;
    button?.dispatchEvent(up);
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledTimes(1);
    button?.click();
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('does not start on pointerdown alone (iOS Safari allows the audio unlock only after the finger is lifted)', () => {
    const onStart = vi.fn();
    showTitle(root, { title: 't', credits: [], onStart });
    root.querySelector('.start-button')?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(onStart).not.toHaveBeenCalled();
  });

  it('shows no credit line when there are no credits', () => {
    showTitle(root, { title: 't', credits: [], onStart: () => {} });
    expect(root.querySelector('.credits')?.children.length ?? 0).toBe(0);
  });

  it('has the ? button for parents, and tapping it does not start the game', () => {
    const onStart = vi.fn();
    showTitle(root, { title: 't', credits: [], onStart });
    root.querySelector<HTMLElement>('.help-button')?.click();
    expect(root.querySelector<HTMLElement>('.help-dialog')?.hidden).toBe(false);
    expect(onStart).not.toHaveBeenCalled();
  });
});
