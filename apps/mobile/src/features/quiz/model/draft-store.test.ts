import * as SecureStore from 'expo-secure-store';

import { DRAFT_TTL_DAYS } from './config';
import { clearDraft, loadDraft, resetDraftStoreForTests, saveDraft } from './draft-store';
import { PARITY } from './fixtures';

// Like the shared MMKV mock, but files survive a reopen (the app being killed), keyed by id.
jest.mock('react-native-mmkv', () => {
  const files = new Map<string, Map<string, string>>();
  return {
    createMMKV: ({ id }: { id: string }) => {
      const items = files.get(id) ?? new Map<string, string>();
      files.set(id, items);
      return {
        getString: (k: string) => items.get(k),
        set: (k: string, v: string) => void items.set(k, v),
        remove: (k: string) => items.delete(k),
      };
    },
  };
});

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 10);

beforeEach(async () => {
  resetDraftStoreForTests();
  await clearDraft();
});

describe('quiz draft store', () => {
  it('keeps answers, step and progress across a restart', async () => {
    await saveDraft({ answers: PARITY, step: 3, finished: false }, T0);
    resetDraftStoreForTests(); // the app was killed
    expect(await loadDraft(T0 + DAY)).toEqual({
      v: 1,
      answers: PARITY,
      step: 3,
      finished: false,
      updatedAt: T0,
    });
  });

  it('keeps the encryption key in the Keychain / Keystore, this device only', async () => {
    await saveDraft({ answers: {}, step: 1, finished: false }, T0);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'paisaroll.quizDraftKey',
      expect.stringMatching(/^[0-9a-f]{32}$/),
      { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY },
    );
  });

  it(`expires after ${DRAFT_TTL_DAYS} days without a change, and is deleted`, async () => {
    await saveDraft({ answers: PARITY, step: 2, finished: false }, T0);
    expect(await loadDraft(T0 + DRAFT_TTL_DAYS * DAY)).not.toBeNull();
    expect(await loadDraft(T0 + DRAFT_TTL_DAYS * DAY + 1)).toBeNull();
    expect(await loadDraft(T0)).toBeNull();
  });

  it('clears', async () => {
    await saveDraft({ answers: PARITY, step: 5, finished: true }, T0);
    await clearDraft();
    expect(await loadDraft(T0)).toBeNull();
  });

  it('works without saving when the Keychain can’t be read', async () => {
    resetDraftStoreForTests();
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error('locked'));
    await expect(saveDraft({ answers: PARITY, step: 2, finished: false }, T0)).resolves.toBe(
      undefined,
    );
    expect(await loadDraft(T0)).toBeNull();
  });
});
