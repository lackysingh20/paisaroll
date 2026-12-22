/**
 * EN1 (interaction-pass.md §2.3; PRD §6.8–§6.9): "Left until salary after this" under the amount.
 * It never shames: plain ink, hidden below zero, and Save always works the same.
 */
import { lightColors } from '@paisaroll/design-tokens';
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import {
  homeRoutes,
  NOW,
  serve,
  signIn,
  signOut,
  SUMMARY,
} from '@/features/home/testing/signed-in-home';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type LocalEntry,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import { leftAfterSpend } from './model/left-after';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const TITLE = 'Left until salary after this';
let outbox: Outbox;
let announce: jest.SpyInstance;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => undefined);
  await signIn();
});
afterEach(async () => {
  announce.mockRestore();
  jest.useRealTimers();
  await signOut();
});

async function open(url: string, over = {}) {
  serve(homeRoutes(over));
  await renderRouter(APP, { initialUrl: url });
  return screen.findByTestId('entry-amount');
}
const said = () =>
  announce.mock.calls.map(([words]) => String(words)).filter((w) => w.includes(TITLE));

describe('"Left until salary after this" on Add spend (EN1)', () => {
  it('is not there until there is an amount', async () => {
    await open('/entry/new?type=expense');
    expect(screen.queryByTestId('entry-left-after')).toBeNull();
  });

  it('updates as the amount is typed, and goes when it is cleared', async () => {
    const amount = await open('/entry/new?type=expense');
    await user().type(amount, '250');
    const row = await screen.findByTestId('entry-left-after');
    expect(within(row).getByText(TITLE)).toBeOnTheScreen();
    expect(within(row).getByText('₹8,750')).toBeOnTheScreen();
    await user().clear(screen.getByTestId('entry-amount'));
    await user().type(screen.getByTestId('entry-amount'), '1000');
    expect(within(screen.getByTestId('entry-left-after')).getByText('₹8,000')).toBeOnTheScreen();
    await user().clear(screen.getByTestId('entry-amount'));
    expect(screen.queryByTestId('entry-left-after')).toBeNull();
  });

  it('is plain ink, with no warning colour or words, even when little is left', async () => {
    const amount = await open('/entry/new?type=expense');
    await user().type(amount, '8999');
    const value = within(await screen.findByTestId('entry-left-after')).getByText('₹1');
    expect(value).toHaveStyle({ color: lightColors.ink });
    expect(screen.queryByText(/over|too much|careful|warning|only/i)).toBeNull();
  });

  it('below zero it is hidden, and Save still saves', async () => {
    const amount = await open('/entry/new?type=expense');
    await user().type(amount, '9001');
    expect(screen.queryByTestId('entry-left-after')).toBeNull();
    await user().press(screen.getByRole('radio', { name: 'Eating out' }));
    await user().press(screen.getByTestId('entry-save'));
    await waitFor(() =>
      expect(outbox.listEntries({ from: '2026-12-01', to: '2026-12-10' })).toEqual([
        expect.objectContaining({ amountPaise: 900_100 }),
      ]),
    );
  });

  it('is only for spends: income and investments don’t come out of it', async () => {
    const amount = await open('/entry/new?type=income');
    await user().type(amount, '250');
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('is hidden while the balance is outdated', async () => {
    const amount = await open('/entry/new?type=expense', {
      'GET /tracker/summary': { status: 200, body: { ...SUMMARY, outdated: 'stale' } },
    });
    await user().type(amount, '250');
    expect(screen.queryByTestId('entry-left-after')).toBeNull();
  });

  it('screen readers hear it once, when typing pauses', async () => {
    const amount = await open('/entry/new?type=expense');
    await user().type(amount, '250');
    expect(said()).toEqual([]);
    await act(async () => jest.advanceTimersByTime(1_500));
    expect(said()).toEqual([`${TITLE}: eight thousand seven hundred fifty rupees`]);
    await act(async () => jest.advanceTimersByTime(5_000));
    expect(said()).toHaveLength(1);
  });
});

describe('leftAfterSpend', () => {
  const today = '2026-12-10' as never;
  const entry = (over: Partial<LocalEntry>): LocalEntry => ({
    id: 'e1',
    type: 'expense',
    amountPaise: 20_000,
    category: 'eating_out' as never,
    incomeKind: null,
    note: null,
    entryDate: '2026-12-10',
    source: 'manual',
    occurredAt: NOW - 30_000,
    syncState: 'pending',
    rejectCode: null,
    ...over,
  });
  const after = (
    amountPaise: number,
    existing?: LocalEntry,
    entries = existing ? [existing] : [],
  ) => leftAfterSpend({ summary: SUMMARY, entries, today, amountPaise, existing });

  it('counts spends saved on this phone and not yet synced', () => {
    expect(after(10_000, undefined, [entry({})])).toBe(870_000);
  });
  it('exactly zero left is shown', () => {
    expect(after(900_000)).toBe(0);
    expect(after(900_001)).toBeNull();
  });
  it('changing a spend swaps its amount, never counts it twice', () => {
    expect(after(30_000, entry({}))).toBe(870_000);
    // Already in the server's number.
    expect(after(30_000, entry({ syncState: 'synced', occurredAt: NOW - 3_600_000 }))).toBe(
      890_000,
    );
  });
  it('a rejected spend was never counted', () => {
    expect(after(30_000, entry({ syncState: 'rejected' }))).toBe(870_000);
  });
  it('says nothing when the counted amount isn’t known', () => {
    // Changed on the phone after the server counted it: the server's amount isn't here.
    expect(after(30_000, entry({ occurredAt: NOW - 3_600_000 }))).toBeNull();
    // Saved before the last balance update, which already includes it.
    expect(
      after(30_000, entry({ syncState: 'synced', occurredAt: NOW - 3 * 3_600_000 })),
    ).toBeNull();
    expect(after(30_000, entry({ entryDate: '2026-11-30' }), [])).toBeNull();
  });
});
