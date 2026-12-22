import { registerStrings } from '@/core/i18n';

import { checkinEn } from './en';

export const CHECKIN = 'checkin';

registerStrings(CHECKIN, { en: checkinEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    checkin: typeof checkinEn;
  }
}
