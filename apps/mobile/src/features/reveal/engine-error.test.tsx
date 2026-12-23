import { screen, userEvent, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';
import { loadDraft, resetDraftStoreForTests, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@paisaroll/engine', () => ({
  ...jest.requireActual('@paisaroll/engine'),
  assess: jest.fn(() => {
    throw new Error('engine failed');
  }),
}));

beforeEach(async () => {
  resetDraftStoreForTests();
  (platformFetch as jest.Mock).mockResolvedValue(new Response(null, { status: 204 }));
});

// PRD v1 §4.11: engine error → "We couldn't work this out. Try again." with Retry; answers kept.
it('shows the PRD engine-error copy with Try again, and keeps the answers', async () => {
  await saveDraft({ answers: PARITY, step: 5, finished: true });
  await renderRouter('./src/app', { initialUrl: '/reveal' });

  const error = await screen.findByTestId('reveal-error');
  expect(within(error).getByText("We couldn't work this out")).toBeOnTheScreen();
  await userEvent.setup().press(within(error).getByRole('button', { name: 'Try again' }));
  expect(await screen.findByTestId('reveal-error')).toBeOnTheScreen();
  expect((await loadDraft())?.answers).toEqual(PARITY);
});
