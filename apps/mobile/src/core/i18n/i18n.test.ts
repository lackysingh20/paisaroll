import { i18n, pickLanguage, registerStrings } from '.';
import { shellEn } from '../strings/en';
import '../strings';

describe('i18n', () => {
  it('uses the phone language when supported, English otherwise', () => {
    expect(pickLanguage([{ languageCode: 'en' }])).toBe('en');
    expect(pickLanguage([{ languageCode: 'hi' }])).toBe('en'); // Hindi isn't shipped yet (D10)
    expect(pickLanguage([{ languageCode: null }])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });

  it('registers a feature namespace and resolves its keys', () => {
    registerStrings('example', { en: { greeting: { morning: 'Good morning, {{name}}' } } });
    expect(i18n.t('greeting.morning', { ns: 'example', name: 'Asha' })).toBe('Good morning, Asha');
  });

  it('shell strings are registered and every one is non-empty', () => {
    const walk = (table: object, prefix = ''): string[] =>
      Object.entries(table).flatMap(([k, v]) =>
        typeof v === 'string' ? [`${prefix}${k}`] : walk(v, `${prefix}${k}.`),
      );
    const keys = walk(shellEn);
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) {
      const value: unknown = i18n.getResource('en', 'shell', key);
      expect(typeof value).toBe('string');
      expect((value as string).trim()).not.toBe('');
    }
  });

  it('never shows a score or numeric level in shell copy', () => {
    expect(JSON.stringify(shellEn)).not.toMatch(/\b\d+\s*\/\s*\d+\b|score|rank/i);
  });
});
