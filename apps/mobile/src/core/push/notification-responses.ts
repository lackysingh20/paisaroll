/**
 * The parts of expo-notifications the tap handler uses. On their own so jest.setup.ts can stub them:
 * the root layout runs in every screen test, and some of those replace expo-notifications whole.
 */
export {
  addNotificationResponseReceivedListener,
  clearLastNotificationResponse,
  useLastNotificationResponse,
  type NotificationResponse,
} from 'expo-notifications';
