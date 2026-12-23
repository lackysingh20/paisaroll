/**
 * GoalProgress (components.md §21): name, percent, a bar with ticks at 25, 50 and 75% (shape, not
 * colour), "₹6,000 of ₹15,000 · by Mar" and the pace. Compact (a card that opens the goal, with "Add
 * money" while the goal is active) or full (P-GoalDetail). Read as one element with the amounts in
 * words; "Add money" is its own. Candidate for packages/ui.
 */
import { radii } from '@paisaroll/design-tokens';
import {
  Button,
  Card,
  ProgressFill,
  Text,
  useMotionValue,
  useReduceMotion,
  useTheme,
  useReflow,
  Pressable,
} from '@paisaroll/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { goalArt } from '@/features/art/sources';

import { progressPercent, type Goal } from '../model/goals';
import { GOALS } from '../strings';
import type { Spoken } from './labels';

const TICKS = [25, 50, 75] as const;

export interface GoalProgressProps {
  goal: Goal;
  savedOf: Spoken;
  pace?: Spoken | null;
  /** Deposits not on the server yet: said beside the saved amount, never counted in it. */
  queued?: readonly Spoken[];
  /** Opens the goal: the compact card. */
  onPress?: () => void;
  /** "Add money" on an active goal's compact card (interaction-pass GL1). */
  addMoney?: { onPress: () => void; testID: string };
  testID?: string;
}

export function GoalProgress({
  goal,
  savedOf,
  pace,
  queued = [],
  onPress,
  addMoney,
  testID,
}: GoalProgressProps) {
  const { t } = useTranslation(GOALS);
  const { colors } = useTheme();
  const reflow = useReflow();
  const percent = progressPercent(goal.savedPaise, goal.targetPaise);
  const milestone = [...goal.milestonesReached].filter((m) => m < 100).sort((a, b) => b - a)[0];
  const label =
    `${t('progress.a11y', { name: goal.name, percent })}. ${savedOf.a11y}` +
    [...queued, ...(pace ? [pace] : [])].map((line) => `. ${line.a11y}`).join('');
  const content = (
    <>
      <View style={[styles.row, reflow.row]} testID={testID ? `${testID}-title` : undefined}>
        {onPress ? <ArtObject source={goalArt[goal.tile]} size="tile" /> : null}
        <Text variant="headline" style={reflow.main}>
          {goal.name}
        </Text>
        <Text variant="headline" style={styles.tabular}>
          {t('progress.percent', { percent })}
        </Text>
      </View>
      {/* `tint` is `surface.raised` in the dark theme (components.md §21 tokens). */}
      <View style={[styles.track, { backgroundColor: colors.tint }]}>
        <ProgressFill percent={percent} />
        {TICKS.map((tick) => (
          <View
            key={tick}
            style={[
              styles.tick,
              { left: `${tick}%`, backgroundColor: colors.ink, borderColor: colors.bg },
            ]}
          />
        ))}
      </View>
      <Text variant="subhead" color="text.2" style={styles.tabular}>
        {savedOf.text}
      </Text>
      {queued.map((line) => (
        <Text key={line.text} variant="subhead" color="text.2" style={styles.tabular}>
          {line.text}
        </Text>
      ))}
      {pace ? (
        <Text variant="subhead" color="text.2" style={styles.tabular}>
          {pace.text}
        </Text>
      ) : null}
      {milestone && goal.status === 'active' ? (
        <Text variant="caption" color="primary">
          {t('progress.done', { percent: milestone })}
        </Text>
      ) : null}
    </>
  );
  if (onPress) {
    return (
      <CompactCard
        label={label}
        name={goal.name}
        onPress={onPress}
        addMoney={goal.status === 'active' ? addMoney : undefined}
        testID={testID}
      >
        {content}
      </CompactCard>
    );
  }
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.full}
      testID={testID}
    >
      {content}
    </View>
  );
}

/** As a pressed Card (packages/ui). */
const PRESSED_SCALE = 0.97;

/**
 * The card's own press target and "Add money" sit side by side, never one inside the other, so a
 * screen reader gets both. Pressing anywhere but the button opens the goal.
 */
function CompactCard({
  label,
  name,
  onPress,
  addMoney,
  testID,
  children,
}: Required<Pick<GoalProgressProps, 'onPress'>> &
  Pick<GoalProgressProps, 'addMoney' | 'testID'> & {
    label: string;
    name: string;
    children: ReactNode;
  }) {
  const { t } = useTranslation(GOALS);
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useMotionValue(pressed ? PRESSED_SCALE : 1, {
    duration: 'micro',
    easing: 'standard',
  });
  const press = {
    onPress,
    onPressIn: () => setPressed(true),
    onPressOut: () => setPressed(false),
  };
  const add = t('detail.addMoney');
  return (
    <Animated.View style={reduceMotion ? null : { transform: [{ scale }] }}>
      <Card variant="outlined" style={[styles.card, pressed && { backgroundColor: colors.tint }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          {...press}
          style={[styles.open, addMoney ? null : styles.openAlone]}
          testID={testID}
        >
          {children}
        </Pressable>
        {addMoney ? (
          <View style={styles.actions}>
            <Pressable
              accessible={false}
              focusable={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              {...press}
              style={styles.rest}
              testID={testID ? `${testID}-rest` : undefined}
            />
            <Button
              variant="secondary"
              label={add}
              accessibilityLabel={`${add}, ${name}`}
              onPress={addMoney.onPress}
              style={styles.add}
              testID={addMoney.testID}
            />
          </View>
        ) : null}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.lg, padding: 0 },
  open: { gap: 8, minHeight: 48, padding: 16, paddingBottom: 12 },
  openAlone: { paddingBottom: 16 },
  actions: { flexDirection: 'row' },
  rest: { flexGrow: 1, minWidth: 16 },
  add: { flexShrink: 1, marginRight: 16, marginBottom: 16 },
  full: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabular: { fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  tick: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 4,
    marginLeft: -2,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
});
