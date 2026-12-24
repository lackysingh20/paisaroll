import { Button, haptic, Screen, StatusText, Text, TextField, type FieldRef } from '@paisaroll/ui';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler } from 'react-native';

import { unwrap } from '@/core/api';
import { errorMessage } from '@/core/auth/AuthFlow';
import { AUTH } from '@/core/auth/strings';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { loadDraft } from '@/features/quiz/model/draft-store';

const NAME = /^[A-Za-z ]{2,50}$/; // SH-BRD §4.3, as in the contract
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * New users: name, plus an optional email. Then Home, which saves a finished quiz's plan and opens
 * P-Setup (journeys J1 step 15), or P-Setup straight away on the skip path (J2 step 3).
 */
export default function ProfileScreen() {
  const { t } = useTranslation(AUTH);
  const { api } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [nameError, setNameError] = useState<string>();
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(error ? failure : null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();
  const nameField = useRef<FieldRef>(null);
  const emailField = useRef<FieldRef>(null);

  const checkName = () => {
    const ok = NAME.test(name.trim());
    setNameError(ok ? undefined : t('profile.nameInvalid'));
    return ok;
  };
  const checkEmail = () => {
    const ok = !email.trim() || EMAIL.test(email.trim());
    setEmailError(ok ? undefined : t('profile.emailInvalid'));
    return ok;
  };

  // Signed in by now: going back would land on the used one-time code.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => sub.remove();
    }, []),
  );

  const submit = async () => {
    if (!online || busy) return; // Enter in the box isn't stopped by a disabled button
    setFailure(null);
    const [nameOk, emailOk] = [checkName(), checkEmail()];
    if (!nameOk || !emailOk) {
      (nameOk ? emailField : nameField).current?.focus();
      haptic('error');
      return;
    }
    setBusy(true);
    try {
      await unwrap(
        api.PATCH('/me', {
          body: { name: name.trim(), ...(email.trim() ? { email: email.trim() } : {}) },
        }),
      );
      // An unreadable draft has no plan to save either: set up as on the skip path.
      const draft = await loadDraft().catch(() => null);
      // Home first, so the intro and sign-in close and P-Setup sits on Home, as on J1.
      router.replace('/');
      if (!draft?.finished) router.push('/setup');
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
      <Stack.Screen options={{ headerBackVisible: false, gestureEnabled: false }} />
      <Text variant="title1" accessibilityRole="header">
        {t('profile.title')}
      </Text>
      <TextField
        ref={nameField}
        label={t('profile.nameLabel')}
        value={name}
        onChangeText={setName}
        onBlur={() => name && checkName()}
        error={nameError}
        textContentType="name"
        autoComplete="name"
        maxLength={50}
        testID="name-input"
      />
      <TextField
        ref={emailField}
        label={t('profile.emailLabel')}
        optionalText={t('consents.optional')}
        value={email}
        onChangeText={setEmail}
        onBlur={() => email && checkEmail()}
        onSubmitEditing={submit}
        error={emailError}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        testID="email-input"
      />
      {error ? <StatusText tone="error" text={error} testID="profile-error" /> : null}
      <Button
        testID="profile-submit"
        label={t('profile.submit')}
        onPress={submit}
        disabled={busy || !online}
      />
      {online ? null : <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />}
    </Screen>
  );
}
