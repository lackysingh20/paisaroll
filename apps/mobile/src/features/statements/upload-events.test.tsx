/** `statement_upload_started` when P-StmtUpload opens (events.md §4.4). */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';
let track: jest.SpyInstance;
const started = () =>
  track.mock.calls
    .filter(([name]) => name === 'statement_upload_started')
    .map(([, props]) => (props ?? {}) as unknown);

beforeEach(async () => {
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  (platformFetch as jest.Mock).mockImplementation(async () => new Response(null, { status: 404 }));
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  track.mockRestore();
  await createSecureTokenStore().clear();
});

describe('statement_upload_started', () => {
  it.each([
    ['add_sheet', { from: 'add_sheet' }],
    ['setup', { from: 'setup' }],
    ['suggestion', { from: 'suggestion' }],
  ])('from=%s is sent once', async (from, props) => {
    await renderRouter(APP, { initialUrl: `/statement/upload?from=${from}` });
    await screen.findByTestId('statement-choose');
    await waitFor(() => expect(started()).toEqual([props]));
  });

  it('from=you (P-You) is sent once', async () => {
    await renderRouter(APP, { initialUrl: '/statement/upload?from=you' });
    await screen.findByTestId('statement-choose');
    await waitFor(() => expect(started()).toEqual([{ from: 'you' }]));
  });

  it('an unknown or missing source is left out, never passed through', async () => {
    await renderRouter(APP, { initialUrl: '/statement/upload?from=ramesh%40okicici' });
    await screen.findByTestId('statement-choose');
    await waitFor(() => expect(started()).toEqual([{}]));
  });

  it('the Spends add sheet opens it with from=add_sheet', async () => {
    await renderRouter(APP, { initialUrl: '/spends' });
    await userEvent.press(await screen.findByTestId('add-button'));
    await userEvent.press(await screen.findByTestId('add-statement'));
    await waitFor(() => expect(started()).toEqual([{ from: 'add_sheet' }]));
  });
});
