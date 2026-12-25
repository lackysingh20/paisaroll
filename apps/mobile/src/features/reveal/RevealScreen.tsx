/**
 * P-Reveal (PRD §4.4; plan §4 stage 2, §5.2). Fixed order: staged checks → identity and ladder →
 * personal reason → plan bars → what you might be missing → three next steps → milestone → actions →
 * disclaimers. Runs the engine on the phone; works offline. The checks and the one success haptic
 * play only on the fresh reveal right after the quiz (`fresh=1`); reopening shows the result directly.
 * Share on WhatsApp opens P-Share's identity variant. Motion: motion-haptics.md §6.1.
 */
import { durations, easings } from '@paisaroll/design-tokens';
import { IDENTITIES } from '@paisaroll/engine';
import {
  Button,
  Card,
  EmptyState,
  haptic,
  Screen,
  Text,
  useReduceMotion,
  Disclaimer,
  Heading,
  type HeadingRef,
  ConfirmSheet,
  ProvisionalChip,
} from '@paisaroll/ui';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  findNodeHandle,
  StyleSheet,
  View,
} from 'react-native';

import { phoneHref } from '@/core/auth/phone-from';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';
import { useErrorShown } from '@/core/telemetry/screens';
import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt, identityArt } from '@/features/art/sources';
import { useForgetPlanCopy } from '@/features/bridge/plan-data';
import { savePendingPlan } from '@/features/home/model/save-plan';
import { toEngineAnswers, type QuizDraftAnswers } from '@/features/quiz/model/answers';
import { clearDraft, loadDraft } from '@/features/quiz/model/draft-store';
import { countFunnelStep, type FunnelStep } from '@/features/quiz/model/funnel';

import { milestoneLines, missingLine, planNotes, planRows, reasonLine } from './model/copy';
import { disclaimersFor, runAssessment, type RevealOutcome } from './model/result';
import { REVEAL } from './strings';
import { HowCalcSheet } from './ui/HowCalcSheet';
import { Ladder } from './ui/Ladder';
import { PlanBreakdown } from './ui/PlanBreakdown';
import { RevealChecklist } from './ui/RevealChecklist';
import { StepCards } from './ui/StepCards';

type Loaded = { answers: QuizDraftAnswers | undefined; outcome: RevealOutcome };

export function RevealScreen() {
  const { t } = useTranslation(REVEAL);
  const { api, status } = useSession();
  const forgetPlanCopy = useForgetPlanCopy();
  const { fresh } = useLocalSearchParams<{ fresh?: string }>();
  const reduceMotion = useReduceMotion();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [checking, setChecking] = useState(fresh === '1');
  const [sheet, setSheet] = useState<'howCalc' | 'startAgain' | null>(null);
  const [appear] = useState(() => new Animated.Value(fresh === '1' ? 0 : 1));
  const heading = useRef<HeadingRef>(null);
  const shown = useRef(false);
  const skipped = useRef(false);

  const count = (step: FunnelStep) => {
    if (status !== 'signedIn') countFunnelStep(api, step);
  };

  const [attempt, setAttempt] = useState(0);
  const [acting, setActing] = useState(false);

  useEffect(() => {
    let active = true;
    loadDraft().then((draft) => {
      if (active) setLoaded({ answers: draft?.answers, outcome: runAssessment(draft?.answers) });
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  const ok = loaded?.outcome.kind === 'ok';
  // A local result, not a server one: no answers on the phone, or the engine couldn't run them.
  useErrorShown(
    loaded && !ok
      ? {
          code: loaded.outcome.kind === 'incomplete' ? 'quiz_incomplete' : 'unknown',
          retryable: false,
        }
      : null,
  );
  const showing = ok && !checking;

  // The identity appears: one success haptic on the fresh reveal, focus to the heading, count it once.
  useEffect(() => {
    if (!showing || shown.current) return;
    shown.current = true;
    if (fresh === '1') {
      haptic('celebrate');
      Animated.timing(appear, {
        toValue: 1,
        duration: durations.medium,
        easing: Easing.bezier(...easings.emphasizedDecelerate),
        useNativeDriver: true,
      }).start();
    }
    const node = heading.current && findNodeHandle(heading.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
    count('reveal_viewed');
    if (loaded.outcome.kind === 'ok') {
      const { identity, provisional, bridge, plan } = loaded.outcome.result;
      track('reveal_viewed', {
        identity,
        provisional,
        obstacle_code: bridge.obstacle,
        deficit: plan.deficit > 0,
        staging_skipped: skipped.current,
      });
    }
    // Fires once when the identity first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing]);

  if (!loaded) return <Screen edges={['top', 'bottom', 'left', 'right']}>{null}</Screen>;

  const { outcome, answers } = loaded;

  if (outcome.kind !== 'ok') {
    const missing = outcome.kind === 'incomplete';
    return (
      <Screen edges={['top', 'bottom', 'left', 'right']} testID="reveal-error">
        <EmptyState
          icon="error"
          art={emptyArt.error}
          title={missing ? t('error.missingTitle') : t('error.title')}
          body={missing ? t('error.missingBody') : t('error.body')}
        />
        <Button
          label={missing ? t('error.missingAction') : t('error.retry')}
          onPress={() => (missing ? router.replace('/quiz') : setAttempt((n) => n + 1))}
        />
      </Screen>
    );
  }

  if (checking) {
    return (
      <Screen edges={['top', 'bottom', 'left', 'right']} scroll={false} contentStyle={styles.noPad}>
        <RevealChecklist
          reduceMotion={reduceMotion}
          onDone={(tapped) => {
            skipped.current = tapped;
            setChecking(false);
          }}
        />
      </Screen>
    );
  }

  const { result } = outcome;
  const identity = IDENTITIES[result.identity];
  const disclaimers = disclaimersFor(result, answers!);
  const rows = planRows(t, result);
  const reason = reasonLine(t, result);
  const milestone = milestoneLines(t, result);
  const signedIn = status === 'signedIn';
  const animate = fresh === '1' && !reduceMotion;

  const save = () => {
    if (signedIn) {
      track('reveal_cta_tapped', { cta: 'done' });
      router.replace('/');
      return;
    }
    count('reveal_cta_tapped_save_plan');
    router.push(phoneHref('save'));
  };

  // A step works on the saved plan, so this one is saved first. When Home has to ask (other answers
  // are already saved) or the save fails, Home opens instead and handles it, as after "Done".
  const act = async (href: Href) => {
    setActing(true);
    const saved = await savePendingPlan(api).then(
      (outcome) => {
        if (outcome.kind === 'saved') forgetPlanCopy();
        return outcome.kind !== 'confirm';
      },
      () => false,
    );
    router.replace('/');
    if (saved) router.push(href);
  };

  const startAgain = async () => {
    track('reveal_cta_tapped', { cta: 'start_again' });
    setSheet(null);
    await clearDraft();
    router.replace('/quiz');
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} testID="reveal">
      <Animated.View style={[styles.section, { opacity: appear }]}>
        <Heading
          ref={heading}
          variant="display"
          text={t('identity.heading', { identity: identity.name })}
          testID="reveal-identity"
        />
        <Text variant="title3" color="text.2">
          {identity.line}
        </Text>
        <View style={styles.art}>
          <ArtObject source={identityArt[result.identity]} size="identity" />
        </View>
        {result.provisional ? (
          <ProvisionalChip label={t('identity.provisional')} testID="reveal-provisional" />
        ) : null}
      </Animated.View>

      <Ladder current={result.identity} animate={animate} />

      <Text variant="body" accessibilityLabel={reason.label} testID="reveal-reason">
        {reason.text}
      </Text>

      <View style={styles.section}>
        <Text variant="title3" accessibilityRole="header">
          {t('plan.title')}
        </Text>
        {rows ? (
          <PlanBreakdown rows={rows} wipe={animate} answers={toEngineAnswers(answers!)} />
        ) : (
          <Text variant="body" color="text.2" testID="plan-no-salary">
            {t('plan.noSalary')}
          </Text>
        )}
        {planNotes(t, result).map((note) => (
          <Text key={note.text} variant="body" accessibilityLabel={note.label}>
            {note.text}
          </Text>
        ))}
      </View>

      <Card variant="hero" style={styles.section} testID="reveal-missing">
        <Text variant="headline" color="text.onInverse" accessibilityRole="header">
          {t('missing.title')}
        </Text>
        <Text variant="body" color="text.onInverse">
          {missingLine(t, result)}
        </Text>
      </Card>

      <StepCards
        steps={result.steps}
        onAct={signedIn ? act : undefined}
        busy={acting}
        numbered
        testID="reveal"
      />

      <Card variant="outlined" style={styles.step} testID="reveal-milestone">
        <Text variant="headline" accessibilityLabel={milestone.line.label}>
          {milestone.line.text}
        </Text>
        {milestone.note ? (
          <Text variant="body" color="text.2">
            {milestone.note}
          </Text>
        ) : null}
      </Card>

      <View style={styles.actions}>
        <Button
          label={signedIn ? t('actions.done') : t('actions.save')}
          onPress={save}
          testID="reveal-save"
        />
        <Button
          label={t('actions.share')}
          variant="secondary"
          onPress={() => {
            track('reveal_cta_tapped', { cta: 'share' });
            router.push('/share/identity');
          }}
          testID="reveal-share"
        />
        <Button
          label={t('actions.change')}
          variant="secondary"
          onPress={() => {
            track('reveal_cta_tapped', { cta: 'change_numbers' });
            router.replace({ pathname: '/quiz', params: { step: '1' } });
          }}
          testID="reveal-change"
        />
        <Button
          label={t('actions.howCalc')}
          variant="text"
          onPress={() => {
            track('how_calculated_opened', { from: 'reveal' });
            setSheet('howCalc');
          }}
          testID="reveal-how"
        />
        <Button
          label={t('actions.startAgain')}
          variant="text"
          onPress={() => setSheet('startAgain')}
          testID="reveal-start-again"
        />
      </View>

      <View style={styles.section}>
        {disclaimers.provisional ? <Disclaimer text={t('disclaimers.provisional')} /> : null}
        {disclaimers.city ? (
          <Disclaimer text={t('disclaimers.city', { city: disclaimers.city })} />
        ) : null}
        {disclaimers.outsideRange ? <Disclaimer text={t('disclaimers.outsideRange')} /> : null}
        <Disclaimer text={t('disclaimers.estimates')} />
        <Disclaimer text={t('disclaimers.general')} testID="dis-1" />
      </View>

      <HowCalcSheet
        visible={sheet === 'howCalc'}
        onClose={() => setSheet(null)}
        disclaimers={disclaimers}
      />
      <ConfirmSheet
        destructive
        visible={sheet === 'startAgain'}
        title={t('startAgain.title')}
        body={t('startAgain.body')}
        cancelLabel={t('startAgain.cancel')}
        confirmLabel={t('startAgain.confirm')}
        testID="start-again"
        onCancel={() => setSheet(null)}
        onConfirm={startAgain}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  noPad: { padding: 0 },
  section: { gap: 12 },
  step: { gap: 8 },
  art: { alignItems: 'center' },
  actions: { gap: 12 },
});
