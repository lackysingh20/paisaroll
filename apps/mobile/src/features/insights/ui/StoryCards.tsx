/**
 * StoryCards (components.md §28) for P-MonthlyRead and P-CheckIn: one card at a time under progress
 * segments. Swipe, tap the right or left half, or use Next and Back (WCAG 2.5.1). Nothing is timed.
 * Each card is announced like a screen, heading first. Motion: motion-haptics.md §6.4; no haptic.
 */
import { durations, easings } from '@paisaroll/design-tokens';
import { Button, Heading, StepProgress, useMotionSetting, type HeadingRef } from '@paisaroll/ui';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  findNodeHandle,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import type { ArtSource } from '@/features/art/sources';

import { INSIGHTS } from '../strings';
import type { Spoken } from './labels';

export interface Story<C extends string = string> {
  /** The contract's card kind; also the event's `card_code`. */
  code: C;
  heading: Spoken;
  body: ReactNode;
  /** The picture above the heading. */
  art?: ArtSource;
}

/** A card's first showing in this visit. */
export interface StoryView<C extends string = string> {
  /** Its place, from 1. */
  index: number;
  code: C;
  last: boolean;
  /** Cards seen so far, this one included. */
  seen: number;
}

/** Horizontal travel (pt) that counts as a swipe rather than a tap, as on P-Intro. */
const SWIPE = 40;
/** How far a card slides in from, in the direction of travel. */
const SLIDE = 24;

/** PROPOSED: under this much height for its text size, a fixed header leaves the card no room. */
const SHORT = 240;

/** Whether the window is too short for a header that stays put, as in a split screen at large text. */
export function useShortWindow(): boolean {
  const { height, fontScale } = useWindowDimensions();
  return height / fontScale < SHORT;
}

export function StoryCards<C extends string>({
  testID,
  header,
  cards,
  footer,
  onView,
}: {
  testID: string;
  /** What is above the cards, when it has to scroll with them (`useShortWindow`). */
  header?: ReactNode;
  cards: readonly Story<C>[];
  /** Under the last card, in place of Next. */
  footer: ReactNode;
  /** Called once per card and visit. */
  onView: (card: StoryView<C>) => void;
}) {
  const { t } = useTranslation(INSIGHTS);
  const { width } = useWindowDimensions();
  const reduceMotion = useMotionSetting();
  const [nav, setNav] = useState({ index: 0, dir: 1, first: true });
  const [progress] = useState(() => new Animated.Value(0));
  const entered = useRef<object | null>(null);
  const heading = useRef<HeadingRef>(null);
  const viewed = useRef(new Set<string>());
  const touchStart = useRef(0);
  /** A swipe that began on a button or a tile, which had the touch until then. */
  const takenOver = useRef(false);
  const last = cards.length - 1;
  // A refresh can bring fewer cards than before.
  const index = Math.min(nav.index, last);
  const card = cards[index]!;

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

  // accessibility.md §3.4: a story card change moves focus to the new card's heading.
  useEffect(() => {
    const node = heading.current && findNodeHandle(heading.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [card.code]);

  useEffect(() => {
    if (viewed.current.has(card.code)) return;
    viewed.current.add(card.code);
    onView({
      index: index + 1,
      code: card.code,
      last: index === last,
      seen: viewed.current.size,
    });
  }, [index, last, card.code, onView]);

  const go = (to: number) => {
    if (to < 0 || to > last || to === index) return;
    setNav({ index: to, dir: to > index ? 1 : -1, first: false });
  };

  // Android back steps back through the cards, then leaves. Only while this screen is in front, so
  // a screen opened from a card keeps its own back.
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

  // `pageX`, not `locationX`: the latter is relative to whichever tile was touched.
  const progressBar = <StepProgress step={index + 1} total={cards.length} />;

  const onRelease = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.pageX;
    const dx = x - touchStart.current;
    if (Math.abs(dx) >= SWIPE) go(dx < 0 ? index + 1 : index - 1);
    // Back where it began, on something with its own tap: neither.
    else if (!takenOver.current) go(x < width / 2 ? index - 1 : index + 1);
  };

  const slide = reduceMotion !== false ? 0 : SLIDE * nav.dir;
  return (
    <>
      {header ? null : progressBar}
      {/* Keyed, so each card starts at its top. The caller's header stays put above it. */}
      <ScrollView key={card.code} style={styles.fill} contentContainerStyle={styles.content}>
        {header ? (
          <View style={styles.header}>
            {header}
            {progressBar}
          </View>
        ) : null}
        <Animated.View
          style={[
            styles.card,
            {
              opacity: progress,
              transform: [
                {
                  translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [slide, 0] }),
                },
              ],
            },
          ]}
          onStartShouldSetResponder={() => true}
          onStartShouldSetResponderCapture={(e) => {
            touchStart.current = e.nativeEvent.pageX;
            takenOver.current = false;
            return false;
          }}
          onMoveShouldSetResponderCapture={(e) => {
            takenOver.current = Math.abs(e.nativeEvent.pageX - touchStart.current) >= SWIPE;
            return takenOver.current;
          }}
          onResponderGrant={(e) => {
            if (!takenOver.current) touchStart.current = e.nativeEvent.pageX;
          }}
          onResponderRelease={onRelease}
          testID={`${testID}-card-${card.code}`}
        >
          {card.art ? <ArtObject source={card.art} /> : null}
          <Heading
            ref={heading}
            variant="title1"
            text={card.heading.text}
            accessibilityLabel={t('story.headingA11y', {
              index: index + 1,
              total: cards.length,
              title: card.heading.a11y,
            })}
          />
          {card.body}
        </Animated.View>
        <View style={styles.footer}>
          {index < last ? (
            <Button
              label={t('story.next')}
              onPress={() => go(index + 1)}
              testID={`${testID}-next`}
            />
          ) : (
            footer
          )}
          {index > 0 ? (
            <Button
              variant="text"
              label={t('story.back')}
              onPress={() => go(index - 1)}
              testID={`${testID}-back`}
            />
          ) : null}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1 },
  header: { gap: 24 },
  card: { flex: 1, justifyContent: 'center', gap: 16, paddingVertical: 24 },
  footer: { gap: 12 },
});
