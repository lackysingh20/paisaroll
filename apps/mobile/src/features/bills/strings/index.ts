import { registerStrings } from '@/core/i18n';

import { billsEn } from './en';

export const BILLS = 'bills';

registerStrings(BILLS, { en: billsEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    bills: typeof billsEn;
  }
}
