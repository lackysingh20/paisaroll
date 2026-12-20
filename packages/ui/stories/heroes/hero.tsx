/**
 * Static compositions of the six hero screens for gate G1 (master plan §5.8). **PROPOSED:** the six
 * are P-Welcome, P-Quiz, P-Reveal, P-Home, P-Spends and P-Goals (the G2 path, quiz → reveal → Home,
 * plus the tabs); no doc names them. Built from `packages/ui` only, with fixed sample data and
 * placeholder copy: the real screens live in the app and need its router, session and API.
 */
import type { ReactElement } from 'react';

import type { Story } from '../csf';

/** A hero screen as a Light and a Dark story. */
export function lightAndDark(Screen: () => ReactElement): { Light: Story; Dark: Story } {
  return {
    Light: { render: () => <Screen />, parameters: { scheme: 'light' } },
    Dark: { render: () => <Screen />, parameters: { scheme: 'dark' } },
  };
}
