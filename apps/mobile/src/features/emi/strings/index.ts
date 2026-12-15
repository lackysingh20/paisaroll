import { registerStrings } from '@/core/i18n';

import { emiEn } from './en';

export const EMI = 'emi';

registerStrings(EMI, { en: emiEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    emi: typeof emiEn;
  }
}
