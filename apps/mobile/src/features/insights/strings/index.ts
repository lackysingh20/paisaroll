import { registerStrings } from '@/core/i18n';

import { insightsEn } from './en';

export const INSIGHTS = 'insights';

registerStrings(INSIGHTS, { en: insightsEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    insights: typeof insightsEn;
  }
}
