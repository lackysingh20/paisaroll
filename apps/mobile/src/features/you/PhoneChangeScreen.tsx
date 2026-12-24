/**
 * P-PhoneChange (PRD §10.3): the new number → a code sent to the new number → saved. A number on
 * another account gets "This number is already linked to an account. Contact support." Needs
 * internet.
 */
import { haptic, Text, showToast } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError, unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';

import { saveMe } from './data/account';
import { useOtpEvents } from './otp-events';
import { YOU } from './strings';
import { OtpForm, type OtpProof } from './ui/OtpForm';
import { SubScreen, useWriteError } from './ui/SubScreen';

export function PhoneChangeScreen() {
  const { t } = useTranslation(YOU);
  const { api } = useSession();
  const otp = useOtpEvents('phone_change');
  const writeError = useWriteError();
  const [problem, setProblem] = useState<string | null>(null);

  const ownError = (code: string) =>
    code === 'phone_in_use' ? t('phone.inUse') : code === 'same_phone' ? t('phone.same') : null;

  async function change(phone: string, proof: OtpProof) {
    setProblem(null);
    try {
      saveMe(await unwrap(api.POST('/me/phone', { body: { phone, ...proof } })));
      otp.verified();
      showToast(t('phone.done'));
      router.back();
    } catch (e) {
      otp.failed(e);
      setProblem((e instanceof ApiError && ownError(e.code)) || writeError(e));
      haptic('error');
    }
  }

  return (
    <SubScreen title={t('phone.title')} testID="phone-screen">
      <Text variant="body">{t('phone.body')}</Text>
      <OtpForm
        purpose="phone_change"
        testID="phone-change"
        phoneLabel={t('phone.label')}
        submitLabel={t('profile.save')}
        onSubmit={change}
        sendError={ownError}
        submitError={problem}
      />
    </SubScreen>
  );
}
