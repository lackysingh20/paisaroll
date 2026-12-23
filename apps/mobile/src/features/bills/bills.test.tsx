import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';

import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetMemoryCacheForTests } from '../spends/data/remote';
import { resetToastForTests } from '../spends/ui/Toast';
import type { Bill } from './model/bills';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);

const bill = (
  id: string,
  name: string,
  dueDate: string,
  extra: Partial<Bill> = {},
  status: Bill['current']['status'] = 'unpaid',
): Bill => ({
  id: `0193a1b2-0000-7000-8000-00000000000${id}`,
  name,
  amountPaise: 150_000,
  dueDay: +dueDate.slice(8, 10),
  repeatsMonthly: true,
  category: 'bills',
  remind: true,
  source: 'manual',
  nextDueDate: dueDate,
  current: { dueDate, status, settledOn: status === 'unpaid' ? null : '2026-12-03' },
  ...extra,
});

const RENT = bill('1', 'Rent', '2026-12-20', { category: 'rent', amountPaise: 1_200_000 });
const WIFI = bill('2', 'Wifi', '2026-12-05');
const EMI = bill('3', 'Bike EMI', '2026-12-12', { category: 'emis', amountPaise: 357_100 });
const PHONE = bill('4', 'Phone', '2026-12-10');
const GAS = bill('5', 'Gas', '2026-12-02', {}, 'paid');

type Handler = (req: Request) => Response | Promise<Response> | 'network';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function serve(routes: Record<string, Handler>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    const res = handler ? await handler(req) : new Response(null, { status: 404 });
    if (res === 'network') throw new TransportError('network');
    return res;
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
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

// Maestro selectors (ADR 0900; WS-9 coverage batch 2).
describe('P-Bills test IDs', () => {
  it('the title and Close have IDs; Close goes back', async () => {
    serve({ 'GET /bills': () => json(200, { bills: [RENT] }) });
    const tree = await renderRouter(APP, { initialUrl: '/you' });
    await act(async () => router.push('/bills'));
    expect(await screen.findByTestId('bills-title')).toHaveTextContent('Bills & EMIs');
    await user().press(screen.getByTestId('bills-close'));
    await waitFor(() => expect(tree).toHavePathname('/you'));
  });
});

describe('P-Bills (PRD §6.16)', () => {
  it('lists unpaid bills first by due date, in calm words, with paid ones below', async () => {
    serve({ 'GET /bills': () => json(200, { bills: [RENT, GAS, WIFI, EMI, PHONE] }) });
    await renderRouter(APP, { initialUrl: '/bills' });
    const rows = await screen.findAllByTestId(/^bill-row-/);
    expect(rows.map((r) => r.props.testID)).toEqual([
      `bill-row-${WIFI.id}`,
      `bill-row-${PHONE.id}`,
      `bill-row-${EMI.id}`,
      `bill-row-${RENT.id}`,
      `bill-row-${GAS.id}`,
    ]);
    expect(rows[0]).toHaveAccessibleName(
      'Wifi, one thousand five hundred rupees, Not marked paid yet, Bills',
    );
    expect(within(rows[1]!).getByText('Due today')).toBeOnTheScreen();
    expect(within(rows[2]!).getByText('Due in 2 days')).toBeOnTheScreen();
    expect(within(rows[3]!).getByText('Due 20 Dec')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Paid this cycle' })).toBeOnTheScreen();
    expect(within(rows[4]!).getByText('Paid 3 Dec')).toBeOnTheScreen();
    expect(screen.queryByText(/overdue/i)).toBeNull();
  });

  it('Mark paid asks for the amount, sends it once, and moves the bill to Paid this cycle', async () => {
    const sent: { key: string | null; body: unknown }[] = [];
    serve({
      'GET /bills': () => json(200, { bills: [WIFI] }),
      [`POST /bills/${WIFI.id}/paid`]: async (req) => {
        sent.push({ key: req.headers.get('idempotency-key'), body: await req.json() });
        return json(200, {
          bill: { ...WIFI, current: { ...WIFI.current, status: 'paid', settledOn: '2026-12-10' } },
          entry: null,
        });
      },
    });
    await renderRouter(APP, { initialUrl: '/bills' });
    await user().press(await screen.findByRole('button', { name: 'Mark paid' }));
    const amount = await screen.findByTestId('mark-paid-amount');
    expect(amount).toHaveDisplayValue('1,500');
    await user().clear(amount);
    await user().type(amount, '1600');
    await user().press(screen.getByTestId('mark-paid-confirm'));
    await waitFor(() => expect(screen.getByText('Paid 10 Dec')).toBeOnTheScreen());
    expect(sent).toEqual([
      {
        key: expect.stringMatching(/^[0-9a-f-]{36}$/),
        body: { record: 'spend', amountPaise: 160_000 },
      },
    ]);
    expect(screen.getByRole('header', { name: 'Paid this cycle' })).toBeOnTheScreen();
  });

  // Conflict-log 107 C11; categories.md §8.5: only a bill named "card" or "credit" asks.
  describe('a card bill asks whether its spends were added one by one', () => {
    const CARD = bill('6', 'HDFC Credit Card', '2026-12-15');
    const open = async () => {
      const sent: unknown[] = [];
      serve({
        'GET /bills': () => json(200, { bills: [CARD] }),
        [`POST /bills/${CARD.id}/paid`]: async (req) => {
          sent.push(await req.json());
          return json(200, {
            bill: {
              ...CARD,
              current: { ...CARD.current, status: 'paid', settledOn: '2026-12-10' },
            },
            entry: null,
          });
        },
      });
      await renderRouter(APP, { initialUrl: '/bills' });
      await user().press(await screen.findByRole('button', { name: 'Mark paid' }));
      return sent;
    };

    it('Yes keeps only a record: no spend twice', async () => {
      const sent = await open();
      expect(
        await screen.findByText('Did you add these card spends one by one?'),
      ).toBeOnTheScreen();
      expect(screen.getByTestId('mark-paid-confirm')).toBeDisabled();
      await user().press(screen.getByRole('radio', { name: 'Yes' }));
      await user().press(screen.getByTestId('mark-paid-confirm'));
      await waitFor(() =>
        expect(sent).toEqual([{ record: 'card_bill_payment', amountPaise: 150_000 }]),
      );
    });

    it('No adds the amount as one spend, in Shopping unless another category is picked', async () => {
      const sent = await open();
      await user().press(await screen.findByRole('radio', { name: 'No' }));
      expect(screen.getByRole('radio', { name: /Shopping/ })).toBeChecked();
      await user().press(screen.getByTestId('mark-paid-confirm'));
      await waitFor(() =>
        expect(sent).toEqual([{ record: 'spend', amountPaise: 150_000, category: 'shopping' }]),
      );
    });

    it('a bill not named card or credit doesn’t ask', async () => {
      serve({ 'GET /bills': () => json(200, { bills: [WIFI] }) });
      await renderRouter(APP, { initialUrl: '/bills' });
      await user().press(await screen.findByRole('button', { name: 'Mark paid' }));
      await screen.findByTestId('mark-paid-amount');
      expect(screen.queryByText('Did you add these card spends one by one?')).toBeNull();
    });
  });

  it('Skip this month moves the bill down without a spend', async () => {
    serve({
      'GET /bills': () => json(200, { bills: [EMI] }),
      [`POST /bills/${EMI.id}/skip`]: () =>
        json(200, { ...EMI, current: { ...EMI.current, status: 'skipped', settledOn: null } }),
    });
    await renderRouter(APP, { initialUrl: '/bills' });
    await user().press(await screen.findByRole('button', { name: 'Skip this month' }));
    expect(await screen.findAllByText('Skipped this month')).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Mark paid' })).toBeNull();
  });

  it('the quiz says EMIs and no EMI bill exists: suggests adding them (PRD §6.16, Proposed)', async () => {
    const profile = (emis: number) => () =>
      json(200, {
        version: 1,
        answers: { expenses: { emis: { status: 'known', value: emis } } },
      });
    const LINE = 'You told us you pay EMIs. Add them for reminders.';

    serve({
      'GET /bills': () => json(200, { bills: [RENT] }),
      'GET /profile/financial': profile(500_000),
    });
    const first = await renderRouter(APP, { initialUrl: '/bills' });
    expect(await screen.findByText(LINE)).toBeOnTheScreen();
    await first.unmount();

    resetMemoryCacheForTests();
    serve({
      'GET /bills': () => json(200, { bills: [RENT, EMI] }),
      'GET /profile/financial': profile(500_000),
    });
    const second = await renderRouter(APP, { initialUrl: '/bills' });
    expect(await screen.findByText('Bike EMI')).toBeOnTheScreen();
    expect(screen.queryByText(LINE)).toBeNull();
    await second.unmount();

    resetMemoryCacheForTests();
    serve({
      'GET /bills': () => json(200, { bills: [RENT] }),
      'GET /profile/financial': profile(0),
    });
    await renderRouter(APP, { initialUrl: '/bills' });
    expect((await screen.findAllByText('Rent')).length).toBeGreaterThan(0);
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it('empty: says what will appear, with one action', async () => {
    serve({ 'GET /bills': () => json(200, { bills: [] }) });
    await renderRouter(APP, { initialUrl: '/bills' });
    expect(
      await screen.findByText('Add rent, EMIs and bills, and we’ll remind you before they’re due.'),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Add a bill' }));
    await waitFor(() => expect(screen).toHavePathname('/bills/new'));
  });

  it('offline: the saved list, with changes disabled and Needs internet', async () => {
    serve({ 'GET /bills': () => json(200, { bills: [WIFI] }) });
    const first = await renderRouter(APP, { initialUrl: '/bills' });
    await screen.findByTestId(`bill-row-${WIFI.id}`);
    await first.unmount();
    serve({ 'GET /bills': () => 'network' });
    await renderRouter(APP, { initialUrl: '/bills' });
    expect(await screen.findByText('You’re offline. Showing what we had saved.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Mark paid' })).toBeDisabled();
    expect(screen.getByText('Needs internet')).toBeOnTheScreen();
  });
});

describe('P-BillEdit (PRD §6.17)', () => {
  it('adds a bill: name, amount and due day are needed; repeat and reminders start on', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /bills': () => json(200, { bills: [] }),
      'POST /bills': async (req) => {
        sent.push(await req.json());
        return json(201, WIFI);
      },
    });
    await renderRouter(APP, { initialUrl: '/bills/new' });
    const categories = await screen.findAllByRole('radio', { name: /^(Bills|Rent|EMIs|Food)$/ });
    expect(categories.map((c) => within(c).getByText(/.+/).props.children)).toEqual([
      'Bills',
      'Rent',
      'EMIs',
      'Food',
    ]);
    expect(screen.getByRole('radio', { name: 'Bills' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Repeat monthly' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Remind me' })).toBeChecked();
    await user().press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter a name')).toBeOnTheScreen();
    expect(screen.getByText('Enter an amount')).toBeOnTheScreen();
    expect(screen.getByText('Pick a due day')).toBeOnTheScreen();
    expect(sent).toEqual([]);

    await user().type(screen.getByTestId('bill-name'), 'Wifi');
    await user().type(screen.getByTestId('bill-amount'), '999');
    await user().press(screen.getByRole('radio', { name: '5' }));
    await user().press(screen.getByRole('switch', { name: 'Remind me' }));
    await user().press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(sent).toEqual([
        {
          name: 'Wifi',
          amountPaise: 99_900,
          dueDay: 5,
          repeatsMonthly: true,
          category: 'bills',
          remind: false,
        },
      ]),
    );
  });

  it('from the EMI calculator: EMIs and the EMI amount are filled in (PRD §11 rule 5)', async () => {
    serve({ 'GET /bills': () => json(200, { bills: [] }) });
    await renderRouter(APP, { initialUrl: '/bills/new?category=emis&amount=357100' });
    expect(await screen.findByTestId('bill-amount')).toHaveDisplayValue('3,571');
    expect(screen.getByRole('radio', { name: 'EMIs' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'EMI calculator' })).toBeOnTheScreen();
  });

  it('edit sends only what changed', async () => {
    const patches: unknown[] = [];
    serve({
      'GET /bills': () => json(200, { bills: [RENT] }),
      [`PATCH /bills/${RENT.id}`]: async (req) => {
        patches.push(await req.json());
        return json(200, { ...RENT, amountPaise: 1_300_000 });
      },
    });
    await renderRouter(APP, { initialUrl: `/bills/${RENT.id}` });
    const amount = await screen.findByTestId('bill-amount');
    expect(screen.getByTestId('bill-name')).toHaveDisplayValue('Rent');
    await user().clear(amount);
    await user().type(amount, '13000');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(patches).toEqual([{ amountPaise: 1_300_000 }]));
  });

  it('Delete asks first', async () => {
    let deleted = false;
    serve({
      'GET /bills': () => json(200, { bills: deleted ? [] : [RENT] }),
      [`DELETE /bills/${RENT.id}`]: () => {
        deleted = true;
        return new Response(null, { status: 204 });
      },
    });
    await renderRouter(APP, { initialUrl: `/bills/${RENT.id}` });
    await user().press(await screen.findByRole('button', { name: 'Delete' }));
    expect(deleted).toBe(false);
    await user().press(await screen.findByTestId('delete-bill-confirm'));
    await waitFor(() => expect(deleted).toBe(true));
  });

  it('offline: keeps the input and says it needs internet', async () => {
    serve({ 'GET /bills': () => json(200, { bills: [] }), 'POST /bills': () => 'network' });
    await renderRouter(APP, { initialUrl: '/bills/new' });
    await user().type(await screen.findByTestId('bill-name'), 'Wifi');
    await user().type(screen.getByTestId('bill-amount'), '999');
    await user().press(screen.getByRole('radio', { name: '5' }));
    await user().press(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('You’re offline. Connect to the internet to save this bill.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('bill-name')).toHaveDisplayValue('Wifi');
  });
});

describe('test IDs for end-to-end flows (testing.md §2.4)', () => {
  it('P-BillEdit names its due day, category and save; P-Bills names Mark paid', async () => {
    serve({ 'GET /bills': () => json(200, { bills: [WIFI] }) });
    await renderRouter(APP, { initialUrl: '/bills/new' });
    expect(await screen.findByTestId('bill-due-day-5')).toBeOnTheScreen();
    expect(screen.getByTestId('bill-category-rent')).toBeOnTheScreen();
    expect(screen.getByTestId('bill-save')).toBeOnTheScreen();
  });

  it('each unpaid row has a Mark paid button with the same ID', async () => {
    serve({ 'GET /bills': () => json(200, { bills: [WIFI, RENT] }) });
    await renderRouter(APP, { initialUrl: '/bills' });
    expect(await screen.findAllByTestId('bill-mark-paid')).toHaveLength(2);
  });
});
