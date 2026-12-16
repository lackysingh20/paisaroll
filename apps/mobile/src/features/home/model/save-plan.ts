/**
 * "Save my plan" after sign-in (PRD §5.5 Continue; journeys J1 step 15): the finished quiz draft on
 * the phone goes to `PUT /profile/financial` once, then the draft is cleared, so no question is asked
 * twice. A number that already has saved answers keeps them until the user confirms the new ones
 * (J1 branch "Returning number", Proposed).
 */
import { ApiError, unwrap, type ApiClient } from '@/core/api';
import { toEngineAnswers } from '@/features/quiz/model/answers';
import { clearDraft, loadDraft } from '@/features/quiz/model/draft-store';

export type SavePlanOutcome =
  /** No finished quiz on the phone. */
  | { kind: 'none' }
  | { kind: 'saved' }
  /** The account already has answers: ask before replacing them. */
  | { kind: 'confirm'; baseVersion: number };

async function savedVersion(api: ApiClient): Promise<number | null> {
  try {
    return (await unwrap(api.GET('/profile/financial'))).version;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'quiz_not_taken') return null;
    throw e;
  }
}

/**
 * Saves the finished draft, or says a confirmation is needed. `replace` carries the version the user
 * agreed to replace. Network and server errors are thrown; the draft stays for the next try.
 */
export async function savePendingPlan(
  api: ApiClient,
  replace?: { baseVersion: number },
  now = Date.now(),
): Promise<SavePlanOutcome> {
  const draft = await loadDraft(now);
  const answers = draft?.finished ? toEngineAnswers(draft.answers) : null;
  if (!answers) return { kind: 'none' };
  const baseVersion = replace ? replace.baseVersion : await savedVersion(api);
  if (baseVersion !== null && !replace) return { kind: 'confirm', baseVersion };
  await unwrap(api.PUT('/profile/financial', { body: { answers, source: 'quiz', baseVersion } }));
  await clearDraft();
  return { kind: 'saved' };
}

/** "Keep my saved answers": the draft is dropped so the question isn't asked again (Proposed). */
export async function keepSavedPlan(): Promise<void> {
  await clearDraft();
}

/** No answer from the server: `unwrap` reports it as an ApiError with status 0. */
export function isOffline(e: unknown): boolean {
  return !(e instanceof ApiError) || e.status === 0;
}
