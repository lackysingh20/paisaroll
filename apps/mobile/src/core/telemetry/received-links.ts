import { addEventListener, getLinkingURL } from 'expo-linking';
import { useEffect } from 'react';

/** `/plan` for `paisaroll://plan?x=1`, `/r/CODE` for `https://paisaroll.com/r/CODE`. */
function pathOf(url: string): string {
  const path = url.replace(/[?#].*$/s, '').replace(/^https?:\/\/[^/]*/i, '');
  return path.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^\/*/, '/');
}

const log = (url: string) => console.warn(`link received: ${pathOf(url)}`);

/**
 * In the nightly's build only (`EXPO_PUBLIC_APP_ENV=local`), one line for each link the app receives,
 * to tell a link the phone never delivered from one the app lost (WS-7.md, 2026-12-22). The path can
 * hold an id or an invite code, so no other build logs it.
 */
export function useReceivedLinkLog(): void {
  useEffect(() => {
    if (process.env.EXPO_PUBLIC_APP_ENV !== 'local') return;
    const launchLink = getLinkingURL();
    if (launchLink) log(launchLink);
    const subscription = addEventListener('url', ({ url }) => log(url));
    return () => subscription.remove();
  }, []);
}
