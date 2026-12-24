/** Conflict-log 107 F4: Share on P-LevelUp opens P-Share's identity card from the saved assessment. */
import { IDENTITIES } from '@paisaroll/engine';
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { PARITY } from '@/features/quiz/model/fixtures';

import { apiAssessmentFor } from './testing/api-assessment';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const ROSE = apiAssessmentFor(
  { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
  { previousIdentity: 'grinder', trigger: 'plan_inputs_saved' },
);

beforeEach(async () => {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) =>
    new URL(req.url).pathname === '/assessment'
      ? Response.json(ROSE)
      : new Response(null, { status: 404 }),
  );
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});
afterEach(() => createSecureTokenStore().clear());

it('Share opens the identity card of the new level, with no amounts', async () => {
  await renderRouter('./src/app', { initialUrl: '/level-up?from=grinder' });
  await userEvent.setup().press(await screen.findByTestId('level-up-share'));
  await waitFor(() => expect(screen).toHavePathname('/share/identity'));
  expect(screen).toHaveSearchParams({ kind: 'identity', from: 'assessment' });
  const card = await screen.findByTestId('share-card');
  expect(card).toHaveTextContent(new RegExp(IDENTITIES[ROSE.identity].name));
  expect(card).not.toHaveTextContent(/₹|\d/);
});
