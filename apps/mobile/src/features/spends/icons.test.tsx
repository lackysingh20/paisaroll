/**
 * Icons where the docs place them (brand-and-tokens.md §7; categories.md §2): category chips, rows
 * and lists, empty, offline and error states. The icon is never alone: its label is beside it.
 */
import { categoryIcons, type IconName } from '@paisaroll/ui';
import { iconGlyphs } from '@paisaroll/ui/src/iconGlyphs';
import { CATEGORY_IDS } from '@paisaroll/engine';
import { screen, userEvent, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import app from '../../../app.json';
import { resetMemoryCacheForTests } from './data/remote';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const HIDDEN = { includeHiddenElements: true };
const glyph = (name: IconName) => String.fromCodePoint(iconGlyphs[name]);

const SUMMARY = {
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
  billsDuePaise: 0,
  setAsidePaise: 0,
  leftUntilSalaryPaise: 2_000_000,
  perDayPaise: 90_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: null,
  beyondRollPaise: 0,
};
const BILL = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  name: 'Flat',
  amountPaise: 1_200_000,
  dueDay: 20,
  repeatsMonthly: true,
  category: 'rent',
  remind: true,
  source: 'manual',
  nextDueDate: '2026-12-20',
  current: { dueDate: '2026-12-20', status: 'unpaid', settledOn: null },
};
const MAP = {
  categories: [{ category: 'food', bucket: 'daily_needs', isDefault: true }],
  effectiveFrom: '2026-12-01',
};

function serve(routes: Record<string, unknown>) {
  const all: Record<string, unknown> = { '/tracker/summary': SUMMARY, ...routes };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const body = all[new URL(req.url).pathname];
    if (body === 'network') throw new TransportError('network');
    return body
      ? new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
      : new Response(null, { status: 404 });
  });
}

let outbox: Outbox;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl: string) => renderRouter(APP, { initialUrl });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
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

const addSpend = () =>
  outbox.createEntry({
    type: 'expense',
    amountPaise: 25_000,
    category: 'food',
    entryDate: '2026-12-10',
    source: 'manual',
    note: 'Lunch',
  });

describe('category icons', () => {
  it('every category chip on the add screen has its icon and its label', async () => {
    serve({});
    await open('/entry/new?type=expense');
    await screen.findAllByTestId(/^category-/);
    await user().press(screen.getByRole('button', { name: 'More' }));
    for (const c of CATEGORY_IDS)
      expect(
        within(screen.getByTestId(`category-${c}`)).getByText(glyph(categoryIcons[c]), HIDDEN),
      ).toBeTruthy();
  });

  it.each(['/spends', '/entries'])('entry rows on %s', async (url) => {
    serve({});
    const entry = addSpend();
    await open(url);
    const row = await screen.findByTestId(`entry-${entry.id}`);
    expect(within(row).getByText(glyph('grocery'), HIDDEN)).toBeTruthy();
    expect(within(row).getByText(/^Food · /)).toBeOnTheScreen();
  });

  it('the voice review list, and the chips that change a category', async () => {
    serve({});
    await open('/voice?text=Auto%2080');
    await screen.findByRole('header', { name: 'PaisaRoll understood' });
    expect(screen.getByText(glyph('directions_bus'), HIDDEN)).toBeTruthy();
    await user().press(screen.getByTestId('item-1-category'));
    expect(
      within(await screen.findByTestId('category-food')).getByText(glyph('grocery'), HIDDEN),
    ).toBeTruthy();
  });

  it('category rows in a bucket and on the category map', async () => {
    serve({ '/categories/map': MAP, '/cycles': { cycles: [] } });
    addSpend();
    const first = await open('/insights/bucket/daily_needs');
    await user().press(await screen.findByRole('tab', { name: 'Week' }));
    const row = await screen.findByTestId('bucket-category-food');
    expect(within(row).getByText(glyph('grocery'), HIDDEN)).toBeTruthy();
    await first.unmount();
    await open('/categories');
    for (const c of CATEGORY_IDS)
      expect(
        within(await screen.findByTestId(`category-map-${c}`)).getByText(
          glyph(categoryIcons[c]),
          HIDDEN,
        ),
      ).toBeTruthy();
  });

  it('bill rows and the bill category chips', async () => {
    serve({ '/bills': { bills: [BILL] } });
    const first = await open('/bills');
    const row = await screen.findByTestId(`bill-row-${BILL.id}`);
    expect(within(row).getByText(glyph('home'), HIDDEN)).toBeTruthy();
    expect(within(row).getByText('Rent')).toBeOnTheScreen();
    await first.unmount();
    await open('/bills/new');
    expect(
      within(await screen.findByTestId('bill-category-emis')).getByText(
        glyph('event_repeat'),
        HIDDEN,
      ),
    ).toBeTruthy();
  });
});

describe('icons on empty, offline and error states (PROPOSED names)', () => {
  it.each<[string, string, IconName, Record<string, unknown>]>([
    ['no spends', '/spends', 'receipt_long', {}],
    ['no goals', '/goals', 'flag', { '/goals': { goals: [] } }],
    ['no bills', '/bills', 'event', { '/bills': { bills: [] } }],
    ['no statement picked', '/statement/upload', 'upload_file', {}],
    ['offline', '/bills', 'cloud_off', { '/bills': 'network' }],
    ['error', '/bills', 'error', {}],
  ])('%s', async (_, url, icon, routes) => {
    serve(routes);
    await open(url);
    const states = await screen.findAllByTestId('state-icon', HIDDEN);
    expect(states.some((s) => within(s).queryByText(glyph(icon), HIDDEN))).toBe(true);
  });
});

it('app.json embeds both icon fonts on iOS and Android', () => {
  const fonts = app.expo.plugins.find((p) => p[0] === 'expo-font')?.[1] as unknown as Record<
    'ios' | 'android',
    { fonts: unknown[] }
  >;
  for (const name of ['MaterialSymbolsRounded', 'MaterialSymbolsRoundedFilled'])
    for (const os of ['ios', 'android'] as const)
      expect(fonts[os].fonts).toContain(`./assets/fonts/${name}.ttf`);
});
