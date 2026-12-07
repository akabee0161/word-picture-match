// ゲームを終えるボタン（⏏）。長押しで押し、タイトル画面に戻る（子どもが間違えて出ないように）。
// 知育ゲームで共通。ゲームごとの決まりを入れない。

import { WATCH_MS, attachLongPress } from './long-press';

export const EXIT_HOLD_MS = 1500;

/**
 * 画面を描き直しても同じボタンを使い回せる（長押しの途中で消えないように）。
 * 見た目は common.css の .exit-button。置き場所（左上）もそこで決める。
 */
export function createExitButton(onExit: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'exit-button';
  button.setAttribute('aria-label', 'おわる（ながおし）');
  button.textContent = '⏏';
  // 押している間に画面が替わった（ボタンが外れた）ときは終えない。替わった先の画面を、後からタイトルへ戻さないように
  const exitIfShown = () => {
    if (button.isConnected) onExit();
  };
  // 押している間にボタンが外れたら、その押下は取り消す（区切りの画面などの後、同じボタンが戻っても終えない）
  attachLongPress(button, EXIT_HOLD_MS, exitIfShown, () => button.isConnected);

  // キーボード: Enter・スペースを EXIT_HOLD_MS 押し続けたら終える。押し始めたキーを離す・フォーカスが外れると取り消す
  // （Shift など、ほかのキーを離しても取り消さない）
  let keyTimer: ReturnType<typeof setTimeout> | undefined;
  let heldKey: string | undefined;
  let keyWatcher: ReturnType<typeof setInterval> | undefined;
  const cancelKey = () => {
    clearTimeout(keyTimer);
    clearInterval(keyWatcher);
    keyTimer = undefined;
    keyWatcher = undefined;
    heldKey = undefined;
    document.removeEventListener('keyup', keyUp);
  };
  // 押している間に画面が替わると、フォーカスが外れて keyup はボタンに届かない。document で受ける
  // （ボタンの keyup も document まで上がってくる）
  function keyUp(ev: KeyboardEvent) {
    if (ev.key === heldKey) cancelKey();
  }
  button.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    if (ev.repeat || keyTimer !== undefined) return;
    heldKey = ev.key;
    document.addEventListener('keyup', keyUp);
    keyWatcher = setInterval(() => {
      if (!button.isConnected) cancelKey();
    }, WATCH_MS);
    keyTimer = setTimeout(() => {
      cancelKey();
      exitIfShown();
    }, EXIT_HOLD_MS);
  });
  button.addEventListener('blur', cancelKey);
  return button;
}
