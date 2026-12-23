import { IDENTITIES } from '@paisaroll/engine';
import { screen, userEvent, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Share } from 'react-native';

import { platformFetch } from '@/core/api/platform-fetch';
import { resetDraftStoreForTests, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

import { runAssessment } from './model/result';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

beforeEach(() => {
  resetDraftStoreForTests();
  (platformFetch as jest.Mock).mockResolvedValue(new Response(null, { status: 204 }));
});

const textOf = (node: Parameters<typeof within>[0]) =>
  within(node)
    .getAllByText(/./)
    .map((n) => n.props.children)
    .join(' ');

// PRD v1 §4.4 row 9, §4.10 rule 13, §8.10: identity, tagline and next milestone name; never amounts.
it('P-Reveal "Share on WhatsApp" opens the identity share card, with no amounts', async () => {
  const out = runAssessment(PARITY);
  if (out.kind !== 'ok') throw new Error('fixture should assess');
  const { identity, next } = out.result;
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  const user = userEvent.setup();

  await saveDraft({ answers: PARITY, step: 5, finished: true });
  await renderRouter('./src/app', { initialUrl: '/reveal' });
  await user.press(
    await screen.findByRole('button', { name: 'Share on WhatsApp' }, { timeout: 5000 }),
  );

  const card = await screen.findByTestId('share-card');
  const text = textOf(card);
  expect(text).toContain(IDENTITIES[identity].name);
  expect(text).toContain(IDENTITIES[identity].line);
  if (next.next) expect(text).toContain(`Next: ${IDENTITIES[next.next].name}`);
  expect(text).toContain('paisaroll.com · Not financial advice.');
  expect(text).not.toMatch(/₹|\d/);

  await user.press(screen.getByTestId('share-send'));
  const message = (share.mock.calls[0]![0] as { message: string }).message;
  expect(message).toContain(IDENTITIES[identity].name);
  expect(message).not.toMatch(/₹|\d/);
});
