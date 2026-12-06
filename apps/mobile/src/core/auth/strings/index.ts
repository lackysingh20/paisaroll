import { registerStrings } from '@/core/i18n';

import { authEn } from './en';

export const AUTH = 'auth';

registerStrings(AUTH, { en: authEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    auth: typeof authEn;
  }
}
