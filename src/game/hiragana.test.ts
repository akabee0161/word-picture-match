import { describe, expect, it } from 'vitest';
import { checkKana, startKey } from './hiragana';
import { itemsOf, realItems } from './test-helpers';

describe('startKey', () => {
  it('takes off the voicing marks of the first letter', () => {
    expect(startKey('ぶた')).toBe('ふ');
    expect(startKey('ふぐ')).toBe('ふ');
    expect(startKey('ばなな')).toBe('は');
    expect(startKey('ぱん')).toBe('は');
    expect(startKey('ぞう')).toBe('そ');
  });

  it('keeps a letter without voicing marks as it is', () => {
    expect(startKey('きんぎょ')).toBe('き');
    expect(startKey('いぬ')).toBe('い');
    expect(startKey('ちょうちょ')).toBe('ち');
  });

  it('throws an error for a name that does not start with a hiragana', () => {
    expect(() => startKey('トマト')).toThrow(/トマト/);
    expect(() => startKey('abc')).toThrow(/abc/);
    expect(() => startKey('')).toThrow();
  });
});

describe('checkKana', () => {
  it('accepts the real items: every kana is hiragana only', () => {
    expect(() => checkKana(realItems())).not.toThrow();
  });

  it('names the picture whose kana has a katakana or another character', () => {
    expect(() => checkKana(itemsOf(['いぬ', 'トマト']))).toThrow(/トマト/);
    expect(() => checkKana(itemsOf(['いぬ', 'ねこ！']))).toThrow(/ねこ！/);
    expect(() => checkKana(itemsOf(['いぬ', '']))).toThrow();
  });

  it('accepts the long vowel mark and small letters', () => {
    expect(() => checkKana(itemsOf(['らーめん', 'すぱげってぃ', 'ちょうちょ']))).not.toThrow();
  });
});
