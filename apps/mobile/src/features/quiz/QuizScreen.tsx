/**
 * P-Quiz1–5 (PRD §4.3; screens.md §3). One theme per screen with "Step N of 5"; Back keeps answers;
 * Next stays disabled until every required question has an answer or "Not sure"; "Do it later" on
 * every step starts the skip path (D2; J2). Works offline: nothing here touches the network except the
 * anonymous step counters. Research: GOV.UK question pages, NN/g wizards and defaults (components.md).
 */
import {
  Button,
  Screen,
  Text,
  Heading,
  type HeadingRef,
  StepProgress,
  useStepMotion,
} from '@paisaroll/ui';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  findNodeHandle,
  StyleSheet,
  View,
} from 'react-native';

import { ApiError, unwrap, type ApiClient } from '@/core/api';
import { phoneHref } from '@/core/auth/phone-from';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';
import { durationBand } from '@/core/telemetry/bands';
import type { ClientEventValues } from '@/core/telemetry/events';
import { currentScreenId } from '@/core/telemetry/screens';

import {
  fromEngineAnswers,
  isStepComplete,
  isUnderAge,
  type QuizDraftAnswers,
  type QuizStep,
} from './model/answers';
import { STEP_COUNT } from './model/config';
import { countFunnelStep, type FunnelStep } from './model/funnel';
import { stepCompleted, unknownCount } from './model/quiz-events';
import {
  PrefilledContext,
  Step1,
  Step2,
  Step3,
  Step4,
  Step5,
  type Prefilled,
  type StepProps,
} from './steps';
import { QUIZ } from './strings';
import { useQuizDraft } from './useQuizDraft';

const BODIES: Record<QuizStep, ComponentType<StepProps>> = {
  1: Step1,
  2: Step2,
  3: Step3,
  4: Step4,
  5: Step5,
};

const TITLE_KEYS = {
  1: 'step1.title',
  2: 'step2.title',
  3: 'step3.title',
  4: 'step4.title',
  5: 'step5.title',
} as const;
const WHY_KEYS = {
  1: 'step1.why',
  2: 'step2.why',
  3: 'step3.why',
  4: 'step4.why',
  5: 'step5.why',
} as const;

/**
 * A signed-in user's known answers (PRD §4.3 rule 9): the saved quiz on a retake, else the salary
 * given at setup on the skip path. Null when there are none or they can't be read (the quiz works
 * offline, so it just starts empty).
 */
async function knownAnswers(
  api: ApiClient,
): Promise<{ from: 'setup' | 'quiz'; answers: QuizDraftAnswers } | null> {
  try {
    const p = await unwrap(api.GET('/profile/financial'));
    return {
      from: 'quiz',
      answers: fromEngineAnswers(p.answers as Parameters<typeof fromEngineAnswers>[0]),
    };
  } catch (e) {
    if (!(e instanceof ApiError && e.code === 'quiz_not_taken')) return null;
  }
  const t = await unwrap(api.GET('/tracker/profile'));
  return t.salaryPaise === null
    ? null
    : { from: 'setup', answers: { salary: { kind: 'amount', paise: t.salaryPaise } } };
}

/** events.md §4.2 `quiz_started`: the ways a signed-in member gets here. */
const ENTRIES: Record<string, ClientEventValues['quiz_started']['entry']> = {
  'P-Home': 'home_card',
  'P-Level': 'level',
};

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function QuizScreen() {
  const { t } = useTranslation(QUIZ);
  const { api, status } = useSession();
  const params = useLocalSearchParams<{ step?: string }>();
  const { state, ready, resumed, update, setAnswer, clear } = useQuizDraft();
  const [blocked, setBlocked] = useState(false);
  const heading = useRef<HeadingRef>(null);
  const started = useRef(false);
  const step = state.step;
  const motion = useStepMotion(ready ? step : null);
  const startSent = useRef(false);
  const [prefilled, setPrefilled] = useState<Prefilled>({});
  const answers = useRef(state.answers);
  useEffect(() => {
    answers.current = state.answers;
  });

  // The screen it opened from: this one's own ID isn't recorded yet (useScreenViews).
  const [entry] = useState(() => ENTRIES[currentScreenId() ?? '']);
  /** When this run began, for its duration; null when it carried on from a saved draft. */
  const runStart = useRef<number | null>(null);
  const stepStart = useRef(0);
  useEffect(() => {
    stepStart.current = Date.now();
  }, [step, ready]);

  const count = (s: FunnelStep) => {
    // Counters are for the anonymous pre-sign-up funnel only (events.md §3 rule 5).
    if (status !== 'signedIn') countFunnelStep(api, s);
  };

  // Open at the requested step ("Change my numbers" → 1), else where the draft left off.
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    const requested = Number(params.step);
    // Editing reopens the draft as unfinished, so a kill mid-edit resumes the quiz, not the reveal.
    if (requested >= 1 && requested <= STEP_COUNT) {
      update({ step: requested as QuizStep, finished: false });
    }
    if (!resumed) {
      count('quiz_started');
      runStart.current = Date.now();
    }
    // Runs once, after the draft is read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Pre-fill what the server knows, where the draft has no answer yet (conflict-log 107 F2).
  useEffect(() => {
    if (!ready || status !== 'signedIn') return;
    let active = true;
    const began = (known?: { from: 'setup' | 'quiz' } | null) => {
      if (resumed || startSent.current) return;
      startSent.current = true;
      track('quiz_started', {
        ...(entry && { entry }),
        // Offline there is no telling whether they took it before.
        ...(known !== undefined && { is_retake: known?.from === 'quiz' }),
      });
    };
    knownAnswers(api).then(
      (known) => {
        if (!active) return;
        began(known);
        if (!known) return;
        const fill = Object.fromEntries(
          Object.entries(known.answers).filter(
            ([k, v]) =>
              v !== undefined && answers.current[k as keyof QuizDraftAnswers] === undefined,
          ),
        ) as QuizDraftAnswers;
        const keys = Object.keys(fill) as (keyof QuizDraftAnswers)[];
        if (keys.length === 0) return;
        update({ answers: { ...answers.current, ...fill } });
        setPrefilled(Object.fromEntries(keys.map((k) => [k, known.from])));
      },
      () => {
        if (active) began();
      },
    );
    return () => {
      active = false;
    };
  }, [ready, status, api, update, resumed, entry]);

  // An edited answer is the user's own: its caption goes.
  const edit = useCallback<StepProps['setAnswer']>(
    (key, value) => {
      setPrefilled((p) => {
        if (!(key in p)) return p;
        const { [key]: _gone, ...rest } = p;
        return rest;
      });
      setAnswer(key, value);
    },
    [setAnswer],
  );

  // Each step change moves the screen reader to the question heading (accessibility.md §3.4).
  useEffect(() => {
    if (!ready) return;
    const node = heading.current && findNodeHandle(heading.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [step, ready, blocked]);

  const goBack = () => {
    if (step > 1) {
      track('quiz_back_tapped', { from_step: step });
      update({ step: (step - 1) as QuizStep });
    } else leave();
  };

  // Android back goes to the previous step, keeping answers (plan §5.1 rule 1). Only while this
  // screen is in front, so P-Phone opened from "Do it later" keeps its own back.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (blocked || step === 1) return false;
        track('quiz_back_tapped', { from_step: step });
        update({ step: (step - 1) as QuizStep });
        return true;
      });
      return () => sub.remove();
    }, [step, blocked, update]),
  );

  const doItLater = () => {
    count('quiz_skipped');
    track('quiz_skipped', { at_step: step });
    // Answers so far stay in the draft and pre-fill later (plan §4 skip path).
    if (status === 'signedIn') leave();
    else router.push(phoneHref('skip'));
  };

  const next = async () => {
    if (step === 1 && isUnderAge(state.answers)) {
      // PRD §4.10 rule 12; J20: the draft is cleared and no account can be created from it.
      await clear();
      count('quiz_blocked_under_18');
      track('quiz_blocked_under_18');
      setBlocked(true);
      return;
    }
    count(`quiz_step_completed_${step}`);
    track(
      'quiz_step_completed',
      stepCompleted(step, state.answers, Date.now() - stepStart.current),
    );
    if (step < STEP_COUNT) {
      update({ step: (step + 1) as QuizStep });
      return;
    }
    update({ finished: true });
    count('quiz_completed');
    track('quiz_completed', {
      unknown_count: unknownCount(state.answers, [1, 2, 3, 4, 5]),
      ...(runStart.current !== null && {
        duration_band: durationBand(Date.now() - runStart.current),
      }),
    });
    router.replace({ pathname: '/reveal', params: { fresh: '1' } });
  };

  if (!ready) return <Screen edges={['top', 'bottom', 'left', 'right']}>{null}</Screen>;

  if (blocked) {
    return (
      <Screen edges={['top', 'bottom', 'left', 'right']} testID="quiz-under-age">
        <View style={styles.block}>
          <Heading ref={heading} text={t('underAge.title')} />
          <Text variant="body" color="text.2">
            {t('underAge.body')}
          </Text>
        </View>
        <Button label={t('close')} onPress={leave} />
      </Screen>
    );
  }

  const Body = BODIES[step];
  const complete = isStepComplete(step, state.answers);
  const title = t(TITLE_KEYS[step]);

  return (
    // Keyed by step so each question starts at the top of the page.
    <Screen key={step} edges={['top', 'bottom', 'left', 'right']} testID={`quiz-step-${step}`}>
      <View style={styles.header}>
        <Button
          label={step === 1 ? t('close') : t('back')}
          variant="text"
          onPress={goBack}
          testID="quiz-back"
        />
        <Button label={t('doItLater')} variant="text" onPress={doItLater} testID="quiz-later" />
      </View>
      <StepProgress
        step={step}
        total={STEP_COUNT}
        from={motion.previous ?? step}
        label={t('stepOf', { step, total: STEP_COUNT })}
      />
      <Animated.View style={[styles.content, motion.style]} testID="quiz-content">
        <View style={styles.intro}>
          <Heading
            ref={heading}
            text={title}
            accessibilityLabel={t('headingA11y', { step, total: STEP_COUNT, title })}
          />
          <Text variant="body" color="text.2">
            {t(WHY_KEYS[step])}
          </Text>
        </View>
        <PrefilledContext.Provider value={prefilled}>
          <Body answers={state.answers} setAnswer={edit} onSubmit={complete ? next : undefined} />
        </PrefilledContext.Provider>
        <View style={styles.footer}>
          {!complete && (
            <Text variant="footnote" color="text.2" testID="quiz-next-reason">
              {t('nextDisabledReason')}
            </Text>
          )}
          <Button
            label={step === STEP_COUNT ? t('seeIdentity') : t('next')}
            disabled={!complete}
            onPress={next}
            testID="quiz-next"
          />
        </View>
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Wraps at large text, so neither button runs off the screen.
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginHorizontal: -8,
  },
  // Screen's own gap, for the part that moves.
  content: { gap: 24 },
  intro: { gap: 8 },
  footer: { gap: 8, marginTop: 8 },
  block: { flex: 1, gap: 12, justifyContent: 'center' },
});
