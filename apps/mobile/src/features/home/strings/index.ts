import { registerStrings } from '@/core/i18n';

import { homeEn } from './en';

export const HOME = 'home';

registerStrings(HOME, { en: homeEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    home: typeof homeEn;
  }
}
