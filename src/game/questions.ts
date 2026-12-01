// 1 回分（5 問）の問題を作る。どの問も、答えを含む 3 つの絵（字を選ぶ問題では、その名前の字）。
//  - 字を選ぶ問題（word）: 絵を 1 つ出し、ひらがなの名前 3 つから選ぶ
//  - 絵を選ぶ問題（picture）: ひらがなの名前を 1 つ出し、3 枚の絵から選ぶ
// 3 つの最初の字は、濁点・半濁点を取って比べて、全部違う。5 問の答えは全部別。
// 続けて遊ぶときの重複は避けない（記録を残さないため）。

import type { Item, ItemsFile } from '../common/assets';
import { ROUND_SIZE } from '../common/progress';
import { checkKana, startKey } from './hiragana';

export const CHOICES = 3;
/** 1 回遊ぶ間、この数だけ正解するまでは、字を選ぶ問題だけ */
export const WORD_QUESTIONS = 3;

export type QuestionKind = 'word' | 'picture';

export type Question = {
  kind: QuestionKind;
  answer: Item;
  /** answer を含む CHOICES 個。並びは混ぜてある */
  choices: Item[];
};

/** 取り直しの上限。21 種類では 1 回で必ずそろうが、偏った一覧で止まらないようにする */
const MAX_TRIES = 100;

/** それまでの正解の数から、その問題の種類。WORD_QUESTIONS 個までは字を選ぶ問題。そのあとは絵を選ぶ問題から交互 */
export function kindFor(solved: number): QuestionKind {
  if (solved < WORD_QUESTIONS) return 'word';
  return (solved - WORD_QUESTIONS) % 2 === 0 ? 'picture' : 'word';
}

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * solvedBefore 個正解したあとの 1 回分（ROUND_SIZE 問）。i 問目の種類は kindFor(solvedBefore + i)。
 * 足りないときは、何が足りないかを示す Error を投げる
 */
export function buildQuestions(
  file: ItemsFile,
  solvedBefore: number,
  random: () => number = Math.random,
): Question[] {
  if (!Number.isInteger(solvedBefore) || solvedBefore < 0) {
    throw new Error(`solvedBefore は 0 以上の整数にする（${solvedBefore}）`);
  }
  checkKana(file);
  if (file.items.length < ROUND_SIZE) {
    throw new Error(
      `問題を作れない: 答えを ${ROUND_SIZE} 問とも別にするには、絵が ${ROUND_SIZE} 個未満（${file.items.length} 個）`,
    );
  }
  const keys = new Set(file.items.map((item) => startKey(item.kana)));
  if (keys.size < CHOICES) {
    throw new Error(
      `問題を作れない: 最初の字（濁点・半濁点を取って）が違う絵が ${CHOICES} 種類に足りない（${keys.size} 種類）`,
    );
  }

  let reason = '';
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const result = tryBuild(file, solvedBefore, random);
    if (typeof result !== 'string') return result;
    reason = result;
  }
  throw new Error(`問題を作れない（${MAX_TRIES} 回試した）: ${reason}`);
}

/** そろえば問題の並び、そろわなければ何が足りないかの文を返す */
function tryBuild(
  file: ItemsFile,
  solvedBefore: number,
  random: () => number,
): Question[] | string {
  const used = new Set<string>();
  const questions: Question[] = [];

  for (let i = 0; i < ROUND_SIZE; i++) {
    const answer = shuffle(file.items, random).find((item) => !used.has(item.id));
    if (!answer) return `${i + 1} 問目の答えにできる絵が残っていない`;
    used.add(answer.id);

    const taken = new Set([startKey(answer.kana)]);
    const choices = [answer];
    for (const item of shuffle(file.items, random)) {
      if (choices.length === CHOICES) break;
      const key = startKey(item.kana);
      if (taken.has(key)) continue;
      taken.add(key);
      choices.push(item);
    }
    if (choices.length < CHOICES) {
      return `${answer.id} と最初の字が違う絵が、${CHOICES} 個にするには足りない`;
    }
    questions.push({ kind: kindFor(solvedBefore + i), answer, choices: shuffle(choices, random) });
  }
  return questions;
}
