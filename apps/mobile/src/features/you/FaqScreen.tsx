/**
 * P-FAQ (screens.md: `/you/help/[faqId]`): one article, then a way to contact us. An unknown id
 * says so and offers Back.
 */
import { Button, Text } from '@paisaroll/ui';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { track } from '@/core/telemetry';

import { isFaqId } from './data/faq';
import { YOU } from './strings';
import { SubScreen } from './ui/SubScreen';

export function FaqScreen() {
  const { t } = useTranslation(YOU);
  const { faqId } = useLocalSearchParams<{ faqId: string }>();
  const known = isFaqId(faqId);

  useFocusEffect(
    useCallback(() => {
      if (known) track('faq_opened', { faq_id: faqId });
    }, [known, faqId]),
  );

  return (
    <SubScreen title={known ? t(`faq.${faqId}.q`) : t('help.title')} testID="faq-screen">
      {known ? (
        <Text variant="body" testID="faq-answer">
          {t(`faq.${faqId}.a`)}
        </Text>
      ) : (
        <Text variant="body" testID="faq-not-found">
          {t('help.notFound')}
        </Text>
      )}
      <Button
        variant="secondary"
        label={t('help.contactUs')}
        // Help is underneath, or, from a link, isn't open yet.
        onPress={() => router.dismissTo('/you/help')}
        testID="faq-contact"
      />
    </SubScreen>
  );
}
