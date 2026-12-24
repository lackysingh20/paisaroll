/**
 * Test-only: the way, in the whole app, to each state that screen-states.test.tsx leaves to another
 * test file (`checkedIn`), so that it has its outline too (state-snapshots.ts). The keys are the names
 * those tests get there.
 */
import { act, screen, userEvent, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';
import { saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import * as reveal from '@/features/reveal/model/result';

import { EVERY_SCREEN, show } from './every-screen';

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => void jest.advanceTimersByTime(3_000));
const open = (id: string, part?: string) =>
  show(EVERY_SCREEN.find((s) => s.id === id && s.part === part)!);

/** `route` ("GET /goals") answers with this, made from what it answers now; the rest as before. */
function answers(route: string, make: (now: Record<string, unknown>) => unknown, status = 200) {
  const mock = platformFetch as jest.Mock;
  const before = mock.getMockImplementation()!;
  mock.mockImplementation(async (req: Request) => {
    if (`${req.method} ${new URL(req.url).pathname}` !== route) return before(req);
    const now: Response = await before(req);
    const body = make(now.ok ? ((await now.json()) as Record<string, unknown>) : {});
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

/** The server ends the session while Home is open. */
const signedOutBy = (code: string, reason?: string) => async () => {
  const error = { code, message: 'no', requestId: 'r1', reason };
  (platformFetch as jest.Mock).mockImplementation(
    async () =>
      new Response(JSON.stringify({ error }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
  );
  await renderRouter('./src/app', { initialUrl: '/home' });
  await settle();
  await settle();
};

export const STEPS: Record<string, () => Promise<unknown>> = {
  // Its own screens, paused and update, are the state.
  'P-SystemGate Er': () => open('P-SystemGate', 'paused'),
  'P-Splash Er (config fetch failed → use cached config; no cache → retry) uses the cached config':
    async () => {
      answers('GET /config', () => ({}), 500);
      await open('P-Home');
    },
  'P-Welcome Banner variants: logged out on another phone': async () => {
    await signedOutBy('session_revoked', 'signed_in_elsewhere')();
    await screen.findByTestId('welcome-elsewhere-banner');
  },
  'P-Welcome session expired': async () => {
    await signedOutBy('refresh_invalid')();
    await screen.findByTestId('welcome-logged-out-banner');
  },
  'P-Welcome account deleted': async () => {
    answers(
      'POST /auth/otp/send',
      () => ({
        otpRequestId: '0193a1b2-0000-7000-8000-0000000000cc',
        channel: 'sms',
        expiresInSeconds: 300,
        resendAfterSeconds: 30,
      }),
      202,
    );
    answers(
      'POST /privacy/delete',
      () => ({
        id: '0193a1b2-0000-7000-8000-0000000000dd',
        status: 'scheduled',
        requestedAt: '2026-12-10T12:00:00+05:30',
        scheduledFor: '2027-01-09T00:00:00+05:30',
      }),
      202,
    );
    await open('P-Delete');
    await user().type(screen.getByTestId('delete-otp-phone'), '9876543210');
    await user().press(screen.getByTestId('delete-otp-send-code'));
    await user().type(await screen.findByTestId('delete-otp-code'), '123456');
    await user().press(screen.getByTestId('delete-otp-submit'));
    await user().press(await screen.findByTestId('delete-final-confirm'));
    await screen.findByTestId('welcome-deleted-banner');
    await settle();
  },
  'P-Quiz1 P (not sure chosen)': async () => {
    await open('P-Quiz1');
    await user().press(within(screen.getByTestId('quiz-salary')).getByText('Not sure'));
    await settle();
  },
  'P-Reveal Er (engine failure → retry)': async () => {
    const engine = jest.spyOn(reveal, 'runAssessment').mockReturnValue({ kind: 'error' });
    try {
      await saveDraft({ answers: PARITY, step: 5, finished: true });
      await renderRouter('./src/app', { initialUrl: '/reveal' });
      await screen.findByTestId('reveal-error');
      await settle();
    } finally {
      engine.mockRestore();
    }
  },
  'P-Spends day-1 variant': async () => {
    answers('GET /tracker/profile', (now) => ({
      ...now,
      trackingSince: '2026-12-10',
      salaryPaise: 5_000_000,
    }));
    await open('P-Spends');
  },
  'P-MonthlyRead short read (too little data)': async () => {
    answers('GET /insights/monthly-read', (now) => ({
      ...now,
      cards: (now.cards as { kind: string }[]).filter((c) =>
        ['headline', 'report_card'].includes(c.kind),
      ),
    }));
    await open('P-MonthlyRead');
    await user().press(screen.getByTestId('monthly-read-next'));
    await screen.findByText('Log a few more spends next month for a fuller read');
    await settle();
  },
};
