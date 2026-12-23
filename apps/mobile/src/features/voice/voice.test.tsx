import { localDate } from '@paisaroll/engine';
import { haptic } from '@paisaroll/ui';
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';
import { parseMessage } from '@/features/spends/model/parse';
import type { TrackerSummary } from '@/features/spends/model/summary';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const SUMMARY: TrackerSummary = {
  asOf: new Date(NOW - 60_000).toISOString(),
  cycle: {
    start: '2026-12-01',
    end: '2026-12-31',
    nextSalaryDate: '2027-01-01',
    status: 'open',
    lateEntriesUntil: null,
  },
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(NOW).toISOString(),
  outdated: null,
  billsDuePaise: 500_000,
  setAsidePaise: 600_000,
  leftUntilSalaryPaise: 900_000,
  perDayPaise: 40_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: 300_000,
  beyondRollPaise: 0,
};

let outbox: Outbox;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const all = () => outbox.listEntries({ from: '2026-11-01', to: '2026-12-31' });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  (haptic as jest.Mock).mockClear();
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) =>
    new URL(req.url).pathname === '/tracker/summary'
      ? new Response(JSON.stringify(SUMMARY), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      : new Response(null, { status: 404 }),
  );
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('P-VoiceText (PRD §6.9)', () => {
  it('reads "Lunch 250, auto 80" as two spends and saves both (AC3)', async () => {
    await renderRouter(APP, { initialUrl: '/voice?text=Lunch%20250%2C%20auto%2080' });
    expect(await screen.findByRole('header', { name: 'PaisaRoll understood' })).toBeOnTheScreen();
    expect(screen.getByLabelText('lunch, Food, two hundred fifty rupees, Today')).toBeOnTheScreen();
    expect(screen.getByLabelText('auto, Travel, eighty rupees, Today')).toBeOnTheScreen();
    // ₹9,000 − ₹330.
    expect(await screen.findByText('₹8,670')).toBeOnTheScreen();

    await user().press(screen.getByRole('button', { name: 'Save 2 spends' }));
    await waitFor(() => expect(all()).toHaveLength(2));
    expect(all().map((e) => [e.amountPaise, e.category, e.source, e.note])).toEqual(
      expect.arrayContaining([
        [25_000, 'food', 'text', 'lunch'],
        [8_000, 'travel', 'text', 'auto'],
      ]),
    );
    expect(haptic).toHaveBeenCalledWith('spendSaved');
  });

  it('a category can be changed and an item removed before saving', async () => {
    await renderRouter(APP, { initialUrl: '/voice?text=xyz%2050%2C%20chai%2020' });
    expect(
      await screen.findByRole('button', { name: 'Change category for xyz' }),
    ).toHaveTextContent('Other · Check category');
    await user().press(screen.getByRole('button', { name: 'Change category for xyz' }));
    await user().press(
      within(await screen.findByTestId('category-sheet')).getByRole('radio', { name: 'Fun' }),
    );
    await user().press(screen.getByRole('button', { name: 'Remove chai' }));
    await user().press(screen.getByRole('button', { name: 'Save 1 spend' }));
    await waitFor(() => expect(all()).toHaveLength(1));
    expect(all()[0]).toMatchObject({ amountPaise: 5_000, category: 'fun' });
  });

  it('a part with no amount must be fixed before saving', async () => {
    await renderRouter(APP, { initialUrl: '/voice?text=lunch%2C%20auto%2080' });
    // VO2: only "Add an amount" under the box (owner approval, 2026-12-23; owner question 20).
    expect(await screen.findByText('Add an amount')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save 1 spend' })).toBeDisabled();
    expect(all()).toHaveLength(0);
  });

  it('nothing understood says how to write it', async () => {
    await renderRouter(APP, { initialUrl: '/voice' });
    await user().type(await screen.findByTestId('voice-text'), 'hello');
    // VO2: only "Add an amount" under the box (owner approval, 2026-12-23; owner question 20).
    expect(screen.getByText('Add an amount')).toBeOnTheScreen();
  });

  it('keeps at most 10 items (PROPOSED) and says so', async () => {
    const text = Array.from({ length: 12 }, (_, i) => `chai ${i + 10}`).join(', ');
    await renderRouter(APP, { initialUrl: `/voice?text=${encodeURIComponent(text)}` });
    expect(
      await screen.findByText('We kept the first 10. Add the rest in another message.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save 10 spends' })).toBeOnTheScreen();
  });

  it('has no microphone yet (Q15)', async () => {
    await renderRouter(APP, { initialUrl: '/voice' });
    await screen.findByRole('header', { name: 'Type it like a message' });
    expect(screen.queryByLabelText(/voice|microphone/i)).toBeNull();
  });

  // interaction-pass.md VO2.
  it('a part with no amount is a row with an empty box: fill it and both are saved', async () => {
    await renderRouter(APP, { initialUrl: '/voice?text=auto%2080%2C%20lunch' });
    const box = await screen.findByLabelText('Add an amount for lunch');
    // Unknown is not zero: nothing is filled in, and Save waits.
    expect(box).toHaveDisplayValue('');
    expect(screen.queryByText('₹0')).toBeNull();
    await user().press(screen.getByRole('button', { name: 'Change category for lunch' }));
    await user().press(
      within(await screen.findByTestId('category-sheet')).getByRole('radio', {
        name: 'Eating out',
      }),
    );
    expect(screen.getByRole('button', { name: 'Save 1 spend' })).toBeDisabled();
    await user().type(box, '250');
    expect(screen.queryByText(/We couldn’t find an amount/)).toBeNull();
    // ₹9,000 − ₹330.
    expect(await screen.findByText('₹8,670')).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Save 2 spends' }));
    await waitFor(() => expect(all()).toHaveLength(2));
    expect(all().map((e) => [e.amountPaise, e.category, e.note])).toEqual(
      expect.arrayContaining([
        [8_000, 'travel', 'auto'],
        [25_000, 'eating_out', 'lunch'],
      ]),
    );
  });

  it('a part with no amount can be removed; ₹0 or too much is not an amount', async () => {
    await renderRouter(APP, { initialUrl: '/voice?text=auto%2080%2C%20lunch' });
    const box = await screen.findByLabelText('Add an amount for lunch');
    await user().type(box, '0');
    expect(screen.getByText('Enter at least ₹1')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save 1 spend' })).toBeDisabled();
    await user().press(screen.getByRole('button', { name: 'Remove lunch' }));
    await user().press(screen.getByRole('button', { name: 'Save 1 spend' }));
    await waitFor(() => expect(all()).toHaveLength(1));
    expect(all()[0]).toMatchObject({ amountPaise: 8_000, category: 'travel' });
  });

  // interaction-pass.md VO1.
  it('an empty field offers examples; a tap fills the field and saves nothing', async () => {
    await renderRouter(APP, { initialUrl: '/voice' });
    const field = await screen.findByTestId('voice-text');
    expect(screen.getByText('Try one:')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Lunch 250' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Aaj 240 ka lunch' })).toBeOnTheScreen();
    // One Hinglish phrase on the screen (copy-style.md §5 rule 2).
    expect(screen.getAllByText(/Aaj/)).toHaveLength(1);

    await user().press(screen.getByRole('button', { name: 'Auto 80, chai 20' }));
    expect(field).toHaveDisplayValue('Auto 80, chai 20');
    expect(screen.getByRole('button', { name: 'Save 2 spends' })).toBeEnabled();
    expect(all()).toHaveLength(0);
    // The chips go once the field has text, and come back when it's cleared.
    expect(screen.queryByText('Try one:')).toBeNull();
    await user().clear(field);
    expect(screen.getByText('Try one:')).toBeOnTheScreen();
  });

  it('every example is read in full', async () => {
    for (const name of ['Lunch 250', 'Auto 80, chai 20', 'Aaj 240 ka lunch']) {
      const { items, unparsed } = parseMessage(name, {
        today: localDate('2026-12-10'),
        salaryDay: 1,
      });
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((i) => i.amountPaise > 0 && i.dateOk)).toBe(true);
      expect(unparsed).toEqual([]);
    }
  });
});
