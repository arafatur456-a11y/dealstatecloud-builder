import { describe, expect, it } from 'vitest';
import { formatProblems, messageKeys, problem, type Problem } from '../src/index';

const arabic = /[\u0600-\u06FF]/;

describe('bilingual messages', () => {
  it('has an English and an Arabic text for every message', () => {
    for (const key of messageKeys()) {
      const params = {
        value: 'x',
        page: 'home',
        type: 'hero',
        form: 'f',
        id: 'i',
        collection: 'c',
        unit: 'u',
        total: 90,
        language: 'ar',
        expected: 'a',
        actual: 'b',
        message: { en: 'e', ar: 'ع' },
      };
      const { message } = problem(key, ['a'], params);
      expect(message.en.trim(), key).not.toBe('');
      expect(message.ar, key).toMatch(arabic);
      expect(message.en, key).not.toMatch(arabic);
    }
  });

  it('formats problems in the chosen language', () => {
    const problems: Problem[] = [problem('dsb.phone', ['brand', 'contact', 'phone'])];
    expect(formatProblems(problems, 'en')[0]).toMatch(/^brand\.contact\.phone: Enter the number/);
    expect(formatProblems(problems, 'ar')[0]).toMatch(arabic);
  });
});
