/** P-LevelUp's Done offers the I09 invite sheet once (journeys J7 step 9; conflict-log 90). */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { artIn } from '@/features/art/testing/art-in';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import { apiAssessmentFor } from './testing/api-assessment';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const NOW = Date.UTC(2026, 11, 10, 6, 0);
const ROSE = apiAssessmentFor(
  { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
  { previousIdentity: 'grinder', trigger: 'plan_inputs_saved' },
);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetMemoryCacheForTests();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

it('Done shows the sheet the first time; Not now then closes the level-up', async () => {
  const puts: string[] = [];
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    if (req.method === 'PUT') puts.push(path);
    if (path === '/assessment') return Response.json(ROSE);
    if (path === '/me/moments') return Response.json({ seen: [] });
    return new Response(null, { status: 404 });
  });
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await renderRouter('./src/app', { initialUrl: '/level-up' });
  await screen.findByTestId('level-up-title');
  await user.press(screen.getByText('Done'));
  await user.press(await screen.findByTestId('invite-sheet-not-now'));
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(puts).toContain('/me/moments/invite_prompt');
});

it('shows the new identity’s art', async () => {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) =>
    new URL(req.url).pathname === '/assessment'
      ? Response.json(ROSE)
      : new Response(null, { status: 404 }),
  );
  await renderRouter('./src/app', { initialUrl: '/level-up' });
  await screen.findByTestId('level-up-title');
  await waitFor(() => expect(artIn(screen.getByTestId('level-up'))).toEqual(['world-map']));
});
