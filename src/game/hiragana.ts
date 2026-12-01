// ひらがなの扱い。字を出すゲームなので、画面の字は items.json の kana（ひらがなだけ）を使う。
// label・reading にはカタカナ（トマト・バナナ・パン・スパゲッティ）が混じるため、使わない。

import type { ItemsFile } from '../common/assets';

const HIRAGANA = /^[ぁ-ゖ]/;
const HIRAGANA_ONLY = /^[ぁ-ゖー]+$/;
const VOICING_MARKS = /[゙゚]/g;

/**
 * 最初の字を、濁点・半濁点を取って返す（ぶ→ふ、ぱ→は）。濁点だけが違う字は、4 歳には見分けにくいので、
 * 選択肢の最初の字を比べるときに同じ字として扱う。ひらがな以外が最初に来たら Error
 */
export function startKey(kana: string): string {
  const first = [...kana][0];
  if (first === undefined || !HIRAGANA.test(first)) {
    throw new Error(`最初の字がひらがなでない: 「${kana}」`);
  }
  return first.normalize('NFD').replace(VOICING_MARKS, '').normalize('NFC');
}

/** kana がひらがな（と長音「ー」）だけでない絵があれば、その id を示す Error を投げる */
export function checkKana(file: ItemsFile): void {
  for (const item of file.items) {
    if (!HIRAGANA_ONLY.test(item.kana)) {
      throw new Error(`kana がひらがなだけでない絵: ${item.id}（「${item.kana}」）`);
    }
  }
}
