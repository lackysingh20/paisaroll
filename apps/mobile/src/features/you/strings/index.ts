import { registerStrings } from '@/core/i18n';

import { youEn } from './en';

export const YOU = 'you';

registerStrings(YOU, { en: youEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    you: typeof youEn;
  }
}
