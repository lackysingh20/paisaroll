/**
 * Gives screen-reader focus back to the control that opened a modal screen (accessibility.md §3.4);
 * the kit's sheets do the same for themselves. Tells both which screen is in front.
 */
import { CurrentRoute, useReturnFocus } from '@paisaroll/ui';
import { usePathname, useSegments } from 'expo-router';
import { useCallback, useEffect, useRef, type ReactNode } from 'react';

/** The routes `_layout.tsx` presents as a modal or a form sheet, by their first segment. */
const MODALS: readonly string[] = ['(flows)', '(auth)', 'entry', 'balance', 'cycles', 'voice'];

export function ReturnFocus({ children }: { children: ReactNode }) {
  const path = usePathname();
  const latest = useRef(path);
  useEffect(() => {
    latest.current = path;
  }, [path]);
  const route = useCallback(() => latest.current, []);
  return (
    <CurrentRoute value={route}>
      <Modals />
      {children}
    </CurrentRoute>
  );
}

/** Below the provider, which it reads. */
function Modals() {
  useReturnFocus(MODALS.includes(useSegments()[0]), 'screen');
  return null;
}
