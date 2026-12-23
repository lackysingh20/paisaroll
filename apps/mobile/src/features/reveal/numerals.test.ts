import { homeEn } from '@/features/home/strings/en';
import { introEn } from '@/features/intro/strings/en';
import { revealEn } from '@/features/reveal/strings/en';

/** Every string value in a strings object, with its key path. */
function values(node: unknown, path: string): [string, string][] {
  if (typeof node === 'string') return [[path, node]];
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, child]) => values(child, `${path}.${key}`));
  }
  return [];
}

// copy-style.md §9.1 rule 6: numbers as numerals, including small ones ("3 quick steps").
// "one" is left out: "one missed day" and "one month's salary" are quoted in the docs.
const WORD_NUMBER = /\b(two|three|four|five|six|seven|eight|nine|ten)\b/i;

describe('copy-style §9.1 rule 6: numbers are numerals', () => {
  it.each([
    ['intro', introEn],
    ['home', homeEn],
    ['reveal', revealEn],
  ])('%s strings write numbers as numerals', (name, strings) => {
    expect(values(strings, name).filter(([, text]) => WORD_NUMBER.test(text))).toEqual([]);
  });
});
