/**
 * The quiz draft, kept on the phone only until the account is created (PRD §4.3 rule 8; consents.md §3;
 * retention.md "Quiz draft before sign-up"). Stored in an encrypted MMKV instance whose key lives in
 * the Keychain / Keystore. If the key can't be read, nothing is written: the quiz still works, it
 * just doesn't survive the app being closed.
 */
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import type { QuizDraftAnswers, QuizStep } from './answers';
import { DRAFT_TTL_DAYS } from './config';

export interface QuizDraft {
  v: 1;
  answers: QuizDraftAnswers;
  /** The step the user was on. */
  step: QuizStep;
  /** The user reached the reveal. */
  finished: boolean;
  /** Milliseconds since the epoch, for the expiry. */
  updatedAt: number;
}

const KEY_NAME = 'paisaroll.quizDraftKey';
const STORE_ID = 'paisaroll.quiz';
const DRAFT = 'draft';
const DAY_MS = 24 * 60 * 60 * 1000;
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

let storage: MMKV | null | undefined;

async function open(): Promise<MMKV | null> {
  if (storage !== undefined) return storage;
  try {
    let key = await SecureStore.getItemAsync(KEY_NAME, OPTIONS);
    if (!key) {
      // 32 hex characters for AES-256.
      key = randomUUID().replace(/-/g, '');
      await SecureStore.setItemAsync(KEY_NAME, key, OPTIONS);
    }
    storage = createMMKV({ id: STORE_ID, encryptionKey: key, encryptionType: 'AES-256' });
  } catch {
    storage = null;
  }
  return storage;
}

function isDraft(x: unknown): x is QuizDraft {
  if (typeof x !== 'object' || x === null) return false;
  const d = x as Partial<QuizDraft>;
  return (
    d.v === 1 &&
    typeof d.answers === 'object' &&
    typeof d.step === 'number' &&
    typeof d.finished === 'boolean' &&
    typeof d.updatedAt === 'number'
  );
}

/** The saved draft, or null if there is none, it can't be read, or it has expired (then it's deleted). */
export async function loadDraft(now: number = Date.now()): Promise<QuizDraft | null> {
  const s = await open();
  const raw = s?.getString(DRAFT);
  if (!s || !raw) return null;
  let draft: unknown;
  try {
    draft = JSON.parse(raw);
  } catch {
    draft = null;
  }
  if (!isDraft(draft) || now - draft.updatedAt > DRAFT_TTL_DAYS * DAY_MS) {
    s.remove(DRAFT);
    return null;
  }
  return draft;
}

export async function saveDraft(draft: Omit<QuizDraft, 'v' | 'updatedAt'>, now = Date.now()) {
  const s = await open();
  s?.set(DRAFT, JSON.stringify({ v: 1, ...draft, updatedAt: now } satisfies QuizDraft));
}

/** Start again, under-18 block, or the account was created. */
export async function clearDraft() {
  const s = await open();
  s?.remove(DRAFT);
}

/** For tests: forget the opened store so the next call opens it again. */
export function resetDraftStoreForTests() {
  storage = undefined;
}
