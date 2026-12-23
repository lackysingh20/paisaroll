import { revealEn } from '@/features/reveal/strings/en';

/** Every string value in a strings object, with its key path. */
function values(node: unknown, path: string): [string, string][] {
  if (typeof node === 'string') return [[path, node]];
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, child]) => values(child, `${path}.${key}`));
  }
  return [];
}

// copy-style.md §4 glossary: "plan, your monthly plan | Not: budget". Owner decision E5
// (conflict-log 107): "budget" in the reveal becomes "plan". Placeholders like {{budget}} are
// variable names, not shown words.
describe('reveal copy follows the glossary', () => {
  it('never shows the word "budget"', () => {
    const shown = values(revealEn, 'reveal').map(
      ([key, text]) => [key, text.replace(/\{\{\w+\}\}/g, '')] as const,
    );
    expect(shown.filter(([, text]) => /\bbudget\b/i.test(text))).toEqual([]);
  });
});
