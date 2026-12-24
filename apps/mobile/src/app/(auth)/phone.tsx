import { Button, Disclaimer, haptic, Screen, Text, TextField, type FieldRef } from '@paisaroll/ui';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { errorMessage, useAuthFlow } from '@/core/auth/AuthFlow';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { cleanPhoneInput, toIndianMobile } from '@/core/auth/phone';
import { readPhoneFrom } from '@/core/auth/phone-from';
import { useOnline } from '@/core/network/useOnline';
import { AUTH } from '@/core/auth/strings';

export default function PhoneScreen() {
  const { t } = useTranslation(AUTH);
  const { sendCode } = useAuthFlow();
  const login = readPhoneFrom(useLocalSearchParams<{ from?: string }>().from) === 'login';
  const field = useRef<FieldRef>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(error ? failure : null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();

  const validate = () => {
    const phone = toIndianMobile(value);
    setError(phone ? undefined : t('phone.invalid'));
    return phone;
  };

  const submit = async () => {
    if (!online || busy) return; // Enter in the box isn't stopped by a disabled button
    setFailure(null);
    const phone = validate();
    if (!phone) {
      field.current?.focus();
      haptic('error');
      return;
    }
    setBusy(true);
    try {
      await sendCode(phone);
      router.push('/otp');
    } catch (e) {
      setError(errorMessage(e, t));
      setFailure(errorShownOf(e));
      haptic('error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['bottom', 'left', 'right']}>
      {/* Sign-in opens as a full-screen modal; leaving it must always be possible. */}
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Button
              label={t('close')}
              variant="text"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
          ),
        }}
      />
      <Text variant="title1" accessibilityRole="header">
        {t(login ? 'phone.loginTitle' : 'phone.title')}
      </Text>
      <Text color="text.2">{t('phone.body')}</Text>
      <TextField
        ref={field}
        label={t('phone.label')}
        prefix="+91"
        error={error ?? (online ? undefined : t('phone.offline'))}
        value={value}
        onChangeText={(next) => {
          setValue(cleanPhoneInput(next));
          if (error) setError(undefined);
        }}
        onBlur={() => value && validate()}
        onSubmitEditing={submit}
        keyboardType="number-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        testID="phone-input"
      />
      <Button
        testID="phone-submit"
        label={t('phone.submit')}
        onPress={submit}
        disabled={busy || !online}
      />
      <Disclaimer text={t('phone.dis10')} testID="phone-dis-10" />
    </Screen>
  );
}
