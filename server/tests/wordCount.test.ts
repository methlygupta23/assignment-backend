import { describe, it, expect } from 'vitest';
import { countWords, normalizeWhitespace } from '../src/utils/wordCount';

describe('wordCount utility', () => {
  it('returns 0 for empty or whitespace-only strings', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \n\t  ')).toBe(0);
  });

  it('counts single and multiple whitespace-delimited words', () => {
    expect(countWords('hello')).toBe(1);
    expect(countWords('  hello   world\nfrom\tlexicon  ')).toBe(4);
  });

  it('matches exact boundaries for 150 and 250 words', () => {
    const makeWords = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
    expect(countWords(makeWords(149))).toBe(149);
    expect(countWords(makeWords(150))).toBe(150);
    expect(countWords(makeWords(250))).toBe(250);
    expect(countWords(makeWords(251))).toBe(251);
  });

  it('collapses internal whitespace cleanly', () => {
    expect(normalizeWhitespace('  one\n\n two\t\tthree  ')).toBe('one two three');
  });
});
