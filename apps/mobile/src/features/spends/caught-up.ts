import { showToast } from '@paisaroll/ui';

import { i18n } from '@/core/i18n';

import { SPENDS } from './strings';

/** notifications.md I10: no amounts, just how many spends reached the server. */
export function caughtUpText(spends: number): string {
  return i18n.t('form.caughtUp', { ns: SPENDS, count: spends });
}

/** The outbox's `onCaughtUp` (root layout): a subtle toast, read out on iOS too. */
export function showCaughtUp(spends: number): void {
  showToast(caughtUpText(spends));
}
