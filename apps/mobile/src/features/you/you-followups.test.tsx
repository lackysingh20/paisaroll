/** Copy code on P-Referral (PRD §9.8) and the open-source licences on P-Legal (PRD §10.9). */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { setStringAsync } from 'expo-clipboard';
import { renderRouter } from 'expo-router/testing-library';
import { openBrowserAsync } from 'expo-web-browser';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { track } from '@/core/telemetry';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import credits from '../../../assets/art/credits.json';
import appPackage from '../../../package.json';
import { resetMemoryCacheForTests } from '../spends/data/remote';
import { resetToastForTests } from '../spends/ui/Toast';
import licences from './data/licences.json';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@/core/telemetry/analytics', () => ({
  ...jest.requireActual<object>('@/core/telemetry/analytics'),
  track: jest.fn(),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({})) }));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 20, 6, 30);

const REFERRALS = {
  code: 'AB12CD34',
  link: 'https://paisaroll.com/r/AB12CD34',
  rewardCoins: 100,
  rewardedThisMonth: 1,
  counts: { joined: 0, finishingSetup: 0, rewarded: 0, notEligible: 0 },
};

function serve(routes: Record<string, unknown>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const body = routes[`${req.method} ${new URL(req.url).pathname}`];
    return body === undefined
      ? new Response(null, { status: 404 })
      : new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  (track as jest.Mock).mockClear();
  (setStringAsync as jest.Mock).mockClear();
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

describe('Copy code on P-Referral (PRD §9.8)', () => {
  it('copies the code, says so and tracks the copy channel', async () => {
    serve({ 'GET /referrals': REFERRALS });
    await renderRouter(APP, { initialUrl: '/invite' });
    const copy = await screen.findByTestId('invite-copy');
    expect(copy).toHaveAccessibleName('Copy your invite code');
    await user().press(copy);
    expect(setStringAsync).toHaveBeenCalledWith('AB12CD34');
    expect(await screen.findByTestId('toast')).toHaveTextContent('Code copied');
    expect(track).toHaveBeenCalledWith('referral_link_shared', { channel: 'copy' });
  });
});

describe('Open-source licences (PRD §10.9)', () => {
  it('P-Legal has a row that opens the licences screen', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/you/legal' });
    await user().press(await screen.findByTestId('legal-licences'));
    await waitFor(() => expect(screen).toHavePathname('/you/licences'));
    expect(await screen.findByTestId('licences-screen')).toBeOnTheScreen();
  });

  it('shows each package with version and licence; a row opens its licence text', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/you/licences' });
    const react = licences.find((p) => p.name === 'react');
    if (!react) throw new Error('react is missing from licences.json');
    const row = await screen.findByTestId('licence-react');
    expect(row).toHaveAccessibleName(`react, ${react.version}, MIT`);
    expect(screen.getAllByTestId(/^licence-/)).toHaveLength(licences.length);
    expect(screen.queryByTestId('licence-react-text')).toBeNull();
    await user().press(row);
    expect(screen.getByTestId('licence-react-text')).toHaveTextContent(
      /Permission is hereby granted/,
    );
    expect(screen.getByTestId('licence-react')).toBeExpanded();
  });

  it('a package with no licence file says so instead of a text', async () => {
    serve({});
    const bare = licences.find((p) => p.text === null);
    if (!bare) throw new Error('no package without a licence file to check against');
    await renderRouter(APP, { initialUrl: '/you/licences' });
    await user().press(await screen.findByTestId(`licence-${bare.name}`));
    expect(screen.getByTestId(`licence-${bare.name}-text`)).toHaveTextContent(
      `This package doesn’t include its licence text. Its licence is ${bare.licence}.`,
    );
  });
});

describe('Art and animation credits (conflict-log 97)', () => {
  it('lists each credit with its title, author and licence; a row opens its source', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/you/licences' });
    expect(await screen.findByRole('header', { name: 'Art and animation' })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^art-credit-/)).toHaveLength(credits.length);
    for (const c of credits) {
      const row = screen.getByTestId(`art-credit-${c.file}`);
      expect(row).toHaveAccessibleName(`${c.title}, ${c.author} · ${c.licence}`);
      await user().press(row);
      expect(openBrowserAsync).toHaveBeenLastCalledWith(c.sourceUrl);
    }
  });
});

describe('licences.json (scripts/licences.mjs)', () => {
  it('lists every package the app depends on directly', () => {
    const listed = new Set(licences.map((p) => p.name));
    const missing = Object.keys(appPackage.dependencies).filter(
      (name) => !name.startsWith('@paisaroll/') && !listed.has(name),
    );
    expect(missing).toEqual([]);
  });

  it('every entry has a name, version and licence', () => {
    for (const p of licences) {
      expect(p.name).toBeTruthy();
      expect(p.version).toBeTruthy();
      expect(p.licence).not.toBe('UNKNOWN');
    }
  });
});
