/**
 * P-NotifPrime's "Turn on reminders" (PRD §6.5; consents.md §4.2; journeys J1 step 21): records the
 * `reminders` consent (online only, consents.md §8), then shows the OS dialog. Never at launch
 * (notifications.md G13).
 */
import {
  AndroidImportance,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { unwrap, type ApiClient } from '@/core/api';
import { track } from '@/core/telemetry';

/** PROPOSED: Android needs a channel; 13+ shows the OS dialog only once one exists. */
export const REMINDER_CHANNEL = 'reminders';

export async function turnOnReminders(
  api: ApiClient,
  documentVersion: string,
  channelName: string,
  context: 'first_spend' | 'day7',
): Promise<{ granted: boolean }> {
  await unwrap(
    api.PUT('/consents/{type}', {
      params: { path: { type: 'reminders' } },
      body: { status: 'granted', documentVersion },
    }),
  );
  if (Platform.OS === 'android')
    await setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: channelName,
      importance: AndroidImportance.DEFAULT,
    });
  // Asked already, the phone shows nothing: no prompt to count.
  const now = await getPermissionsAsync();
  const shows = !now.granted && now.canAskAgain;
  if (shows) track('notification_permission_prompted', { context });
  const { granted } = await requestPermissionsAsync();
  if (shows) track('notification_permission_result', { granted });
  return { granted };
}
