import { registerStrings } from '@/core/i18n';

import { introEn } from './en';

export const INTRO = 'intro';

registerStrings(INTRO, { en: introEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    intro: typeof introEn;
  }
}
