import { Redirect } from 'expo-router';

/**
 * `paisaroll://check-in/{weekId}` (notifications.md N14). P-CheckIn always shows the check-in
 * available now, so a link to an earlier week opens the current one, and the id isn't needed.
 */
export default function CheckInLink() {
  return <Redirect href="/check-in?from=push" />;
}
