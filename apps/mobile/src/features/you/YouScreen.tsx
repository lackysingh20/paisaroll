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
  StatusText,
  useReflow,
} from '@paisaroll/ui';
import { nativeApplicationVersion } from 'expo-application';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { OfflineBanner } from '@/core/shell/OfflineBanner';
import { useOutbox } from '@/core/outbox';
import { hapticsEnabled, setHapticsEnabled } from '@/core/prefs';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';

import { useMe, type Me } from './data/account';
import { initialOf, spellOut, supportId } from './model/rules';
import { YOU } from './strings';
import { GroupHeader, InfoRow, NavRow, SwitchRow, type RowIcon } from './ui/rows';

/**
 * Rows whose screens other WS8 lanes are building in parallel (rewards: `/rewards`; insights:
 * `/categories`). Typed routes don't know them until those branches merge.
 */
const REWARDS = '/rewards' as Href;
const CATEGORIES = '/categories' as Href;

export function YouScreen() {
  const { t } = useTranslation(YOU);
  const { state, refresh } = useMe();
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
  const icon = (name: RowIcon['name'], key: string): RowIcon => ({
    name,
    testID: `you-icon-${key}`,
  });

  return (
    <View style={styles.fill}>
      <Screen scroll testID="you-screen">
        <OfflineBanner tab="you" />
        <Text variant="title1" accessibilityRole="header">
          {t('you.title')}
        </Text>
        <Loaded skeleton={!me && state.kind === 'loading' ? <SkeletonBlock height={96} /> : null}>
          {me ? (
            <ProfileCard me={me} />
          ) : state.kind === 'signedOut' ? null : (
            <>
              <StatusText
                color="text.2"
                text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')}
              />
              <Button variant="secondary" label={t('retry')} onPress={refresh} />
            </>
          )}
        </Loaded>
        {/* interaction-pass YO1: the PRD's order, in three groups (PROPOSED groups and icons). */}
        <View testID="you-group-money">
          <GroupHeader title={t('you.groups.money')} />
          <NavRow
            label={t('you.rows.level')}
            icon={icon('donut_large', 'level')}
            onPress={go('/level')}
            testID="you-row-level"
          />
          <NavRow
            label={t('you.rows.planInputs')}
            icon={icon('tune', 'plan-inputs')}
            onPress={go('/plan/inputs')}
            testID="you-row-plan-inputs"
          />
          <NavRow
            label={t('you.rows.salary')}
            icon={icon('payments', 'salary')}
            onPress={go('/you/salary')}
            testID="you-row-salary"
          />
          <NavRow
            label={t('you.rows.goals')}
            icon={icon('flag', 'goals')}
            onPress={go('/goals')}
            testID="you-row-goals"
          />
          <NavRow
            label={t('you.rows.bills')}
            icon={icon('receipt_long', 'bills')}
            onPress={go('/bills')}
            testID="you-row-bills"
          />
          <NavRow
            label={t('you.rows.categories')}
            icon={icon('category', 'categories')}
            onPress={go(CATEGORIES)}
            testID="you-row-categories"
          />
        </View>
        <View testID="you-group-habits">
          <GroupHeader title={t('you.groups.habits')} />
          <NavRow
            label={t('you.rows.rewards')}
            icon={icon('military_tech', 'rewards')}
            onPress={go(REWARDS)}
            testID="you-row-rewards"
          />
          <NavRow
            label={t('you.rows.invite')}
            icon={icon('group_add', 'invite')}
            onPress={go('/invite?from=you')}
            testID="you-row-invite"
          />
          <NavRow
            label={t('you.rows.reminders')}
            icon={icon('notifications', 'reminders')}
            onPress={go('/you/reminders')}
            testID="you-row-reminders"
          />
        </View>
        <View testID="you-group-app">
          <GroupHeader title={t('you.groups.app')} />
          <SwitchRow
            label={t('you.rows.haptics')}
            icon={icon('vibration', 'haptics')}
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
            icon={icon('contrast', 'appearance')}
            testID="you-row-appearance"
          />
          <NavRow
            label={t('you.rows.privacy')}
            icon={icon('privacy_tip', 'privacy')}
            onPress={go('/you/privacy')}
            testID="you-row-privacy"
          />
          <NavRow
            label={t('you.rows.help')}
            icon={icon('help', 'help')}
            onPress={go('/you/help')}
            testID="you-row-help"
          />
          <NavRow
            label={t('you.rows.emi')}
            icon={icon('calculate', 'emi')}
            onPress={go('/tools/emi')}
            testID="you-row-emi"
          />
          <NavRow
            label={t('you.rows.legal')}
            icon={icon('gavel', 'legal')}
            onPress={go('/you/legal')}
            testID="you-row-legal"
          />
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
  const reflow = useReflow();
  const initial = initialOf(me.name);
  return (
    <Card>
      <View style={[styles.card, reflow.row]} testID="you-profile-card">
        <View
          style={[styles.avatar, { backgroundColor: colors.tint }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text variant="title2">{initial}</Text>
        </View>
        <View style={reflow.main}>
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
  card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    minWidth: AVATAR,
    minHeight: AVATAR,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
