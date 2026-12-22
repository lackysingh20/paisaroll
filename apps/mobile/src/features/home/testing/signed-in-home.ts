/** Test-only: a signed-in, set-up account for tests that open Home or P-Spends. */
import { screen } from '@testing-library/react-native';

import { createSecureTokenStore, type components } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import type { TrackerSummary } from '@/features/spends/model/summary';
import { resetToastForTests } from '@/features/spends/ui/Toast';

/** 10 Dec 2026, 11:30 am IST. */
export const NOW = Date.UTC(2026, 11, 10, 6, 0);

export const SUMMARY: TrackerSummary = {
  asOf: new Date(NOW - 60_000).toISOString(),
  cycle: {
    start: '2026-12-01',
    end: '2026-12-31',
    nextSalaryDate: '2027-01-01',
    status: 'open',
    lateEntriesUntil: null,
  },
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(NOW - 2 * 3_600_000).toISOString(),
  outdated: null,
  billsDuePaise: 500_000,
  setAsidePaise: 600_000,
  leftUntilSalaryPaise: 900_000,
  perDayPaise: 40_909,
  daysToSalary: 22,
  spentPaise: 130_000,
  incomePaise: 0,
  lifestyleLeftPaise: 300_000,
  beyondRollPaise: 0,
};

export const STREAK: components['schemas']['Streak'] = {
  current: 6,
  best: 6,
  freezesHeld: 0,
  todayLogged: false,
  lastLoggedDay: '2026-12-09',
};

export type Reply = { status: number; body?: unknown } | 'network';

/** Home's reads for this account; every one-time moment but the invite is seen. */
export const homeRoutes = (over: Record<string, Reply> = {}): Record<string, Reply> => ({
  'GET /me': { status: 200, body: { name: 'Asha Rao' } },
  'GET /tracker/summary': { status: 200, body: SUMMARY },
  'GET /coins': {
    status: 200,
    body: { balance: 100, nextExpiry: null, tasks: [], pendingCoins: 0 },
  },
  'GET /streak': { status: 200, body: STREAK },
  'GET /goals': { status: 200, body: { goals: [] } },
  'GET /bills': { status: 200, body: { bills: [] } },
  'GET /me/moments': {
    status: 200,
    body: {
      seen: [
        'analytics_card',
        'reminders_prompt',
        'reminders_prompt_retry',
        'parser_prompt',
        'money_type_reveal',
        'first_checkin',
        'freeze_intro',
      ],
    },
  },
  ...over,
});

/** Serves `routes` through the mocked `platformFetch`; anything else is a 404. */
export function serve(routes: Record<string, Reply>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    if (reply === 'network') throw new TransportError('network');
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

export async function signIn() {
  resetMemoryCacheForTests();
  resetToastForTests();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
}

export const signOut = () => createSecureTokenStore().clear();

/** Every text, label and hint under a test ID. */
export function wordsIn(testID: string): string[] {
  const words: string[] = [];
  const walk = (node: ReturnType<typeof screen.getByTestId>) => {
    const p = node.props as { accessibilityLabel?: string; accessibilityHint?: string };
    if (p.accessibilityLabel) words.push(p.accessibilityLabel);
    if (p.accessibilityHint) words.push(p.accessibilityHint);
    for (const c of node.children) {
      if (typeof c === 'string') words.push(c);
      else walk(c);
    }
  };
  walk(screen.getByTestId(testID));
  return words;
}
