/**
 * P-Intro (PRD §4.2; plan §4 stage 0): three story cards, "Salary aayi → Salary gayi → Let's roll".
 * Shown once per install. Swipe or tap the right/left half to move, with visible Next and Back buttons
 * as the tap alternative (WCAG 2.5.1). Nothing is timed (WCAG 2.2.2; components.md §28). Skip jumps to
 * the last card. Motion: motion-haptics.md §6.4. Research: Growth.design on Spotify Wrapped and NN/g on
 * onboarding cards (components.md §28).
 */
import { durations, easings } from '@paisaroll/design-tokens';
import {
  Button,
  Screen,
  Text,
  useMotionSetting,
  Heading,
  type HeadingRef,
  StepProgress,
} from '@paisaroll/ui';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  findNodeHandle,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';

import { phoneHref } from '@/core/auth/phone-from';
import { useSession } from '@/core/session/SessionProvider';
import { countFunnelStep } from '@/features/quiz/model/funnel';

import { markIntroSeen } from './model/introSeen';
import { INTRO } from './strings';

const CARDS = ['one', 'two', 'three'] as const;
const LAST = CARDS.length - 1;
/** Horizontal travel (pt) that counts as a swipe rather than a tap. */
const SWIPE = 40;
/** How far a card slides in from, in the direction of travel. */
const SLIDE = 24;

type Exit = 'quiz' | 'later' | 'login';

export function IntroScreen() {
  const { t } = useTranslation(INTRO);
  const { api } = useSession();
  const reduceMotion = useMotionSetting();
  const [nav, setNav] = useState({ index: 0, dir: 1, first: true });
  const [progress] = useState(() => new Animated.Value(0));
  const entered = useRef<object | null>(null);
  const [width, setWidth] = useState(0);
  const heading = useRef<HeadingRef>(null);
  const viewed = useRef(new Set<number>());
  const touchStart = useRef(0);
  const { index } = nav;
  const card = CARDS[index] ?? 'one';

  // Each card enters from the direction of travel; Reduce Motion crossfades (motion-haptics.md §6.4).
  // It waits for the setting; one changed later jumps to the end (§8.3).
  useEffect(() => {
    if (reduceMotion === null) return;
    if (entered.current === nav) return progress.setValue(1);
    entered.current = nav;
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: reduceMotion ? durations.short : nav.first ? durations.long : durations.medium,
      easing: Easing.bezier(...easings.emphasizedDecelerate),
      useNativeDriver: true,
    }).start();
  }, [nav, progress, reduceMotion]);

  // Announce each card like a screen, heading first (components.md §28), and count it once per visit.
  useEffect(() => {
    const node = heading.current && findNodeHandle(heading.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
    if (!viewed.current.has(index)) {
      viewed.current.add(index);
      countFunnelStep(api, 'intro_viewed');
    }
  }, [index, api]);

  const go = (to: number) => {
    if (to < 0 || to > LAST || to === index) return;
    setNav({ index: to, dir: to > index ? 1 : -1, first: false });
  };

  // Android back steps back through the cards; on the first card it leaves the app as usual. Only
  // while this screen is in front, so the quiz and P-Phone, opened from it, keep their own back.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (index === 0) return false;
        setNav({ index: index - 1, dir: -1, first: false });
        return true;
      });
      return () => sub.remove();
    }, [index]),
  );

  const leave = (exit: Exit) => {
    markIntroSeen();
    countFunnelStep(api, 'intro_completed');
    if (exit === 'quiz') {
      router.push('/quiz');
      return;
    }
    // "Do it later" at the intro is the skip path at step 0 (events.md §4; D2).
    if (exit === 'later') countFunnelStep(api, 'quiz_skipped');
    router.push(phoneHref(exit === 'later' ? 'skip' : 'login'));
  };

  const onRelease = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.pageX - touchStart.current;
    if (Math.abs(dx) >= SWIPE) go(dx < 0 ? index + 1 : index - 1);
    else go(e.nativeEvent.locationX < width / 2 ? index - 1 : index + 1);
  };

  const title = t(`cards.${card}.title`);
  const slide = reduceMotion !== false ? 0 : SLIDE * nav.dir;

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} testID="intro">
      <View style={styles.header}>
        {index > 0 ? (
          <Button
            label={t('back')}
            variant="text"
            onPress={() => go(index - 1)}
            testID="intro-back"
          />
        ) : (
          <View />
        )}
        {index < LAST ? (
          <Button label={t('skip')} variant="text" onPress={() => go(LAST)} testID="intro-skip" />
        ) : null}
      </View>
      <StepProgress step={index + 1} total={CARDS.length} />
      <Animated.View
        style={[
          styles.card,
          {
            opacity: progress,
            transform: [
              { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [slide, 0] }) },
            ],
          },
        ]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          touchStart.current = e.nativeEvent.pageX;
        }}
        onResponderRelease={onRelease}
        testID={`intro-card-${index + 1}`}
      >
        <Heading
          ref={heading}
          variant="display"
          text={title}
          accessibilityLabel={t('headingA11y', { index: index + 1, total: CARDS.length, title })}
        />
        <Text variant="title3" color="text.2">
          {t(`cards.${card}.body`)}
        </Text>
      </Animated.View>
      <View style={styles.footer}>
        {index < LAST ? (
          <Button label={t('next')} onPress={() => go(index + 1)} testID="intro-next" />
        ) : (
          <>
            <Button label={t('findLevel')} onPress={() => leave('quiz')} testID="intro-find" />
            <Button
              label={t('doItLater')}
              variant="secondary"
              onPress={() => leave('later')}
              testID="intro-later"
            />
            <Button
              label={t('haveAccount')}
              variant="text"
              onPress={() => leave('login')}
              testID="intro-login"
            />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: -8,
    minHeight: 48,
  },
  card: { flex: 1, justifyContent: 'center', gap: 16, paddingVertical: 24 },
  footer: { gap: 12 },
});
