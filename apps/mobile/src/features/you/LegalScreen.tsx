/**
 * P-Legal (PRD §10.9): Terms of Use, Privacy Policy, Grievance redressal and Disclaimer open the
 * website (W-03) in the in-app browser and need internet; DIS-1; open-source licences (bundled,
 * so they work offline); the app version.
 */
import { haptic, Text } from '@paisaroll/ui';
import { nativeApplicationVersion } from 'expo-application';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { CONSENT_DOCUMENT_URLS } from '@/core/auth/consents';
import { Disclaimer } from '@/features/quiz/ui/Disclaimer';

import { YOU } from './strings';
import { NavRow } from './ui/rows';
import { SubScreen } from './ui/SubScreen';

/** W-03 pages on paisaroll.com (screens.md; D17). PROPOSED for grievance and disclaimer. */
const PAGES = [
  { key: 'terms', url: CONSENT_DOCUMENT_URLS.terms },
  { key: 'privacy', url: CONSENT_DOCUMENT_URLS.privacy },
  { key: 'grievance', url: 'https://paisaroll.com/grievance' },
  { key: 'disclaimer', url: 'https://paisaroll.com/disclaimer' },
] as const;

export function LegalScreen() {
  const { t } = useTranslation(YOU);
  return (
    <SubScreen title={t('legal.title')} testID="legal-screen">
      <View>
        {PAGES.map((page) => (
          <NavRow
            key={page.key}
            label={t(`legal.${page.key}`)}
            value={t('legal.opensInBrowser')}
            onPress={() => void openBrowserAsync(page.url).catch(() => haptic('error'))}
            testID={`legal-${page.key}`}
          />
        ))}
      </View>
      <Disclaimer text={t('legal.disclaimerText')} testID="legal-dis-1" />
      <NavRow
        label={t('legal.licences')}
        onPress={() => router.push('/you/licences')}
        testID="legal-licences"
      />
      <Text variant="footnote" color="text.3" testID="legal-version">
        {t('legal.version', { version: nativeApplicationVersion ?? '' })}
      </Text>
    </SubScreen>
  );
}
