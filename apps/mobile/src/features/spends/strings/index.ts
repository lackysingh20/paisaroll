import { registerStrings } from '@/core/i18n';

import { spendsEn } from './en';

export const SPENDS = 'spends';

registerStrings(SPENDS, { en: spendsEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    spends: typeof spendsEn;
  }
}
