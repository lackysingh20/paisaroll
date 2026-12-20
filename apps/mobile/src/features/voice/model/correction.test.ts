import { correctionPhrase } from './correction';

describe('correctionPhrase (consents.md §4.4)', () => {
  it('keeps the words, lower-case', () => {
    expect(correctionPhrase('Auto')).toBe('auto');
    expect(correctionPhrase('  Chai   Sutta ')).toBe('chai sutta');
  });

  it('drops digits, phone numbers, UPI ids and emails', () => {
    expect(correctionPhrase('rent 9876543210 ramesh@okicici')).toBe('rent');
    expect(correctionPhrase('gift a@b.com flat 4b')).toBe('gift flat');
    expect(correctionPhrase('₹250 lunch')).toBe('lunch');
  });

  it('is null when nothing is left, and at most 60 characters', () => {
    expect(correctionPhrase('98765 43210')).toBeNull();
    expect(correctionPhrase('')).toBeNull();
    expect(correctionPhrase('a'.repeat(80))).toHaveLength(60);
  });
});
