import { registerStrings } from '@/core/i18n';

import { goalsEn } from './en';

export const GOALS = 'goals';

registerStrings(GOALS, { en: goalsEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    goals: typeof goalsEn;
  }
}
