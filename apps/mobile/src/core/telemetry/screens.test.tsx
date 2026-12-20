import { act, renderHook, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { router } from 'expo-router';

import * as analytics from './analytics';
import { ApiError } from '@/core/api';

import {
  currentScreenId,
  errorCode,
  errorShownOf,
  routeKey,
  SCREEN_IDS,
  useErrorShown,
} from './screens';

// The app's tsconfig has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
  statSync(path: string): { isDirectory(): boolean };
};
declare function require(id: 'node:path'): {
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
};
declare const __dirname: string;
const { readFileSync, readdirSync, statSync } = require('node:fs');
const { join, relative } = require('node:path');

const APP_DIR = join(__dirname, '../../app');

/** Every route file, as the segments Expo Router reports for it, joined with `/`. */
function routeKeys(dir = APP_DIR): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return routeKeys(path);
    if (!name.endsWith('.tsx') || name.startsWith('_')) return [];
    return [
      routeKey(
        relative(APP_DIR, path)
          .replace(/\.tsx$/, '')
          .split('/'),
      ),
    ];
  });
}

let track: jest.SpyInstance;
const views = () =>
  track.mock.calls.filter(([name]) => name === 'screen_viewed').map(([, p]) => p as unknown);

beforeEach(() => {
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
});
afterEach(() => track.mockRestore());

describe('SCREEN_IDS (events.md §2, screens.md)', () => {
  it('names every route: a P-ID from screens.md, or null for a route that is not a screen', () => {
    const missing = routeKeys().filter((key) => !(key in SCREEN_IDS));
    expect(missing).toEqual([]);
    for (const id of Object.values(SCREEN_IDS)) if (id !== null) expect(id).toMatch(/^P-\w+$/);
  });

  it('uses only P-IDs listed in screens.md', () => {
    const doc = readFileSync(join(__dirname, '../../../../../docs/product/screens.md'), 'utf8');
    const ids = new Set(doc.match(/^\| (P-\w+) \|/gm)?.map((row) => row.slice(2, -2)));
    for (const id of Object.values(SCREEN_IDS)) if (id !== null) expect(ids).toContain(id);
  });

  it('drops index segments and keeps the route pattern, never its params', () => {
    expect(routeKey(['(tabs)', 'index'])).toBe('(tabs)');
    expect(routeKey(['goals', '[id]', 'index'])).toBe('goals/[id]');
    expect(SCREEN_IDS[routeKey(['entry', '[id]'])]).toBe('P-Entry');
  });
});

describe('screen_viewed', () => {
  it('is sent once per focused route with the screen id and the one before', async () => {
    await renderRouter('./src/app', { initialUrl: '/balance' });
    await screen.findByTestId('balance-amount');
    expect(views()).toEqual([{ screen_id: 'P-Balance', entry: null }]);
    expect(currentScreenId()).toBe('P-Balance');

    await act(() => router.push('/entry/0193a8f2-7c3d-7000-8000-000000000001'));
    await act(() => router.setParams({ x: '1' }));
    expect(views()).toEqual([
      { screen_id: 'P-Balance', entry: null },
      { screen_id: 'P-Entry', entry: 'P-Balance' },
    ]);
  });
});

describe('error_shown', () => {
  it('is sent once per error code shown, on the current screen; a safe code only', async () => {
    const { rerender } = await renderHook(
      ({ error }: { error: { code: string; retryable: boolean } | null }) => useErrorShown(error),
      { initialProps: { error: null as { code: string; retryable: boolean } | null } },
    );
    expect(track).not.toHaveBeenCalled();
    await rerender({ error: { code: 'internal_error', retryable: true } });
    await rerender({ error: { code: 'internal_error', retryable: true } });
    await rerender({ error: null });
    await rerender({ error: { code: 'Some odd text 9876543210', retryable: false } });
    expect(track.mock.calls).toEqual([
      [
        'error_shown',
        { screen_id: currentScreenId(), error_code: 'internal_error', retryable: true },
      ],
      ['error_shown', { screen_id: currentScreenId(), error_code: 'unknown', retryable: false }],
    ]);
  });

  it('errorShownOf: the API code; retryable for no connection, time-outs, 429 and 5xx', () => {
    expect(errorShownOf(new ApiError(0, 'network', ''))).toEqual({
      code: 'network',
      retryable: true,
    });
    expect(errorShownOf(new ApiError(429, 'rate_limited', ''))).toEqual({
      code: 'rate_limited',
      retryable: true,
    });
    expect(errorShownOf(new ApiError(503, 'service_unavailable', ''))).toEqual({
      code: 'service_unavailable',
      retryable: true,
    });
    expect(errorShownOf(new ApiError(400, 'otp_invalid', ''))).toEqual({
      code: 'otp_invalid',
      retryable: false,
    });
    expect(errorShownOf(new Error('anything'))).toEqual({ code: 'unknown', retryable: false });
  });

  it('errorCode keeps catalogue codes and replaces anything else', () => {
    expect(errorCode('cycle_closed')).toBe('cycle_closed');
    expect(errorCode('ramesh@okicici')).toBe('unknown');
    expect(errorCode('')).toBe('unknown');
  });
});
