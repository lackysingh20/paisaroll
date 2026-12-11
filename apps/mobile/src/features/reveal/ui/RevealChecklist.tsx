/**
 * RevealChecklist (components.md §23): the real checks, emergency fund → insurance → investing, as
 * lines that tick on the motion-haptics.md §6.1 timeline (Proposed). The engine has already finished
 * when this mounts, so each line ticks on schedule and the whole thing ends by 1.7 s (≤ 2 s with the
 * identity fade). No progress bar, no percentage. Tap anywhere or Skip to jump to the identity. Screen
 * readers hear one polite announcement, not each line.
 */
import { durations, easings } from '@paisaroll/design-tokens';
import { Button, Text, useTheme } from '@paisaroll/ui';
import { SymbolView } from 'expo-symbols';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { REVEAL } from '../strings';

const LINES = ['emergency', 'insurance', 'investing'] as const;
/** motion-haptics.md §6.1: line enters, line ticks (×3), checklist fades, identity starts. */
const TIMELINE = [300, 500, 750, 950, 1200, 1400, 1600] as const;
const DONE_AT = 1700;
const FADE_PHASE = TIMELINE.length;

export interface RevealChecklistProps {
  reduceMotion: boolean;
  onDone: () => void;
}

export function RevealChecklist({ reduceMotion, onDone }: RevealChecklistProps) {
  const { t } = useTranslation(REVEAL);
  const [phase, setPhase] = useState(0);
  const [fade] = useState(() => new Animated.Value(1));
  const finish = useEffectEvent(onDone);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(t('checks.announce'));
    const timers = TIMELINE.map((ms, i) => setTimeout(() => setPhase(i + 1), ms));
    timers.push(setTimeout(() => finish(), DONE_AT));
    return () => timers.forEach(clearTimeout);
  }, [t]);

  useEffect(() => {
    if (phase !== FADE_PHASE) return;
    Animated.timing(fade, {
      toValue: 0,
      duration: durations.short,
      easing: Easing.bezier(...easings.standard),
      useNativeDriver: true,
    }).start();
  }, [phase, fade]);

  return (
    <Pressable style={styles.fill} onPress={onDone} accessible={false} testID="reveal-checklist">
      <View style={styles.skip}>
        <Button label={t('checks.skip')} variant="text" onPress={onDone} testID="reveal-skip" />
      </View>
      <Animated.View
        style={[styles.lines, { opacity: fade }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {LINES.map((key, i) =>
          phase >= i * 2 + 1 ? (
            <CheckLine
              key={key}
              label={t(`checks.${key}`)}
              done={phase >= i * 2 + 2}
              reduceMotion={reduceMotion}
            />
          ) : null,
        )}
      </Animated.View>
    </Pressable>
  );
}

function CheckLine({
  label,
  done,
  reduceMotion,
}: {
  label: string;
  done: boolean;
  reduceMotion: boolean;
}) {
  const { colors } = useTheme();
  const [enter] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: durations.medium,
      easing: Easing.bezier(...easings.emphasizedDecelerate),
      useNativeDriver: true,
    }).start();
  }, [enter]);

  const rise = reduceMotion ? 0 : 8;
  return (
    <Animated.View
      style={[
        styles.line,
        {
          opacity: enter,
          transform: [
            { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) },
          ],
        },
      ]}
    >
      {done ? (
        <SymbolView
          name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }}
          size={24}
          tintColor={colors.primary}
        />
      ) : (
        <View style={[styles.ring, { borderColor: colors['border.control'] }]} />
      )}
      <Text variant="headline" style={styles.label}>
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, padding: 16 },
  skip: { alignItems: 'flex-end', marginHorizontal: -8, minHeight: 48 },
  lines: { flex: 1, justifyContent: 'center', gap: 20 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, margin: 1 },
  label: { flex: 1 },
});
