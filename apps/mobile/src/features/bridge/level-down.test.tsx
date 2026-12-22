/**
 * P-LevelUp never opens for a level-down; Home's I08 card says it instead (PRD §4.9; journeys J7).
 * The assessment is held back first, so the test sees P-LevelUp's own route waiting for it: without
 * that, a route that never mounted would pass too.
 */
import { act, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { levelDownSeen, levelUpSeen } from '@/features/home/model/prompts';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import type { ApiAssessment } from './assessment';
import { apiAssessmentFor } from './testing/api-assessment';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const NOW = Date.UTC(2026, 11, 10, 6, 0);
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const FELL = apiAssessmentFor(PARITY, {
  previousIdentity: 'strategist',
  trigger: 'plan_inputs_saved',
});
const ROSE = apiAssessmentFor(
  { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
  { previousIdentity: 'grinder', trigger: 'plan_inputs_saved' },
);

let answer: () => void;

/** Opens /level-up and checks it is there, waiting for its assessment. */
async function openLevelUp(assessment: ApiAssessment) {
  const held = new Promise<void>((go) => (answer = go));
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    if (path === '/assessment') {
      await held;
      return Response.json(assessment);
    }
    if (path === '/me/moments') return Response.json({ seen: [] });
    return new Response(null, { status: 404 });
  });
  await renderRouter('./src/app', { initialUrl: '/level-up' });
  await waitFor(() =>
    expect(
      (platformFetch as jest.Mock).mock.calls.map(([r]) => new URL((r as Request).url).pathname),
    ).toContain('/assessment'),
  );
  expect(screen).toHavePathname('/level-up');
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  (platformFetch as jest.Mock).mockReset();
  resetMemoryCacheForTests();
  createMMKV({ id: 'paisaroll.home' }).clearAll();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: USER,
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

it('a lower new stage: P-LevelUp never opens, and Home shows I08', async () => {
  await openLevelUp(FELL);
  await act(async () => answer());
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(screen.queryByTestId('level-up', { includeHiddenElements: true })).toBeNull();
  expect(levelUpSeen(USER)).toBeUndefined();
  expect(await screen.findByTestId('home-context-levelDown')).toHaveTextContent(
    /^Your level changed to The Grinder.*Here's the way back\.$/,
  );
  expect(levelDownSeen(USER)).toBe(FELL.id);
});

it('control, a higher new stage through the same steps: P-LevelUp opens', async () => {
  await openLevelUp(ROSE);
  await act(async () => answer());
  expect(await screen.findByTestId('level-up')).toBeOnTheScreen();
  expect(screen).toHavePathname('/level-up');
});
