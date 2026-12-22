/**
 * Interim art (docs/design/interim-art.md): where it shows, that it stays decoration, and that every
 * file is used and there at three densities. scripts/art-credits.mjs checks the credits.
 */
import { IDENTITY_KEYS } from '@paisaroll/engine';
import { screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import openapi from '../../../../../packages/contracts/openapi/openapi.json';
import { checkinArt, emptyArt, goalArt, identityArt, monthlyReadArt, welcomeTown } from './sources';
import { artIn } from './testing/art-in';

// The app's tsconfig has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): {
  readdirSync(path: string): string[];
};
declare function require(id: 'node:path'): { join(...parts: string[]): string };
declare const __dirname: string;
const { readdirSync } = require('node:fs');
const { join } = require('node:path');

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const HIDDEN = { includeHiddenElements: true };
const ART = join(__dirname, '../../../assets/art');
const files = readdirSync(ART).filter((f) => f.endsWith('.webp'));
const names = [...new Set(files.map((f) => f.replace(/(@[23]x)?\.webp$/, '')))];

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

describe('empty, offline and error states', () => {
  beforeEach(async () => {
    jest.useFakeTimers({ now: NOW, advanceTimers: true });
    resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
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

  it.each<[string, string, keyof typeof emptyArt, Record<string, unknown>]>([
    ['no spends', '/spends', 'spends', {}],
    ['no goals', '/goals', 'goals', { '/goals': { goals: [] } }],
    ['no bills', '/bills', 'bills', { '/bills': { bills: [] } }],
    ['no statement picked', '/statement/upload', 'statement', {}],
    ['offline', '/bills', 'offline', { '/bills': 'network' }],
    ['error', '/bills', 'error', {}],
  ])('%s shows its art, as decoration', async (_, url, key, routes) => {
    serve(routes);
    await renderRouter('./src/app', { initialUrl: url });
    const file = /([^/"]+)\.webp/.exec(JSON.stringify(emptyArt[key]))![1];
    await waitFor(() => expect(artIn()).toContain(file));
    for (const a of screen.getAllByTestId('art', HIDDEN))
      expect(a.props.accessibilityLabel).toBeUndefined();
    expect(screen.queryByTestId('art')).toBeNull();
  });
});

describe('the sources', () => {
  it('has art for every goal type in the contract', () => {
    expect(Object.keys(goalArt).sort()).toEqual(
      [...openapi.components.schemas.GoalTile.enum].sort(),
    );
  });

  it('has a different object for every identity', () => {
    expect(Object.keys(identityArt).sort()).toEqual([...IDENTITY_KEYS].sort());
    expect(new Set(Object.values(identityArt).map((s) => JSON.stringify(s))).size).toBe(
      IDENTITY_KEYS.length,
    );
  });

  it('uses every file in assets/art', () => {
    const used = JSON.stringify([
      emptyArt,
      goalArt,
      identityArt,
      checkinArt,
      monthlyReadArt,
      welcomeTown,
    ]);
    expect(names.filter((n) => !used.includes(`/${n}.webp`))).toEqual([]);
  });
});

it.each(names)('%s has 1x, 2x and 3x', (name) => {
  for (const scale of ['', '@2x', '@3x']) expect(files).toContain(`${name}${scale}.webp`);
});
