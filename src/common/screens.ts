import { createHelp } from './help';

// タイトル画面。知育ゲームで共通。ゲームごとの決まりを入れない。
// 字が読めない子ども向けなので、ボタンは絵（▶）だけ。字は親のための題とクレジットだけ。

/** クレジットの 1 行。href があれば、その行の字をリンクにする（詳細クレジットのページへ。新しいタブで開く） */
export type CreditLine = string | { text: string; href: string };

export type TitleOptions = {
  title: string;
  /** タイトル画面の下に小さく出すクレジット（1 行ずつ） */
  credits: CreditLine[];
  /** 最初のタッチの中で、onStart の前に呼ぶ（音の解禁など）。ここで失敗しても、はじめる */
  unlock?: () => unknown;
  onStart: () => void;
};

export function showTitle(root: HTMLElement, opts: TitleOptions): void {
  root.replaceChildren();

  const screen = document.createElement('main');
  screen.className = 'title-screen';

  const heading = document.createElement('h1');
  heading.className = 'title-name';
  heading.textContent = opts.title;

  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'start-button';
  start.setAttribute('aria-label', 'はじめる');
  start.textContent = '▶';

  const credits = document.createElement('div');
  credits.className = 'credits';
  for (const line of opts.credits) {
    const p = document.createElement('p');
    if (typeof line === 'string') {
      p.textContent = line;
    } else {
      const a = document.createElement('a');
      a.href = line.href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = line.text;
      p.append(a);
    }
    credits.append(p);
  }

  let started = false;
  // 触れて指を離した瞬間（pointerup）と click の、早い方で始める。指をすべらせて触っても、click を待たずに始まる。
  // pointerdown では受けない: iOS Safari は、触れた瞬間では音の解禁（unlock）を許さず、指を離したときから許す
  const begin = () => {
    if (started) return;
    started = true;
    // unlock は必ず、このタッチの処理の中（await の前）で呼ぶ
    try {
      const result = opts.unlock?.();
      if (result instanceof Promise) result.catch(() => {});
    } catch {
      // 音が使えなくても、遊びは始められる
    }
    opts.onStart();
  };
  start.addEventListener('pointerup', (e) => {
    // PC の右クリック・中クリックでは始めない
    if (e.button > 0) return;
    begin();
  });
  start.addEventListener('click', begin);

  screen.append(heading, start, credits, createHelp());
  root.append(screen);
}
