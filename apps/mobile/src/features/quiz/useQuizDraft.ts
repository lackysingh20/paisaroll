/**
 * The quiz draft as React state. Every change is saved to the phone at once, so the quiz resumes
 * after the app is killed (PRD §4.11). `ready` is false until the saved draft has been read.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { QuizDraftAnswers, QuizStep } from './model/answers';
import { clearDraft, loadDraft, saveDraft, type QuizDraft } from './model/draft-store';

export interface QuizState {
  answers: QuizDraftAnswers;
  step: QuizStep;
  finished: boolean;
}

const EMPTY: QuizState = { answers: {}, step: 1, finished: false };

export function useQuizDraft() {
  const [state, setState] = useState<QuizState>(EMPTY);
  const [ready, setReady] = useState(false);
  /** Whether a draft existed when the quiz opened (a fresh start counts `quiz_started`). */
  const [resumed, setResumed] = useState(false);
  /** Set by a user change, so loading the saved draft doesn't write it straight back. */
  const dirty = useRef(false);

  useEffect(() => {
    let active = true;
    loadDraft().then((draft: QuizDraft | null) => {
      if (!active) return;
      if (draft) {
        setState({ answers: draft.answers, step: draft.step, finished: draft.finished });
        setResumed(true);
      }
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (dirty.current) void saveDraft(state);
  }, [state]);

  const update = useCallback((next: Partial<QuizState>) => {
    dirty.current = true;
    setState((prev) => ({ ...prev, ...next }));
  }, []);

  const setAnswer = useCallback(
    <K extends keyof QuizDraftAnswers>(key: K, value: QuizDraftAnswers[K]) => {
      dirty.current = true;
      setState((prev) => ({ ...prev, answers: { ...prev.answers, [key]: value } }));
    },
    [],
  );

  const clear = useCallback(async () => {
    dirty.current = false;
    setState(EMPTY);
    await clearDraft();
  }, []);

  return { state, ready, resumed, update, setAnswer, clear };
}
