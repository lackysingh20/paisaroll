import { Button, haptic, Screen, Text, TextField } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { unwrap } from '@/core/api';
import { errorMessage } from '@/core/auth/AuthFlow';
import { AUTH } from '@/core/auth/strings';
import { useSession } from '@/core/session/SessionProvider';

const NAME = /^[A-Za-z ]{2,50}$/; // SH-BRD §4.3, as in the contract
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** New users: name, plus an optional email. */
export default function ProfileScreen() {
  const { t } = useTranslation(AUTH);
  const { api } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [nameError, setNameError] = useState<string>();
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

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

  const submit = async () => {
    const valid = [checkName(), checkEmail()].every(Boolean);
    if (!valid) {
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
      router.replace('/');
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
        {t('profile.title')}
      </Text>
      <TextField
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
        label={t('profile.emailLabel')}
        optionalText={t('consents.optional')}
        value={email}
        onChangeText={setEmail}
        onBlur={() => email && checkEmail()}
        error={emailError}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        testID="email-input"
      />
      {error ? (
        <Text color="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button label={t('profile.submit')} onPress={submit} disabled={busy} />
    </Screen>
  );
}
