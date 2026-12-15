import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import { resetMemoryCacheForTests } from '../spends/data/remote';
import { resetToastForTests } from '../spends/ui/Toast';
import { EMI_SETTLE_MS } from './EmiScreen';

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

type Handler = (req: Request) => Response | Promise<Response>;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function serve(routes: Record<string, Handler>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    return handler ? handler(req) : new Response(null, { status: 404 });
  });
}

const profile = (salary: number) => ({
  version: 1,
  updatedAt: '2026-12-01T10:00:00+05:30',
  answers: { salary: { status: 'known', value: salary } },
});

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const result = () => within(screen.getByTestId('emi-result'));

let outbox: Outbox;
let track: jest.SpyInstance;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  serve({});
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('P-EMI (PRD §11)', () => {
  it('gives the SH §9 check value for a personal loan, and no button leads to an offer', async () => {
    await renderRouter(APP, { initialUrl: '/tools/emi' });
    await user().press(await screen.findByRole('radio', { name: 'Personal loan' }));
    expect(screen.getByRole('radio', { name: '6 months' })).toBeChecked();
    expect(result().getByText('₹3,571')).toBeOnTheScreen();
    expect(result().getByText('₹1,426')).toBeOnTheScreen();
    expect(result().getByText('₹21,426')).toBeOnTheScreen();
    expect(
      screen.getByText('Estimates only. Your lender’s Key Fact Statement shows the real terms.'),
    ).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel ?? '');
    expect(buttons.filter((l: string) => /offer|coming soon|apply/i.test(l))).toEqual([]);
  });

  it('starts on a home loan with its defaults and tenure chips in years', async () => {
    await renderRouter(APP, { initialUrl: '/tools/emi' });
    expect(await screen.findByRole('radio', { name: 'Home loan' })).toBeChecked();
    expect(screen.getByTestId('emi-amount-box').props.value).toBe('30,00,000');
    expect(screen.getByTestId('emi-rate-box').props.value).toBe('8.5');
    expect(
      ['5 years', '10 years', '15 years', '20 years', '25 years', '30 years'].map((name) =>
        screen.getByRole('radio', { name }),
      ),
    ).toHaveLength(6);
    expect(screen.getByRole('radio', { name: '20 years' })).toBeChecked();
    expect(screen.getByText('₹1,00,000')).toBeOnTheScreen();
    expect(screen.getByText('₹1,00,00,000')).toBeOnTheScreen();
  });

  it('recalculates as you type, and explains an amount out of range once the box is left', async () => {
    await renderRouter(APP, { initialUrl: '/tools/emi' });
    await user().press(await screen.findByRole('radio', { name: 'Personal loan' }));
    const rate = screen.getByTestId('emi-rate-box');
    await user().clear(rate);
    await user().type(rate, '12.5');
    expect(rate.props.value).toBe('12.5');
    expect(result().queryByText('₹3,571')).toBeNull();

    const amount = screen.getByTestId('emi-amount-box');
    await user().clear(amount);
    await user().type(amount, '1000', { skipBlur: true });
    expect(result().getByText('Fix the amount or rate above to see your EMI.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add as an EMI reminder' })).toBeDisabled();
    expect(screen.queryByText('Enter an amount from ₹5,000 to ₹5,00,000')).toBeNull();
    await act(async () => amount.props.onBlur());
    expect(screen.getByText('Enter an amount from ₹5,000 to ₹5,00,000')).toBeOnTheScreen();
  });

  it('shows the EMI as a share of salary once the tracker is set up', async () => {
    serve({ 'GET /profile/financial': () => json(200, profile(3_250_000)) });
    await renderRouter(APP, { initialUrl: '/tools/emi' });
    await user().press(await screen.findByRole('radio', { name: 'Personal loan' }));
    expect(screen.queryByText(/of your salary/)).toBeNull();
    outbox.saveSnapshot('tracker', { asOf: '2026-12-10T10:00:00+05:30' });
    await user().press(screen.getByRole('radio', { name: '9 months' }));
    await user().press(screen.getByRole('radio', { name: '6 months' }));
    expect(await screen.findByText('This EMI is 11% of your salary.')).toBeOnTheScreen();
    expect(screen.queryByText(/40%/)).toBeNull();
  });

  it('sends emi_calculated with bands once the inputs settle for 1 s', async () => {
    await renderRouter(APP, { initialUrl: '/tools/emi' });
    await user().press(await screen.findByRole('radio', { name: 'Personal loan' }));
    track.mockClear();
    await act(async () => jest.advanceTimersByTime(EMI_SETTLE_MS - 100));
    expect(track).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(200));
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('emi_calculated', {
      loan_type: 'personal',
      amount_band: '10k_24k',
      tenure_months: 6,
      rate_band: '20_24',
    });
  });

  it('adds the EMI as a bill reminder in EMIs, and sends emi_reminder_created when saved', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /bills': () => json(200, { bills: [] }),
      'POST /bills': async (req) => {
        sent.push(await req.json());
        return json(201, {});
      },
    });
    const app = await renderRouter(APP, { initialUrl: '/tools/emi' });
    await user().press(await screen.findByRole('radio', { name: 'Personal loan' }));
    await user().press(screen.getByRole('button', { name: 'Add as an EMI reminder' }));
    await waitFor(() => expect(app.getPathname()).toBe('/bills/new'));
    expect(await screen.findByRole('radio', { name: 'EMIs' })).toBeChecked();
    await user().type(screen.getByTestId('bill-name'), 'Phone loan');
    await user().press(screen.getByRole('radio', { name: '5' }));
    track.mockClear();
    await user().press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ category: 'emis', amountPaise: 357_100, name: 'Phone loan' });
    expect(track).toHaveBeenCalledWith('emi_reminder_created', { loan_type: 'personal' });
  });
});
