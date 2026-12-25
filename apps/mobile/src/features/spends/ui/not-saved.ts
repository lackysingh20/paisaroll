/** For a save with no form to show an error in ("No spend today"): the phone's storage was full. */
import { haptic, showToast } from '@paisaroll/ui';

import { i18n } from '@/core/i18n';

import { SPENDS } from '../strings';

export function showNotSaved(): void {
  haptic('error');
  showToast(i18n.t('form.notSaved', { ns: SPENDS }));
}
