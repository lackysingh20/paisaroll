import { Button, Checkbox, haptic, Screen, Text, TextField } from '@paisaroll/ui';
import { router } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { errorMessage, useAuthFlow } from '@/core/auth/AuthFlow';
import { CONSENT_DOCUMENT_URLS, consentGrants } from '@/core/auth/consents';
import { getPendingReferral, normalizeReferralCode } from '@/core/auth/referral';
import { AUTH } from '@/core/auth/strings';

/** New users only: required consents, optional marketing, optional referral code (owner, 2026-12-06). */
export default function ConsentsScreen() {
  usePreventScreenCapture(); // The code is still in play on this step.
  const { t } = useTranslation(AUTH);
  const flow = useAuthFlow();
  const [terms, setTerms] = useState(false);
  const [updates, setUpdates] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [referral, setReferral] = useState(() => getPendingReferral() ?? '');
  const [referralError, setReferralError] = useState<string>();
  const [error, setError] = useState<string>();
  const [triedSubmit, setTriedSubmit] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setTriedSubmit(true);
    const code = referral.trim() ? normalizeReferralCode(referral) : null;
    if (referral.trim() && !code) {
      setReferralError(t('consents.referralInvalid'));
      haptic('error');
      return;
    }
    if (!terms || !updates || !flow.code) {
      haptic('error');
      return;
    }
    setBusy(true);
    try {
      const result = await flow.verify(flow.code, {
        consents: consentGrants({ marketing }),
        referralCode: code ?? undefined,
      });
      if (result.kind === 'signedIn') router.replace('/profile');
    } catch (e) {
      setError(errorMessage(e, t));
      haptic('error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['bottom', 'left', 'right']}>
      <Text variant="title1" accessibilityRole="header">
        {t('consents.title')}
      </Text>
      <Text color="text.2">{t('consents.body')}</Text>
      <Button
        label={t('consents.readTerms')}
        variant="text"
        onPress={() => Linking.openURL(CONSENT_DOCUMENT_URLS.terms)}
      />
      <Button
        label={t('consents.readPrivacy')}
        variant="text"
        onPress={() => Linking.openURL(CONSENT_DOCUMENT_URLS.privacy)}
      />
      <Checkbox
        label={t('consents.terms')}
        checked={terms}
        onChange={setTerms}
        error={triedSubmit && !terms}
      />
      <Checkbox
        label={t('consents.updates')}
        checked={updates}
        onChange={setUpdates}
        error={triedSubmit && !updates}
      />
      <Text variant="footnote" color={triedSubmit && !(terms && updates) ? 'error' : 'text.3'}>
        {t('consents.required')}
      </Text>
      <Checkbox label={t('consents.marketing')} checked={marketing} onChange={setMarketing} />
      <TextField
        label={t('consents.referralLabel')}
        optionalText={t('consents.optional')}
        value={referral}
        onChangeText={(next) => {
          setReferral(next);
          setReferralError(undefined);
        }}
        error={referralError}
        autoCapitalize="characters"
        autoCorrect={false}
        testID="referral-input"
      />
      {error ? (
        <Text color="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button label={t('consents.submit')} onPress={submit} disabled={busy || !terms || !updates} />
    </Screen>
  );
}
