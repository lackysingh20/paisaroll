/**
 * P-VoiceText: the parser-improvement prompt at the first correction (consents.md §4.4; journeys
 * J19 step 3) and the parse events (events.md §4.4).
 */
import { ENGINE_VERSION } from '@paisaroll/engine';
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';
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
const CONFIG = {
  configVersion: 1,
  flags: { plusEnabled: false, partnerProductsEnabled: false },
  minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
  values: { 'consent.parser_improvement.version': '1.0' },
};
const GRANTED = {
  type: 'parser_improvement',
  status: 'granted',
  documentVersion: '1.0',
  updatedAt: new Date(NOW).toISOString(),
};

let outbox: Outbox;
let track: jest.SpyInstance;
let requests: { path: string; body: unknown }[];
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const sent = (path: string) => requests.filter((r) => r.path === path);
const events = (event: string) =>
  track.mock.calls.filter(([name]) => name === event).map(([, props]) => props as unknown);

function serve({ seen = [] as string[], consents = [] as unknown[] } = {}) {
  const routes: Record<string, [number, unknown]> = {
    'GET /tracker/summary': [200, SUMMARY],
    'GET /config': [200, CONFIG],
    'GET /me/moments': [200, { seen }],
    'GET /consents': [200, { consents }],
    'PUT /consents/parser_improvement': [200, GRANTED],
    'PUT /me/moments/parser_prompt': [204, undefined],
    'POST /parser/corrections': [202, undefined],
  };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = `${req.method} ${new URL(req.url).pathname}`;
    const text = await req.text();
    requests.push({ path, body: text ? (JSON.parse(text) as unknown) : undefined });
    const route = routes[path];
    if (!route) return new Response(null, { status: 404 });
    const [status, body] = route;
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  requests = [];
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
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

async function correctXyzToFun() {
  await renderRouter(APP, { initialUrl: '/voice?text=xyz%2050%2C%20chai%2020' });
  // Wait until the moments and consents have been asked for (the telemetry provider asks too).
  await waitFor(() => expect(sent('GET /consents').length).toBeGreaterThan(0));
  await waitFor(() => expect(sent('GET /me/moments').length).toBeGreaterThan(0));
  await user().press(await screen.findByRole('button', { name: 'Change category for xyz' }));
  await user().press(
    within(await screen.findByTestId('category-sheet')).getByRole('radio', { name: 'Fun' }),
  );
}

describe('parser-improvement prompt (consents.md §4.4)', () => {
  it('first correction: Allow records the consent and the moment; Save shares the words', async () => {
    serve();
    await correctXyzToFun();
    const prompt = await screen.findByTestId('parser-prompt');
    expect(
      within(prompt).getByRole('header', { name: 'Help PaisaRoll understand Hinglish better?' }),
    ).toBeOnTheScreen();
    expect(within(prompt).getByText(/You just fixed how we read “xyz”\./)).toBeOnTheScreen();
    expect(sent('PUT /consents/parser_improvement')).toEqual([]);

    await user().press(within(prompt).getByRole('button', { name: 'Allow' }));
    await waitFor(() => expect(screen.queryByTestId('parser-prompt')).toBeNull());
    expect(sent('PUT /consents/parser_improvement')).toEqual([
      {
        path: 'PUT /consents/parser_improvement',
        body: { status: 'granted', documentVersion: '1.0' },
      },
    ]);
    await waitFor(() => expect(sent('PUT /me/moments/parser_prompt')).toHaveLength(1));

    await user().press(screen.getByRole('button', { name: 'Save 2 spends' }));
    await waitFor(() => expect(sent('POST /parser/corrections')).toHaveLength(1));
    expect(sent('POST /parser/corrections')[0]!.body).toEqual({
      corrections: [{ phrase: 'xyz', category: 'fun', engineVersion: ENGINE_VERSION }],
    });
  });

  it('No thanks: records the moment, no consent, nothing shared', async () => {
    serve();
    await correctXyzToFun();
    await user().press(
      within(await screen.findByTestId('parser-prompt')).getByRole('button', {
        name: 'No thanks',
      }),
    );
    await waitFor(() => expect(sent('PUT /me/moments/parser_prompt')).toHaveLength(1));
    expect(sent('PUT /consents/parser_improvement')).toEqual([]);
    await user().press(screen.getByRole('button', { name: 'Save 2 spends' }));
    await waitFor(() =>
      expect(outbox.listEntries({ from: '2026-12-01', to: '2026-12-31' })).toHaveLength(2),
    );
    expect(sent('POST /parser/corrections')).toEqual([]);
  });

  it('shown once: already seen and allowed, corrections are shared with no prompt', async () => {
    serve({ seen: ['parser_prompt'], consents: [GRANTED] });
    await correctXyzToFun();
    expect(screen.queryByTestId('parser-prompt')).toBeNull();
    await user().press(screen.getByRole('button', { name: 'Save 2 spends' }));
    await waitFor(() => expect(sent('POST /parser/corrections')).toHaveLength(1));
  });

  it('already seen and not allowed: no prompt, nothing shared', async () => {
    serve({ seen: ['parser_prompt'] });
    await correctXyzToFun();
    expect(screen.queryByTestId('parser-prompt')).toBeNull();
    await user().press(screen.getByRole('button', { name: 'Save 2 spends' }));
    await waitFor(() =>
      expect(outbox.listEntries({ from: '2026-12-01', to: '2026-12-31' })).toHaveLength(2),
    );
    expect(sent('POST /parser/corrections')).toEqual([]);
  });
});

describe('parse events (events.md §4.4)', () => {
  it('Save sends text_parsed, parse_saved and an entry_added per spend', async () => {
    serve({ seen: ['parser_prompt'] });
    await correctXyzToFun();
    await user().press(screen.getByRole('button', { name: 'Remove chai' }));
    await user().press(screen.getByRole('button', { name: 'Save 1 spend' }));
    await waitFor(() => expect(events('parse_saved')).toHaveLength(1));
    expect(events('text_parsed')).toEqual([{ input: 'text', items_parsed: 2, items_unparsed: 0 }]);
    expect(events('parse_saved')).toEqual([
      { items_n: 1, items_category_changed: 1, items_removed: 1 },
    ]);
    expect(events('entry_added')).toEqual([
      {
        type: 'spend',
        category: 'fun',
        source: 'text',
        amount_band: 'lt_100',
        offline: false,
        backdated: false,
      },
    ]);
  });

  it('closing sends the last parse shown, once, and nothing is saved', async () => {
    serve();
    await renderRouter(APP, { initialUrl: '/voice?text=lunch%20250%2C%20auto' });
    await screen.findByRole('header', { name: 'PaisaRoll understood' });
    expect(events('text_parsed')).toEqual([]);
    await user().press(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(events('text_parsed')).toEqual([
        { input: 'text', items_parsed: 1, items_unparsed: 1 },
      ]),
    );
    expect(events('parse_saved')).toEqual([]);
  });
});
