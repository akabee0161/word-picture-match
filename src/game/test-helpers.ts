// テストだけで使う道具。ゲーム本体からは読まない。

import { existsSync, readFileSync } from 'node:fs';
import { type Item, type ItemsFile, parseItems } from '../common/assets';

const REAL_PATH = 'public/chiiku/items.json';

/** 素材（public/chiiku/）の実物の一覧。素材を入れ忘れたら、どのファイルが無いかを示して止まる */
export function realItems(): ItemsFile {
  if (!existsSync(REAL_PATH)) {
    throw new Error(
      `${REAL_PATH} が無い。ankardo の scripts/copy-assets.sh chiiku . --no-cry で入れる`,
    );
  }
  return parseItems(JSON.parse(readFileSync(REAL_PATH, 'utf-8')));
}

/** 名前（ひらがな）だけを指定して絵を作る。ID は kana、種類は 'x' */
export function itemsOf(kanas: string[]): ItemsFile {
  const items: Item[] = kanas.map((kana) => ({
    id: kana,
    category: 'x',
    label: kana,
    kana,
    reading: kana,
  }));
  return { categories: [{ key: 'x', label: 'x' }], items };
}

/** 種から同じ並びを返す乱数（mulberry32）。0 以上 1 未満 */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
