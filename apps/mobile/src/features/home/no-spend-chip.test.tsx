/**
 * HM3 (interaction-pass.md §2.1; Q35, conflict-log 98): "No spend today" on Home, one tap away.
 * The same save as the add sheet's; a quiet chip with no coin amount, timer or nagging.
 */
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { track } from '@/core/telemetry/analytics';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import { homeRoutes, NOW, serve, signIn, signOut, wordsIn } from './testing/signed-in-home';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/telemetry/analytics', () => ({
  ...jest.requireActual('@/core/telemetry/analytics'),
  track: jest.fn(),
}));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const TODAY = '2026-12-10';
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
let outbox: Outbox;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  (track as jest.Mock).mockClear();
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  await signIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

async function openHome(over = {}) {
  serve(homeRoutes(over));
  await renderRouter(APP, { initialUrl: '/' });
  await screen.findByTestId('home-streak-open');
}
const spend = (entryDate = TODAY) =>
  outbox.createEntry({
    type: 'expense',
    amountPaise: 25_000,
    category: 'eating_out' as never,
    entryDate: entryDate as never,
    source: 'manual',
  });
const sent = (name: string) =>
  (track as jest.Mock).mock.calls.filter(([n]) => n === name).map(([, props]) => props ?? {});

describe('"No spend today" on Home (HM3)', () => {
  it('one tap marks the day, says so, and the chip goes', async () => {
    await openHome();
    const chip = await screen.findByTestId('home-no-spend');
    expect(chip).toHaveProp('accessibilityRole', 'button');
    expect(chip).toHaveAccessibleName('No spend today');
    await user().press(chip);
    expect(outbox.isNoSpendMarked(TODAY)).toBe(true);
    expect(await screen.findByText('Marked as a no-spend day')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-no-spend')).toBeNull();
  });

  it('the streak moves exactly as with the add sheet: predicted, and syncing', async () => {
    await openHome();
    await user().press(await screen.findByTestId('home-no-spend'));
    const streak = screen.getByTestId('home-streak-open');
    expect(within(streak).getByTestId('home-streak')).toHaveTextContent('7-day streak');
    expect(streak).toHaveAccessibleName('7-day streak. Saved on this phone, syncing.');
    // Nothing is added to the balance by the tap.
    expect(screen.getByTestId('home-coins')).toHaveTextContent('100 coins');
  });

  it('is hidden once anything is logged today, and stays for another day’s spend', async () => {
    spend('2026-12-09');
    await openHome();
    expect(await screen.findByTestId('home-no-spend')).toBeOnTheScreen();
    await act(async () => void spend());
    await waitFor(() => expect(screen.queryByTestId('home-no-spend')).toBeNull());
  });

  it('isn’t shown again on a day already marked', async () => {
    outbox.markNoSpend(TODAY as never);
    await openHome();
    await screen.findByTestId('card-balance');
    expect(screen.queryByTestId('home-no-spend')).toBeNull();
  });

  it('isn’t there before setup', async () => {
    await openHome({
      'GET /tracker/summary': {
        status: 404,
        body: { error: { code: 'tracker_not_set_up', message: '' } },
      },
    });
    expect(screen.queryByTestId('home-no-spend')).toBeNull();
  });

  it('is quiet: no coins, timer or urgency on it', async () => {
    await openHome();
    await screen.findByTestId('home-no-spend');
    expect(wordsIn('home-no-spend').join(' ')).not.toMatch(
      /coin|\+|\d|₹|hurry|left|lose|miss|streak|expire|before/i,
    );
  });

  it('is counted once, as from P-Spends, so marks can be compared (Q35)', async () => {
    await openHome();
    await user().press(await screen.findByTestId('home-no-spend'));
    expect(sent('no_spend_marked')).toHaveLength(1);
    expect(sent('entry_added')).toEqual([
      { type: 'no_spend', category: null, source: 'manual', offline: false, backdated: false },
    ]);
  });
});
