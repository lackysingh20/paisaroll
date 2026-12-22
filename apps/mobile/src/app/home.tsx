import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';

/**
 * `paisaroll://home` (notifications.md N09): Home's own path is `/`. Goes back to the Home already
 * under this route; a `<Redirect>` would put a second copy of the tabs over it.
 */
export default function HomeLink() {
  const router = useRouter();
  useFocusEffect(useCallback(() => router.dismissTo('/'), [router]));
  return null;
}
