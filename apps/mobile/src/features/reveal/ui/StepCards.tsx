/**
 * The three next steps, one open at a time (interaction-pass LV1, RE1), for P-Level and the reveal.
 * A title and amount always show; the reason, what to do and the button are one tap down.
 */
import { touchTarget } from '@paisaroll/design-tokens';
import { amountToWords, type Step } from '@paisaroll/engine';
import { AmountText, Button, Card, Disclaimer, Icon, Text, Pressable } from '@paisaroll/ui';
import type { Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useGoals } from '@/features/goals/data/goals';

import { stepLines } from '../model/copy';
import { isInvesting, stepAction } from '../model/step-action';
import { REVEAL } from '../strings';

export function StepCards({
  steps,
  onAct,
  busy = false,
  numbered = false,
  testID,
}: {
  steps: readonly Step[];
  /** Opens a step's button; omitted while signed out, when steps have no buttons. */
  onAct?: (href: Href) => void;
  /** A button was tapped and is still being handled. */
  busy?: boolean;
  /** The reveal's 1, 2, 3 (RE1): the order only, never a level. Not read out. */
  numbered?: boolean;
  /** Cards are `<testID>-step-1` to `-3`. */
  testID: string;
}) {
  const { t } = useTranslation(REVEAL);
  const goals = useGoals().state;
  const [open, setOpen] = useState<number | null>(0);
  if (!steps.length) return null;
  return (
    <View style={styles.section}>
      <Text variant="title3" accessibilityRole="header">
        {t('steps.title')}
      </Text>
      {steps.map((step, i) => (
        <StepCard
          key={`${step.key}-${i}`}
          step={step}
          first={i === 0}
          number={numbered ? i + 1 : null}
          open={open === i}
          onToggle={() => setOpen(open === i ? null : i)}
          action={onAct ? stepAction(step, goals) : null}
          onAct={onAct}
          busy={busy}
          testID={`${testID}-step-${i + 1}`}
        />
      ))}
    </View>
  );
}

function StepCard({
  step,
  first,
  number,
  open,
  onToggle,
  action,
  onAct,
  busy,
  testID,
}: {
  step: Step;
  first: boolean;
  number: number | null;
  open: boolean;
  onToggle: () => void;
  action: ReturnType<typeof stepAction>;
  onAct?: (href: Href) => void;
  busy: boolean;
  testID: string;
}) {
  const { t } = useTranslation(REVEAL);
  const lines = stepLines(t, step);
  return (
    <Card variant={first ? 'default' : 'outlined'} style={styles.card} testID={testID}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          lines.amount === null ? lines.title : `${lines.title}, ${amountToWords(lines.amount)}`
        }
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={styles.header}
        testID={`${testID}-header`}
      >
        {number !== null ? (
          <Text variant="headline" color="text.2" style={styles.number}>
            {number}
          </Text>
        ) : null}
        <View style={styles.title}>
          <Text variant="headline" style={styles.shrink}>
            {lines.title}
          </Text>
          {lines.amount !== null ? <AmountText paise={lines.amount} variant="amountM" /> : null}
        </View>
        {/* PROPOSED: the chevron turned to point down or up; the icon fonts have no expand arrows. */}
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron_right" size={20} color="text.3" />
        </View>
      </Pressable>
      {open ? (
        <>
          <Text variant="body" color="text.2" accessibilityLabel={lines.reason.label}>
            {lines.reason.text}
          </Text>
          <Text variant="body" accessibilityLabel={lines.action.label}>
            {lines.action.text}
          </Text>
          {isInvesting(step) ? <Disclaimer text={t('disclaimers.investing')} /> : null}
          {action && onAct ? (
            <Button
              variant="secondary"
              label={t(`steps.buttons.${action.label}`)}
              disabled={busy}
              onPress={() => onAct(action.href)}
              testID={`${testID}-action`}
            />
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  card: { gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: touchTarget },
  title: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  number: { fontVariant: ['tabular-nums'] },
  shrink: { flexShrink: 1 },
});
