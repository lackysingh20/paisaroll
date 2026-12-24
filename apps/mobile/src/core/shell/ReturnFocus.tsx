/**
 * Gives screen-reader focus back to the control that opened a modal screen (accessibility.md §3.4);
 * the kit's sheets do the same for themselves. Tells both which screen is in front.
 */
import { CurrentRoute, useReturnFocus } from '@paisaroll/ui';
import { usePathname, useSegments } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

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

/** Below the provider, which it reads. Each open modal keeps its own opener, one over another. */
function Modals() {
  const top = useSegments()[0];
  const [open, setOpen] = useState<readonly string[]>([]);
  const at = open.indexOf(top);
  const now = !MODALS.includes(top) ? [] : at === -1 ? [...open, top] : open.slice(0, at + 1);
  if (now.length !== open.length) setOpen(now);
  return now.map((name) => <Modal key={name} />);
}

function Modal() {
  useReturnFocus(true, 'screen');
  return null;
}
