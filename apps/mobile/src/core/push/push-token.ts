import { unwrap, type ApiClient } from '@/core/api';

/**
 * STUB (WS-3 M2 step 14): sends this phone's Expo push token to the API, which keeps one per
 * device. Getting the token (expo-notifications and the permission prompt) comes with the
 * notifications feature (notifications.md); nothing calls this yet.
 */
export async function registerPushToken(api: ApiClient, expoPushToken: string): Promise<void> {
  await unwrap(api.PUT('/devices/push-token', { body: { expoPushToken } }));
}
