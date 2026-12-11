/**
 * Where a signed-out launch goes (PRD §12.1 P-Splash; screens.md P-Splash): the intro on first launch,
 * an unfinished quiz or a finished reveal from the saved draft, else P-Welcome. Resuming the draft is a
 * launch-time rule only: once the app is running, coming back to Home while signed out (closing the
 * quiz, say) shows P-Welcome, so closing the quiz never reopens it.
 */
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

import { useSession } from '@/core/session/SessionProvider';
import { hasSeenIntro } from '@/features/intro/model/introSeen';
import { loadDraft } from '@/features/quiz/model/draft-store';

export type LaunchTarget = '/intro' | '/quiz' | '/reveal' | '/welcome';

let launchDecided = false;

/** Test-only: start the next render as a fresh launch. */
export function resetLaunchForTests(): void {
  launchDecided = false;
}

export async function decideLaunch(atLaunch: boolean, now = Date.now()): Promise<LaunchTarget> {
  if (!hasSeenIntro()) return '/intro';
  if (atLaunch) {
    const draft = await loadDraft(now);
    if (draft?.finished) return '/reveal';
    if (draft) return '/quiz';
  }
  return '/welcome';
}

/**
 * `null`: stay on Home (signed in). `'pending'`: still deciding. Decides only while Home is focused,
 * because the `(tabs)` anchor also mounts Home under a flow opened directly (a deep link to /quiz).
 */
export function useLaunchTarget(): LaunchTarget | 'pending' | null {
  const { status } = useSession();
  const focused = useIsFocused();
  const [target, setTarget] = useState<LaunchTarget | 'pending'>('pending');

  // Home mounted under another screen means the app launched somewhere else: no resume later.
  useEffect(() => {
    if (!focused) launchDecided = true;
    // Mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status !== 'signedOut' || !focused) return;
    let active = true;
    const atLaunch = !launchDecided;
    launchDecided = true;
    decideLaunch(atLaunch).then((next) => {
      if (active) setTarget(next);
    });
    return () => {
      active = false;
    };
  }, [status, focused]);

  if (status === 'loading') return 'pending';
  if (status === 'signedIn') return null;
  return target;
}
