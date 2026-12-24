/**
 * P-Reminders (PRD §10.4): the master switch is the `reminders` consent (consents §4.2, §4.9); the
 * other switches and the daily time are `PUT /notification-prefs`, which only matter while it's on.
 * OS permission off shows a banner with Open settings (notifications.md G10). Every change needs
 * internet (consents §8): nothing is queued, and the switch stays as it was.
 */
import { radii, touchTarget } from '@paisaroll/design-tokens';
import {
  Loaded,
  Button,
  haptic,
  SkeletonBlock,
  Text,
  useTheme,
  BottomSheet,
  showToast,
  StatusText,
  Icon,
  Pressable,
} from '@paisaroll/ui';
import {
  AndroidImportance,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { unwrap } from '@/core/api';
import { consentVersion, useAppConfig } from '@/core/config';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';
import { REMINDER_CHANNEL } from '@/features/home/model/reminders';

import {
  useConsents,
  useNotificationPrefs,
  type Consent,
  type NotificationPrefs,
} from './data/account';
import { DAILY_TIME_SLOTS, formatSlot } from './model/rules';
import { YOU } from './strings';
import { NavRow, SwitchRow } from './ui/rows';
import { Problem, SubScreen, useWriteError } from './ui/SubScreen';

type Switchable = Exclude<keyof NotificationPrefs, 'dailyTime'>;

/** The switches under the master switch, in notifications.md §1.3 order, with their event names. */
const SWITCHES: { key: Switchable; label: string; event: string }[] = [
  { key: 'daily', label: 'reminders.daily', event: 'daily' },
  { key: 'checkin', label: 'reminders.checkin', event: 'checkin' },
  { key: 'salaryDay', label: 'reminders.salaryDay', event: 'salary_day' },
  { key: 'goalsLevels', label: 'reminders.goalsLevels', event: 'goals_levels' },
  { key: 'coinsInvites', label: 'reminders.coinsInvites', event: 'coins_invites' },
  { key: 'bills', label: 'reminders.bills', event: 'bills' },
];

const testIdOf = (key: Switchable) =>
  `reminders-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}-switch`;

export function RemindersScreen() {
  const { t } = useTranslation(YOU);
  const { api } = useSession();
  const { config } = useAppConfig();
  const writeError = useWriteError();
  const consents = useConsents();
  const prefs = useNotificationPrefs();
  const [osAllowed, setOsAllowed] = useState(true);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void getPermissionsAsync().then(
        (p) => setOsAllowed(p.granted),
        () => undefined,
      );
    }, []),
  );

  const consentList = consents.state.kind === 'ready' ? consents.state.data : null;
  const current = prefs.state.kind === 'ready' ? prefs.state.data : null;
  const offline =
    (consents.state.kind === 'ready' && consents.state.offline) ||
    (prefs.state.kind === 'ready' && prefs.state.offline);
  const masterOn = consentList?.find((c) => c.type === 'reminders')?.status === 'granted';

  async function setMaster(on: boolean) {
    const version = consentVersion(config, 'reminders');
    if (!version || !consentList) {
      setProblem(t('offlineAction'));
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const updated: Consent = await unwrap(
        api.PUT('/consents/{type}', {
          params: { path: { type: 'reminders' } },
          body: { status: on ? 'granted' : 'withdrawn', documentVersion: version },
        }),
      );
      // No entry when the user said "Not now" at sign-up: add it, as PrivacyScreen does.
      consents.set([...consentList.filter((c) => c.type !== 'reminders'), updated]);
      if (!on) {
        showToast(t('reminders.withdrawn'));
        return;
      }
      if (Platform.OS === 'android')
        await setNotificationChannelAsync(REMINDER_CHANNEL, {
          name: t('reminders.channel'),
          importance: AndroidImportance.DEFAULT,
        });
      const permission = await getPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) {
        track('notification_permission_prompted', { context: 'settings' });
        const { granted } = await requestPermissionsAsync();
        track('notification_permission_result', { granted });
        setOsAllowed(granted);
      } else setOsAllowed(permission.granted);
    } catch (e) {
      setProblem(writeError(e));
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  async function update(change: Partial<NotificationPrefs>, event: string, enabled: boolean) {
    if (!current) return;
    setBusy(true);
    setProblem(null);
    try {
      const next = { ...current, ...change };
      prefs.set(await unwrap(api.PUT('/notification-prefs', { body: next })));
      track('reminder_changed', {
        reminder: event,
        enabled,
        ...(event === 'daily' ? { time_slot: next.dailyTime } : {}),
      });
    } catch (e) {
      setProblem(writeError(e));
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  const loading = consents.state.kind === 'loading' || prefs.state.kind === 'loading';
  const failed = !loading && (!consentList || !current);

  return (
    <SubScreen
      title={t('reminders.title')}
      testID="reminders-screen"
      overlay={
        current ? (
          <TimeSheet
            visible={picking && !offline}
            selected={current.dailyTime}
            onClose={() => setPicking(false)}
            onPick={(slot) => {
              setPicking(false);
              if (slot !== current.dailyTime) void update({ dailyTime: slot }, 'daily', true);
            }}
          />
        ) : null
      }
    >
      <Loaded skeleton={loading ? <SkeletonBlock height={240} /> : null}>
        {failed ? (
          <>
            <ArtObject
              source={
                consents.state.kind === 'offline' || prefs.state.kind === 'offline'
                  ? emptyArt.offline
                  : emptyArt.error
              }
            />
            <StatusText
              text={t(
                consents.state.kind === 'offline' || prefs.state.kind === 'offline'
                  ? 'offlineNoCopy'
                  : 'error',
              )}
            />
            <Button
              variant="secondary"
              label={t('retry')}
              onPress={() => {
                consents.refresh();
                prefs.refresh();
              }}
              testID="reminders-retry"
            />
          </>
        ) : null}
        {consentList && current ? (
          <>
            {!osAllowed && masterOn ? <OsOffBanner /> : null}
            {offline ? (
              <StatusText color="text.2" text={`${t('offlineSaved')} ${t('needsInternet')}`} />
            ) : null}
            <Problem text={problem} testID="reminders-error" />
            <View>
              <SwitchRow
                label={t('reminders.master')}
                helper={t('reminders.masterHelper')}
                value={masterOn}
                onChange={(on) => void setMaster(on)}
                disabled={busy || offline}
                testID="reminders-master-switch"
              />
              {SWITCHES.map((s) => (
                <View key={s.key}>
                  <SwitchRow
                    label={t(s.label as 'reminders.daily')}
                    helper={s.key === 'bills' ? t('reminders.billsHelper') : undefined}
                    value={current[s.key]}
                    onChange={(on) => void update({ [s.key]: on }, s.event, on)}
                    disabled={busy || offline || !masterOn}
                    testID={testIdOf(s.key)}
                  />
                  {s.key === 'daily' && current.daily ? (
                    <NavRow
                      label={t('reminders.dailyTime')}
                      value={formatSlot(current.dailyTime)}
                      onPress={() => setPicking(true)}
                      disabled={busy || offline || !masterOn}
                      testID="reminders-daily-time"
                    />
                  ) : null}
                </View>
              ))}
            </View>
            <Text variant="footnote" color="text.2">
              {t('reminders.alwaysOn')}
            </Text>
            <Text variant="footnote" color="text.2">
              {t('reminders.footnote')}
            </Text>
          </>
        ) : null}
      </Loaded>
    </SubScreen>
  );
}

function OsOffBanner() {
  const { t } = useTranslation(YOU);
  const { colors } = useTheme();
  return (
    <View
      style={[styles.banner, { backgroundColor: colors['surface.cool'] }]}
      testID="reminders-os-off-banner"
    >
      <Text variant="body">{t('reminders.osOff')}</Text>
      <Button
        variant="secondary"
        label={t('reminders.openSettings')}
        onPress={() => void Linking.openSettings()}
        testID="reminders-open-settings"
      />
    </View>
  );
}

/** 8:00 am–9:45 pm in 15-minute steps; nothing outside can be picked (PRD §10.10 AC6). */
function TimeSheet({
  visible,
  selected,
  onClose,
  onPick,
}: {
  visible: boolean;
  selected: string;
  onClose: () => void;
  onPick: (slot: string) => void;
}) {
  const { t } = useTranslation(YOU);
  const { colors } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} testID="reminders-time-sheet">
      <Text variant="title2" accessibilityRole="header">
        {t('reminders.pickTime')}
      </Text>
      <View accessibilityRole="radiogroup">
        {DAILY_TIME_SLOTS.map((slot) => {
          const on = slot === selected;
          return (
            <Pressable
              key={slot}
              accessibilityRole="radio"
              accessibilityLabel={formatSlot(slot)}
              accessibilityState={{ checked: on }}
              onPress={() => onPick(slot)}
              style={[styles.slot, on ? { backgroundColor: colors.tint } : null]}
              testID={`reminders-time-${slot.replace(':', '')}`}
            >
              <Text variant={on ? 'headline' : 'body'} style={styles.slotText}>
                {formatSlot(slot)}
              </Text>
              {on ? (
                <Icon
                  name="check"
                  size={20}
                  testID={`reminders-time-${slot.replace(':', '')}-check`}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Button variant="text" label={t('close')} onPress={onClose} testID="reminders-time-close" />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  banner: { padding: 16, gap: 12, borderRadius: radii.lg },
  slot: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: radii.md,
  },
  slotText: { flex: 1 },
});
