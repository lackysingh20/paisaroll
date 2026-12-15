import { registerStrings } from '@/core/i18n';

import { statementsEn } from './en';

export const STATEMENTS = 'statements';

registerStrings(STATEMENTS, { en: statementsEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    statements: typeof statementsEn;
  }
}
