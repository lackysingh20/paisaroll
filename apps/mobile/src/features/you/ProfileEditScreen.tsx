/**
 * P-ProfileEdit (PRD §10.3): name (contract UpdateMeRequest rule) and optional email, checked on
 * Save; Mobile number → P-PhoneChange. Saving needs internet.
 */
import {
  Loaded,
  Button,
  haptic,
  SkeletonBlock,
  TextField,
  showToast,
  StatusText,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { unwrap } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';

import { saveMe, useMe, type Me } from './data/account';
import { emailError, nameError } from './model/rules';
import { YOU } from './strings';
import { NavRow } from './ui/rows';
import { Problem, SubScreen, useWriteError } from './ui/SubScreen';

export function ProfileEditScreen() {
  const { t } = useTranslation(YOU);
  const { state, refresh } = useMe();
  return (
    <SubScreen title={t('profile.title')} testID="profile-screen">
      <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={200} /> : null}>
        {state.kind === 'ready' ? (
          <ProfileForm me={state.data} />
        ) : (
          <>
            <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
            <Button
              variant="secondary"
              label={t('retry')}
              onPress={refresh}
              testID="profile-retry"
            />
          </>
        )}
      </Loaded>
    </SubScreen>
  );
}

function ProfileForm({ me }: { me: Me }) {
  const { t } = useTranslation(YOU);
  const { api } = useSession();
  const writeError = useWriteError();
  const [name, setName] = useState(me.name ?? '');
  const [email, setEmail] = useState(me.email ?? '');
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const online = useOnline();
  // The first field in error gets focus (accessibility.md §3.4).
  const nameField = useRef<FieldRef>(null);
  const emailField = useRef<FieldRef>(null);

  async function save() {
    if (saving || !online) return; // Enter in the box isn't stopped by a disabled button
    const next = {
      name: nameError(name) ? t('profile.nameError') : undefined,
      email: emailError(email) ? t('profile.emailError') : undefined,
    };
    setErrors(next);
    if (next.name || next.email) {
      (next.name ? nameField : emailField).current?.focus();
      haptic('error');
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const trimmed = email.trim();
      const updated = await unwrap(
        api.PATCH('/me', { body: { name: name.trim(), email: trimmed === '' ? null : trimmed } }),
      );
      saveMe(updated);
      showToast(t('profile.saved'));
      router.back();
    } catch (e) {
      setProblem(writeError(e));
      haptic('error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <TextField
        ref={nameField}
        label={t('profile.name')}
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        maxLength={50}
        error={errors.name}
        testID="profile-name"
      />
      <TextField
        ref={emailField}
        label={t('profile.email')}
        optionalText={t('profile.optional')}
        value={email}
        onChangeText={setEmail}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        error={errors.email}
        onSubmitEditing={save}
        testID="profile-email"
      />
      <NavRow
        label={t('profile.mobile')}
        value={me.phoneMasked}
        onPress={() => router.push('/you/phone')}
        testID="profile-change-phone"
      />
      <Problem text={problem} testID="profile-error" />
      <Button
        label={t('profile.save')}
        onPress={save}
        disabled={saving || !online}
        testID="profile-save"
      />
      {online ? null : <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />}
    </>
  );
}
