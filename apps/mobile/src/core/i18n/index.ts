import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

/**
 * Languages with a full string set. English (with the Hinglish voice) in V1; Hindi is added by
 * shipping `hi` tables for every namespace (Plan D10).
 */
export const supportedLanguages = ['en'] as const;
export type Language = (typeof supportedLanguages)[number];

/** A namespace's strings: nested keys, string leaves. */
export interface StringTable {
  readonly [key: string]: string | StringTable;
}

/** Same keys as the English table, any translated text. Used to type a Hindi table. */
export type Translation<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : Translation<T[K]>;
};

/** The phone's first language if we support it, else English. */
export function pickLanguage(
  locales: readonly { languageCode: string | null }[] = getLocales(),
): Language {
  const code = locales[0]?.languageCode;
  return (supportedLanguages as readonly string[]).includes(code ?? '') ? (code as Language) : 'en';
}

export const i18n = createInstance();

void i18n.use(initReactI18next).init({
  lng: pickLanguage(),
  fallbackLng: 'en',
  supportedLngs: [...supportedLanguages],
  resources: {},
  initAsync: false,
  // React already escapes text.
  interpolation: { escapeValue: false },
  returnNull: false,
});

/**
 * Registers one namespace. Each feature calls this once, from its own `strings/index.ts`
 * (see apps/mobile/README.md, "Strings"). Returns the English table.
 */
export function registerStrings<T extends StringTable>(
  namespace: string,
  tables: { en: T } & Partial<Record<Exclude<Language, 'en'>, Translation<T>>>,
): T {
  for (const [language, table] of Object.entries(tables)) {
    i18n.addResourceBundle(language, namespace, table, true, true);
  }
  return tables.en;
}
