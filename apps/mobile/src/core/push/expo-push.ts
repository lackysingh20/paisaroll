/**
 * The parts of expo-notifications that fetch and drop this phone's push token. On their own so
 * jest.setup.ts can stub them, as notification-responses.ts is: the root layout uses them.
 */
export {
  addPushTokenListener,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  setAutoServerRegistrationEnabledAsync,
  unregisterForNotificationsAsync,
} from 'expo-notifications';
