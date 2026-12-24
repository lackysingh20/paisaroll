import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
const mockCopies = new Set<string>();
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: jest.fn(),
  Directory: jest.fn(() => ({
    get exists() {
      return mockCopies.size > 0;
    },
    delete: () => mockCopies.clear(),
  })),
}));

beforeEach(async () => {
  mockCopies.clear();
  (platformFetch as jest.Mock).mockResolvedValue(new Response(null, { status: 404 }));
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

it.each([
  ['a statement picked but not sent', 'statement.pdf'],
  ['a file that was refused', 'notes.txt'],
])('%s leaves the phone when the screen closes', async (_case, name) => {
  const u = userEvent.setup();
  (getDocumentAsync as jest.Mock).mockImplementation(async () => {
    mockCopies.add(name);
    return {
      canceled: false,
      assets: [{ uri: `file:///cache/DocumentPicker/${name}`, name, size: 1000 }],
    };
  });
  const router = await renderRouter('./src/app', { initialUrl: '/statement/upload' });
  await u.press(await screen.findByTestId('statement-choose'));
  await waitFor(() => expect(getDocumentAsync).toHaveBeenCalled());
  expect(mockCopies.size).toBe(1);

  await u.press(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(router).not.toHavePathname('/statement/upload'));
  await waitFor(() => expect(mockCopies.size).toBe(0));
});
