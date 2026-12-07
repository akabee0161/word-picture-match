import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioPlayer } from '../common/audio';
import { ROUND_SIZE } from '../common/progress';
import { NEXT_GAP_MS, startGame } from './game';
import { WORD_QUESTIONS } from './questions';
import { realItems, seeded } from './test-helpers';

function fire(el: Element, type: string) {
  el.dispatchEvent(new Event(type, { bubbles: true }));
}

/** Promise の続き（then）を流し切る */
async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

type Pending = { url: string; resolve: (done: boolean) => void };

/** playToEnd は、テストが finish() を呼ぶまで鳴り続ける。stop() で全部 false になる */
function fakeAudio() {
  const pending: Pending[] = [];
  const audio = {
    unlock: vi.fn(),
    play: vi.fn().mockResolvedValue(undefined),
    // 実物と同じに、別の音を鳴らすと、鳴っていた音は切られる（false で解決する）
    playToEnd: vi.fn((url: string) => {
      for (const p of pending.splice(0)) p.resolve(false);
      return new Promise<boolean>((resolve) => pending.push({ url, resolve }));
    }),
    preload: vi.fn(),
    stop: vi.fn(() => {
      for (const p of pending.splice(0)) p.resolve(false);
    }),
  };
  /** 鳴っている音を 1 つずつ最後まで鳴らす（正解の音 → 声） */
  const finish = async () => {
    for (let i = 0; i < 4; i++) {
      await flush();
      const p = pending.shift();
      if (!p) return;
      p.resolve(true);
    }
    await flush();
  };
  return { audio, finish, pending };
}

const FILE = realItems();
const idOfKana = (kana: string) => FILE.items.find((item) => item.kana === kana)?.id ?? '';
const kanaOf = (id: string) => FILE.items.find((item) => item.id === id)?.kana ?? '';

describe('startGame', () => {
  let root: HTMLElement;
  let fake: ReturnType<typeof fakeAudio>;
  let audio: AudioPlayer;
  let onExit: Mock<() => void>;

  const choices = () => [...root.querySelectorAll<HTMLButtonElement>('.choice')];
  const dotsOn = () => root.querySelectorAll('.dot.on').length;
  const played = () => (fake.audio.play.mock.calls as [string][]).map(([url]) => url);
  const toEnd = () => (fake.audio.playToEnd.mock.calls as [string][]).map(([url]) => url);
  /** 字を選ぶ問題か（絵が出ているか）。そうでなければ、絵を選ぶ問題（字が出ている） */
  const isWordQuestion = () => root.querySelector('.prompt-picture') !== null;
  /** 今の問題を表す印（絵の id、または字）。次の問題に替わったか調べるのに使う */
  const promptKey = () => {
    const img = root.querySelector('.prompt-picture img')?.getAttribute('src');
    return img ?? root.querySelector('.prompt-word')?.textContent ?? '';
  };
  const answerId = () => {
    if (isWordQuestion()) {
      const src = root.querySelector('.prompt-picture img')?.getAttribute('src') ?? '';
      return /img\/(.+)\.webp$/.exec(src)?.[1] ?? '';
    }
    return idOfKana(root.querySelector('.prompt-word')?.textContent ?? '');
  };
  const answerChoice = () => choices().find((c) => c.dataset.id === answerId());
  const wrongChoices = () => choices().filter((c) => c.dataset.id !== answerId());
  const asks = () => played().filter((u) => /\/voice\/(kore|moji)\.wav$/.test(u));

  const solveCurrent = async () => {
    const choice = answerChoice();
    if (!choice) throw new Error('no answer choice');
    fire(choice, 'pointerdown');
    await fake.finish();
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS);
  };

  const start = () => {
    document.body.replaceChildren();
    root = document.createElement('div');
    document.body.append(root);
    startGame(root, { file: FILE, audio, onExit, random: seeded(7) });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    fake = fakeAudio();
    audio = fake.audio as unknown as AudioPlayer;
    onExit = vi.fn();
    start();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks a word question first: a picture, 3 hiragana buttons, 5 dark dots, and the voice "kore"', () => {
    expect(root.querySelector('.exit-button')?.textContent).toBe('⏏');
    expect(root.querySelector('.help-button')?.textContent).toBe('？');
    expect(root.querySelector('.replay')?.textContent).toBe('🔊');
    expect(isWordQuestion()).toBe(true);
    expect(choices()).toHaveLength(3);
    for (const c of choices()) {
      expect(c.classList.contains('word')).toBe(true);
      // 字は kana（ひらがなだけ）。カタカナ（label・reading）は出ない
      expect(c.textContent).toBe(kanaOf(c.dataset.id ?? ''));
      expect(c.textContent).toMatch(/^[ぁ-ゖー]+$/);
    }
    expect(choices().map((c) => c.dataset.id)).toContain(answerId());
    expect(root.querySelectorAll('.dot')).toHaveLength(5);
    expect(dotsOn()).toBe(0);
    expect(played()).toEqual(['/chiiku/voice/kore.wav']);
  });

  it('does nothing when the picture of a word question is touched', () => {
    const picture = root.querySelector('.prompt-picture');
    if (!picture) throw new Error('no picture');
    expect(picture.tagName).not.toBe('BUTTON');
    fire(picture, 'pointerdown');
    picture.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(dotsOn()).toBe(0);
    expect(played()).toHaveLength(1);
    expect(fake.audio.playToEnd).not.toHaveBeenCalled();
  });

  it('preloads the question voice, the answer voice, the names of the choices and the 2 sounds', () => {
    const urls = fake.audio.preload.mock.calls[0]?.[0] as string[];
    expect(urls).toContain('/chiiku/voice/kore.wav');
    expect(urls).toContain(`/chiiku/voice/ok-${answerId()}.wav`);
    for (const c of choices()) expect(urls).toContain(`/chiiku/voice/${c.dataset.id}.wav`);
    expect(urls).toContain('/chiiku/sfx/correct.wav');
    expect(urls).toContain('/chiiku/sfx/wrong.wav');
  });

  it('on the right choice: bounces, lights a dot, plays the sound then the voice, and moves on', async () => {
    const first = promptKey();
    const choice = answerChoice();
    if (!choice) throw new Error('no answer choice');
    const id = choice.dataset.id;
    fire(choice, 'pointerdown');
    expect(choice.classList.contains('bounce')).toBe(true);
    expect(dotsOn()).toBe(1);
    await fake.finish();
    expect(toEnd()).toEqual(['/chiiku/sfx/correct.wav', `/chiiku/voice/ok-${id}.wav`]);
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS - 1);
    expect(promptKey()).toBe(first);
    await vi.advanceTimersByTimeAsync(1);
    expect(promptKey()).not.toBe(first);
    expect(asks()).toHaveLength(2);
    expect(dotsOn()).toBe(1);
  });

  it('on a wrong choice: wiggles, reads the name of the chosen one, then plays the soft sound; nothing is removed', async () => {
    const wrong = wrongChoices()[0];
    if (!wrong) throw new Error('no wrong choice');
    fire(wrong, 'pointerdown');
    expect(wrong.classList.contains('wiggle')).toBe(true);
    expect(toEnd()).toEqual([`/chiiku/voice/${wrong.dataset.id}.wav`]);
    // 名前を読み終わるまで、やさしい音は鳴らない
    expect(played()).not.toContain('/chiiku/sfx/wrong.wav');
    await fake.finish();
    expect(played()).toContain('/chiiku/sfx/wrong.wav');
    expect(choices()).toHaveLength(3);
    expect(wrong.isConnected).toBe(true);
    expect(dotsOn()).toBe(0);
    const first = promptKey();
    await solveCurrent();
    expect(promptKey()).not.toBe(first);
  });

  it('does not play the soft sound when the reading of a wrong choice is cut by another touch', async () => {
    const [a, b] = wrongChoices();
    if (!a || !b) throw new Error('no wrong choices');
    fire(a, 'pointerdown');
    fire(b, 'pointerdown');
    await fake.finish();
    expect(toEnd()).toEqual([
      `/chiiku/voice/${a.dataset.id}.wav`,
      `/chiiku/voice/${b.dataset.id}.wav`,
    ]);
    expect(played().filter((u) => u === '/chiiku/sfx/wrong.wav')).toHaveLength(1);
  });

  it('answers only once when the right choice is touched again, or a wrong one after it', async () => {
    const first = promptKey();
    const right = answerChoice();
    const wrong = wrongChoices()[0];
    if (!right || !wrong) throw new Error('no choices');
    fire(right, 'pointerdown');
    fire(right, 'pointerdown');
    fire(wrong, 'pointerdown');
    right.click();
    wrong.click();
    expect(dotsOn()).toBe(1);
    expect(wrong.classList.contains('wiggle')).toBe(false);
    await fake.finish();
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS * 4);
    expect(toEnd()).toHaveLength(2);
    expect(promptKey()).not.toBe(first);
    expect(asks()).toHaveLength(2);
    expect(dotsOn()).toBe(1);
  });

  it('asks the word questions until 3 answers are right, then the picture question, the word question, ...', async () => {
    const kinds: string[] = [];
    for (let i = 0; i < ROUND_SIZE; i++) {
      kinds.push(isWordQuestion() ? 'word' : 'picture');
      await solveCurrent();
    }
    expect(WORD_QUESTIONS).toBe(3);
    expect(kinds).toEqual(['word', 'word', 'word', 'picture', 'word']);
    expect(root.querySelector('.round-end')).not.toBeNull();
  });

  it('asks a picture question with the word and 3 pictures, and never says the answer before a choice', async () => {
    for (let i = 0; i < WORD_QUESTIONS; i++) await solveCurrent();
    expect(isWordQuestion()).toBe(false);
    const word = root.querySelector('.prompt-word');
    expect(word?.textContent).toMatch(/^[ぁ-ゖー]+$/);
    expect(word?.tagName).not.toBe('BUTTON');
    expect(choices()).toHaveLength(3);
    for (const c of choices()) {
      expect(c.classList.contains('card')).toBe(true);
      expect(c.querySelector('img')?.getAttribute('src')).toBe(`/chiiku/img/${c.dataset.id}.webp`);
    }
    expect(choices().map((c) => c.dataset.id)).toContain(answerId());
    // 問題を出したときに鳴らした声は「この もじは どれ？」だけ。選ぶまでの間に、答えの名前の声は 1 つも増えない
    // （play で鳴らしたのは問題の声だけ。名前の声は playToEnd で鳴る）
    expect(played()[played().length - 1]).toBe('/chiiku/voice/moji.wav');
    const playedBefore = played().length;
    const toEndBefore = toEnd().length;
    await vi.advanceTimersByTimeAsync(5000);
    await flush();
    expect(played()).toHaveLength(playedBefore);
    expect(toEnd()).toHaveLength(toEndBefore);
    expect(played().every((u) => /\/voice\/(kore|moji)\.wav$/.test(u))).toBe(true);
  });

  it('does not switch to the picture questions because of wrong answers', async () => {
    for (let i = 0; i < 10; i++) {
      for (const c of wrongChoices()) fire(c, 'pointerdown');
    }
    expect(isWordQuestion()).toBe(true);
    await solveCurrent();
    expect(isWordQuestion()).toBe(true);
  });

  it('keeps taking turns across "continue", and starts again from the word questions after leaving', async () => {
    for (let i = 0; i < ROUND_SIZE; i++) await solveCurrent();
    root.querySelector<HTMLButtonElement>('.continue-button')?.click();
    const kinds: string[] = [];
    for (let i = 0; i < ROUND_SIZE; i++) {
      kinds.push(isWordQuestion() ? 'word' : 'picture');
      await solveCurrent();
    }
    expect(kinds).toEqual(['picture', 'word', 'picture', 'word', 'picture']);
    root.querySelector<HTMLButtonElement>('.quit-button')?.click();
    expect(onExit).toHaveBeenCalledTimes(1);
    start();
    expect(isWordQuestion()).toBe(true);
  });

  it('asks again with the replay button, but not while the answer is being praised', () => {
    const replay = root.querySelector('.replay');
    if (!replay) throw new Error('no replay button');
    fire(replay, 'pointerdown');
    expect(asks()).toHaveLength(2);
    const choice = answerChoice();
    if (!choice) throw new Error('no answer choice');
    fire(choice, 'pointerdown');
    fire(replay, 'pointerdown');
    expect(asks()).toHaveLength(2);
  });

  it('stops the sound and exits when the exit button is held during the voice; never moves on', async () => {
    const choice = answerChoice();
    if (!choice) throw new Error('no answer choice');
    const first = promptKey();
    fire(choice, 'pointerdown');
    await flush();
    fake.pending.shift()?.resolve(true);
    await flush();
    expect(fake.pending.map((p) => p.url)).toEqual([`/chiiku/voice/ok-${choice.dataset.id}.wav`]);
    const exit = root.querySelector('.exit-button');
    if (!exit) throw new Error('no exit button');
    fire(exit, 'pointerdown');
    await vi.advanceTimersByTimeAsync(1500);
    expect(fake.audio.stop).toHaveBeenCalled();
    expect(onExit).toHaveBeenCalledTimes(1);
    const before = asks().length;
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS * 10);
    await flush();
    expect(asks().length).toBe(before);
    expect(promptKey()).toBe(first);
  });

  it('moves on after the gap even when the sounds cannot be read, without showing an error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.audio.playToEnd.mockRejectedValue(new Error('HTTP 404'));
    const first = promptKey();
    const choice = answerChoice();
    if (!choice) throw new Error('no answer choice');
    fire(choice, 'pointerdown');
    await flush();
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS);
    expect(promptKey()).not.toBe(first);
    expect(root.textContent).not.toMatch(/読み込め|エラー|HTTP/);
    expect(console.error).toHaveBeenCalled();
  });

  it('keeps playing when the question voice, the name of a wrong choice and the soft sound cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.audio.play.mockRejectedValue(new Error('HTTP 404'));
    fake.audio.playToEnd.mockRejectedValue(new Error('HTTP 404'));
    const replay = root.querySelector('.replay');
    const wrong = wrongChoices()[0];
    if (!replay || !wrong) throw new Error('no buttons');
    fire(replay, 'pointerdown');
    fire(wrong, 'pointerdown');
    await flush();
    expect(console.error).toHaveBeenCalled();
    expect(root.textContent).not.toMatch(/読み込め|エラー|HTTP/);
    const first = promptKey();
    await solveCurrent();
    expect(promptKey()).not.toBe(first);
  });
});
