import {
  Button,
  Checkbox,
  haptic,
  Screen,
  StatusText,
  Text,
  TextField,
  useTheme,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { errorMessage, useAuthFlow } from '@/core/auth/AuthFlow';
import { CONSENT_DOCUMENT_URLS, consentGrants, type Locale } from '@/core/auth/consents';
import { useHideCode } from '@/core/auth/hide-code';
import {
  cleanReferralInput,
  getPendingReferral,
  normalizeReferralCode,
} from '@/core/auth/referral';
import { AUTH } from '@/core/auth/strings';
import { useAppConfig, type AppConfig } from '@/core/config';
import { useOnline } from '@/core/network/useOnline';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';

/** The "What we use, and why" rows, in the order of consents.md §4.1. */
const USES = [
  'phone',
  'name',
  'email',
  'ageCity',
  'answers',
  'tracking',
  'rewards',
  'device',
] as const;
const PROCESSORS = ['codes', 'notifications', 'crashes'] as const;

/**
 * P-Consent, new users only (PRD §5.4; consents.md §4.1): the notice, three required ticks, the
 * optional marketing tick and the optional invite code. Continue verifies again with the same
 * code, which creates the account.
 */
export default function ConsentsScreen() {
  useHideCode('consents'); // The code is still in play on this step.
  const { t, i18n } = useTranslation(AUTH);
  const { colors } = useTheme();
  const flow = useAuthFlow();
  const { config, refresh } = useAppConfig();
  const [adult, setAdult] = useState(false);
  const [ageUnticked, setAgeUnticked] = useState(false);
  const [terms, setTerms] = useState(false);
  const [updates, setUpdates] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [pending] = useState(getPendingReferral);
  const [inviteOpen, setInviteOpen] = useState(pending !== null);
  const [invite, setInvite] = useState(pending ?? '');
  const [inviteError, setInviteError] = useState<string>();
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(error ? failure : null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();

  const ready = adult && terms && updates;
  const locale: Locale = i18n.language.startsWith('hi') ? 'hi' : 'en';

  /** The invite code never blocks sign-up: one that can't be a code is left out. */
  const inviteCode = () => (invite ? normalizeReferralCode(invite) : null);

  const submit = async () => {
    if (!ready || !flow.code || busy || !online) return;
    setBusy(true);
    setError(undefined);
    setFailure(null);
    try {
      // The notice versions to record (consents.md §5): fetched now, or the last good config.
      let current: AppConfig | null = config;
      try {
        current = await refresh();
      } catch (e) {
        if (!current) throw e;
      }
      const consents = consentGrants({ marketing }, current, locale);
      if (!consents) throw new Error('No published consent version in /config');
      const result = await flow.verify(flow.code, {
        consents,
        ageConfirmed: true,
        referralCode: inviteCode() ?? undefined,
      });
      if (result.kind === 'signedIn') router.replace('/profile');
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
      <Text variant="title1" accessibilityRole="header">
        {t('consents.title')}
      </Text>
      <Text color="text.2">{t('consents.intro', { company: t('consents.company') })}</Text>

      <Text variant="title3" accessibilityRole="header">
        {t('consents.usesHeading')}
      </Text>
      <View>
        {USES.map((key) => (
          <View
            key={key}
            accessible
            style={[styles.row, { borderBottomColor: colors['border.subtle'] }]}
          >
            <Text variant="headline">{t(`consents.uses.${key}.what`)}</Text>
            <Text color="text.2">{t(`consents.uses.${key}.why`)}</Text>
          </View>
        ))}
      </View>

      <Text variant="title3" accessibilityRole="header">
        {t('consents.neverHeading')}
      </Text>
      <Text color="text.2">{t('consents.never')}</Text>

      <Text variant="title3" accessibilityRole="header">
        {t('consents.whereHeading')}
      </Text>
      <Text color="text.2">{t('consents.where')}</Text>
      <View style={styles.list}>
        {PROCESSORS.map((key) => (
          <Text key={key} color="text.2">{`•  ${t(`consents.processors.${key}`)}`}</Text>
        ))}
      </View>
      <Text color="text.2">{t('consents.whereMore')}</Text>

      <Text variant="title3" accessibilityRole="header">
        {t('consents.howLongHeading')}
      </Text>
      <Text color="text.2">{t('consents.howLong')}</Text>

      <Text variant="title3" accessibilityRole="header">
        {t('consents.choicesHeading')}
      </Text>
      <Text color="text.2">{t('consents.choices')}</Text>

      <Text variant="title3" accessibilityRole="header">
        {t('consents.questionsHeading')}
      </Text>
      <Text color="text.2">{t('consents.questions', { officer: t('consents.officer') })}</Text>

      {/* Document links are rows of their own, never inline (components.md §8). */}
      <View>
        <Button
          label={t('consents.readTerms')}
          variant="text"
          accessibilityRole="link"
          onPress={() => openBrowserAsync(CONSENT_DOCUMENT_URLS.terms)}
        />
        <Button
          label={t('consents.readPrivacy')}
          variant="text"
          accessibilityRole="link"
          onPress={() => openBrowserAsync(CONSENT_DOCUMENT_URLS.privacy)}
        />
      </View>

      <Checkbox
        testID="consents-age"
        label={t('consents.age')}
        checked={adult}
        onChange={(next) => {
          setAdult(next);
          setAgeUnticked(!next);
        }}
      />
      <Checkbox
        testID="consents-terms"
        label={t('consents.terms')}
        checked={terms}
        onChange={setTerms}
      />
      <Checkbox
        testID="consents-updates"
        label={t('consents.updates')}
        checked={updates}
        onChange={setUpdates}
      />
      <Checkbox
        testID="consents-marketing"
        label={t('consents.marketing')}
        checked={marketing}
        onChange={setMarketing}
      />

      {inviteOpen ? (
        <TextField
          label={t('consents.inviteLabel')}
          optionalText={t('consents.optional')}
          value={invite}
          onChangeText={(next) => {
            setInvite(cleanReferralInput(next));
            setInviteError(undefined);
          }}
          onBlur={() =>
            setInviteError(invite && !inviteCode() ? t('consents.inviteInvalid') : undefined)
          }
          helper={
            pending && invite === pending
              ? t('consents.inviteApplied', { code: pending })
              : undefined
          }
          error={inviteError}
          onSubmitEditing={submit}
          autoCapitalize="characters"
          autoCorrect={false}
          testID="invite-input"
        />
      ) : (
        <Button
          label={t('consents.inviteToggle')}
          variant="text"
          onPress={() => setInviteOpen(true)}
        />
      )}

      {error ? <StatusText tone="error" text={error} testID="consents-error" /> : null}
      {ready ? null : (
        <Text variant="footnote" color="text.2" testID="consents-hint">
          {/* Took the 18+ tick away: say who the app is for (consents.md §9). */}
          {t(ageUnticked ? 'consents.adultsOnly' : 'consents.hint')}
        </Text>
      )}
      <Button
        testID="consents-submit"
        label={t('consents.submit')}
        onPress={submit}
        disabled={busy || !ready || !online}
      />
      {online ? null : <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  list: { gap: 4 },
});
