import { registerStrings } from '@/core/i18n';

import { rewardsEn } from './en';

export const REWARDS = 'rewards';

registerStrings(REWARDS, { en: rewardsEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    rewards: typeof rewardsEn;
  }
}
