/**
 * The money card with a wrong phone clock (offline-sync §9): a spend counts once in ₹ a day and in
 * Lifestyle left with the Roll, and the card still opens on and after salary day.
 */
import { act, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

import { homeRoutes, NOW, serve, signIn, signOut, SUMMARY } from '../home/testing/signed-in-home';
import { istToday } from './model/dates';
import type { TrackerSummary } from './model/summary';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type LocalEntry,
  type Outbox,
} from './testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./testing/memory-outbox')>('./testing/memory-outbox')
    .mockOutboxProvider(),
);

const APP = './src/app';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let outbox: Outbox;
let synced: Set<string>;

/** Opens the app on a phone whose clock is wrong by `skew`; the server's clock shows NOW. */
async function open(skew: number, kept?: TrackerSummary) {
  jest.useFakeTimers({ now: NOW + skew, advanceTimers: true });
  synced = new Set();
  const memory = createMemoryOutbox({ now: () => Date.now() });
  outbox = {
    ...memory,
    listEntries: (range) =>
      memory
        .listEntries(range)
        .map((e): LocalEntry => (synced.has(e.id) ? { ...e, syncState: 'synced' } : e)),
  };
  if (kept) outbox.saveSnapshot('tracker', kept);
  resetEntriesOutboxForTests(outbox);
  await signIn();
  // As at a real sign-in, the token's end is on this phone's clock.
  const tokens = createSecureTokenStore();
  await tokens.save({ ...(await tokens.load())!, accessExpiresAt: Date.now() + 60 * MINUTE });
}
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

/** The server's summary right now, with `spentPaise` more spent on Lifestyle than SUMMARY. */
const summaryNow = (skew: number, spentPaise = 0): TrackerSummary => ({
  ...SUMMARY,
  asOf: new Date(Date.now() - skew).toISOString(),
  balancePaise: SUMMARY.balancePaise - spentPaise,
  leftUntilSalaryPaise: SUMMARY.leftUntilSalaryPaise - spentPaise,
  spentPaise: SUMMARY.spentPaise + spentPaise,
  lifestyleLeftPaise: SUMMARY.lifestyleLeftPaise! - spentPaise,
});
const addSpend = () =>
  outbox.createEntry({
    type: 'expense',
    amountPaise: 100_000,
    category: 'eating_out',
    entryDate: istToday(Date.now()), // the form's default
    source: 'manual',
  });
const left = () => screen.findByTestId('left-until-salary');

describe.each([
  ['a day fast', DAY],
  ['a day slow', -DAY],
  ['10 minutes fast', 10 * MINUTE],
  ['10 minutes slow', -10 * MINUTE],
])('the phone’s clock is %s', (_, skew) => {
  it('a spend counts once: while it waits, and after it synced', async () => {
    await open(skew);
    serve(homeRoutes({ 'GET /tracker/summary': { status: 200, body: summaryNow(skew) } }));
    await renderRouter(APP, { initialUrl: '/spends' });
    expect(await left()).toHaveTextContent('₹9,000');

    await act(() => jest.advanceTimersByTimeAsync(1_000));
    const { id } = addSpend();
    await waitFor(async () => expect(await left()).toHaveTextContent('₹8,000'));

    await act(() => jest.advanceTimersByTimeAsync(5_000));
    synced.add(id);
    serve(homeRoutes({ 'GET /tracker/summary': { status: 200, body: summaryNow(skew, 100_000) } }));
    const before = (platformFetch as jest.Mock).mock.calls.length;
    await act(async () => router.push('/bills'));
    await act(async () => router.back());
    await waitFor(() =>
      expect((platformFetch as jest.Mock).mock.calls.length).toBeGreaterThan(before),
    );
    await act(() => jest.advanceTimersByTimeAsync(1_000));
    expect(await left()).toHaveTextContent('₹8,000');
    // The Roll is part of it, and so counts the spend once too.
    expect(screen.getByTestId('card-balance')).toHaveTextContent(/Lifestyle left\D*2,000/);
  });
});

describe('offline with the copy from the last cycle’s last day', () => {
  it.each([
    ['on salary day', '2026-12-31T06:00:00+05:30', DAY],
    ['three days later', '2026-12-31T06:00:00+05:30', 4 * DAY],
  ])('%s: the last amount is still there', async (_, asOf, later) => {
    const at = Date.parse(asOf);
    await open(at + later - NOW, { ...SUMMARY, asOf: new Date(at).toISOString() });
    serve(homeRoutes({ 'GET /tracker/summary': 'network' }));
    await renderRouter(APP, { initialUrl: '/spends' });
    expect(await left()).toHaveTextContent('₹9,000');
    expect(screen.getByTestId('card-balance')).toHaveTextContent(/₹9,000 a day · 1 day to salary/);
  });
});
