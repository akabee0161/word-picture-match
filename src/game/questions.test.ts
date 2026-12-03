import { describe, expect, it } from 'vitest';
import { ROUND_SIZE } from '../common/progress';
import { startKey } from './hiragana';
import { CHOICES, WORD_QUESTIONS, buildQuestions, kindFor } from './questions';
import { itemsOf, realItems, seeded } from './test-helpers';

const FILE = realItems();
const SEEDS = Array.from({ length: 200 }, (_, i) => i);
const SOLVED = [0, 1, 3, 4, 10];

describe('kindFor', () => {
  it('asks word questions until WORD_QUESTIONS are solved, then picture and word questions in turn', () => {
    expect(WORD_QUESTIONS).toBe(3);
    expect([0, 1, 2].map(kindFor)).toEqual(['word', 'word', 'word']);
    expect([3, 4, 5, 6, 7].map(kindFor)).toEqual(['picture', 'word', 'picture', 'word', 'picture']);
  });
});

describe('buildQuestions', () => {
  it('makes 5 questions of 3 different pictures, one of them the answer', () => {
    for (const seed of SEEDS) {
      for (const solved of SOLVED) {
        const questions = buildQuestions(FILE, solved, seeded(seed));
        expect(questions).toHaveLength(ROUND_SIZE);
        for (const q of questions) {
          expect(q.choices).toHaveLength(CHOICES);
          expect(new Set(q.choices.map((c) => c.id)).size).toBe(CHOICES);
          expect(q.choices).toContain(q.answer);
        }
      }
    }
  });

  it('gives the 3 choices different start keys, with the voicing marks taken off', () => {
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, 0, seeded(seed))) {
        const keys = q.choices.map((c) => startKey(c.kana));
        expect(new Set(keys).size, q.choices.map((c) => c.kana).join(',')).toBe(CHOICES);
      }
    }
  });

  it('never puts ぶた and ふぐ, or ばなな and ぱん, in the same question', () => {
    const pairs = [
      ['pig', 'pufferfish'],
      ['banana', 'bread'],
    ];
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, 0, seeded(seed))) {
        const ids = q.choices.map((c) => c.id);
        for (const [a, b] of pairs) {
          expect(ids.includes(a as string) && ids.includes(b as string)).toBe(false);
        }
      }
    }
  });

  it('uses 5 different answers', () => {
    for (const seed of SEEDS) {
      for (const solved of SOLVED) {
        const questions = buildQuestions(FILE, solved, seeded(seed));
        expect(new Set(questions.map((q) => q.answer.id)).size).toBe(ROUND_SIZE);
      }
    }
  });

  it('follows kindFor(solvedBefore + i)', () => {
    for (const solved of SOLVED) {
      const kinds = buildQuestions(FILE, solved, seeded(1)).map((q) => q.kind);
      expect(kinds).toEqual(Array.from({ length: ROUND_SIZE }, (_, i) => kindFor(solved + i)));
    }
  });

  it('puts the answer in every position 0-2, for each kind of question', () => {
    const seen = { word: new Set<number>(), picture: new Set<number>() };
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, 1, seeded(seed))) {
        seen[q.kind].add(q.choices.indexOf(q.answer));
      }
    }
    expect([...seen.word].sort()).toEqual([0, 1, 2]);
    expect([...seen.picture].sort()).toEqual([0, 1, 2]);
  });

  it('uses Math.random when no random function is given', () => {
    expect(buildQuestions(FILE, 0)).toHaveLength(ROUND_SIZE);
  });

  it('throws an error naming what is missing', () => {
    // 最初の字（濁点を取って）が違う絵が 3 種類に足りない（ぶ・ふ、ば・は だけ）
    expect(() =>
      buildQuestions(itemsOf(['ぶた', 'ふぐ', 'ばなな', 'ぱん', 'はし', 'ぶし']), 0),
    ).toThrow(/最初の字/);
    // 絵が 5 個未満
    expect(() => buildQuestions(itemsOf(['いぬ', 'ねこ', 'うし', 'とら']), 0)).toThrow(/絵が 5/);
    // solvedBefore が負・整数でない
    expect(() => buildQuestions(FILE, -1)).toThrow(/solvedBefore/);
    expect(() => buildQuestions(FILE, 1.5)).toThrow(/solvedBefore/);
    // ひらがな以外が混じる
    expect(() => buildQuestions(itemsOf(['いぬ', 'ねこ', 'うし', 'とら', 'トマト']), 0)).toThrow(
      /トマト/,
    );
  });
});
