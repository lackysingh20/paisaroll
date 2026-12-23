/**
 * P-Help (PRD §10.8): Chat on WhatsApp with a message that carries only the support ID, Call us
 * 9 am–9 pm IST (outside hours, the hours note and WhatsApp still works, AC5), a searchable FAQ
 * and the support ID. The numbers come from /config values `support.whatsapp` and `support.phone`
 * (PROPOSED keys, status file); without them the grievance email is offered instead.
 */
import { Button, haptic, Text, TextField, useAnnounce, useSettled } from '@paisaroll/ui';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useAppConfig } from '@/core/config';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';

import { FAQ_IDS } from './data/faq';
import {
  faqMatches,
  GRIEVANCE_EMAIL,
  spellOut,
  supportId,
  withinSupportHours,
} from './model/rules';
import { YOU } from './strings';
import { NavRow, SectionHeader } from './ui/rows';
import { SubScreen } from './ui/SubScreen';

/** Digits only, for wa.me and tel: links. */
const digitsOf = (value: string | number | boolean | undefined) =>
  typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\D/g, '') : '';

function useSupportContacts() {
  const { config } = useAppConfig();
  return {
    whatsapp: digitsOf(config?.values['support.whatsapp']),
    phone: digitsOf(config?.values['support.phone']),
  };
}

export function HelpScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(YOU);
  const { userId } = useSession();
  const contacts = useSupportContacts();
  const [query, setQuery] = useState('');
  const id = userId ? supportId(userId) : '';
  const open = withinSupportHours(now());

  useFocusEffect(useCallback(() => track('help_opened'), []));

  function openUrl(url: string, channel: 'whatsapp' | 'call') {
    track('support_contact_tapped', { channel, within_hours: open });
    Linking.openURL(url).catch(() => haptic('error'));
  }

  const articles = FAQ_IDS.map((faqId) => ({
    id: faqId,
    q: t(`faq.${faqId}.q`),
    a: t(`faq.${faqId}.a`),
  })).filter((item) => faqMatches(item, query));
  const none = articles.length === 0 ? t('help.noResults', { query: query.trim() }) : null;
  useAnnounce(useSettled(none));

  return (
    <SubScreen title={t('help.title')} testID="help-screen">
      {contacts.whatsapp || contacts.phone ? (
        <View style={styles.contacts}>
          {contacts.whatsapp ? (
            <Button
              label={t('help.whatsapp')}
              onPress={() =>
                openUrl(
                  // PROPOSED: signed out there is no support ID, so no pre-filled message.
                  `https://wa.me/${contacts.whatsapp}${
                    id ? `?text=${encodeURIComponent(t('help.whatsappMessage', { id }))}` : ''
                  }`,
                  'whatsapp',
                )
              }
              testID="help-whatsapp"
            />
          ) : null}
          {contacts.phone ? (
            <>
              <Button
                variant="secondary"
                label={t('help.call')}
                disabled={!open}
                onPress={() => openUrl(`tel:+${contacts.phone}`, 'call')}
                testID="help-call"
              />
              <Text variant="body" color="text.2" testID="help-hours">
                {open ? t('help.hours') : t('help.outsideHours')}
              </Text>
            </>
          ) : null}
        </View>
      ) : (
        <>
          <Text variant="body">{t('help.noContact', { email: GRIEVANCE_EMAIL })}</Text>
          <Button
            variant="secondary"
            label={GRIEVANCE_EMAIL}
            onPress={() => void Linking.openURL(`mailto:${GRIEVANCE_EMAIL}`)}
            testID="help-email"
          />
        </>
      )}
      {id ? (
        <Text
          variant="body"
          accessibilityLabel={t('help.supportIdA11y', { spelled: spellOut(id) })}
          testID="help-support-id"
        >
          {t('help.supportId', { id })}
        </Text>
      ) : null}

      <SectionHeader title={t('help.faqHeader')} />
      <TextField
        label={t('help.search')}
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        testID="help-faq-search"
      />
      <View>
        {articles.map((item) => (
          <NavRow
            key={item.id}
            label={item.q}
            onPress={() => router.push(`/you/help/${item.id}`)}
            testID={`help-faq-${item.id}`}
          />
        ))}
      </View>
      {none ? (
        <Text variant="body" color="text.2" accessibilityLiveRegion="polite">
          {none}
        </Text>
      ) : null}
    </SubScreen>
  );
}

const styles = StyleSheet.create({ contacts: { gap: 12 } });
