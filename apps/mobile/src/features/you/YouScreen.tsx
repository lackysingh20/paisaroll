/**
 * P-You (PRD §10.2): the profile card, then every row in the PRD's order, the haptics switch, Log
 * out with a ConfirmSheet, and the version and support ID at the foot. Rows open screens that
 * already exist (level, plan inputs, salary, goals, bills, EMI) rather than copies. No plan card
 * while Plus is off (plan C5).
 */
import { radii } from '@paisaroll/design-tokens';
import {
  Loaded,
  Button,
  Card,
  Screen,
  SkeletonBlock,
  Text,
  useTheme,
  ConfirmSheet,
} from '@paisaroll/ui';
import { nativeApplicationVersion } from 'expo-application';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useOutbox } from '@/core/outbox';
import { hapticsEnabled, setHapticsEnabled } from '@/core/prefs';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';

import { useMe, type Me } from './data/account';
import { initialOf, spellOut, supportId } from './model/rules';
import { YOU } from './strings';
import { InfoRow, NavRow, SwitchRow } from './ui/rows';

/**
 * Rows whose screens other WS8 lanes are building in parallel (rewards: `/rewards`; insights:
 * `/categories`). Typed routes don't know them until those branches merge.
 */
const REWARDS = '/rewards' as Href;
const CATEGORIES = '/categories' as Href;

export function YouScreen() {
  const { t } = useTranslation(YOU);
  const { state } = useMe();
  const { signOut, userId } = useSession();
  const outbox = useOutbox();
  const [haptics, setHaptics] = useState(hapticsEnabled);
  const [confirmLogOut, setConfirmLogOut] = useState(false);
  const me = state.kind === 'ready' ? state.data : null;
  const version = nativeApplicationVersion ?? '';
  const id = userId ? supportId(userId) : '';
  const footer = id
    ? {
        text: t('you.footer', { version, supportId: id }),
        a11y: t('you.footerA11y', { version, spelled: spellOut(id) }),
      }
    : { text: t('legal.version', { version }), a11y: t('legal.version', { version }) };
  const unsynced = confirmLogOut && outbox ? outbox.status().pending : 0;

  const go = (href: Href) => () => router.push(href);

  return (
    <View style={styles.fill}>
      <Screen scroll testID="you-screen">
        <Text variant="title1" accessibilityRole="header">
          {t('you.title')}
        </Text>
        <Loaded skeleton={!me && state.kind === 'loading' ? <SkeletonBlock height={96} /> : null}>
          {me ? (
            <ProfileCard me={me} />
          ) : state.kind === 'signedOut' ? null : (
            <Text variant="body" color="text.2">
              {t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')}
            </Text>
          )}
        </Loaded>
        <View>
          <NavRow label={t('you.rows.level')} onPress={go('/level')} testID="you-row-level" />
          <NavRow
            label={t('you.rows.planInputs')}
            onPress={go('/plan/inputs')}
            testID="you-row-plan-inputs"
          />
          <NavRow
            label={t('you.rows.salary')}
            onPress={go('/you/salary')}
            testID="you-row-salary"
          />
          <NavRow label={t('you.rows.goals')} onPress={go('/goals')} testID="you-row-goals" />
          <NavRow label={t('you.rows.bills')} onPress={go('/bills')} testID="you-row-bills" />
          <NavRow
            label={t('you.rows.categories')}
            onPress={go(CATEGORIES)}
            testID="you-row-categories"
          />
          <NavRow label={t('you.rows.rewards')} onPress={go(REWARDS)} testID="you-row-rewards" />
          <NavRow
            label={t('you.rows.invite')}
            onPress={go('/invite?from=you')}
            testID="you-row-invite"
          />
          <NavRow
            label={t('you.rows.reminders')}
            onPress={go('/you/reminders')}
            testID="you-row-reminders"
          />
          <SwitchRow
            label={t('you.rows.haptics')}
            value={haptics}
            onChange={(value) => {
              setHaptics(value);
              setHapticsEnabled(value);
              track('haptics_toggled', { enabled: value });
            }}
            testID="you-haptics-switch"
          />
          <InfoRow
            label={t('you.rows.appearance')}
            value={t('you.rows.appearanceValue')}
            testID="you-row-appearance"
          />
          <NavRow
            label={t('you.rows.privacy')}
            onPress={go('/you/privacy')}
            testID="you-row-privacy"
          />
          <NavRow label={t('you.rows.help')} onPress={go('/you/help')} testID="you-row-help" />
          <NavRow label={t('you.rows.emi')} onPress={go('/tools/emi')} testID="you-row-emi" />
          <NavRow label={t('you.rows.legal')} onPress={go('/you/legal')} testID="you-row-legal" />
        </View>
        {state.kind === 'signedOut' ? null : (
          <Button
            variant="secondary"
            label={t('you.logOut')}
            onPress={() => setConfirmLogOut(true)}
            testID="you-log-out"
          />
        )}
        <Text
          variant="footnote"
          color="text.3"
          accessibilityLabel={footer.a11y}
          testID="you-footer"
        >
          {footer.text}
        </Text>
      </Screen>
      <ConfirmSheet
        destructive
        visible={confirmLogOut}
        title={t('you.logOutSheet.title')}
        body={
          unsynced > 0
            ? `${t('you.logOutSheet.body')} ${t('you.logOutUnsynced', { count: unsynced })}`
            : t('you.logOutSheet.body')
        }
        cancelLabel={t('you.logOutSheet.cancel')}
        confirmLabel={t('you.logOutSheet.confirm')}
        onCancel={() => setConfirmLogOut(false)}
        onConfirm={() => {
          setConfirmLogOut(false);
          track('logged_out', { reason: 'user' });
          void signOut();
        }}
        testID="you-log-out"
      />
    </View>
  );
}

function ProfileCard({ me }: { me: Me }) {
  const { t } = useTranslation(YOU);
  const { colors } = useTheme();
  const initial = initialOf(me.name);
  return (
    <Card>
      <View style={styles.card} testID="you-profile-card">
        <View
          style={[styles.avatar, { backgroundColor: colors.tint }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text variant="title2">{initial}</Text>
        </View>
        <View style={styles.flex}>
          <Text variant="headline">{me.name ?? t('you.noName')}</Text>
          <Text variant="subhead" color="text.2">
            {me.phoneMasked}
          </Text>
          {me.email ? (
            <Text variant="subhead" color="text.2">
              {me.email}
            </Text>
          ) : null}
        </View>
        <Button
          variant="text"
          label={t('you.edit')}
          accessibilityLabel={t('you.editA11y')}
          onPress={() => router.push('/you/profile')}
          testID="you-profile-edit"
        />
      </View>
    </Card>
  );
}

const AVATAR = 48;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
