// もじとえの遊び。絵とひらがなの名前を合わせる。
//  - 字を選ぶ問題: 絵を出し「これは なに？」と聞く。ひらがなの名前 3 つから選ぶ
//  - 絵を選ぶ問題: 字を出し「この もじは どれ？」と聞く。3 枚の絵から選ぶ（答えの名前は、選ぶまで声で言わない）
// 最初は字を選ぶ問題だけ。正解が WORD_QUESTIONS になったら、絵を選ぶ問題と交互に出す（questions.ts）。
// 正解: 選んだものがはね、点が 1 つ灯り、正解の音 → 「そう、〇〇！」。鳴り終わって NEXT_GAP_MS 後に次の問題。
// 不正解: 選んだものが少し揺れ、選んだ名前を読み上げてから、やさしい音。消さない（消すと、当てずっぽうで選べてしまう）。

import { attachActivate } from '../common/activate';
import { type Item, type ItemsFile, assetUrl } from '../common/assets';
import type { AudioPlayer } from '../common/audio';
import { WIGGLE_MS, createBouncer } from '../common/bounce';
import { createExitButton } from '../common/exit-button';
import { playCorrect, playWrong } from '../common/feedback';
import { createHelp } from '../common/help';
import { ROUND_SIZE, createProgressDots } from '../common/progress';
import { showRoundEnd } from '../common/round-end';
import { type Question, buildQuestions } from './questions';

export type GameDeps = {
  file: ItemsFile;
  audio: AudioPlayer;
  /** ゲームを終えるとき（⏏ の長押し・区切りの画面の「やめる」）。タイトル画面に戻る */
  onExit: () => void;
  /** 問題の並びを決める乱数（テスト用。既定は Math.random） */
  random?: () => number;
};

/** 正解の声が鳴り終わってから、次の問題を出すまでの間 */
export const NEXT_GAP_MS = 500;

const askUrl = (question: Question) =>
  assetUrl(question.kind === 'word' ? 'voice/kore.wav' : 'voice/moji.wav');
const nameUrl = (id: string) => assetUrl(`voice/${id}.wav`);

function pictureEl(id: string): HTMLImageElement {
  const img = document.createElement('img');
  img.src = assetUrl(`img/${id}.webp`);
  img.alt = '';
  img.draggable = false;
  return img;
}

export function startGame(root: HTMLElement, deps: GameDeps): void {
  const { file, audio, onExit } = deps;
  const random = deps.random ?? Math.random;

  const bouncer = createBouncer();
  const wiggler = createBouncer('wiggle', WIGGLE_MS);

  let questions: Question[] = [];
  let index = 0;
  let solved = 0;
  // この遊びの間に正解した数（つづけても続く。タイトル画面に戻ると、startGame を呼び直すので 0 に戻る。記録は残さない）
  let solvedTotal = 0;
  // 正解を受け付けた後、次の問題を出すまで、選ぶ絵・字と 🔊 を受け付けない（連打・両方押しで二重に進まないように）
  let locked = false;
  // 問題を出し直す・終えるたびに増やす。古い問題の続き（声の後の待ち・読み上げの後のやさしい音）が、後から動かないように
  let turn = 0;
  let nextTimer: ReturnType<typeof setTimeout> | undefined;

  const ask = () => {
    const question = questions[index];
    if (!question) return;
    // 声が読み込めなくても、遊びは続ける（前の声は audio.play が止める）
    audio.play(askUrl(question)).catch((error: unknown) => {
      console.error(error);
    });
  };

  const stopAll = () => {
    turn++;
    clearTimeout(nextTimer);
    bouncer.clear();
    wiggler.clear();
  };

  // ⏏・？・🔊・点の並びは、問題を描き直しても同じものを使う（長押しの途中や、開いた説明が消えないように）
  const exit = createExitButton(() => {
    stopAll();
    audio.stop();
    onExit();
  });
  const help = createHelp();

  const replay = document.createElement('button');
  replay.type = 'button';
  replay.className = 'replay';
  replay.setAttribute('aria-label', 'もういちど きく');
  replay.textContent = '🔊';
  attachActivate(replay, () => {
    if (!locked) ask();
  });

  const dots = createProgressDots(ROUND_SIZE);
  const top = document.createElement('div');
  top.className = 'play-top';
  const stage = document.createElement('div');
  stage.className = 'stage';
  const bottom = document.createElement('div');
  bottom.className = 'play-bottom';
  bottom.append(dots.el);

  const screen = document.createElement('main');
  screen.className = 'play-screen';
  screen.append(exit, help, top, stage, bottom);

  const next = () => {
    index++;
    if (index < questions.length) {
      render();
      return;
    }
    stopAll();
    // 正解の後の待ちの間に「？」を開いていたら、画面が替わる前に閉じる（「つづける」で戻ったとき開いたまま出ないように）
    help.closeIfOpen();
    showRoundEnd(root, {
      total: ROUND_SIZE,
      audio,
      onContinue: startRound,
      // 「もういっかい やる？」の途中で押しても、タイトル画面に声が残らないように止める
      onQuit: () => {
        audio.stop();
        onExit();
      },
    });
  };

  const choose = (question: Question, item: Item, el: HTMLElement) => {
    if (locked) return;
    const mine = turn;
    if (item !== question.answer) {
      // 入力は止めない（すぐ選び直せる）。点も、正解の数も変えない。選んだ名前を読み上げてから、やさしい音を鳴らす。
      // 読み上げが別の音で切られた（false）ときは、やさしい音を鳴らさない
      wiggler.bounce(el);
      audio
        .playToEnd(nameUrl(item.id))
        .then((done) => {
          if (done && mine === turn) playWrong(audio);
        })
        .catch((error: unknown) => {
          console.error(error);
          if (mine === turn) playWrong(audio);
        });
      return;
    }
    locked = true;
    bouncer.bounce(el);
    solved++;
    solvedTotal++;
    dots.set(solved);
    void playCorrect(audio, assetUrl(`voice/ok-${item.id}.wav`)).then((completed) => {
      // false は ⏏ などで切られた印。終えた後・描き直した後は、次へ進まない
      if (!completed || mine !== turn) return;
      nextTimer = setTimeout(next, NEXT_GAP_MS);
    });
  };

  /** 字を選ぶ問題: 左に絵（押せない）、右にひらがなのボタンを縦に 3 つ */
  const wordQuestion = (question: Question) => {
    const prompt = document.createElement('div');
    prompt.className = 'prompt';
    const picture = document.createElement('div');
    picture.className = 'prompt-picture';
    picture.setAttribute('role', 'img');
    picture.setAttribute('aria-label', question.answer.label);
    picture.append(pictureEl(question.answer.id));
    prompt.append(picture);

    const words = document.createElement('div');
    words.className = 'choices words';
    const buttons = question.choices.map((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'choice word';
      button.dataset.id = item.id;
      // 字は kana（ひらがなだけ）。label・reading にはカタカナが混じる
      button.textContent = item.kana;
      attachActivate(button, () => choose(question, item, button));
      return button;
    });
    words.append(...buttons);
    top.replaceChildren(replay);
    return { nodes: [prompt, words], buttons };
  };

  /** 絵を選ぶ問題: 上に字（押せない）、下に絵を横 1 列で 3 枚 */
  const pictureQuestion = (question: Question) => {
    const word = document.createElement('div');
    word.className = 'prompt-word';
    word.textContent = question.answer.kana;

    const cards = document.createElement('div');
    cards.className = 'choices cards';
    const buttons = question.choices.map((item) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'choice card';
      card.dataset.id = item.id;
      card.setAttribute('aria-label', item.label);
      card.append(pictureEl(item.id));
      attachActivate(card, () => choose(question, item, card));
      return card;
    });
    cards.append(...buttons);
    top.replaceChildren(replay, word);
    return { nodes: [cards], buttons };
  };

  function render() {
    stopAll();
    locked = false;
    const question = questions[index];
    if (!question) return;

    audio.preload([
      askUrl(question),
      assetUrl(`voice/ok-${question.answer.id}.wav`),
      ...question.choices.map((item) => nameUrl(item.id)),
      assetUrl('sfx/correct.wav'),
      assetUrl('sfx/wrong.wav'),
    ]);

    screen.dataset.kind = question.kind;
    const built = question.kind === 'word' ? wordQuestion(question) : pictureQuestion(question);
    // キーボードで選んでいたら、新しい選択肢へフォーカスを移す（消えたものと一緒に外れないように）。
    // 「？」など、ほかの場所にあるフォーカスは動かさない
    const focusWasOnChoice = stage.contains(document.activeElement);
    stage.replaceChildren(...built.nodes);
    if (focusWasOnChoice) built.buttons[0]?.focus();
    ask();
  }

  function startRound() {
    // solvedTotal 個正解したあとの 1 回分（字を選ぶ問題だけの間か、交互か）
    questions = buildQuestions(file, solvedTotal, random);
    index = 0;
    solved = 0;
    dots.set(0);
    root.replaceChildren(screen);
    render();
  }

  startRound();
}
