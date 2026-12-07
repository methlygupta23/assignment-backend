import { describe, it, expect, vi } from 'vitest';
import { enforceWordLimit, stripMarkdownArtifacts } from '../src/utils/enforceWordLimit';
import { countWords } from '../src/utils/wordCount';
import { ApiError } from '../src/utils/ApiError';

function generateWords(count: number, prefix = 'word'): string {
  return Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`).join(' ');
}

describe('enforceWordLimit', () => {
  it('returns text unchanged when word count is 99 or 100', async () => {
    const w99 = generateWords(99);
    const res99 = await enforceWordLimit(w99);
    expect(res99.wordCount).toBe(99);
    expect(res99.retried).toBe(false);
    expect(res99.truncated).toBe(false);
    expect(res99.text).toBe(w99);

    const w100 = generateWords(100);
    const res100 = await enforceWordLimit(w100);
    expect(res100.wordCount).toBe(100);
    expect(res100.retried).toBe(false);
    expect(res100.truncated).toBe(false);
  });

  it('retries once when over 100 words and accepts compliant rewrite', async () => {
    const w101 = generateWords(101);
    const retryRewrite = vi.fn().mockResolvedValue(generateWords(78, 'short'));

    const res = await enforceWordLimit(w101, { retryRewrite });
    expect(retryRewrite).toHaveBeenCalledTimes(1);
    expect(res.wordCount).toBe(78);
    expect(res.retried).toBe(true);
    expect(res.truncated).toBe(false);
  });

  it('hard-truncates at 100 words with ellipsis when no punctuation and over limit', async () => {
    const w500 = generateWords(500);
    const retryRewrite = vi.fn().mockResolvedValue(generateWords(130, 'stilllong'));

    const res = await enforceWordLimit(w500, { retryRewrite });
    expect(retryRewrite).toHaveBeenCalledTimes(1);
    expect(res.wordCount).toBe(100);
    expect(res.truncated).toBe(true);
    expect(res.text.endsWith('…')).toBe(true);
  });

  it('hard-truncates 101 words without retryFn to at most 100 words', async () => {
    const w101 = generateWords(101);
    const res = await enforceWordLimit(w101);
    expect(res.wordCount).toBe(100);
    expect(res.truncated).toBe(true);
    expect(res.text.endsWith('…')).toBe(true);
  });

  it('truncates at last full sentence when >= 60% of limit is preserved', async () => {
    const sentence1 = `${generateWords(72, 'alpha')}.`;
    const sentence2 = `${generateWords(50, 'beta')}.`;
    const res = await enforceWordLimit(`${sentence1} ${sentence2}`);

    expect(res.wordCount).toBe(72);
    expect(res.truncated).toBe(true);
    expect(res.text).toBe(sentence1);
    expect(res.text.endsWith('.')).toBe(true);
  });

  it('falls back to 100-word cut when last sentence is shorter than 60% threshold', async () => {
    const sentence1 = `${generateWords(30, 'short')}.`;
    const sentence2 = `${generateWords(90, 'long')}.`;
    const res = await enforceWordLimit(`${sentence1} ${sentence2}`);

    expect(res.wordCount).toBe(100);
    expect(res.truncated).toBe(true);
    expect(res.text.endsWith('…')).toBe(true);
  });

  it('strips markdown formatting artifacts before counting', async () => {
    const markdown = `# Combined Summary\n- **Themes:** Clarity and [focus](https://example.com).\n> _Tone_ stays measured with \`precision\`.`;
    const cleaned = stripMarkdownArtifacts(markdown);
    expect(cleaned).toBe('Combined Summary Themes: Clarity and focus. Tone stays measured with precision.');

    const res = await enforceWordLimit(markdown);
    expect(res.wordCount).toBe(countWords(cleaned));
    expect(res.text).toBe(cleaned);
  });

  it('throws 502 ApiError on empty or whitespace-only model reply', async () => {
    await expect(enforceWordLimit('   \n  ')).rejects.toBeInstanceOf(ApiError);
    await expect(enforceWordLimit('**  **')).rejects.toMatchObject({ statusCode: 502 });
  });
});
